//! 动态身体状态的唯一写口。开伤、加重、清创、改速率与受寒透支都从这里提交，
//! 同一次写入里结清旧账、重连速率，并当场了结致死与失能。
use super::{add_need,status::{CauseId,Live,Part,PartIdx,StatusDef,StatusDefId,StatusRow,Statuses},ArousalPerceptionMod,Body,SymptomBand};
use crate::{data::County,game::{Action,Game},index::Person,ledger::{Refusal,DENIED},motion::Phase};
use serde_json::Value;
use std::cmp::Reverse;

#[derive(Clone,Debug)]
#[allow(dead_code)] // 伤口、清创与感染的调用者是 S7-1b、S7-2，本卡只有受寒与重塑两处生产入口。
pub(crate) enum StatusDelta{
    // 新开一行。单例种类已有时并进原行。
    Open{def:StatusDefId,part:Option<PartIdx>,severity:i64,cause:CauseId},
    // 最重的那一行加减严重度。清创、压迫止血与降档取负。
    Shift{def:StatusDefId,part:Option<PartIdx>,by:i64},
    // 改最重那一行的速率，到下次换档为止。
    Pace{def:StatusDefId,part:Option<PartIdx>,by:i64},
    // 需求透支，沿溢出链传下去。
    Need{index:usize,by:i64},
    // 身体重塑，需求回到可活的一档，伤病全清。
    Rebuild,
}

#[derive(Debug,PartialEq)]
#[must_use = "a lethal body must go through the game's termination flow"]
pub(crate) enum AfflictOutcome{
    Settled,
    // 失能使活动停下，带回已完成部分的结算。
    Halted(Value),
    // 已经致死，由调用者走终止流程。
    NeedTerminate,
}

fn apply(defs:&Statuses,plan:&[Part],body:&mut Body,minute:i64,delta:&StatusDelta)->Result<(),Refusal>{
    let worst=|rows:&[StatusRow],def:&StatusDefId,part:Option<PartIdx>|rows.iter().enumerate().filter(|(_,r)|r.def==*def&&r.part==part)
        .max_by_key(|&(i,r)|(r.severity,Reverse(i))).map(|(i,_)|i).ok_or(DENIED);
    match delta{
        StatusDelta::Open{def,part,severity,cause}=>{
            let d=defs.defs.get(&def.0).ok_or(DENIED)?;
            if *severity<=0||d.on_part!=part.is_some()||part.is_some_and(|p|usize::from(p.0)>=plan.len()){return Err(DENIED);}
            if let Some(r)=body.statuses.iter_mut().find(|r|d.singleton&&r.def==*def){
                worsen(d,r,*severity);
                return Ok(());
            }
            insert(defs,body,def,*part,(*severity).min(d.cap()),minute,cause);
        },
        StatusDelta::Shift{def,part,by}=>{
            let i=worst(&body.statuses,def,*part)?;
            worsen(&defs.defs[&def.0],&mut body.statuses[i],*by);
        },
        StatusDelta::Pace{def,part,by}=>{
            let i=worst(&body.statuses,def,*part)?;
            let (r,d)=(&mut body.statuses[i],&defs.defs[&def.0]);
            let rate=r.rate.checked_add(*by).ok_or(DENIED)?;
            // 失血快慢由各处出血推出，不能直接改。出血自己不会越流越凶。
            if d.blood_volume||d.bleeds&&rate>0{return Err(DENIED);}
            r.rate=rate;
        },
        StatusDelta::Need{index,by}=>{
            if *index>=body.needs.len(){return Err(DENIED);}
            add_need(&mut body.needs,*index,*by);
        },
        StatusDelta::Rebuild=>{
            for n in &mut body.needs{n.severity=n.revive.unwrap_or(0);}
            body.statuses.clear();
        },
    }
    Ok(())
}

// 换了档就改用新档的速率，同一批里随后的改速率才不会被冲掉。
fn worsen(d:&StatusDef,r:&mut StatusRow,by:i64){
    r.severity=r.severity.saturating_add(by).clamp(0,d.cap());
    let stage=d.stage(r.severity);
    if usize::from(r.stage)!=stage{(r.stage,r.rate)=(stage as u8,d.stages[stage].rate);}
}

