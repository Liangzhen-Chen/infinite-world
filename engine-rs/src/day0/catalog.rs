use super::world::*;
use crate::body::{Table,UNIT,ratio};
use serde_json::{json,Value};
use std::collections::BTreeSet;

pub(super) struct Pair {
    pub resource:String,pub product:String,pub count:i64,pub unit:String,pub phase:String,
}
pub(super) struct Catalog{
    pub items:Value,pub measures:Vec<Value>,pub recipes:Value,pub usage:Value,
    pub resources:Table<String>,pub pairs:Table<Pair>
}

fn allows(gate:&Value,mat:&Value)->bool{
    if gate.is_null(){return true;}
    text(gate).split(" and ").all(|test|{
        if let Some(class)=test.strip_prefix("material.classes has "){
            return mat["classes"].as_array().is_some_and(|xs|xs.iter().any(|x|x==class))
        }
        if let Some(limit)=test.strip_prefix("lot.spoilage <= "){return limit.parse::<f64>().unwrap()>=0.;}
        panic!("unsupported material predicate {test}")
    })
}

// 只列实物进出的行由配方质量核约束。其余一律按能量或超自然转换边处理，须显式声明受载体约束。
pub(super) fn validate_conversion_edge(row:&Value)->Result<(),&'static str>{
    let mortal=["from","to","carrierConstraint"].iter().all(|k|row.get(k).is_none())
        &&row["inputs"]["groups"].as_array().is_some_and(|groups|groups.iter().all(|g|g.as_array().is_some_and(|options|
            options.iter().all(|o|o["items"].as_array().is_some_and(|items|!items.is_empty())))))
        &&row["outputs"].as_array().is_some_and(|out|out.iter().all(|o|o["item"].is_string()));
    if mortal||row["carrierConstraint"]==true{Ok(())}else{Err("conversion edge without carrier constraint")}
}

