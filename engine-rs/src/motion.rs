//! 负重在每次取用或出行时重新称量。路网只缓存距离，人物状态档与行囊均不进路线缓存。
use crate::{body::{ArousalPerceptionMod,Body,Table,curve,ratio,afflict},data::County,game::Actor};
use serde::Deserialize;
use std::borrow::Cow;

#[derive(Deserialize)]
struct Axis {
    index:usize,
    status:String,
    floors:Vec<i64>,
}

#[derive(Deserialize)]
pub struct Profile {
    axes:Vec<Axis>,
    values:Vec<Vec<i64>>,
    skills:Table<Vec<(usize,i64)>>,
    floor:i64,
    consciousness:usize,
    awake_min:i64,
    all_awake:bool,
    sleep_blocks:bool,
    blocking:Vec<usize>,
    // 各读数列对应的能力序号、部位贡献（部位序号与权重）与上下限，供动态行与异体叠加。
    caps:Vec<usize>,
    shares:Vec<Vec<(usize,i64)>>,
    bounds:Vec<[i64;2]>,
}

impl Profile {
    // 各轴按下标读需求，下标错位就会读错身体状态。
    pub(crate) fn aligned(&self,b:&Body)->bool{
        self.axes.iter().all(|a|b.needs.get(a.index).is_some_and(|n|n.status==a.status))
            && self.blocking.iter().all(|&i|i<b.needs.len())
    }
    pub fn matches(&self,b:&Body,scale:i64)->bool{
        self.aligned(b)
            && self.axes.iter().try_fold(1usize,|n,a|n.checked_mul(a.floors.len()+1))==Some(self.values.len())
            && self.values.iter().all(|v|v.len()>=2 && self.skills.values().flatten().all(|&(i,w)|i<v.len()&&w>0))
            && (0..=scale).contains(&self.floor)
            && (0..=scale).contains(&self.awake_min)
            && self.values.iter().all(|row|self.consciousness<row.len())
            && self.all_awake==self.values.iter().all(|v|v[self.consciousness]>=self.awake_min)
            && self.values.iter().all(|row|[self.caps.len(),self.shares.len(),self.bounds.len()]==[row.len();3])
            && self.skills.keys().eq(b.opening_factors.keys())
            && b.opening_factors.iter().all(|(k,&v)|v==self.factor(b,None,k,scale))
    }

    fn readings(&self,b:&Body,anchor:Option<&[i64]>)->&[i64]{
        self.readings_at(|i|anchor.map_or(b.needs[i].severity,|values|values[i]))
    }

    fn readings_at(&self,level:impl Fn(usize)->i64)->&[i64]{
        let index=self.axes.iter().fold(0,|index,a|{
            let level=level(a.index);
            let stage=if level<=0{0}else{a.floors.iter().rposition(|&x|x<=level).map_or(0,|i|i+1)};
            index*(a.floors.len()+1)+stage
        });
        &self.values[index]
    }

    pub(crate) fn factor(&self,b:&Body,anchor:Option<&[i64]>,name:&str,scale:i64)->Option<i64>{
        self.skill(self.readings(b,anchor),name,scale)
    }
    pub(crate) fn skill(&self,values:&[i64],name:&str,scale:i64)->Option<i64>{
        let terms=self.skills.get(name)?;
        if terms.is_empty(){return Some(scale);}
        Some(terms.iter().map(|&(i,w)|ratio(values[i],w,scale)).sum::<i64>().max(self.floor))
    }
}

// 身体能力的唯一读数口。没有动态行也不是异体时就是现行查表，不复制。
pub(crate) struct AbilityEvaluator;
impl AbilityEvaluator{
    pub(crate) fn evaluate<'a>(c:&'a County,b:&Body,anchor:Option<&[i64]>)->Cow<'a,[i64]>{
        let p=&c.parameters.motion[&b.species];
        let values=p.readings(b,anchor);
        if b.is_plain(){return Cow::Borrowed(values);}
        Cow::Owned(afflict::adjust(c,b,values,&p.caps,&p.shares,&p.bounds))
    }
}

// 应激对感知与精细动作的削减。感知半径与视锥的读者随 S7-2b 接上，不进能力读数，也不进效用。
#[allow(dead_code)]
pub(crate) fn arousal(c:&County,b:&Body)->ArousalPerceptionMod{afflict::arousal(c,b)}

