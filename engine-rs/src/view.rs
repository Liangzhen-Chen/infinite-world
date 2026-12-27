use crate::index::{Tap,Site,Whom};
use crate::capability::LocalActorView;
use crate::{body::{Body, Table, UNIT},data::{County, Source},game::{Game, Observation},ledger::{Lot, Refusal, DENIED},trade::Quote,wire::rejected};
use serde_json::{json,Value};

pub struct LocalStock<'a> {
    pub point: &'a str,
    pub tap:Tap,
    pub row: &'a Source,
    pub available: i128,
}

// 只交付亲眼可见的批次、当前感官与仍然有效的回忆。居民的选择函数没有世界、账本或其他人的引用。
pub struct SubjectiveView<'a> {
    pub id: &'a str,
    pub site: &'a str,
    pub body: std::borrow::Cow<'a,Body>,
    pub motion:crate::motion::Motion,
    pub lots: Vec<(&'a String,&'a Lot)>,
    pub here: Vec<LocalStock<'a>>,
    pub known:Vec<Site>,
    pub recalled: Vec<(&'a str,&'a Observation)>,
    pub offers: Vec<Quote<'a>>,
    pub speed:i64,
    pub minute:i64,
}

impl SubjectiveView<'_>{
    // 本人觉得出的症状。界面与求医决策随 S7-1b 接上，网页协议暂不带。
    #[allow(dead_code)]
    pub(crate) fn symptoms(&self)->&[crate::body::SymptomBand]{self.body.symptoms()}
}

pub struct Menu {
    pub optional:Table<std::collections::BTreeSet<String>>,
    pub causes:Table<Refusal>,
    pub blocked_targets:Table<Table<Refusal>>,
    pub rows: Vec<Value>,
    pub unavailable: Vec<Value>,
    pub keys: Table<Vec<(String,String)>>,
}

#[derive(Default,Clone)]
pub struct Selection {
    pub targets: Table<String>,
    pub numbers: Table<i64>,
    pub lot: Option<(String,String)>,
}

const SLOT:&str="E-ACT-SLOT";

fn promised_goods<'a>(c:&County,lots:impl Iterator<Item=&'a Lot>)->Vec<Value>{
    let mut goods=Table::<i128>::new();
    for lot in lots.filter(|l|l.purpose!=c.unmaterialized.purpose&&c.items.contains_key(&l.resource)){
        *goods.entry(lot.resource.clone()).or_default()+=lot.qty;
    }
    goods.iter().map(|(id,n)|json!({"resource":id,"qty":n.to_string()})).collect()
}

