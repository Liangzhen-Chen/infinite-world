use super::*;
use serde_json::json;
use std::collections::{BTreeMap,BTreeSet};
use std::cell::RefCell;

#[derive(Default)]
struct Audit{
    places:BTreeSet<String>,kinds:BTreeMap<String,String>,
    counts:BTreeMap<String,u64>, first:BTreeSet<String>,
}
thread_local!{static AUDIT:RefCell<Option<Audit>>=const{RefCell::new(None)};}
pub(crate) fn news(c:&County,from:crate::index::Person,to:crate::index::Person,key:crate::index::Tap,value:i128,minute:i64,now:i64){
    AUDIT.with_borrow_mut(|slot|{
        let Some(a)=slot else{return};
        let (place,_)=c.geo.source(key);
        if value<=0||!a.places.contains(place){return;}
        let k=format!("news/{}",now/c.day);
        *a.counts.entry(k.clone()).or_default()+=1;
        if a.first.insert(k){println!("NEWS {}",json!([now,from,to,place,value,minute]));}
    });
}

pub(super) fn watch(g:&Game,c:&County,id:&str,b:&Belief<'_>,step:&Option<agreements::Step>){
    if g.minute<115*c.day{return;}
    AUDIT.with_borrow_mut(|slot|{
        let Some(a)=slot else{return};
        let Some(kind)=a.kinds.get(id) else{return};
        let market=b.recall.market==Some(b.location);
        let site=if market{"market"}else if b.residence==Some(b.view.site){"home"}else{"other"};
        let mut facts=vec![];
        let mut tag="unknown";
        for f in &b.recall.stock{
            let (p,r)=c.geo.source(f.key);
            if !a.places.contains(p){continue;}
            let daily=b.needed_share(c.products.id[&r.product]);
            let cap=b.unslowed(&r.product,f.value);
            let fresh=f.time.fresh(&c.parameters,g.minute);
            let reason=if f.value==0{"empty"}else if !fresh{"stale"}else if b.view.here.iter().any(|x|x.point==p){"here"}
                else if daily<=0{"full"}else if cap<2{"heavy"}else if f.value<=cap{"little"}else{"possible"};
            if tag!="possible"{tag=reason;}
            facts.push(json!([p,f.value,f.time,fresh,daily,cap,reason]));
        }
        let op=match step{Some(agreements::Step::Commit(op,_))=>*op,Some(_)=>"task",None=>"none"};
        let d=g.minute/c.day;
        let key=format!("{kind}/{site}/{tag}/{op}");
        *a.counts.entry(key.clone()).or_default()+=1;
        if (d==118||tag=="possible"||op=="obligation.post")&&a.first.insert(format!("{d}/{key}")){
            let stock:Vec<_>=b.pantry.iter().map(|(k,n)|(b.products.name(*k),n)).collect();
            let needs:Vec<_>=b.view.body.needs.iter().map(|n|(&n.id,n.awake,n.severity,n.reserve)).collect();
            println!("CHOICE {}",json!([g.minute,id,key,b.view.site,facts,stock,needs,b.recall.buffer,b.recall.job,b.recall.orders,b.recall.market.map(|m|c.geo.name(m)),g.actors()[id].activity().is_some()]));
        }
    });
}

#[test]
fn sample_actual_decisions(){
    let raw:serde_json::Value=serde_json::from_slice(&std::fs::read("target/day0/state.json").unwrap()).unwrap();
    let mut a=Audit::default();
    a.places.extend(raw["county"]["regrowth"]["plots"].as_object().unwrap().keys().cloned());
    for (id,row) in raw["county"]["residents"].as_object().unwrap(){a.kinds.insert(id.clone(),row["settlement"].as_str().unwrap().to_owned());}
    let (c,mut g)=super::property::opening();
    println!("WITNESS {} {:?}",c.parameters.stability,a.places);
    for i in g.actors().ids(){
        println!("WITNESS-ID {} {}",i.0,g.actors().name(i));
    }
    AUDIT.set(Some(a));
    for _ in 1..=140{
        g.advance(&c,g.minute+c.day,None).unwrap();
    }
    g.verify_invariants(&c).unwrap();
    println!("DECISIONS {}",json!(AUDIT.take().unwrap().counts));
}
