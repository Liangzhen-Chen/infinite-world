use super::*;
use crate::{body::{ratio,UNIT},day0::Day0};
use std::path::Path;

#[derive(Clone,Copy,Debug,PartialEq)]
enum During{Acceptance,IssuerAlarm,PeerAlarm,PeerDanger,OtherAgreement,PeerContact}

// 走撤信已经发出、约地还没收到的窗口。用真实信箱续等，不预填回执或事件。
fn in_flight(case:During){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let pair=crate::samples::order();
    let (issuer,worker,coin)=(pair["buyer"].as_str().unwrap(),pair["seller"].as_str().unwrap(),pair["coin"].as_str().unwrap());
    let mut seats=BTreeSet::from([issuer.to_owned(),worker.to_owned()]);
    let peer=if matches!(case,During::PeerContact|During::PeerDanger){
        let other=c.residents.iter().find(|(id,r)|!seats.contains(*id)&&r.body.species==c.residents[worker].body.species)
            .unwrap().0.clone();
        seats.insert(other.clone());
        Some(other)
    }else{None};
    if matches!(case,During::IssuerAlarm|During::PeerAlarm|During::PeerDanger){
        let who=if case==During::IssuerAlarm{issuer}else{peer.as_deref().unwrap_or(worker)};
        let needs=&mut c.residents.get_mut(who).unwrap().body.needs;
        let food=needs.iter_mut().find(|n|n.id==c.usage.home.energy_need).unwrap();
        if case==During::PeerDanger{
            // 饱腹耗尽，第二分钟体内储备见底。第一分钟是能切换席位救人的最后机会。
            food.severity=UNIT;
            let next=food.overflow.clone().unwrap();
            let daily=ratio(food.awake,food.reserve,UNIT);
            let reserve=needs.iter_mut().find(|n|n.id==next).unwrap();
            reserve.severity=reserve.lethal.unwrap()-ratio(ratio(daily,UNIT,reserve.reserve),2,c.day);
        }else{food.severity=food.marks[0]-1;}
    }
    let mut g=Game::new(&c);
    g.resident_start(&c,seats).unwrap();
    let start=g.minute;
    if case==During::PeerDanger{
        let at_risk=&g.actors[peer.as_deref().unwrap()];
        assert!(!at_risk.body_at(&c,start+1).fatal());
        assert!(at_risk.body_at(&c,start+2).fatal());
    }
    let cash=|g:&Game|g.ledger.carried(issuer).filter(|l|l.resource==coin&&l.spendable).map(|l|l.qty).sum::<i128>();
    let (before,totals)=(cash(&g),g.ledger.opening_totals(&c).unwrap());
    let mut terms=Selection::default();
    terms.targets.insert("want".into(),pair["want"].as_str().unwrap().into());
    terms.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    terms.lot=Some((issuer.into(),g.payment(issuer,coin,1).unwrap()));
    let key=g.mutate_obligation(&c,issuer,"obligation.post",&terms).unwrap()["id"].as_str().unwrap().to_owned();
    let escrow=g.obligations.find(&key).unwrap().reward.account.clone().unwrap();
    let a=&g.actors[issuer];
    let (home,pos)=(a.site().clone(),a.pos().clone());
    let (dest,cell)=c.places.keys().filter(|p|c.clusters.of(c.geo.by_name[*p])!=c.clusters.of(a.location()))
        .find_map(|p|Some((p.clone(),c.walk(&home,&pos,p,start,a.body.speed).ok()?.1))).unwrap();
    let other=if matches!(case,During::OtherAgreement|During::PeerContact){
        let who=peer.as_deref().unwrap_or(issuer);
        if peer.is_some(){g.land(&c,who,home,pos,None);}
        terms.lot=None;
        let id=g.mutate_obligation(&c,who,"obligation.post",&terms).unwrap()["id"].as_str().unwrap().to_owned();
        if peer.is_some(){g.land(&c,who,dest.clone(),cell.clone(),None);}
        Some(id)
    }else{None};
    g.land(&c,issuer,dest,cell,None);
    let target=|id:&str|{
        let mut s=Selection::default();
        s.targets.insert("id".into(),id.into());
        s
    };
    assert_eq!(g.mutate_obligation(&c,issuer,"obligation.cancel",&target(&key)).unwrap()["status"],"open");
    g.post_mail(&c);
    assert_eq!(g.mail.iter().filter(|(at,msg)|at.effective_minute==start+1&&
        matches!(msg,Msg::AgreementCancel{agreement} if agreement==&key)).count(),1);
    for id in std::iter::once(&key).chain(other.as_ref()){
        assert_eq!(g.mutate_obligation(&c,worker,"obligation.accept",&target(id)).unwrap()["status"],"active");
    }
    g.post_mail(&c);
    assert_eq!(g.told(issuer)[&key].status,"open");
    let act=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="obligation.cancel")).unwrap();
    let reply=g.act_as(&c,&[],&json!({"payload":"act","act":act,"targets":{"id":key}}),Some(issuer));
    assert!(crate::wire::valid(&day.wire,"reply-result-v1",&reply),"{case:?} {reply}");
    if case==During::Acceptance{
        assert_eq!(g.minute,start+2);
        assert_eq!(reply["result"],"rejected");
        assert_eq!(reply["facts"]["reason"],REFUSED);
        assert_ne!(reply["stoppedByWatch"],true);
    }else{
        assert_eq!(g.minute,start+1,"{case:?} {reply}");
        assert_eq!(reply["stoppedByWatch"],true);
        let expected=match case{
            During::PeerAlarm=>Some(worker),
            During::PeerContact|During::PeerDanger=>peer.as_deref(),
            _=>None,
        };
        assert_eq!(reply["watchSeat"].as_str(),expected);
        assert!(reply["facts"]["status"].is_null());
        if let Some(id)=other{
            let who=peer.as_deref().unwrap_or(issuer);
            assert_eq!(g.told(who)[&id].status,"active");
            assert!(g.contacted_except(who,Some(&key)));
        }
    }
    assert_eq!(reply["advancedMinutes"],g.minute-start);
    assert!(g.actors[issuer].activity().is_none());
    let row=g.obligations.find(&key).unwrap();
    assert_eq!(row.status,"active");
    assert_eq!(row.counterparty.as_deref(),Some(worker));
    assert_eq!(row.reward.account.as_ref(),Some(&escrow));
    assert!(g.told(issuer).get(&key)==Some(row));
    assert_eq!(g.events.iter().filter(|e|e["minute"]==start+1&&e["terms"]["reference"]==key
        &&e["actor"]==worker&&e["audience"][issuer].is_u64()).count(),1);
    let locked=g.ledger.lot(issuer,&escrow).unwrap();
    assert!(!locked.spendable&&locked.purpose==c.parameters.escrow&&locked.resource==coin&&locked.qty==1);
    assert_eq!(cash(&g),before-1);
    assert!(!g.mail.iter().any(|(_,m)|matches!(m,Msg::AgreementCancel{agreement} if agreement==&key)));
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),totals);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn accepted_after_dispatch_still_waits_for_second_hop(){in_flight(During::Acceptance);}
#[test]
fn same_agreement_does_not_mask_body_warnings(){
    for case in [During::IssuerAlarm,During::PeerAlarm,During::PeerDanger]{in_flight(case);}
}
#[test]
fn same_agreement_does_not_mask_other_business_or_another_seat(){
    for case in [During::OtherAgreement,During::PeerContact]{in_flight(case);}
}