impl Menu {
    pub fn choose(&self,id:&str,body:&Value)->Result<Selection,Refusal>{
        if let Some(blocked)=self.blocked_targets.get(id){
            if let Some(target)=body["targets"]["id"].as_str().or_else(||body["targets"]["offer"].as_str()){
                if let Some(&reason)=blocked.get(target){return Err(reason);}
            }else if blocked.len()==1&&!self.rows.iter().any(|r|r["act"]==id){
                return Err(*blocked.values().next().unwrap());
            }
        }
        let row = self.rows.iter().find(|r|r["act"]==id).ok_or_else(||self.causes.get(id).copied().unwrap_or(DENIED))?;
        if body.get("cell").is_some() {
            if row["op"]!="walk" || ["slots","numbers","targets","leg","stop"].iter().any(|k|body.get(k).is_some()) {return Err(SLOT);}
            return Ok(Selection::default());
        }
        if body.get("approach").is_some(){return Err(SLOT);}
        if (body.get("leg").is_some()||body.get("stop").is_some()) && row["op"]!="walk" {return Err(SLOT);}
        if body.get("leg").is_some_and(|n|n.as_i64().unwrap_or(0)<1) ||
           body.get("stop").is_some_and(|b|b!=true||body.get("leg").is_some()) {return Err(SLOT);}
        let slots = row["slots"].as_object().ok_or(SLOT)?;
        let numbers = row["numbers"].as_object().ok_or(SLOT)?;
        for (field,map) in [("targets",slots),("slots",slots),("numbers",numbers)] {
            if body[field].as_object().is_some_and(|obj|obj.keys().any(|k|!map.contains_key(k))) {return Err(SLOT);}
        }
        let mut selected = Selection::default();
        let mut indexes = Table::new();
        for (name,choices) in slots {
            let list = choices.as_array().ok_or(SLOT)?;
            let wanted = body["targets"].get(name);
            if wanted.is_none()&&body["slots"].get(name).is_none()&&self.optional.get(id).is_some_and(|s|s.contains(name)){continue;}
            let idx = if let Some(n)=body["slots"].get(name) {
                n.as_u64().ok_or(SLOT)? as usize
            } else {
                let target = wanted.ok_or(SLOT)?;
                let mut matches = list.iter().enumerate().filter(|(_,v)| *v == target);
                let i = matches.next().ok_or("why_target_gone")?.0;
                if matches.next().is_some(){return Err("why_target_ambiguous");}
                i
            };
            let v = list.get(idx).ok_or(SLOT)?;
            if wanted.is_some_and(|q| q!=v){return Err("why_target_gone");}
            if name=="goods" {selected.lot=self.keys.get(id).and_then(|keys|keys.get(idx)).cloned();}
            selected.targets.insert(name.clone(),v.as_str().ok_or(SLOT)?.into());
            indexes.insert(name.clone(),idx);
        }
        if let Some(cascade)=row["cascade"].as_object(){
            for (slot,filter) in cascade {
                let by = filter["by"].as_str().ok_or(SLOT)?;
                if self.optional.get(id).is_some_and(|s|s.contains(by))&&!indexes.contains_key(by){continue;}
                let Some(&child)=indexes.get(slot) else{continue};
                let parent=*indexes.get(by).ok_or(SLOT)?;
                if !filter["allow"][parent].as_array().ok_or(SLOT)?.contains(&json!(child)){return Err(SLOT);}
            }
        }
        for (key,bounds) in numbers {
            let v=body["numbers"][key].as_i64().ok_or(SLOT)?;
            if v<bounds["min"].as_i64().ok_or(SLOT)? || v>bounds["max"].as_i64().ok_or(SLOT)? {return Err(SLOT);}
            selected.numbers.insert(key.clone(),v);
        }
        Ok(selected)
    }
}

