use super::*;

#[test]
fn used_container_follows_payment_and_checkpoint(){
    let mut s=session();
    let sample=order();
    let case:Value=serde_json::from_slice(&fs::read("target/day0/parity.json").unwrap()).unwrap();
    let seller=sample["buyer"].as_str().unwrap();
    let house=case["house"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let place=s.game.actors()[seller].site().clone();
    let buyer=s.data.residents.keys().filter(|id|id.as_str()!=seller&&s.game.payment(id,coin,1).is_some())
        .min_by_key(|id|s.game.actors()[id.as_str()].site()!=&place).unwrap().clone();
    if s.game.actors()[buyer.as_str()].site()!=&place{go(&mut s,&buyer,&place);}
    let (key,instance,wear,resource)=s.game.ledger().held(house).find_map(|(k,l)|{
        let item=s.data.items.get(&l.resource)?;
        (l.place.as_ref()==Some(&place)&&item.trade&&!item.fits.is_empty()&&l.wear.is_some())
            .then(||(k.clone(),l.instance.clone().unwrap(),l.wear,l.resource.clone()))
    }).unwrap();
    stow(&mut s,seller,Direction::Pick,house,&key,1);
    let c=&s.data;
    let mut offer=Selection::default();
    offer.lot=Some((seller.into(),key.clone()));
    offer.targets.insert("want".into(),coin.into());
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.day)]);
    s.game.trade(c,seller,"offer.post",&offer).unwrap();
    let mut accept=Selection::default();
    let id=s.game.offers().values().find(|o|o.maker==seller).unwrap().id.clone();
    accept.targets.insert("offer".into(),id);
    s.game.trade(c,&buyer,"offer.accept",&accept).unwrap();
    let check=|g:&Game|{
        g.verify_invariants(c).unwrap();
        let l=&g.ledger().goods()[buyer.as_str()][&key];
        assert_eq!((l.instance.as_ref(),l.wear,&l.resource,l.qty),(Some(&instance),wear,&resource,1));
        let owners:Vec<_>=g.actors().ids().filter(|&i|g.actors()[i].body.holdings.iter().any(|e|e["subject"]==instance))
            .map(|i|g.actors().name(i).to_owned()).collect();
        assert_eq!(owners,[buyer.clone()]);
        assert!(!g.ledger().held(seller).any(|(_,l)|l.instance.as_ref()==Some(&instance)));
    };
    check(&s.game);
    assert!(s.game.trade(c,&buyer,"offer.accept",&accept).is_err());
    let saved=s.encode(&s.game,0).unwrap();
    check(&s.restore(&saved).unwrap());
    eprintln!("PIECE-ROUNDTRIP {resource} {instance} {seller} {buyer} {wear:?}");
}
