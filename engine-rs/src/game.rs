use crate::index::{Person,Population,Site};
use crate::scheduler::Rejection;
use crate::{body::{Body, Table}, data::{Cell, County}, ledger::{Ledger, Refusal, DENIED}, trade::Offers, view::Selection, wire::rejected};
use serde::Serialize;
use serde_json::{json,Value};
use std::collections::{BTreeSet,BTreeMap};

#[derive(Serialize,Clone,serde::Deserialize)]
pub struct Activity {
    pub started: i64,
    pub due: i64,
    pub action: Action,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub extra:Vec<(String,i64)>,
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
    // 索引只缩小同户候选范围。当前位置与当前持有关系仍逐次重验。
    #[serde(skip)]
    pub family:Vec<Person>,
    #[serde(skip)]
    pub skill_day:std::cell::RefCell<Option<(i64,Vec<(usize,i64)>)>>,
    pub location:Site,
    pub autonomous: Option<i64>,
    pub wake: Option<i64>,
    pub settled: i64,
    // 决策投影不能切碎真实结算间隔。保留最近一次节拍、摄入或睡眠起止的八位定点值。
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub anchor:Option<(i64,Vec<i64>)>,
    pub activity: Option<Activity>,
    pub lost: bool,
    pub reshape: Option<crate::reshape::Reshape>,
}

