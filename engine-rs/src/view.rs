use crate::{body::{Body, Table, UNIT, ratio},data::{County, Source},game::{Game, Observation},ledger::{Lot, Refusal, DENIED},trade::Offer,wire::rejected};
use serde_json::{json,Value};
use std::collections::BTreeSet;

pub struct LocalStock<'a> {
    pub point: &'a str,
    pub row: &'a Source,
    pub available: i128,
}

// 只交付亲眼可见的批次、当前感官与仍然有效的回忆。居民的选择函数没有世界、账本或其他人的引用。
pub struct SubjectiveView<'a> {
    pub id: &'a str,
    pub site: &'a str,
    pub body: Body,
    pub lots: Vec<(&'a String,&'a Lot)>,
    pub here: Vec<LocalStock<'a>>,
    pub known: BTreeSet<&'a str>,
    pub recalled: Vec<(&'a str,&'a Observation)>,
    pub offers: Vec<&'a Offer>,
    pub speed:i64,
    pub minute:i64,
}

pub struct Menu {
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
                let i = matches.next().ok_or(SLOT)?.0;
                if matches.next().is_some(){return Err(SLOT);}
                i
            };
            let v = list.get(idx).ok_or(SLOT)?;
            if wanted.is_some_and(|q| q!=v){return Err(SLOT);}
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
    fn sources<'a>(&'a self,c:&'a County,site:&str)->Vec<LocalStock<'a>>{
        c.places[site].points.iter().flat_map(|point| {
            c.sources.get(point).into_iter().flatten().map(move |row| LocalStock{
                point,row,available:self.ledger.reserves[&row.unit][&row.stock]
            })
        }).collect()
    }

    pub fn observe(&mut self,c:&County,id:&str) {
        let actor=&self.actors[id];
        if actor.lost {return;}
        let site=&actor.site;
        let stocks=self.sources(c,site).iter().map(|s|s.shown()).collect();
        let stored=self.ledger.held(id).filter(|(_,l)|l.place.as_ref()==Some(site))
            .map(|(_,l)| account(l)).collect();
        let encounters = actor.observations.get(site).map_or(0,|v|v.encounters+u32::from(v.minute!=self.minute));
        let actor=self.actors.get_mut(id).unwrap();
        actor.observations.insert(actor.site.clone(),Observation{minute:self.minute,encounters,stocks,stored});
    }

    pub fn perceive<'a>(&'a self,c:&'a County,id:&'a str)->SubjectiveView<'a>{
        let a=&self.actors[id];
        let body=a.body_at(c,self.minute);
        let mut known:BTreeSet<&str>=a.known.iter().map(|s|s.as_str()).collect();
        known.extend(c.places[&a.site].chain.iter().map(String::as_str));
        let recalled:Vec<_>=a.observations.iter().filter(|(k,v)|{
            if **k==a.site{return false;}
            let age=self.minute-v.minute;
            let mut span=c.parameters.stability;
            for _ in 0..v.encounters{
                if span>=age{break;}
                span=ratio(span,c.parameters.reinforce,UNIT);
            }
            age<=span
        }).map(|(k,v)|(k.as_str(),v)).collect();
        for site in recalled.iter().map(|(site,_)|*site).chain(std::iter::once(a.site.as_str())) {
            known.insert(site);
            let place=&c.places[site];
            if let Some(town)=&place.town {
                if place.landmark || site==town {
                    known.extend(c.places.iter().filter(|(_,p)|p.town.as_ref()==Some(town)&&p.landmark).map(|(id,_)|id.as_str()));
                    known.insert(town);
                    for r in &c.parameters.roads {
                        if r.from==*town {known.insert(&r.to);}
                        if r.to==*town {known.insert(&r.from);}
                    }
                }
            }
        }
        let offers=self.offers.values().filter(|o|o.visible(id,&a.site,self.minute)).collect();
        SubjectiveView{id,site:&a.site,lots:self.ledger.reachable(id,&body,&a.site),here:self.sources(c,&a.site),known,recalled,
            offers,speed:self.ledger.speed(c,id,&body),body,minute:self.minute}
    }

    pub fn snapshot(&self,c:&County,opening:&[Value],body:&Value)->Value{
        let id=match self.subject(){Ok(a)=>a,Err(code)=>return rejected(code)};
        let mut screen=json!({});
        for key in ["panel","subject"] {if let Some(v)=body.get(key){screen[key]=v.clone();}}
        let mut out=json!({"result":"ok","screen":screen,"stateSeq":self.inputs.len(),"measures":c.measures,
            "here":null,"self":null,"scene":null,"recalled":null,"offers":null,
            "now":{"minute":self.minute,"day":self.minute/c.day,"minuteOfDay":self.minute%c.day,"gaps":[]}});
        let unobserved = rejected("E-DISPLAY-SUBJECT");
        if let Some(id)=id {
            let a=&self.actors[id];
            let v=self.perceive(c,id);
            if body["subject"].as_str().is_some_and(|who|who!=id && !v.known.contains(who)){return unobserved;}
            let p=&c.places[v.site];
            if !a.lost {
                out["here"]=json!({"place":v.site,"chain":p.chain});
                out["now"]=c.now(v.site,self.minute,self.ledger.load(c,id,&a.body));
                let people:Vec<_>=self.occupants.get(v.site).into_iter().flatten().filter(|other| *other!=id && !self.actors[*other].lost)
                    .map(|other|json!({"id":other,"kind":"person","template":null})).collect();
                let mut ground=std::collections::BTreeMap::new();
                for lot in self.ledger.goods.values().flat_map(|r|r.values()).filter(|l|l.place.as_deref()==Some(v.site)&&c.items.contains_key(&l.resource)) {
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
                    if site!=v.site{continue;}
                    row["place"]=json!(site);
                    stored.push(row);
                } else {
                    if c.items.contains_key(&lot.resource){carried.push(row.clone());}
                    accounts.push(row);
                }
            }
            for (site,record) in &v.recalled{
                for lot in &record.stored {
                    let mut row=lot.clone();
                    row["place"]=json!(site);
                    row["seenAgo"]=json!(v.minute-record.minute);
                    stored.push(row);
                }
                for source in &record.stocks {
                    if v.here.iter().any(|s|source["place"]==s.point && source["stock"]==s.row.stock){continue;}
                    let mut row=source.clone();
                    row["seenAgo"]=json!(v.minute-record.minute);
                    remembered.push(row);
                }
            }
            for lot in &stored {accounts.push(json!({"resource":lot["resource"],"purpose":lot["purpose"],"balance":lot["balance"]}));}
            let needs:Vec<_>=v.body.needs.iter().filter(|_|!a.lost).map(|n|json!({"need":n.id,"status":n.status,"severity":n.severity as f64/UNIT as f64})).collect();
            let skills:Vec<_>=v.body.skills.iter().map(|(key,s)|json!({"skill":key,"base":s["stored"],"value":s["stored"],"band":null})).collect();
            out["recalled"]=json!({"sources":remembered});
            out["offers"]=json!(v.offers.iter().map(|o|o.shown(id,v.minute)).collect::<Vec<_>>());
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
        let rule=&self.parameters.market;
        let day=minute/self.day;
        let now=minute%self.day;
        let period=rule["periodDays"].as_i64().unwrap();
        let start=rule["openMinute"].as_i64().unwrap();
        let close=rule["closeMinute"].as_i64().unwrap();
        let held=day>=period && day%period==0;
        let open=held && now>=start && now<close;
        let next=if held && now<start {day} else {(day/period+1)*period};
        json!({"open":open,"opensIn":(!open).then_some(next*self.day+start-minute),"closesIn":open.then_some(close-now)})
    }
}
