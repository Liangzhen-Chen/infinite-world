use super::*;
use serde_json::{json,Value};

fn counter(c:&County,g:&mut Game,buyer:&str,key:&str,money:&str)->String{
    let mut reply=accept(key);
    reply.lot=Some((buyer.into(),g.payment(buyer,money,1).unwrap()));
    reply.numbers.extend([("qty".into(),1),("wantQty".into(),1)]);
    g.trade(c,buyer,"offer.counter",&reply).unwrap();
    g.talks(buyer).find(|o|o.thread.as_deref()==Some(key)).unwrap().id.clone()
}

fn restore(c:&County,g:&Game)->Game{
    let bytes=serde_json::to_vec(g).unwrap();
    let mut loaded:Game=serde_json::from_slice(&bytes).unwrap();
    loaded.restore_indexes(c).unwrap();
    loaded.verify_invariants(c).unwrap();
    assert_eq!(serde_json::to_vec(&loaded).unwrap(),bytes);
    loaded
}

fn events(c:&County,g:&Game,id:&str,kind:&str)->Vec<Value>{
    g.memory_batch(c,id)["records"].as_array().unwrap().iter()
        .filter(|r|r["event"]["type"]==kind).cloned().collect()
}

#[test]
fn answer_at_hearing_only_once_and_only_to_the_speaker(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let key=post(&c,&mut g,&seller,&good,1,&money,2);
    let reply=counter(&c,&mut g,&buyer,&key,&money);
    let heard=g.offers()[&reply].hear;
    let deadline=g.offers()[&reply].expires;
    let before=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.trade(&c,&seller,"offer.cancel",&accept(&reply)),Err(DENIED));
    assert_eq!(g.trade(&c,&buyer,"offer.cancel",&accept(&key)),Err(DENIED));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
    let stranger=c.residents.keys().find(|p|*p!=&seller&&*p!=&buyer).unwrap();
    wait(&c,&mut g,&seller);
    g.advance(&c,deadline,Some(&seller)).unwrap();
    assert!(g.stopped);
    assert_eq!(g.minute,heard);
    let mut g=restore(&c,&g);
    assert!(g.contacted(&seller));
    assert!(!g.contacted_except(&seller,Some(&reply)));
    let rows=events(&c,&g,&seller,"negotiate");
    let row=rows.iter().find(|r|r["source"]=="heard").unwrap();
    assert_eq!(row["event"]["actor"],buyer);
    assert_eq!(row["reference"],reply);
    assert_eq!(row["until"],deadline);
    assert_eq!(row["priorWant"],"2");
    assert_eq!(row["contact"],true);
    let menu=g.menu(&c,&[],Some(&seller));
    for op in ["offer.accept","offer.counter","offer.cancel"]{
        assert!(menu.rows.iter().any(|a|a["op"]==op&&a["slots"]["offer"].as_array().unwrap().contains(&json!(reply))),"{op}");
    }
    let mut missed=restore(&c,&g);
    missed.advance(&c,deadline,None).unwrap();
    assert!(missed.offers().contains_key(&key));
    assert_eq!(events(&c,&missed,&seller,"negotiate"),rows);
    refused(&c,&mut missed,&seller,&reply,DENIED);
    let mut agreed=restore(&c,&g);
    settle(&c,&mut agreed,&seller,&reply);
    refused(&c,&mut agreed,&seller,&reply,DENIED);
    refused(&c,&mut agreed,&buyer,&key,DENIED);
    let deal=events(&c,&agreed,&seller,"trade").pop().unwrap();
    assert_eq!(deal["event"]["counterparty"],buyer);
    assert_eq!(deal["event"]["item"],good);
    assert_eq!(deal["event"]["wanted"],money);
    assert_eq!(deal["event"]["wantedQuantity"]["qty"],"1");
    assert_eq!(deal["contact"],true);
    let cancel=menu.rows.iter().find(|r|r["op"]=="offer.cancel").unwrap();
    let body=json!({"payload":"act","actionId":cancel["act"],"targets":{"offer":reply},"stateSeq":g.seq()});
    let goods=serde_json::to_vec(g.ledger()).unwrap();
    assert_eq!(g.act_as(&c,&[],&body,Some(&seller))["result"],"ok");
    assert!(g.offers().contains_key(&key)&&!g.offers().contains_key(&reply));
    assert!(g.offers()[&key].words.iter().any(|w|w.speaker==g.actors().id(&buyer)&&w.paused));
    assert_eq!(serde_json::to_vec(g.ledger()).unwrap(),goods);
    for who in [&seller,&buyer]{
        let declined=events(&c,&g,who,"declined");
        assert_eq!(declined.len(),1);
        assert_eq!(declined[0]["event"]["actor"],seller);
        assert_eq!(declined[0]["event"]["counterparty"],buyer);
    }
    assert!(events(&c,&g,stranger,"declined").is_empty());
    let mut g=restore(&c,&g);
    let after=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.act_as(&c,&[],&body,Some(&seller))["code"],"E-ACT-STALE");
    assert_eq!(serde_json::to_vec(&g).unwrap(),after);
}

