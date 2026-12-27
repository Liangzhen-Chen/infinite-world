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
    refused(&c,&mut agreed,&buyer,&key,"why_maker_not_enough");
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
fn departure_and_sleep_warn_before_recording_and_a_local_step_closes_the_stall(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let key=post(&c,&mut g,&seller,&good,1,&money,1);
    let mut local=restore(&c,&g);
    let a=&g.actors()[&seller];
    let step=Action::Walk{place:a.site().clone(),landing:a.pos().clone()};
    let due=g.minute+1;
    local.begin(&c,&seller,step,due).unwrap();
    assert!(!local.offers().contains_key(&key));
    assert_eq!(events(&c,&local,&seller,"closedOnDeparture").len(),1);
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
        assert!(ui["stall"].get("previewTarget").is_none());
        assert_eq!(ui["stall"]["sleep"],true);
        let offset=copy.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view",
            "previewOffset":{"x":1,"y":0}}),Some(&seller));
        let cell=json!({"x":pos.x+1,"y":pos.y});
        assert_eq!(offset["stall"]["previewTarget"],cell);
        assert_eq!(offset["stall"]["leaving"],c.leaves_by_cell(&copy.perceive(&c,&seller),pos,&cell));
        let ambiguous=copy.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view",
            "previewCell":{"x":pos.x,"y":pos.y},"previewOffset":{"x":1,"y":0}}),Some(&seller));
        assert_eq!(ambiguous,crate::wire::rejected("E-WIRE-ENVELOPE"));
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