impl Game {
    fn sources<'a>(&'a self,c:&'a County,site:Site)->impl Iterator<Item=LocalStock<'a>>+'a{
        c.geo.nearby[site.0].iter().map(move |&tap| {
            let (point,row)=c.geo.source(tap);
            LocalStock{point,row,tap,available:self.ledger().reserves()[&row.unit][&row.stock]}
        })
    }

    pub fn local<'a>(&'a self,c:&'a County,id:impl Whom+'a)->SubjectiveView<'a>{
        let id=id.whom(self.actors());
        let mut v=self.local_goods(c,id);
        v.offers=self.visible_terms(c,id,v.site,&v.lots);
        v
    }

    // 库存只依赖持有人、位置和观察时间。销缺时不用复制身体再计算步速和附近水源。
    pub(crate) fn known_stores<'a>(&'a self,c:&'a County,id:impl Whom)->(Vec<(&'a String,&'a Lot)>,Vec<(&'a str,&'a Observation)>){
        let id=id.whom(self.actors());
        let a=&self.actors()[id];
        let lots=self.ledger().reachable(&id,&a.body,a.site(),a.home.as_deref());
        if a.observations.is_empty(){return (lots,Vec::new());}
        let mut recalled=Vec::with_capacity(a.observations.len());
        recalled.extend(a.observations.iter().filter(|v|{
            if v.site==a.location(){return false;}
            v.trace().fresh(&c.parameters,self.minute)
        }).map(|v|(c.geo.name(v.site),v)));
        (lots,recalled)
    }

    pub fn local_goods<'a>(&'a self,c:&'a County,id:impl Whom+'a)->SubjectiveView<'a>{
        let id=id.whom(self.actors());
        let a=&self.actors()[id];
        let body=if a.settled==self.minute{std::borrow::Cow::Borrowed(&a.body)}else{std::borrow::Cow::Owned(a.body_at(c,self.minute))};
        let (lots,recalled)=self.known_stores(c,id);
        let motion=a.motion(c,&body);
        // 步速按真实的身体算，交出去的身体只留本人觉得出的。
        let body=body.subjective().map_or(body,std::borrow::Cow::Owned);
        SubjectiveView{id:id.name(),site:a.site(),motion,lots,here:self.sources(c,a.location()).collect(),
            known:Vec::new(),recalled,offers:vec![],speed:0,body,minute:self.minute}
    }

    // 当地满足需要时无需枚举地标、去重、称量行囊或查询路程。
    pub fn bearings(&self,c:&County,v:&mut SubjectiveView<'_>){
        let a=&self.actors()[v.id];
        if v.speed==0{v.speed=v.motion.speed(&c.parameters.speed,c.scale,self.ledger().mass(c,v.id));}
        if !v.known.is_empty(){return;}
        let chain=&c.geo.chain[a.location().0];
        // 只合并本次能看见和记得的地点。编号升序就是地名字典序，
        // 同一地点经多个地标出现时只置一次位，不反复排序整个地标表。
        let mut small=[0u64;16];
        let mut large;
        let words=c.geo.names.len().div_ceil(u64::BITS as usize);
        let bits=if words<=small.len(){&mut small[..words]}else{large=vec![0u64;words];large.as_mut_slice()};
        let mut include=|s:Site|bits[s.0/64]|=1u64<<(s.0%64);
        for &site in a.familiar.iter().chain(chain){include(site);}
        // 亲见或当面听来的存量也指明了取用点。原事发时刻到期后不再据此指路。
        // 这里仅加入该点，不把转述当成到访，不展开周围地标或读取远处实存。
        for fact in &a.recall.stock{
            if fact.time.fresh(&c.parameters,v.minute){include(c.geo.sources[fact.key.0].0);}
        }
        let mut expanded=None;
        for site in v.recalled.iter().map(|(_,o)|o.site).chain(std::iter::once(a.location())){
            let near=&c.geo.adjacent[site.0];
            include(site);
            // adjacent 首项是地点本身，后缀是所属聚落的同一份公共地标。
            if near.len()>1{
                let town=c.geo.town[site.0];
                if town.is_none()||expanded!=town{
                    expanded=town;
                    for &other in &near[1..]{include(other);}
                }
            }
        }
        v.known.reserve(bits.iter().map(|word|word.count_ones() as usize).sum());
        for (i,mut word) in bits.iter().copied().enumerate(){
            while word!=0{
                v.known.push(Site(i*64+word.trailing_zeros() as usize));
                word&=word-1;
            }
        }
    }

    // 看板与居民都只能在本人所在地点看见尚未离场的人。
    pub(crate) fn people_here<'a>(&'a self,v:&'a SubjectiveView<'_>)->impl Iterator<Item=&'a String>+'a{
        self.visible_people(v.id,v.site)
    }
    pub(crate) fn visible_people<'a>(&'a self,id:&'a str,site:&'a str)->impl Iterator<Item=&'a String>+'a{
        self.people_at(site).filter(move |other|
            *other!=id&&self.actors()[*other].visible_at(site))
    }

    // 名单与次序仍由 visible_people 决定，只把每个人换成旁人看得见的投影。
    pub(crate) fn visible_projections<'a>(&'a self,id:&'a str,site:&'a str)->impl Iterator<Item=LocalActorView<'a>>+'a{
        self.visible_people(id,site).map(|other|LocalActorView::seen(other,&self.actors()[other]))
    }

    pub fn perceive<'a>(&'a self,c:&'a County,id:&'a str)->SubjectiveView<'a>{
        let mut view=self.local(c,id);
        self.bearings(c,&mut view);
        view
    }

    #[cfg(test)]
    pub fn snapshot(&self,c:&County,opening:&[Value],body:&Value)->Value{
        self.snapshot_as(c,opening,body,None)
    }

    pub fn snapshot_as(&self,c:&County,opening:&[Value],body:&Value,seat:Option<&str>)->Value{
        if body["panel"]=="restart" || (body.get("previewCell").is_some() && body.get("previewOffset").is_some()){
            return rejected("E-WIRE-ENVELOPE");
        }
        let id=match self.subject(seat){Ok(a)=>a,Err(code)=>return rejected(code)};
        let mut screen=json!({});
        for key in ["panel","subject"] {if let Some(v)=body.get(key){screen[key]=v.clone();}}
        let mut out=json!({"result":"ok","visual":true,"screen":screen,"stateSeq":self.seq(),"measures":c.measures,
            "here":null,"self":null,"scene":null,"recalled":null,"offers":null,
            "now":{"minute":self.minute,"day":self.minute/c.day,"minuteOfDay":self.minute%c.day,"gaps":[]}});
        if seat.is_none()&&(self.actors().is_empty()||self.birth.is_some()){
            if let Some(act)=opening.first().and_then(|row|row["act"].as_str()){
                out["opening"]=json!({"act":act});
                if self.actors().is_empty(){
                    let choices=c.templates.iter().flat_map(|(species,origins)|origins.iter().map(move |(origin,t)|
                        json!({"species":species,"origin":origin,"goods":promised_goods(c,t.lots.iter())}))).collect::<Vec<_>>();
                    out["opening"]["choices"]=json!(choices);
                }
                if let Some(birth)=self.birth.as_ref().filter(|b|c.birth(b).is_some_and(|t|Some(t.subject.as_str())==id)){
                    let template=c.birth(birth).unwrap();
                    let stored=promised_goods(c,template.lots.iter().filter(|l|l.place.as_ref()==Some(&birth["lodge"])));
                    out["opening"]["identity"]=json!({"species":birth["species"],"origin":birth["origin"],"lodge":birth["lodge"],
                        "generation":id.and_then(|who|crate::game::opening_generation(&self.created,who)),"storedAtEntry":stored});
                }
            }
        }
        let unobserved = rejected("E-DISPLAY-SUBJECT");
        if let Some(id)=id {
            let a=&self.actors()[id];
            let v=self.perceive(c,id);
            if body["subject"].as_str().is_some_and(|who|who!=id && !c.geo.by_name.get(who).is_some_and(|i|v.known.contains(i))){return unobserved;}
            let p=&c.places[v.site];
            let calendar=self.calendar_of(c,id);
            let travelling=a.on_road().is_some();
            if !a.lost && !travelling {
                out["here"]=json!({"place":v.site,"chain":p.chain});
                out["now"]=c.now_in(Some(&self.weather),v.site,a.pos(),calendar,self.minute,v.motion.load(&c.parameters.speed,c.scale,self.ledger().mass(c,id)));
                let listings=self.listings_here(&v);
                let people:Vec<_>=self.visible_projections(v.id,v.site)
                    .map(|other|self.visible_person(&other,&listings)).collect();
                let mut ground=std::collections::BTreeMap::new();
                for (_,lot) in self.ledger().ground_at(v.site).filter(|(_,l)|c.items.contains_key(&l.resource)) {
                    *ground.entry((&lot.resource,lot.owner==id)).or_insert(0i128)+=lot.qty;
                }
                let goods:Vec<_>=ground.iter().map(|((r,m),q)|json!({"resource":r,"mine":m,"qty":q.to_string()})).collect();
                let sources:Vec<_>=v.here.iter().map(LocalStock::shown).collect();
                // 与居民决策读同一份场所工具，只取脚下这一处。
                let tools:std::collections::BTreeSet<_>=c.geo.tools[a.location().0].iter().collect();
                out["spatial"]=self.spatial(c,&v);
                out["scene"]=json!({"people":people,"goods":goods,"sources":sources,"facility":p.facility,"tools":tools,"marketDay":c.market(self.minute)});
            }
            if travelling && !a.lost {
                out["spatial"]=self.spatial(c,&v);
                out["now"]=c.now_in(Some(&self.weather),v.site,a.pos(),calendar,self.minute,v.motion.load(&c.parameters.speed,c.scale,self.ledger().mass(c,id)));
                out["now"].as_object_mut().unwrap().remove("weather");
            }
            // Send the larger public basemap only for the county map, including resumed trips.
            if !a.lost && (travelling||body["panel"]=="county") {out["spatial"]["county"]["backdrop"]=c.backdrop.clone();}
            let mut accounts=vec![];
            let mut carried=vec![];
            let mut stored=vec![];
            let mut remembered=vec![];
            for (_,lot) in self.ledger().held(id){
                let mut row=account(lot);
                if let Some(site)=&lot.place {
                    if site!=v.site||a.lost||travelling||!c.items.contains_key(&lot.resource){continue;}
                    row["place"]=json!(site);
                    stored.push(row);
                } else {
                    if c.items.contains_key(&lot.resource){
                        let mut piece=row.clone();
                        if let Some(left)=lot.durability(c){piece["durability"]=json!(left);}
                        carried.push(piece);
                    }
                    accounts.push(row);
                }
            }
            for record in &a.observations{
                if record.site==a.location()||!record.goods_seen.fresh(&c.parameters,self.minute){continue;}
                let site=c.geo.name(record.site);
                for lot in &record.stored {
                    let mut row=json!({"resource":lot.resource,"purpose":lot.purpose,"balance":lot.balance.to_string()});
                    row["place"]=json!(site);
                    row["seenAgo"]=json!(v.minute-record.goods_seen.minute);
                    stored.push(row);
                }
            }
            for fact in &a.recall.stock{
                let tap=fact.key;
                if !fact.time.fresh(&c.parameters,self.minute)||v.here.iter().any(|s|s.tap==tap){continue;}
                let (point,row)=c.geo.source(tap);
                let mut row=LocalStock{point,row,tap,available:fact.value}.shown();
                row["seenAgo"]=json!(v.minute-fact.time.minute);
                remembered.push(row);
            }
            for lot in &stored {accounts.push(json!({"resource":lot["resource"],"purpose":lot["purpose"],"balance":lot["balance"]}));}
            let needs:Vec<_>=v.body.needs.iter().filter(|_|!a.lost).map(|n|json!({"need":n.id,"status":n.status,"severity":n.severity as f64/UNIT as f64})).collect();
            let skills:Vec<_>=v.body.skills.keys().map(|key|{
                let (base,value)=a.score(c,key,v.minute);
                json!({"skill":key,"base":base as f64/c.scale as f64,"value":value.map(|n|n as f64/c.scale as f64),"band":c.learning.band(value.unwrap_or(base))})
            }).collect();
            out["recalled"]=json!({"sources":remembered});
            out["memory"]=self.memory_batch(c,id);
            if !a.lost && !travelling {
                let terms:Vec<_>=self.known_agreements(id).map(|r|r.shown()).collect();
                if !terms.is_empty(){out["obligations"]=json!(terms);}
                // 仅整屏玩家视图预测收货后的负重，不进入居民报价与决策路径。
                let motion=a.effective_motion(c,self.minute);
                let held_mass=self.ledger().mass(c,id);
                out["offers"]=json!(v.offers.iter().map(|o|{
                    let mut row=o.shown(v.minute);
                    // 只有本人看得到本人当前交付动作的拒因。
                    let field=if o.mine{"makerCannot"}else{"cannot"};
                    if row[field].is_object(){
                        if let Some((key,lot,n))=self.own_quoted_lot(c,id,&self.offers()[o.id]){
                            if let Err(why)=self.give_lot(c,id,key,lot,n){
                                let facts=&mut row[field]["facts"];
                                facts["ownerReason"]=json!(why);
                                if let Some(worn)=c.wearable(lot){
                                    if lot.holding.as_deref()==Some(worn){facts["worn"]=json!(true);}
                                }
                            }
                        }
                    }
                    if row["cannot"].is_null()&&row["makerCannot"].is_null(){
                        let extra=if o.mine{crate::trade::extra_mass(c,o.give,o.qty,o.want,o.want_qty)}
                            else{crate::trade::extra_mass(c,o.want,o.want_qty,o.give,o.qty)};
                        let mass=held_mass+extra;
                        let (load,factor)=motion.load(&c.parameters.speed,c.scale,mass);
                        row["afterTrade"]=json!({"loadRatio":load as f64/c.scale as f64,"speedFactor":factor as f64/c.scale as f64,
                            "speed":motion.speed(&c.parameters.speed,c.scale,mass) as f64/c.parameters.metre as f64});
                    }
                    let targets=json!({"offer":o.id});
                    for key in ["makerCannot","cannot"]{
                        if row[key].is_object(){self.explain_refusal(c,id,&mut row[key],&targets);}
                    }
                    row
                }).collect::<Vec<_>>());
            }
            out["self"]=json!({"subject":id,"reshape":a.reshape.as_ref().map(|r|r.shown(c,self,a.site())),"accounts":accounts,
                "notices":self.events.iter().rev().filter(|e|e["ok"]==true&&e.get("fact").is_none()&&e["actor"]==id&&e["audience"].get(id).is_some()
                    &&e["minute"].as_i64().is_some_and(|t|self.minute-t<c.day)).map(|e|{
                    let mut row=e.clone();
                    let fields=row.as_object_mut().unwrap();
                    fields.remove("place");
                    fields.remove("audience");
                    fields.remove("heat");
                    row
                }).collect::<Vec<_>>(),
                "carried":carried,"stored":stored,"needs":needs,"holdings":self.holdings(c,id),"skills":skills});
        } else if body["subject"].as_str().is_some_and(|site|!c.homes.contains_key(site)){return unobserved;}
        let menu=self.menu_for(c,opening,id,(body["bindings"]==true).then_some(&out));
        if let Some(who)=id{
            let count=self.stall_count(who);
            if count>0{
                let actor=&self.actors()[who];
                let walk=menu.rows.iter().find(|a|a["op"]=="walk");
                let places=walk.and_then(|a|a["slots"]["place"].as_array()).into_iter().flatten()
                    .filter_map(|v|v.as_str()).collect::<Vec<_>>();
                let visible=self.perceive(c,who);
                let will_walk=|target:&Value|walk.is_some()&&c.leaves_by_cell(&visible,actor.pos(),target);
                let exits=out["spatial"]["scene"]["exits"].as_array().into_iter().flatten()
                    .filter(|e|will_walk(e)).filter_map(|e|e["id"].as_str()).collect::<Vec<_>>();
                let mut stall=json!({"count":count,"places":places,"exits":exits,
                    "sleep":menu.rows.iter().any(|a|a["op"]=="sleep")&&crate::game::Action::Sleep.closes_stall()});
                // 按键连走时，随本步视图一起返回从实际落点出发的下一步预览。
                let offset=body.get("previewOffset").and_then(|delta|{
                    let x=actor.pos().x.checked_add(delta["x"].as_i64()?)?;
                    let y=actor.pos().y.checked_add(delta["y"].as_i64()?)?;
                    Some(json!({"x":x,"y":y}))
                });
                if let Some(target)=body.get("previewCell").or(offset.as_ref()){
                    stall["leaving"]=json!(will_walk(target));
                    if offset.is_some(){stall["previewTarget"]=target.clone();}
                }
                out["stall"]=stall;
            }
        }
        out["menu"]=Value::Array(menu.rows);
        out["unavailable"]=Value::Array(menu.unavailable);
        out
    }
}