impl World<'_>{
    pub fn si(&self,unit:&str)->i64{
        let row=list(&self.dims["_units"]["units"]).iter().find(|u|u["id"]==unit).unwrap();
        let si=&row["si"];
        if si.is_number(){fine(si)}else{ratio(UNIT,int(&si["num"]),int(&si["den"]))}
    }
    fn material_read(&self,m:&Value,key:&str)->Option<i64>{
        if m[key].is_number(){return Some(fixed(&m[key]));}
        let dims=&self.dims["material"]["dimensions"];
        let name=dims[key]["derived"].as_str()?;
        if !m[name].is_number(){return None;}
        let convert=list(&self.dims["_units"]["conversions"]).iter().find(|v|
            v["from"]==dims[name]["unit"]&&v["to"]==dims[key]["unit"])?;
        Some(ratio(fixed(&m[name]),self.scale,fixed(&convert["divideBy"])))
    }
    fn supply(&self,species:&str,it:&Value)->Value{
        let mut result=json!({});
        let diets=list(&self.table("species")[species]["diet"]);
        let paths=&self.get("body","intake")["supply"];
        for (need,n) in obj(self.vocab("body_need")){
            let Some(dim)=n["supplyDim"].as_str() else {continue};
            let path=&paths[dim];
            let mut supplied=0;
            for part in it["material"].as_array().into_iter().flatten(){
                let mat=&self.table("material")[text(&part["materialRef"])];
                if !allows(&path["gateRX"],mat){continue;}
                let Some(assimilation)=diets.iter().filter_map(|id|{
                    let diet=&self.vocab("diet")[text(id)];
                    if path["gateRX"].is_null()&&!allows(&diet["eats"],mat){return None;}
                    if path["assimilation"].is_number(){return Some(fine(&path["assimilation"]));}
                    let a=&diet["assimilation"];
                    let value=mat["substance"].as_str().and_then(|s|a["bySubstance"].get(s)).unwrap_or(&a["other"]);
                    if !value.is_number(){return None;}
                    let penalty=if diet["fiberPenalty"].is_number(){
                        if !mat["fiberContent"].is_number(){return None;}
                        ratio(fine(&diet["fiberPenalty"]),fine(&mat["fiberContent"]),UNIT)
                    }else{0};
                    Some((fine(value)-penalty).clamp(0,UNIT))
                }).max() else{continue};
                // 材料表达式逐乘积按基础精度截断，再转八位定点累计摄入量。
                let Some(base)=text(&path["perKgRX"]).split(" * ").try_fold(self.scale,|v,term|{
                    let (name,inverse)=if let Some(key)=term.strip_prefix("(1 - ").and_then(|s|s.strip_suffix(')')){(key,true)}else{(term,false)};
                    let value=self.material_read(mat,name.strip_prefix("material.").expect("material dimension"))?;
                    Some(mul(v,if inverse{self.scale-value}else{value}))
                }) else{continue};
                let content=if let Some(k)=path["nutrient"].as_str(){
                    if !mat["nutrients"][k].is_number(){continue;}
                    fine(&mat["nutrients"][k])
                }else{UNIT};
                let kg=ratio(fine(&it["massKg"]),fine(&part["share"]),UNIT);
                supplied+=ratio(ratio(kg,ratio(base,content,self.scale),UNIT),assimilation,UNIT);
            }
            if supplied>0{result[need]=json!(supplied);}
        }
        result
    }
    pub fn catalog(&self,species:&BTreeSet<&str>)->Catalog{
        let entries=obj(self.vocab("resource"));
        let resources:Table<_>=entries.iter().filter_map(|(k,v)|v["item"].as_str().map(|i|(i.to_owned(),k.clone()))).collect();
        let take=self.get("economyLedger","stockTake");
        let mut pairs=Table::new();
        for (resource,v) in entries{
            let Some(stock)=v["material"].as_str() else{continue};
            let source=self.get("economyResources",resource);
            if !list(&source["sinks"]).contains(&take["sink"]){continue;}
            let phase=v["matter"].as_str().and_then(|s|s.split_once('_')).map_or(text(&take["phase"]),|p|p.1);
            let density=fine(&self.table("material")[stock]["density"][phase]);
            let unit=text(&source["unit"]);
            let density_unit=text(&self.dims["material"]["dimensions"]["density"]["fields"][phase]["unit"]);
            let mass_unit=text(&self.dims["item"]["dimensions"]["massKg"]["unit"]);
            for (item,product) in &resources{
                if !list(&self.get("economyResources",product)["sources"]).contains(&take["source"]){continue;}
                let it=&self.table("item")[item];
                if it["material"][0]["materialRef"]!=stock||it["material"][0]["share"]!=1{continue;}
                let n=i128::from(density)*i128::from(self.si(density_unit))*i128::from(self.si(unit));
                let d=i128::from(fine(&it["massKg"]))*i128::from(self.si(mass_unit))*i128::from(UNIT);
                assert!(n>0&&d>0&&n%d==0);
                assert!(pairs.insert(stock.to_string(),Pair{resource:resource.clone(),product:product.clone(),
                    count:(n/d).try_into().unwrap(),unit:unit.into(),phase:phase.into()}).is_none());
            }
            assert!(pairs.contains_key(stock),"unpaired stock {stock}");
        }
        let account=self.get("economyLedger","account");
        let outfit=self.get("social","outfit");
        let infix=format!("{}{}",text(&self.dims["item"]["entity"]["idPrefix"][0]),text(&outfit["idInfix"]));
        let home=self.get("economyLedger","householdUse");
        let mut usage=json!({"home":home,"rules":{},"aged":{},"stems":{},"prefix":account["instanceLotPrefix"],"taken":[]});
        let mut measures=vec![];
        let mut items=json!({});
        let broken=|it:&Value|it["breaksInto"].as_str().map(|v|{
            let mass=fixed(&it["massKg"]);
            let unit=fixed(&self.table("item")[v]["massKg"]);
            assert!(unit>0&&mass%unit==0);
            (&resources[v],mass/unit)
        });
        let units=self.get("act","measureUnits");
        // 器具盛量只为县内有存量的货登记。外埠独有的货不改变居民收拾器具时一并带走什么。
        let kinds:Vec<_>=obj(self.vocab("stock_kind")).values().map(|k|text(&k["unitField"])).collect();
        let packed:Vec<_>=pairs.iter().filter(|(stock,_)|obj(self.table("place")).values()
            .any(|r|kinds.iter().any(|&k|r[k]==stock.as_str()))).map(|(_,pair)|pair).collect();
        for (name,entry) in entries{
            let Some(item)=entry["item"].as_str() else{continue};
            let it=&self.table("item")[item];
            let res=self.get("economyResources",name);
            let classes=it.get("classes").cloned().unwrap_or(json!([]));
            let mass=fixed(&it["massKg"]);
            let mass8=fine(&it["massKg"]);
            let supply=Value::Object(species.iter().map(|&s|(s.to_owned(),self.supply(s,it))).collect());
            let food=obj(&supply).values().any(|v|!obj(v).is_empty());
            let mut parts:Table<Vec<[i64;2]>>=Table::new();
            let mut wet=it["material"].as_array().map(|_|0);
            for p in it["material"].as_array().into_iter().flatten(){
                let mat=&self.table("material")[text(&p["materialRef"])];
                let share=fine(&p["share"]);
                wet=wet.filter(|_|mat["moisture"].is_number()).map(|n|n+ratio(share,fine(&mat["moisture"]),UNIT));
                if !food{continue;}
                let row=list(&self.get("body","intake")["matterRows"]).iter().find(|r|allows(&r["gateRX"],mat)).unwrap();
                let matter=text(&row["matter"]);
                let phase=matter.split_once('_').unwrap().1;
                parts.entry(matter.to_owned()).or_default().push([share,fine(&mat["density"][phase])]);
            }
            let mut fits=json!({});
            if list(&classes).contains(&outfit["containerClass"]){
                for pair in &packed{
                    let flags=&self.vocab("matter")[format!("matter_{}",pair.phase)];
                    fits[&pair.product]=if flags["needsContainer"]!=true||flags["needsHolds"]==true&&it["holdsLiquid"]!=true||
                        flags["needsSealed"]==true&&it["sealed"]!=true{json!(0)}
                    else if it["volumeCapacity"].is_number()&&it["maxLoadKg"].is_number(){
                        let one=&self.table("item")[text(&entries[&pair.product]["item"])];
                        let vol=ratio(fine(&it["volumeCapacity"]),self.si("L"),UNIT);
                        json!(ratio(vol,pair.count,self.si(&pair.unit)).min(fine(&it["maxLoadKg"])/fine(&one["massKg"])))
                    }else{json!("unknown")};
                }
            }
            let mut row=json!({"item":item,"mass":mass,"mass8":mass8,"wet":wet,"classes":classes,"fits":fits,
                "supply":supply,"volumeParts":parts,"volumes":{},"trade":res["transferable"]=="tr_free","medium":res["unitOfAccount"]==true});
            let loaded:crate::data::Item=serde_json::from_value(row.clone()).unwrap();
            for (k,n) in loaded.portion_volumes(1){row["volumes"][k]=json!(i64::try_from(n).unwrap());}
            items[name]=row;
            let (kind,per_unit)=if let Some(pair)=pairs.values().find(|p|p.product==*name&&take["phase"]==p.phase){
                ("volume",self.si(&pair.unit) as f64/self.si(text(&units["volume"]["small"])) as f64/pair.count as f64)
            }else if it["bulkForm"].is_null(){("piece",1.)}else{
                ("mass",mass8 as f64/self.si(text(&units["mass"]["small"])) as f64)
            };
            let per=if kind=="piece"{1}else{self.si(text(&units[kind]["large"]))/self.si(text(&units[kind]["small"]))};
            measures.push(json!({"resource":name,"kind":kind,"perUnit":per_unit,"per":per}));
            if let (Some(per),Some((into,qty)))=(it.get("wearPerUse"),broken(it)){
                usage["rules"][name]=json!({"per":fixed(per),"into":into,"qty":qty,"infix":infix});
            }else if let Some(life)=home["service"].get(item){
                let days=life["daily"]==true;
                usage["rules"][name]=json!({"per":fixed(&it["wearPerUse"]),"days":days,"salvage":life["salvage"],"mend":life["mend"],"threshold":life.get("threshold").map_or(0,fixed),
                    "methods":life.get("methods").cloned().unwrap_or(json!([])),"infix":infix});
            }
        }
        let thermal:crate::wear::Household=serde_json::from_value(home.clone()).unwrap();
        let energy=|res:&str|thermal.heat(res,int(&items[res]["mass"]),self.scale).expect("nonpositive fuel value");
        let recipes=rows(self.table("recipe"),|key,r|{
            validate_conversion_edge(r).unwrap_or_else(|e|panic!("{key}: {e}"));
            let mend=obj(&home["service"]).values().find(|life|life["mend"]==key).map(|life|fixed(&life["restore"]));
            let outputs:Vec<_>=list(&r["outputs"]).iter().map(|v|{
                let item=text(&v["item"]);
                assert_eq!(v["qty"]["dist"],"fixed");
                json!({"resource":resources[item],"qty":v["qty"]["value"],"broken":broken(&self.table("item")[item])})
            }).collect();
            // 热加工以配方的实物和件数为额定热量。其他燃料向上取整，供备料、菜单、交付共用。
            let mut inputs=r["inputs"]["groups"].clone();
            for group in inputs.as_array_mut().unwrap(){
                let [reference]=list(group) else{continue};
                if reference["consumed"]!=true{continue;}
                let [item]=list(&reference["items"]) else{continue};
                let res=&resources[text(item)];
                if !thermal.fuels.contains_key(res){continue;}
                let need=energy(res)*i128::from(int(&reference["qty"]));
                for other in thermal.fuels.keys().filter(|&k|k!=res){
                    let unit=energy(other);
                    group.as_array_mut().unwrap().push(json!({"items":[items[other]["item"]],
                        "qty":i64::try_from((need+unit-1)/unit).unwrap(),"consumed":true}));
                }
            }
            json!({"mend":mend,"skill":r["skill"],"minimum":fixed(&r["skillMin"]),"minutes":r["minutes"],"outputs":outputs,"inputs":inputs})
        });
        Catalog{items,measures,recipes,usage,resources,pairs}
    }
}

