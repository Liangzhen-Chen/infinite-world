//! 单测与南京可选分段计时。普通进程不读墙钟，计时不进入决策或存档。
use std::{cell::RefCell,time::{Instant,Duration}};

#[derive(Copy,Clone,Debug)]
pub enum Phase{Tick,Order,Settlement,Projection,Agreements,LocalChoice,Travel,FullChoice,Start,Memory,
    Perception,Household,Equipment,Draws,Quotes,Packing,Itinerary,Skills,Arrival,Storage,Observation,Welcome}
use Phase::*;
const PARTS:[Phase;22]=[Tick,Order,Settlement,Projection,Agreements,LocalChoice,Travel,FullChoice,Start,Memory,
    Perception,Household,Equipment,Draws,Quotes,Packing,Itinerary,Skills,Arrival,Storage,Observation,Welcome];

thread_local!{
    static ON:std::cell::Cell<bool>=const {std::cell::Cell::new(cfg!(test))};
    static TOTALS:RefCell<Totals>=RefCell::new(Default::default());
}

// 各阶段的次数与耗时。
pub type Totals=[(u64,Duration);PARTS.len()];
// 工作线程各记各的，收工时取走，并进主线程那一份。
pub fn is_on()->bool{ON.get()}
pub fn set_on(on:bool){ON.set(on);}
pub fn drain_local()->Totals{TOTALS.take()}
pub fn merge_totals(more:&Totals){
    TOTALS.with_borrow_mut(|rows|for ((n,t),(m,u)) in rows.iter_mut().zip(more){*n+=m;*t+=*u;});
}

pub struct Span(Phase,Instant);
impl Phase{
    pub fn start(self)->Option<Span>{ON.get().then(||Span(self,Instant::now()))}
}
impl Drop for Span{
    fn drop(&mut self){
        let elapsed=self.1.elapsed();
        TOTALS.with(|rows|{
            let mut rows=rows.borrow_mut();
            let (n,t)=&mut rows[self.0 as usize];
            *n+=1;
            *t+=elapsed;
        });
    }
}
pub fn begin(enabled:bool)->Option<Instant>{
    ON.set(enabled||cfg!(test));
    enabled.then(||{
        TOTALS.with(|r|*r.borrow_mut()=Default::default());
        Instant::now()
    })
}
pub fn finish(start:Option<Instant>)->Option<serde_json::Value>{
    let total=start?.elapsed();
    let mut accounted=Duration::ZERO;
    let mut parts=serde_json::Map::new();
    let mut details=serde_json::Map::new();
    let mut settlement=serde_json::Map::new();
    let pct=|d:Duration|100.0*d.as_secs_f64()/total.as_secs_f64();
    TOTALS.with(|rows|{
        for phase in PARTS{
            let (calls,t)=rows.borrow()[phase as usize];
            let nested=phase as usize>=Perception as usize;
            if !nested{accounted+=t;}
            let mean_us=t.as_secs_f64()*1e6/calls.max(1) as f64;
            let table=if phase as usize>=Arrival as usize{&mut settlement}else if nested{&mut details}else{&mut parts};
            table.insert(format!("{phase:?}"),serde_json::json!({"calls":calls,"us":t.as_micros(),"meanUs":mean_us,"pct":pct(t)}));
        }
    });
    ON.set(cfg!(test));
    Some(serde_json::json!({"totalUs":total.as_micros(),"otherPct":pct(total.saturating_sub(accounted)),
        "parts":parts,"projectionDetails":details,"settlementDetails":settlement}))
}
#[cfg(test)]
pub fn report(){
    if std::thread::current().name()!=Some("accounting::county_day_accounting"){return;}
    TOTALS.with(|rows|{
        for p in PARTS{
            let (n,t)=rows.borrow()[p as usize];
            println!("PHASE {p:?} count={n} micros={}",t.as_micros());
        }
    });
}
