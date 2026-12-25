//! 动态身体状态（伤口、出血、失血、感染、应激等）的定义表与推进。
//! 种类全是数据表里的编号，这里只认元规则列。每行在一档之内按固定速率变化，越档那一分钟才换速率，
//! 所以一次推进多久与逐分钟推进逐位相同。
use super::{ratio,Table,UNIT};
use serde::{Deserialize,Serialize};
use std::collections::BTreeMap;

#[derive(Clone,Debug,PartialEq,Eq,PartialOrd,Ord,Serialize,Deserialize)]
pub(crate) struct StatusDefId(pub(crate) String);
// 身体图里部位的序号。
#[derive(Clone,Copy,Debug,PartialEq,Eq,PartialOrd,Ord,Serialize,Deserialize)]
pub(crate) struct PartIdx(pub(crate) u16);
// 起因代号，供取证与病因追溯。
#[derive(Clone,Debug,PartialEq,Eq,PartialOrd,Ord,Serialize,Deserialize)]
pub(crate) struct CauseId(pub(crate) String);
// 异体种类，constitution.json 的键。
#[derive(Clone,Debug,PartialEq,Eq,PartialOrd,Ord,Serialize,Deserialize)]
pub(crate) struct ConstitutionKey(pub(crate) String);

#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub(crate) struct StatusRow{
    pub(crate) def:StatusDefId,
    pub(crate) part:Option<PartIdx>,
    pub(crate) onset:i64,
    // 八位定点。失血行是失去的血占全身血量的比例。
    pub(crate) severity:i64,
    // 每分钟的变化量，八位定点。失血行已计入各处出血。
    pub(crate) rate:i64,
    pub(crate) stage:u8,
    pub(crate) seq:u64,
    pub(crate) cause:CauseId,
}
impl StatusRow{
    pub(super) fn order(&self)->(&StatusDefId,Option<PartIdx>,i64,u64){(&self.def,self.part,self.onset,self.seq)}
}

// 本人觉得出或旁人看得见的一项，只有档，没有病因与原值。
#[derive(Clone,Debug,PartialEq,Eq,PartialOrd,Ord,Deserialize)]
pub(crate) struct SymptomBand{
    pub(crate) id:String,
    #[serde(default)]
    pub(crate) part:Option<PartIdx>,
    pub(crate) band:u8,
}

// 应激对感知与精细动作的削减，四位定点。类型独立，不混进能力读数，决策无从把它当收益或成本。
#[derive(Clone,Copy,Debug,Default,PartialEq,Eq,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct ArousalPerceptionMod{
    pub(crate) analgesia:i64,
    pub(crate) fine_manipulation:i64,
    pub(crate) radius:i64,
    pub(crate) view_cone:i64,
}

#[derive(Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct Stage{
    pub(crate) floor:i64,
    pub(crate) rate:i64,
    pub(super) bleed:i64,
    pub(super) loss:i64,
    pain:i64,
    // 能力序号与乘数增减，四位定点。
    mods:Vec<(usize,i64)>,
    perception:Option<ArousalPerceptionMod>,
    symptoms:Vec<SymptomBand>,
    signs:Vec<SymptomBand>,
}
#[derive(Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct StatusDef{
    pub(crate) on_part:bool,
    pub(crate) singleton:bool,
    pub(crate) bleeds:bool,
    pub(crate) blood_volume:bool,
    perception_only:bool,
    pub(crate) incapacitating:Option<usize>,
    pub(crate) lethal:Option<i64>,
    pub(crate) stages:Vec<Stage>,
}
impl StatusDef{
    pub(crate) fn stage(&self,severity:i64)->usize{self.stages.iter().rposition(|s|s.floor<=severity).unwrap_or(0)}
    pub(super) fn cap(&self)->i64{self.lethal.unwrap_or(UNIT)}
}

#[derive(Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct Part{
    #[allow(dead_code)] // 按名找部位的读者是 S7-1b 的伤口落点。
    pub(crate) id:String,
    parent:Option<usize>,
    size:i64,
    pub(super) perfusion:i64,
    sensitivity:i64,
    vital:bool,
}
#[derive(Deserialize)]
struct Pain{symptom:String,floors:Vec<i64>}

