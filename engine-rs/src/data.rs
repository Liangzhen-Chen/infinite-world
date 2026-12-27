use crate::{body::{Body, Table, UNIT}, day0::Day0, ledger::Lot};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cell {
    pub w: i64,
    pub x: i64,
    pub y: i64,
}

#[derive(Deserialize)]
pub struct Structure {
    pub floors:i64,
    pub facing:Option<i64>,
    pub walled:bool,
    pub roofed:bool,
}

#[derive(Deserialize)]
pub struct Tile {
    pub class:Option<String>,
    pub w:i64, pub x:i64, pub y:i64, pub z:f64, pub wet:bool,
    pub owner:String, pub cover:Vec<String>, pub origin:Option<String>,
}

#[derive(Deserialize)]
pub struct Place {
    pub structure: Option<Structure>,
    pub chain: Vec<String>,
    pub town: Option<String>,
    pub points: Vec<String>,
    pub landmark: bool,
    pub facility: Option<String>,
    pub tools: Vec<String>,
    pub anchor: Option<Cell>,
    pub landing: Option<Cell>,
    pub scheme: Option<String>,
    pub cell: Option<String>,
    pub cells: Vec<Cell>,
    pub targets: Vec<(Cell,String)>,
    pub dry: Vec<[i64;3]>,
    pub blocked: Vec<Cell>,
}

#[derive(Clone, Deserialize)]
pub struct Source {
    #[serde(default)] pub owners:Vec<String>,
    // 只有设施可以直接就地摄入，地表散装存量须先采收。
    pub facility: bool,
    pub unit: String,
    pub kind: String,
    pub stock: String,
    pub product: String,
    pub vessel: bool,
    pub qty: String,
}

#[derive(Deserialize)]
pub struct Item {
    pub item: String,
    pub mass: i64,
    pub wet: Option<i64>,
    pub supply: Table<Table<i64>>,
    pub volumes: Table<i64>,
    pub mass8:i64,
    #[serde(rename="volumeParts")]
    pub volume_parts:Table<Vec<[i64;2]>>,
    pub fits: Table<Fit>,
    pub classes: Vec<String>,
    #[serde(skip)]
    pub(crate) instanced: bool,
    pub trade: bool,
    pub medium: bool,
}

#[derive(Deserialize)]
#[serde(untagged)]
pub enum Fit { Count(i64), Missing(Unmeasured) }

#[derive(Deserialize)]
#[serde(rename_all="lowercase")]
pub enum Unmeasured { Unknown }

#[derive(Clone,Copy,PartialEq,Eq,Deserialize,Serialize)]
#[serde(rename_all="lowercase")]
pub enum Direction { Put, Pick, Wear, Doff, Takeout }

#[derive(Deserialize)]
pub struct Resident {
    pub(crate) route:Option<usize>,
    pub calendar:Option<String>,
    #[serde(default,rename="emptyCurrencies")]
    pub empty_currencies:Vec<String>,
    pub wants:Vec<(String,i64)>,
    pub buffer:i64,
    pub market:Option<String>,
    pub body: Body,
    pub place: String,
    pub home: Option<String>,
    pub pos: Cell,
    pub known: Vec<String>,
    pub memory: Value,
    pub since: i64,
    pub wake: Option<i64>,
}

#[derive(Deserialize)]
pub struct Template {
    pub calendar:Option<String>,
    pub subject:String,
    pub spot:Cell,
    pub body: Body,
    pub lots: Vec<Lot>,
    pub created: Value,
}

#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct Unmaterialized {
    pub purpose:String,
    pub open_lot:String,
    pub claim_prefix:String,
}

#[derive(Deserialize)]
pub struct Method {
    pub kinds: Vec<String>,
    pub rate: i64,
}

#[derive(Deserialize)]
pub struct Ingredient {
    pub items: Vec<String>,
    pub qty: i64,
    pub consumed: bool,
}

#[derive(Deserialize)]
pub struct Product {
    pub resource: String,
    pub qty: i64,
    pub broken: Option<(String,i64)>,
}

