use crate::index::{Person,Population,Site,Tap};
use crate::{body::{Body, Table}, data::{Cell, County}, ledger::{Ledger, Refusal, DENIED}, trade::Offer, view::Selection, wire::rejected};
use serde::Serialize;
use serde_json::{json,Value};
use std::collections::{BTreeSet,BTreeMap};

#[derive(Serialize,Clone,serde::Deserialize)]
pub struct Activity {
    pub started: i64,
    pub due: i64,
    pub action: Action,
}

#[derive(Serialize,Clone,serde::Deserialize)]
pub enum Action {
    Wait, Sleep, Await,
    Walk { place: String, landing: Cell },
    Ingest { from: crate::ledger::Source, resource: String, qty: i64 },
    Work { point: String, stock: String, method: String, asked:i64 },
    Craft { recipe: String, batches: i64, skill: i64 },
    Stow { direction: crate::data::Direction, owner:String, key: String, qty: i64, to: Option<String> },
}

#[derive(Serialize,serde::Deserialize)]
pub struct Actor {
    pub body: Body,
    pub site: String,
    pub pos: Cell,
    pub home: Option<String>,
    pub known: BTreeSet<String>,
    pub memory: Value,
    pub recall:crate::memory::Recall,
    pub observations:Vec<Observation>,
    pub familiar:Vec<Site>,
    pub trials:Vec<Experience>,
    pub location:Site,
    pub autonomous: Option<i64>,
    pub wake: Option<i64>,
    pub settled: i64,
    pub activity: Option<Activity>,
    pub lost: bool,
    pub reshape: Option<crate::reshape::Reshape>,
}

#[derive(Serialize, Clone,serde::Deserialize)]
pub struct Observation {
    pub minute: i64,
    pub encounters: u32,
    pub site:Site,
    pub stocks:Vec<(Tap,i128)>,
    pub stored:Vec<Stored>,
    pub household:Vec<(crate::index::Good,i128)>,
}
#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Stored{
    pub resource:String,pub purpose:String,pub balance:i128,pub spendable:bool
}
#[derive(Serialize,serde::Deserialize)]
pub struct Experience{
    pub seen:crate::memory::Trace,
    pub stuck:Option<usize>,
    pub site:Site,pub need:usize,pub resource:String,pub won:i64,pub lost:i64,
}
impl Actor{
    fn compile(&mut self,c:&County)->Result<(),Refusal>{
        self.familiar=self.known.iter().filter_map(|name|c.geo.by_name.get(name).copied()).collect();
        if let Some(entries)=self.memory.as_object(){
            for (site,m) in entries{
                let Some(&site)=c.geo.by_name.get(site) else{continue};
                if let Some(attempts)=m["tries"]["v"].as_object(){
                    for (need,t) in attempts{
                        if let Some(index)=self.body.needs.iter().position(|n|n.id==*need){
                            let resource=c.items.iter().find(|(_,row)|t["item"]==row.item).ok_or(crate::ledger::UNKNOWN)?.0.clone();
                            self.trials.push(Experience{site,need:index,resource,stuck:t["stuck"].as_u64().map(|n|n as usize),
                                seen:crate::memory::Trace{minute:m["tries"]["got"].as_i64().ok_or(crate::ledger::UNKNOWN)?,
                                repeats:m["tries"]["n"].as_u64().unwrap_or(0) as u32},
                                won:t["won"].as_i64().ok_or(crate::ledger::UNKNOWN)?,lost:t["lost"].as_i64().ok_or(crate::ledger::UNKNOWN)?});
                        }
                    }
                }
            }
        }
        Ok(())
    }
}

impl Actor {
    pub fn busy(&self)->bool{
        self.activity.as_ref().is_some_and(|a|!matches!(a.action,Action::Wait))
    }

    pub fn away(&self) -> bool {
        self.lost || self.activity.as_ref().is_some_and(|a| matches!(a.action, Action::Sleep | Action::Walk {..}))
    }
    pub fn body_at(&self, c: &County, now: i64) -> Body {
        let mut body = self.body.clone();
        if !self.lost {
            body.settle(now-self.settled,c.day,self.activity.as_ref().is_some_and(|a| matches!(a.action,Action::Sleep)));
        }
        body
    }
    pub fn work_at(&self, c: &County) -> &str {
        self.home.as_deref().filter(|home| c.places.contains_key(*home)).unwrap_or(&self.site)
    }
}

