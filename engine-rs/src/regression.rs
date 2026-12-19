use crate::{data::County,day0::Day0,game::{Game,Action},ledger::{Source,UNKNOWN}};
use serde_json::{json,Value};
use std::path::Path;

fn opened()->(County,Game,Vec<Value>){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let r=g.act(&c,&opening,&json!({"payload":"act","act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(r["result"],"ok");
    (c,g,opening)
}

#[test]
fn coded_decision_halt_keeps_completed_player_receipt(){
    let (c,mut g,opening)=opened();
    let food=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="ingest")).unwrap();
    let action=json!({"payload":"act","act":food,"slots":{"goods":0},"numbers":{"qty":1}});
    let selection=g.menu(&c,&opening,Some(&c.avatar)).choose(food,&action).unwrap();
    let (_,time)=g.prepare(&c,&c.avatar,c.primitive(food).unwrap(),&selection).unwrap();
    let mut people=c.residents.keys();
    let id=people.next().unwrap();
    let peer=people.next().unwrap();
    let before=g.minute;
    let actual=g.actors[id].site.clone();
    let since=g.actors[id].autonomous;
    g.actors.get_mut(id).unwrap().site.clear();
    g.wake(id,before+time);
    g.wake(peer,before+time);
    let receipt=g.act(&c,&opening,&action);
    assert_eq!(receipt["result"],"error");
    assert_eq!(receipt["advancedMinutes"],time);
    assert_eq!(receipt["facts"]["qty"],1);
    assert_eq!(g.halt.as_ref().unwrap()["settled"]["facts"],receipt["facts"]);
    assert!(g.events.iter().any(|e|e["actor"]==*id&&e["phase"]=="decide"&&e["cause"]==UNKNOWN));
    assert!(g.actors[id].wake.is_none());
    assert_eq!(g.actors[id].autonomous,since);
    assert!(g.actors[peer].activity.is_some()||g.actors[peer].wake.is_some_and(|t|t>g.minute));
    g.actors.get_mut(id).unwrap().site=actual;
    g.wake(id,g.minute+1);
    assert_eq!(g.actors[id].wake,Some(g.minute+1));
    assert_eq!(g.step(&c,1)["result"],"ok");
    assert!(g.actors[id].activity.is_some()||g.actors[id].wake.is_some_and(|t|t>g.minute));
}

#[test]
fn unexpected_settlement_failure_releases_both_kinds_of_actor(){
    let (c,mut g,_)=opened();
    let resident=c.residents.keys().next().unwrap();
    for (who,watch) in [(resident,None),(&c.avatar,Some(c.avatar.as_str()))]{
        // 破坏已经开工的取用来源，真实落账缺少底层存量时触发未登记故障。
        let s=c.sources.values().flatten().next().unwrap();
        let action=Action::Ingest{from:Source::Field(String::new(),s.stock.clone()),resource:s.product.clone(),qty:1};
        g.begin(&c,who,action,g.minute+1).unwrap();
        let advanced=g.advance(&c,g.minute+1,watch);
        assert_eq!(advanced,Err("E-WIRE-REPLY"));
        assert!(g.events.iter().any(|e|e["actor"]==*who&&e["phase"]=="settle"&&e["cause"]=="Panic"));
        assert!(g.actors[who].activity.is_none()&&g.actors[who].wake.is_none());
        assert_eq!(g.halt.as_ref().unwrap()["advancedMinutes"],1);
    }
}

#[test]
fn unseen_balances_cannot_change_subjective_choices(){
    let (c,mut g,opening)=opened();
    let here=g.actors[&c.avatar].location;
    let features=&c.geo.nearby[here.0];
    let snapshot=g.snapshot(&c,&opening,&json!({}));
    let foreign=c.sources.values().flatten().find(|r|!features.iter().any(|&i|c.geo.source(i).1.unit==r.unit)).unwrap();
    let q=g.ledger.reserves.get_mut(&foreign.unit).unwrap().get_mut(&foreign.stock).unwrap();
    *q+=1;
    assert_eq!(g.snapshot(&c,&opening,&json!({})),snapshot);
    let id=c.residents.keys().next().unwrap();
    g.actors.get_mut(id).unwrap().home=None;
    assert_eq!(g.actors[id].work_at(&c),g.actors[id].site);
    g.decide(&c,id).unwrap();
}
