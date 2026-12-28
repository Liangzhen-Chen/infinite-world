mod obligation;
pub(crate) use obligation::{Agreement,Reward};
mod crossing;
pub(crate) mod caravan;
pub(crate) use obligation::Partition;
mod observation;
pub(crate) use observation::chronicle::{Journal,Event,Use,Change,Seen,PriceKey,Stamp};
pub(crate) mod regrowth;
mod invariants;
pub(crate) use invariants::verify_actor_body;
mod custody;
mod persist;
mod spawn;
pub(crate) use spawn::ActorSpec;
pub(crate) use custody::Sealed;
mod event_log;
#[cfg(test)]
mod scale_bench;
#[cfg(test)]
pub(crate) use obligation::ShardObligations;

use crate::index::{Person,Population,Site,Whom};
use crate::shard::{shell::{Diary,Returns,Step},Loan,ShardId,ShardState,Shards,AFLOAT,CROSS_CLUSTER_VIOLATION};
use crate::cluster::{ClusterOutbox,Mailbox};
use crate::exec::{diag::Trace,Exec,ExecConfig};
use crate::scheduler::Rejection;
use crate::{ledger::{Leg,Source,UNKNOWN},reshape::Reshape};
use crate::tier::{Hardship,HardshipKind,Plan,Tier,Trigger};
use crate::{body::{afflict::{afflict,afflict_in_phase,AfflictOutcome,StatusDelta}, Body, Table}, data::{Cell, County}, ledger::{Ledger, Refusal, DENIED}, trade::Offers, view::Selection, wire::rejected};
use serde::Serialize;
use serde_json::{json,Value};
use std::{collections::{BTreeSet,BTreeMap},sync::Arc};

// 已走但不足一分钟的时间 = distance / rate。分子与步速同用定点米，
// 同速切段不丢精度。换负重或体能档时，保留已经走过的时间比例。
#[derive(Serialize,Clone,Copy,serde::Deserialize)]
#[serde(deny_unknown_fields)]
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
    // 细格段只执行一个完整调度步，结算后不留路线副本。跨簇的一步随到达消息存档。
    #[serde(skip)]
    pub(crate) precise:Option<WalkFraction>,
}

pub(crate) struct Settlement(Activity);
impl Settlement{
    pub(crate) fn into_activity(self)->Activity{self.0}
}

#[derive(Clone,Copy,PartialEq,Eq)]
pub(crate) enum ActivityEnd{Due,Interrupted,Terminating}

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
    pub(crate) fn closes_stall(&self)->bool{matches!(self,Self::Sleep|Self::Walk{..})}

    pub(crate) fn activity(&self)->&'static str{
        match self{
            Self::Work{..}=>"gathering",Self::Craft{..}=>"working",Self::Walk{..}=>"walking",
            Self::Sleep=>"sleeping",Self::Ingest{..}=>"eating",Self::Stow{..}=>"packing",
            Self::Wait|Self::Await=>"idle",
        }
    }
}

#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Actor {
    pub body: Body,
    site: String,
    pos: Cell,
    #[serde(default,skip_serializing_if="Option::is_none")]
    walk_fraction:Option<WalkFraction>,
    pub home: Option<String>,
    // 引擎读 familiar，两者由 learn_place 一起改。存档只写 familiar 编不了号的县外地名，读档时补全。
    pub known: Sealed<BTreeSet<String>>,
    // 开局见闻在 compile 里转成 trials，之后恒为空，不进存档。
    #[serde(skip,default="emptied")]
    memory: Value,
    pub recall:crate::memory::Recall,
    pub observations:Vec<Observation>,
    pub familiar:Sealed<Vec<Site>>,
    pub trials:Vec<Experience>,
    // 索引只缩小同户候选范围。当前位置与当前持有关系仍逐次重验。
    #[serde(skip)]
    pub(crate) family:Vec<Person>,
    // 曾属的各户，初始户籍在前。死亡解除当前同户关系，但不会抹去别人记得的亲属。
    origin_houses:Vec<String>,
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
    // 固有面貌的种子，留给 S4-2 展开面貌向量。有开局模板的人为零，不进存档。
    #[serde(default,skip_serializing_if="unset")]
    pub(crate) appearance_seed:u64,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub(crate) calendar:Option<String>,
    // 逐分钟细算还是照例行计划日结，只由 promote_to_f 与 demote_to_d 切换。一直细算的人四项都不进存档。
    #[serde(default,skip_serializing_if="Tier::is_f")]
    tier:Tier,
    // 最近一次细算到哪一分钟。从未转过例行的人为零。
    #[serde(default,skip_serializing_if="never")]
    last_f_minute:i64,
    #[serde(default,skip_serializing_if="Option::is_none")]
    plan:Option<Plan>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    hardships:Vec<Hardship>,
}
fn unset(n:&u64)->bool{*n==0}
fn never(n:&i64)->bool{*n==0}
fn emptied()->Value{json!({})}

#[derive(Serialize, Clone,serde::Deserialize)]
pub struct Observation {
    #[serde(skip)]
    pub(crate) goods_rev:Option<(u64,bool)>,
    #[serde(skip)]
    pub(crate) merged_household:Vec<(crate::index::Good,i128)>,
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
#[derive(Clone,Debug,Serialize,serde::Deserialize)]
pub struct Stored{
    #[serde(skip)]
    pub(crate) good:Option<crate::index::Good>,
    pub resource:String,pub purpose:String,pub balance:i128,pub spendable:bool
}
impl PartialEq for Stored{
    fn eq(&self,other:&Self)->bool{
        self.resource==other.resource&&self.purpose==other.purpose&&self.balance==other.balance&&self.spendable==other.spendable
    }
}
impl Observation{
    pub(crate) fn merge_household(&mut self){
        self.merged_household.clone_from(&self.household);
        crate::memory::merge(&mut self.merged_household);
    }
}
#[derive(Clone,Serialize,serde::Deserialize)]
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
    pub(crate) fn routine(&self)->Option<&Plan>{self.plan.as_ref().filter(|_|self.tier==Tier::D)}
    #[cfg(test)]
    pub(crate) fn tier(&self)->(Tier,i64){(self.tier,self.last_f_minute)}
    #[cfg(test)]
    pub(crate) fn hardships(&self)->&[Hardship]{&self.hardships}

    fn forget(&mut self){
        self.autonomous=None;
        self.observations.clear();
        self.forget_places();
        self.trials.clear();
        let serial=self.recall.serial.cleared();
        self.recall=Default::default();
        self.recall.serial=serial;
    }

