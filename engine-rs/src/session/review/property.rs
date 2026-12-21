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

#[test]
fn agreement_faces_escrow_scope_expiry_and_death(){
    let mut s=session();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let sample=order();
    let coin=sample["coin"].as_str().unwrap();
    let c=&s.data;
    let (maker,point,src)=c.residents.keys().find_map(|id|{
        s.game.payment(id,coin,1)?;
        let v=s.game.perceive(c,id);
        v.known.iter().find_map(|&p|{
            let name=c.geo.name(p);
            let src=c.sources.get(name)?.iter().find(|r|r.unit==name&&!r.vessel&&r.owners.is_empty()&&
                r.qty.parse::<i128>().unwrap()>1&&c.items[&r.product].trade)?;
            Some((id.clone(),name.to_owned(),src.clone()))
        })
    }).unwrap();
    let site=s.game.actors()[&maker].site().clone();
    let worker=c.residents.keys().filter(|id|*id!=&maker)
        .min_by_key(|id|s.game.actors()[id.as_str()].site()!=&site).unwrap().clone();
    if s.game.actors()[&worker].site()!=&site{go(&mut s,&worker,&site);}
    let c=&s.data;
    let before=s.game.ledger().reserves()[&src.unit][&src.stock];
    let money=|g:&Game|g.ledger().carried(&maker).filter(|l|l.resource==coin&&l.spendable).map(|l|l.qty).sum::<i128>();
    let initial=money(&s.game);
    let call=|s:&mut Session,id:&str,op_name:&str,targets:Value,numbers:Value|{
        let act=op(&s.data,op_name);
        let reply=s.dispatch("act",json!({"seat":id,"route":"menu","body":{"payload":"act","act":act,"targets":targets,"numbers":numbers}})).unwrap();
        assert_eq!(reply["result"],"ok","{reply}");
    };
    call(&mut s,&maker,"obligation.post",json!({"source":point,"want":src.product,"goods":coin}),
         json!({"minutes":20,"duration":10,"qty":2,"reward":1}));
    let id=s.game.known_agreements(&worker).next().unwrap().id.clone();
    assert_eq!(money(&s.game),initial-1);
    let snapshot=s.encode(&s.game,0).unwrap();
    let mut cancelled=s.restore(&snapshot).unwrap();
    let mut which=Selection::default();
    which.targets.insert("id".into(),id.clone());
    cancelled.mutate_obligation(&s.data,&maker,"obligation.cancel",&which).unwrap();
    assert_eq!(money(&cancelled),initial);
    cancelled.verify_invariants(&s.data).unwrap();
    call(&mut s,&worker,"obligation.accept",json!({"id":id}),json!({}));
    let c=&s.data;
    let check=|g:&Game,n|g.check_commission(c,&id,&worker,&point,&src.stock,n);
    assert!(check(&s.game,2).is_ok());
    assert!(check(&s.game,3).is_err());
    assert!(s.game.check_commission(c,&id,&maker,&point,&src.stock,1).is_err());
    assert!(s.game.check_commission(c,&id,&worker,&site,&src.stock,1).is_err());
    let saved=s.encode(&s.game,0).unwrap();
    let mut expired=s.restore(&saved).unwrap();
    assert!(check(&expired,1).is_ok());
    expired.advance(c,expired.minute+10,None).unwrap();
    assert!(check(&expired,1).is_err());
    assert_eq!(money(&expired),initial);
    assert_eq!(expired.ledger().reserves()[&src.unit][&src.stock],before);
    expired.verify_invariants(c).unwrap();
    for id in [&maker,&worker]{
        let mut ended=s.restore(&saved).unwrap();
        ended.terminate(c,id).unwrap();
        assert!(check(&ended,1).is_err());
        assert!(ended.ledger().held(&maker).all(|(_,l)|l.purpose!=c.parameters.escrow));
        ended.verify_invariants(c).unwrap();
    }
    eprintln!("AGREEMENT-SCOPE {maker} {worker} {point} {} {id}",src.product);
}
