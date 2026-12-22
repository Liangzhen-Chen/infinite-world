use super::{world::*, Opening,Error,json as read_doc};
use serde_json::{json,Value};
use std::{path::Path,collections::BTreeSet};

fn actions(root:&Path)->Result<Value,Error>{
    let mut actions=Object::new();
    for entry in std::fs::read_dir(root.join("actions"))?{
        let p=entry?.path();
        if !p.extension().is_some_and(|e|e=="json"){continue;}
        for (id,row) in obj(&read_doc(&p)?){
            let mut action=row.clone();
            if let Some(optional)=action.as_object_mut().unwrap().remove("optionalSlots"){
                for (key,spec) in obj(&optional){
                    if action["slots"].as_object_mut().ok_or("invalid slots")?.insert(key.clone(),spec.clone()).is_some(){
                        return Err(format!("duplicate slot {id}.{key}").into());
                    }
                }
            }
            if actions.insert(id.clone(),action).is_some(){return Err(format!("duplicate action {id}").into());}
        }
    }
    Ok(Value::Object(actions))
}

fn calendar(v:&Value)->Value{
    let rules=list(&v["intercalation"]);
    let mut years=1;
    for r in rules{
        let n=int(&r["cycleYears"]);
        let (mut a,mut b)=(years,n);
        while b!=0{(a,b)=(b,a%b);}
        years=years/a*n;
    }
    let mut length=0;
    let cycle:Vec<_>=(1..=years).map(|y|{
        let mut months=vec![];
        for month in list(&v["months"]){
            let mut days=int(&month["days"]);
            let mut extra=None;
            for r in rules{
                if r["afterMonth"]!=month["ordinal"]||!list(&r["years"]).iter().any(|k|*k==(y-1)%int(&r["cycleYears"])+1){continue;}
                match text(&r["mode"]){
                    "month"=>assert!(extra.replace(int(&r["days"])).is_none()),
                    "days"=>days+=int(&r["days"]),
                    other=>panic!("unsupported intercalation {other}"),
                }
            }
            for (leap,n) in [(false,Some(days)),(true,extra)]{
                if let Some(n)=n{
                    length+=n;
                    months.push(json!({"month":month["ordinal"],"leap":leap,"days":n}));
                }
            }
        }
        months
    }).collect();
    assert!(length>0&&int(&v["weekDays"])>0);
    json!({"cycle":cycle,"length":length,"weekDays":v["weekDays"],"dayStart":v["dayStart"],
        "epochMinute":v["epochMinute"],"dayParts":v["dayParts"]})
}