#[derive(Serialize,serde::Deserialize)]
pub struct Game {
    pub minute: i64,
    pub inputs: Vec<Value>,
    pub actors: Population,
    pub seats: BTreeSet<String>,
    pub created: Value,
    pub ledger: Ledger,
    pub abandoned:BTreeSet<String>,
    pub offers: Table<Offer>,
    pub offer_seq: u64,
    pub events: Vec<Value>,
    pub halt: Option<Value>,
    #[serde(skip)]
    pub checkpoint: Option<String>,
    pub stopped:bool,
    #[serde(skip)]
    pub occupants: Table<BTreeSet<String>>,
    #[serde(skip)]
    pub due: BTreeMap<i64,Vec<Person>>,
}

impl Game {
    pub fn new(c: &County) -> Self {
        Self {minute:c.at, inputs:vec![], actors:Population::default(), seats:BTreeSet::new(), created:Value::Null,
            abandoned:c.abandoned.clone(),ledger:Ledger::default(), offers:Table::new(), offer_seq:0, events:vec![], halt:None,
            occupants:Table::new(), due:BTreeMap::new(),stopped:false,checkpoint:None}
    }

    pub fn subject(&self) -> Result<Option<&str>, Refusal> {
        match self.seats.len() {
            0 => Ok(None),
            1 => Ok(self.seats.first().map(String::as_str)),
            _ => Err("E-DISPLAY-SUBJECT"),
        }
    }

    pub fn schedule(&mut self, id: &str, time: i64) {
        self.due.entry(time).or_default().push(self.actors.id(id));
    }

    pub fn wake(&mut self, id: &str, time: i64) {
        let Some(actor) = self.actors.get_mut(id) else {return};
        if actor.autonomous.is_none() || actor.lost || actor.activity.is_some() || actor.wake.is_some_and(|n|n<=time) {return;}
        actor.wake = Some(time);
        self.schedule(id,time);
    }

    fn start(&mut self, c: &County, selected: &Selection) -> Result<Value,Refusal> {
        let choice = &selected.targets;
        let template = c.templates.get(&choice["species"]).and_then(|row| row.get(&choice["origin"])).ok_or(DENIED)?;
        let home = &choice["lodge"];
        if !c.homes.get(&choice["place"]).is_some_and(|list| list.contains(home)) {return Err("E-ACT-SLOT");}
        let place = &c.places[home];
        let pos = place.landing.clone().ok_or(DENIED)?;
        let mut body = template.body.clone();
        let mut seats = BTreeSet::new();
        for h in &mut body.holdings {
            if h["kind"] == c.parameters.stow["lodgeKind"] { h["subject"] = json!(home); }
            if h["kind"] == c.parameters.seat {seats.insert(h["subject"].as_str().ok_or(DENIED)?.to_owned());}
        }
        if !seats.contains(&c.avatar) { return Err(DENIED); }
        let mut lots = template.lots.clone();
        for lot in &mut lots {
            if lot.place.is_some() { lot.place = Some(home.clone()); }
        }
        let ledger = Ledger::open(c,&lots)?;
        let mut known = BTreeSet::from([home.clone()]);
        if let Some(town) = &place.town {
            known.extend(c.landmarks(town));
        }
        let mut actors: Table<_> = c.residents.iter().map(|(id,r)| (id.clone(),Actor{
            body:r.body.clone(), site:r.place.clone(), pos:r.pos.clone(), home:r.home.clone(),
            recall:crate::memory::Recall{wants:r.wants.iter().filter_map(|(key,qty)|c.items.iter().find(|(_,it)|it.item==*key).map(|(name,_)|(c.products.id[name],*qty))).collect(),buffer:Some(r.buffer),market:r.market.as_ref().and_then(|site|c.geo.by_name.get(site)).copied(),..Default::default()},
            known:r.known.iter().cloned().collect(), memory:r.memory.clone(), observations:vec![],familiar:vec![],trials:vec![],location:c.geo.by_name[&r.place],
            autonomous:Some(r.since),wake:r.wake,settled:c.at,activity:None,lost:false,reshape:None
        })).collect();
        actors.insert(c.avatar.clone(),Actor{body,site:home.clone(),pos:pos.clone(),home:Some(home.clone()),
            recall:Default::default(),
            known,memory:json!({}),observations:vec![],familiar:vec![],trials:vec![],location:c.geo.by_name[home],autonomous:None,wake:None,settled:c.at,
            activity:None,lost:false,reshape:None});
        let mut created = template.created.clone();
        created[&c.avatar]["props"]["birthplace"] = json!(choice["place"]);
        created[&c.avatar]["props"]["pos"] = json!(pos);
        for a in actors.values_mut(){a.compile(c)?;}
        self.actors=actors.into();
        for index in self.actors.ids(){
            let id=self.actors.name(index);
            let a=&self.actors[index];
            self.occupants.entry(a.site.clone()).or_default().insert(id.to_owned());
            if let Some(wake) = a.wake {self.due.entry(wake).or_default().push(index);}
        }
        self.ledger = ledger;
        // 冻结开局在登记自主资格之后让同住者互报近况。
        for id in c.residents.keys(){self.meet(c,id);}
        self.seats = seats;
        self.created = created;
        self.observe(c,&c.avatar);
        Ok(json!({}))
    }

