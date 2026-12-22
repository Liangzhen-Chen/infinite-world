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
    bounds:[i64;2],pub(crate) quantum:i64,skills:Table<Rule>,
    pub bands:Vec<(i64,String)>,ranks:Table<i64>,
}
impl Learning{
    pub fn band(&self,score:i64)->Option<&str>{
        self.ranks.iter().filter(|(_,n)|**n<=score).max_by_key(|(_,n)|**n).map(|(id,_)|id.as_str())
    }
    pub(crate) fn covers(&self,body:&Body)->bool{
        body.opening_factors.keys().eq(self.skills.keys()) && self.valid_skills(body)
    }
    pub(crate) fn valid_skills(&self,body:&Body)->bool{
        body.skills.keys().all(|k|self.skills.contains_key(k))
    }
}

impl Body{
    pub(crate) fn starting_body(&self)->Self{
        let mut body=self.clone();
        body.opening_factors.clear();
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

    pub fn score(&self,c:&County,name:&str,minute:i64,anchor:Option<&[i64]>)->(i64,Option<i64>){
        self.score_with_factor(c,name,minute,c.parameters.motion[&self.species].factor(self,anchor,name,c.scale))
    }

    pub(crate) fn score_with_factor(&self,c:&County,name:&str,minute:i64,factor:Option<i64>)->(i64,Option<i64>){
        let rule=&c.learning.skills[name];
        let base=rule.transfer.iter().fold(self.rusted(c,name,minute),|best,(other,fraction)|
            best.max(ratio(self.rusted(c,other,minute),*fraction,c.scale)));
        let [lo,hi]=c.learning.bounds;
        let quantize=|x:i64|x.clamp(lo,hi)/c.learning.quantum*c.learning.quantum;
        (quantize(base),factor.map(|k|quantize(ratio(base,k,c.scale))))
    }

    #[cfg(test)]
    pub(crate) fn score_reference(&self,c:&County,name:&str,minute:i64,anchor:Option<&[i64]>)->(i64,Option<i64>){
        let rule=&c.learning.skills[name];
        let base=rule.transfer.iter().fold(self.rusted(c,name,minute),|best,(other,fraction)|
            best.max(ratio(self.rusted(c,other,minute),*fraction,c.scale)));
        let [lo,hi]=c.learning.bounds;
        let quantize=|x:i64|x.clamp(lo,hi)/c.learning.quantum*c.learning.quantum;
        let factor=c.parameters.motion[&self.species].factor(self,anchor,name,c.scale);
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