impl World<'_>{
    fn learning(&self,registry:&Value)->Value{
        let practice=&self.vocab("learn_source")[text(self.get("crafting","practiceSource"))];
        let header=&self.dims["person"]["dimensions"]["skills"];
        let spec=list(&registry["rows"]).iter().find(|v|v["code"]=="skill").unwrap();
        let units=text(&spec["type"]["practiceCurve"]["x"]);
        let skills=rows(self.table("skill"),|id,row|{
            let decay=row["rustPerDay"].is_number().then(||[fixed(&row["rustPerDay"]),int(&row["rustGraceDays"]),fixed(&row["rustFloor"])]);
            let mut transfer=vec![];
            for (group,f) in row["transfer"].as_object().into_iter().flatten(){
                if f.is_null(){continue;}
                for skill in list(&self.table("skill_group")[group]["members"]){
                    if skill!=id{transfer.push((skill,fixed(f)));}
                }
            }
            json!({"decay":decay,"transfer":transfer})
        });
        let bands:Vec<_>=list(self.get("crafting","confidenceBands")).iter().map(|b|(fixed(&b["upTo"]),&b["label"])).collect();
        json!({"minutes":self.units[units]/self.units["minute"],"practice":points(self.get("skill","practiceCurve")),
            "rust":points(self.get("skill","rustCurve")),"rate":fixed(&practice["rate"]),
            "gap":(practice["challenge"]==true).then(||points(&practice["gapCurve"])),
            "bounds":([0usize,1].map(|k|fixed(&header["bounds"][k]))),"quantum":self.scale/10i64.pow(int(&header["precision"]) as u32),
            "bands":bands,"skills":skills,"ranks":rows(self.vocab("sband"),|_,r|json!(fixed(&r["minScore"])))})
    }

    fn reshape(&self,root:&Path)->Result<Value,Error>{
        let path=root.join("ontology/state-owners.d");
        let knowing=read_doc(&path.join("social.json"))?;
        let minds=read_doc(&path.join("act.json"))?;
        let cognition=&knowing["stateKeys"]["knowing"]["subjectRecords"]["knowing.*"]["recordClass"];
        let mind=&minds["stateKeys"]["minds"]["subjectRecords"];
        assert_eq!(*cognition,mind["minds.*.since"]["recordClass"]);
        let mut out=json!({"water":fine(self.get("reshape","waterFraction")),"root":self.dims["place"]["gridSpaces"][0]["root"],
            "records":self.get("terminate","records"),"cognition":cognition,"activity":mind["minds.*.wake"]["recordClass"]});
        for k in ["core","matter","stockGramsPerDay","ambientGramsPerDay","tickMinutes"]{out[k]=self.get("reshape",k).clone();}
        Ok(out)
    }
    pub fn compile(&self,root:&Path,registry:&Value)->Result<Opening,Error>{
        let actions=actions(root)?;
        for (id,action) in obj(&actions){
            for effect in list(&action["effects"]["success"]){
                let family=text(&effect["family"]);
                let outputs=self.dims["_effects"][family]["outputs"].as_array().filter(|a|!a.is_empty())
                    .ok_or_else(||format!("missing effect output {id}.{family}"))?;
                for primitive in outputs{
                    match text(&primitive["op"]){
                        "time"|"await"|"sleep"|"create"|"walk"|"ingest"|"ingest.stock"|"move"|"stow"|
                        "holding.open"|"take"|"provision"|"craft"|"offer.accept"|"offer.cancel"|
                        "offer.counter"|"offer.post"|"offer.renew"|"obligation.post"|"obligation.accept"|
                        "obligation.fulfill"|"obligation.cancel"=>{},
                        op=>return Err(format!("unknown primitive {op} in {id}.{family}").into()),
                    }
                }
            }
        }
        let avatar=self.avatar();
        let mut species=self.playable();
        species.extend(obj(self.table("person")).values().filter_map(|p|p["species"].as_str()));
        let catalog=self.catalog(&species);
        let bake=read_doc(&root.join("bake/grid-w0.json"))?;
        let geo=self.geography(&bake,&read_doc(&root.join("geo/biomes.json"))?,&catalog,&avatar);
        let pop=self.population(&geo,&catalog,&avatar,&species,&actions);
        let get=|t:&str,k:&str|self.get(t,k);
        let ledger=|k:&str|get("economyLedger",k);
        let methods: Object=list(&self.rules["harvestMethods"]["rows"]).iter().map(|r|{
            let v=&r["value"];
            (text(&r["key"]).into(),json!({"kinds":v["stockKinds"],"rate":fixed(&v["rateKgPerMinute"])}))
        }).collect();
        let emptying=rows(&get("body","stomach")["emptying"],|_,v|{
            let points:Vec<_>=list(v).iter().map(|p|[int(&p[0]),fine(&p[1])]).collect();
            json!(points)
        });
        let parameters=json!({
            "roads":geo.roads,"region":fixed(get("grid","regionCellM")),"metre":fixed(get("grid","cellM")),
            "km":get("travel","routeLengthUnitM"),"year":get("astro","yearDays"),"digits":self.digits,
            "stability":get("knowing","stabilityMinutes"),"reinforce":fine(get("knowing","reinforce")),"emptying":emptying,
            "pace":rows(&get("body","intake")["paceKgPerMinute"],|_,v|json!(fixed(v))),
            "speed":points(&get("body","carry")["speedCurve"]),"motion":pop.motion,
            "mastery":points(get("crafting","masteryTimeCurve")),"spill":points(get("crafting","skillYieldCurve")),
            "failure":points(get("crafting","gapFailCurve")),"methods":methods,"max":get("act","advanceMaxMinutes"),
            "stow":get("social","stow"),"outfit":get("social","outfit"),"turn":ledger("bargainTurnMinutes"),
            "market":ledger("marketDay"),"history":get("valuation","tradeWindowMinutes"),
            "escrow":get("polity","rolesPurposes")["escrow"],
            "directions":rows(self.vocab("stow_direction"),|_,v|v["handler"].clone()),
            "expiry":ledger("offerDefaultMinutes"),"tick":get("health","tickMinutes"),"seat":get("control","seatKind")
        });
        let weather=rows(self.vocab("weather"),|id,v|{
            assert_eq!(v["weightRX"],format!("env.seasonCurve.{id}"));v.clone()
        });
        let environment=json!({"calendars":rows(self.vocab("calendar"),|_,v|calendar(v)),"climate":geo.climate,
            "weather":weather,"terms":self.vocab("solar_term"),"dist":self.dims["_distributions"],
            "tables":get("detNumeric","fnTables"),"tilt":fixed(get("astro","axialTiltDeg")),
            "polar":fixed(get("astro","polarLatitudeCapDeg")),"turn":fixed(get("grid","fullTurnDeg")),
            "anchorDays":get("weather","anchorDays"),"weightScale":get("weather","weightScale"),"persistBase":get("weather","persistBase")});
        let errors:Vec<String>=serde_json::from_str(include_str!("../error-codes.json"))?;
        assert_eq!(errors.len(),errors.iter().collect::<BTreeSet<_>>().len());
        let state=json!({"genesis":{"genesisMinute":self.at,"worldSeed":self.seed,"openingMinute":self.at},
            "clock":{"minute":self.at},"growth":rows(&geo.plots,|_,v|v["initial"].clone())});
        // play、opportunities 仍按模板采样，原生回归仍读 avatar。待其迁到完整 births
        // 与受控席位，并逐项验清所有合法开局后一起撤去这两个兼容字段。
        let county=json!({"at":self.at,"scale":self.scale,"day":self.day,"avatar":avatar,"homes":geo.homes,"templates":pop.templates,
            "births":pop.births,"residents":pop.residents,"visitors":pop.visitors,"routes":ledger("externalMarkets"),"inventory":pop.book.lots,"abandoned":pop.book.abandoned,
            "places":geo.places,"terrain":geo.terrain,"backdrop":geo.backdrop,"items":catalog.items,"sources":geo.sources,
            "usage":pop.usage,"regrowth":{"plots":geo.plots,"flow":get("growth","flow"),"tick":get("growth","tickMinutes")},
            "growth":pop.growth,"recipes":catalog.recipes,"phases":geo.phases,"measures":catalog.measures,
            "parameters":parameters,"environment":environment,"reshape":self.reshape(root)?,"learning":self.learning(registry),
            "actions":actions,"effects":self.dims["_effects"],"seasons":self.vocab("season"),"errors":errors});
        Ok(Opening{opening:vec![pop.menu],state,county})
    }
}