#[derive(Deserialize)]
pub struct Recipe {
    pub mend:Option<i64>,
    pub inputs: Vec<Vec<Ingredient>>,
    pub outputs: Vec<Product>,
    pub skill: String,
    pub minimum: i64,
    pub minutes: i64,
}

#[derive(Deserialize)]
pub struct Road {
    pub from: String,
    pub to: String,
    pub length: i64,
    pub closed: Vec<i64>,
}

#[derive(Deserialize)]
pub struct Parameters {
    pub history:i64,
    pub escrow:String,
    pub directions:Table<Direction>,
    pub roads: Vec<Road>,
    pub metre: i64,
    pub region: i64,
    pub km: i64,
    pub year: Value,
    #[serde(skip)]
    pub year_period:Option<i128>,
    pub digits: usize,
    pub stability: i64,
    pub reinforce: i64,
    pub emptying: crate::body::Emptying,
    pub pace: Table<i64>,
    pub speed: Vec<[i64;2]>,
    pub motion: Table<crate::motion::Profile>,
    pub mastery: Vec<[i64;2]>,
    pub spill: Vec<[i64;2]>,
    pub failure: Vec<[i64;2]>,
    pub methods: Table<Method>,
    pub max: Table<i64>,
    #[serde(skip)]
    pub work_limit:i64,
    pub stow: Value,
    #[serde(skip)]
    pub stow_minutes:i64,
    pub outfit: Value,
    pub turn: i64,
    pub market: Market,
    pub expiry: i64,
    pub tick: i64,
    pub seat: String,
}

#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Market{
    pub period_days:i64,
    pub open_minute:i64,
    pub close_minute:i64,
}
impl Market{
    pub fn hours(&self,minute:i64,day:i64)->(i64,Option<i64>){
        let date=minute/day;
        let held=date>=self.period_days && date%self.period_days==0;
        let open=held && minute%day>=self.open_minute && minute%day<self.close_minute;
        let next=if held&&minute%day<self.open_minute{date}else{(date/self.period_days+1)*self.period_days};
        (next*day+self.open_minute,open.then_some(date*day+self.close_minute))
    }
}

#[derive(Deserialize)]
pub struct County {
    pub growth:crate::growth::Growth,
    pub statuses:crate::body::Statuses,
    pub regrowth:crate::game::regrowth::Rules,
    pub learning:crate::practice::Learning,
    pub at: i64,
    pub day: i64,
    pub(crate) minutes_per_hour: i64,
    // 仅兼容离线模板检查。运行时席位取自选定出身或宿主参数。
    pub avatar: String,
    pub births: Table<Table<Table<Table<Template>>>>,
    pub scale: i64,
    pub templates: Table<Table<Template>>,
    pub homes: Table<Vec<String>>,
    pub residents: Table<Resident>,
    pub(crate) visitors: Table<Resident>,
    pub(crate) routes: Vec<crate::game::caravan::Route>,
    // 地点怎样归片。编译一次，只读共用。
    #[serde(skip)]
    pub(crate) shard_map: crate::shard::ShardMap,
    #[serde(skip)]
    pub(crate) clusters: crate::cluster::ClusterGraph,
    pub inventory: Vec<Lot>,
    pub(crate) opening_stock: Vec<Lot>,
    pub(crate) unmaterialized: Unmaterialized,
    pub abandoned: std::collections::BTreeSet<String>,
    pub items: crate::index::Roster<Item>,
    pub sources: crate::index::Roster<Vec<Source>>,
    pub places: Table<Place>,
    pub terrain: Vec<Tile>,
    pub backdrop: Value,
    pub recipes: crate::index::Roster<Recipe>,
    pub phases: Table<Value>,
    pub environment: Value,
    #[serde(skip)]
    pub(crate) weather:crate::environment::Weather,
    #[serde(skip)]
    pub(crate) exp:crate::numeric::FixedExp,
    pub reshape: Value,
    pub parameters: Parameters,
    pub usage:crate::wear::Usage,
    pub measures: Value,
    pub actions: Table<Value>,
    pub effects: Table<Value>,
    pub seasons: Table<Value>,
    pub errors: Vec<String>,
    #[serde(skip)]
    pub seed: i64,
    #[serde(skip)]
    pub(crate) death: String,
    #[serde(skip)]
    pub public:Table<std::collections::BTreeSet<String>>,
    #[serde(skip)]
    pub geo:crate::index::Geography,
    #[serde(skip)]
    pub products:crate::index::Products,
    #[serde(skip)]
    pub outdoors:crate::travel::Ground,
}

