//! 负重在每次取用或出行时重新称量。路网只缓存距离，人物状态档与行囊均不进路线缓存。
use crate::{body::{Body,Table,curve,ratio},data::County,game::Actor};
use serde::Deserialize;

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
}

impl Profile {
    pub(crate) fn always_conscious(&self)->bool{self.all_awake&&self.blocking.is_empty()}

    pub fn matches(&self,b:&Body,scale:i64)->bool{
        self.axes.iter().all(|a|b.needs.get(a.index).is_some_and(|n|n.status==a.status))
            && self.axes.iter().try_fold(1usize,|n,a|n.checked_mul(a.floors.len()+1))==Some(self.values.len())
            && self.values.iter().all(|v|v.len()>=2 && self.skills.values().flatten().all(|&(i,w)|i<v.len()&&w>0))
            && (0..=scale).contains(&self.floor)
            && (0..=scale).contains(&self.awake_min)
            && self.values.iter().all(|row|self.consciousness<row.len())
            && self.all_awake==self.values.iter().all(|v|v[self.consciousness]>=self.awake_min)
            && self.blocking.iter().all(|&i|i<b.needs.len())
            && self.skills.keys().eq(b.opening_factors.keys())
            && b.opening_factors.iter().all(|(k,&v)|v==self.factor(b,None,k,scale))
    }

    fn readings(&self,b:&Body,anchor:Option<&[i64]>)->&[i64]{
        let index=self.axes.iter().fold(0,|index,a|{
            let level=anchor.map_or(b.needs[a.index].severity,|values|values[a.index]);
            let stage=if level<=0{0}else{a.floors.iter().rposition(|&x|x<=level).map_or(0,|i|i+1)};
            index*(a.floors.len()+1)+stage
        });
        &self.values[index]
    }

    pub(crate) fn factor(&self,b:&Body,anchor:Option<&[i64]>,name:&str,scale:i64)->Option<i64>{
        let terms=self.skills.get(name)?;
        if terms.is_empty(){return Some(scale);}
        let values=self.readings(b,anchor);
        Some(terms.iter().map(|&(i,w)|ratio(values[i],w,scale)).sum::<i64>().max(self.floor))
    }
}

// M-2 与 M-4 分别在最后一个能力因子处应用状态档。不能先将两项比例合并后取整。
#[derive(Clone,Copy)]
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
        if p.all_awake||p.readings(&self.body,committed)[p.consciousness]>=p.awake_min{return None;}
        // 只在清掉可由睡眠恢复的亏空即可过线时，才允许当事人主动歇息。
        let rested:Vec<_>=self.body.needs.iter().enumerate().map(|(i,n)|if n.asleep<0{0}else{level(i)}).collect();
        Some(if p.readings(&self.body,Some(&rested))[p.consciousness]>=p.awake_min{"why_exhausted"}else{"why_unconscious"})
    }

    // statusStageModifiers 读取已经写回的状态实例。两拍之间 needCourses 预判的
    // 严重度用于饥渴和唤醒，只有结算后才进入能力管线。体重仍取出发当刻。
    pub(crate) fn score(&self,c:&County,name:&str,minute:i64)->(i64,Option<i64>){
        self.body.score(c,name,minute,self.anchor.as_ref().map(|(_,levels)|levels.as_slice()))
    }

    pub fn motion(&self,c:&County,b:&Body)->Motion{
        b.motion(c,self.anchor.as_ref().map(|(_,levels)|levels.as_slice()))
    }
}

impl Body {
    pub fn motion(&self,c:&County,anchor:Option<&[i64]>)->Motion{
        let profile=&c.parameters.motion[&self.species];
        let values=profile.readings(self,anchor);
        let (haul,walk)=(values[0],values[1]);
        let apply=|base,k|if k==c.scale{base}else{ratio(base,k,c.scale)};
        Motion{capacity:apply(self.capacity,haul),stride:apply(self.speed,walk)}
    }
}

impl Motion {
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

#[test]
fn passive_wait_requires_unconditional_consciousness(){
    let mut p=Profile{axes:vec![],values:vec![],skills:Table::new(),floor:0,consciousness:0,
        awake_min:0,all_awake:false,sleep_blocks:false,blocking:vec![]};
    assert!(!p.always_conscious());
    p.all_awake=true;
    assert!(p.always_conscious());
    p.blocking.push(0);
    assert!(!p.always_conscious());
}