fn insert(defs:&Statuses,body:&mut Body,def:&StatusDefId,part:Option<PartIdx>,severity:i64,onset:i64,cause:&CauseId){
    let d=&defs.defs[&def.0];
    let stage=d.stage(severity);
    let seq=body.statuses.iter().map(|r|r.seq+1).max().unwrap_or(0);
    body.statuses.push(StatusRow{def:def.clone(),part,onset,severity,rate:d.stages[stage].rate,stage:stage as u8,seq,cause:cause.clone()});
}

// 重连速率，首次流血时补上失血行，去掉归零的行并排回规范序。
fn relink(defs:&Statuses,body:&mut Body,minute:i64){
    if !body.statuses.is_empty(){
        let plan=defs.plan(&body.species);
        let mut live=defs.live(&body.statuses);
        defs.relink(plan,&mut live);
        if let Some(blood)=defs.unrecorded_bleeding(plan,&live){
            let cause=body.statuses.iter().find(|r|defs.defs[&r.def.0].bleeds).expect("bleeding row").cause.clone();
            let blood=StatusDefId(blood.clone());
            // 痊愈待删的旧失血行不留，免得同时有两行。
            body.statuses.retain(|r|r.def!=blood);
            insert(defs,body,&blood,None,0,minute,&cause);
            live=defs.live(&body.statuses);
            defs.relink(plan,&mut live);
        }
        body.write_back(&live);
        body.statuses.sort_by(|a,b|a.order().cmp(&b.order()));
    }
    body.ability_rev=body.ability_rev.wrapping_add(1);
    body.restore_marks(defs);
}

// 先在副本上验完整批改动，有一条不成立就全不写。wake 为真时，停下或觉得更难受的人立刻重新打算。
pub(crate) fn afflict(c:&County,g:&mut Game,person:Person,minute:i64,deltas:&[StatusDelta],wake:bool)->Result<AfflictOutcome,Refusal>{
    let a=&g.actors()[person];
    let sleeping=a.activity().as_ref().is_some_and(|x|matches!(x.action,Action::Sleep));
    afflict_in_phase(c,g,person,minute,deltas,sleeping,wake)
}

// 睡眠结算已取下活动，仍应按刚过去的睡眠段投影。
pub(crate) fn afflict_in_phase(c:&County,g:&mut Game,person:Person,minute:i64,deltas:&[StatusDelta],sleeping:bool,wake:bool)->Result<AfflictOutcome,Refusal>{
    let a=&g.actors()[person];
    if a.lost||a.outside()||minute!=g.minute||minute<a.settled{return Err(DENIED);}
    let mut body=if a.settled==minute{a.body.clone()}else{a.projected_body(c,minute,sleeping)};
    let symptoms=wake.then(||body.symptoms().to_vec());
    let plan=c.statuses.plans.get(&body.species).ok_or(DENIED)?;
    for delta in deltas{apply(&c.statuses,plan,&mut body,minute,delta)?;}
    relink(&c.statuses,&mut body,minute);
    let felt=symptoms.is_some_and(|prior|body.symptoms()!=prior.as_slice());
    let a=g.patient(person);
    (a.body,a.settled,a.anchor)=(body,minute,None);
    if a.body.fatal(){return Ok(AfflictOutcome::NeedTerminate);}
    let stops=a.activity().as_ref().is_some_and(|x|Phase::Running(&x.action).refusal(a.incapacity(c)).is_some());
    let facts=if stops{Some(g.interrupt(c,&g.names().clone()[person.0])?)}else{None};
    if wake&&(stops||felt){g.wake(&g.names().clone()[person.0],minute);}
    Ok(facts.map_or(AfflictOutcome::Settled,AfflictOutcome::Halted))
}