    fn compile(&mut self,c:&County)->Result<(),Refusal>{
        if let Some(entries)=std::mem::replace(&mut self.memory,json!({})).as_object(){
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

    fn advance_body(c:&County,body:&mut Body,start:i64,settled:i64,at:i64,sleeping:bool){
        c.growth.apply(body,at,Some(settled),c.scale);
        body.settle(at-start,c.day,sleeping);
        body.settle_statuses(&c.statuses,at-settled);
    }

    pub fn project_body(&mut self,c:&County,at:i64,sleeping:bool,commit:bool){
        if self.settled!=at{
            let start=Self::rewind(&mut self.body,self.settled,&self.anchor);
            if !commit&&self.anchor.is_none(){
                self.anchor=Some((start,self.body.needs.iter().map(|n|n.severity).collect()));
            }
            Self::advance_body(c,&mut self.body,start,self.settled,at,sleeping);
            self.settled=at;
        }
        if commit{self.anchor=None;}
    }

    pub fn body_at(&self, c: &County, now: i64) -> Body {
        if self.lost||self.outside(){return self.body.clone();}
        self.projected_body(c,now,self.activity.as_ref().is_some_and(|a|matches!(a.action,Action::Sleep)))
    }

    pub(crate) fn projected_body(&self,c:&County,at:i64,sleeping:bool)->Body{
        let mut body=self.body.clone();
        let start=Self::rewind(&mut body,self.settled,&self.anchor);
        Self::advance_body(c,&mut body,start,self.settled,at,sleeping);
        body
    }
    pub fn work_at(&self, c: &County) -> &str {
        self.home.as_deref().filter(|home| c.places.contains_key(*home)).unwrap_or(&self.site)
    }
}

type Folio=(Table<(i64,i64)>,Sealed<BTreeSet<String>>);
pub struct Game {
    pub minute: i64,
    pub inputs: std::collections::VecDeque<Value>,
    pub offset: usize,
    pub birth: Option<Table<String>>,
    pub metrics:crate::metrics::Counts,
    actors: Population,
    pub(crate) seats: BTreeSet<String>,
    // 开局写一次，此后只读，外壳共用一份。
    pub created: Arc<Value>,
    ledger: Ledger,
    hearths:Table<(i64,i64)>,
    fields_day:i64,
    pub abandoned:Sealed<BTreeSet<String>>,
    obligations:obligation::Book,
    offers: Offers,
    pub events: event_log::EventLog,
    pub halt: Option<Value>,
    pub panicked:bool,
    // 外壳才有。本分钟的事件与关约先记在这里，归还时按步骤并回。
    diary:Option<Diary>,
    // 借出期间共看的火塘与无主户底本，外壳新添的记在自己的 hearths 与 abandoned。
    folio:Loan<Folio>,
    // 未送达的跨簇消息，与本分钟刚发出、还没入箱的。
    mail:Mailbox,
    outbox:ClusterOutbox,
    #[cfg(test)]
    pub fail_exchange:bool,
    #[cfg(test)]
    pub checkpoint: Option<String>,
    pub stopped:bool,
    pub(crate) watch_seat:Option<String>,
    // 日程、在场名单、做工者和地块进度，按人物所在地点或地块归片。
    shards:Shards<ShardState>,
    // 行程与天气备忘录，只存可重算的结果。
    pub(crate) travel:crate::travel::TravelMemo,
    pub(crate) weather:crate::environment::WeatherMemo,
    pub(crate) scratch:crate::trade::WorkerScratch,
    // 用几个线程推进，与诊断记录。不进存档，换了世界要带过去。
    exec:Exec,
}
// 整个世界可以移交给另一个线程，但不能共享，行程等备忘录只供一个线程用。
const _:fn()=||{fn assert_send<T:Send>(){} assert_send::<Game>();};

impl Game {
    pub fn new(c: &County) -> Self {
        Self {abandoned:Sealed::new(c.abandoned.clone()),actors:Population::open(c.shard_map.clone()),
            obligations:obligation::Book::open(c.shard_map.clone()),offers:Offers::open(c.shard_map.clone()),
            shards:Shards::open(c.shard_map.clone()),..Self::vacant(c.at)}
    }
    fn vacant(minute:i64)->Self{
        Self {minute, inputs:Default::default(), offset:0, birth:None, metrics:Default::default(), actors:Default::default(), seats:BTreeSet::new(), created:Default::default(),
            abandoned:Sealed::new(BTreeSet::new()),ledger:Ledger::default(),hearths:Table::new(),fields_day:0, obligations:Default::default(), offers:Default::default(), events:Default::default(), halt:None,
            shards:Default::default(),travel:Default::default(),weather:Default::default(),scratch:Default::default(),exec:Default::default(),stopped:false,watch_seat:None,panicked:false,diary:None,folio:Default::default(),mail:Default::default(),outbox:Default::default(),
            #[cfg(test)] fail_exchange:false,#[cfg(test)] checkpoint:None}
    }

    // 空的局部世界，只由 shard::shell 备好，可反复装卸。世界不加人时席位、来历表与玩家的出身都不变，备一次即可。
    pub(crate) fn berth(&self)->Self{
        Self{actors:self.actors.berth(),seats:self.seats.clone(),created:self.created.clone(),birth:self.birth.clone(),diary:Some(Diary::default()),..Self::vacant(self.minute)}
    }
    // 把几片连同片上的人移进局部世界。全县目录作底本共看，改动记在外壳里，归还时并回。
    pub(crate) fn lend(&mut self,shell:&mut Self,shards:&[ShardId],strict:bool){
        shell.minute=self.minute;
        shell.offset=self.seq();
        shell.stopped=false;
        self.actors.dispatch(&mut shell.actors,shards,strict);
        self.shards.lend(&mut shell.shards,shards);
        self.ledger.lend(&mut shell.ledger,shards);
        self.offers.lend(&mut shell.offers,shards);
        self.obligations.lend(&mut shell.obligations,shards);
        let folio=(&mut self.hearths,&mut self.abandoned);
        shell.folio=self.folio.lend(||(std::mem::take(folio.0),std::mem::replace(folio.1,Sealed::new(BTreeSet::new()))));
        shell.fields_day=self.fields_day;
    }
    // 归还分两步：各外壳先松开共看的底本，原主取回，再逐只并入。
    pub(crate) fn drop_base(&mut self){
        self.ledger.drop_base();
        self.obligations.drop_base();
        self.folio.drop_copy();
    }
    pub(crate) fn recall(&mut self){
        self.ledger.recall();
        self.obligations.recall();
        if let Some((hearths,abandoned))=self.folio.recall(){(self.hearths,self.abandoned)=(hearths,abandoned);}
    }
    // 归还外壳。计数由 shard::shell 先行并回，事件与新关的约交给它排好先后。
    pub(crate) fn reclaim(&mut self,shell:&mut Self,shards:&[ShardId],due:&mut Returns){
        self.shards.reclaim(&mut shell.shards);
        self.ledger.reclaim(&mut shell.ledger,shards);
        for uid in shell.offers.withdrawn(){self.scratch.forget(&uid);}
        self.offers.reclaim(&mut shell.offers);
        let Diary{events,closed,cleared,..}=std::mem::take(shell.diary.as_mut().expect("shell"));
        let (agreed,rows)=self.obligations.reclaim(&mut shell.obligations);
        due.agreed|=agreed;
        due.closed.extend(closed.into_iter().zip(rows));
        due.events.extend(events);
        self.hearths.append(&mut shell.hearths);
        self.adopt_abandoned(&mut shell.abandoned);
        self.outbox.append(&mut shell.outbox);
        for id in cleared{self.clear_audience(&id);}
        self.panicked|=shell.panicked;
        self.stopped|=shell.stopped;
        self.actors.recover(&mut shell.actors);
    }
    // 各只外壳都已归还，收拾两边都动过的账，再按步骤补记这一分钟的关约与事件。
    pub(crate) fn conclude(&mut self,c:&County,mut due:Returns){
        self.ledger.close_accounts();
        // 键相同的只在同一簇之内，保持当时的先后。
        due.closed.sort_by(|a,b|a.0.cmp(&b.0));
        for (_,row) in due.closed{self.obligations.push_history(row);}
        due.events.sort_by(|a,b|a.0.cmp(&b.0));
        for (_,row) in due.events{self.events.log(row,c.day as usize);}
        if due.agreed{self.trim_agreements(c);}
        self.metrics.peak_open=self.metrics.peak_open.max(self.offers.len());
    }
    // 换到同一外壳里的下一簇。没有要求严格隔离的外壳不划界。
    pub(crate) fn activate(&mut self,sites:Arc<[bool]>){if self.actors.is_strict(){self.confine(Some(sites));}}
    // 此后记下的事件与关约都算在这一步里。
    pub(crate) fn mark(&mut self,step:impl FnOnce()->Step){if let Some(diary)=&mut self.diary{diary.step=step();}}
    pub(crate) fn step_now(&self)->Step{self.diary.as_ref().map_or(Step::Open,|d|d.step.clone())}
    pub(crate) fn diary_mut(&mut self)->&mut Diary{self.diary.as_mut().expect("shell")}
    // 这一分钟有事的各处：到点的人，该出件的人，到期的单与约，该听见的话。节拍那一分钟凡有人处都有事。
    pub(crate) fn astir(&self,beat:bool)->impl Iterator<Item=Site>+use<'_>{
        let now=self.minute;
        let leaving=self.shards.iter().flat_map(move |s|s.departures().range((now,Person(0))..(now+1,Person(0)))).map(|r|r.1);
        let everyone=beat.then(||self.actors.ids().filter(|&i|!self.actors.is_afloat(i))).into_iter().flatten();
        self.due_until(now).chain(leaving).chain(everyone).map(|i|self.actors[i].location)
            .chain(self.offers.astir(now)).chain(self.obligations.astir(now))
    }
    // 人、账、单、约同守一条界。
    pub(crate) fn confine(&mut self,sites:Option<Arc<[bool]>>){
        self.actors.confine(sites.clone());
        self.ledger.confine(sites.clone());
        self.offers.confine(sites.clone());
        self.obligations.confine(sites);
    }
    // 借来的不是全县各片。
    #[cfg(test)]
    pub(crate) fn is_partial(&self)->bool{self.shards.held().count()<self.shards.map().len()}
    pub(crate) fn all_home(&self)->bool{self.shards.all_home()&&self.actors.all_home()&&self.ledger.ids().all_home()}
    // 不归自己管的片一律拒绝。
    #[allow(dead_code)]
    pub(crate) fn try_shard(&self,s:ShardId)->Result<&ShardState,Refusal>{
        let found=self.shards.get(s);
        debug_assert!(found.is_some(),"{CROSS_CLUSTER_VIOLATION} {s:?}");
        found.ok_or(CROSS_CLUSTER_VIOLATION)
    }
    #[allow(dead_code)]
    pub(crate) fn try_shard_mut(&mut self,s:ShardId)->Result<&mut ShardState,Refusal>{
        let found=self.shards.get_mut(s);
        debug_assert!(found.is_some(),"{CROSS_CLUSTER_VIOLATION} {s:?}");
        found.ok_or(CROSS_CLUSTER_VIOLATION)
    }

    pub(crate) fn exec_config(&self)->ExecConfig{self.exec.config()}
    pub(crate) fn set_exec_config(&mut self,config:ExecConfig){self.exec=Exec::new(config);}
    pub(crate) fn trace_mut(&mut self)->&mut Option<Box<Trace>>{&mut self.exec.trace}
    // 开始推进，与每分钟收信之前。诊断没开就什么也不做。
    pub(crate) fn trace_open(&mut self){if let Some(trace)=&mut self.exec.trace{trace.open(self.ledger.pending());}}
    pub(crate) fn trace_mail(&mut self){
        if let Some(trace)=&mut self.exec.trace{trace.deliver(self.mail.iter().map(|r|r.0).take_while(|key|key.effective_minute<=self.minute));}
    }
    // 在手各片里在场的人数，用来估各只外壳的活有多重。
    pub(crate) fn headcount(&self)->usize{self.shards.iter().flat_map(|s|s.occupants().values()).map(BTreeSet::len).sum()}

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
        match &mut self.diary{
            Some(diary)=>diary.log(event),
            None=>self.events.log(event,c.day as usize),
        }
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

    pub(crate) fn names(&self)->&std::sync::Arc<Vec<String>>{self.actors.names()}
    pub fn actors(&self)->&Population{&self.actors}
    pub fn ledger(&self)->&Ledger{&self.ledger}
    #[cfg(test)]
    pub fn occupants(&self)->Table<BTreeSet<String>>{self.presence().map(|(site,here)|(site.clone(),here.clone())).collect()}
    #[cfg(test)]
    pub fn due(&self)->BTreeMap<i64,Vec<Person>>{
        let mut all=BTreeMap::<_,Vec<_>>::new();
        for (at,batch) in self.agenda(){all.entry(at).or_default().extend(batch);}
        all
    }
    fn shard_of(&self,i:Person)->ShardId{if self.actors.is_afloat(i){self.shards.map().transit()}else{self.shards.map().at(self.actors[i].location)}}
    // 在场名单按人名升序，不按人物编号。
    pub(crate) fn people_at<'a>(&'a self,site:&str)->impl Iterator<Item=&'a String>+use<'a>{
        let map=self.shards.map();
        map.site(site).and_then(|site|self.shards.at(map.at(site)).occupants().get(&site)).into_iter().flatten()
    }
    fn presence(&self)->impl Iterator<Item=(&String,&BTreeSet<String>)>{
        let mut all:Vec<_>=self.shards.iter().flat_map(|s|s.occupants()).map(|(&site,here)|(self.shards.map().name(site),here)).collect();
        all.sort_unstable_by_key(|r|r.0);
        all.into_iter()
    }
    // 进出场的地点一律取自本人。挪地方须先离场，改完地点再进场。进场时本人与随身货跟到所在的片。
    fn enter(&mut self,i:Person){
        self.actors.move_actor_shard(i,self.actors.shard_of(i),self.shards.map().at(self.actors[i].location));
        self.appear(i);
        self.ledger.transfer_carrier_lots(self.actors.name(i),self.actors[i].location);
    }
    fn appear(&mut self,i:Person){
        let s=self.shard_of(i);
        self.shards.at_mut(s).enter(self.actors[i].location,self.actors.name(i));
    }
    fn leave(&mut self,i:Person){
        let s=self.shard_of(i);
        self.shards.at_mut(s).leave(self.actors[i].location,self.actors.name(i));
    }
    // 跨片落位时，已登记的日程与做工登记一起搬走。
    fn migrate(&mut self,i:Person,to:ShardId){
        let from=self.shard_of(i);
        if from==to{return;}
        let a=&self.actors[i];
        if let Some(at)=a.activity.as_ref().map(|x|x.due).or(a.wake){
            self.shards.at_mut(from).unschedule(i,at);
            self.shards.at_mut(to).schedule(i,at);
        }
        if self.shards.at_mut(from).release(i){self.shards.at_mut(to).depend(i);}
    }
    // 各片的日程，片内按时刻升序。同刻各人的先后由调度另排。
    pub(crate) fn agenda(&self)->impl Iterator<Item=(i64,&[Person])>{self.shards.iter().flat_map(|s|s.due().iter()).map(|(&at,batch)|(at,batch.as_slice()))}
    pub(crate) fn next_due(&self)->Option<i64>{self.shards.iter().filter_map(|s|s.soonest()).min()}
    pub(crate) fn due_until(&self,now:i64)->impl Iterator<Item=Person>+use<>{
        let batches=||self.shards.iter().filter(|s|s.soonest().is_some_and(|t|t<=now))
            .flat_map(|s|s.due().iter().take_while(|(&at,_)|at<=now).map(|(_,batch)|batch));
        let mut all=Vec::with_capacity(batches().map(Vec::len).sum());
        for batch in batches(){all.extend(batch.iter().copied().filter(|&i|self.actors.nearby(i).is_some()));}
        all.into_iter()
    }
    pub(crate) fn due_at(&self,now:i64)->Vec<Person>{self.shards.iter().filter_map(|s|s.due().get(&now)).flatten().copied().filter(|&i|self.actors.nearby(i).is_some()).collect()}
    pub fn dependent(&self)->BTreeSet<&Person>{self.shards.iter().flat_map(|s|s.dependent()).filter(|&&i|self.actors.nearby(i).is_some()).collect()}
    // 取走待核的做工者。登记撤下后残留的人不再核。
    pub(crate) fn take_pending(&mut self)->BTreeSet<Person>{
        let mut pending=self.ledger.take_pending();
        // 别簇的人留给他自己的簇核。
        let others:BTreeSet<_>=pending.extract_if(..,|&i|self.actors.nearby(i).is_none()).collect();
        if !others.is_empty(){self.requeue(others);}
        pending.retain(|&i|self.shards.at(self.shard_of(i)).dependent().contains(&i));
        pending
    }
    pub(crate) fn requeue(&mut self,rest:BTreeSet<Person>){self.ledger.requeue(rest);}
    pub fn offers(&self)->&Offers{&self.offers}
    pub fn book(&self)->&crate::trade::OfferIndex{self.offers.book()}
    pub(crate) fn apply_listing(&mut self,change:crate::trade::Change<'_>){
        if let Some(uid)=change.removed().and_then(|key|self.offers.get(key)).map(|o|o.uid){self.scratch.forget(&uid);}
        change.apply(&mut self.offers,&self.actors,self.ledger.ids_mut());
    }

    pub fn expire(&mut self){
        for key in self.offers.lapsed(self.minute){self.scratch.forget(&self.offers[key.as_str()].uid);}
        self.metrics.expired+=self.offers.expire(&self.actors,self.minute);
    }

    pub(crate) fn restore_indexes(&mut self,c:&County)->Result<(),Refusal>{
        self.verify_restore_rows(c)?;
        self.actors.settle(c.shard_map.clone());
        self.ledger.restore_owners(c,self.actors.names());
        let fields=self.fields();
        self.shards=Shards::open(c.shard_map.clone());
        self.plant_fields(fields);
        for i in self.actors.ids(){
            let actor=&mut self.actors[i];
            actor.restore_names(c,self.minute)?;
            for o in &mut actor.observations{
                o.goods_rev=None;o.merge_household();
                for l in &mut o.stored{l.good=c.products.id.get(&l.resource).copied();}
            }
        }
        self.restore_agreements(c);
        self.index_actors(c);
        self.reboard(c)?;
        self.scratch.clear();
        self.offers.restore(c,&self.actors,self.actors.names(),self.ledger.ids(),self.minute)
    }
    // 全县合计。逐单核对须用本地的数。
    pub fn offer_seq(&self)->u64{self.ledger.ids().total_offer_seq()}
    pub(crate) fn site_offer_seq(&self,site:crate::index::Site)->u64{self.ledger.ids().site_offer_seq(site)}
    fn obligation_next(&self)->u64{self.ledger.ids().total_obligation_next()}

    pub(crate) fn choice_metrics(&mut self,id:impl Whom)->(&Actor,&mut crate::metrics::Counts){
        let id=id.whom(&self.actors);
        (&self.actors[id],&mut self.metrics)
    }

    fn track(&mut self,c:&County,i:Person){
        let s=self.shard_of(i);
        if let Some(due)=self.crossing(c,i){self.shards.at_mut(s).depart_at(i,due-1);}
        let a=&self.actors[i];
        if let Some(x)=&a.activity{
            if matches!(x.action,Action::Craft{..}){
                self.shards.at_mut(s).depend(i);
                self.ledger.watch(i,self.craft_accounts(i));
            }
            self.shards.at_mut(s).schedule(i,x.due);
        }else if let Some(at)=a.wake{
            self.shards.at_mut(s).schedule(i,at);
        }
    }

    // 做工者当刻取料的各户，去重后按户名排列。登记与存读核验共用。
    fn craft_accounts(&self,i:Person)->Vec<String>{
        let a=&self.actors[i];
        let owners:BTreeSet<_>=Ledger::read_accounts(self.actors.name(i),&a.body,a.site(),a.home.as_deref()).collect();
        owners.into_iter().map(str::to_owned).collect()
    }

    fn untrack(&mut self,i:Person,at:i64){
        let s=self.shard_of(i);
        let shard=self.shards.at_mut(s);
        shard.unschedule(i,at);
        shard.forget_departure(i,at-1);
    }

    pub(crate) fn cancel_wake(&mut self,i:Person){
        if let Some(at)=self.actors[i].wake.take(){self.untrack(i,at);}
    }

    pub fn wake(&mut self,id:impl Whom,time:i64){
        let Some(id)=id.seek(&self.actors) else{return};
        let actor=&self.actors[id];
        if actor.autonomous.is_none()||actor.lost||actor.outside()||actor.activity.is_some()||actor.wake.is_some_and(|n|n<=time){return;}
        let i=id.i();
        if actor.wake.is_some(){self.metrics.woke_early+=1;self.cancel_wake(i);}
        self.actors[i].wake=Some(time);
        let s=self.shard_of(i);
        self.shards.at_mut(s).schedule(i,time);
    }

    // 调度器只请求结算或中断，不能直接抽掉活动。异常时也先尝试中断结算。
    fn take_activity(&mut self,id:impl Whom)->Option<Activity>{
        let id=id.whom(&self.actors);
        let i=id.i();
        let x=self.actors[i].activity.take()?;
        self.untrack(i,x.due);
        if matches!(x.action,Action::Craft{..}){let s=self.shard_of(i);self.shards.at_mut(s).release(i);self.ledger.unwatch(i);}
        Some(x)
    }

    fn finish(&mut self,c:&County,id:impl Whom,end:ActivityEnd)->Result<Value,Refusal>{
        let id=id.whom(&self.actors);
        let activity=self.take_activity(id).ok_or(UNKNOWN)?;
        let stop=end!=ActivityEnd::Due&&!matches!(activity.action,Action::Sleep|Action::Wait);
        let result=self.finish_activity(c,id,Settlement(activity),end);
        if stop{self.remember(c,&id,Event::Stop);}
        self.notify_delivery(c,&id);
        result
    }

    pub(crate) fn release(&mut self,c:&County,id:impl Whom,watch:Option<&str>,settled:&mut Option<crate::scheduler::Outcome>)->Result<Option<Value>,Refusal>{
        let id=id.whom(&self.actors);
        if self.actors()[id].activity().is_none()||self.committed(c,id.i()){return Ok(None);}
        let revision=self.ledger.revision_total();
        let receipt=match crate::scheduler::guarded(||{
            let halted=self.metabolic(c,id.i())?;
            if halted.is_null(){self.interrupt(c,id)}else{Ok(halted)}
        }){
            Ok(facts) if facts.as_object().is_some_and(|o|!o.is_empty())=>Some(facts),
            Ok(_)=>None,
            Err(cause)=>{
                if cause=="Panic"{self.panicked=true;return Err(cause);}
                self.event(c,&id,"interrupt",cause);
                self.take_activity(id);
                None
            }
        };
        // 停表和故障释放都可能结算已完成的份额。返回前处理完共享原料的连锁中断。
        if self.ledger.revision_total()!=revision{
            crate::scheduler::guarded(||self.check_dependencies(c,watch,settled))?;
        }
        Ok(receipt)
    }

    pub fn begin(&mut self,c:&County,id:impl Whom,action:Action,end:i64)->Result<(),Refusal>{
        let id=id.whom(&self.actors);
        self.begin_with(c,id,action,end,vec![])
    }

    pub(crate) fn begin_with(&mut self,c:&County,id:impl Whom,action:Action,end:i64,extra:Vec<(String,i64)>)->Result<(),Refusal>{
        let id=id.whom(&self.actors);
        self.begin_route(c,id,action,end,extra,None)
    }

    fn begin_route(&mut self,c:&County,id:impl Whom,action:Action,end:i64,extra:Vec<(String,i64)>,precise:Option<WalkFraction>)->Result<(),Refusal>{
        let id=id.whom(&self.actors);
        if crate::motion::Phase::Start(&action).refusal(self.actors[id].incapacity(c)).is_some(){return Err("E-ACT-CAPACITY");}
        if self.actors[id].activity.is_some() || end<self.minute || self.actors[id].routine().is_some(){return Err(DENIED);}
        if end==self.minute && precise.is_none(){return Err(DENIED);}
        if self.actors[id].lost||self.actors[id].outside()||matches!(action,Action::Await){return Err(DENIED);}
        if self.actors[id].body.fatal(){
            self.terminate(c,id.name())?;
            return Err(DENIED);
        }
        self.prepare_stow(c,id,&action)?;
        if !extra.is_empty(){
            let Action::Stow{direction:crate::data::Direction::Put,owner,key,..}=&action else{return Err(DENIED)};
            if owner!=id.name(){return Err(DENIED);}
            let mut keys=BTreeSet::from([key]);
            for (other,n) in &extra{
                if !keys.insert(other)||*n<=0||!self.ledger.lot(&id,other)
                    .is_some_and(|l|l.qty>=i128::from(*n)&&c.can_stow(crate::data::Direction::Put,l,&id,self.actors[id].site(),true)){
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
        let i=id.i();
        let audience=self.delivery_audience(c,i,&action);
        self.cancel_wake(i);
        let actor=&mut self.actors[i];
        if matches!(action,Action::Sleep) {
            actor.sweep(&c.parameters,self.minute);
            actor.project_body(c,self.minute,false,true);
            if actor.body.fatal(){
                self.terminate(c,id.name())?;
                return Err(DENIED);
            }
        }
        let leaving=action.closes_stall();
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
            self.has_assignment(&id){
            eprintln!("ASSIGNMENT {}",json!([self.minute,id,&action,end]));
        }
        if self.metrics.flow{
            for r in self.obligations.receiving(&id){
                eprintln!("MAKER-ACT {}",json!([self.minute,r.id,id,self.actors[i].site(),&action,end]));
            }
        }
        let sleep=matches!(action,Action::Sleep);
        self.actors[i].activity=Some(Activity{started:self.minute,due:end,action,extra,precise,audience,obligation:None});
        if sleep{self.remember(c,&id,Event::Sleep);}
        self.track(c,i);
        if leaving {
            let closing=self.seats.contains(id.name())&&self.stall_count(id.name())>0;
            self.withdraw(id);
            if closing{self.remember(c,&id,Event::Closed{sleep});}
        }
        // 一分钟就到的跨簇步行，动身即出件。
        if self.committed(c,i){self.set_off(c,i);}
        Ok(())
    }

    pub fn settle(&mut self,c:&County,id:impl Whom)->Result<Value,Refusal>{
        let id=id.whom(&self.actors);
        self.finish(c,id,ActivityEnd::Due)
    }

    pub fn interrupt(&mut self,c:&County,id:impl Whom)->Result<Value,Refusal>{
        self.interrupt_activity(c,id,ActivityEnd::Interrupted)
    }

    fn interrupt_activity(&mut self,c:&County,id:impl Whom,end:ActivityEnd)->Result<Value,Refusal>{
        let id=id.whom(&self.actors);
        if self.actors[id].activity.is_none()||self.committed(c,id.i()){return Ok(Value::Null);}
        match self.finish(c,id,end){
            Err(e) if crate::ledger::precondition(e)=>Ok(Value::Null),
            result=>result,
        }
    }

    pub(crate) fn daily_memory(&mut self,c:&County){
        self.events.retain(|row|row["ok"]!=true||Stamp::recent(row,&c.parameters,self.minute));
        let names=self.names().clone();
        for i in self.actors.ids(){
            // 例行层的人转回细算时再清扫，存档照样剔掉过期项。
            if self.actors[i].lost||self.actors[i].routine().is_some(){continue;}
            self.actors[i].expire_memories(&c.parameters,self.minute);
            if !self.actors[i].recall.wants.is_empty(){
                self.settle_wants(c,&names[i.0]);
            }
        }
    }

    // 身体使活动停下时，返回已完成部分的结算与停因，没有停下则为空。
    pub(crate) fn metabolic(&mut self,c:&County,i:Person)->Result<Value,Refusal>{
        let a=&mut self.actors[i];
        if a.lost || a.outside() || a.routine().is_some(){return Ok(Value::Null);}
        if a.settled==self.minute && !a.body.fatal(){return Ok(Value::Null);}
        let sleeping=a.activity.as_ref().is_some_and(|x|matches!(x.action,Action::Sleep));
        a.project_body(c,self.minute,sleeping,sleeping||self.minute%c.parameters.tick==0);
        let (mut facts,reason)=if a.body.fatal(){(self.terminate(c,&self.names().clone()[i.0])?,c.death.as_str())}
        else if let Some(reason)=a.activity.as_ref().and_then(|x|crate::motion::Phase::Running(&x.action).refusal(a.incapacity(c))){
            let facts=self.interrupt(c,&self.names().clone()[i.0])?;
            if self.actors[i].autonomous.is_some(){self.wake(&self.names().clone()[i.0],self.minute);}
            (facts,reason)
        }else{return Ok(Value::Null);};
        // 人还在两簇之间，停下或倒下都等落脚再说。
        if self.actors[i].activity.is_some(){return Ok(Value::Null);}
        if facts.is_null(){facts=json!({});}
        facts["reason"]=json!(reason);
        Ok(facts)
    }

    pub(crate) fn land(&mut self,c:&County,id:impl Whom,place:String,landing:Cell,precise:Option<WalkFraction>){
        let id=id.whom(&self.actors);
        let location=c.geo.by_name[&place];
        let i=id.i();
        let moved=self.actors[i].location!=location;
        let away=c.clusters.of(self.actors[i].location)!=c.clusters.of(location);
        if away&&!self.actors.is_afloat(i){self.take_terms(c,i);}
        // 原地落位不离场，名册、日程与账户都不必再对一遍。
        if moved{
            if !self.actors.is_afloat(i){self.leave(i);}
            let s=self.shard_of(i);
            if let Some(due)=self.crossing(c,i){self.shards.at_mut(s).forget_departure(i,due-1);}
            self.migrate(i,self.shards.map().at(location));
        }
        let a=&mut self.actors[i];
        a.location=location;
        a.site=place;
        a.pos=landing;
        if let Some(f)=precise{a.walk_fraction=(f.distance>0).then_some(f);}
        if moved{self.enter(i);}else{self.appear(i);}
        if let Some(due)=self.crossing(c,i){let s=self.shard_of(i);self.shards.at_mut(s).depart_at(i,due-1);}
        if away{self.drop_terms(c,i);}
        if moved&&self.seats.contains(id.name()){self.remember(c,&id,Event::Move);}
    }

    // 随身件的持有人只记在账本批次上，过账即移交。
    pub(crate) fn hand_over(&mut self,c:&County,legs:&[Leg])->Result<(),Refusal>{
        self.deliver(c,legs,None)
    }
    fn deliver(&mut self,c:&County,legs:&[Leg],partition:Option<Partition>)->Result<(),Refusal>{
        for leg in legs {
            let (crate::ledger::Source::Lot(from,key),Some((to,None)))=(&leg.from,&leg.to) else{return Err(DENIED)};
            if self.actors.find(to).is_none()||from==to{return Err(DENIED);}
            let n=i64::try_from(leg.qty).map_err(|_|DENIED)?;
            if partition.as_ref().is_some_and(|p|p.unlocks(from,key)){
                let mut released=self.ledger.lot(from,key).unwrap().clone();
                released.spendable=true;
                self.give_lot(c,from,key,&released,n)?;
            }else{self.handover(c,from,key,n)?;}
        }
        let pieces:Vec<_>=if self.metrics.flow{legs.iter().filter_map(|leg|{
            let (Source::Lot(from,key),Some((to,_)))=(&leg.from,&leg.to) else{return None};
            Some((from,to,self.ledger.lot(from,key).unwrap().instance.clone()?))
        }).collect()}else{vec![]};
        if let Some(change)=partition {self.ledger.post_partition(c,legs,Some(change))?;}
        else{self.post(c,legs)?;}
        for (from,to,instance) in pieces{
            let lot=self.ledger.carried(to).find(|l|l.instance.as_ref()==Some(&instance)).expect("delivered instance");
            eprintln!("PIECE {}",json!([self.minute,from,to,instance,lot.resource,lot.wear]));
        }
        Ok(())
    }

    pub(crate) fn post(&mut self,c:&County,legs:&[Leg])->Result<(),Refusal>{
        self.ledger.post(c,legs)?;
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
    pub(crate) fn use_pieces(&mut self,c:&County,id:impl Whom,legs:Vec<Leg>,used:&[(String,String,i64)])->Result<(),Refusal>{
        let id=id.whom(&self.actors);
        if used.is_empty(){return self.post(c,&legs);}
        let a=&self.actors[id];
        let home=a.home.as_deref().filter(|&p|p==a.site()&&a.on_road().is_none())
            .map(|p|(a.body.household.first().map_or(id.name(),String::as_str),p));
        let losses=self.ledger.post_use(c,legs,self.minute/c.day,used,home)?;
        self.metrics.worn+=used.len() as u64;
        self.metrics.broken+=losses.len() as u64;
        for (owner,instance,name) in losses{
            self.notice(c,&id,"notice_broken",&name,1);
            // 随身的才在身上登记。物主不在眼前，坏的就是他放在这里的那件，没有登记可撤。
            if let Some(i)=owner.seek(&self.actors).map(|who|who.i()).filter(|&i|self.actors.nearby(i).is_some()){self.actors[i].body.detach(&instance);}
            #[cfg(test)]
            {*self.metrics.losses.entry(name.clone()).or_default()+=1;self.metrics.lost_pieces.push((owner,name.clone()));}
            let target=self.known_count(c,&id,&name)+1;
            self.replacement(c,&id,&name,target);
        }
        Ok(())
    }

    pub(crate) fn mend(&mut self,c:&County,id:&str,legs:&[Leg],piece:&(String,String,i64),restore:i64)->Result<(),Refusal>{
        let name=self.ledger.mend(c,legs,piece,restore)?;
        self.notice(c,id,"notice_mended",&name,1);
        self.metrics.repairs+=1;
        Ok(())
    }

    pub(crate) fn post_take(&mut self,c:&County,id:impl Whom,legs:&[Leg],wear:crate::wear::Wear,
        lost:impl Iterator<Item=String>)->Result<(),Refusal>{
        let id=id.whom(&self.actors);
        self.ledger.post_take(c,&id,legs,self.minute/c.day,wear)?;
        let body=&mut self.actors[id].body;
        for instance in lost{body.detach(&instance);}
        Ok(())
    }
    pub(crate) fn set_holding(&mut self,c:&County,id:impl Whom,owner:&str,key:&str,held:Option<String>)->Result<(),Refusal>{
        let id=id.whom(&self.actors);
        self.ledger.set_holding(c,owner,key,held)?;
        let lot=self.ledger.lot(owner,key).unwrap();
        let Some(instance)=lot.instance.clone() else{return Ok(())};
        // 身上只登记穿戴等专门的关系。随身携带由账本批次说明，不另记一份。
        let edge=lot.holding.as_ref().filter(|kind|c.parameters.stow["carryKind"]!=**kind).map(|_|self.piece_edge(c,lot,&instance));
        let body=&mut self.actors[id].body;
        body.detach(&instance);
        if let Some(edge)=edge{body.attach(edge);}
        for o in &mut self.actors[id].observations{o.goods_rev=None;}
        Ok(())
    }
    fn piece_edge(&self,c:&County,lot:&crate::ledger::Lot,instance:&str)->Value{
        let template=self.created.get(instance).and_then(|r|r.get("template")).cloned()
            .unwrap_or_else(||json!(c.items[&lot.resource].item));
        json!({"subject":instance,"kind":lot.holding,"template":template})
    }
    // 界面看的持有清单。身上登记的关系在前，账本里的随身件按账本键序在后。
    pub(crate) fn holdings(&self,c:&County,id:&str)->Vec<Value>{
        let carried=self.ledger.carried(id).filter(|l|l.holding.is_some()&&l.holding.as_deref()==c.parameters.stow["carryKind"].as_str())
            .filter_map(|l|Some(self.piece_edge(c,l,l.instance.as_deref()?)));
        self.actors[id].body.holdings.iter().cloned().chain(carried).collect()
    }

    pub(crate) fn hearth(&self,owner:&str)->Option<(i64,i64)>{self.hearths.get(owner).or_else(||self.folio.get()?.0.get(owner)).copied()}
    pub(crate) fn ownerless(&self,holder:&str)->bool{self.abandoned.contains(holder)||self.folio.get().is_some_and(|f|f.1.contains(holder))}
    pub(crate) fn heated(&mut self,owner:String,span:(i64,i64)){self.hearths.insert(owner,span);}
    pub(crate) fn chill(&mut self,c:&County,id:impl Whom,index:usize,extra:i64)->Result<AfflictOutcome,Refusal>{
        let i=id.whom(&self.actors).i();
        afflict_in_phase(c,self,i,self.minute,&[StatusDelta::Need{index,by:extra}],true,false)
    }
    pub(crate) fn consume(&mut self,c:&County,id:impl Whom,resource:&str,n:i64){
        let id=id.whom(&self.actors);
        let a=&mut self.actors[id];
        let item=&c.items[resource];
        a.project_body(c,self.minute,false,true);
        a.body.consume(self.minute,n,&item.supply[&a.body.species],item,&c.parameters.emptying);
        #[cfg(test)]
        self.metrics.eaten.push((self.minute,id.name().into(),resource.into(),n));
    }
    // 例行层用虚拟的时刻补算过去的一段，做完把钟拨回。段内时刻都不晚于此刻。
    pub(crate) fn at_minute<T>(&mut self,at:i64,f:impl FnOnce(&mut Self)->T)->T{
        let now=std::mem::replace(&mut self.minute,at);
        debug_assert!(at<=now,"routine runs in the past");
        let out=f(self);
        self.minute=now;
        out
    }
    pub(crate) fn pass_routine(&mut self,c:&County,i:Person,at:i64,sleeping:bool){self.actors[i].project_body(c,at,sleeping,true);}
    // 例行的一段活与逐分钟细算共用同一个结算口，只是不登记在途活动。
    pub(crate) fn settle_routine(&mut self,c:&County,i:Person,leg:Activity)->Result<Value,Refusal>{
        let names=self.names().clone();
        let end=if leg.due>self.minute{ActivityEnd::Interrupted}else{ActivityEnd::Due};
        self.finish_activity(c,crate::index::Who::of(&names,i),Settlement(leg),end)
    }
    // 同一天同一种难处只记一次。
    pub(crate) fn suffer(&mut self,i:Person,h:Hardship){
        let rows=&mut self.actors[i].hardships;
        if !rows.iter().rev().take_while(|r|r.day==h.day).any(|r|r.kind==h.kind){rows.push(h);}
    }
    // 转入例行。手头没事、行动自如、计划可执行的人才行，随即试算今天余下的时间，撑不到零点就先约好叫醒的时刻。
    #[allow(dead_code)] // 由 2A-5b 的降层判据调用。
    pub(crate) fn demote_to_d(&mut self,c:&County,i:Person,plan:Plan)->Result<(),Refusal>{
        let a=&self.actors[i];
        if !a.tier.is_f()||a.activity.is_some()||a.autonomous.is_none()||self.actors.is_afloat(i)||!a.able(c)
            ||plan.verify(c).is_err()||plan.compiled_day()>self.minute/c.day||plan.market_runner().is_some_and(|who|who.0>=self.actors.len())
            ||c.clusters.of(plan.stays()[0].site)!=c.clusters.of(a.location){return Err(DENIED);}
        self.cancel_wake(i);
        let now=self.minute;
        let a=&mut self.actors[i];
        a.project_body(c,now,false,true);
        if a.body.fatal(){
            let names=self.names().clone();
            self.terminate(c,&names[i.0])?;
            return Ok(());
        }
        a.tier=Tier::D;
        a.last_f_minute=now;
        a.plan=Some(plan);
        self.foresee(c,&self.routine_house(i))
    }
    // 转回细算。先把上次日结到此刻的部分补上，再当场醒来自己拿主意。
    pub(crate) fn promote_to_f(&mut self,c:&County,i:Person,trigger:Trigger)->Result<(),Refusal>{
        if self.actors[i].routine().is_none(){return Ok(());}
        let short=self.catch_up_routine(c,&[i])?;
        let trigger=if short.iter().any(|x|x.hardship.is_some()){Trigger::Shortfall}else if short.is_empty(){trigger}else{Trigger::Incident};
        self.metrics.trigger_counts[trigger as usize]+=1;
        let now=self.minute;
        let a=&mut self.actors[i];
        a.tier=Tier::F;
        a.plan=None;
        a.last_f_minute=now;
        a.expire_memories(&c.parameters,now);
        let names=self.names().clone();
        if self.actors[i].body.fatal(){self.terminate(c,&names[i.0])?;}
        else{self.wake(&names[i.0],now);}
        Ok(())
    }
    pub(crate) fn record_practice(&mut self,id:&str,name:String,record:crate::practice::Record){
        let maker=self.actors.get_mut(id).unwrap();
        maker.body.skills.insert(name,record);
    }

    pub(crate) fn mark_lost(&mut self,c:&County,id:&str,corpse:String,reshape:Option<Reshape>,clear:bool)->Result<Value,Refusal>{
        if self.actors[id].lost{return Err(DENIED);}
        let facts=self.interrupt_activity(c,id,ActivityEnd::Terminating)?;
        // 停脚处要再走一分钟才到，落脚后再了结后事。
        if self.actors[id].activity.is_some(){return Ok(facts);}
        #[cfg(test)]
        self.observe_death(c,id);
        if self.metrics.flow&&!self.actors[id].visiting(){self.trace_estate(c,id);}
        self.terminate_agreements(c,id)?;
        self.ledger.leave_estate(c,id,&corpse,&self.actors[id].site)?;
        // 外壳里看不清他在别处还有没有货，交回后由父侧查。
        if self.diary.is_some()||!self.ledger.estate_sites(c,id).is_empty(){self.outbox.bequeath(self.actors.id(id),corpse.clone());}
        self.cancel_wake(self.actors.id(id));
        self.abandon(corpse);
        // 已离境的人不在场，没有占位可撤。
        if !self.actors[id].outside(){self.leave(self.actors.id(id));}
        let a=self.actors.get_mut(id).unwrap();
        a.reshape=reshape;
        a.walk_fraction=None;
        a.lost=true;
        a.tier=Tier::F;
        a.plan=None;
        a.anchor=None;
        a.body.meals.clear();
        a.body.leave_households();
        for o in &mut a.observations{o.goods_rev=None;}
        a.body.retain_edges(|e|e["kind"]==c.parameters.seat);
        a.home=None;
        if clear{a.forget();self.clear_audience(id);}
        self.actors.note_house(self.actors.id(id));
        self.withdraw(id);
        Ok(facts)
    }

    fn clear_audience(&mut self,id:&str){
        let forget=|row:&mut Value|if let Some(record)=row.get_mut("audience").and_then(Value::as_object_mut){record.remove(id);};
        let kept=|row:&Value|row["audience"].as_object().is_none_or(|a|!a.is_empty());
        if let Some(diary)=&mut self.diary{
            diary.cleared.push(id.to_owned());
            for (_,row) in &mut diary.events{forget(row);}
            diary.events.retain(|(_,row)|kept(row));
            return;
        }
        for row in &mut self.events{forget(row);}
        self.events.retain(kept);
    }

    pub(crate) fn apply_reshape(&mut self,c:&County,id:&str,legs:&[Leg],r:Reshape,balances:[i64;2],revived:bool,clear:bool)->Result<(),Refusal>{
        self.ledger.rebuild_body(c,&self.actors[id].site,legs,r.key(),balances,revived)?;
        let a=self.actors.get_mut(id).unwrap();
        if !revived {a.reshape=Some(r);return Ok(());}
        if clear{a.forget();}
        a.reshape=None;
        a.lost=false;
        c.growth.apply(&mut a.body,self.minute,Some(a.settled),c.scale);
        a.settled=self.minute;
        let i=self.actors.id(id);
        let outcome=afflict(c,self,i,self.minute,&[StatusDelta::Rebuild],false)?;
        self.actors.note_house(i);
        self.enter(self.actors.id(id));
        match outcome{
            AfflictOutcome::Settled=>{},
            AfflictOutcome::NeedTerminate=>{self.terminate(c,id)?;return Ok(());},
            AfflictOutcome::Halted(_)=>return Err(UNKNOWN),
        }
        if clear{self.clear_audience(id);}
        self.remember(c,id,Event::Reshape);
        self.wake(id,self.minute);
        Ok(())
    }

    fn index_actors(&mut self,c:&County){
        self.index_families(c);
        for shard in self.shards.iter_mut(){shard.clear_people();}
        self.ledger.clear_watch();
        // 不在场的人也有随身货，先逐人对准所在地点再登记。
        for i in self.actors.ids(){
            self.ledger.transfer_carrier_lots(self.actors.name(i),self.actors[i].location);
            self.index_actor(c,i);
        }
    }

    fn residents(c:&County)->Result<Table<Actor>,Refusal>{
        c.residents.iter().map(|(id,r)|Ok((id.clone(),Actor::from_entry(c,r)?))).collect()
    }

    pub fn resident_start(&mut self,c:&County,seats:BTreeSet<String>)->Result<(),Refusal>{
        if seats.is_empty()||!self.actors.is_empty(){return Err("E-DISPLAY-SUBJECT");}
        let mut actors=Self::residents(c)?;
        for name in &seats {
            let actor=actors.get_mut(name).ok_or("E-DISPLAY-SUBJECT")?;
            actor.autonomous=None;
            actor.wake=None;
            actor.body.attach(json!({"subject":name,"kind":c.parameters.seat,"template":null}));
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
        let mut actors=Self::residents(c)?;
        let mut avatar=Actor::blank(c,body,home,pos.clone(),Some(home.clone()))?;
        avatar.learn_names(c,&known);
        actors.insert(subject.clone(),avatar);
        let mut created = template.created.clone();
        created[subject]["props"]["pos"]=json!(pos);
        self.birth=Some(choice.clone());
        self.install(c,actors,ledger,seats,created)?;
        Ok(json!({}))
    }

    // 有开局模板的人按初始户籍在前、当前户籍在后补齐，已有记录不动。
    // 新来的人没有模板可对，只认他自己带的记录，缺漏由整盘核验报出。
    fn restore_houses(&mut self,c:&County){
        for i in self.actors.ids(){
            if let Some(opening)=self.opening_body(c,self.actors.name(i)){self.actors[i].trace_houses(Some(opening));}
        }
    }

    // 亲属传闻的候选范围取自曾属的户。现场在场和取用资格仍由当刻的 household 决定。
    fn index_families(&mut self,c:&County){
        self.restore_houses(c);
        let mut members=Table::<Vec<Person>>::new();
        for i in self.actors.ids(){
            for house in &self.actors[i].origin_houses{members.entry(house.clone()).or_default().push(i);}
        }
        for i in self.actors.ids(){
            let a=&mut self.actors[i];
            a.family=a.origin_houses.iter().flat_map(|h|members[h].iter().copied()).collect();
            a.family.sort_unstable();
            a.family.dedup();
        }
    }

    pub fn family_here(&self,i:Person)->impl Iterator<Item=Person>+'_{
        let a=&self.actors[i];
        a.family.iter().copied().filter(move |&other|{
            self.actors.nearby(other).is_some_and(|b|b.location==a.location&&b.shares_household(a))
        })
    }

    // 开局的人按姓名升序进世界，编号由此确定。
    fn install(&mut self,c:&County,actors:Table<Actor>,ledger:Ledger,seats:BTreeSet<String>,created:Value)->Result<(),Refusal>{
        // 建人要在账本里开户，须先换上新账本。
        self.ledger = ledger;
        for (id,actor) in actors{self.instantiate(c,ActorSpec{id,actor})?;}
        self.plant_fields(c.regrowth.open(c));
        // 开局在登记自主资格之后让同住者互报近况。
        for i in self.actors.ids(){self.meet(c,&self.names().clone()[i.0]);}
        self.seats = seats;
        self.created = created.into();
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

    pub(crate) fn stall_count(&self,id:&str)->usize{
        self.posted(self.actors.id(id)).filter(|o|o.expires>self.minute&&o.party.is_none()).count()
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
                next.exec=std::mem::take(&mut self.exec);
                *self=next;
                return Ok(facts);
            };
            if op.starts_with("obligation.") {
                let result=self.act_obligation(c,&actor,op,&selection)?;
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
                if body["stop"]==true {
                    let facts=self.interrupt(c,&actor)?;
                    // 停脚处在别的簇，或已在最后一分钟，走完这一分钟才站定。
                    let Some((_,_,due))=self.actors[&actor].on_road() else{return Ok(facts)};
                    return self.advance_outcome(c,due,Some(&actor));
                }
                return self.advance_outcome(c,until(due,self.minute),Some(&actor));
            }
            if body.get("stop").is_some(){return Err(DENIED.into());}
            let mut precise=None;
            let (action,duration) = if let Some(target)=body.get("cell") {
                let v=self.perceive(c,&actor);
                let a=&self.actors[&actor];
                let mut fraction=WalkFraction::at_rate(a.walk_fraction,v.speed)?;
                let stride=fraction.cells_until_tick(c.parameters.metre);
                let (place,trail,done)=if body["approach"]==true{
                    c.approach(&v,a.pos(),target,stride)
                }else{c.footpath(&v,a.pos(),target,stride)}?;
                let landing=trail.last().ok_or(DENIED)?.clone();
                let mut duration=fraction.charge(trail.len(),c.parameters.metre)?;
                // 跨簇至少占一分钟，不足的零头并在这一分钟里。
                if duration==0&&c.clusters.of(c.geo.by_name[&place])!=c.clusters.of(a.location){(duration,fraction.distance)=(1,0);}
                precise=Some(fraction);
                path=trail;
                reached=done;
                (Action::Walk{place,landing},duration)
            }else{
                self.prepare(c,&actor,primitive,&selection).map_err(|why|{
                    if why=="why_not_enough"{
                        if let (Some((owner,key)),Some(want))=(&selection.lot,selection.numbers.get("qty")){
                            if let Some(lot)=self.ledger().lot(owner,key){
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
        self.post_mail(c);
        if !self.panicked&&self.halt.is_none()&&(result.is_ok()||self.minute>before){
            for who in self.seats.clone(){
                if !self.actors[&who].away(){self.public_facts(c,&who,false);}
            }
        }
        let mut receipt=self.receipt(before,result);
        if self.stopped&&self.minute>before&&self.subject(seat).ok().flatten().is_some_and(|who|self.contacted(who)){
            receipt["contact"]=json!(true);
        }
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
    // 某单挂单人腿的核验次数，依次为沿用缓存、重新核验。
    pub(crate) fn checked_counts(&self,key:&str)->(usize,usize){self.offers.get(key).map_or((0,0),|o|self.scratch.checked_counts(&o.uid))}
    pub(crate) fn corrupt_site(&mut self,id:&str,site:String){
        self.actors.get_mut(id).unwrap().site=site;
    }
    pub(crate) fn corrupt_reserve(&mut self,unit:&str,stock:&str){
        self.ledger.corrupt_reserve(unit,stock);
    }
    pub(crate) fn corrupt_quantity(&mut self){self.ledger.corrupt_quantity();}
    pub(crate) fn shard(&self,s:ShardId)->&ShardState{self.shards.at(s)}
    pub(crate) fn revisions(&self,s:ShardId)->[&crate::shard::SiteRevisions;3]{[self.ledger.revisions(s),self.offers.book().revisions(s),self.obligations.revisions(s)]}
    fn home_shard(&mut self,i:Person)->&mut ShardState{let s=self.shard_of(i);self.shards.at_mut(s)}
    pub(crate) fn remove_home(&mut self,id:&str){self.actors.get_mut(id).unwrap().home=None;}
    pub(crate) fn resume_resident(&mut self,id:&str,since:i64,seat:&str){
        let actor=self.actors.get_mut(id).unwrap();
        actor.autonomous=Some(since);
        actor.body.retain_edges(|h|h["kind"]!=seat);
    }
}
