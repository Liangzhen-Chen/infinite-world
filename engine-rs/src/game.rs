mod obligation;
pub(crate) use obligation::Agreement;
pub(crate) mod caravan;
pub(crate) use obligation::Partition;
mod observation;
pub(crate) use observation::chronicle::{Journal,Event,Use,Change,Seen,PriceKey,Stamp};
pub(crate) mod regrowth;
mod invariants;

use crate::index::{Person,Population,Site};
use crate::scheduler::Rejection;
use crate::{ledger::{Leg,Source,UNKNOWN},reshape::Reshape};
use crate::{body::{Body, Table}, data::{Cell, County}, ledger::{Ledger, Refusal, DENIED}, trade::Offers, view::Selection, wire::rejected};
use serde::Serialize;
use serde_json::{json,Value};
use std::collections::{BTreeSet,BTreeMap};

// 已走但不足一分钟的时间 = distance / rate。分子与步速同用定点米，
// 同速切段不丢精度。换负重或体能档时，保留已经走过的时间比例。
#[derive(Serialize,Clone,Copy,serde::Deserialize)]
pub(crate) struct WalkFraction {
    distance:i64,
    rate:i64,
}

impl WalkFraction {
    fn at_rate(previous:Option<Self>,rate:i64)->Result<Self,Refusal>{
        if rate<=0{return Err(DENIED);}
        let distance=previous.map_or(0,|p|(p.distance as i128*rate as i128/p.rate as i128) as i64);
        Ok(Self{distance,rate})
    }

    // 走到下一次整分钟时停下读取新的步速。最后一格跨过边界的部分也保留。
    fn cells_until_tick(self,metre:i64)->usize{
        ((self.rate-self.distance-1)/metre+1) as usize
    }

    fn charge(&mut self,cells:usize,metre:i64)->Result<i64,Refusal>{
        let total=self.distance as i128+cells as i128*metre as i128;
        self.distance=(total%self.rate as i128) as i64;
        i64::try_from(total/self.rate as i128).map_err(|_|DENIED)
    }
}

#[derive(Serialize,Clone,serde::Deserialize)]
pub struct Activity {
    pub started: i64,
    pub due: i64,
    pub action: Action,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub(crate) obligation:Option<String>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub extra:Vec<(String,i64)>,
    // 开工当时在场且空闲的家人和原有决策时刻。中断时一起撤去。
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub(crate) audience:Vec<(Person,Option<i64>)>,
    // 细格段只执行一个完整调度步，结算后不留路线副本。
    #[serde(skip)]
    pub(crate) precise:Option<WalkFraction>,
}

pub(crate) struct Settlement(Activity);
impl Settlement{
    pub(crate) fn into_activity(self)->Activity{self.0}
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

impl Action {
    pub(crate) fn activity(&self)->&'static str{
        match self{
            Self::Work{..}=>"gathering",Self::Craft{..}=>"working",Self::Walk{..}=>"walking",
            Self::Sleep=>"sleeping",Self::Ingest{..}=>"eating",Self::Stow{..}=>"packing",
            Self::Wait|Self::Await=>"idle",
        }
    }
}

#[derive(Serialize,serde::Deserialize)]
pub struct Actor {
    pub body: Body,
    site: String,
    pos: Cell,
    #[serde(default,skip_serializing_if="Option::is_none")]
    walk_fraction:Option<WalkFraction>,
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
    location:Site,
    pub autonomous: Option<i64>,
    wake: Option<i64>,
    pub settled: i64,
    // 决策投影不能切碎真实结算间隔。保留最近一次节拍、摄入或睡眠起止的八位定点值。
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub anchor:Option<(i64,Vec<i64>)>,
    activity: Option<Activity>,
    #[serde(default,skip_serializing_if="Option::is_none")]
    visit:Option<caravan::Visit>,
    pub lost: bool,
    pub reshape: Option<crate::reshape::Reshape>,
}

#[derive(Serialize, Clone,serde::Deserialize)]
pub struct Observation {
    pub minute: i64,
    pub encounters: u32,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub(crate) sequence:Option<u64>,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub(crate) opening:Option<u64>,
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
    pub fn site(&self)->&String{&self.site}
    // 只比较仍有效的成员关系。独居且无户的两人没有共同家户。
    pub(crate) fn shares_household(&self,other:&Self)->bool{
        self.body.household.iter().any(|h|other.body.household.contains(h))
    }
    pub fn pos(&self)->&Cell{&self.pos}
    pub fn location(&self)->Site{self.location}
    pub fn activity(&self)->&Option<Activity>{&self.activity}
    pub fn on_road(&self)->Option<(&str,i64,i64)> {
        let x=self.activity.as_ref()?;
        if let Action::Walk{place,..}=&x.action {Some((place,x.started,x.due))}else{None}
    }
    pub fn alarm_time(&self)->Option<i64>{self.wake}

    fn forget(&mut self){
        self.autonomous=None;
        self.observations.clear();
        self.memory=json!({});
        self.known.clear();
        self.trials.clear();
        let serial=self.recall.serial.cleared();
        self.recall=Default::default();
        self.recall.serial=serial;
        self.familiar.clear();
    }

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

    pub(crate) fn visible_at(&self,site:&str)->bool{
        self.site==site&&!self.lost&&!self.outside()&&self.on_road().is_none()
    }

