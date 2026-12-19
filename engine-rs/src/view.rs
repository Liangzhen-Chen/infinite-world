use crate::{index::{Tap,Site},game::Stored};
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

pub struct Menu {
    pub causes:Table<Refusal>,
    pub rows: Vec<Value>,
    pub unavailable: Vec<Value>,
    pub keys: Table<Vec<(String,String)>>,
}

#[derive(Default)]
pub struct Selection {
    pub targets: Table<String>,
    pub numbers: Table<i64>,
    pub lot: Option<(String,String)>,
}

const SLOT:&str="E-ACT-SLOT";
impl Menu {
    pub fn choose(&self,id:&str,body:&Value)->Result<Selection,Refusal>{
        let row = self.rows.iter().find(|r|r["act"]==id).ok_or(DENIED)?;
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
                if !filter["allow"][indexes[by]].as_array().ok_or(SLOT)?.contains(&json!(indexes[slot])) {return Err(SLOT);}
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
            LocalStock{point,row,tap,available:self.ledger.reserves[&row.unit][&row.stock]}
        })
    }

    pub fn observe(&mut self,c:&County,id:&str,arrived:bool){
        if self.actors[id].lost{return;}
        self.public_facts(c,id,arrived);
        self.observe_goods(c,id,arrived);
    }

    pub(crate) fn observe_goods(&mut self,c:&County,id:&str,arrived:bool){
        if self.actors[id].lost{return;}
        let i=self.actors.id(id);
        let a=&self.actors[i];
        let site=a.location;
        // holdingsKnown 在记忆中把同资源、同用途的各批合为一行。脚下现见仍逐批显示。
        let mut stored:Vec<Stored>=Vec::new();
        for (_,l) in self.ledger.held(id).filter(|(_,l)|l.place.as_ref()==Some(&a.site)&&c.items.contains_key(&l.resource)){
            if let Some(row)=stored.iter_mut().find(|x|x.resource==l.resource&&x.purpose==l.purpose){
                row.balance+=l.qty;
            }else{
                stored.push(Stored{resource:l.resource.clone(),purpose:l.purpose.clone(),balance:l.qty,spendable:l.spendable});
            }
        }
        stored.sort_by(|a,b|(&a.resource,&a.purpose).cmp(&(&b.resource,&b.purpose)));
        let seen=crate::memory::Trace{minute:self.minute,repeats:0};
        let household=if a.home.as_ref()==Some(&a.site){
            a.body.household.iter().flat_map(|holder|self.ledger.held(holder))
                .filter(|(_,l)|l.place.as_ref()==Some(&a.site)&&l.spendable)
                .filter_map(|(_,l)|Some((l.good?,l.qty))).collect()
        }else{Vec::new()};
        let observations=&mut self.actors[i].observations;
        match observations.binary_search_by_key(&site,|o|o.site){
            Ok(k)=>{
                let old=&mut observations[k];
                old.encounters+=u32::from(self.minute!=old.minute);
                old.minute=self.minute;
                if old.stored!=stored||!old.goods_seen.fresh(&c.parameters,self.minute){
                    old.goods_seen=seen;
                }else if arrived{old.goods_seen.revisit(&c.parameters,self.minute);}
                old.stored=stored;
                old.household=household;
            }
            Err(k)=>observations.insert(k,Observation{site,minute:self.minute,encounters:0,goods_seen:seen,stored,household})
        }
    }

    pub fn local<'a>(&'a self,c:&'a County,id:&'a str)->SubjectiveView<'a>{
        use crate::phases::Phase;
        let mut v={let _span=Phase::Perception.start();self.local_goods(c,id)};
        v.offers={let _span=Phase::Quotes.start();self.visible_terms(c,id,v.site,&v.lots)};
        v
    }

    pub fn local_goods<'a>(&'a self,c:&'a County,id:&'a str)->SubjectiveView<'a>{
        let a=&self.actors[id];
        let body=if a.settled==self.minute{std::borrow::Cow::Borrowed(&a.body)}else{std::borrow::Cow::Owned(a.body_at(c,self.minute))};
        let recalled:Vec<_>=a.observations.iter().filter(|v|{
            if v.site==a.location{return false;}
            crate::memory::Trace{minute:v.minute,repeats:v.encounters}.fresh(&c.parameters,self.minute)
        }).map(|v|(c.geo.name(v.site),v)).collect();
        SubjectiveView{id,site:&a.site,motion:a.motion(c,&body),lots:self.ledger.reachable(id,&body,&a.site,a.home.as_deref()),here:self.sources(c,a.location).collect(),
            known:Vec::new(),recalled,offers:vec![],speed:0,body,minute:self.minute}
    }

    // 当地满足需要时无需枚举地标、去重、称量行囊或查询路程。
    pub fn bearings(&self,c:&County,v:&mut SubjectiveView<'_>){
        let a=&self.actors[v.id];
        if v.speed==0{v.speed=v.motion.speed(&c.parameters.speed,c.scale,self.ledger.mass(c,v.id));}
        if !v.known.is_empty(){return;}
        let chain=&c.geo.chain[a.location.0];
        // 只合并本次能看见和记得的地点。编号升序就是地名字典序，
        // 同一地点经多个地标出现时只置一次位，不反复排序整个地标表。
        let mut bits=vec![0u64;c.geo.names.len().div_ceil(u64::BITS as usize)];
        let mut include=|s:Site|bits[s.0/64]|=1u64<<(s.0%64);
        for &site in a.familiar.iter().chain(chain){include(site);}
        let mut expanded=None;
        for site in v.recalled.iter().map(|(_,o)|o.site).chain(std::iter::once(a.location)){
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
        for (i,mut word) in bits.into_iter().enumerate(){
            while word!=0{
                v.known.push(Site(i*64+word.trailing_zeros() as usize));
                word&=word-1;
            }
        }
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
        let id=match self.subject(seat){Ok(a)=>a,Err(code)=>return rejected(code)};
        let mut screen=json!({});
        for key in ["panel","subject"] {if let Some(v)=body.get(key){screen[key]=v.clone();}}
        let mut out=json!({"result":"ok","screen":screen,"stateSeq":self.seq(),"measures":c.measures,
            "here":null,"self":null,"scene":null,"recalled":null,"offers":null,
            "now":{"minute":self.minute,"day":self.minute/c.day,"minuteOfDay":self.minute%c.day,"gaps":[]}});
        let unobserved = rejected("E-DISPLAY-SUBJECT");
        if let Some(id)=id {
            let a=&self.actors[id];
            let v=self.perceive(c,id);
            if body["subject"].as_str().is_some_and(|who|who!=id && !c.geo.by_name.get(who).is_some_and(|i|v.known.contains(i))){return unobserved;}
            let p=&c.places[v.site];
            if !a.lost {
                out["here"]=json!({"place":v.site,"chain":p.chain});
                out["now"]=c.now(v.site,self.minute,v.motion.load(&c.parameters.speed,c.scale,self.ledger.mass(c,id)));
                let people:Vec<_>=self.occupants.get(v.site).into_iter().flatten().filter(|other| *other!=id && !self.actors[*other].lost)
                    .map(|other|json!({"id":other,"kind":"person","template":null})).collect();
                let mut ground=std::collections::BTreeMap::new();
                for (_,lot) in self.ledger.ground_at(v.site).filter(|(_,l)|c.items.contains_key(&l.resource)) {
                    *ground.entry((&lot.resource,lot.owner==id)).or_insert(0i128)+=lot.qty;
                }
                let goods:Vec<_>=ground.iter().map(|((r,m),q)|json!({"resource":r,"mine":m,"qty":q.to_string()})).collect();
                let sources:Vec<_>=v.here.iter().map(LocalStock::shown).collect();
                out["scene"]=json!({"people":people,"goods":goods,"sources":sources,"facility":p.facility,"marketDay":c.market(self.minute)});
            }
            let mut accounts=vec![];
            let mut carried=vec![];
            let mut stored=vec![];
            let mut remembered=vec![];
            for (_,lot) in self.ledger.held(id){
                let mut row=account(lot);
                if let Some(site)=&lot.place {
                    if site!=v.site||a.lost||!c.items.contains_key(&lot.resource){continue;}
                    row["place"]=json!(site);
                    stored.push(row);
                } else {
                    if c.items.contains_key(&lot.resource){carried.push(row.clone());}
                    accounts.push(row);
                }
            }
            for record in &a.observations{
                if record.site==a.location||!record.goods_seen.fresh(&c.parameters,self.minute){continue;}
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
                let (base,value)=v.body.score(c,key,v.minute);
                json!({"skill":key,"base":base as f64/c.scale as f64,"value":value.map(|n|n as f64/c.scale as f64),"band":null})
            }).collect();
            out["recalled"]=json!({"sources":remembered});
            out["offers"]=json!(v.offers.iter().map(|o|o.shown(v.minute)).collect::<Vec<_>>());
            out["self"]=json!({"subject":id,"reshape":a.reshape.as_ref().map(|r|r.shown(c,self,&a.site)),"accounts":accounts,
                "carried":carried,"stored":stored,"needs":needs,"holdings":v.body.holdings,"skills":skills});
        } else if body["subject"].as_str().is_some_and(|site|!c.homes.contains_key(site)){return unobserved;}
        let menu=self.menu(c,opening,id);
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
