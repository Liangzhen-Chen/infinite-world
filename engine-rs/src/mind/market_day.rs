//! 真实开局到第一次开集。按表和实际活动筛选交货见证人、跨聚落出行者。
use super::*;
use crate::{data::Direction,day0::{Day0,rule}};
use std::{collections::BTreeSet,path::Path};

#[test]
fn delivery_reopens_local_memory_and_market_has_a_separate_route(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let r=g.act(&c,opening,&serde_json::json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(r["result"],"ok");
    let empty=&rule(&day.rules,"body","stomach").unwrap()["emptying"];
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let mut cleared=BTreeSet::new();
    let mut early=0;
    while g.minute<open{
        let at=(*g.due().keys().next().unwrap()).max(g.minute+1).min(open);
        let mut witnesses=vec![];
        let mut eating=vec![];
        for &giver in g.due().get(&at).into_iter().flatten(){
            let actor=&g.actors()[giver];
            let Some(activity)=actor.activity().as_ref().filter(|x|x.due==at) else{continue};
            if matches!(activity.action,Action::Ingest{..}){eating.push(giver);}
            let Action::Stow{direction:Direction::Put,to:Some(house),..}=&activity.action else{continue};
            for peer in &g.occupants()[actor.site()]{
                let i=g.actors().id(peer);
                let a=&g.actors()[i];
                if i==giver||a.lost||!a.body.household.contains(house)||!a.alarm_time().is_some_and(|m|m>at){continue;}
                for t in a.trials.iter().filter(|t|t.site==actor.location()&&t.stuck.is_some()&&t.seen.fresh(&c.parameters,at)){
                    witnesses.push((i,t.site,t.need,t.won,t.lost,t.seen.minute,t.seen.repeats));
                }
            }
        }
        g.advance(&c,at,None).unwrap();
        for (i,site,need,won,lost,minute,repeats) in witnesses{
            let seen=g.actors()[i].trials.iter().find(|t|t.site==site&&t.need==need).unwrap();
            assert_eq!(seen.stuck,None);
            assert_eq!((seen.won,seen.lost,seen.seen.minute,seen.seen.repeats),(won,lost,minute,repeats));
            cleared.insert((i,site,need));
        }
        for i in eating{
            let a=&g.actors()[i];
            let Some(wake)=a.alarm_time() else{continue};
            let b=&a.body;
            let Some(next)=b.meals.iter().flat_map(|m|empty[&m.matter].as_array().unwrap().iter()
                .map(move |p|m.at+p[0].as_i64().unwrap())).filter(|&x|x>at).min() else{continue};
            if next>=open||b.alarm(c.day,false,true).is_some_and(|dt|at+dt<=next){continue;}
            for t in &a.trials{
                if !cleared.contains(&(i,a.location(),t.need))||t.site!=a.location()||t.stuck.is_some()||
                    !t.seen.fresh(&c.parameters,at){continue;}
                let n=&b.needs[t.need];
                if n.severity<=0||n.severity<n.feel.unwrap_or(0){continue;}
                let Some(&q)=c.items[&t.resource].supply[&b.species].get(&n.id) else{continue};
                if q<=0||b.takes(t.need)<ratio(q,UNIT,n.reserve){continue;}
                assert!(wake<=next,"{} at {at} wake={wake} gastric={next}",g.actors().name(i));
                if wake==next{
                    early+=1;
                    println!("AFTER-HANDOVER {} at={at} wake={wake} gastric={next}",g.actors().name(i));
                }
            }
        }
    }
    assert!(!cleared.is_empty()&&early>0);
    let mut routes=0;
    let mut packed=0;
    let mut walked=0;
    for (id,r) in &c.residents{
        let Some(m)=&r.market else{continue};
        let market=c.geo.by_name[m];
        let a=&g.actors()[id];
        if a.lost||c.geo.town[a.location().0]==c.geo.town[market.0]{continue;}
        let mut b=g.projected(&c,id).unwrap();
        g.routes(&c,id,&mut b);
        if b.view.known.contains(&market){continue;}
        let Ok((minutes,_))=c.walk(a.site(),a.pos(),m,open,b.view.speed) else{continue};
        let trip=b.market_only.as_ref().expect("组织指定的集市不必在公共地标里");
        assert_eq!((trip.place,trip.minutes),(m.as_str(),minutes));
        assert!(!trip.common&&trip.products.is_empty()&&trip.tools.is_empty());
        assert!(!b.trips.iter().any(|t|t.site==market));
        routes+=1;
        if let Some(act)=a.activity().as_ref().filter(|x|x.started==open){
            match &act.action{
                Action::Stow{direction:Direction::Pick,..}=>packed+=1,
                Action::Walk{place,..} if place==m=>{
                    assert_eq!(act.due,open+minutes);
                    walked+=1;
                }
                _=>{}
            }
        }
    }
    println!("MARKET-ROUTE open={open} cross={routes} pick={packed} direct={walked} witnessed={} gastric={early}",cleared.len());
    assert!(routes>0&&packed>0&&walked>0);
}
