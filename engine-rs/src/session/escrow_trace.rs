//! 同一座席从同一开局分别直达闭市和逐分观察。仅在测试中读取买方账与约定。
use super::*;
use crate::game::Action;
use std::path::Path;

#[test]
fn closing_inventory_and_delivery_timeline(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("county-{}-delivery-trace",std::process::id()))).unwrap();
    let sample=crate::samples::order();
    let buyer=sample["buyer"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    let food=sample["resource"].as_str().unwrap();
    s.configure(&json!({"seats":[buyer]})).unwrap();
    let c=&s.data;
    let place=c.residents[buyer].market.clone().unwrap();
    let g=&mut s.game;
    let a=&g.actors()[buyer];
    let speed=g.ledger().speed(c,buyer,&a.body);
    let (dt,landing)=c.walk(a.site(),a.pos(),&place,g.minute,speed).unwrap();
    let arrival=g.minute+dt.max(1);
    g.begin(c,buyer,Action::Walk{place,landing},arrival).unwrap();
    g.advance(c,arrival,None).unwrap();
    let start=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(start,c.day).1.unwrap();
    g.advance(c,start,None).unwrap();
    let funds=g.ledger().carried(buyer).filter(|l|l.spendable&&l.resource==coin).map(|l|l.qty).sum::<i128>();
    let post=c.actions.keys().find(|id|c.primitive(id).is_some_and(|p|p["op"]=="obligation.post")).unwrap();
    let reply=g.act_as(c,&[],&json!({"payload":"act","act":post,"targets":{"goods":coin,"want":food},
        "numbers":{"minutes":close-start,"duration":c.day,"qty":1,"reward":i64::try_from(funds).unwrap()}}),Some(buyer));
    assert_eq!(reply["result"],"ok");
    let id=g.known_agreements(buyer).find(|r|r.issuer==buyer).unwrap().id.clone();
    let snapshot=|g:&Game|{
        let row=g.known_agreements(buyer).find(|r|r.id==id).map(|r|(&r.status,&r.counterparty));
        let lots=g.ledger().held(buyer).filter(|(_,l)|l.resource==food)
            .map(|(k,l)|(k,l.qty,l.spendable,&l.place)).collect::<Vec<_>>();
        json!({"lost":g.actors()[buyer].lost,"lots":lots,"payment":g.payment(buyer,food,1),"live":row})
    };
    let history=|g:&Game|json!(g)["obligations"]["history"].as_array().unwrap().iter()
        .find(|r|r["id"]==id).cloned().unwrap();
    // 保留原始会话的一步推进。另一份在发约后读档，并独立核对初态、闭市全档及履约行。
    let save=s.encode(&s.game,0).unwrap();
    let mut minute=s.restore(&save).unwrap();
    let same_start=s.encode(&minute,0).unwrap()==save;
    s.game.advance(c,close,None).unwrap();
    let original=history(&s.game);
    eprintln!("ESCROW close {buyer} {food} {close} {} {original}",snapshot(&s.game));
    let mut state=snapshot(&minute);
    eprintln!("ESCROW start {} {state}",minute.minute);
    for t in minute.minute+1..=close{
        minute.advance(c,t,None).unwrap();
        let next=snapshot(&minute);
        if next!=state{
            let needs=minute.actors()[buyer].body.needs.iter().map(|n|(&n.id,n.severity,n.lethal)).collect::<Vec<_>>();
            eprintln!("ESCROW change {t} {state} -> {next} {needs:?}");
            state=next;
        }
    }
    let stepped=history(&minute);
    let same_close=s.encode(&s.game,0).unwrap()==s.encode(&minute,0).unwrap();
    eprintln!("ESCROW stepped {state} {stepped} same_start={same_start} same_close={same_close} same_contract={}",original==stepped);
    s.game.verify_invariants(c).unwrap();
    minute.verify_invariants(c).unwrap();
}