#[derive(Serialize, Clone,serde::Deserialize)]
pub struct Observation {
    pub minute: i64,
    pub encounters: u32,
    pub site:Site,
    pub goods_seen:crate::memory::Trace,
    pub stored:Vec<Stored>,
    pub household:Vec<(crate::index::Good,i128)>,
}
#[derive(Clone,PartialEq,Serialize,serde::Deserialize)]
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
    fn rewind(body:&mut Body,at:i64,anchor:&Option<(i64,Vec<i64>)>)->i64{
        if let Some((start,values))=anchor{
            for (n,&s) in body.needs.iter_mut().zip(values){n.severity=s;}
            return *start;
        }
        at
    }

    pub fn project_body(&mut self,c:&County,at:i64,sleeping:bool,commit:bool){
        if self.settled!=at{
            let start=Self::rewind(&mut self.body,self.settled,&self.anchor);
            if !commit&&self.anchor.is_none(){
                self.anchor=Some((start,self.body.needs.iter().map(|n|n.severity).collect()));
            }
            c.growth.apply(&mut self.body,at,Some(self.settled),c.scale);
            self.body.settle(at-start,c.day,sleeping);
            self.settled=at;
        }
        if commit{self.anchor=None;}
    }

    pub fn body_at(&self, c: &County, now: i64) -> Body {
        let mut body = self.body.clone();
        if !self.lost {
            let start=Self::rewind(&mut body,self.settled,&self.anchor);
            c.growth.apply(&mut body,now,Some(self.settled),c.scale);
            body.settle(now-start,c.day,self.activity.as_ref().is_some_and(|a| matches!(a.action,Action::Sleep)));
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
    pub inputs: std::collections::VecDeque<Value>,
    pub offset: usize,
    pub birth: Option<Table<String>>,
    #[serde(skip)]
    pub names:std::sync::Arc<[String]>,
    #[serde(skip)]
    pub metrics:crate::metrics::Counts,
    pub actors: Population,
    pub seats: BTreeSet<String>,
    pub created: Value,
    pub ledger: Ledger,
    pub abandoned:BTreeSet<String>,
    pub offers: Offers,
    #[serde(skip)]
    pub book:crate::trade::OfferIndex,
    pub offer_seq: u64,
    pub events: Vec<Value>,
    pub halt: Option<Value>,
    #[serde(skip)]
    pub panicked:bool,
    #[cfg(test)]
    #[serde(skip)]
    pub fail_exchange:bool,
    #[serde(skip)]
    #[cfg(test)]
    pub checkpoint: Option<String>,
    pub stopped:bool,
    #[serde(skip)]
    pub occupants: Table<BTreeSet<String>>,
    #[serde(skip)]
    pub due: BTreeMap<i64,Vec<Person>>,
    #[serde(skip)]
    pub dependent:BTreeSet<Person>,
}

impl Game {
    pub fn new(c: &County) -> Self {
        Self {minute:c.at, inputs:Default::default(), offset:0, birth:None, names:Default::default(), metrics:Default::default(), actors:Population::default(), seats:BTreeSet::new(), created:Value::Null,
            abandoned:c.abandoned.clone(),ledger:Ledger::default(), offers:Offers::default(), book:Default::default(), offer_seq:0, events:vec![], halt:None,
            occupants:Table::new(), due:BTreeMap::new(),dependent:BTreeSet::new(),stopped:false,panicked:false,
            #[cfg(test)] fail_exchange:false,#[cfg(test)] checkpoint:None}
    }

    pub fn seq(&self)->usize { self.offset+self.inputs.len() }

    fn record(&mut self,c:&County,entry:Value){
        // 一个世界日按分钟推进的诊断窗口，另容纳建人输入。顺序号独立于窗口。
        if self.inputs.len()>c.day as usize{
            self.inputs.pop_front();
            self.offset+=1;
        }
        self.inputs.push_back(entry);
        self.halt=None;
        self.stopped=false;
    }

    pub fn log_event(&mut self,c:&County,event:Value){
        self.metrics.event_count+=1;
        if self.events.len()>=c.day as usize{self.events.remove(0);}
        self.events.push(event);
    }

    pub fn subject(&self,seat:Option<&str>) -> Result<Option<&str>, Refusal> {
        if let Some(id)=seat {
            return self.seats.get(id).map(|s|Some(s.as_str())).ok_or("E-DISPLAY-SUBJECT");
        }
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
        if actor.wake.is_some(){self.metrics.woke_early+=1;}
        actor.wake = Some(time);
        self.schedule(id,time);
    }

    fn residents(c:&County)->Table<Actor>{
        c.residents.iter().map(|(id,r)| (id.clone(),Actor{
            body:r.body.clone(), site:r.place.clone(), pos:r.pos.clone(), home:r.home.clone(),
            recall:crate::memory::Recall{
                currencies:r.empty_currencies.iter().map(|coin|c.products.id[coin]).collect(),
                wants:r.wants.iter().filter_map(|(key,qty)|c.items.iter().find(|(_,it)|it.item==*key).map(|(name,_)|(c.products.id[name],*qty))).collect(),
                buffer:Some(r.buffer),market:r.market.as_ref().and_then(|site|c.geo.by_name.get(site)).copied(),..Default::default()},
            known:r.known.iter().cloned().collect(), memory:r.memory.clone(), observations:vec![],familiar:vec![],trials:vec![],location:c.geo.by_name[&r.place],
            autonomous:Some(r.since),wake:r.wake,settled:c.at,anchor:None,activity:None,lost:false,reshape:None,
            family:vec![],skill_day:Default::default()
        })).collect()
    }

    pub fn resident_start(&mut self,c:&County,seats:BTreeSet<String>)->Result<(),Refusal>{
        if seats.is_empty()||!self.actors.is_empty(){return Err("E-DISPLAY-SUBJECT");}
        let mut actors=Self::residents(c);
        for name in &seats {
            let actor=actors.get_mut(name).ok_or("E-DISPLAY-SUBJECT")?;
            actor.autonomous=None;
            actor.wake=None;
            actor.body.holdings.push(json!({"subject":name,"kind":c.parameters.seat,"template":null}));
        }
        self.install(c,actors,Ledger::open(c,&[])?,seats,Value::Null)
    }

    fn start(&mut self,c:&County,selected:&Selection)->Result<Value,Refusal>{
        let choice=&selected.targets;
        let template=c.birth(choice).ok_or("E-ACT-SLOT")?;
        let home=&choice["lodge"];
        let place=&c.places[home];
        let pos=template.spot.clone();
        let body=template.body.clone();
        let subject=&template.subject;
        if !body.holdings.iter().any(|h|h["kind"]==c.parameters.seat&&h["subject"]==*subject)
            || c.residents.contains_key(subject){return Err(DENIED);}
        let seats=BTreeSet::from([subject.clone()]);
        let ledger=Ledger::open(c,&template.lots)?;
        let mut known=BTreeSet::from([home.clone()]);
        if let Some(town)=&place.town {known.extend(c.landmarks(town));}
        let mut actors=Self::residents(c);
        actors.insert(subject.clone(),Actor{body,site:home.clone(),pos:pos.clone(),home:Some(home.clone()),
            recall:Default::default(),
            known,memory:json!({}),observations:vec![],familiar:vec![],trials:vec![],location:c.geo.by_name[home],autonomous:None,wake:None,settled:c.at,anchor:None,
            activity:None,lost:false,reshape:None,family:vec![],skill_day:Default::default()});
        let mut created = template.created.clone();
        created[subject]["props"]["pos"]=json!(pos);
        self.install(c,actors,ledger,seats,created)?;
        self.birth=Some(choice.clone());
        Ok(json!({}))
    }

    pub fn index_families(&mut self){
        let mut members=Table::<Vec<Person>>::new();
        for i in self.actors.ids(){
            for house in &self.actors[i].body.household{members.entry(house.clone()).or_default().push(i);}
        }
        for i in self.actors.ids(){
            let a=&mut self.actors[i];
            a.family=a.body.household.iter().flat_map(|h|members[h].iter().copied()).collect();
            a.family.sort_unstable();
            a.family.dedup();
        }
    }

    pub fn family_here(&self,i:Person)->impl Iterator<Item=Person>+'_{
        let a=&self.actors[i];
        a.family.iter().copied().filter(move |&other|{
            let b=&self.actors[other];
            b.location==a.location&&b.body.household.iter().any(|h|a.body.household.contains(h))
        })
    }

    fn install(&mut self,c:&County,mut actors:Table<Actor>,ledger:Ledger,seats:BTreeSet<String>,created:Value)->Result<(),Refusal>{
        self.names=actors.keys().cloned().collect();
        for (id,a) in &mut actors{
            a.compile(c)?;
            for (_,l) in ledger.held(id){
                if let Some(&g)=c.products.id.get(&l.resource).filter(|g|c.products.medium[g.0]){
                    a.recall.currencies.insert(g);
                }
            }
        }
        self.actors=actors.into();
        self.index_families();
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
        for id in self.seats.clone(){self.observe(c,&id,true);}
        Ok(())
    }

    #[cfg(test)]
    pub fn act(&mut self,c:&County,opening:&[Value],body:&Value) -> Value {
        self.act_as(c,opening,body,None)
    }

    pub fn act_as(&mut self,c:&County,opening:&[Value],body:&Value,seat:Option<&str>)->Value{
        let seq=self.seq();
        if body.get("stateSeq").is_some_and(|v| v != seq) {
            return json!({"result":"rejected","code":"E-ACT-STALE","stateSeq":seq});
        }
        let Some(id) = body.get("actionId").or(body.get("act")).and_then(Value::as_str) else {return rejected("E-WIRE-ENVELOPE")};
        if body.get("act").is_some_and(|v| v != id) {return rejected("E-WIRE-ENVELOPE");}
        let Some(primitive) = c.primitive(id) else {return rejected("E-ACT-UNKNOWN")};
        let before = self.minute;
        let subject=match self.subject(seat){Ok(id)=>id.map(str::to_string),Err(e)=>return rejected(e)};
        let busy=subject.as_deref().is_some_and(|who|self.actors[who].busy());
        let menu=(!busy).then(||self.menu(c,opening,subject.as_deref()));
        self.record(c,body.clone());
        let result = (|| {
            let menu=menu.ok_or("E-ACT-BUSY")?;
            if let Some(&reason)=menu.causes.get(id){return Err(reason.into());}
            let selection = menu.choose(id,body)?;
            let op = primitive["op"].as_str().ok_or("E-ACT-UNKNOWN")?;
            let Some(actor) = subject else {
                if op != "create" {return Err(DENIED.into());}
                let mut next=Self::new(c);
                let facts=next.start(c,&selection)?;
                next.inputs=std::mem::take(&mut self.inputs);
                next.offset=self.offset;
                *self=next;
                return Ok(facts);
            };
            if op.starts_with("offer.") {
                if op=="offer.counter"&&self.waiting(&actor).is_some(){
                    return Err("why_awaiting_answer".into());
                }
                let result=self.trade(c,&actor,op,&selection);
                self.check_dependencies(c,None,&mut None)?;
                return result.map_err(Into::into);
            }
            let (action,duration) = self.prepare(c,&actor,primitive,&selection)?;
            let end = self.minute.checked_add(duration).ok_or(DENIED)?;
            self.begin(c,&actor,action,end)?;
            self.advance_outcome(c,end,Some(&actor))
        })();
        self.receipt(before,result)
    }

    pub fn step(&mut self,c:&County,minutes:i64) -> Value {
        if self.actors.is_empty() {return rejected(DENIED);}
        self.record(c,json!({"step":minutes}));
        let before = self.minute;
        let result = self.advance(c,before+minutes,None);
        self.receipt(before,result.map_err(Into::into))
    }

    fn receipt(&self,before:i64,result:Result<Value,Rejection>) -> Value {
        let seq=self.seq();
        let mut r = match result {
            Ok(facts) => {
                let mut out = json!({"result":"ok","events":{"from":seq,"to":seq}});
                if facts.as_object().is_some_and(|o| !o.is_empty()) {out["facts"] = facts;}
                out
            }
            Err(Rejection(code,details)) => {
                // 只有在途制作中断才有批次结算。开工前沿用条件拒绝和具体原因。
                let code=match (code,details.get("batches")){
                    ("why_missing_input",Some(_))=>"E-ACT-CRAFT-INPUT",
                    ("why_missing_tool",Some(_))=>"E-ACT-CRAFT-TOOL",
                    _=>code,
                };
                let mut out = if code=="E-WIRE-REPLY" {json!({"result":"error","code":code})} else {rejected(code)};
                if !details.is_null(){out["facts"]=details;}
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