impl County {
    pub fn birth(&self,choice:&Table<String>)->Option<&Template>{
        self.births.get(choice.get("place")?)?.get(choice.get("lodge")?)?
            .get(choice.get("species")?)?.get(choice.get("origin")?)
    }

    pub fn take(day: &mut Day0) -> Result<Self, Box<dyn std::error::Error>> {
        let mut county=day.initial.county.take();
        // 公开的开局生长名册只含在籍居民。入境模板与居民共用生长计算，编号接在居民之后。
        let visiting:Vec<_>=county["visitors"].as_object_mut().ok_or("visitor templates")?.values_mut()
            .map(|t|t["profile"].take()).collect();
        county["growth"]["people"].as_array_mut().ok_or("growth profiles")?.extend(visiting);
        // 县外货仓与聚落户头不是地点，也没有对应人物，归到进县关口那一片。
        let borders:Vec<_>=county["routes"].as_array().into_iter().flatten()
            .flat_map(|r|[&r["node"],&r["settlement"]["household"]].map(|name|Some((name.as_str()?.to_owned(),r["gate"].as_str()?.to_owned()))))
            .flatten().collect();
        let mut c: Self = serde_json::from_value(county)?;
        let components=crate::day0::rule(&day.rules,"items","instancedComponents")?
            .as_array().ok_or("invalid instancedComponents")?;
        for item in c.items.values_mut(){
            item.instanced=item.classes.iter().any(|class|components.iter().any(|k|k.as_str()==Some(class.as_str())));
        }
        c.seed = day.manifest.seed;
        c.death = crate::day0::rule(&day.rules,"death","terminalStatus")?.as_str().ok_or("missing terminal status")?.into();
        c.weather=crate::environment::Weather::compile(&mut c.environment)?;
        c.exp=crate::numeric::FixedExp::compile(&c.environment["dist"]["expTable"],&c.environment["tables"]["exp"])?;
        // 与 graphOf 一致，地理表里还未落入地点树的端点不能作中转站。
        c.parameters.roads.retain(|e|day.place_rows.contains(&e.from)&&day.place_rows.contains(&e.to));
        let mut profiles=std::collections::BTreeSet::new();
        if c.growth.people.len()!=c.residents.len()+c.visitors.len(){return Err("growth profile coverage".into());}
        for (index,p) in c.growth.people.iter().enumerate(){
            let b=&mut c.residents.get_mut(&p.id).or_else(||c.visitors.get_mut(&p.id)).ok_or("unknown growth subject")?.body;
            if b.profile.replace(index).is_some(){return Err("duplicate growth subject".into());}
        }
        c.growth.people.append(&mut c.growth.avatars);
        for (id,b) in c.residents.iter().chain(c.visitors.iter()).map(|(id,r)|(id,&r.body))
            .chain(c.births.values().flat_map(|h|h.values()).flat_map(|b|b.values()).flat_map(|o|o.values().map(|t|(&t.subject,&t.body)))){
            let index=b.profile.ok_or("missing growth profile")?;
            let p=c.growth.people.get(index).filter(|p|&p.id==id).ok_or("growth subject mismatch")?;
            if !profiles.insert(index){continue;}
            let mut derived=b.clone();
            c.growth.apply(&mut derived,c.at,None,c.scale);
            if derived.mass!=b.mass||derived.capacity!=b.capacity||derived.stomach!=b.stomach||derived.needs!=b.needs{
                return Err(format!("growth mismatch at opening {} mass={}/{} capacity={}/{} stomach={}/{} needs={:?} expected={:?}",
                    p.id,derived.mass,b.mass,derived.capacity,b.capacity,derived.stomach,b.stomach,derived.needs,b.needs).into());
            }
        }
        if profiles.len()!=c.growth.people.len(){return Err("growth profile coverage".into());}
        c.validate_projection_data()?;
        for (name,item) in &c.items{
            if item.volume_parts.len()!=item.volumes.len()||item.volume_parts.values().flatten().any(|[w,d]|*w<0||*d<=0)
                ||item.portion_volumes(1).any(|(key,n)|item.volumes.get(key).copied().map(i128::from)!=Some(n)){
                return Err(format!("volume parts mismatch: {name}").into());
            }
        }
        let h=&c.usage.home;
        if h.fuels.is_empty()||h.fuels.iter().any(|(k,v)|*v<=0||c.items.get(k).is_none_or(|it|it.mass<=0||!it.trade))||
            h.heat_kj<=0||!(0..=UNIT).contains(&h.clothing)||[h.cold_fraction,h.efficiency,h.comfort].iter().any(|n|!(1..=UNIT).contains(n))||
            c.residents.values().any(|r|!r.body.needs.iter().any(|n|n.id==h.energy_need&&n.asleep>0)){
            return Err("invalid household heating".into());
        }
        for (name,r) in &c.usage.rules{
            if r.salvage.as_ref().is_some_and(|s|c.items.get(s).is_none_or(|out|out.mass<=0||out.mass>c.items[name].mass))
                ||!(0..c.scale).contains(&r.threshold){return Err("invalid salvaged material".into());}
            if r.into.is_empty(){
                if r.per<=0||r.per>c.scale||r.methods.iter().any(|m|!c.parameters.methods.contains_key(m)){return Err("invalid service interval".into());}
                continue;
            }
            if r.per<=0||r.qty<=0||c.items[name].mass as i128!=c.items[&r.into].mass as i128*r.qty as i128{
                return Err("invalid wear or residue mass".into());
            }
        }
        c.verify_recipe_mass()?;
        if !c.statuses.sound(){return Err("invalid status definitions".into());}
        if c.usage.aged.values().any(|&(n,d)|n<=0||n>c.scale||d<0||d>c.at/c.day){return Err("invalid initial durability".into());}
        for place in c.places.values(){
            if let Some(town)=&place.town{
                if !c.public.contains_key(town){c.public.insert(town.clone(),c.landmarks(town));}
            }
        }
        c.geo=crate::index::Geography::compile(&c);
        c.clusters=crate::cluster::ClusterGraph::compile(&c);
        c.shard_map=crate::shard::ShardMap::compile(&c,day.rules.get("shards"),borders)?;
        c.products=crate::index::Products::compile(&c);
        if c.sources.values().flatten().any(|s|!c.products.id.contains_key(&s.product)){
            return Err("missing source product index".into());
        }
        c.outdoors=crate::travel::Ground::compile(&mut c);
        c.validate_routes()?;
        c.parameters.stow_minutes=c.parameters.stow["minutes"].as_i64().filter(|t|*t>0).ok_or("missing stow duration")?;
        c.parameters.year_period=(||{
            let year=&c.parameters.year;
            Some(i128::from((year["num"].as_i64().filter(|&n|n>0)?-1)/year["den"].as_i64().filter(|&n|n>0)?+1))
        })();
        let mut limits=std::collections::BTreeSet::new();
        for op in ["take","craft"]{
            let mut found=false;
            for (id,row) in &c.actions{
                if !c.primitive(id).is_some_and(|p|p["op"]==op){continue;}
                let class=row["class"].as_str().ok_or("missing work class")?;
                limits.insert(*c.parameters.max.get(class).filter(|&&n|n>0).ok_or("invalid work limit")?);
                found=true;
            }
            if !found{return Err(format!("missing {op} action").into());}
        }
        if limits.len()!=1{return Err("ambiguous work limit".into());}
        c.parameters.work_limit=limits.pop_first().unwrap();
        let p = &c.parameters;
        let records=&c.reshape["records"];
        for key in ["cognition","activity"]{
            let class=c.reshape[key].as_str().ok_or("missing record class")?;
            let rule=&records[class];
            if !matches!(rule["atTerminate"].as_str(),Some("hold"|"clear"|"keep"))
                || (rule["atTerminate"]=="hold")!=rule.get("atRevive").is_some(){
                return Err("invalid lifecycle record".into());
            }
        }
        if c.reshape["records"]!=*crate::day0::rule(&day.rules,"terminate","records")? ||
            c.reshape["cognition"]==c.reshape["activity"]{return Err("incompatible lifecycle rules".into());}
        if c.day <= 0 || p.tick <= 0 || p.market.period_days<=0 || p.turn<=0 || p.expiry<=0 || c.scale.checked_mul(c.scale) != Some(UNIT)
            || !(1..=16).contains(&p.digits) || p.stability <= 0 || p.reinforce < UNIT
            || c.residents.is_empty()
            || c.at != day.initial.state["clock"]["minute"].as_i64().ok_or("missing clock")?
            || c.homes.values().flatten().any(|id| c.places.get(id).is_none_or(|x| x.landing.is_none()))
            || c.residents.values().any(|r| !c.places.contains_key(&r.place)||
                r.empty_currencies.iter().any(|k|!c.items.get(k).is_some_and(|it|it.medium)))
            || c.sources.values().flatten().any(|s| !c.items.contains_key(&s.product) || s.qty.parse::<u64>().is_err())
            || p.methods.values().any(|m| m.rate <= 0) {
            return Err("invalid county data".into());
        }
        c.regrowth.validate(&c,day)?;
        for body in c.residents.values().chain(c.visitors.values()).map(|r| &r.body)
            .chain(c.births.values().flat_map(|h|h.values()).flat_map(|b|b.values()).flat_map(|o|o.values().map(|t|&t.body))) {
            if !c.learning.covers(body)||c.recipes.values().any(|r|!body.opening_factors.contains_key(&r.skill)){
                return Err("incomplete skill definitions or body factors".into());
            }
            body.verify_form()?;
            body.verify_statuses(&c.statuses,c.at)?;
            if !p.motion.get(&body.species).is_some_and(|profile|profile.matches(body,c.scale)){return Err("invalid body".into());}
        }
        Ok(c)
    }