#[cfg(test)]
#[test]
fn energy_edges_must_declare_their_carrier_constraint(){
    let recipes:Value=super::json(std::path::Path::new("../world/ontology/dimensions/recipe.json")).unwrap();
    for (key,row) in obj(&recipes["rows"]){assert_eq!(validate_conversion_edge(row),Ok(()),"{key}");}
    let edge=json!({"from":"heat","to":"qi","etaCap":0.3});
    let with=|row:&Value,key:&str,value:Value|{let mut row=row.clone();row[key]=value;row};
    assert!(validate_conversion_edge(&edge).is_err());
    for value in [json!(null),json!(false),json!("true")]{assert!(validate_conversion_edge(&with(&edge,"carrierConstraint",value)).is_err());}
    assert_eq!(validate_conversion_edge(&with(&edge,"carrierConstraint",json!(true))),Ok(()));
    // 实物配方掺进能量进出，就不再是凡人实物配方。
    let craft=obj(&recipes["rows"]).values().find(|r|!list(&r["outputs"]).is_empty()).unwrap();
    let mut charged=craft.clone();
    charged["outputs"].as_array_mut().unwrap().push(json!({"energy":"qi","qty":1}));
    let mut fed=craft.clone();
    fed["inputs"]["groups"].as_array_mut().unwrap().push(json!([{"energy":"qi","qty":1,"consumed":true}]));
    for row in [charged,fed,with(craft,"to",json!("qi"))]{
        assert!(validate_conversion_edge(&row).is_err());
        assert_eq!(validate_conversion_edge(&with(&row,"carrierConstraint",json!(true))),Ok(()));
    }
}

#[cfg(test)]
#[test]
#[should_panic(expected="conversion edge without carrier constraint")]
fn catalog_refuses_an_unconstrained_edge_in_the_recipe_table(){
    let root=std::path::Path::new("../world");
    let (_,rules)=super::load_rules(root).unwrap();
    let mut world=World::read(root,&rules).unwrap();
    let rows=world.dims.get_mut("recipe").unwrap()["rows"].as_object_mut().unwrap();
    rows.values_mut().next().unwrap()["to"]=json!("qi");
    let species=world.playable();
    world.catalog(&species);
}