// 以下都从各行现算，不落盘。
fn rows<'a>(c:&'a County,b:&Body)->(&'a [Part],Vec<Live<'a>>){(c.statuses.plan(&b.species),c.statuses.live(&b.statuses))}
pub(crate) fn adjust(c:&County,b:&Body,values:&[i64],caps:&[usize],shares:&[Vec<(usize,i64)>],bounds:&[[i64;2]])->Vec<i64>{
    let (plan,live)=rows(c,b);
    c.statuses.adjust(plan,&live,b.constitution.as_ref(),values,caps,shares,bounds)
}
pub(crate) fn incapacitated(c:&County,b:&Body)->bool{
    !b.statuses.is_empty()&&Statuses::incapacitated(&rows(c,b).1)
}
pub(crate) fn arousal(c:&County,b:&Body)->ArousalPerceptionMod{Statuses::arousal(&rows(c,b).1)}
// 部位还剩几成，八位定点。
#[allow(dead_code)] // 读者是 S7-1b 的伤口结算与 S7-2 的医疗。
pub(crate) fn part_integrity(c:&County,b:&Body,part:PartIdx)->i64{
    let (plan,live)=rows(c,b);
    c.statuses.part_integrity(plan,&live,part)
}
#[allow(dead_code)] // 同上。
pub(crate) fn derived_pain(c:&County,b:&Body)->i64{
    let (plan,live)=rows(c,b);
    c.statuses.pain(plan,&live)
}
// 旁人看得见的体征。
#[allow(dead_code)] // 同上。
pub(crate) fn external_signs(c:&County,b:&Body)->Vec<SymptomBand>{Statuses::signs(&rows(c,b).1)}
// 本人觉得出的症状。
#[allow(dead_code)] // 视图读存好的一份，这里供结算与核验现算。
pub(crate) fn felt_symptoms(c:&County,b:&Body)->Vec<SymptomBand>{
    let (plan,live)=rows(c,b);
    c.statuses.symptoms(plan,&live)
}

// benches/body_profile.rs 的唯一入口。给一位真实居民铺上若干行，再各自计时。
#[doc(hidden)]
pub struct Probe{c:County,g:Game,person:Person,next:usize}
impl Probe{
    pub fn new(c:County,count:usize)->Self{
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().take(1).cloned().collect()).expect("residents");
        let person=g.actors().ids().find(|&i|!g.actors()[i].lost&&!g.actors()[i].outside()).expect("resident");
        let parts=c.statuses.plan(&g.actors()[person].body.species).len();
        let kinds=c.statuses.defs.iter().filter(|(_,d)|d.on_part&&d.stages.len()>1);
        // 每种状态轮遍各部位，都在第二档，保证修正与折损都算到。补出来的失血行也计在行数里。
        let mut deltas:Vec<_>=(0..parts).flat_map(|p|kinds.clone().map(move |(id,d)|StatusDelta::Open{def:StatusDefId(id.clone()),
            part:Some(PartIdx(p as u16)),severity:d.stages[1].floor.max(1),cause:CauseId("bench".into())})).collect();
        deltas.truncate(count);
        let minute=g.minute;
        let outcome=afflict(&c,&mut g,person,minute,&deltas,false).expect("bench rows");
        debug_assert_eq!(outcome==AfflictOutcome::NeedTerminate,g.actors()[person].body.fatal());
        let mut p=Self{c,g,person,next:0};
        while p.rows()>count{
            deltas.pop();
            let minute=p.g.minute;
            deltas.insert(0,StatusDelta::Rebuild);
            let outcome=afflict(&p.c,&mut p.g,p.person,minute,&deltas,false).expect("bench rows");
            debug_assert_eq!(outcome==AfflictOutcome::NeedTerminate,p.body().fatal());
            deltas.remove(0);
        }
        p
    }
    fn body(&self)->&Body{&self.g.actors()[self.person].body}
    pub fn rows(&self)->usize{self.body().statuses.len()}
    pub fn ability(&self)->i64{crate::motion::AbilityEvaluator::evaluate(&self.c,std::hint::black_box(self.body()),None)[0]}
    // 在最重的一行上来回加减一个最小单位。没有行时只走受寒那条路。
    pub fn afflict(&mut self){
        self.next^=1;
        let by=1-2*self.next as i64;
        let delta=match self.body().statuses.first(){
            Some(r)=>StatusDelta::Shift{def:r.def.clone(),part:r.part,by},
            None=>StatusDelta::Need{index:0,by:0},
        };
        let minute=self.g.minute;
        let outcome=afflict(&self.c,&mut self.g,self.person,minute,&[delta],false).expect("bench write");
        debug_assert_eq!(outcome==AfflictOutcome::NeedTerminate,self.body().fatal());
    }
}