    // 创制腿只认登记配方的产物与失败残料，以及器具磨尽后的残料。
    pub(crate) fn craftable(&self,resource:&str)->bool{
        self.recipes.values().flat_map(|r|&r.outputs).any(|o|o.resource==resource||o.broken.as_ref().is_some_and(|(residue,_)|residue==resource))
            ||self.usage.rules.values().any(|r|!r.into.is_empty()&&r.into==resource||r.salvage.as_deref()==Some(resource))
    }

    // 每组投料按最轻的合法选择计，产出不得重于投入。工艺损耗允许，不消耗的工具不计。
    fn verify_recipe_mass(&self)->Result<(),Box<dyn std::error::Error>>{
        let physical:std::collections::BTreeMap<_,_>=self.items.values().map(|it|(it.item.as_str(),i128::from(it.mass8))).collect();
        for (name,r) in &self.recipes{
            let mut spent=0;
            for group in &r.inputs{
                let mut least=None;
                for option in group{
                    if option.qty<=0{return Err(format!("invalid recipe quantity: {name}").into());}
                    for item in &option.items{
                        let mass=if option.consumed{
                            physical.get(item.as_str()).ok_or_else(||format!("unknown recipe input: {name}/{item}"))?*i128::from(option.qty)
                        }else{0};
                        least=Some(least.map_or(mass,|n:i128|n.min(mass)));
                    }
                }
                spent+=least.unwrap_or(0);
            }
            let mut made=0;
            for out in &r.outputs{
                if out.qty<=0{return Err(format!("invalid recipe quantity: {name}").into());}
                let mass=|resource:&str|self.items.get(resource).map(|it|i128::from(it.mass8)).ok_or_else(||format!("unknown recipe output: {name}/{resource}"));
                let residue=out.broken.as_ref().map_or(Ok(0),|(resource,n)|mass(resource).map(|m|m*i128::from(*n)))?;
                made+=mass(&out.resource)?.max(residue)*i128::from(out.qty);
            }
            if made>spent{return Err(format!("recipe mass gain: {name} {spent}<{made}").into());}
        }
        Ok(())
    }