impl LocalStock<'_>{
    fn shown(&self)->Value{json!({"place":self.point,"stock":self.row.stock,"product":self.row.product,"qty":self.available.to_string()})}
}

fn account(l:&Lot)->Value{json!({"resource":l.resource,"purpose":l.purpose,"balance":l.qty.to_string()})}

impl County {
    pub fn market(&self,minute:i64)->Value {
        let (next,close)=self.parameters.market.hours(minute,self.day);
        json!({"open":close.is_some(),"opensIn":close.is_none().then_some(next-minute),"closesIn":close.map(|t|t-minute)})
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::{day0::Day0,game::Action};
    use std::{collections::BTreeSet,path::Path};

    // 期望值从世界的场所类型表取，不看引擎编出的索引。
    #[test]
    fn the_scene_lists_the_fixed_tools_of_this_place_and_no_other(){
        let read=|path:&str|->Value{serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap()};
        let kinds=read("../world/ontology/dimensions/facility_type.json");
        let wire=read("../world/schema/wire-v1.json");
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let fitted=|site:&str|->BTreeSet<String>{
            c.places[site].facility.as_ref().and_then(|k|kinds["rows"][k]["tools"].as_array()).into_iter().flatten()
                .map(|t|t.as_str().unwrap().to_owned()).collect()
        };
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let look=|g:&Game,id:&str|{
            let v=g.snapshot_as(&c,&[],&json!({}),Some(id));
            assert!(crate::wire::valid(&wire,"reply-result-v1",&v),"{id}");
            v
        };
        let workshops:Vec<_>=c.places.keys().filter(|p|!fitted(p).is_empty()).cloned().collect();
        let mut visited=BTreeSet::new();
        for place in &workshops{
            let kind=c.places[place].facility.clone();
            if !visited.insert(kind){continue;}
            let id=c.residents.keys().find(|id|{
                let site=g.actors()[*id].site();
                fitted(site).is_empty()&&c.places[site].town==c.places[place].town
            }).unwrap().clone();
            // 同镇就有工坊，人不在那里便看不见。
            assert_eq!(look(&g,&id)["scene"]["tools"],json!([]),"{id}");
            let a=&g.actors()[&id];
            let speed=g.ledger().speed(&c,&id,&a.body);
            let (dt,landing)=c.walk(a.site(),a.pos(),place,g.minute,speed).unwrap();
            let end=g.minute+dt.max(1);
            g.begin(&c,&id,Action::Walk{place:place.clone(),landing},end).unwrap();
            assert!(look(&g,&id)["scene"].is_null(),"{id}");
            g.advance(&c,end,Some(&id)).unwrap();
            assert_eq!(g.actors()[&id].site(),place);
            assert_eq!(look(&g,&id)["scene"]["tools"],json!(fitted(place)),"{place}");
        }
        assert!(visited.len()>1);
        println!("SCENE-TOOLS {visited:?}");
    }
}
