use super::{world::*, Opening,Context,Error,ensure,json as read_doc};
use crate::body::UNIT;
use serde_json::{json,Value};
use std::{path::Path,collections::BTreeSet};

fn actions(root:&Path)->Result<Value,Error>{
    let mut actions=Object::new();
    for p in super::json_files(&root.join("actions"))?{
        for (id,row) in obj(&read_doc(&p)?).at(p.display())?{
            let mut action=row.clone();
            let fields=action.as_object_mut().ok_or_else(||format!("action {id}: expected object"))?;
            if let Some(optional)=fields.remove("optionalSlots"){
                for (key,spec) in obj(&optional).at(format_args!("action {id}: optionalSlots"))?{
                    if action["slots"].as_object_mut().ok_or_else(||format!("action {id}: invalid slots"))?.insert(key.clone(),spec.clone()).is_some(){
                        return Err(format!("duplicate slot {id}.{key}").into());
                    }
                }
            }
            if actions.insert(id.clone(),action).is_some(){return Err(format!("duplicate action {id}").into());}
        }
    }
    Ok(Value::Object(actions))
}

fn calendar(v:&Value)->Result<Value,Error>{
    let rules=v.list("intercalation")?;
    let mut years=1;
    let mut cycles=vec![];
    for r in rules{
        let n=r.int("cycleYears").at("intercalation")?;
        years=lcm(years,n).at("intercalation")?;
        cycles.push(n);
    }
    let mut length=0;
    let mut cycle=vec![];
    for y in 1..=years{
        let mut months=vec![];
        for month in v.list("months")?{
            let mut days=month.int("days").at("months")?;
            let mut extra=None;
            for (r,n) in rules.iter().zip(&cycles){
                if r["afterMonth"]!=month["ordinal"]||!r.list("years").at("intercalation")?.iter().any(|k|*k==(y-1)%n+1){continue;}
                let n=r.int("days").at("intercalation")?;
                match r.text("mode").at("intercalation")?{
                    "month"=>ensure(extra.replace(n).is_none(),format_args!("months: two leap months after {}",month["ordinal"]))?,
                    "days"=>days+=n,
                    other=>return Err(format!("unsupported intercalation {other}").into()),
                }
            }
            for (leap,n) in [(false,Some(days)),(true,extra)]{
                if let Some(n)=n{
                    length+=n;
                    months.push(json!({"month":month["ordinal"],"leap":leap,"days":n}));
                }
            }
        }
        cycle.push(months);
    }
    ensure(length>0,"months: expected positive year length")?;
    ensure(v.int("weekDays")?>0,"weekDays: expected positive integer")?;
    Ok(json!({"cycle":cycle,"length":length,"weekDays":v["weekDays"],"dayStart":v["dayStart"],
        "epochMinute":v["epochMinute"],"dayParts":v["dayParts"]}))
}