    // K5 裁定 A：只校验运行依赖的已编译元数据。fits=0 表示不兼容；
    // 非食物的空 volumes 合法，不从它反推原始容器体积或承重。
    fn validate_projection_data(&self)->Result<(),Box<dyn std::error::Error>>{
        for (name,item) in &self.items{
            for (product,fit) in &item.fits{
                if !self.items.contains_key(product)||!matches!(fit,Fit::Count(n) if *n>=0){
                    return Err(format!("invalid vessel capacity: {name}/{product}").into());
                }
            }
            if item.volumes.values().any(|n|*n<=0){return Err(format!("invalid item volume: {name}").into());}
        }
        for source in self.sources.values().flatten(){
            let item=self.items.get(&source.product).filter(|it|it.mass>0)
                .ok_or_else(||format!("invalid source product: {}",source.product))?;
            if source.vessel&&(item.volumes.is_empty()||
                self.items.values().filter(|it|!it.fits.is_empty()).any(|it|!it.fits.contains_key(&source.product))){
                return Err(format!("missing vessel product metadata: {}",source.product).into());
            }
        }
        Ok(())
    }

    pub fn draw(&self, stream: &str, subject: &str, at: i64, site: &str) -> (u128, u128) {
        crate::day0::draw(self.seed,self.parameters.digits,stream,subject,at,site)
    }

