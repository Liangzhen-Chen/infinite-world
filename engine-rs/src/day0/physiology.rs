use super::{world::*,Context,Error,ensure};
use crate::body::{Body,Table,UNIT,curve};
use crate::growth::Growth;
use serde_json::{Value,json};
use std::collections::BTreeSet;

// 体重与日需曲线。读数归零会让储备天数无从相除，须处处为正。
fn positive(v:&Value)->Result<Vec<[i64;2]>,Error>{
    let curve=points(v)?;
    for (i,p) in curve.iter().enumerate(){ensure(p[1]>0,format_args!("{i}: expected positive reading, found {}",v[i][1]))?;}
    Ok(curve)
}

impl World<'_>{
    // 创世与运行时共用 Growth 的定点表达式。未知读数在创世时拒绝。
    fn expression(&self,src:&str)->Result<Value,Error>{
        let src=src.trim();
        for ops in [['+','-'],['*','/']]{
            if let Some((l,r))=src.rsplit_once(ops){
                let kind=match src.as_bytes().get(l.len()){Some(b'+')=>"Add",Some(b'-')=>"Sub",Some(b'*')=>"Mul",_=>"Div"};
                let (l,r)=(self.expression(l)?,self.expression(r)?);
                ensure(kind!="Div"||r["Const"]!=0,format_args!("division by zero in {src}"))?;
                return Ok(json!({(kind):[l,r]}));
            }
        }
        Ok(match src {
            "need0"=>json!("Base"),"subject.massKg"=>json!("Mass"),"subject.fatKg"=>json!("Fat"),
            _=>json!({"Const":if let Some(path)=src.strip_prefix("rules."){
                let (table,key)=path.split_once('.').ok_or_else(||format!("expected rules.table.key, found {src}"))?;
                self.read_rule(table,key,fixed)?
            }else{serde_json::from_str(src).map_err(Error::from).and_then(|v|fixed(&v)).at(format_args!("unknown reading \"{src}\""))?}})
        })
    }
    pub fn growth(&self)->Result<Value,Error>{
        let entries=obj(self.vocab("body_need")?)?;
        let targets:BTreeSet<_>=entries.values().filter_map(|v|v["overflowTo"].as_str()).collect();
        let needs=entries.iter().map(|(id,v)|{
            let need=||{
                let dim=v.text("needDim")?;
                let rate=dim.strip_prefix("daily").and_then(|s|s.strip_suffix("Need")).ok_or_else(||format!("needDim: expected dailyXNeed, found {dim}"))?.to_lowercase();
                let share=v.fine("needRatio")?;
                ensure(share>0,format_args!("needRatio: expected positive number, found {}",v["needRatio"]))?;
                let asleep=if v["recoverPerDayAsleep"].is_number(){v.fine("recoverPerDayAsleep")?}else{0};
                Ok::<_,Error>(json!({"id":id,"rate":rate,"primary":!targets.contains(id.as_str()),
                    "ratio":share,"asleep":asleep,"formula":v.text("reserveDaysRX").and_then(|s|self.expression(s)).at("reserveDaysRX")?}))
            };
            need().at(format_args!("body_need.{id}"))
        }).collect::<Result<Vec<_>,Error>>()?;
        let stages=self.read_rule("life","stages",|v|list(v)?.iter().map(|v|{
            let (food,sleep)=(v.fixed("foodFactor")?,v.fixed("sleepFactor")?);
            ensure(food>0&&sleep>0,format_args!("{}: expected positive foodFactor and sleepFactor",v["stage"]))?;
            Ok([v.fixed("relMaturityMin")?,v.fixed("relAgeMin")?,food,sleep])
        }).collect::<Result<Vec<_>,Error>>())?;
        let metabolism=|key:&str|self.read_rule("body","metabolism",|v|v.field(key,positive));
        Ok(json!({"people":[],"curve":self.read_rule("life","growthCurve",positive)?,"stages":stages,
            "carry":self.read_rule("body","carry",|v|v.field("allometry",positive))?,"food":metabolism("energyCurve")?,
            "water":metabolism("waterCurve")?,"salt":self.read_rule("body","saltCurve",positive)?,"needs":needs}))
    }
    fn order(&self,growth:&Value)->Result<Vec<usize>,Error>{
        let defs=growth.list("needs")?;
        let mut order=vec![];
        for (i,n) in defs.iter().enumerate().filter(|(_,v)|v["primary"]==true){
            let mut chain=vec![i];
            let mut row=n;
            while let Some(id)=self.term("body_need",row.text("id")?)?["overflowTo"].as_str(){
                let (index,next)=defs.iter().enumerate().find(|(_,v)|v["id"]==id).ok_or_else(||format!("body_need: unknown overflowTo {id}"))?;
                ensure(!chain.contains(&index),format_args!("body_need.{id}: need overflow cycle"))?;
                chain.push(index);
                row=next;
            }
            order.extend(chain.into_iter().rev());
        }
        ensure(order.len()==defs.len(),"body_need: overflowTo chains do not cover every need exactly once")?;
        Ok(order)
    }
    // 当刻年龄所在的生命阶段。成年判断与生理推算共用。
    pub(super) fn stage(&self,p:&Value)->Result<&Value,Error>{
        let birth=p.int("birthMinute")?;
        let relative=|years:i64|{let [n,d]=self.ages(years)?;ratio(self.at-birth,n,d)};
        let species=p.text("species")?;
        let maturity=self.row("species",species)?.fixed("maturityYears").and_then(relative).at(format_args!("species.{species}"))?;
        let life=p.fixed("lifespanYears").and_then(relative).at("lifespanYears")?;
        self.read_rule("life","stages",|v|{
            for r in list(v)?.iter().rev(){
                if maturity>=r.fixed("relMaturityMin")?&&life>=r.fixed("relAgeMin")?{return Ok(r);}
            }
            Err(format!("no stage at maturity {maturity} and age {life}").into())
        })
    }
    pub fn profile(&self,id:&str,person:&Value,growth:&Value)->Result<Value,Error>{
        self.measure(id,person,growth).at(format_args!("person.{id}"))
    }
    fn measure(&self,id:&str,person:&Value,growth:&Value)->Result<Value,Error>{
        self.stage(person)?;
        let species=person.text("species")?;
        let sp=self.row("species",species)?;
        let place=format!("species.{species}");
        let body=sp.text("bodyPlan").at(&place)?;
        let plan=self.row("body_plan",body).at(&place)?;
        let family=self.dim("body_plan")?["dimensions"]["tissueFractions"]["key"].text("vocab").at("body_plan.dimensions.tissueFractions")?;
        let mut fat=0;
        for (key,w) in plan.obj("tissueFractions").at(format_args!("body_plan.{body}"))?{
            if !w.is_null()&&self.term(family,key)?["reserve"]==true{fat+=fixed(w).at(key).at(format_args!("body_plan.{body}: tissueFractions"))?;}
        }
        let (attr,limits)=self.read_rule("body","carry",|v|Ok((v.text("attr")?,v.points("attrCurve")?)))?;
        let attr=person["attributes"].fixed(attr).at("attributes")?;
        let adult=person.fixed("adultMassKg")?;
        ensure(adult>0,format_args!("adultMassKg: expected positive number, found {}",person["adultMassKg"]))?;
        let (mult,sleep)=(sp.fixed("metabolismMult").at(&place)?,sp.fixed("sleepHoursPerDay").at(&place)?);
        ensure(mult>0&&sleep>0,format_args!("{place}: expected positive metabolismMult and sleepHoursPerDay"))?;
        let grown=person.text("sex").and_then(|sex|self.read_rule("body","stomach",|v|v["capacityL"].fine(sex).at("capacityL")))?;
        Ok(json!({"id":id,"birth":person["birthMinute"],"adult":adult,"fat":fat,
            "maturity":self.ages(sp.fixed("maturityYears").at(&place)?)?,"lifespan":self.ages(person.fixed("lifespanYears")?)?,
            "carry":[sp.fixed("carryMult").at(&place)?,curve(&limits,attr)],"grown":grown,
            "mult":mult,"sleep":sleep,"needs":self.order(growth)?}))
    }
    fn blocks(&self,status:&str)->Result<bool,Error>{
        let family=self.row("status",status)?.text("family").and_then(|f|self.term("status_family",f)).at(format_args!("status.{status}"))?;
        Ok(["suppressesAwake","incapacitating","terminal"].iter().any(|k|family[*k]==true))
    }
    // 能力在词表中的位置，运行时动态行的修正按它对上读数列。
    pub(super) fn capability(&self,cap:&str)->Result<usize,Error>{
        Ok(obj(self.vocab("capability")?)?.keys().position(|k|k==cap).ok_or_else(||format!("unknown capability {cap}"))?)
    }
    pub fn motion(&self,species:&str,growth:&Value)->Result<Value,Error>{
        self.capabilities(species,growth).at(format_args!("species.{species}: motion"))
    }
    fn capabilities(&self,species:&str,growth:&Value)->Result<Value,Error>{
        let sp=self.row("species",species)?;
        let plan=self.row("body_plan",sp.text("bodyPlan")?)?;
        let gait=self.read_rule("travel","localTripGait",text)?;
        let mut caps=vec![self.read_rule("body","carry",|v|v.text("cap"))?.to_owned(),self.term("gait",gait)?.text("drivenBy").at(format_args!("gait.{gait}"))?.to_owned()];
        // 能力在读数表中的位置，首次提到时登记。
        let mut slot=|key:&str|caps.iter().position(|v|v==key).unwrap_or_else(||{caps.push(key.to_owned());caps.len()-1});
        let skills=rows(self.table("skill")?,|_,skill|{
            let weights=skill.obj("capabilityWeights")?.iter().filter(|(_,n)|!n.is_null()).map(|(key,w)|
                Ok((slot(key),fixed(w).at(key).at("capabilityWeights")?))).collect::<Result<Vec<_>,Error>>()?;
            Ok(json!(weights))
        }).at("skill")?;
        // 意识与步速、负重沿用同一部位贡献和状态档修正，不能依赖某门技能恰好引用了意识。
        let (mind,_)=obj(self.vocab("capability")?)?.iter().find(|(_,v)|v["dimKey"]=="consciousness").ok_or("capability: missing consciousness")?;
        let consciousness=slot(mind);
        let sleep_blocks=self.blocks(self.read_rule("health","sleep",|v|v.text("status"))?)?;
        let mut blocking=vec![];
        let (mut shares,mut places)=(vec![],vec![]);
        let mut defs=vec![];
        for cap in &caps{
            let key=self.term("capability",cap)?.text("dimKey").at(format_args!("capability.{cap}"))?;
            let mut base=0;
            let mut share=vec![];
            for (i,p) in plan.list("parts").at("body_plan")?.iter().enumerate(){
                if p["contributes"][cap].is_number(){
                    let n=p["contributes"].fixed(cap).at("body_plan: parts: contributes")?;
                    base+=n;
                    share.push((i,n));
                }
            }
            shares.push(share);
            places.push(self.capability(cap)?);
            let def=&self.dim("body_plan")?["capabilities"][key];
            let bounds=def.field("bounds",|v|Ok([fixed(&v[0])?,fixed(&v[1])?])).at(format_args!("body_plan.capabilities.{key}"))?;
            defs.push((key,base,def["stacking"]=="penalized",bounds));
        }
        let mut axes=vec![];
        let mut sets:Vec<Vec<(&str,&Value)>>=vec![vec![]];
        let applies=|m:&Value,key:&str|m["target"].as_str().and_then(|t|t.split_once('.')).is_some_and(|(scope,name)|
            matches!(scope,"body"|"body_plan")&&key==name);
        for (index,i) in self.order(growth)?.into_iter().enumerate(){
            let need=growth["needs"][i].text("id")?;
            let status=self.term("body_need",need)?.text("status").at(format_args!("body_need.{need}"))?;
            if self.blocks(status)?{blocking.push(index);}
            let place=format!("status.{status}: stages");
            let stages=self.row("status",status)?.list("stages").at(format_args!("status.{status}"))?;
            let mut modifiers:Vec<Vec<_>>=vec![];
            for s in stages{
                let mut row=vec![];
                for m in s["modifiers"].as_array().into_iter().flatten(){
                    m.text("target").at("modifiers").at(&place)?;
                    if defs.iter().any(|&(k,..)|applies(m,k)){row.push((status,m));}
                }
                modifiers.push(row);
            }
            if modifiers.iter().all(Vec::is_empty){continue;}
            let floors=stages.iter().map(|s|s.fine("minSeverity")).collect::<Result<Vec<_>,Error>>().at(&place)?;
            axes.push(json!({"index":index,"status":status,"floors":floors}));
            let mut next=vec![];
            for prior in sets{
                next.push(prior.clone());
                for row in &modifiers{next.push(prior.iter().chain(row).copied().collect());}
            }
            sets=next;
        }
        let table=self.read_rule("modifiers","stackingTable",|v|list(v)?.iter().map(fixed).collect::<Result<Vec<_>,Error>>())?;
        let first=*table.first().ok_or("modifiers.stackingTable: expected at least one entry")?;
        let mut values:Vec<Vec<i64>>=vec![];
        for mods in &sets{
            let mut row=vec![];
            for &(key,base,penalized,[lo,hi]) in &defs{
                let mut v=base;
                let mut factors=vec![];
                for &(status,m) in mods{
                    if !applies(m,key){continue;}
                    let n=m.fixed("value").at(format_args!("status.{status}: modifiers"))?;
                    match m.text("stage").at(format_args!("status.{status}: modifiers"))?{
                        "add"=>v+=n,"mul"=>factors.push((status,n)),
                        other=>return Err(format!("status.{status}: modifiers: unsupported modifier {other}").into()),
                    }
                }
                factors.sort_by_key(|(id,n)|(-n.abs(),*id));
                for sign in [1,-1]{
                    for (i,(_,n)) in factors.iter().filter(|(_,n)|n.signum()==sign).enumerate(){
                        let coef=if penalized{table.get(i).copied().unwrap_or(0)}else{first};
                        v=mul(v,self.scale+mul(*n,coef)?)?;
                    }
                }
                row.push(clamp(v,lo,hi).at(format_args!("body_plan.capabilities.{key}: bounds"))?);
            }
            values.push(row);
        }
        // 所有可达档都过线时省去每拍状态组合寻址。睡眠与压制族仍须逐次判定。
        let awake=self.read_rule("capacity","awakeMin",fixed)?;
        let all_awake=values.iter().all(|v|v.get(consciousness).is_some_and(|&n|n>=awake));
        Ok(json!({"axes":axes,"values":values,"skills":skills,
            "consciousness":consciousness,"awake_min":awake,"all_awake":all_awake,
            "sleep_blocks":sleep_blocks,"blocking":blocking,"caps":places,"shares":shares,"bounds":defs.iter().map(|d|d.3).collect::<Vec<_>>(),"floor":self.read_rule("skill","bodyFloor",fixed)?}))
    }
    pub fn anatomy(&self,id:&str,p:&Value,g:&Growth,i:usize,profile:&Value,motion:&Value)->Result<(Value,Table<i64>,Option<i64>),Error>{
        self.body(id,p,g,i,profile,motion).at(format_args!("person.{id}"))
    }
    fn body(&self,id:&str,p:&Value,g:&Growth,i:usize,profile:&Value,motion:&Value)->Result<(Value,Table<i64>,Option<i64>),Error>{
        ensure(profile["id"]==id,format_args!("growth profile belongs to {}",profile["id"]))?;
        let species=p.text("species")?;
        let sp=self.row("species",species)?;
        let (lo,hi)=self.read_rule("health","response",|v|Ok((v.fixed("min")?,v.fixed("max")?)))?;
        let tendency=self.uniform("response",id,"response_tendency",lo,hi).at("health.response")?;
        let mut needs=vec![];
        let mut daily=Table::new();
        let mut courses=vec![];
        let (mass,capacity,stomach)=g.rates(Some(i),self.at,None,self.scale,|_,key,reserve,rates,amount|
            courses.push((key.to_owned(),reserve,rates,amount))).ok_or("missing growth profile")?;
        for (key,reserve,rates,amount) in courses{
            let n=self.term("body_need",&key)?;
            let status=n.text("status").at(format_args!("body_need.{key}"))?;
            let st=self.row("status",status)?;
            let mut need=||{
                let mut marks=st.list("stages")?.iter().map(|s|s.fine("minSeverity")).collect::<Result<BTreeSet<_>,Error>>().at("stages")?;
                let feel=marks.first().map(|&v|mul(tendency,v)).transpose()?;
                let severity=&st["severity"];
                let lethal=if severity["lethal"].is_number(){Some(severity.fine("lethal").at("severity")?)}else{None};
                let revive=match lethal{
                    Some(v)=>{let prev=*marks.range(..v).next_back().ok_or("stages: missing stage below severity.lethal")?;marks.insert(v);Some(prev)},
                    None=>n["overflowTo"].as_str().map(|_|UNIT)
                };
                let (awake,asleep)=rates.unwrap_or_default();
                needs.push(json!({"id":key,"status":status,"reserve":reserve,"awake":awake,"asleep":asleep,"marks":marks,
                    "feel":feel,"lethal":lethal,"revive":revive,"severity":severity.fine("initial").at("severity")?,
                    "overflow":n["overflowTo"],"store":n.fine("storeEfficiency").at(format_args!("body_need.{key}"))?}));
                Ok::<_,Error>(())
            };
            need().at(format_args!("status.{status}"))?;
            daily.insert(key,amount);
        }
        let gait=self.read_rule("travel","localTripGait",text)?;
        let speed=sp.fixed("speedBase").and_then(|base|mul(base,sp["gaits"].fixed(gait).at("gaits")?)).at(format_args!("species.{species}"))?;
        let mut skills=json!({});
        let origin=p["origin"].as_str().map(|v|self.term("origin",v)).transpose()?.map(|v|&v["startingSkills"]);
        for map in origin.into_iter().chain([&p["skills"]]){
            for (key,value) in map.as_object().into_iter().flatten().filter(|(_,v)|v.is_number()){
                let n=fixed(value).at(key).at("skills")?;
                skills[key]=json!({"stored":n,"peak":n,"dayGain":0,"markDay":self.at/self.day,"lastDay":self.at/self.day});
            }
        }
        let stomach=match stomach{Some(n)=>n,None=>self.read_rule("body","stomach",|v|v.fine("immatureL"))?};
        let mut body=json!({"species":species,"mass":mass,"capacity":capacity,"speed":speed,"needs":needs,"stomach":stomach,
            "holdings":[],"grants":[],"household":p["household"].as_str().into_iter().collect::<Vec<_>>(),"skills":skills});
        let b:Body=serde_json::from_value(body.clone()).at("body")?;
        let m:crate::motion::Profile=serde_json::from_value(motion.clone()).at("motion")?;
        body["factors"]=rows(self.table("skill")?,|name,_|Ok(json!(m.factor(&b,None,name,self.scale))))?;
        let wake=b.alarm(self.day,false,true).map(|t|self.at+t);
        Ok((body,daily,wake))
    }
    pub fn buffer(&self,p:&Value)->Result<i64,Error>{
        self.read_rule("economyLedger","sellBuffer",|rule|{
            let pair=|v:&Value|Ok([fine(&v[0])?,fine(&v[1])?]);
            let attr=p["attributes"].fine(rule.text("attr")?).at("person attributes")?;
            let [lo,hi]=rule.field("attrRange",pair)?;
            let [a,b]=rule.field("days",pair)?;
            Ok(a+ratio(b-a,ratio(clamp(attr,lo,hi).at("attrRange")?-lo,UNIT,hi-lo).at("attrRange")?,UNIT)?)
        })
    }
}