// M-2 与 M-4 分别在最后一个能力因子处应用状态档。不能先将两项比例合并后取整。
#[derive(Clone,Copy,PartialEq,Eq,Debug)]
pub struct Motion {
    pub capacity:i64,
    pub stride:i64,
}

use crate::game::Action;
pub(crate) enum Phase<'a>{Menu(&'a str),Start(&'a Action),Running(&'a Action)}
impl Phase<'_>{
    pub(crate) fn refusal(self,reason:Option<&'static str>)->Option<&'static str>{
        match self{
            Self::Menu("time"|"await")|Self::Start(Action::Wait|Action::Await)|
                Self::Running(Action::Wait|Action::Await|Action::Sleep)=>None,
            Self::Menu("sleep")|Self::Start(Action::Sleep) if reason==Some("why_exhausted")=>None,
            _=>reason,
        }
    }
}

impl Actor {
    // 只投影运动所需的数值，成长和亏空溢出仍调用身体的权威计算；不复制Body。
    pub(crate) fn effective_motion(&self,c:&County,now:i64)->Motion{
        if self.settled==now||self.lost||self.outside(){return self.motion(c,&self.body);}
        if !self.body.is_plain(){return self.motion(c,&self.body_at(c,now));}
        let profile=&c.parameters.motion[&self.body.species];
        let mut capacity=self.body.capacity;
        let values=if let Some((_,levels))=&self.anchor{
            if let Some((_,n,_))=c.growth.rates(self.body.profile,now,Some(self.settled),c.scale,|_,_,_,_,_|{}){capacity=n;}
            profile.readings_at(|i|levels[i])
        }else{
            struct Current<'a>{row:&'a crate::body::Need,severity:i64,reserve:i64,awake:i64,asleep:i64}
            impl crate::body::Course for Current<'_>{
                fn row(&self)->&crate::body::Need{self.row}
                fn levels(&self)->(i64,i64,i64,i64){(self.severity,self.reserve,self.awake,self.asleep)}
                fn set(&mut self,s:i64){self.severity=s;}
            }
            let mut rows:Vec<_>=self.body.needs.iter().map(|row|Current{row,severity:row.severity,
                reserve:row.reserve,awake:row.awake,asleep:row.asleep}).collect();
            if let Some((_,n,_))=c.growth.rates(self.body.profile,now,Some(self.settled),c.scale,|i,_,reserve,rates,_|{
                rows[i].reserve=reserve;
                if let Some((awake,asleep))=rates{rows[i].awake=awake;rows[i].asleep=asleep;}
            }){capacity=n;}
            let asleep=self.activity().as_ref().is_some_and(|a|matches!(a.action,Action::Sleep));
            crate::body::settle_needs(&mut rows,now-self.settled,c.day,asleep);
            profile.readings_at(|i|rows[i].severity)
        };
        let out=Motion::from_readings(capacity,self.body.speed,values,c.scale);
        #[cfg(test)]
        assert_eq!(out,self.motion(c,&self.body_at(c,now)),"effective motion projection");
        out
    }
    // 活动开工、交付和决策共用。睡眠状态随活动进入和退出，不在存档维护第二个标志。
    pub(crate) fn able(&self,c:&County)->bool{
        self.incapacity(c).is_none()
    }
    pub(crate) fn incapacity(&self,c:&County)->Option<&'static str>{
        if self.lost||self.outside(){return Some("why_unconscious");}
        let p=&c.parameters.motion[&self.body.species];
        if p.sleep_blocks&&self.activity().as_ref().is_some_and(|x|matches!(x.action,Action::Sleep)){return Some("why_asleep");}
        let committed=self.anchor.as_ref().map(|(_,levels)|levels.as_slice());
        let level=|i:usize|committed.map_or(self.body.needs[i].severity,|v|v[i]);
        if p.blocking.iter().any(|&i|level(i)>0){return Some("why_unconscious");}
        if afflict::incapacitated(c,&self.body){return Some("why_unconscious");}
        let awake=|levels|AbilityEvaluator::evaluate(c,&self.body,levels)[p.consciousness]>=p.awake_min;
        if p.all_awake&&self.body.is_plain()||awake(committed){return None;}
        // 只在清掉可由睡眠恢复的亏空即可过线时，才允许当事人主动歇息。
        let rested:Vec<_>=self.body.needs.iter().enumerate().map(|(i,n)|if n.asleep<0{0}else{level(i)}).collect();
        Some(if awake(Some(&rested)){"why_exhausted"}else{"why_unconscious"})
    }

    // statusStageModifiers 读取已经写回的状态实例。两拍之间 needCourses 预判的
    // 严重度用于饥渴和唤醒，只有结算后才进入能力管线。体重仍取出发当刻。
    pub(crate) fn score(&self,c:&County,name:&str,minute:i64)->(i64,Option<i64>){
        self.body.score(c,name,minute,self.anchor.as_ref().map(|(_,levels)|levels.as_slice()))
    }

    // Keep the committed levels and dynamic modifiers used by motion.
    // Compare against relieving only the displayed deficit.
    pub(crate) fn impairments<'a>(&self,c:&County,b:&'a Body)->Vec<&'a str>{
        let p=&c.parameters.motion[&b.species];
        let anchor=self.anchor.as_ref().map(|(_,levels)|levels.as_slice());
        let actual=AbilityEvaluator::evaluate(c,b,anchor);
        let mut levels:Vec<_>=b.needs.iter().enumerate().map(|(i,n)|anchor.map_or(n.severity,|v|v[i])).collect();
        let mut impaired=vec![];
        for (i,n) in b.needs.iter().enumerate(){
            if levels[i]<=0{continue;}
            let saved=std::mem::take(&mut levels[i]);
            let relieved=AbilityEvaluator::evaluate(c,b,Some(&levels));
            if p.blocking.contains(&i)||actual.iter().zip(relieved.iter()).any(|(x,y)|x<y){
                impaired.push(n.id.as_str());
            }
            levels[i]=saved;
        }
        impaired
    }

    pub fn motion(&self,c:&County,b:&Body)->Motion{
        b.motion(c,self.anchor.as_ref().map(|(_,levels)|levels.as_slice()))
    }
}