    pub fn primitive(&self, id: &str) -> Option<&Value> {
        let family = self.actions.get(id)?["effects"]["success"][0]["family"].as_str()?;
        self.effects.get(family)?["outputs"].get(0)
    }
}

#[cfg(test)]
mod projection_validation_023{
    use super::*;
    use std::path::Path;

    #[test]
    fn projection_load_rejects_invalid_metadata_and_accepts_incompatibility(){
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let trial=|change:fn(&mut Value)|{
            let mut initial:crate::day0::Opening=serde_json::from_value(serde_json::to_value(&day.initial).unwrap()).unwrap();
            change(&mut initial.county);
            let mut copy=Day0{manifest:serde_json::from_value(serde_json::to_value(&day.manifest).unwrap()).unwrap(),
                initial,rules:day.rules.clone(),place_rows:day.place_rows.clone(),wire:day.wire.clone()};
            County::take(&mut copy)
        };
        let valid=trial(|_|{}).unwrap();
        assert!(valid.items.values().any(|it|!it.fits.is_empty()&&it.volumes.is_empty()));
        assert!(valid.items.values().flat_map(|it|it.fits.values()).any(|f|matches!(f,Fit::Count(0))));
        let mass=trial(|county|{
            let product=county["sources"].as_object().unwrap().values().flat_map(|v|v.as_array().unwrap()).next().unwrap()["product"].as_str().unwrap().to_owned();
            county["items"][product]["mass"]=0.into();
        }).err().unwrap().to_string();
        assert!(mass.starts_with("invalid source product:"),"{mass}");
        let missing=trial(|county|{
            let product=county["sources"].as_object().unwrap().values().flat_map(|v|v.as_array().unwrap()).next().unwrap()["product"].as_str().unwrap().to_owned();
            county["items"].as_object_mut().unwrap().remove(&product);
        }).err().unwrap().to_string();
        assert!(missing.starts_with("invalid source product:")||missing.starts_with("invalid vessel capacity:"),"{missing}");
        for (value,prefix) in [(serde_json::json!("unknown"),"invalid vessel capacity:"),(serde_json::json!(-1),"invalid vessel capacity:")]{
            let mut initial:crate::day0::Opening=serde_json::from_value(serde_json::to_value(&day.initial).unwrap()).unwrap();
            let fits=initial.county["items"].as_object_mut().unwrap().values_mut().find(|it|!it["fits"].as_object().unwrap().is_empty()).unwrap()["fits"].as_object_mut().unwrap();
            *fits.values_mut().next().unwrap()=value;
            let mut copy=Day0{manifest:serde_json::from_value(serde_json::to_value(&day.manifest).unwrap()).unwrap(),initial,
                rules:day.rules.clone(),place_rows:day.place_rows.clone(),wire:day.wire.clone()};
            let error=County::take(&mut copy).err().unwrap().to_string();
            assert!(error.starts_with(prefix),"{error}");
        }
        let volume=trial(|county|{
            let product=county["sources"].as_object().unwrap().values().flat_map(|v|v.as_array().unwrap())
                .find(|s|s["vessel"]==true).unwrap()["product"].as_str().unwrap().to_owned();
            county["items"][&product]["volumes"]=serde_json::json!({});
            county["items"][&product]["volumeParts"]=serde_json::json!({});
        }).err().unwrap().to_string();
        assert!(volume.starts_with("missing vessel product metadata:"),"{volume}");
        let key=trial(|county|{
            let product=county["sources"].as_object().unwrap().values().flat_map(|v|v.as_array().unwrap())
                .find(|s|s["vessel"]==true).unwrap()["product"].as_str().unwrap().to_owned();
            let fits=county["items"].as_object_mut().unwrap().values_mut().find(|it|it["fits"].as_object().unwrap().len()>1).unwrap()["fits"].as_object_mut().unwrap();
            fits.remove(&product);
        }).err().unwrap().to_string();
        assert!(key.starts_with("missing vessel product metadata:"),"{key}");
    }
}

