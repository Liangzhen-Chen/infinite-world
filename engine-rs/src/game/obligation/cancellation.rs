use super::*;
use crate::day0::Day0;
use std::path::Path;

#[derive(Clone,Copy,PartialEq)]
enum Case{Refund,Accepted,IssuerAlarm,PeerAlarm}

fn remote_cancel(case:Case){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let pair=crate::samples::order();
    let (issuer,worker,coin)=(pair["buyer"].as_str().unwrap(),pair["seller"].as_str().unwrap(),pair["coin"].as_str().unwrap());
    if matches!(case,Case::IssuerAlarm|Case::PeerAlarm){
        let who=if case==Case::IssuerAlarm{issuer}else{worker};
        let need=c.residents.get_mut(who).unwrap().body.needs.iter_mut().find(|n|n.id==c.usage.home.energy_need).unwrap();
        need.severity=need.marks[0]-1;
    }
    let mut g=Game::new(&c);
    g.resident_start(&c,[issuer.to_owned(),worker.to_owned()].into()).unwrap();
    let money=|g:&Game|g.ledger.carried(issuer).filter(|l|l.resource==coin&&l.spendable).map(|l|l.qty).sum::<i128>();
    let (before,totals)=(money(&g),g.ledger.opening_totals(&c).unwrap());
    let mut post=Selection::default();
    post.targets.insert("want".into(),pair["want"].as_str().unwrap().into());
    post.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    post.lot=Some((issuer.into(),g.payment(issuer,coin,1).unwrap()));
    let key=g.mutate_obligation(&c,issuer,"obligation.post",&post).unwrap()["id"].as_str().unwrap().to_owned();
    assert_eq!(money(&g),before-1);
    let a=&g.actors[issuer];
    let (dest,cell)=c.places.keys().filter(|p|c.clusters.of(c.geo.by_name[*p])!=c.clusters.of(a.location()))
        .find_map(|p|Some((p.clone(),c.walk(a.site(),a.pos(),p,g.minute,a.body.speed).ok()?.1))).unwrap();
    g.land(&c,issuer,dest,cell,None);
    if case==Case::Accepted{
        let mut take=Selection::default();
        take.targets.insert("id".into(),key.clone());
        g.mutate_obligation(&c,worker,"obligation.accept",&take).unwrap();
        g.post_mail(&c);
        assert_eq!(g.obligations.find(&key).unwrap().status,"active");
    }
    // 接约知会尚未送达，玩家看到的仍是可撤的旧副本。
    assert_eq!(g.told(issuer)[&key].status,"open");
    let act=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="obligation.cancel")).unwrap();
    let cancel=|g:&mut Game|{
        let reply=g.act_as(&c,&[],&json!({"payload":"act","act":act,"targets":{"id":key}}),Some(issuer));
        assert!(crate::wire::valid(&day.wire,"reply-result-v1",&reply),"{reply}");
        g.verify_invariants(&c).unwrap();
        reply
    };
    let start=g.minute;
    let mut reply=cancel(&mut g);
    if matches!(case,Case::IssuerAlarm|Case::PeerAlarm){
        assert_eq!(reply["stoppedByWatch"],true,"{reply}");
        assert_eq!(reply["watchSeat"].as_str(),(case==Case::PeerAlarm).then_some(worker));
        assert_eq!(reply["advancedMinutes"],1);
        assert!(reply["facts"]["status"].is_null());
        assert_eq!(money(&g),before-1);
        assert!(g.actors[issuer].activity().is_none());
        reply=cancel(&mut g);
        assert_eq!(reply["advancedMinutes"],1,"{reply}");
    }else{assert_eq!(reply["advancedMinutes"],2,"{reply}");}
    assert_eq!(g.minute,start+2);
    if case==Case::Accepted{
        assert_eq!(reply["result"],"rejected","{reply}");
        assert_eq!(reply["facts"]["reason"],REFUSED);
        assert_eq!(g.told(issuer)[&key].status,"active");
        assert_eq!(g.obligations.find(&key).unwrap().counterparty.as_deref(),Some(worker));
        assert_eq!(money(&g),before-1);
    }else{
        assert_eq!(reply["result"],"ok","{reply}");
        assert_eq!(reply["facts"],json!({"id":key,"status":"cancelled"}));
        assert_eq!(g.obligations.history_by_id(&key).unwrap().closed_at_minute,Some(start+1));
        assert!(!g.known_agreements(issuer).any(|r|r.id==key));
        assert_eq!(money(&g),before);
        let again=cancel(&mut g);
        assert_eq!(again["result"],"rejected");
        assert_eq!(again["advancedMinutes"],0);
        assert_eq!(money(&g),before);
    }
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),totals);
}

#[test]
fn remote_cancel_returns_only_after_escrow_unlock(){remote_cancel(Case::Refund);}
#[test]
fn remote_cancel_rejects_a_same_minute_acceptance(){remote_cancel(Case::Accepted);}
#[test]
fn remote_cancel_can_resume_after_issuer_or_peer_alarm(){
    remote_cancel(Case::IssuerAlarm);
    remote_cancel(Case::PeerAlarm);
}
