//! 只统计真实开工和成功过账。既不写进存档也不交给决策器。
#[derive(Default, serde::Serialize)]
pub struct Counts {
    pub work:u64,
    pub worn:u64,
    pub broken:u64,
    pub spilled:u64,
    pub take_vessel:u64,
    pub take_solid:u64,
    pub take_posted:u64,
    pub craft_posted:u64,
    pub craft:u64,
    pub post:u64,
    pub counter:u64,
    pub accept:u64,
    pub expired:u64,
    pub renew:u64,
    pub away:u64,
    pub cancelled:u64,
    pub decisions:u64,
    pub at_market:u64,
    pub with_orders:u64,
    pub with_job:u64,
    pub woke_early:u64,
    pub alarm:u64,
    pub heard:u64,
    pub due:u64,
    pub idle:u64,
    pub walk:u64,
    pub sleep:u64,
    pub stow:u64,
    pub ingest:u64,
    pub ingest_stock:u64,
    pub local_rows:u64,
    pub county_rows:u64,
    pub routes:u64,
    pub peak_open:usize,
    #[serde(skip)]
    pub trace:Option<Vec<serde_json::Value>>,
    #[serde(skip)]
    pub focus:std::collections::BTreeSet<String>,
}

impl crate::game::Game {
    pub fn count_choice(&mut self,c:&crate::data::County,id:&str,seq:u64){
        use crate::game::Action;
        let a=&self.actors[id];
        let m=&mut self.metrics;
        m.decisions+=1;
        m.at_market+=u64::from(a.recall.market==Some(a.location));
        m.with_orders+=u64::from(a.recall.orders.iter().any(|(_,_,t)|t.fresh(&c.parameters,self.minute)));
        m.with_job+=u64::from(a.recall.job.is_some());
        let op=match a.activity.as_ref().map(|act|&act.action){
            Some(Action::Work{..})=>"take",
            Some(Action::Craft{..})=>"craft",
            Some(Action::Walk{..})=>{m.walk+=1;"walk"}
            Some(Action::Sleep)=>{m.sleep+=1;"sleep"}
            Some(Action::Ingest{from:crate::ledger::Source::Field(..),..})=>{m.ingest_stock+=1;"ingest.stock"}
            Some(Action::Ingest{..})=>{m.ingest+=1;"ingest"}
            Some(Action::Stow{..})=>{m.stow+=1;"stow"}
            Some(_)=>"other",
            None=>{m.idle+=1;"idle"}
        };
        if let Some(log)=&mut m.trace{
            let orders:Vec<_>=a.recall.orders.iter().filter(|(_,_,t)|t.fresh(&c.parameters,self.minute))
                .map(|(g,_,_)|c.products.name(*g)).collect();
            log.push(serde_json::json!([self.minute,id,a.site,op,a.activity.as_ref().map(|x|x.due).or(a.wake),self.offer_seq-seq,orders]));
        }
    }
}