#[test]
fn pickup_restores_the_exact_piece_and_a_sale_ends_every_bound_reply(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let key=post(&c,&mut g,&seller,&good,1,&money,2);
    let original=g.offers()[&key].clone();
    stow(&c,&mut g,&seller,&seller,&original.from,Direction::Put);
    refused(&c,&mut g,&buyer,&key,"why_maker_put_down");
    let other=post(&c,&mut g,&seller,&good,1,&money,1);
    assert_ne!(original.from,g.offers()[&other].from);
    stow(&c,&mut g,&seller,&seller,&original.from,Direction::Pick);
    assert_eq!(g.maker_side(&c,&g.offers()[&key]),Ok(()));
    let reply=counter(&c,&mut g,&buyer,&key,&money);
    let due=g.offers()[&reply].hear;
    g.advance(&c,due,None).unwrap();
    assert!(!g.counter_lot(&seller,Some(&key),&g.offers()[&other].from));
    let sale=post(&c,&mut g,&seller,&good,1,&money,1);
    assert_eq!(g.offers()[&sale].from,original.from);
    settle(&c,&mut g,&buyer,&sale);
    assert!(g.offers().contains_key(&other));
    assert_eq!(g.maker_side(&c,&original),Err("why_maker_not_enough"));
    closed(&c,&mut g,&buyer,&original,"soldOut");
    assert!(!g.offers().contains_key(&reply));
    let mut g=restore(&c,&g);
    refused(&c,&mut g,&seller,&reply,DENIED);
    assert!(events(&c,&g,&buyer,"replyUnavailable").iter().any(|r|r["reference"]==reply));
    assert_eq!(g.maker_side(&c,&g.offers()[&other]),Ok(()));
}

