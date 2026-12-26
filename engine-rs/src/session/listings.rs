//! 以真实买方的现金账户挂单，对照全表读法、时钟、知情与读档，不向世界加人或加货。
use super::*;
use crate::{trade::OfferIndex,view::Selection};
use std::path::Path;

fn verify(c:&crate::data::County,g:&Game){
    let mut rebuilt=OfferIndex::default();
    for o in g.offers().values(){rebuilt.add(g.actors(),c.geo.by_name[&o.place],o,|key|&g.offers()[key]);}
    assert_eq!(&rebuilt,g.book());
    for i in g.actors().ids(){
        let name=g.actors().name(i);
        let site=g.actors()[i].site();
        let scan:Vec<_>=g.offers().values().filter(|o|o.visible(name,site,g.minute)).map(|o|o.id.as_str()).collect();
        let projected:Vec<_>=g.quotes(name,site).iter().map(|o|o.id).collect();
        assert_eq!(scan,projected);
        let own:Vec<_>=g.offers().values().filter(|o|o.maker==name).map(|o|o.seq).collect();
        assert_eq!(own,g.posted(i).map(|o|o.seq).collect::<Vec<_>>());
    }
}

#[test]
fn public_listings_keep_number_and_do_not_broadcast_wakes(){
    let d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(d,std::env::temp_dir()).unwrap();
    let sample:Value=crate::samples::order();
    let buyer=sample["buyer"].as_str().unwrap();
    let seller=sample["seller"].as_str().unwrap();
    s.configure(&json!({"seats":[buyer]})).unwrap();
    let key=s.game.payment(buyer,sample["coin"].as_str().unwrap(),1).unwrap();
    let orders=||{
        let mut bid=Selection::default();
        bid.lot=Some((buyer.into(),key.clone()));
        bid.targets.insert("want".into(),sample["want"].as_str().unwrap().into());
        bid.numbers.insert("qty".into(),sample["qty"].as_i64().unwrap());
        bid.numbers.insert("wantQty".into(),1);
        vec![(false,bid)]
    };
    let wakes=|g:&Game|g.actors().ids().map(|i|g.actors()[i].alarm_time()).collect::<Vec<_>>();
    let before=wakes(&s.game);
    let tick=s.data.parameters.turn;
    let first=s.game.minute+tick;
    s.game.reconcile(&s.data,buyer,orders(),Some(first)).unwrap();
    verify(&s.data,&s.game);
    assert_eq!(wakes(&s.game),before);
    assert_eq!(s.game.quotes(seller,s.game.actors()[seller].site()).len(),1);
    let key=s.game.offers().keys().next().unwrap().clone();
    assert_eq!(s.game.offers()[&key].expires,first+1);
    s.game.reconcile(&s.data,buyer,orders(),Some(first+tick)).unwrap();
    verify(&s.data,&s.game);
    assert_eq!(s.game.metrics.post,1);
    assert_eq!(s.game.metrics.renew,1);
    assert_eq!(s.game.offers()[&key].expires,first+tick+1);
    let mut loaded=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    verify(&s.data,&loaded);
    assert_eq!(loaded.book(),s.game.book());
    s.game.reconcile(&s.data,buyer,vec![],Some(first)).unwrap();
    assert!(s.game.offers().is_empty());
    verify(&s.data,&s.game);
    loaded.withdraw(buyer);
    assert!(loaded.offers().is_empty());
    verify(&s.data,&loaded);
    println!("LISTINGS {} subjects, post=1 renewed=1, wakes unchanged, restored visibility identical",before.len());
}
