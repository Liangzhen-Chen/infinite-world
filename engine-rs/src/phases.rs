//! 仅供单测中已有的逐分钟对账轨迹。正式进程不链接计时器，计时不进入任何决策或存档。
use std::{cell::RefCell,time::{Instant,Duration}};

#[derive(Copy,Clone,Debug)]
pub enum Phase{Tick,Order,Settlement,Projection,LocalChoice,Travel,FullChoice,Start}

thread_local!{
    static TOTALS:RefCell<[(u64,Duration);8]>=RefCell::new(Default::default());
}

pub struct Span(Phase,Instant);
impl Phase{
    pub fn start(self)->Span{Span(self,Instant::now())}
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
pub fn report(){
    if std::thread::current().name()!=Some("accounting::county_day_accounting"){return;}
    use Phase::*;
    TOTALS.with(|rows|{
        for p in [Tick,Order,Settlement,Projection,LocalChoice,Travel,FullChoice,Start]{
            let (n,t)=rows.borrow()[p as usize];
            println!("PHASE {p:?} count={n} micros={}",t.as_micros());
        }
    });
}
