use crate::{body::{Body,Table,curve,ratio},data::County,ledger::{Refusal,UNKNOWN}};
use serde::{Deserialize,Serialize};

#[derive(Serialize,Deserialize,Clone,Default)]
#[serde(rename_all="camelCase")]
pub struct Record{
    pub stored:i64,pub peak:i64,last_day:i64,mark_day:i64,day_gain:i64,
}

#[derive(Deserialize)]
struct Rule{
    transfer:Vec<(String,i64)>,
    decay:Option<[i64;3]>,
}
#[derive(Deserialize)]
pub struct Learning{
    minutes:i64,practice:Vec<[i64;2]>,rust:Vec<[i64;2]>,rate:i64,gap:Option<Vec<[i64;2]>>,
    bounds:[i64;2],quantum:i64,skills:Table<Rule>,
    pub bands:Vec<(i64,String)>,
}
impl Learning{
    pub(crate) fn covers(&self,body:&Body)->bool{
        body.factors.keys().eq(self.skills.keys()) && body.skills.keys().all(|k|self.skills.contains_key(k))
    }
}

impl Body{
    // 完整系数表留在开局模板。活动角色只需已有技能和可通过配方练习的技能，保持存档投影稳定。
    pub(crate) fn starting_body(&self,c:&County)->Self{
        let mut body=self.clone();
        body.factors.retain(|k,_|self.skills.contains_key(k)||c.recipes.values().any(|r|r.skill==*k));
        body
    }
    fn rusted(&self,c:&County,name:&str,minute:i64)->i64{
        let Some(record)=self.skills.get(name) else{return 0;};
        let Some([rate,grace,floor])=c.learning.skills[name].decay else{return record.stored;};
        let days=(minute/c.day-record.last_day-grace).max(0);
        let keep=curve(&c.learning.rust,days*rate);
        let base=ratio(record.peak,floor,c.scale).min(record.stored);
        base+ratio(record.stored-base,keep,c.scale)
    }

    pub fn score(&self,c:&County,name:&str,minute:i64)->(i64,Option<i64>){
        let rule=&c.learning.skills[name];
        let base=rule.transfer.iter().fold(self.rusted(c,name,minute),|best,(other,fraction)|
            best.max(ratio(self.rusted(c,other,minute),*fraction,c.scale)));
        let [lo,hi]=c.learning.bounds;
        let quantize=|x:i64|x.clamp(lo,hi)/c.learning.quantum*c.learning.quantum;
        let factor=self.factors[name];
        (quantize(base),factor.map(|k|quantize(ratio(base,k,c.scale))))
    }

    pub fn practice(&self,c:&County,recipe:&str,batches:i64,at:i64)->Result<(String,Record),Refusal>{
        let row=c.recipes.get(recipe).ok_or(UNKNOWN)?;
        let rule=&c.learning;
        let name=row.skill.as_str();
        let from=self.rusted(c,name,at);
        let gap=from-row.minimum;
        let duration=row.minutes*batches;
        let difficulty=rule.gap.as_ref().map_or(c.scale,|points|curve(points,gap));
        let hours=ratio(ratio(ratio(duration,c.scale,rule.minutes),rule.rate,c.scale),difficulty,c.scale);
        let inverse:Vec<_>=rule.practice.iter().map(|&[h,s]|[s,h]).collect();
        let to=curve(&rule.practice,curve(&inverse,from)+hours).max(from);
        let day=at/c.day;
        let prev=self.skills.get(name);
        let gain=prev.filter(|p|p.mark_day==day).map_or(0,|p|p.day_gain)+to-from;
        if !(rule.bounds[0]..=rule.bounds[1]).contains(&to){return Err("E-DIM-DOMAIN-RANGE");}
        Ok((name.into(),Record{stored:to,peak:prev.map_or(to,|p|p.peak.max(to)),last_day:day,mark_day:day,day_gain:gain}))
    }
}