#[derive(Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Statuses{
    pub(crate) defs:Table<StatusDef>,
    // 按物种取身体图。
    pub(crate) plans:Table<Vec<Part>>,
    pub(crate) constitutions:Table<Vec<(usize,i64)>>,
    // 能力总数，mods 的序号都在其内。
    caps:usize,
    pain:Pain,
    lost_below:i64,
}

// 推进时用的轻量行，定义已经查好。
#[derive(Clone)]
pub(super) struct Live<'a>{
    pub(super) def:&'a StatusDef,
    pub(super) part:Option<usize>,
    pub(super) severity:i64,
    pub(super) rate:i64,
    pub(super) stage:usize,
    // 归零且不再加重，该删。
    pub(super) gone:bool,
}
impl Live<'_>{
    fn stage(&self)->&Stage{&self.def.stages[self.stage]}
    // 再过几分钟换档、归零或到顶。
    fn next(&self)->Option<i64>{
        let steps=|gap:i64|(gap+self.rate.abs()-1)/self.rate.abs();
        match self.rate.signum(){
            1 if self.severity<self.def.cap()=>{
                let goal=self.def.stages.get(self.stage+1).map_or(self.def.cap(),|s|s.floor.min(self.def.cap()));
                Some(steps(goal-self.severity))
            }
            -1 if self.stage>0=>Some((self.severity-self.stage().floor)/-self.rate+1),
            -1 if self.severity>0=>Some(steps(self.severity)),
            _=>None,
        }
    }
}

// 从当刻算出的读数，全可由各行重算，不入档。存在身上是因为提醒与致死的判定处拿不到定义表。
#[derive(Clone,Debug,Default,PartialEq)]
pub(super) struct Marks{
    pub(super) fatal:bool,
    // 距下一次换档。这之前各行速率不变。
    pub(super) next:Option<i64>,
    // 距症状加重、失能或致死。觉不出的变化不算。
    pub(super) alarm:Option<i64>,
    // 距失能或致死。
    pub(super) crisis:Option<i64>,
    pub(super) lethal:Option<i64>,
    pub(super) symptoms:Vec<SymptomBand>,
}
impl Marks{
    pub(super) fn elapse(&mut self,minutes:i64){
        for mark in [&mut self.next,&mut self.alarm,&mut self.crisis,&mut self.lethal].into_iter().flatten(){*mark-=minutes;}
    }
}

fn merge<'a>(bands:impl Iterator<Item=SymptomBand>+'a)->Vec<SymptomBand>{
    let mut best=BTreeMap::new();
    for b in bands{
        let top=best.entry((b.id,b.part)).or_insert(0);
        *top=b.band.max(*top);
    }
    best.into_iter().map(|((id,part),band)|SymptomBand{id,part,band}).collect()
}

impl Statuses{
    pub(crate) fn plan(&self,species:&str)->&[Part]{&self.plans[species]}
    // 编译期已逐项核对并报出处，这里只防载入的县档被改坏。
    pub(crate) fn sound(&self)->bool{
        let within=|mods:&[(usize,i64)]|mods.iter().all(|&(cap,n)|cap<self.caps&&n>-UNIT.isqrt());
        self.defs.values().all(|d|!d.stages.is_empty()&&d.stages.len()<=usize::from(u8::MAX)&&d.stages[0].floor==0&&d.stages.windows(2).all(|w|w[0].floor<w[1].floor)
                &&d.stages.iter().all(|s|within(&s.mods)&&s.perception.is_some()==d.perception_only)
                &&d.lethal.is_none_or(|n|(1..=UNIT).contains(&n))&&d.incapacitating.is_none_or(|i|i<d.stages.len()))
            &&self.constitutions.values().all(|m|within(m))
            &&self.plans.values().all(|p|!p.is_empty()&&p.len()<=usize::from(u16::MAX)&&p.iter().map(|x|x.size).sum::<i64>()==UNIT
                &&p.iter().enumerate().all(|(i,x)|x.parent.is_none_or(|j|j<i)))
    }

