//! 负重在每次取用或出行时重新称量。路网只缓存距离，人物状态档与行囊均不进路线缓存。
use crate::{body::{Body,curve,ratio},data::County,game::Actor};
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
    values:Vec<[i64;2]>,
}

impl Profile {
    pub fn matches(&self,b:&Body)->bool{
        self.axes.iter().all(|a|b.needs.get(a.index).is_some_and(|n|n.status==a.status))
            && self.axes.iter().try_fold(1usize,|n,a|n.checked_mul(a.floors.len()+1))==Some(self.values.len())
    }
}

// M-2 与 M-4 分别在最后一个能力因子处应用状态档。不能先将两项比例合并后取整。
#[derive(Clone,Copy)]
pub struct Motion {
    pub capacity:i64,
    pub stride:i64,
}

impl Actor {
    // statusStageModifiers 读取已经写回的状态实例。两拍之间 needCourses 预判的
    // 严重度用于饥渴和唤醒，只有结算后才进入能力管线。体重仍取出发当刻。
    pub fn motion(&self,c:&County,b:&Body)->Motion{
        b.motion(c,self.anchor.as_ref().map(|(_,levels)|levels.as_slice()))
    }
}

impl Body {
    pub fn motion(&self,c:&County,anchor:Option<&[i64]>)->Motion{
        let profile=&c.parameters.motion[&self.species];
        let index=profile.axes.iter().fold(0,|index,a|{
            let level=anchor.map_or(self.needs[a.index].severity,|values|values[a.index]);
            let stage=if level<=0{0}else{a.floors.iter().rposition(|&x|x<=level).map_or(0,|i|i+1)};
            index*(a.floors.len()+1)+stage
        });
        let [haul,walk]=profile.values[index];
        let apply=|base,k|if k==c.scale{base}else{ratio(base,k,c.scale)};
        Motion{capacity:apply(self.capacity,haul),stride:apply(self.speed,walk)}
    }
}

impl Motion {
    pub fn load(self,points:&[[i64;2]],scale:i64,mass:i128)->(i64,i64){
        let load=if self.capacity>0{
            (mass*scale as i128/self.capacity as i128).min(i64::MAX as i128) as i64
        }else{points.last().expect("load curve")[0]};
        (load,curve(points,load))
    }

    pub fn speed(self,points:&[[i64;2]],scale:i64,mass:i128)->i64{
        ratio(self.stride,self.load(points,scale,mass).1,scale)
    }

    pub fn unslowed(self,points:&[[i64;2]],scale:i64,held:i128,piece:i64,max:i128)->i128{
        let speed=|n:i128|self.speed(points,scale,held+n*piece as i128);
        let base=speed(0);
        let (mut lo,mut hi)=(0,max);
        while lo<hi{
            let mid=(lo+hi+1)/2;
            if speed(mid)>=base{lo=mid;}else{hi=mid-1;}
        }
        lo
    }
}
