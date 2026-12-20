//! 账本以可取件数记存量，生长曲线以原始存量单位计算。多个取用点共享一个地块。
use super::Game;
use crate::{body::Table,data::{County,Source},day0::{Day0,rule},ledger::{Refusal,UNKNOWN}};
use serde::{Deserialize,Serialize};
use serde_json::Value;

#[derive(Deserialize)]
pub struct Rules {
    flow:Value,
    tick:i64,
    plots:Table<Plot>,
}

#[derive(Deserialize)]
struct Plot {
    kind:String,
    stock:String,
    ratio:i64,
    cap:i64,
    daily:Table<i64>,
    crop:Option<Crop>,
    scale:Option<i64>,
    initial:Progress,
}

#[derive(Deserialize)]
struct Crop { floor:i64, ripe:i64 }

#[derive(Clone,Copy,Deserialize,Serialize,PartialEq)]
#[serde(rename_all="lowercase")]
enum Stage { Dormant, Growing, Ripe }

#[derive(Clone,Deserialize,Serialize,PartialEq)]
#[serde(untagged,deny_unknown_fields)]
enum Progress {
    Wild { rem:String },
    Crop { stage:Stage, milli:i64 },
}

#[derive(Default,Serialize,Deserialize,PartialEq)]
#[serde(deny_unknown_fields)]
pub(super) struct Fields {
    day:i64,
    plots:Table<Progress>,
}

impl Rules {
    pub(super) fn open(&self,c:&County)->Fields{
        Fields{day:c.at/c.day,plots:self.plots.iter().map(|(u,p)|(u.clone(),p.initial.clone())).collect()}
    }

    pub(crate) fn validate(&self,c:&County,day:&Day0)->Result<(),Box<dyn std::error::Error>>{
        let growth=|key:&str|rule(&day.rules,"growth",key);
        if self.tick!=c.day || growth("tickMinutes")?!=self.tick || growth("flow")?!=&self.flow
            || self.flow["source"].as_str().is_none_or(str::is_empty){
            return Err("invalid growth cadence or source".into());
        }
        let wild=growth("wild")?;
        let crop=growth("crop")?;
        let mut units=std::collections::BTreeSet::new();
        for src in c.sources.values().flatten(){
            let field=crop["kind"]==src.kind;
            if !field&&wild.get(&src.kind).is_none(){continue;}
            let u=&src.unit;
            let p=self.plots.get(u).ok_or("missing growth plot")?;
            let opening=src.qty.parse::<i64>()?;
            if p.stock!=src.stock||p.kind!=src.kind||p.cap<0||p.ratio<=0
                ||p.cap.checked_mul(p.ratio).is_none_or(|n|n<opening)
                ||p.crop.is_some()!=field||p.scale.is_some()==field
                ||p.scale.is_some_and(|n|n<=0||p.cap==0||p.daily.values().any(|&x|x>n))
                ||p.crop.as_ref().is_some_and(|k|k.floor<0||k.ripe<=0)
                ||p.daily.values().any(|&n|n<0)||!p.valid(&p.initial)
                ||serde_json::to_value(&p.initial)?!=day.initial.state["growth"][u]{
                return Err(format!("invalid growth plot {u}").into());
            }
            if !p.daily.is_empty(){
                let scheme=c.places[u].scheme.as_deref().ok_or("missing growth climate")?;
                if c.season(u,0).is_none()||c.seasons.iter().any(|(k,v)|v["scheme"]==scheme&&!p.daily.contains_key(k)){
                    return Err(format!("missing season for {u}").into());
                }
            }else if c.season(u,0).is_some(){return Err(format!("missing daily growth {u}").into());}
            units.insert(u);
        }
        if units.len()!=self.plots.len(){return Err("unbound growth plots".into());}
        Ok(())
    }

    pub(crate) fn source(&self)->&str{self.flow["source"].as_str().expect("growth source")}

