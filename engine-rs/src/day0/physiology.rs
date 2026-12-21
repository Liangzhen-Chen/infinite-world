use super::world::*;
use crate::body::{Body,Table,UNIT,curve,ratio};
use crate::growth::Growth;
use serde_json::{Value,json};
use std::collections::BTreeSet;

impl World<'_>{
    // 创世与运行时共用 Growth 的定点表达式。未知读数在创世时拒绝。
    fn expression(&self,src:&str)->Value{
        let src=src.trim();
        for ops in [['+','-'],['*','/']]{
            if let Some(i)=src.rfind(ops){
                let kind=match src.as_bytes()[i]{b'+'=>"Add",b'-'=>"Sub",b'*'=>"Mul",_=>"Div"};
                let (l,r)=(&src[..i],&src[i+1..]);
                return json!({(kind):[self.expression(l),self.expression(r)]});
            }
        }
        match src {
            "need0"=>json!("Base"),"subject.massKg"=>json!("Mass"),"subject.fatKg"=>json!("Fat"),
            _=>json!({"Const":if let Some(path)=src.strip_prefix("rules."){
                let (table,key)=path.split_once('.').unwrap();
                fixed(self.get(table,key))
            }else{fixed(&serde_json::from_str(src).expect("reserve literal"))}})
        }
    }
    pub fn growth(&self)->Value{
        let entries=obj(self.vocab("body_need"));
        let targets:BTreeSet<_>=entries.values().filter_map(|v|v["overflowTo"].as_str()).collect();
        let needs:Vec<_>=entries.iter().map(|(id,v)|{
            let rate=text(&v["needDim"]).strip_prefix("daily").unwrap().strip_suffix("Need").unwrap().to_lowercase();
            json!({"id":id,"rate":rate,"primary":!targets.contains(id.as_str()),
                "ratio":fine(&v["needRatio"]),"asleep":v.get("recoverPerDayAsleep").filter(|v|v.is_number()).map_or(0,fine),
                "formula":self.expression(text(&v["reserveDaysRX"]))})
        }).collect();
        let stages:Vec<_>=list(self.get("life","stages")).iter().map(|v|
            ["relMaturityMin","relAgeMin","foodFactor","sleepFactor"].map(|k|fixed(&v[k]))).collect();
        let m=self.get("body","metabolism");
        json!({"people":[],"curve":points(self.get("life","growthCurve")),"stages":stages,
            "carry":points(&self.get("body","carry")["allometry"]),"food":points(&m["energyCurve"]),
            "water":points(&m["waterCurve"]),"salt":points(self.get("body","saltCurve")),"needs":needs})
    }
    fn order(&self,growth:&Value)->Vec<usize>{
        let defs=list(&growth["needs"]);
        let mut order=vec![];
        for (i,n) in defs.iter().enumerate().filter(|(_,v)|v["primary"]==true){
            let mut chain=vec![i];
            let mut row=n;
            while let Some(id)=self.vocab("body_need")[text(&row["id"])]["overflowTo"].as_str(){
                let index=defs.iter().position(|v|v["id"]==id).expect("need overflow target");
                assert!(!chain.contains(&index),"need overflow cycle");
                chain.push(index);
                row=&defs[index];
            }
            order.extend(chain.into_iter().rev());
        }
        assert_eq!(order.len(),defs.len());
        order
    }
    pub fn profile(&self,id:&str,person:&Value,growth:&Value)->Value{
        let sp=&self.table("species")[text(&person["species"])];
        let plan=&self.table("body_plan")[text(&sp["bodyPlan"])];
        let family=text(&self.dims["body_plan"]["dimensions"]["tissueFractions"]["key"]["vocab"]);
        let fat:i64=obj(&plan["tissueFractions"]).iter().filter(|(key,w)|
            !w.is_null()&&self.vocab(family)[*key]["reserve"]==true).map(|(_,w)|fixed(w)).sum();
        let carry=self.get("body","carry");
        let attr=fixed(&person["attributes"][text(&carry["attr"])]);
        json!({"id":id,"birth":person["birthMinute"],"adult":fixed(&person["adultMassKg"]),"fat":fat,
            "maturity":self.ages(fixed(&sp["maturityYears"])),"lifespan":self.ages(fixed(&person["lifespanYears"])),
            "carry":[fixed(&sp["carryMult"]),curve(&points(&carry["attrCurve"]),attr)],
            "grown":fine(&self.get("body","stomach")["capacityL"][text(&person["sex"])]),
            "mult":fixed(&sp["metabolismMult"]),"sleep":fixed(&sp["sleepHoursPerDay"]),"needs":self.order(growth)})
    }
    pub fn motion(&self,species:&str,growth:&Value)->Value{
        let sp=&self.table("species")[species];
        let plan=&self.table("body_plan")[text(&sp["bodyPlan"])];
        let gait=text(self.get("travel","localTripGait"));
        let mut caps=vec![text(&self.get("body","carry")["cap"]).to_owned(),text(&self.vocab("gait")[gait]["drivenBy"]).to_owned()];
        let skills=rows(self.table("skill"),|_,skill|{
            let weights:Vec<_>=obj(&skill["capabilityWeights"]).iter().filter(|(_,n)|!n.is_null()).map(|(key,w)|{
                if !caps.contains(key){caps.push(key.clone());}
                (caps.iter().position(|v|v==key).unwrap(),fixed(w))
            }).collect();
            json!(weights)
        });
        // 意识与步速、负重沿用同一部位贡献和状态档修正，不能依赖某门技能恰好引用了意识。
        let mind=obj(self.vocab("capability")).iter().find(|(_,v)|v["dimKey"]=="consciousness").unwrap().0;
        if !caps.contains(mind){caps.push(mind.clone());}
        let consciousness=caps.iter().position(|k|k==mind).unwrap();
        let blocks=|status:&str|{
            let row=&self.table("status")[status];
            let family=&self.vocab("status_family")[text(&row["family"])];
            ["suppressesAwake","incapacitating","terminal"].iter().any(|k|family[*k]==true)
        };
        let sleep_blocks=blocks(text(&self.get("health","sleep")["status"]));
        let mut blocking=vec![];
        let defs:Vec<_>=caps.iter().map(|cap|{
            let key=text(&self.vocab("capability")[cap]["dimKey"]);
            let base:i64=list(&plan["parts"]).iter().filter_map(|p|p["contributes"][cap].is_number().then(||fixed(&p["contributes"][cap]))).sum();
            (key,base,&self.dims["body_plan"]["capabilities"][key])
        }).collect();
        let mut axes=vec![];
        let mut sets:Vec<Vec<(&str,&Value)>>=vec![vec![]];
        let applies=|m:&Value,key:&str|text(&m["target"]).split_once('.').is_some_and(|(scope,name)|
            matches!(scope,"body"|"body_plan")&&key==name);
        for (index,i) in self.order(growth).into_iter().enumerate(){
            let status=text(&self.vocab("body_need")[text(&growth["needs"][i]["id"])]["status"]);
            if blocks(status){blocking.push(index);}
            let stages=list(&self.table("status")[status]["stages"]);
            let modifiers:Vec<Vec<_>>=stages.iter().map(|s|s["modifiers"].as_array().into_iter().flatten()
                .filter(|m|defs.iter().any(|(k,_,_)|applies(m,k))).map(|m|(status,m)).collect()).collect();
            if modifiers.iter().all(Vec::is_empty){continue;}
            let floors:Vec<_>=stages.iter().map(|s|fine(&s["minSeverity"])).collect();
            axes.push(json!({"index":index,"status":status,"floors":floors}));
            let mut next=vec![];
            for prior in sets{
                next.push(prior.clone());
                for row in &modifiers{next.push(prior.iter().chain(row).copied().collect());}
            }
            sets=next;
        }
        let table:Vec<_>=list(self.get("modifiers","stackingTable")).iter().map(fixed).collect();
        let values:Vec<Vec<_>>=sets.iter().map(|mods|defs.iter().map(|&(key,base,def)|{
            let mut v=base;
            let mut factors=vec![];
            for &(status,m) in mods{
                if !applies(m,key){continue;}
                let n=fixed(&m["value"]);
                match text(&m["stage"]){ "add"=>v+=n,"mul"=>factors.push((status,n)),_=>panic!("unsupported modifier") }
            }
            factors.sort_by_key(|(id,n)|(-n.abs(),*id));
            for sign in [1,-1]{
                for (i,(_,n)) in factors.iter().filter(|(_,n)|n.signum()==sign).enumerate(){
                    let coef=if def["stacking"]=="penalized"{table.get(i).copied().unwrap_or(0)}else{table[0]};
                    v=mul(v,self.scale+mul(*n,coef));
                }
            }
            v.clamp(fixed(&def["bounds"][0]),fixed(&def["bounds"][1]))
        }).collect()).collect();
        // 所有可达档都过线时省去每拍状态组合寻址。睡眠与压制族仍须逐次判定。
        let awake=fixed(self.get("capacity","awakeMin"));
        let all_awake=values.iter().all(|v|v[consciousness]>=awake);
        json!({"axes":axes,"values":values,"skills":skills,
            "consciousness":consciousness,"awake_min":awake,"all_awake":all_awake,
            "sleep_blocks":sleep_blocks,"blocking":blocking,"floor":fixed(self.get("skill","bodyFloor"))})
    }
    pub fn anatomy(&self,id:&str,p:&Value,g:&Growth,i:usize,profile:&Value,motion:&Value)->(Value,Table<i64>,Option<i64>){
        let species=text(&p["species"]);
        let sp=&self.table("species")[species];
        let response=self.get("health","response");
        let tendency=self.uniform("response",id,"response_tendency",fixed(&response["min"]),fixed(&response["max"]));
        let mut needs=vec![];
        let mut daily=Table::new();
        let (mass,capacity,stomach)=g.rates(Some(i),self.at,None,self.scale,|_,key,reserve,rates,amount|{
            let n=&self.vocab("body_need")[key];
            let status=text(&n["status"]);
            let st=&self.table("status")[status];
            let mut marks:BTreeSet<_>=list(&st["stages"]).iter().map(|s|fine(&s["minSeverity"])).collect();
            let feel=marks.first().map(|&v|mul(tendency,v));
            let lethal=st["severity"]["lethal"].is_number().then(||fine(&st["severity"]["lethal"]));
            let revive=match lethal{
                Some(v)=>{let prev=*marks.range(..v).next_back().expect("missing lower stage");marks.insert(v);Some(prev)},
                None=>n["overflowTo"].as_str().map(|_|UNIT)
            };
            let (awake,asleep)=rates.unwrap_or_default();
            daily.insert(key.to_owned(),amount);
            needs.push(json!({"id":key,"status":status,"reserve":reserve,"awake":awake,"asleep":asleep,"marks":marks,
                "feel":feel,"lethal":lethal,"revive":revive,"severity":fine(&st["severity"]["initial"]),
                "overflow":n["overflowTo"],"store":fine(&n["storeEfficiency"])}));
        }).unwrap();
        let gait=text(self.get("travel","localTripGait"));
        let speed=mul(fixed(&sp["speedBase"]),fixed(&sp["gaits"][gait]));
        let mut skills=json!({});
        let origin=p["origin"].as_str().map(|v|&self.vocab("origin")[v]["startingSkills"]);
        for map in origin.into_iter().chain([&p["skills"]]){
            for (key,value) in map.as_object().into_iter().flatten().filter(|(_,v)|v.is_number()){
                let n=fixed(value);
                skills[key]=json!({"stored":n,"peak":n,"dayGain":0,"markDay":self.at/self.day,"lastDay":self.at/self.day});
            }
        }
        let mut body=json!({"species":species,"mass":mass,"capacity":capacity,"speed":speed,"needs":needs,
            "stomach":stomach.unwrap_or_else(||fine(&self.get("body","stomach")["immatureL"])),
            "holdings":[],"grants":[],"household":p["household"].as_str().into_iter().collect::<Vec<_>>(),"skills":skills});
        let b:Body=serde_json::from_value(body.clone()).unwrap();
        let m:crate::motion::Profile=serde_json::from_value(motion.clone()).unwrap();
        body["factors"]=rows(self.table("skill"),|name,_|json!(m.factor(&b,None,name,self.scale)));
        let wake=b.alarm(self.day,false,true).map(|t|self.at+t);
        assert_eq!(profile["id"],id);
        (body,daily,wake)
    }
    pub fn buffer(&self,p:&Value)->i64{
        let rule=self.get("economyLedger","sellBuffer");
        let attr=fine(&p["attributes"][text(&rule["attr"])]);
        let [lo,hi]=[0,1].map(|i|fine(&rule["attrRange"][i]));
        let [a,b]=[0,1].map(|i|fine(&rule["days"][i]));
        a+ratio(b-a,ratio(attr.clamp(lo,hi)-lo,UNIT,hi-lo),UNIT)
    }
}