impl World<'_>{
    fn learning(&self,registry:&Value)->Result<Value,Error>{
        let practice=self.term("learn_source",self.read_rule("crafting","practiceSource",text)?)?;
        let header=&self.dim("person")?["dimensions"]["skills"];
        let spec=registry.list("rows").at("registry")?.iter().find(|v|v["code"]=="skill").ok_or("registry: missing skill table")?;
        let units=spec["type"]["practiceCurve"].text("x").at("registry.skill.type.practiceCurve")?;
        let unit=ratio(*lookup(&self.units,"unit",units)?,1,*lookup(&self.units,"unit","minute")?)?;
        let skills=rows(self.table("skill")?,|id,row|{
            let decay=if row["rustPerDay"].is_number(){Some([row.fixed("rustPerDay")?,row.int("rustGraceDays")?,row.fixed("rustFloor")?])}else{None};
            let mut transfer=vec![];
            for (group,f) in row["transfer"].as_object().into_iter().flatten(){
                if f.is_null(){continue;}
                for skill in self.row("skill_group",group)?.list("members").at(format_args!("skill_group.{group}"))?{
                    if skill!=id{transfer.push((skill,fixed(f).at(group).at("transfer")?));}
                }
            }
            Ok(json!({"decay":decay,"transfer":transfer}))
        }).at("skill")?;
        let bands=self.read_rule("crafting","confidenceBands",|v|list(v)?.iter().map(|b|Ok((b.fixed("upTo")?,&b["label"]))).collect::<Result<Vec<_>,Error>>())?;
        let quantum=header.int("precision").at("person.dimensions.skills").and_then(|n|
            u32::try_from(n).ok().and_then(|n|10i64.checked_pow(n)).and_then(|n|self.scale.checked_div(n))
                .ok_or_else(||format!("person.dimensions.skills: precision out of range {n}").into()))?;
        let gap=if practice["challenge"]==true{Some(practice.points("gapCurve").at("learn_source")?)}else{None};
        let bounds=header.field("bounds",|v|Ok([fixed(&v[0])?,fixed(&v[1])?])).at("person.dimensions.skills")?;
        Ok(json!({"minutes":unit,"practice":self.read_rule("skill","practiceCurve",points)?,
            "rust":self.read_rule("skill","rustCurve",points)?,"rate":practice.fixed("rate").at("learn_source")?,
            "gap":gap,"bounds":bounds,"quantum":quantum,"bands":bands,"skills":skills,
            "ranks":rows(self.vocab("sband")?,|_,r|Ok(json!(r.fixed("minScore")?))).at("sband")?}))
    }

    fn reshape(&self,root:&Path)->Result<Value,Error>{
        let path=root.join("ontology/state-owners.d");
        let knowing=read_doc(&path.join("social.json"))?;
        let minds=read_doc(&path.join("act.json"))?;
        let cognition=&knowing["stateKeys"]["knowing"]["subjectRecords"]["knowing.*"]["recordClass"];
        let mind=&minds["stateKeys"]["minds"]["subjectRecords"];
        let since=&mind["minds.*.since"]["recordClass"];
        ensure(cognition==since,format_args!("state-owners.d: knowing.* recordClass {cognition} differs from minds.*.since {since}"))?;
        let mut out=json!({"water":self.read_rule("reshape","waterFraction",fine)?,"root":self.dim("place")?["gridSpaces"][0]["root"],
            "records":self.get("terminate","records")?,"cognition":cognition,"activity":mind["minds.*.wake"]["recordClass"]});
        for k in ["core","matter","stockGramsPerDay","ambientGramsPerDay","tickMinutes"]{out[k]=self.get("reshape",k)?.clone();}
        Ok(out)
    }
    fn primitives(&self,id:&str,action:&Value)->Result<(),Error>{
        for effect in action["effects"].list("success").at("effects")?{
            let family=effect.text("family").at("effects.success")?;
            let outputs=self.dim("_effects")?[family]["outputs"].as_array().filter(|a|!a.is_empty())
                .ok_or_else(||format!("missing effect output {id}.{family}"))?;
            for primitive in outputs{
                match primitive.text("op").at(format_args!("_effects.{family}.outputs"))?{
                    "time"|"await"|"sleep"|"create"|"walk"|"ingest"|"ingest.stock"|"move"|"stow"|
                    "holding.open"|"take"|"provision"|"craft"|"offer.accept"|"offer.cancel"|
                    "offer.counter"|"offer.post"|"offer.renew"|"obligation.post"|"obligation.accept"|
                    "obligation.fulfill"|"obligation.cancel"=>{},
                    op=>return Err(format!("unknown primitive {op} in {id}.{family}").into()),
                }
            }
        }
        Ok(())
    }
    // 动态身体状态的定义表。反常识的数据在这里退回，运行时不再逐项设防。
    fn statuses(&self,motion:&Value)->Result<Value,Error>{
        let blood=|key:&str|self.read_rule("death","bloodLoss",|v|v.fine(key));
        let (above,exsanguinated)=(blood("incapacitatingAbove")?,blood("lethal")?);
        let pain=self.read_rule("health","painBands",|v|{
            let floors=v.list("floors")?.iter().map(fine).collect::<Result<Vec<_>,Error>>().at("floors")?;
            ensure(floors.first().is_some_and(|&n|n>0)&&floors.windows(2).all(|w|w[0]<w[1]),"floors: expected positive increasing bands")?;
            Ok(json!({"symptom":v.text("symptom")?,"floors":floors}))
        })?;
        let felt=pain["floors"][0].as_i64().ok_or("health.painBands: missing floors")?;
        let mut defs=Object::new();
        for (id,row) in obj(self.table("status")?)?.iter().filter(|(_,r)|!r["course"].is_null()){
            let def=self.status(row,above,exsanguinated,felt,motion).at(format_args!("status.{id}"))?;
            defs.insert(id.clone(),def);
        }
        let count=|key:&str|defs.values().filter(|d|d[key]==true).count();
        ensure(count("bloodVolume")<=1&&(count("bleeds")==0||count("bloodVolume")==1),"status: bleeding needs exactly one bloodVolume status")?;
        let mut plans=Object::new();
        for species in obj(motion)?.keys(){
            let body=self.row("species",species)?.text("bodyPlan").at(format_args!("species.{species}"))?;
            plans.insert(species.clone(),self.parts(self.row("body_plan",body)?).at(format_args!("body_plan.{body}"))?);
        }
        let constitutions=self.read_rule("constitution","kinds",|v|rows(v,|_,kind|{
            let mods=self.modifiers(kind)?;
            ensure(mods.iter().any(|m|m.1>0)&&mods.iter().any(|m|m.1<0),"modifiers: a constitution needs both a strength and a weakness")?;
            Ok(json!(mods))
        }))?;
        Ok(json!({"defs":defs,"plans":plans,"constitutions":constitutions,"caps":obj(self.vocab("capability")?)?.len(),"pain":pain,
            "lostBelow":self.read_rule("body","integrity",|v|v.fine("lostBelow"))?}))
    }
    fn modifiers(&self,v:&Value)->Result<Vec<(usize,i64)>,Error>{
        v.list("modifiers")?.iter().map(|m|{
            let target=m.text("target")?;
            let key=target.strip_prefix("body.").ok_or_else(||format!("expected body.<capability>, found {target}"))?;
            let (cap,_)=obj(self.vocab("capability")?)?.iter().find(|(_,c)|c["dimKey"]==key).ok_or_else(||format!("unknown capability {target}"))?;
            ensure(m["stage"]=="mul"&&self.dim("body_plan")?["capabilities"][key]["stacking"]!="penalized",format_args!("{target}: dynamic modifiers must be unpenalized mul"))?;
            let n=m.fixed("value")?;
            ensure(n> -self.scale,format_args!("{target}: factor must stay positive, found {}",m["value"]))?;
            Ok((self.capability(cap)?,n))
        }).collect::<Result<_,Error>>().at("modifiers")
    }
    fn parts(&self,plan:&Value)->Result<Value,Error>{
        let parts=plan.list("parts")?;
        let mut sum=0;
        let mut out:Vec<Value>=vec![];
        for p in parts{
            let id=p.text("id").at("parts")?;
            let row=||{
                let parent=if p["parent"].is_null(){None}else{Some(out.iter().position(|q|q["id"]==p["parent"]).ok_or("parent: expected an earlier part")?)};
                let share=|key:&str|p.fine(key).and_then(|n|{ensure(n>=0,format_args!("{key}: expected nonnegative number, found {}",p[key]))?;Ok(n)});
                Ok::<_,Error>(json!({"id":id,"parent":parent,"size":share("sizeFraction")?,"perfusion":share("perfusion")?,
                    "sensitivity":share("sensitivity")?,"vital":p["vital"]}))
            };
            let row=row().at(format_args!("parts.{id}"))?;
            sum+=row.int("size")?;
            out.push(row);
        }
        ensure(sum==UNIT,format_args!("parts: sizeFraction must sum to 1, found {}",sum as f64/UNIT as f64))?;
        Ok(json!(out))
    }
    fn status(&self,row:&Value,above:i64,exsanguinated:i64,felt:i64,motion:&Value)->Result<Value,Error>{
        let course=&row["course"];
        let flag=|key:&str|course[key].as_bool().ok_or_else(||Error::from(format!("course.{key}: expected boolean, found {}",course[key])));
        let (singleton,bleeds,volume,perceives)=(flag("singleton")?,flag("bleeds")?,flag("bloodVolume")?,flag("perceptionOnly")?);
        let on_part=match course.text("scope").at("course")?{
            "part"=>true,"whole"=>false,
            other=>return Err(format!("course.scope: expected part or whole, found {other}").into()),
        };
        let lethal=match row["severity"].get("lethal").ok_or("severity: missing lethal")?{
            Value::Null=>volume.then_some(exsanguinated),
            _ if volume=>return Err("severity.lethal: blood loss reads death.bloodLoss".into()),
            v=>Some(fine(v).at("severity.lethal")?),
        };
        ensure(lethal.is_none_or(|n|(1..=UNIT).contains(&n)),"severity.lethal: expected a fraction above zero")?;
        let rows=row.list("stages")?;
        let mut stages:Vec<Value>=vec![];
        // 每档的下界、净速率与流血速率。
        let mut course_of:Vec<[i64;3]>=vec![];
        for s in rows{
            let mut stage=||{
                let share=|key:&str|{
                    let n=s.fine(key)?;
                    ensure(n>=0,format_args!("{key}: expected nonnegative number, found {}",s[key]))?;
                    Ok::<_,Error>(n)
                };
                let extra=|key:&str|if s[key].is_null(){Ok(0)}else{share(key)};
                let (floor,rate,bleed)=(share("minSeverity")?,share("growPerDay")?/self.day-share("healPerDay")?/self.day,extra("bleedPerDay")?/self.day);
                let (loss,hurt,mods)=(extra("partLoss")?,extra("pain")?,self.modifiers(s)?);
                let bands=|key:&str|{
                    let list=if s[key].is_null(){&[][..]}else{s.list(key)?};
                    for b in list{b.text("id").at(key)?;ensure(b.int("band").at(key)?>0,format_args!("{key}: expected positive band"))?;}
                    Ok::<_,Error>(list)
                };
                let (symptoms,signs)=(bands("symptoms")?,bands("signs")?);
                let perception=if perceives{
                    ensure(mods.is_empty()&&symptoms.is_empty(),"perceptionOnly allows no modifiers or symptoms")?;
                    s.field("perception",|p|{
                        let mut out=Object::new();
                        for key in ["analgesia","fineManipulation","radius","viewCone"]{
                            let n=p.fixed(key)?;
                            ensure((0..=self.scale).contains(&n),format_args!("{key}: expected fraction, found {}",p[key]))?;
                            out.insert(key.into(),json!(n));
                        }
                        Ok(Value::Object(out))
                    })?
                }else{
                    ensure(s["perception"].is_null(),"perception: only perceptionOnly statuses have it")?;
                    Value::Null
                };
                ensure(!symptoms.is_empty()||hurt>=felt||mods.is_empty()&&bleed==0&&loss==0,"a stage with effects must be felt")?;
                course_of.push([floor,rate,bleed]);
                stages.push(json!({"floor":floor,"rate":rate,"bleed":bleed,"loss":loss,"pain":hurt,"mods":mods,"perception":perception,
                    "symptoms":symptoms,"signs":signs}));
                Ok::<_,Error>(())
            };
            stage().at(format_args!("stages.{}",s["id"].as_str().unwrap_or("?")))?;
        }
        ensure(course_of.first().is_some_and(|s|s[0]==0)&&course_of.windows(2).all(|w|w[0][0]<w[1][0]),"stages: minSeverity must start at 0 and increase")?;
        ensure(course_of.len()<=usize::from(u8::MAX),"stages: too many")?;
        ensure(bleeds==course_of.iter().any(|s|s[2]>0),"course.bleeds: must match bleedPerDay")?;
        ensure(!(bleeds&&volume),"course: blood loss cannot itself bleed")?;
        for w in course_of.windows(2){
            let ([_,low,ooze],[_,high,flow])=(w[0],w[1]);
            ensure(!(low>0&&high<0),"stages: grows below and heals above the same boundary")?;
            ensure(!(low>0&&flow>ooze||high<0&&ooze>flow),"stages: bleeding must not increase by itself")?;
            ensure(!volume||high>=low,"stages: blood must not refill faster when more is lost")?;
        }
        let incapacitating=match &course["incapacitatingStage"]{
            Value::Null=>None,
            v=>Some(rows.iter().position(|s|s["id"]==*v).ok_or_else(||format!("course.incapacitatingStage: unknown stage {v}"))?),
        };
        if volume{
            ensure(singleton&&!on_part&&!perceives,"course: blood loss is one row for the whole body")?;
            let i=incapacitating.filter(|&i|i>0).ok_or("course.incapacitatingStage: blood loss needs one above the first stage")?;
            ensure(course_of[i][0]>above&&course_of[i-1][0]<=above,"course.incapacitatingStage: must be the first stage above death.bloodLoss.incapacitatingAbove")?;
            ensure(lethal.is_some_and(|n|n>course_of[i][0]),"death.bloodLoss.lethal: must exceed the incapacitating stage")?;
            // 本来清醒的人，失血未到失能档时仍须清醒。
            for (species,m) in obj(motion)?{
                let (mind,awake)=(m.int("consciousness")? as usize,m.int("awake_min")?);
                let cap=&m["caps"][mind];
                for (s,name) in stages[..i].iter().zip(rows){
                    for values in m.list("values")?{
                        let before=int(&values[mind])?;
                        let mut after=before;
                        for n in s.list("mods")?.iter().filter(|n|n[0]==*cap){after=mul(after,self.scale+int(&n[1])?)?;}
                        ensure(before<awake||after>=awake,format_args!("stages.{}: {species} would lose consciousness below the incapacitating stage",name["id"]))?;
                    }
                }
            }
        }
        Ok(json!({"onPart":on_part,"singleton":singleton,"bleeds":bleeds,"bloodVolume":volume,"perceptionOnly":perceives,
            "incapacitating":incapacitating,"lethal":lethal,"stages":stages}))
    }
    pub fn compile(&self,root:&Path,registry:&Value)->Result<Opening,Error>{
        let actions=actions(root)?;
        for (id,action) in obj(&actions)?{self.primitives(id,action).at(format_args!("action {id}"))?;}
        let avatar=self.avatar()?;
        let mut species=self.playable()?;
        species.extend(obj(self.table("person")?)?.values().filter_map(|p|p["species"].as_str()));
        let catalog=self.catalog(&species)?;
        let bake=read_doc(&root.join("bake/grid-w0.json"))?;
        let geo=self.geography(&bake,&read_doc(&root.join("geo/biomes.json"))?,&catalog,&avatar)?;
        let pop=self.population(&geo,&catalog,&avatar,&species,&actions)?;
        let statuses=self.statuses(&pop.motion)?;
        let get=|t:&str,k:&str|self.get(t,k);
        let ledger=|k:&str|get("economyLedger",k);
        let mut methods=Object::new();
        for r in lookup(self.rules,"table","harvestMethods")?.list("rows").at("harvestMethods")?{
            let key=r.text("key").at("harvestMethods")?;
            let v=&r["value"];
            methods.insert(key.into(),json!({"kinds":v["stockKinds"],"rate":v.fixed("rateKgPerMinute").at(format_args!("harvestMethods.{key}"))?}));
        }
        let emptying=self.read_rule("body","stomach",|v|v.field("emptying",|v|rows(v,|_,v|{
            let points=list(v)?.iter().map(|p|Ok([int(&p[0])?,fine(&p[1])?])).collect::<Result<Vec<_>,Error>>()?;
            Ok(json!(points))
        })))?;
        let parameters=json!({
            "roads":geo.roads,"region":self.read_rule("grid","regionCellM",fixed)?,"metre":self.read_rule("grid","cellM",fixed)?,
            "km":get("travel","routeLengthUnitM")?,"year":get("astro","yearDays")?,"digits":self.digits,
            "stability":get("knowing","stabilityMinutes")?,"reinforce":self.read_rule("knowing","reinforce",fine)?,"emptying":emptying,
            "pace":self.read_rule("body","intake",|v|v.field("paceKgPerMinute",|v|rows(v,|_,v|Ok(json!(fixed(v)?)))))?,
            "speed":self.read_rule("body","carry",|v|v.points("speedCurve"))?,"motion":pop.motion,
            "mastery":self.read_rule("crafting","masteryTimeCurve",points)?,"spill":self.read_rule("crafting","skillYieldCurve",points)?,
            "failure":self.read_rule("crafting","gapFailCurve",points)?,"methods":methods,"max":get("act","advanceMaxMinutes")?,
            "stow":get("social","stow")?,"outfit":get("social","outfit")?,"turn":ledger("bargainTurnMinutes")?,
            "market":ledger("marketDay")?,"history":get("valuation","tradeWindowMinutes")?,
            "escrow":get("polity","rolesPurposes")?["escrow"],
            "directions":rows(self.vocab("stow_direction")?,|_,v|Ok(v["handler"].clone()))?,
            "expiry":ledger("offerDefaultMinutes")?,"tick":get("health","tickMinutes")?,"seat":get("control","seatKind")?
        });
        let weather=rows(self.vocab("weather")?,|id,v|{
            let curve=format!("env.seasonCurve.{id}");
            ensure(v["weightRX"]==curve,format_args!("weightRX: expected {curve}, found {}",v["weightRX"]))?;
            Ok(v.clone())
        }).at("weather")?;
        let environment=json!({"calendars":rows(self.vocab("calendar")?,|_,v|calendar(v)).at("calendar")?,"climate":geo.climate,
            "weather":weather,"terms":self.vocab("solar_term")?,"dist":self.dim("_distributions")?,
            "tables":get("detNumeric","fnTables")?,"tilt":self.read_rule("astro","axialTiltDeg",fixed)?,
            "polar":self.read_rule("astro","polarLatitudeCapDeg",fixed)?,"turn":self.read_rule("grid","fullTurnDeg",fixed)?,
            "anchorDays":get("weather","anchorDays")?,"weightScale":get("weather","weightScale")?,"persistBase":get("weather","persistBase")?});
        let errors:Vec<String>=serde_json::from_str(include_str!("../error-codes.json")).at("error-codes.json")?;
        ensure(errors.len()==errors.iter().collect::<BTreeSet<_>>().len(),"error-codes.json: duplicate code")?;
        let state=json!({"genesis":{"genesisMinute":self.at,"worldSeed":self.seed,"openingMinute":self.at},
            "clock":{"minute":self.at},"growth":rows(&geo.plots,|_,v|Ok(v["initial"].clone()))?});
        // play、opportunities 仍按模板采样，原生回归仍读 avatar。待其迁到完整 births
        // 与受控席位，并逐项验清所有合法开局后一起撤去这两个兼容字段。
        let hour=*lookup(&self.units,"unit","hour")?;
        let minute=*lookup(&self.units,"unit","minute")?;
        ensure(hour>0&&hour%minute==0,"hour must contain whole minutes")?;
        let county=json!({"at":self.at,"scale":self.scale,"day":self.day,"minutes_per_hour":hour/minute,"avatar":avatar,"homes":geo.homes,"templates":pop.templates,
            "births":pop.births,"residents":pop.residents,"visitors":pop.visitors,"routes":ledger("externalMarkets")?,"inventory":pop.book.lots,"abandoned":pop.book.abandoned,
            "opening_stock":pop.opening_stock,"unmaterialized":ledger("unmaterialized")?,
            "places":geo.places,"terrain":geo.terrain,"backdrop":geo.backdrop,"items":catalog.items,"sources":geo.sources,
            "usage":pop.usage,"regrowth":{"plots":geo.plots,"flow":get("growth","flow")?,"tick":get("growth","tickMinutes")?},
            "growth":pop.growth,"statuses":statuses,"recipes":catalog.recipes,"phases":geo.phases,"measures":catalog.measures,
            "parameters":parameters,"environment":environment,"reshape":self.reshape(root)?,"learning":self.learning(registry).at("learning")?,
            "actions":actions,"effects":self.dim("_effects")?,"seasons":self.vocab("season")?,"errors":errors});
        Ok(Opening{opening:vec![pop.menu],state,county})
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::body::Table;

    // 每例只改真实定义的一处，须退回并指明出处。
    #[test]
    fn absurd_status_definitions_are_refused(){
        let (_,mut rules)=super::super::load_rules(Path::new("../world")).unwrap();
        fn check(rules:&Table<Value>,dims:Option<Table<Value>>,motion:Option<&Value>)->(Result<Value,Error>,Table<Value>,Value){
            let mut w=World::read(Path::new("../world"),rules).unwrap();
            let motion=motion.cloned().unwrap_or_else(||{
                let growth=w.growth().unwrap();
                json!(w.playable().unwrap().into_iter().map(|s|(s.to_owned(),w.motion(s,&growth).unwrap())).collect::<Object>())
            });
            if let Some(dims)=dims{w.dims=dims;}
            (w.statuses(&motion),std::mem::take(&mut w.dims),motion)
        }
        let (sound,dims,motion)=check(&rules,None,None);
        let sound:crate::body::Statuses=serde_json::from_value(sound.unwrap()).unwrap();
        assert!(sound.sound());
        let refuse=|table:&str,change:&dyn Fn(&mut Value),parts:&[&str]|{
            let mut dims=dims.clone();
            change(&mut dims.get_mut(table).unwrap()["rows"]);
            let error=check(&rules,Some(dims),Some(&motion)).0.expect_err("absurd data was accepted").to_string();
            println!("REFUSED {error}");
            for part in parts{assert!(error.contains(part),"{error:?} does not name {part:?}");}
        };
        let blood="status_bloodloss";
        refuse("status",&|r|{r["status_wound_rot"]["severity"].as_object_mut().unwrap().remove("lethal").unwrap();},&["status.status_wound_rot","missing lethal"]);
        refuse("status",&|r|r[blood]["severity"]["lethal"]=json!(0.9),&[blood,"death.bloodLoss"]);
        refuse("status",&|r|r["status_cut"]["stages"][0]["healPerDay"]=json!(-1),&["status_cut","stage_shallow","healPerDay","nonnegative"]);
        refuse("status",&|r|r["status_bleeding"]["stages"][1]["bleedPerDay"]=json!(-1),&["status_bleeding","bleedPerDay"]);
        // 三级被配成失能，或三级把清醒的人压到昏迷，都算配错。
        refuse("status",&|r|r[blood]["course"]["incapacitatingStage"]=json!("stage_blood_3"),&[blood,"incapacitatingStage"]);
        refuse("status",&|r|r[blood]["stages"][2]["modifiers"][0]["value"]=json!(-0.6),&[blood,"stage_blood_3","lose consciousness"]);
        refuse("status",&|r|r[blood]["course"]["incapacitatingStage"]=Value::Null,&[blood,"incapacitatingStage"]);
        refuse("status",&|r|r["status_cut"]["stages"][1]["pain"]=json!(0),&["status_cut","must be felt"]);
        refuse("status",&|r|r["status_arousal"]["stages"][1]["modifiers"]=json!([{"target":"body.moving","stage":"mul","value":0.1}]),&["status_arousal","perceptionOnly"]);
        refuse("status",&|r|r["status_bleeding"]["stages"][0]["growPerDay"]=json!(9),&["status_bleeding","stages"]);
        refuse("status",&|r|{r.as_object_mut().unwrap().remove(blood).unwrap();},&["bloodVolume"]);
        refuse("body_plan",&|r|r["body_humanoid"]["parts"][0]["sizeFraction"]=json!(0.5),&["body_humanoid","sizeFraction must sum to 1"]);
        refuse("body_plan",&|r|{r["body_humanoid"]["parts"][1].as_object_mut().unwrap().remove("perfusion").unwrap();},&["bpart_head","perfusion"]);
        // 规则表里的失血线与异体种类。
        let mut edit=|table:&str,key:&str,value:Value,parts:&[&str]|{
            let row=rules.get_mut(table).unwrap()["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]==key).unwrap();
            let kept=std::mem::replace(&mut row["value"],value);
            let error=check(&rules,Some(dims.clone()),Some(&motion)).0.expect_err("absurd rule was accepted").to_string();
            for part in parts{assert!(error.contains(part),"{error:?} does not name {part:?}");}
            rules.get_mut(table).unwrap()["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]==key).unwrap()["value"]=kept;
        };
        edit("death","bloodLoss",json!({"incapacitatingAbove":0.4}),&["death.bloodLoss","lethal"]);
        edit("death","bloodLoss",json!({"incapacitatingAbove":0.3,"lethal":0.5}),&[blood,"incapacitatingAbove"]);
        edit("death","bloodLoss",json!({"incapacitatingAbove":0.4,"lethal":0.4}),&[blood,"lethal"]);
        edit("constitution","kinds",json!({"constitution_free":{"modifiers":[{"target":"body.moving","stage":"mul","value":0.1}]}}),&["constitution_free","weakness"]);
    }
}
