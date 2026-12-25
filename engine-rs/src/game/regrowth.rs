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
pub(crate) enum Stage { Dormant, Growing, Ripe }

#[derive(Clone,Deserialize,Serialize,PartialEq)]
#[serde(untagged,deny_unknown_fields)]
pub(crate) enum Progress {
    Wild { rem:String },
    Crop { stage:Stage, milli:i64 },
}

// 开局与存档的样子。运行时日序由世界保管，各地块进度按地块归片。
#[derive(Default,Serialize,Deserialize)]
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

    // 积温与采收无关。用同一日界函数从开局或最近一次确定的休眠点核验。
    // 最多取上一个完整回归年和当年，避免读档耗时随世界年龄增长。
    fn calendar(&self,c:&County,unit:&str,end:i64,state:&Progress,credit:i128)->Option<()>{
        let start=c.at/c.day;
        if self.daily.is_empty()||end==start{return (*state==self.initial&&credit==0).then_some(());}
        let cap=i128::from(self.cap)*i128::from(self.ratio);
        let elapsed=i128::from(end-start);
        if credit<0||credit>elapsed*cap{return None;}
        let Some(k)=&self.crop else{return Some(())};
        let year=&c.parameters.year;
        let period=(year["num"].as_i64().filter(|&n|n>0)?-1)/year["den"].as_i64().filter(|&n|n>0)?+1;
        let from=start.max(end-period.checked_mul(2)?);
        let dormant=Progress::Crop{stage:Stage::Dormant,milli:0};
        let mut known=from==start;
        let mut check=if known{self.initial.clone()}else{dormant.clone()};
        let mut maximum=cap*i128::from(from-start);
        for day in from..end{
            let today=self.daily[c.season(unit,day)?.0];
            if !known{
                // 连续暖期足以使任何初值成熟，其后第一天低温一定休眠。
                if today<k.floor{
                    known=matches!(check,Progress::Crop{stage:Stage::Ripe,..});
                    check=dormant.clone();
                }
                maximum+=cap;
            }
            let possible=self.advance(&mut check,today,0)?;
            if known{maximum+=possible;}
        }
        if known&&check!=*state||credit>maximum{return None;}
        if from==start&&maximum>0{
            let src=c.geo.stock_source(unit,&self.stock)?;
            let opening=src.qty.parse::<i128>().ok()?;
            let ratio=i128::from(self.ratio);
            if credit<cap-((opening+ratio-1)/ratio)*ratio{return None;}
        }
        Some(())
    }

    fn advance(&self,state:&mut Progress,today:i64,pieces:i128)->Option<i128>{
        // 可取件数 = 账户余额 × 换算比 − 已取零头。向上除才能还原账户余额。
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
    // 地块按规范名升序合并，与分片无关。
    pub(super) fn fields(&self)->Fields{
        Fields{day:self.fields_day,plots:self.shards.iter().flat_map(|s|s.fields()).map(|(unit,state)|(unit.clone(),state.clone())).collect()}
    }
    pub(super) fn plant_fields(&mut self,fields:Fields){
        self.fields_day=fields.day;
        for (unit,state) in fields.plots{
            let s=self.shards.map().of(&unit);
            self.shards.at_mut(s).plant(unit,state);
        }
    }
    fn field_mut(&mut self,unit:&str)->Option<&mut Progress>{
        let s=self.shards.map().of(unit);
        self.shards.at_mut(s).field_mut(unit)
    }

    pub(crate) fn grow_fields(&mut self,c:&County)->Result<(),Refusal>{
        let day=self.minute/c.day;
        if day!=self.fields_day+1||self.minute%c.day!=0{return Err(UNKNOWN);}
        // 地块原地推进。任何一块推进失败或入账被拒，都倒序还原，整日不留半截进度。
        let mut undo=Vec::new();
        let result=self.advance_plots(c,day,&mut undo);
        if result.is_err(){
            for (unit,state) in undo.into_iter().rev(){*self.field_mut(unit).expect("advanced plot")=state;}
        }else{self.fields_day=day;}
        result
    }

    fn advance_plots<'c>(&mut self,c:&'c County,day:i64,undo:&mut Vec<(&'c str,Progress)>)->Result<(),Refusal>{
        let mut credits=Vec::new();
        let mut refilled=Vec::new();
        for (unit,p) in &c.regrowth.plots{
            if p.daily.is_empty(){continue;}
            let (season,_)=c.season(unit,day-1).ok_or(UNKNOWN)?;
            let balance=self.ledger.reserves()[unit][&p.stock];
            let state=self.field_mut(unit).ok_or(UNKNOWN)?;
            undo.push((unit,state.clone()));
            let qty=p.advance(state,p.daily[season],balance).ok_or(UNKNOWN)?;
            if qty>0{
                credits.push((unit.as_str(),qty));
                if balance==0{refilled.push(unit.as_str());}
            }
        }
        self.ledger.credit_growth(c,&credits)?;
        self.notice_refill(c,&refilled);
        Ok(())
    }

    // 地块由空转为有货。本地居民此刻就在本聚落的，看得见，记下新存量；
    // 不在的只忘掉“那里是空的”这条旧见闻，不凭空知道新存量。外地人照旧凭各自见闻。
    fn notice_refill(&mut self,c:&County,units:&[&str]){
        if units.is_empty(){return;}
        let now=self.minute;
        let taps:Vec<_>=c.geo.sources.iter().enumerate().filter(|(_,(_,row))|units.contains(&row.unit.as_str()))
            .filter_map(|(k,(site,row))|Some((crate::index::Tap(k),c.geo.town[site.0]?,self.ledger.reserves()[&row.unit][&row.stock]))).collect();
        for i in self.actors.ids(){
            let a=&self.actors[i];
            let Some(home)=a.home.as_ref().and_then(|h|c.geo.by_name.get(h)).and_then(|s|c.geo.town[s.0]) else{continue};
            let present=c.geo.town[a.location().0]==Some(home);
            for &(tap,_,qty) in taps.iter().filter(|x|x.1==home){
                let book=&mut self.actors[i].recall.stock;
                if present{crate::memory::witness(book,tap,qty,now,&c.parameters,false);}
                else if let Ok(k)=book.binary_search_by_key(&tap,|f|f.key){
                    if book[k].value==0{book.remove(k);}
                }
            }
        }
    }

    pub(super) fn verify_fields(&self,c:&County)->Result<(),String>{
        let plots=self.shards.iter().map(|s|s.fields().len()).sum::<usize>();
        if self.actors.is_empty(){
            return if self.fields_day==0&&plots==0{Ok(())}else{Err("growth before genesis".into())};
        }
        let day=self.fields_day;
        if day!=self.minute/c.day||day<c.at/c.day||plots!=c.regrowth.plots.len(){
            return Err("growth day or coverage".into());
        }
        for (unit,p) in &c.regrowth.plots{
            let state=self.shards.at(self.shards.map().of(unit)).fields().get(unit).ok_or("missing growth state")?;
            if !p.valid(state)||p.calendar(c,unit,day,state,self.ledger.credited(c,unit)).is_none(){
                return Err(format!("invalid growth state {unit}"));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod harvest_030b;

#[cfg(test)]
mod tests{
    use super::*;
    use crate::ledger::{Leg,Source as From};
    use std::path::Path;

    fn year(c:&County)->i64{
        let v=&c.parameters.year;
        (v["num"].as_i64().unwrap()-1)/v["den"].as_i64().unwrap()+1
    }
    impl Rules{
        pub(crate) fn first_harvest(&self,c:&County)->(&str,i64){
            let (unit,p)=self.plots.iter().find(|(_,p)|p.crop.is_some()&&p.cap>0).unwrap();
            let crop=p.crop.as_ref().unwrap();
            let mut sum=0;
            for day in 0..2*year(c){
                let n=p.daily[c.season(unit,day).unwrap().0];
                if n>=crop.floor{sum+=n;}
                if sum>=crop.ripe{return (unit,day+1);}
            }
            panic!("no mature crop");
        }
    }

    #[test]
    fn failed_day_restores_every_plot(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        let (forest,wild)=c.regrowth.plots.iter().find(|(_,p)|p.crop.is_none()&&p.cap>2).unwrap();
        let (forest,stock,taken)=(forest.clone(),wild.stock.clone(),i128::from(wild.cap/2*wild.ratio));
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let product=c.geo.stock_source(&forest,&stock).unwrap().product.clone();
        g.post(&c,&[Leg{from:From::Field(forest,stock),resource:product,qty:taken,to:None}]).unwrap();
        // 来源索引清空后，任何一笔生长入账都会被拒，此时各地块都已推进过。
        let geo=std::mem::take(&mut c.geo);
        let failed=(0..year(&c)).any(|_|{
            g.minute+=c.day;
            let fields=serde_json::to_vec(&g.fields()).unwrap();
            let ledger=serde_json::to_vec(&g.ledger).unwrap();
            let result=g.grow_fields(&c);
            let same=serde_json::to_vec(&g.fields()).unwrap()==fields;
            if result.is_ok(){assert!(!same);return false;}
            assert_eq!(result,Err(UNKNOWN));
            assert!(same&&serde_json::to_vec(&g.ledger).unwrap()==ledger);
            true
        });
        assert!(failed,"no growth credit within a year");
        c.geo=geo;
        // 同一日界重试仍能完整推进。再次推进时末块缺进度，前面各块同样要还原。
        g.grow_fields(&c).unwrap();
        g.minute+=c.day;
        let last=c.regrowth.plots.iter().rfind(|(_,p)|!p.daily.is_empty()).unwrap().0;
        let home=g.shards.map().of(last);g.shards.at_mut(home).uproot(last).unwrap();
        let fields=serde_json::to_vec(&g.fields()).unwrap();
        assert_eq!(g.grow_fields(&c),Err(UNKNOWN));
        assert!(serde_json::to_vec(&g.fields()).unwrap()==fields);
    }

    #[test]
    fn daily_ledger_including_dormancy_depletion_and_partial_harvest(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let (field,_)=c.regrowth.first_harvest(&c);
        let (forest,wild)=c.regrowth.plots.iter().find(|(_,p)|p.crop.is_none()&&p.cap>2).unwrap();
        let positive=*wild.daily.values().filter(|&&n|n>0).min().unwrap();
        let slow=(wild.cap*wild.scale.unwrap()-1)/((wild.cap-1)*positive)+1;
        let mut replenished=0;
        for (u,qty,years) in [(field,0,2),(forest,wild.cap/2*wild.ratio+1,3),(forest,wild.cap*wild.ratio,3),(forest,wild.ratio,slow)]{
            let mut g=Game::new(&c);
            g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
            let original=g.ledger.opening_totals(&c).unwrap();
            let p=&c.regrowth.plots[u];
            let src=c.sources.values().flatten().find(|s|s.unit==u&&s.stock==p.stock).unwrap();
            let take=|g:&mut Game,qty:i64|{
                if qty>0{
                    g.post(&c,&[Leg{from:From::Field(u.into(),p.stock.clone()),resource:src.product.clone(),
                        qty:qty as i128,to:None}]).unwrap();
                }
            };
            take(&mut g,qty);
            let mut previous=g.ledger.reserves()[u][&p.stock];
            let mut expected=previous;
            let mut progress=p.initial.clone();
            let mut mature=0;
            for index in 0..years*year(&c){
                let n=p.daily[c.season(u,index).unwrap().0];
                let ratio=i128::from(p.ratio);
                let missing=(i128::from(p.cap)*ratio-expected)/ratio;
                let mut harvest=0;
                match &mut progress{
                    Progress::Wild{rem}=>{
                        let denom=i128::from(p.cap)*i128::from(p.scale.unwrap());
                        let total=rem.parse::<i128>().unwrap()+missing*(i128::from(p.cap)-missing)*i128::from(n);
                        expected+=total/denom*ratio;
                        *rem=(total%denom).to_string();
                    }
                    Progress::Crop{stage,milli}=>{
                        let crop=p.crop.as_ref().unwrap();
                        if *stage==Stage::Ripe{
                            if n<crop.floor{*stage=Stage::Dormant;*milli=0;}
                        }else if n>=crop.floor{
                            *milli+=n;
                            *stage=Stage::Growing;
                            if *milli>=crop.ripe{
                                *stage=Stage::Ripe;
                                expected+=missing*ratio;
                                mature+=1;
                                if mature==1{harvest=(p.ratio+1).min(expected as i64);}
                            }
                        }
                    }
                }
                g.minute=(index+1)*c.day;
                g.grow_fields(&c).unwrap();
                let balance=g.ledger.reserves()[u][&p.stock];
                assert_eq!(balance,expected,"{u} day {}",index+1);
                assert_eq!(serde_json::to_value(&g.fields().plots[u]).unwrap(),serde_json::to_value(&progress).unwrap(),"{u} day {}",index+1);
                expected-=i128::from(harvest);
                if balance>previous{
                    if p.crop.is_none(){replenished+=1;}
                    println!("GROWTH {u} day={} credit={} balance={balance}",index+1,balance-previous);
                    assert_eq!(original,g.ledger.opening_totals(&c).unwrap());
                    assert!(g.grow_fields(&c).is_err());
                    let bytes=serde_json::to_vec(&g).unwrap();
                    g=serde_json::from_slice(&bytes).unwrap();
                    g.restore_indexes(&c).unwrap();
                    g.verify_invariants(&c).unwrap();
                    assert_eq!(serde_json::to_vec(&g).unwrap(),bytes);
                }
                take(&mut g,harvest);
                previous=balance-i128::from(harvest);
                // 一个单位补足即完成观测。按最小日增量估出的年数仅作失败上界。
                if p.crop.is_none()&&qty==p.ratio&&previous==i128::from(p.cap)*ratio{break;}
            }
            let cap=i128::from(p.cap)*i128::from(p.ratio);
            if p.crop.is_some(){assert_eq!(mature,2);}
            else if i128::from(qty)==cap{assert_eq!(previous,0);}
            else if qty==p.ratio{assert_eq!(previous,cap);}
            else{assert!(previous>cap-i128::from(qty));}
            assert_eq!(original,g.ledger.opening_totals(&c).unwrap());
        }
        assert!(replenished>0);
    }
}