#[cfg(test)]
#[test]
fn recipes_that_gain_mass_are_refused_at_mount(){
    use serde_json::json;
    use std::path::Path;
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let county=&day.initial.county;
    // 真实物件里挑一件公斤货和一件更轻的货。
    let find=|test:&dyn Fn(i64)->bool|county["items"].as_object().unwrap().iter()
        .find(|(_,it)|test(it["mass8"].as_i64().unwrap())).map(|(k,it)|(k.clone(),it["item"].clone(),it["mass8"].as_i64().unwrap())).unwrap();
    let (kilo,item,_)=find(&|m|m==UNIT);
    let (_,light,_)=find(&|m|m>0&&m<UNIT);
    let name=county["recipes"].as_object().unwrap().iter().find(|(_,r)|r["mend"].is_null()).unwrap().0.clone();
    let mount=|inputs:Value,qty:i64|{
        let mut initial:crate::day0::Opening=serde_json::from_value(serde_json::to_value(&day.initial).unwrap()).unwrap();
        let row=&mut initial.county["recipes"][&name];
        row["inputs"]=inputs;
        row["outputs"]=json!([{"resource":kilo,"qty":qty,"broken":null}]);
        County::take(&mut Day0{manifest:serde_json::from_value(serde_json::to_value(&day.manifest).unwrap()).unwrap(),
            initial,rules:day.rules.clone(),place_rows:day.place_rows.clone(),wire:day.wire.clone()}).map(|_|()).map_err(|e|e.to_string())
    };
    let one=json!({"items":[item],"qty":1,"consumed":true});
    let gain=|r:Result<(),String>|assert!(r.as_ref().is_err_and(|e|e.starts_with(&format!("recipe mass gain: {name}"))),"{r:?}");
    assert_eq!(mount(json!([[one]]),1),Ok(()));
    assert_eq!(mount(json!([[one],[one],[one]]),2),Ok(()));
    gain(mount(json!([[one]]),2));
    // 可选投料按最轻的算，工具不能顶料。
    gain(mount(json!([[one,{"items":[light],"qty":1,"consumed":true}]]),1));
    gain(mount(json!([[one],[{"items":[item],"qty":1,"consumed":false}]]),2));
}