#[test]
fn reserved_piece_reopens_on_unlock_without_reposting(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let key=post(&c,&mut g,&seller,&good,1,&money,1);
    let from=g.offers()[&key].from.clone();
    let mut s=Selection::default();
    s.lot=Some((seller.clone(),from.clone()));
    s.targets.insert("want".into(),money);
    s.numbers.extend([("qty".into(),1),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let terms=g.mutate_obligation(&c,&seller,"obligation.post",&s).unwrap();
    let mut g=restore(&c,&g);
    refused(&c,&mut g,&buyer,&key,"why_maker_not_enough");
    for who in [&seller,&buyer]{
        let ui=g.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view"}),Some(who));
        let offer=ui["offers"].as_array().unwrap().iter().find(|o|o["id"]==key).unwrap();
        let facts=&offer["makerCannot"]["facts"];
        assert_eq!(facts["reason"],"why_maker_not_enough");
        if who==&seller{assert_eq!(facts["ownerReason"],"why_set_aside");}
        else{assert!(facts.get("ownerReason").is_none());}
    }
    let mut cancel=Selection::default();
    cancel.targets.insert("id".into(),terms["id"].as_str().unwrap().into());
    g.mutate_obligation(&c,&seller,"obligation.cancel",&cancel).unwrap();
    assert_eq!(g.offers()[&key].from,from);
    settle(&c,&mut g,&buyer,&key);
    assert!(g.ledger().lot(&buyer,&from).is_some());
}

#[test]
fn private_reply_and_contract_updates_in_one_minute_keep_their_own_references(){
    let (c,mut g,issuer,worker,good)=tools();
    let money=coin(&c,&g,&worker);
    let key=post(&c,&mut g,&issuer,&good,1,&money,2);
    let other=g.ledger().in_hand(&issuer).find(|(k,l)|l.resource==good&&**k!=g.offers()[&key].from).unwrap().0.clone();
    let mut action=Selection::default();
    action.lot=Some((issuer.clone(),other));
    action.targets.insert("want".into(),money.clone());
    action.numbers.extend([("qty".into(),1),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let contract=g.mutate_obligation(&c,&issuer,"obligation.post",&action).unwrap()["id"].as_str().unwrap().to_owned();
    let reply=counter(&c,&mut g,&worker,&key,&money);
    let heard=g.offers()[&reply].hear;
    g.advance(&c,heard,None).unwrap();
    let mut delivery=Selection::default();
    delivery.targets.insert("id".into(),contract.clone());
    g.mutate_obligation(&c,&worker,"obligation.accept",&delivery).unwrap();
    delivery.lot=Some((worker.clone(),g.payment(&worker,&money,1).unwrap()));
    g.mutate_obligation(&c,&worker,"obligation.fulfill",&delivery).unwrap();
    assert!(g.offers().contains_key(&key));
    let restored=restore(&c,&g);
    // 等一份约的回信不能挡掉同刻还价，反过来同样成立。
    assert!(restored.contacted_except(&issuer,Some(&contract)));
    assert!(restored.contacted_except(&issuer,Some(&reply)));
    let mut ids=BTreeSet::new();
    for (kind,reference) in [("negotiate",&reply),("acceptAgreement",&contract),("fulfillAgreement",&contract)]{
        let rows=events(&c,&restored,&issuer,kind);
        let row=rows.iter().find(|r|r["reference"].as_str()==Some(reference.as_str())).unwrap();
        assert_eq!(row["at"]["minute"],heard);
        assert_eq!(row["contact"],true);
        assert_eq!(row["event"]["actor"],worker);
        assert_eq!(row["event"]["itemQuantity"]["qty"],"1");
        assert!(ids.insert(row["id"].as_str().unwrap().to_owned()));
    }
}

#[test]
fn a_household_member_picking_up_the_listed_piece_closes_it(){
    let (c,mut g)=start();
    let (seller,peer)=c.residents.keys().find_map(|owner|{
        if !g.actors()[owner].able(&c)||!g.ledger().in_hand(owner).any(|(_,l)|l.instance.is_some()&&
            c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l)&&c.items[&l.resource].trade){return None;}
        let peer=c.residents.keys().find(|id|*id!=owner&&g.actors()[*id].able(&c)&&g.may_take(*id,owner)
            &&g.ledger().carried(id).any(|l|l.qty>0&&c.items[&l.resource].medium))?;
        Some((owner.clone(),peer.clone()))
    }).unwrap();
    together(&c,&mut g,&peer,&seller);
    let (from,good)=clothing(&c,&mut g,&seller);
    let money=coin(&c,&g,&peer);
    let key=post(&c,&mut g,&seller,&good,1,&money,1);
    let original=g.offers()[&key].clone();
    assert_eq!(original.from,from);
    stow(&c,&mut g,&seller,&seller,&from,Direction::Put);
    refused(&c,&mut g,&peer,&key,"why_maker_put_down");
    stow(&c,&mut g,&peer,&seller,&from,Direction::Pick);
    assert!(g.ledger().lot(&peer,&from).is_some());
    closed(&c,&mut g,&peer,&original,"takenAway");
    // 失货依据只来自账本。无亲见凭据，不能借撤单消息点名拿走者。
    let row=events(&c,&g,&seller,"takenAway").into_iter().find(|r|r["reference"]==key).unwrap();
    assert_eq!(row["event"]["actor"],seller);
    assert!(!row.to_string().contains(serde_json::to_string(&peer).unwrap().as_str()));
    assert!(!events(&c,&g,&seller,"handedOver").iter().any(|r|r["reference"]==key));
}

#[test]
fn a_short_loose_lot_stays_listed_and_only_its_owner_can_see_the_amount(){
    let (c,mut g,peer,_,good)=tools();
    let (seller,money)=c.residents.keys().filter(|id|**id!=peer&&g.actors()[*id].able(&c))
        .find_map(|id|c.items.iter().find(|(k,item)|item.medium&&g.payment(id,k,3).is_some())
            .map(|(k,_)|(id.clone(),k.clone()))).unwrap();
    together(&c,&mut g,&seller,&peer);
    let key=post(&c,&mut g,&seller,&money,3,&good,1);
    let from=g.offers()[&key].from.clone();
    let qty=g.ledger().lot(&seller,&from).unwrap().qty;
    g.hand_over(&c,&[Leg{from:Source::Lot(seller.clone(),from),resource:money,qty:qty-1,to:Some((peer.clone(),None))}]).unwrap();
    let offer=|who:&str|{
        let v=g.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view"}),Some(who));
        v["offers"].as_array().unwrap().iter().find(|o|o["id"]==key).unwrap().clone()
    };
    let mine=offer(&seller);
    let theirs=offer(&peer);
    let facts=&mine["makerCannot"]["facts"];
    assert_eq!(facts["remainingQty"],"1");
    assert_eq!(facts["listedQty"],"3");
    assert_eq!(facts["ownerReason"],"why_not_enough");
    assert_eq!(theirs["makerCannot"]["facts"]["reason"],"why_maker_not_enough");
    for field in ["remainingQty","listedQty","ownerReason"]{
        assert!(theirs["makerCannot"]["facts"].get(field).is_none());
    }
    refused(&c,&mut g,&peer,&key,"why_maker_not_enough");
}

#[test]
fn departure_and_sleep_warn_before_recording_and_a_local_step_keeps_the_stall(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let key=post(&c,&mut g,&seller,&good,1,&money,1);
    let a=&g.actors()[&seller];
    let step=Action::Walk{place:a.site().clone(),landing:a.pos().clone()};
    let due=g.minute+1;
    g.begin(&c,&seller,step,due).unwrap();
    assert!(g.offers().contains_key(&key));
    g.advance(&c,due,None).unwrap();
    for (op,event) in [("sleep","closedBeforeSleep"),("walk","closedOnDeparture")]{
        let mut copy=restore(&c,&g);
        let menu=copy.menu(&c,&[],Some(&seller));
        let a=menu.rows.iter().find(|a|a["op"]==op).unwrap();
        let mut body=json!({"payload":"act","act":a["act"],"stateSeq":copy.seq()});
        let before=serde_json::to_vec(&copy).unwrap();
        let pos=copy.actors()[&seller].pos();
        let ui=copy.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view","bindings":true,
            "previewCell":{"x":pos.x,"y":pos.y}}),Some(&seller));
        assert_eq!(ui["stall"]["count"],1);
        assert_eq!(ui["stall"]["leaving"],false);
        assert_eq!(ui["stall"]["sleep"],true);
        let offset=copy.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view",
            "previewOffset":{"x":1,"y":0}}),Some(&seller));
        let cell=json!({"x":pos.x+1,"y":pos.y});
        assert_eq!(offset["stall"]["previewTarget"],cell);
        assert_eq!(offset["stall"]["leaving"],c.leaves_by_cell(&copy.perceive(&c,&seller),pos,&cell));
        if op=="walk"{
            let target=a["slots"]["place"].as_array().unwrap().iter()
                .find(|v|v.as_str()!=Some(copy.actors()[&seller].site().as_str())).unwrap();
            assert!(ui["stall"]["places"].as_array().unwrap().contains(target));
            body["targets"]=json!({"place":target});
            body["leg"]=json!(1);
        }
        assert_eq!(serde_json::to_vec(&copy).unwrap(),before);
        assert_eq!(copy.act_as(&c,&[],&body,Some(&seller))["result"],"ok");
        assert!(!copy.offers().contains_key(&key));
        assert_eq!(events(&c,&copy,&seller,event).len(),1);
    }
}
