use super::*;

#[test]
fn used_container_follows_payment_and_checkpoint(){
    let mut s=session();
    let sample=order();
    let seller=sample["buyer"].as_str().unwrap();
    let house=sample["house"].as_str().unwrap();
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
        let owners:Vec<_>=g.ledger().goods().into_iter().filter(|(_,row)|row.values().any(|l|l.instance.as_ref()==Some(&instance)))
            .map(|(who,_)|who.clone()).collect();
        assert_eq!(owners,[buyer.clone()]);
        let shown:Vec<_>=g.actors().ids().map(|i|g.actors().name(i)).filter(|who|g.holdings(c,who).iter().any(|e|e["subject"]==instance)).collect();
        assert_eq!(shown,[buyer.as_str()]);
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
                r.qty.parse::<i128>().unwrap()>4&&c.items[&r.product].trade)?;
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
    let duration=s.data.day;
    let mut terms=Selection::default();
    terms.targets.extend([("source".into(),point.clone()),("want".into(),src.product.clone())]);
    terms.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),duration),("duration".into(),duration)]);
    terms.lot=Some((maker.clone(),s.game.payment(&maker,coin,1).unwrap()));
    s.game=cancelled;
    s.game.mutate_obligation(c,&maker,"obligation.post",&terms).unwrap();
    let key=s.game.known_agreements(&worker).next().unwrap().id.clone();
    which.targets.insert("id".into(),key.clone());
    s.game.mutate_obligation(c,&worker,"obligation.accept",&which).unwrap();
    go(&mut s,&worker,&point);
    let c=&s.data;
    let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&src.kind)).unwrap().0;
    let minutes=(1..=c.parameters.work_limit).find(|&t|s.game.harvest(c,&worker,&point,&src.stock,method,t).is_ok_and(|l|l.qty>=2)).unwrap().max(2);
    let work=Action::Work{point:point.clone(),stock:src.stock.clone(),method:method.clone(),asked:2};
    let end=s.game.minute+minutes;
    let mut ordinary=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    ordinary.begin(c,&worker,work.clone(),end).unwrap();
    ordinary.advance(c,end,None).unwrap();
    assert_eq!(ordinary.ledger().reserves()[&src.unit][&src.stock],before-2);
    assert!(ordinary.check_commission(c,&key,&worker,&point,&src.stock,2).is_ok());
    assert!(s.game.begin_commission(c,&worker,work.clone(),end,&id).is_err());
    s.game.begin_commission(c,&worker,work.clone(),end,&key).unwrap();
    s.game=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    s.game.advance(c,end,None).unwrap();
    assert!(s.game.check_commission(c,&key,&worker,&point,&src.stock,1).is_err());
    assert_eq!(s.game.ledger().reserves()[&src.unit][&src.stock],before-2);
    let mut retry=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    assert!(retry.begin_commission(c,&worker,work.clone(),end+minutes,&key).is_err());
    retry.begin(c,&worker,work,end+minutes).unwrap();
    go(&mut s,&worker,&site);
    let c=&s.data;
    let initial_pay=s.game.ledger().carried(&worker).filter(|l|l.resource==coin).map(|l|l.qty).sum::<i128>();
    which.lot=Some((worker.clone(),s.game.payment(&worker,&src.product,2).unwrap()));
    s.game.mutate_obligation(c,&worker,"obligation.fulfill",&which).unwrap();
    let settled=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    assert_eq!(settled.ledger().carried(&worker).filter(|l|l.resource==coin).map(|l|l.qty).sum::<i128>(),initial_pay+1);
    assert!(settled.check_commission(c,&key,&worker,&point,&src.stock,1).is_err());
    assert_eq!(money(&settled),initial-1);
    settled.verify_invariants(c).unwrap();
    // 控制或经营地点不等于可以代授采收。令地点存在控制边，不能由承约人再立一约。
    let r=s.data.sources.get_mut(&point).unwrap().iter_mut().find(|r|r.stock==src.stock).unwrap();
    r.owners.push(worker.clone());
    let v=s.game.perceive(&s.data,&maker);
    let candidates=s.game.commission_sources(&s.data,&v);
    assert!(!candidates.get(&point).is_some_and(|list|list.contains(&src.product)));
    assert!(s.game.mutate_obligation(&s.data,&maker,"obligation.post",&terms).is_err());
    terms.lot=None;
    assert!(s.game.mutate_obligation(&s.data,&worker,"obligation.post",&terms).is_err());
    eprintln!("AGREEMENT-SCOPE {maker} {worker} {point} {} {id}",src.product);
}
