//! 个体体重、基础生理需求和供给量共用世界表导出的定点输入。
//! 年龄改变时只读当刻的身体，不在相邻决策之间补写亏空。
use crate::body::{Body,UNIT,curve,ratio};
use serde::Deserialize;

#[derive(Deserialize)]
enum Formula{
    Const(i64),Base,Mass,Fat,
    Mul(Box<[Formula;2]>),Div(Box<[Formula;2]>),Add(Box<[Formula;2]>),Sub(Box<[Formula;2]>),
}
impl Formula{
    fn value(&self,scale:i64,base:i64,mass:i64,fat:i64)->i64{
        let eval=|f:&Self|f.value(scale,base,mass,fat);
        match self{
            Self::Const(n)=>*n,Self::Base=>base,Self::Mass=>mass,Self::Fat=>fat,
            Self::Mul(p)=>ratio(eval(&p[0]),eval(&p[1]),scale),
            Self::Div(p)=>ratio(eval(&p[0]),scale,eval(&p[1])),
            Self::Add(p)=>eval(&p[0])+eval(&p[1]),
            Self::Sub(p)=>eval(&p[0])-eval(&p[1]),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all="lowercase")]
enum Rate{Food,Water,Salt,Sleep}
#[derive(Deserialize)]
struct Course{
    id:String,primary:bool,rate:Rate,ratio:i64,asleep:i64,formula:Formula,
}
#[derive(Deserialize)]
pub struct Profile{
    pub id:String,birth:i64,adult:i64,fat:i64,maturity:[i64;2],lifespan:[i64;2],
    carry:[i64;2],grown:i64,mult:i64,sleep:i64,needs:Vec<usize>,
}
#[derive(Deserialize)]
pub struct Growth{
    #[serde(default)] pub avatars:Vec<Profile>,
    pub people:Vec<Profile>,curve:Vec<[i64;2]>,stages:Vec<[i64;4]>,
    carry:Vec<[i64;2]>,food:Vec<[i64;2]>,water:Vec<[i64;2]>,salt:Vec<[i64;2]>,needs:Vec<Course>,
}

impl Growth{
    pub fn apply(&self,b:&mut Body,minute:i64,prior:Option<i64>,scale:i64){
        if let Some((mass,capacity,stomach))=self.rates(b.profile,minute,prior,scale,|idx,id,reserve,rates,_|{
            let n=&mut b.needs[idx];
            assert_eq!(id,n.id);
            n.reserve=reserve;
            if let Some((awake,asleep))=rates{n.awake=awake;n.asleep=asleep;}
        }){
            b.mass=mass;
            b.capacity=capacity;
            if let Some(n)=stomach{b.stomach=n;}
        }
    }

    pub fn rates(&self,profile:Option<usize>,minute:i64,prior:Option<i64>,scale:i64,
        mut write:impl FnMut(usize,&str,i64,Option<(i64,i64)>,i64))->Option<(i64,i64,Option<i64>)>{
        let p=self.people.get(profile?)?;
        let age=minute-p.birth;
        let relative=|[n,d]:[i64;2]|ratio(age,n,d);
        let maturity=relative(p.maturity);
        let life=relative(p.lifespan);
        let stage=self.stages.iter().rev().find(|s|s[0]<=maturity&&s[1]<=life).expect("age stage");
        if let Some(then)=prior{
            let old=|[n,d]:[i64;2]|ratio(then-p.birth,n,d);
            let m=old(p.maturity);
            if (m==maturity||m>=self.curve.last().unwrap()[0].max(scale))&&m>=stage[0]&&old(p.lifespan)>=stage[1]{return None;}
        }
        let mul=|a,b|ratio(a,b,scale);
        let mass=mul(p.adult,curve(&self.curve,maturity));
        let capacity=p.carry.iter().fold(curve(&self.carry,mass),|n,&f|mul(n,f));
        let fine=UNIT/scale;

        let daily=|v:&[[i64;2]]|mul(curve(v,mass),p.mult);
        let fat=mul(mass,p.fat);
        for (idx,&i) in p.needs.iter().enumerate(){
            let spec=&self.needs[i];
            let base=match spec.rate{
                Rate::Food=>mul(daily(&self.food),stage[2]),
                Rate::Water=>daily(&self.water),
                Rate::Salt=>mul(daily(&self.salt),stage[2]),
                Rate::Sleep=>if p.mult>0{mul(p.sleep,stage[3])}else{0},
            };
            let amount=ratio(base*fine,spec.ratio,UNIT);
            let days=spec.formula.value(scale,amount/fine,mass,fat);
            let reserve=ratio(amount,days,scale);
            write(idx,&spec.id,reserve,spec.primary.then(||(ratio(amount,UNIT,reserve),ratio(amount-spec.asleep,UNIT,reserve))),base*fine);
        }
        Some((mass,capacity,(maturity>=scale).then_some(p.grown)))
    }
}