    pub fn act(&mut self,c:&County,opening:&[Value],body:&Value) -> Value {
        let seq = self.inputs.len();
        if body.get("stateSeq").is_some_and(|v| v != seq) {
            return json!({"result":"rejected","code":"E-ACT-STALE","stateSeq":seq});
        }
        let Some(id) = body.get("actionId").or(body.get("act")).and_then(Value::as_str) else {return rejected("E-WIRE-ENVELOPE")};
        if body.get("act").is_some_and(|v| v != id) {return rejected("E-WIRE-ENVELOPE");}
        let Some(primitive) = c.primitive(id) else {return rejected("E-ACT-UNKNOWN")};
        let before = self.minute;
        self.halt = None;
        self.inputs.push(body.clone());
        self.stopped=false;
        let result = (|| {
            let subject = self.subject()?.map(str::to_string);
            if subject.as_deref().is_some_and(|who|self.actors[who].busy()){return Err("E-ACT-BUSY");}
            let menu = self.menu(c,opening,subject.as_deref());
            let selection = menu.choose(id,body)?;
            let op = primitive["op"].as_str().ok_or("E-ACT-UNKNOWN")?;
            let Some(actor) = subject else {
                if op != "create" {return Err(DENIED);}
                return self.start(c,&selection);
            };
            if op.starts_with("offer.") {
                return self.trade(c,&actor,op,&selection);
            }
            let (action,duration) = self.prepare(c,&actor,primitive,&selection)?;
            let end = self.minute.checked_add(duration).ok_or(DENIED)?;
            self.begin(c,&actor,action,end)?;
            self.advance(c,end,Some(&actor))
        })();
        self.receipt(before,result)
    }

    pub fn step(&mut self,c:&County,minutes:i64) -> Value {
        if self.actors.is_empty() {return rejected(DENIED);}
        self.halt = None;
        self.inputs.push(json!({"step":minutes}));
        self.stopped=false;
        let before = self.minute;
        let result = self.advance(c,before+minutes,None);
        self.receipt(before,result)
    }

    fn receipt(&self,before:i64,result:Result<Value,Refusal>) -> Value {
        let seq = self.inputs.len();
        let mut r = match result {
            Ok(facts) => {
                let mut out = json!({"result":"ok","events":{"from":seq,"to":seq}});
                if facts.as_object().is_some_and(|o| !o.is_empty()) {out["facts"] = facts;}
                out
            }
            Err(code) => {
                let mut out = if code=="E-WIRE-REPLY" {json!({"result":"error","code":code})} else {rejected(code)};
                if let Some(facts) = self.halt.as_ref().and_then(|h|h.get("facts")) {out["facts"]=facts.clone();}
                out
            }
        };
        r["stateSeq"]=json!(seq);
        r["advancedMinutes"]=json!(self.minute-before);
        if self.stopped{r["stoppedByWatch"]=json!(true);}
        r
    }
}

impl County {
    pub fn landmarks(&self, town:&str) -> BTreeSet<String> {
        let mut result = BTreeSet::from([town.to_owned()]);
        result.extend(self.places.iter().filter(|(_,p)|p.town.as_deref()==Some(town) && p.landmark).map(|(id,_)|id.clone()));
        for road in &self.parameters.roads {
            if road.from == town {result.insert(road.to.clone());}
            if road.to == town {result.insert(road.from.clone());}
        }
        result
    }
}
