use super::{world::*,Context,Error,ensure};
use crate::body::{Table,UNIT};
use serde_json::{json,Value};
use std::collections::BTreeSet;

pub(super) struct Pair {
    pub resource:String,pub product:String,pub count:i64,pub unit:String,pub phase:String,
}
pub(super) struct Catalog{
    pub items:Value,pub measures:Vec<Value>,pub recipes:Value,pub usage:Value,
    pub resources:Table<String>,pub pairs:Table<Pair>
}
impl Catalog{
    // 实物对应的货品代号，以及货品的编译结果。
    pub fn resource(&self,item:&str)->Result<&str,Error>{Ok(lookup(&self.resources,"item without resource",item)?)}
    pub fn good(&self,resource:&str)->Result<&Value,Error>{self.items.get(resource).ok_or_else(||format!("unknown good {resource}").into())}
}

fn allows(gate:&Value,mat:&Value)->Result<bool,Error>{
    if gate.is_null(){return Ok(true);}
    for test in text(gate)?.split(" and "){
        let pass=if let Some(class)=test.strip_prefix("material.classes has "){
            mat["classes"].as_array().is_some_and(|xs|xs.iter().any(|x|x==class))
        }else if let Some(limit)=test.strip_prefix("lot.spoilage <= "){limit.parse::<f64>().at(test)?>=0.}
        else{return Err(format!("unsupported material predicate {test}").into())};
        if !pass{return Ok(false);}
    }
    Ok(true)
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
    pub fn si(&self,unit:&str)->Result<i64,Error>{
        let row=self.dim("_units")?.list("units").at("_units")?.iter().find(|u|u["id"]==unit).ok_or_else(||format!("unknown unit {unit}"))?;
        let si=&row["si"];
        let n=if si.is_number(){fine(si)}else{row.field("si",|v|ratio(UNIT,v.int("num")?,v.int("den")?))}.at(format_args!("_units.{unit}"))?;
        ensure(n>0,format_args!("_units.{unit}: si: expected positive number, found {si}"))?;
        Ok(n)
    }
    fn material_read(&self,m:&Value,key:&str)->Result<Option<i64>,Error>{
        if m[key].is_number(){return m.fixed(key).map(Some);}
        let dims=&self.dim("material")?["dimensions"];
        let Some(name)=dims[key]["derived"].as_str() else{return Ok(None)};
        if !m[name].is_number(){return Ok(None);}
        let Some(convert)=self.dim("_units")?.list("conversions").at("_units")?.iter().find(|v|
            v["from"]==dims[name]["unit"]&&v["to"]==dims[key]["unit"]) else{return Ok(None)};
        ratio(m.fixed(name)?,self.scale,convert.fixed("divideBy").at("_units.conversions")?).at(key).map(Some)
    }
    // 某种食性对一种材料的吸收比例。吃不了或读数未知时没有结果。
    fn assimilation(&self,diet:&Value,path:&Value,mat:&Value)->Result<Option<i64>,Error>{
        if path["gateRX"].is_null()&&!allows(&diet["eats"],mat).at("eats")?{return Ok(None);}
        if path["assimilation"].is_number(){return path.fine("assimilation").map(Some);}
        let a=&diet["assimilation"];
        let value=mat["substance"].as_str().and_then(|s|a["bySubstance"].get(s)).unwrap_or(&a["other"]);
        if !value.is_number(){return Ok(None);}
        let penalty=if diet["fiberPenalty"].is_number(){
            if !mat["fiberContent"].is_number(){return Ok(None);}
            ratio(diet.fine("fiberPenalty")?,mat.fine("fiberContent")?,UNIT)?
        }else{0};
        Ok(Some((fine(value).at("assimilation")?-penalty).clamp(0,UNIT)))
    }
    // 材料表达式逐乘积按基础精度截断，再转八位定点累计摄入量。
    fn per_kg(&self,path:&Value,mat:&Value)->Result<Option<i64>,Error>{
        let mut base=self.scale;
        for term in path.text("perKgRX")?.split(" * "){
            let (name,inverse)=if let Some(key)=term.strip_prefix("(1 - ").and_then(|s|s.strip_suffix(')')){(key,true)}else{(term,false)};
            let key=name.strip_prefix("material.").ok_or_else(||format!("perKgRX: expected material dimension, found {name}"))?;
            let Some(value)=self.material_read(mat,key)? else{return Ok(None)};
            base=mul(base,if inverse{self.scale-value}else{value})?;
        }
        Ok(Some(base))
    }
    fn supply(&self,species:&str,it:&Value)->Result<Value,Error>{
        let mut result=json!({});
        let diets=self.row("species",species)?.list("diet").at(format_args!("species.{species}"))?;
        let paths=&self.get("body","intake")?["supply"];
        for (need,n) in obj(self.vocab("body_need")?)?{
            let Some(dim)=n["supplyDim"].as_str() else {continue};
            let path=&paths[dim];
            let place=format!("body.intake.supply.{dim}");
            let mut supplied=0;
            for part in it["material"].as_array().into_iter().flatten(){
                let name=part.text("materialRef").at("material")?;
                let mat=self.row("material",name)?;
                if !allows(&path["gateRX"],mat).at("gateRX").at(&place)?{continue;}
                let mut best=None;
                for id in diets{
                    let id=text(id).at(format_args!("species.{species}: diet"))?;
                    best=best.max(self.assimilation(self.term("diet",id)?,path,mat).at(format_args!("diet.{id} on material.{name}"))?);
                }
                let Some(assimilation)=best else{continue};
                let Some(base)=self.per_kg(path,mat).at(format_args!("{place} on material.{name}"))? else{continue};
                let content=if let Some(k)=path["nutrient"].as_str(){
                    if !mat["nutrients"][k].is_number(){continue;}
                    mat["nutrients"].fine(k).at(format_args!("material.{name}: nutrients"))?
                }else{UNIT};
                let kg=ratio(it.fine("massKg")?,part.fine("share").at("material")?,UNIT)?;
                supplied+=ratio(ratio(kg,ratio(base,content,self.scale)?,UNIT)?,assimilation,UNIT)?;
            }
            if supplied>0{result[need]=json!(supplied);}
        }
        Ok(result)
    }
    // 存量按取用规则对应到成品，并核验一个存量单位恰好折成整数件。
    fn pairs(&self,resources:&Table<String>)->Result<Table<Pair>,Error>{
        let take=self.get("economyLedger","stockTake")?;
        let mut pairs=Table::new();
        for (resource,v) in obj(self.vocab("resource")?)?{
            let Some(stock)=v["material"].as_str() else{continue};
            let source=self.get("economyResources",resource)?;
            let place=format!("economyResources.{resource}");
            if !source.list("sinks").at(&place)?.contains(&take["sink"]){continue;}
            let phase=match v["matter"].as_str().and_then(|s|s.split_once('_')){Some((_,phase))=>phase,None=>take.text("phase").at("economyLedger.stockTake")?};
            let density=self.row("material",stock)?["density"].fine(phase).at(format_args!("material.{stock}: density"))?;
            let unit=source.text("unit").at(&place)?;
            let density_unit=self.dim("material")?["dimensions"]["density"]["fields"][phase].text("unit").at(format_args!("material.dimensions.density.{phase}"))?;
            let mass_unit=self.dim("item")?["dimensions"]["massKg"].text("unit").at("item.dimensions.massKg")?;
            for (item,product) in resources{
                if !self.read_rule("economyResources",product,|v|v.list("sources"))?.contains(&take["source"]){continue;}
                let it=self.row("item",item)?;
                let part=&it["material"][0];
                if let Some(id)=part["materialRef"].as_str(){self.row("material",id).at(format_args!("item.{item}: material"))?;}
                if part["materialRef"]!=stock||part["share"]!=1{continue;}
                let mass=it.fine("massKg").at(format_args!("item.{item}"))?;
                let n=i128::from(density)*i128::from(self.si(density_unit)?)*i128::from(self.si(unit)?);
                let d=i128::from(mass)*i128::from(self.si(mass_unit)?)*i128::from(UNIT);
                ensure(n>0&&d>0&&n%d==0,format_args!("item.{item}: massKg: one {unit} of {stock} is not a whole number of pieces"))?;
                ensure(pairs.insert(stock.to_string(),Pair{resource:resource.clone(),product:product.clone(),
                    count:i64::try_from(n/d).at(format_args!("item.{item}: massKg"))?,unit:unit.into(),phase:phase.into()}).is_none(),
                    format_args!("item.{item}: stock {stock} already paired"))?;
            }
            ensure(pairs.contains_key(stock),format_args!("unpaired stock {stock}"))?;
        }
        Ok(pairs)
    }
    pub fn catalog(&self,species:&BTreeSet<&str>)->Result<Catalog,Error>{
        let entries=obj(self.vocab("resource")?)?;
        let resources:Table<_>=entries.iter().filter_map(|(k,v)|v["item"].as_str().map(|i|(i.to_owned(),k.clone()))).collect();
        let resource=|item:&str|lookup(&resources,"item without resource",item);
        let take=self.get("economyLedger","stockTake")?;
        let pairs=self.pairs(&resources)?;
        let account=self.get("economyLedger","account")?;
        let outfit=self.get("social","outfit")?;
        let prefix=self.dim("item")?["entity"].field("idPrefix",|v|text(&v[0])).at("item.entity")?;
        let infix=format!("{prefix}{}",outfit.text("idInfix").at("social.outfit")?);
        let home=self.get("economyLedger","householdUse")?;
        let service=home.obj("service").at("economyLedger.householdUse")?;
        let mut usage=json!({"home":home,"rules":{},"aged":{},"stems":{},"prefix":account["instanceLotPrefix"],"taken":[]});
        let mut measures=vec![];
        let mut items=json!({});
        let broken=|it:&Value|{
            let Some(v)=it["breaksInto"].as_str() else{return Ok(None)};
            let mass=it.fixed("massKg")?;
            let unit=self.row("item",v).at("breaksInto")?.fixed("massKg").at(format_args!("item.{v}"))?;
            ensure(unit>0&&mass%unit==0,format_args!("breaksInto: mass is not a whole number of {v}"))?;
            Ok::<_,Error>(Some((resource(v)?,mass/unit)))
        };
        let units=self.get("act","measureUnits")?;
        let measure=|kind:&str,size:&str|units[kind].text(size).and_then(|u|self.si(u)).at(format_args!("act.measureUnits.{kind}"));
        // 器具盛量只为县内有存量的货登记。外埠独有的货不改变居民收拾器具时一并带走什么。
        let kinds=obj(self.vocab("stock_kind")?)?.iter().map(|(id,k)|k.text("unitField").at(format_args!("stock_kind.{id}"))).collect::<Result<Vec<_>,Error>>()?;
        let places=obj(self.table("place")?)?;
        let packed:Vec<_>=pairs.iter().filter(|(stock,_)|places.values()
            .any(|r|kinds.iter().any(|&k|r[k]==stock.as_str()))).map(|(_,pair)|pair).collect();
        for (name,entry) in entries{
            let Some(item)=entry["item"].as_str() else{continue};
            let it=self.row("item",item).at(format_args!("resource.{name}"))?;
            let mut compile=||{
                let res=self.get("economyResources",name)?;
                let classes=it.get("classes").cloned().unwrap_or(json!([]));
                let mass=it.fixed("massKg")?;
                let mass8=it.fine("massKg")?;
                let mut supply=Object::new();
                for &s in species{supply.insert(s.to_owned(),self.supply(s,it)?);}
                let food=supply.values().any(|v|v.as_object().is_some_and(|v|!v.is_empty()));
                let mut parts:Table<Vec<[i64;2]>>=Table::new();
                let mut wet=it["material"].as_array().map(|_|0);
                for p in it["material"].as_array().into_iter().flatten(){
                    let id=p.text("materialRef").at("material")?;
                    let mat=self.row("material",id)?;
                    let share=p.fine("share").at("material")?;
                    wet=match wet.filter(|_|mat["moisture"].is_number()){
                        Some(n)=>Some(n+ratio(share,mat.fine("moisture").at(format_args!("material.{id}"))?,UNIT)?),None=>None};
                    if !food{continue;}
                    let mut row=None;
                    for r in self.read_rule("body","intake",|v|v.list("matterRows"))?{
                        if allows(&r["gateRX"],mat).at("body.intake.matterRows: gateRX")?{row=Some(r);break;}
                    }
                    let matter=row.ok_or_else(||format!("body.intake.matterRows: no row for material {id}"))?.text("matter").at("body.intake.matterRows")?;
                    let (_,phase)=matter.split_once('_').ok_or_else(||format!("body.intake.matterRows: matter without phase {matter}"))?;
                    let density=mat["density"].fine(phase).at(format_args!("material.{id}: density"))?;
                    ensure(density>0,format_args!("material.{id}: density: {phase}: expected positive number"))?;
                    parts.entry(matter.to_owned()).or_default().push([share,density]);
                }
                let mut fits=json!({});
                if list(&classes).at("classes")?.contains(&outfit["containerClass"]){
                    for pair in &packed{
                        let flags=self.term("matter",&format!("matter_{}",pair.phase))?;
                        fits[&pair.product]=if flags["needsContainer"]!=true||flags["needsHolds"]==true&&it["holdsLiquid"]!=true||
                            flags["needsSealed"]==true&&it["sealed"]!=true{json!(0)}
                        else if it["volumeCapacity"].is_number()&&it["maxLoadKg"].is_number(){
                            let one=self.term("resource",&pair.product)?.text("item").and_then(|id|self.row("item",id)?.fine("massKg").at(id))
                                .at(format_args!("resource.{}",pair.product))?;
                            let vol=ratio(it.fine("volumeCapacity")?,self.si("L")?,UNIT)?;
                            json!(ratio(vol,pair.count,self.si(&pair.unit)?)?.min(ratio(it.fine("maxLoadKg")?,1,one)?))
                        }else{json!("unknown")};
                    }
                }
                let mut row=json!({"item":item,"mass":mass,"mass8":mass8,"wet":wet,"classes":classes,"fits":fits,
                    "supply":supply,"volumeParts":parts,"volumes":{},"trade":res["transferable"]=="tr_free","medium":res["unitOfAccount"]==true});
                let loaded:crate::data::Item=serde_json::from_value(row.clone())?;
                for (k,n) in loaded.portion_volumes(1){row["volumes"][k]=json!(i64::try_from(n).at("volumes")?);}
                items[name]=row;
                let (kind,per_unit)=if let Some(pair)=pairs.values().find(|p|p.product==*name&&take["phase"]==p.phase){
                    ("volume",self.si(&pair.unit)? as f64/measure("volume","small")? as f64/pair.count as f64)
                }else if it["bulkForm"].is_null(){("piece",1.)}else{
                    ("mass",mass8 as f64/measure("mass","small")? as f64)
                };
                let per=if kind=="piece"{1}else{measure(kind,"large")?/measure(kind,"small")?};
                measures.push(json!({"resource":name,"kind":kind,"perUnit":per_unit,"per":per}));
                if let (Some(per),Some((into,qty)))=(it.get("wearPerUse"),broken(it)?){
                    usage["rules"][name]=json!({"per":fixed(per).at("wearPerUse")?,"into":into,"qty":qty,"infix":infix});
                }else if let Some(life)=service.get(item){
                    let days=life["daily"]==true;
                    let threshold=match life.get("threshold"){Some(v)=>fixed(v).at("economyLedger.householdUse.service: threshold")?,None=>0};
                    usage["rules"][name]=json!({"per":it.fixed("wearPerUse")?,"days":days,"salvage":life["salvage"],"mend":life["mend"],"threshold":threshold,
                        "methods":life.get("methods").cloned().unwrap_or(json!([])),"infix":infix});
                }
                Ok::<_,Error>(())
            };
            compile().at(format_args!("item.{item}"))?;
        }
        // 户用份额由反序列化直接转定点，超出范围的须在此先拒。
        for key in ["coldFraction","clothing","comfort","efficiency"]{home.fine(key).at("economyLedger.householdUse")?;}
        let thermal:crate::wear::Household=serde_json::from_value(home.clone()).at("economyLedger.householdUse")?;
        let energy=|res:&str|thermal.heat(res,items[res].int("mass").at(res)?,self.scale)
            .ok_or_else(||Error::from(format!("economyLedger.householdUse.fuels.{res}: nonpositive fuel value")));
        let recipes=rows(self.table("recipe")?,|key,r|{
            validate_conversion_edge(r)?;
            let mend=service.iter().find(|(_,life)|life["mend"]==key).map(|(id,life)|
                life.fixed("restore").at(format_args!("economyLedger.householdUse.service.{id}"))).transpose()?;
            let outputs=r.list("outputs")?.iter().map(|v|{
                let item=v.text("item")?;
                ensure(v["qty"]["dist"]=="fixed",format_args!("{item}: qty: expected fixed distribution, found {}",v["qty"]["dist"]))?;
                Ok(json!({"resource":resource(item)?,"qty":v["qty"]["value"],"broken":broken(self.row("item",item)?).at(format_args!("item.{item}"))?}))
            }).collect::<Result<Vec<_>,Error>>().at("outputs")?;
            // 热加工以配方的实物和件数为额定热量。其他燃料向上取整，供备料、菜单、交付共用。
            let mut inputs=vec![];
            for group in r["inputs"].list("groups").at("inputs")?{
                let given=list(group).at("inputs.groups")?;
                let mut options=given.to_vec();
                let sole=match given{[one] if one["consumed"]==true=>one.list("items").at("inputs.groups")?,_=>&[]};
                if let [item]=sole{
                    let res=resource(text(item).at("inputs.groups.items")?).at("inputs.groups.items")?;
                    if thermal.fuels.contains_key(res){
                        let need=energy(res)?*i128::from(group[0].int("qty").at("inputs.groups")?);
                        for other in thermal.fuels.keys().filter(|&k|k!=res){
                            let unit=energy(other)?;
                            options.push(json!({"items":[items[other]["item"]],
                                "qty":i64::try_from((need+unit-1)/unit).at("inputs.groups: qty")?,"consumed":true}));
                        }
                    }
                }
                inputs.push(Value::Array(options));
            }
            Ok(json!({"mend":mend,"skill":r["skill"],"minimum":r.fixed("skillMin")?,"minutes":r["minutes"],"outputs":outputs,"inputs":inputs}))
        }).at("recipe")?;
        Ok(Catalog{items,measures,recipes,usage,resources,pairs})
    }
}

#[cfg(test)]
#[test]
fn energy_edges_must_declare_their_carrier_constraint(){
    let recipes:Value=super::json(std::path::Path::new("../world/ontology/dimensions/recipe.json")).unwrap();
    for (key,row) in obj(&recipes["rows"]).unwrap(){assert_eq!(validate_conversion_edge(row),Ok(()),"{key}");}
    let edge=json!({"from":"heat","to":"qi","etaCap":0.3});
    let with=|row:&Value,key:&str,value:Value|{let mut row=row.clone();row[key]=value;row};
    assert!(validate_conversion_edge(&edge).is_err());
    for value in [json!(null),json!(false),json!("true")]{assert!(validate_conversion_edge(&with(&edge,"carrierConstraint",value)).is_err());}
    assert_eq!(validate_conversion_edge(&with(&edge,"carrierConstraint",json!(true))),Ok(()));
    // 实物配方掺进能量进出，就不再是凡人实物配方。
    let craft=obj(&recipes["rows"]).unwrap().values().find(|r|!list(&r["outputs"]).unwrap().is_empty()).unwrap();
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
    let species=world.playable().unwrap();
    world.catalog(&species).unwrap();
}