impl Body {
    pub fn motion(&self,c:&County,anchor:Option<&[i64]>)->Motion{
        Motion::from_readings(self.capacity,self.speed,&AbilityEvaluator::evaluate(c,self,anchor),c.scale)
    }
}

impl Motion {
    fn from_readings(capacity:i64,speed:i64,values:&[i64],scale:i64)->Self{
        let apply=|base,k|if k==scale{base}else{ratio(base,k,scale)};
        Self{capacity:apply(capacity,values[0]),stride:apply(speed,values[1])}
    }
    pub fn load(self,points:&[[i64;2]],scale:i64,mass:i128)->(i64,i64){
        let load=if self.capacity>0{
            let scaled=mass*scale as i128;
            if let Ok(n)=i64::try_from(scaled){n/self.capacity}
            else{(scaled/self.capacity as i128).min(i64::MAX as i128) as i64}
        }else{points.last().expect("load curve")[0]};
        (load,curve(points,load))
    }

    pub fn speed(self,points:&[[i64;2]],scale:i64,mass:i128)->i64{
        ratio(self.stride,self.load(points,scale,mass).1,scale)
    }

    pub fn unslowed(self,points:&[[i64;2]],scale:i64,held:i128,piece:i64,max:i128)->i128{
        let speed=|n:i128|self.speed(points,scale,held+n*piece as i128);
        let base=speed(0);
        // 单调负重曲线可先判两端。已负重的人常常一件也加不了，轻物则能整批带走。
        // 其它曲线保留原搜索顺序，所有步速照旧逐段取整。
        if max>1&&self.stride>=0&&piece>0&&scale>0&&points.windows(2).all(|p|p[0][0]<p[1][0]&&p[0][1]>=p[1][1]){
            if speed(1)<base{return 0;}
            if speed(max)>=base{return max;}
        }
        let (mut lo,mut hi)=(0,max);
        while lo<hi{
            let mid=(lo+hi+1)/2;
            if speed(mid)>=base{lo=mid;}else{hi=mid-1;}
        }
        lo
    }
}