    pub(super) fn live<'a>(&'a self,rows:&[StatusRow])->Vec<Live<'a>>{
        rows.iter().map(|r|Live{def:&self.defs[&r.def.0],part:r.part.map(|p|p.0.into()),severity:r.severity,rate:r.rate,stage:r.stage.into(),gone:false}).collect()
    }
    // 换了档的行改用新档速率，再把各处出血汇到失血行上。
    pub(super) fn relink(&self,plan:&[Part],rows:&mut [Live]){
        for r in rows.iter_mut(){
            let stage=r.def.stage(r.severity);
            if stage!=r.stage{
                r.stage=stage;
                r.rate=r.stage().rate;
            }
            if !r.def.blood_volume{r.gone=r.severity==0&&r.rate<=0;}
        }
        let bleeding=self.bleeding(plan,rows);
        for r in rows.iter_mut().filter(|r|r.def.blood_volume){
            r.rate=r.stage().rate+bleeding;
            r.gone=r.severity==0&&r.rate<=0;
        }
    }
    fn bleeding(&self,plan:&[Part],rows:&[Live])->i64{
        rows.iter().filter(|r|r.def.bleeds&&!r.gone).map(|r|r.part.map_or(r.stage().bleed,|p|ratio(r.stage().bleed,plan[p].perfusion,UNIT))).sum()
    }
    // 流血比回补快，却还没有失血行可记。
    pub(super) fn unrecorded_bleeding(&self,plan:&[Part],rows:&[Live])->Option<&String>{
        let (id,def)=self.defs.iter().find(|(_,d)|d.blood_volume)?;
        (rows.iter().all(|r|!r.def.blood_volume||r.gone)&&def.stages[0].rate+self.bleeding(plan,rows)>0).then_some(id)
    }

    // 各部位还剩几成，八位定点。上级部位没了，下级也就没了。
    fn integrity(&self,plan:&[Part],rows:&[Live])->Vec<i64>{
        let mut left=vec![UNIT;plan.len()];
        for r in rows.iter().filter(|r|!r.gone){
            if let Some(p)=r.part{left[p]=(left[p]-r.stage().loss).max(0);}
        }
        for (i,part) in plan.iter().enumerate(){
            if left[i]<=self.lost_below||part.parent.is_some_and(|p|left[p]==0){left[i]=0;}
        }
        left
    }
    pub(super) fn part_integrity(&self,plan:&[Part],rows:&[Live],part:PartIdx)->i64{self.integrity(plan,rows)[usize::from(part.0)]}
    fn fatal(&self,plan:&[Part],rows:&[Live])->bool{
        rows.iter().any(|r|r.def.lethal.is_some_and(|n|r.severity>=n))
            ||rows.iter().any(|r|r.part.is_some()&&r.stage().loss>0)
                &&self.integrity(plan,rows).iter().zip(plan).any(|(&left,p)|p.vital&&left==0)
    }
    pub(super) fn incapacitated(rows:&[Live])->bool{rows.iter().any(|r|r.def.incapacitating.is_some_and(|i|r.stage>=i))}

    pub(super) fn arousal(rows:&[Live])->ArousalPerceptionMod{
        rows.iter().filter(|r|!r.gone).filter_map(|r|r.stage().perception).fold(Default::default(),|a:ArousalPerceptionMod,b|ArousalPerceptionMod{
            analgesia:a.analgesia.max(b.analgesia),fine_manipulation:a.fine_manipulation.max(b.fine_manipulation),
            radius:a.radius.max(b.radius),view_cone:a.view_cone.max(b.view_cone)})
    }
    // 应激镇痛之后的疼痛，八位定点。
    pub(super) fn pain(&self,plan:&[Part],rows:&[Live])->i64{
        let raw=rows.iter().filter(|r|!r.gone).map(|r|r.part.map_or(r.stage().pain,|p|ratio(r.stage().pain,plan[p].sensitivity,UNIT))).sum::<i64>().min(UNIT);
        let scale=UNIT.isqrt();
        ratio(raw,scale-Self::arousal(rows).analgesia,scale)
    }
    pub(super) fn symptoms(&self,plan:&[Part],rows:&[Live])->Vec<SymptomBand>{
        let pain=self.pain(plan,rows);
        let band=self.pain.floors.iter().filter(|&&n|n<=pain).count() as u8;
        merge(Self::shown(rows,|s|&s.symptoms).chain((band>0).then(||SymptomBand{id:self.pain.symptom.clone(),part:None,band})))
    }
    pub(super) fn signs(rows:&[Live])->Vec<SymptomBand>{merge(Self::shown(rows,|s|&s.signs))}
    fn shown<'a>(rows:&'a [Live<'a>],pick:fn(&Stage)->&Vec<SymptomBand>)->impl Iterator<Item=SymptomBand>+'a{
        rows.iter().filter(|r|!r.gone).flat_map(move |r|pick(r.stage()).iter().map(|b|SymptomBand{part:r.part.map(|p|PartIdx(p as u16)),..b.clone()}))
    }

    fn soonest(rows:&[Live])->Option<i64>{rows.iter().filter(|r|!r.gone).filter_map(Live::next).min()}
    fn walk(&self,plan:&[Part],rows:&mut [Live],minutes:i64){
        for r in rows.iter_mut().filter(|r|!r.gone){
            r.severity=r.severity.saturating_add(r.rate.saturating_mul(minutes)).clamp(0,r.def.cap());
        }
        self.relink(plan,rows);
    }
    // 人死后各行停在死时的样子。否则一次推进得久，会把已经致死的失血又补回来。
    pub(super) fn advance(&self,plan:&[Part],rows:&mut [Live],mut minutes:i64){
        while minutes>0&&!self.fatal(plan,rows){
            let step=Self::soonest(rows).map_or(minutes,|n|n.min(minutes));
            self.walk(plan,rows,step);
            minutes-=step;
        }
    }
    // 沿各次换档往前看，直到致死或再无变化。
    pub(super) fn foresee(&self,plan:&[Part],rows:&[Live])->Marks{
        let mut rows=rows.to_vec();
        let mut felt=self.symptoms(plan,&rows);
        let mut out=Marks{fatal:self.fatal(plan,&rows),symptoms:felt.clone(),..Marks::default()};
        if out.fatal{return out;}
        out.next=Self::soonest(&rows);
        let mut down=Self::incapacitated(&rows);
        let mut at=0;
        while let Some(step)=Self::soonest(&rows){
            self.walk(plan,&mut rows,step);
            at+=step;
            let fatal=self.fatal(plan,&rows);
            let sinks=!down&&Self::incapacitated(&rows);
            down=Self::incapacitated(&rows);
            if fatal||sinks{out.crisis.get_or_insert(at);}
            if out.alarm.is_none(){
                let now=self.symptoms(plan,&rows);
                let worse=now.iter().any(|s|felt.iter().find(|p|p.id==s.id&&p.part==s.part).is_none_or(|p|p.band<s.band));
                if fatal||sinks||worse{out.alarm=Some(at);}
                felt=now;
            }
            if fatal{out.lethal=Some(at);break;}
        }
        out
    }

    // 现有能力读数叠上动态行与异体的修正。各项按规范序逐个相乘，不落盘。
    pub(super) fn adjust(&self,plan:&[Part],rows:&[Live],constitution:Option<&ConstitutionKey>,
        values:&[i64],caps:&[usize],shares:&[Vec<(usize,i64)>],bounds:&[[i64;2]])->Vec<i64>{
        let scale=UNIT.isqrt();
        let mut factor=vec![scale;self.caps];
        let mods=constitution.into_iter().flat_map(|k|&self.constitutions[&k.0]).chain(rows.iter().flat_map(|r|&r.stage().mods));
        for &(cap,n) in mods{factor[cap]=ratio(factor[cap],scale+n,scale);}
        let left=rows.iter().any(|r|r.stage().loss>0).then(||self.integrity(plan,rows));
        values.iter().enumerate().map(|(i,&v)|{
            let whole=shares[i].iter().map(|s|s.1).sum::<i64>();
            let v=match &left{
                Some(left) if whole>0=>ratio(v,shares[i].iter().map(|&(p,w)|ratio(w,left[p],UNIT)).sum(),whole),
                _=>v,
            };
            ratio(v,factor[caps[i]],scale).clamp(bounds[i][0],bounds[i][1])
        }).collect()
    }
}
