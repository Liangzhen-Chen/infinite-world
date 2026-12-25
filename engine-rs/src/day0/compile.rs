use super::{world::*, Opening,Context,Error,ensure,json as read_doc};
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
        let county=json!({"at":self.at,"scale":self.scale,"day":self.day,"avatar":avatar,"homes":geo.homes,"templates":pop.templates,
            "births":pop.births,"residents":pop.residents,"visitors":pop.visitors,"routes":ledger("externalMarkets")?,"inventory":pop.book.lots,"abandoned":pop.book.abandoned,
            "places":geo.places,"terrain":geo.terrain,"backdrop":geo.backdrop,"items":catalog.items,"sources":geo.sources,
            "usage":pop.usage,"regrowth":{"plots":geo.plots,"flow":get("growth","flow")?,"tick":get("growth","tickMinutes")?},
            "growth":pop.growth,"recipes":catalog.recipes,"phases":geo.phases,"measures":catalog.measures,
            "parameters":parameters,"environment":environment,"reshape":self.reshape(root)?,"learning":self.learning(registry).at("learning")?,
            "actions":actions,"effects":self.dim("_effects")?,"seasons":self.vocab("season")?,"errors":errors});
        Ok(Opening{opening:vec![pop.menu],state,county})
    }
}