    pub fn away(&self) -> bool {
        self.lost || self.outside() || self.activity.as_ref().is_some_and(|a| matches!(a.action, Action::Sleep | Action::Walk {..}))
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
        if !self.lost&&!self.outside() {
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
    names:std::sync::Arc<[String]>,
    #[serde(skip)]
    pub metrics:crate::metrics::Counts,
    actors: Population,
    pub seats: BTreeSet<String>,
    pub created: Value,
    ledger: Ledger,
    #[serde(default)]
    hearths:Table<(i64,i64)>,
    fields:regrowth::Fields,
    pub abandoned:BTreeSet<String>,
    #[serde(default)]
    obligations:obligation::Book,
    offers: Offers,
    offer_seq: u64,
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
    pub(crate) watch_seat:Option<String>,
    #[serde(skip)]
    occupants: Table<BTreeSet<String>>,
    #[serde(skip)]
    due: BTreeMap<i64,Vec<Person>>,
    #[serde(skip)]
    dependent:BTreeSet<Person>,
    // 离家做工只接触本人随身和当地自有货，场地工具由静态表定义。
    // 只缓存本次活动已核验的账本版本，回家、停止或读档时仍须重新验料。
    #[serde(skip)]
    checked_inputs:BTreeMap<Person,u64>,
}

impl Game {
    pub fn new(c: &County) -> Self {
        Self {minute:c.at, inputs:Default::default(), offset:0, birth:None, names:Default::default(), metrics:Default::default(), actors:Population::default(), seats:BTreeSet::new(), created:Value::Null,
            abandoned:c.abandoned.clone(),ledger:Ledger::default(),hearths:Table::new(),fields:Default::default(), obligations:Default::default(), offers:Offers::default(), offer_seq:0, events:vec![], halt:None,
            occupants:Table::new(), due:BTreeMap::new(),dependent:BTreeSet::new(),checked_inputs:BTreeMap::new(),stopped:false,watch_seat:None,panicked:false,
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
        self.watch_seat=None;
    }

    pub(crate) fn notice(&mut self,c:&County,id:&str,code:&str,name:&str,n:i128){
        self.notice_during(c,id,code,name,n,None);
    }
    pub(crate) fn notice_during(&mut self,c:&County,id:&str,code:&str,name:&str,n:i128,heat:Option<(i64,i64)>){
        if self.metrics.flow{eprintln!("USE {} {id} {code} {name} {n}",self.minute);}
        let audience=self.notice_audience(id,code);
        if !audience.is_empty(){
            let mut row=json!({"seq":self.seq(),"kind":"event","ok":true,"actor":id,"minute":self.minute,"code":code,"resource":name,"qty":n,
                "place":self.actors[id].site(),"audience":audience});
            if let Some(interval)=heat{row["heat"]=json!(interval);}
            self.log_event(c,row);
        }
    }
    pub fn log_event(&mut self,c:&County,event:Value){
        self.metrics.event_count+=1;
        // 事实只存一份；每位见证者独立保留最近的窗口，诊断另占一个窗口。
        let audience=event["audience"].as_object().map(|a|a.keys().cloned().collect::<Vec<_>>());
        self.events.push(event);
        let mut counts=BTreeMap::<String,usize>::new();
        let mut diagnostic=0usize;
        for row in self.events.iter_mut().rev(){
            if let Some(seen)=row.get_mut("audience").and_then(Value::as_object_mut){
                if let Some(ids)=&audience{
                    for id in ids{
                        if seen.contains_key(id){
                            let n=counts.entry(id.clone()).or_default();
                            *n+=1;
                            if *n>c.day as usize{seen.remove(id);}
                        }
                    }
                }
            }else if audience.is_none(){diagnostic+=1;}
        }
        let mut excess=diagnostic.saturating_sub(c.day as usize);
        self.events.retain(|row|{
            if let Some(seen)=row["audience"].as_object(){return !seen.is_empty();}
            if excess>0{excess-=1;false}else{true}
        });
    }

    pub(crate) fn event_capacity_valid(&self,c:&County)->bool{
        let mut counts=BTreeMap::new();
        for row in &self.events{
            let ids=if let Some(seen)=row["audience"].as_object(){
                if seen.is_empty(){return false;}
                seen.keys().map(|id|Some(id.as_str())).collect::<Vec<_>>()
            }else{vec![None]};
            for id in ids{
                let n=counts.entry(id).or_insert(0usize);
                *n+=1;
                if *n>c.day as usize{return false;}
            }
        }
        true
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

    pub(crate) fn names(&self)->&std::sync::Arc<[String]>{&self.names}
    pub fn actors(&self)->&Population{&self.actors}
    pub fn ledger(&self)->&Ledger{&self.ledger}
    pub fn occupants(&self)->&Table<BTreeSet<String>>{&self.occupants}
    pub fn due(&self)->&BTreeMap<i64,Vec<Person>>{&self.due}
    pub fn dependent(&self)->&BTreeSet<Person>{&self.dependent}
    pub(crate) fn input_version(&self,c:&County,i:Person)->Option<u64>{
        let a=&self.actors[i];
        if a.home.as_ref()==Some(a.site())&&!a.body.household.is_empty(){return None;}
        Some(self.ledger.version(*c.agent_names.get(self.actors.name(i))?))
    }
    pub(crate) fn inputs_current(&self,c:&County,i:Person)->bool{
        self.checked_inputs.get(&i).is_some_and(|&v|self.input_version(c,i)==Some(v))
    }
    pub(crate) fn checked_inputs(&mut self,c:&County,i:Person){
        if let Some(version)=self.input_version(c,i){self.checked_inputs.insert(i,version);}
    }
    pub fn offers(&self)->&Offers{&self.offers}
    pub fn book(&self)->&crate::trade::OfferIndex{self.offers.book()}
    pub(crate) fn apply_listing(&mut self,change:crate::trade::Change<'_>){
        change.apply(&mut self.offers,&self.actors,&mut self.offer_seq);
    }

    pub fn expire(&mut self){
        self.metrics.expired+=self.offers.expire(&self.actors,self.minute);
    }

    pub(crate) fn restore_indexes(&mut self,c:&County)->Result<(),Refusal>{
        self.names=self.actors.ids().map(|i|self.actors.name(i).to_owned()).collect();
        self.ledger.restore_indexes(c);
        self.restore_agreements();
        self.index_actors(c);
        self.offers.restore(c,&self.actors,&self.names,self.offer_seq,self.minute)
    }
    pub fn offer_seq(&self)->u64{self.offer_seq}

    pub(crate) fn choice_metrics(&mut self,id:&str)->(&Actor,&mut crate::metrics::Counts){
        (&self.actors[id],&mut self.metrics)
    }

    fn track(&mut self,i:Person){
        let a=&self.actors[i];
        if let Some(x)=&a.activity{
            if matches!(x.action,Action::Craft{..}){self.dependent.insert(i);}
            self.due.entry(x.due).or_default().push(i);
        }else if let Some(at)=a.wake{
            self.due.entry(at).or_default().push(i);
        }
    }

    fn untrack(&mut self,i:Person,at:i64){
        let batch=self.due.get_mut(&at).expect("scheduled time");
        let k=batch.iter().position(|&other|other==i).expect("scheduled actor");
        batch.swap_remove(k);
        if batch.is_empty(){self.due.remove(&at);}
    }

    pub(crate) fn cancel_wake(&mut self,i:Person){
        if let Some(at)=self.actors[i].wake.take(){self.untrack(i,at);}
    }

    pub fn wake(&mut self,id:&str,time:i64){
        let Some(actor)=self.actors.find(id) else{return};
        if actor.autonomous.is_none()||actor.lost||actor.outside()||actor.activity.is_some()||actor.wake.is_some_and(|n|n<=time){return;}
        let i=self.actors.id(id);
        if actor.wake.is_some(){self.metrics.woke_early+=1;self.cancel_wake(i);}
        self.actors[i].wake=Some(time);
        self.track(i);
    }

    // 调度器只请求结算或中断，不能直接抽掉活动。异常时也先尝试中断结算。
    fn take_activity(&mut self,id:&str)->Option<Activity>{
        let i=self.actors.id(id);
        let x=self.actors[i].activity.take()?;
        self.untrack(i,x.due);
        if matches!(x.action,Action::Craft{..}){self.dependent.remove(&i);self.checked_inputs.remove(&i);}
        Some(x)
    }

    fn finish(&mut self,c:&County,id:&str,interrupted:bool)->Result<Value,Refusal>{
        let activity=self.take_activity(id).ok_or(UNKNOWN)?;
        let stop=interrupted&&!matches!(activity.action,Action::Sleep|Action::Wait);
        let result=self.finish_activity(c,id,Settlement(activity),interrupted);
        if stop{self.remember(c,id,Event::Stop);}
        self.notify_delivery(c,id);
        result
    }

    pub(crate) fn release(&mut self,c:&County,id:&str,watch:Option<&str>,settled:&mut Option<crate::scheduler::Outcome>)->Result<Option<Value>,Refusal>{
        if self.actors()[id].activity().is_none(){return Ok(None);}
        let revision=self.ledger.revision();
        let receipt=match crate::scheduler::guarded(||{
            self.metabolic(c,self.actors().id(id))?;
            self.interrupt(c,id)
        }){
            Ok(facts) if facts.as_object().is_some_and(|o|!o.is_empty())=>Some(facts),
            Ok(_)=>None,
            Err(cause)=>{
                if cause=="Panic"{self.panicked=true;return Err(cause);}
                self.event(c,id,"interrupt",cause);
                self.take_activity(id);
                None
            }
        };
        // 停表和故障释放都可能结算已完成的份额。返回前处理完共享原料的连锁中断。
        if self.ledger.revision()!=revision{
            crate::scheduler::guarded(||self.check_dependencies(c,watch,settled))?;
        }
        Ok(receipt)
    }

    pub fn begin(&mut self,c:&County,id:&str,action:Action,end:i64)->Result<(),Refusal>{
        self.begin_with(c,id,action,end,vec![])
    }

    pub(crate) fn begin_with(&mut self,c:&County,id:&str,action:Action,end:i64,extra:Vec<(String,i64)>)->Result<(),Refusal>{
        self.begin_route(c,id,action,end,extra,None)
    }

    fn begin_route(&mut self,c:&County,id:&str,action:Action,end:i64,extra:Vec<(String,i64)>,precise:Option<WalkFraction>)->Result<(),Refusal>{
        if crate::motion::Phase::Start(&action).refusal(self.actors[id].incapacity(c)).is_some(){return Err("E-ACT-CAPACITY");}
        if self.actors[id].activity.is_some() || end<self.minute{return Err(DENIED);}
        if end==self.minute && precise.is_none(){return Err(DENIED);}
        if self.actors[id].lost||self.actors[id].outside()||matches!(action,Action::Await){return Err(DENIED);}
        self.prepare_stow(c,id,&action)?;
        if !extra.is_empty(){
            let Action::Stow{direction:crate::data::Direction::Put,owner,key,..}=&action else{return Err(DENIED)};
            if owner!=id{return Err(DENIED);}
            let mut keys=BTreeSet::from([key]);
            for (other,n) in &extra{
                if !keys.insert(other)||*n<=0||!self.ledger.goods().get(id).and_then(|r|r.get(other))
                    .is_some_and(|l|l.qty>=i128::from(*n)&&c.can_stow(crate::data::Direction::Put,l,id,self.actors[id].site(),true)){
                    return Err(DENIED);
                }
            }
        }
        let minutes=end-self.minute;
        match &action{
            Action::Craft{recipe,batches,skill}=>{
                let plan=self.craft_plan(c,id,recipe,*batches,self.minute,None)?;
                if minutes!=plan.minutes||*skill!=plan.skill{return Err(DENIED);}
            }
            Action::Work{point,stock,method,asked}=>{
                let leg=self.harvest(c,id,point,stock,method,minutes)?;
                if *asked<=0||i128::from(*asked)>leg.qty{return Err(DENIED);}
            }
            _=>{}
        }
        if matches!(action,Action::Walk{..}|Action::Sleep){
            self.observe(c,id,false);
            if matches!(action,Action::Walk{..}){self.meet(c,id);}
        }
        let i=self.actors.id(id);
        let audience=self.delivery_audience(c,i,&action);
        self.cancel_wake(i);
        let actor=&mut self.actors[i];
        if matches!(action,Action::Sleep) {
            actor.sweep(&c.parameters,self.minute);
            actor.project_body(c,self.minute,false,true);
        }
        let leaving=matches!(action,Action::Sleep|Action::Walk{..});
        match &action {
            Action::Work{point,stock,..}=>{
                self.metrics.work+=1;
                if c.sources[point].iter().any(|s|s.stock==*stock&&s.vessel){self.metrics.take_vessel+=1;}
                else{self.metrics.take_solid+=1;}
            }
            Action::Craft{..}=>{self.metrics.craft+=1;}
            _=>{}
        }
        if self.metrics.flow && matches!(action,Action::Walk{..}|Action::Work{..}) &&
            self.obligations.has_assignment(id){
            eprintln!("ASSIGNMENT {}",json!([self.minute,id,&action,end]));
        }
        if self.metrics.flow{
            for r in self.obligations.receiving(id){
                eprintln!("MAKER-ACT {}",json!([self.minute,r.id,id,actor.site(),&action,end]));
            }
        }
        let sleep=matches!(action,Action::Sleep);
        actor.activity=Some(Activity{started:self.minute,due:end,action,extra,precise,audience,obligation:None});
        if sleep{self.remember(c,id,Event::Sleep);}
        self.track(i);
        if leaving {self.withdraw(id);}
        Ok(())
    }

    pub fn settle(&mut self,c:&County,id:&str)->Result<Value,Refusal>{
        self.finish(c,id,false)
    }

    pub fn interrupt(&mut self,c:&County,id:&str)->Result<Value,Refusal>{
        if self.actors[id].activity.is_none(){return Ok(Value::Null);}
        match self.finish(c,id,true){
            Err(e) if crate::ledger::precondition(e)=>Ok(Value::Null),
            result=>result,
        }
    }

    pub(crate) fn daily_memory(&mut self,c:&County){
        self.events.retain(|row|row["ok"]!=true||Stamp::recent(row,&c.parameters,self.minute));
        let names=self.names.clone();
        for i in self.actors.ids(){
            if self.actors[i].lost{continue;}
            self.actors[i].expire_memories(&c.parameters,self.minute);
            if !self.actors[i].recall.wants.is_empty(){
                self.settle_wants(c,&names[i.0]);
            }
        }
    }

    pub(crate) fn metabolic(&mut self,c:&County,i:Person)->Result<(),Refusal>{
        let a=&mut self.actors[i];
        if a.lost || a.outside() || a.settled==self.minute{return Ok(());}
        let sleeping=a.activity.as_ref().is_some_and(|x|matches!(x.action,Action::Sleep));
        a.project_body(c,self.minute,sleeping,sleeping||self.minute%c.parameters.tick==0);
        if a.body.fatal(){self.terminate(c,&self.names.clone()[i.0])?;}
        else if a.activity.as_ref().is_some_and(|x|crate::motion::Phase::Running(&x.action).refusal(a.incapacity(c)).is_some()){
            self.interrupt(c,&self.names.clone()[i.0])?;
            if self.actors[i].autonomous.is_some(){self.wake(&self.names.clone()[i.0],self.minute);}
        }
        Ok(())
    }

    pub(crate) fn land(&mut self,c:&County,id:&str,place:String,landing:Cell,precise:Option<WalkFraction>){
        let location=c.geo.by_name[&place];
        let a=self.actors.get_mut(id).unwrap();
        let old=self.occupants.get_mut(&a.site).unwrap();
        old.remove(id);
        if old.is_empty(){self.occupants.remove(&a.site);}
        let moved=a.location!=location;
        a.location=location;
        a.site=place;
        a.pos=landing;
        if let Some(f)=precise{a.walk_fraction=(f.distance>0).then_some(f);}
        self.occupants.entry(a.site.clone()).or_default().insert(id.into());
        if moved&&self.seats.contains(id){self.remember(c,id,Event::Move);}
    }

    // 账本暂存两腿，通过之后才移交携带边。边和实例在转移中均不重建。
    pub(crate) fn hand_over(&mut self,c:&County,legs:&[Leg])->Result<(),Refusal>{
        self.deliver(c,legs,None)
    }
    fn deliver(&mut self,c:&County,legs:&[Leg],partition:Option<Partition>)->Result<(),Refusal>{
        let mut moves=Vec::new();
        for leg in legs {
            let (crate::ledger::Source::Lot(from,key),Some((to,None)))=(&leg.from,&leg.to) else{return Err(DENIED)};
            if self.actors.find(to).is_none()||from==to{return Err(DENIED);}
            let n=i64::try_from(leg.qty).map_err(|_|DENIED)?;
            if partition.as_ref().is_some_and(|p|p.unlocks(from,key)){
                let mut released=self.ledger.goods()[from.as_str()][key].clone();
                released.spendable=true;
                self.give_lot(c,from,key,&released,n)?;
            }else{self.handover(c,from,key,n)?;}
            if let Some(instance)=&self.ledger.goods()[from.as_str()][key].instance{
                if self.actors[to.as_str()].body.holdings.iter().any(|e|e["subject"]==*instance){return Err(DENIED);}
                moves.push((from,to,instance.clone()));
            }
        }
        if let Some(change)=partition {self.ledger.post_partition(c,legs,Some(change))?;}
        else{self.post(c,legs)?;}
        for (from,to,instance) in moves{
            let edges=&mut self.actors.get_mut(from).unwrap().body.holdings;
            let index=edges.iter().position(|e|e["subject"]==instance).expect("verified carry edge");
            let edge=edges.remove(index);
            self.actors.get_mut(to).unwrap().body.holdings.push(edge);
            if self.metrics.flow{
                let lot=self.ledger.carried(to).find(|l|l.instance.as_ref()==Some(&instance)).expect("delivered instance");
                eprintln!("PIECE {}",json!([self.minute,from,to,instance,lot.resource,lot.wear]));
            }
        }
        Ok(())
    }

    pub(crate) fn post(&mut self,c:&County,legs:&[Leg])->Result<(),Refusal>{
        self.ledger.post(c,legs)?;
        self.crafted_holdings(c,legs);
        if self.metrics.flow{
            for l in legs{
                if let Some((holder,None))=&l.to{
                    let balance=self.ledger.carried(holder).filter(|a|a.resource==l.resource).map(|a|a.qty).sum::<i128>();
                    eprintln!("CREDIT {}",json!([self.minute,holder,l.resource,l.qty,balance,l.from]));
                }
            }
        }
        Ok(())
    }
    fn crafted_holdings(&mut self,c:&County,legs:&[Leg]){
        let owners:BTreeSet<_>=legs.iter().filter(|l|matches!(l.from,Source::Craft)).filter_map(|l|l.to.as_ref().map(|p|p.0.as_str())).collect();
        for owner in owners{
            let Some(actor)=self.actors.get_mut(owner) else{continue};
            for lot in self.ledger.carried(owner).filter(|l|l.instance.is_some()&&l.holding.as_deref()==c.parameters.stow["carryKind"].as_str()){
                if !actor.body.holdings.iter().any(|e|e["subject"].as_str()==lot.instance.as_deref()){
                    actor.body.holdings.push(json!({"subject":lot.instance,"kind":lot.holding,"template":c.items[&lot.resource].item}));
                }
            }
        }
    }
    pub(crate) fn use_pieces(&mut self,c:&County,id:&str,legs:Vec<Leg>,used:&[(String,String,i64)])->Result<(),Refusal>{
        if used.is_empty(){return self.post(c,&legs);}
        let a=&self.actors[id];
        let home=a.home.as_deref().filter(|&p|p==a.site()&&a.on_road().is_none())
            .map(|p|(a.body.household.first().map_or(id,String::as_str),p));
        let outputs:Vec<_>=legs.iter().filter(|l|matches!(l.from,Source::Craft)).cloned().collect();
        let losses=self.ledger.post_use(c,legs,self.minute/c.day,used,home)?;
        self.crafted_holdings(c,&outputs);
        self.metrics.worn+=used.len() as u64;
        self.metrics.broken+=losses.len() as u64;
        for (owner,instance,name) in losses{
            self.notice(c,id,"notice_broken",&name,1);
            if let Some(a)=self.actors.get_mut(&owner){a.body.holdings.retain(|h|h["subject"]!=instance);}
            #[cfg(test)]
            {*self.metrics.losses.entry(name.clone()).or_default()+=1;self.metrics.lost_pieces.push((owner,name.clone()));}
            let target=self.known_count(c,id,&name)+1;
            self.replacement(c,id,&name,target);
        }
        Ok(())
    }

    pub(crate) fn mend(&mut self,c:&County,id:&str,legs:&[Leg],piece:&(String,String,i64),restore:i64)->Result<(),Refusal>{
        let name=self.ledger.mend(c,legs,piece,restore)?;
        self.notice(c,id,"notice_mended",&name,1);
        self.metrics.repairs+=1;
        Ok(())
    }

    pub(crate) fn post_take(&mut self,c:&County,id:&str,legs:&[Leg],wear:crate::wear::Wear,
        added:Vec<Value>,lost:impl Iterator<Item=String>)->Result<(),Refusal>{
        self.ledger.post_take(c,id,legs,self.minute/c.day,wear)?;
        let holdings=&mut self.actors.get_mut(id).unwrap().body.holdings;
        holdings.extend(added);
        for instance in lost{holdings.retain(|e|e["subject"]!=instance);}
        Ok(())
    }
    pub(crate) fn set_holding(&mut self,c:&County,id:&str,owner:&str,key:&str,held:Option<String>)->Result<(),Refusal>{
        let lot=self.ledger.set_holding(c,owner,key,held)?;
        let Some(instance)=&lot.instance else{return Ok(())};
        let holdings=&mut self.actors.get_mut(id).unwrap().body.holdings;
        holdings.retain(|e|e["subject"]!=*instance);
        if let Some(kind)=&lot.holding{
            let template=self.created.get(instance).and_then(|r|r.get("template")).cloned()
                .unwrap_or_else(||json!(c.items[&lot.resource].item));
            holdings.push(json!({"subject":instance,"kind":kind,"template":template}));
        }
        Ok(())
    }

    pub(crate) fn hearth(&self,owner:&str)->Option<(i64,i64)>{self.hearths.get(owner).copied()}
    pub(crate) fn heated(&mut self,owner:String,span:(i64,i64)){self.hearths.insert(owner,span);}
    pub(crate) fn chill(&mut self,c:&County,id:&str,index:usize,extra:i64){
        let a=self.actors.get_mut(id).unwrap();
        a.project_body(c,self.minute,true,true);
        crate::body::add_need(&mut a.body.needs,index,extra);
    }
    pub(crate) fn consume(&mut self,c:&County,id:&str,resource:&str,n:i64){
        let a=self.actors.get_mut(id).unwrap();
        let item=&c.items[resource];
        a.project_body(c,self.minute,false,true);
        a.body.consume(self.minute,n,&item.supply[&a.body.species],item,&c.parameters.emptying);
        #[cfg(test)]
        self.metrics.eaten.push((self.minute,id.into(),resource.into(),n));
    }
    pub(crate) fn record_practice(&mut self,id:&str,name:String,record:crate::practice::Record){
        let maker=self.actors.get_mut(id).unwrap();
        maker.body.skills.insert(name,record);
    }

    pub(crate) fn mark_lost(&mut self,c:&County,id:&str,corpse:String,reshape:Option<Reshape>,clear:bool)->Result<(),Refusal>{
        if self.actors[id].lost{return Err(DENIED);}
        self.interrupt(c,id)?;
        if self.metrics.flow&&c.residents.contains_key(id){self.trace_estate(c,id);}
        self.terminate_agreements(c,id)?;
        self.ledger.leave_estate(c,id,&corpse,&self.actors[id].site)?;
        self.cancel_wake(self.actors.id(id));
        self.abandoned.insert(corpse);
        let a=self.actors.get_mut(id).unwrap();
        a.reshape=reshape;
        a.walk_fraction=None;
        a.lost=true;
        let here=self.occupants.get_mut(&a.site).unwrap();
        here.remove(id);
        if here.is_empty(){self.occupants.remove(&a.site);}
        a.anchor=None;
        a.body.meals.clear();
        a.body.household.clear();
        a.body.grants.clear();
        a.body.holdings.retain(|e|e["kind"]==c.parameters.seat);
        a.home=None;
        if clear{a.forget();self.clear_audience(id);}
        self.withdraw(id);
        Ok(())
    }

    fn clear_audience(&mut self,id:&str){
        for row in &mut self.events{
            if let Some(record)=row.get_mut("audience").and_then(Value::as_object_mut){record.remove(id);}
        }
        self.events.retain(|row|row["audience"].as_object().is_none_or(|a|!a.is_empty()));
    }

    pub(crate) fn apply_reshape(&mut self,c:&County,id:&str,legs:&[Leg],r:Reshape,balances:[i64;2],revived:bool,clear:bool)->Result<(),Refusal>{
        self.ledger.rebuild_body(c,&self.actors[id].site,legs,r.key(),balances,revived)?;
        let a=self.actors.get_mut(id).unwrap();
        if !revived {a.reshape=Some(r);return Ok(());}
        if clear{a.forget();}
        a.reshape=None;
        a.lost=false;
        self.occupants.entry(a.site.clone()).or_default().insert(id.to_owned());
        c.growth.apply(&mut a.body,self.minute,Some(a.settled),c.scale);
        a.settled=self.minute;
        for n in &mut a.body.needs{n.severity=n.revive.unwrap_or(0);}
        if clear{self.clear_audience(id);}
        self.remember(c,id,Event::Reshape);
        self.wake(id,self.minute);
        Ok(())
    }

    fn index_actors(&mut self,c:&County){
        self.index_families(c);
        self.occupants.clear();
        self.due.clear();
        self.dependent.clear();
        self.checked_inputs.clear();
        for i in self.actors.ids(){
            let a=&self.actors[i];
            if !a.lost&&!a.outside(){self.occupants.entry(a.site.clone()).or_default().insert(self.actors.name(i).to_owned());}
            self.track(i);
        }
    }

    fn residents(c:&County)->Table<Actor>{
        c.residents.iter().map(|(id,r)| (id.clone(),Self::from_entry(c,r))).collect()
    }
    fn from_entry(c:&County,r:&crate::data::Resident)->Actor{
        Actor{
            visit:None,body:r.body.starting_body(), site:r.place.clone(), pos:r.pos.clone(), home:r.home.clone(),
            recall:crate::memory::Recall{
                currencies:r.empty_currencies.iter().map(|coin|c.products.id[coin]).collect(),
                wants:r.wants.iter().filter_map(|(key,qty)|c.items.iter().find(|(_,it)|it.item==*key).map(|(name,_)|(c.products.id[name],*qty))).collect(),
                buffer:Some(r.buffer),market:r.market.as_ref().and_then(|site|c.geo.by_name.get(site)).copied(),..Default::default()},
            known:r.known.iter().cloned().collect(), memory:r.memory.clone(), observations:vec![],familiar:vec![],trials:vec![],location:c.geo.by_name[&r.place],
            autonomous:Some(r.since),wake:r.wake,settled:c.at,anchor:None,activity:None,walk_fraction:None,lost:false,reshape:None,
            family:vec![]
        }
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
        let body=template.body.starting_body();
        let subject=&template.subject;
        if !body.holdings.iter().any(|h|h["kind"]==c.parameters.seat&&h["subject"]==*subject)
            || c.residents.contains_key(subject){return Err(DENIED);}
        let seats=BTreeSet::from([subject.clone()]);
        let ledger=Ledger::open(c,&template.lots)?;
        let mut known=BTreeSet::from([home.clone()]);
        if let Some(town)=&place.town {known.extend(c.landmarks(town));}
        let mut actors=Self::residents(c);
        actors.insert(subject.clone(),Actor{visit:None,body,site:home.clone(),pos:pos.clone(),home:Some(home.clone()),
            recall:Default::default(),
            known,memory:json!({}),observations:vec![],familiar:vec![],trials:vec![],location:c.geo.by_name[home],autonomous:None,wake:None,settled:c.at,anchor:None,
            activity:None,walk_fraction:None,lost:false,reshape:None,family:vec![]});
        let mut created = template.created.clone();
        created[subject]["props"]["pos"]=json!(pos);
        self.birth=Some(choice.clone());
        self.install(c,actors,ledger,seats,created)?;
        Ok(json!({}))
    }

    // 亲属传闻的候选范围取自开局。死亡解除当前同户关系，但不会抹去别人记得的亲属。
    // 读档沿用开局候选范围，现场在场和取用资格仍由当刻的 household 决定。
    fn initial_household<'c>(&self,c:&'c County,i:Person)->&'c [String]{
        let id=self.actors.name(i);
        if let Some(r)=c.residents.get(id){return &r.body.household;}
        self.birth.as_ref().and_then(|choice|c.birth(choice)).filter(|t|t.subject==id)
            .map_or(&[],|t|t.body.household.as_slice())
    }

    fn index_families(&mut self,c:&County){
        let mut members=Table::<Vec<Person>>::new();
        for i in self.actors.ids(){
            for house in self.initial_household(c,i){members.entry(house.clone()).or_default().push(i);}
        }
        for i in self.actors.ids(){
            let houses=self.initial_household(c,i);
            let a=&mut self.actors[i];
            a.family=houses.iter().flat_map(|h|members[h].iter().copied()).collect();
            a.family.sort_unstable();
            a.family.dedup();
        }
    }

    pub fn family_here(&self,i:Person)->impl Iterator<Item=Person>+'_{
        let a=&self.actors[i];
        a.family.iter().copied().filter(move |&other|{
            let b=&self.actors[other];
            b.location==a.location&&b.shares_household(a)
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
        self.index_actors(c);
        self.ledger = ledger;
        self.fields=c.regrowth.open(c);
        // 开局在登记自主资格之后让同住者互报近况。
        for id in c.residents.keys(){self.meet(c,id);}
        self.seats = seats;
        self.created = created;
        for id in self.seats.clone(){
            self.observe(c,&id,true);
            let actor=self.actors.get_mut(&id).unwrap();
            if let Some(o)=actor.observations.iter_mut().find(|o|o.site==actor.location){o.opening=o.sequence;}
        }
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
        let Some(primitive)=c.primitive(id) else{return rejected("E-ACT-UNKNOWN")};
        let before = self.minute;
        let subject=match self.subject(seat){Ok(id)=>id.map(str::to_string),Err(e)=>return rejected(e)};
        let busy=subject.as_deref().is_some_and(|who|self.actors[who].busy());
        let walking=subject.as_deref().is_some_and(|who|self.actors[who].on_road().is_some());
        let menu=(!busy||walking).then(||self.menu(c,opening,subject.as_deref()));
        self.record(c,body.clone());
        let mut path=Vec::new();
        let mut reached=false;
        let mut refusal_targets=body["targets"].clone();
        let result = (|| {
            if let Some(who)=subject.as_deref(){
                if let Some(reason)=crate::motion::Phase::Menu(primitive["op"].as_str().unwrap_or_default()).refusal(self.actors[who].incapacity(c)){
                    return Err(Rejection("E-ACT-CAPACITY",json!({"reason":reason})));
                }
            }
            let menu=menu.ok_or("E-ACT-BUSY")?;
            let selection = menu.choose(id,body)?;
            refusal_targets=json!(selection.targets);
            let op = primitive["op"].as_str().ok_or("E-ACT-UNKNOWN")?;
            let Some(actor) = subject else {
                if op != "create" {return Err(DENIED.into());}
                let mut next=Self::new(c);
                let facts=next.start(c,&selection)?;
                next.inputs=std::mem::take(&mut self.inputs);
                next.events=std::mem::take(&mut self.events);
                next.offset=self.offset;
                *self=next;
                return Ok(facts);
            };
            if op.starts_with("obligation.") {
                let result=self.mutate_obligation(c,&actor,op,&selection)?;
                self.check_dependencies(c,None,&mut None)?;
                return Ok(result);
            }
            if op.starts_with("offer.") {
                if op=="offer.counter"&&self.waiting(&actor).is_some(){
                    return Err("why_awaiting_answer".into());
                }
                let result=self.trade(c,&actor,op,&selection);
                self.check_dependencies(c,None,&mut None)?;
                return result.map_err(Into::into);
            }
            let chunk=body["leg"].as_i64().unwrap_or(i64::MAX);
            let until=|end:i64,now:i64|end.min(now.saturating_add(chunk));
            if let Some((_,_,due))=self.actors[&actor].on_road() {
                if body.get("cell").is_some(){return Err(DENIED.into());}
                if body["stop"]==true {return self.interrupt(c,&actor).map_err(Into::into);}
                return self.advance_outcome(c,until(due,self.minute),Some(&actor));
            }
            if body.get("stop").is_some(){return Err(DENIED.into());}
            let mut precise=None;
            let (action,duration) = if let Some(target)=body.get("cell") {
                let v=self.perceive(c,&actor);
                let a=&self.actors[&actor];
                let mut fraction=WalkFraction::at_rate(a.walk_fraction,v.speed)?;
                let stride=fraction.cells_until_tick(c.parameters.metre);
                let (place,trail,done)=c.footpath(&v,a.pos(),target,stride)?;
                let landing=trail.last().ok_or(DENIED)?.clone();
                let duration=fraction.charge(trail.len(),c.parameters.metre)?;
                precise=Some(fraction);
                path=trail;
                reached=done;
                (Action::Walk{place,landing},duration)
            }else{
                self.prepare(c,&actor,primitive,&selection).map_err(|why|{
                    if why=="why_not_enough"{
                        if let (Some((owner,key)),Some(want))=(&selection.lot,selection.numbers.get("qty")){
                            if let Some(lot)=self.ledger().goods().get(owner).and_then(|lots|lots.get(key)){
                                return Rejection(why,json!({"reason":why,"have":lot.qty,"want":want}));
                            }
                        }
                    }
                    why.into()
                })?
            };
            let end = self.minute.checked_add(duration).ok_or(DENIED)?;
            // 重塑等待只是观察时钟，不给已经失去身体的角色登记活动。
            if let Some(contract)=selection.targets.get("obligation"){
                self.begin_commission(c,&actor,action,end,contract)?;
            }else if !matches!(action,Action::Await){self.begin_route(c,&actor,action,end,vec![],precise)?;}
            self.advance_outcome(c,until(end,self.minute),Some(&actor))
        })();
        if !self.panicked&&self.halt.is_none()&&(result.is_ok()||self.minute>before){
            for who in self.seats.clone(){
                if !self.actors[&who].away(){self.public_facts(c,&who,false);}
            }
        }
        let mut receipt=self.receipt(before,result);
        if receipt["result"]=="rejected"{
            if let Some(who)=self.subject(seat).ok().flatten(){self.explain_refusal(c,who,&mut receipt,&refusal_targets);}
        }
        if receipt["result"]=="rejected" && self.events.last().is_none_or(|event|event["seq"]!=self.seq()){
            self.log_event(c,json!({"seq":self.seq(),"kind":"event","ok":false,"code":receipt["code"]}));
        }
        if !path.is_empty() && receipt["result"]=="ok" && !self.stopped {
            receipt["trail"]=json!(path);
            receipt["pathDone"]=json!(reached);
        }
        receipt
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
                    ("why_missing_input"|"why_missing_fuel",Some(_))=>"E-ACT-CRAFT-INPUT",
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
        if self.stopped{
            r["stoppedByWatch"]=json!(true);
            if let Some(peer)=&self.watch_seat{r["watchSeat"]=json!(peer);}
        }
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

#[cfg(test)]
impl Game{
    pub(crate) fn corrupt_site(&mut self,id:&str,site:String){
        self.actors.get_mut(id).unwrap().site=site;
    }
    pub(crate) fn corrupt_reserve(&mut self,unit:&str,stock:&str){
        self.ledger.corrupt_reserve(unit,stock);
    }
    pub(crate) fn corrupt_quantity(&mut self){self.ledger.corrupt_quantity();}
    pub(crate) fn remove_home(&mut self,id:&str){self.actors.get_mut(id).unwrap().home=None;}
    pub(crate) fn resume_resident(&mut self,id:&str,since:i64,seat:&str){
        let actor=self.actors.get_mut(id).unwrap();
        actor.autonomous=Some(since);
        actor.body.holdings.retain(|h|h["kind"]!=seat);
    }
}