    pub(crate) fn capacity(&self,src:&Source)->Option<i128>{
        match self.plots.get(&src.unit).filter(|p|p.stock==src.stock){
            Some(p)=>Some(p.cap as i128*p.ratio as i128),
            None=>src.qty.parse().ok(),
        }
    }

    pub(crate) fn credit_stock(&self,unit:&str,qty:i128)->Option<&str>{
        let p=self.plots.get(unit)?;
        (qty>0&&qty%p.ratio as i128==0).then_some(&p.stock)
    }
}

impl Plot {
    fn valid(&self,state:&Progress)->bool{
        match (state,&self.crop,self.scale){
            (Progress::Wild{rem},None,Some(scale))=>rem.parse::<i128>().is_ok_and(|r|
                (0..self.cap as i128*scale as i128).contains(&r)&&r.to_string()==*rem),
            (Progress::Crop{stage,milli},Some(k),None)=>match stage{
                Stage::Dormant=>*milli==0,
                Stage::Growing=>(0..k.ripe).contains(milli),
                Stage::Ripe=>*milli>=k.ripe&&*milli-k.ripe<self.daily.values().copied().max().unwrap_or(0),
            },
            _=>false,
        }
    }

    fn advance(&self,state:&mut Progress,today:i64,pieces:i128)->Option<i128>{
        // JS 的可取件数 = 账户余额 × 换算比 − 已取零头。向上除才能还原账户余额。
        let ratio=self.ratio as i128;
        let balance=(pieces+ratio-1)/ratio;
        let gap=self.cap as i128-balance;
        let units=match state{
            Progress::Wild{rem}=>{
                if balance==0||gap==0{return Some(0);}
                let den=self.cap as i128*self.scale? as i128;
                let total=(balance*gap).checked_mul(today as i128)?.checked_add(rem.parse().ok()?)?;
                *rem=(total%den).to_string();
                total/den
            }
            Progress::Crop{stage,milli}=>{
                let k=self.crop.as_ref()?;
                if *stage==Stage::Ripe{
                    if today<k.floor{*stage=Stage::Dormant;*milli=0;}
                    return Some(0);
                }
                if today<k.floor{return Some(0);}
                *milli=milli.checked_add(today)?;
                *stage=if *milli>=k.ripe{Stage::Ripe}else{Stage::Growing};
                if *stage==Stage::Ripe{gap}else{0}
            }
        };
        (units>=0&&units<=gap).then_some(units*ratio)
    }
}

impl Game {
    pub(crate) fn grow_fields(&mut self,c:&County)->Result<(),Refusal>{
        let day=self.minute/c.day;
        if day!=self.fields.day+1||self.minute%c.day!=0{return Err(UNKNOWN);}
        let mut next=self.fields.plots.clone();
        let mut credits=Vec::new();
        for (unit,p) in &c.regrowth.plots{
            if p.daily.is_empty(){continue;}
            let (season,_)=c.season(unit,day-1).ok_or(UNKNOWN)?;
            let balance=self.ledger.reserves()[unit][&p.stock];
            let qty=p.advance(next.get_mut(unit).ok_or(UNKNOWN)?,p.daily[season],balance).ok_or(UNKNOWN)?;
            if qty>0{credits.push((unit.as_str(),qty));}
        }
        self.ledger.credit_growth(c,&credits)?;
        self.fields=Fields{day,plots:next};
        Ok(())
    }

    pub(super) fn verify_fields(&self,c:&County)->Result<(),String>{
        if self.actors.is_empty(){
            return if self.fields==Fields::default(){Ok(())}else{Err("growth before genesis".into())};
        }
        let fields=&self.fields;
        if fields.day!=self.minute/c.day||fields.day<c.at/c.day||fields.plots.len()!=c.regrowth.plots.len(){
            return Err("growth day or coverage".into());
        }
        for (unit,p) in &c.regrowth.plots{
            let state=fields.plots.get(unit).ok_or("missing growth state")?;
            if !p.valid(state)||((fields.day==c.at/c.day||p.daily.is_empty())&&state!=&p.initial){
                return Err(format!("invalid growth state {unit}"));
            }
        }
        Ok(())
    }
}
