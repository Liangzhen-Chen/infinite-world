use super::*;
use crate::{game::Action,view::Selection};
use std::{path::Path,time::Instant};

fn session()->Session{
    Session::open(Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap(),
        std::env::temp_dir().join(format!("desktop-r1-{}",std::process::id()))).unwrap()
}
fn op(s:&Session,name:&str)->String{
    s.data.actions.keys().find(|id|s.data.primitive(id).is_some_and(|p|p["op"]==name)).unwrap().clone()
}
fn snapshot(s:&mut Session,id:&str)->Value{
    s.dispatch("snapshot",json!({"route":"menu","seat":id,"body":{"payload":"ui","command":"view"}})).unwrap()
}
fn act(s:&mut Session,id:&str,name:&str,targets:Value)->Value{
    let action=op(s,name);
    s.dispatch("act",json!({"route":"menu","seat":id,"body":{"payload":"act","act":action,"targets":targets}})).unwrap()
}
fn walk(s:&mut Session,id:&str,place:&str){
    let a=&s.game.actors()[id];
    let speed=s.game.ledger().speed(&s.data,id,&a.body);
    let (dt,landing)=s.data.walk(a.site(),a.pos(),place,s.game.minute,speed).unwrap();
    let end=s.game.minute+dt.max(1);
    s.game.begin(&s.data,id,Action::Walk{place:place.into(),landing},end).unwrap();
    s.game.advance(&s.data,end,Some(id)).unwrap();
}
fn post(s:&mut Session,id:&str,minutes:i64,escrow:bool)->String{
    let sample=crate::samples::order();
    let mut choice=Selection::default();
    choice.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    if escrow{choice.lot=Some((id.into(),s.game.payment(id,sample["coin"].as_str().unwrap(),1).unwrap()));}
    choice.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),minutes),("duration".into(),minutes)]);
    s.game.mutate_obligation(&s.data,id,"obligation.post",&choice).unwrap()["id"].as_str().unwrap().into()
}

#[test]
fn desktop_r1_gathering_facts_match_menu_execution_trade_and_restore(){
    let mut s=session();let sample=crate::samples::order();
    let maker=sample["seller"].as_str().unwrap();let worker=sample["buyer"].as_str().unwrap();
    let home=sample["home"].as_str().unwrap();
    let remote=s.data.residents.iter().find(|(_,r)|s.data.places[&r.place].town!=s.data.places[home].town).unwrap().0.clone();
    s.configure(&json!({"seats":[maker,worker,remote]})).unwrap();
    let a=&s.game.actors()[maker];
    let (point,stock,method,_)=s.data.sources.iter().filter(|(p,_)|s.data.places[*p].town==s.data.places[home].town)
        .flat_map(|(point,rows)|rows.iter().filter(|r|!r.vessel&&s.game.limit(&s.data,maker,r).is_ok()).filter_map(|r|{
            let method=s.data.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&r.kind))?.0;
            let route=s.data.walk(a.site(),a.pos(),point,s.game.minute,a.body.speed).ok()?;
            Some((point.clone(),r.stock.clone(),method.clone(),route.0))
        })).min_by_key(|r|r.3).unwrap();
    for id in [maker,worker]{walk(&mut s,id,&point);}
    let contract=post(&mut s,maker,sample["limit"].as_i64().unwrap(),true);
    let mut selection=Selection::default();selection.targets.insert("id".into(),contract.clone());
    s.game.mutate_obligation(&s.data,worker,"obligation.accept",&selection).unwrap();
    let mut offer=Selection::default();
    offer.lot=Some((maker.into(),s.game.payment(maker,sample["coin"].as_str().unwrap(),1).unwrap()));
    offer.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),s.data.day)]);
    s.game.trade(&s.data,maker,"offer.post",&offer).unwrap();
    let offer_id=s.game.posted(s.game.actors().id(maker)).next().unwrap().id.clone();
    let mut work=Selection::default();
    work.targets.extend([("point".into(),point),("stock".into(),stock),("method".into(),method)]);
    work.numbers.insert("minutes".into(),10);
    let (action,dt)=s.game.prepare(&s.data,maker,s.data.primitive(&op(&s,"take")).unwrap(),&work).unwrap();
    assert!(matches!(action,Action::Work{..}));assert!(dt>1);
    let due=s.game.minute+dt;
    s.game.begin(&s.data,maker,action,due).unwrap();
    let expected=json!({"reason":"why_delivery_busy","busySubject":maker,"busyActivity":"gathering",
        "busyUntilDay":due/s.data.day,"busyUntilMinuteOfDay":due%s.data.day,"busyMine":false,"busyCanStop":false});
    let local=snapshot(&mut s,worker);
    assert!(local["scene"]["people"].as_array().unwrap().iter().any(|p|p["id"]==maker&&p["activity"]=="gathering"));
    assert_eq!(local["unavailable"].as_array().unwrap().iter().find(|r|r["slots"]["id"]==contract).unwrap()["facts"],expected);
    let delivery=act(&mut s,worker,"obligation.fulfill",json!({"id":contract,"goods":sample["resource"]}));
    assert_eq!(delivery["facts"],expected);assert_eq!(delivery["advancedMinutes"],0);
    let mut trade_expected=expected.clone();trade_expected["reason"]=json!("why_maker_busy");
    assert_eq!(local["offers"].as_array().unwrap().iter().find(|o|o["id"]==offer_id).unwrap()["makerCannot"]["facts"],trade_expected);
    let trade=act(&mut s,worker,"offer.accept",json!({"offer":offer_id}));
    assert_eq!(trade["facts"],trade_expected);assert_eq!(trade["advancedMinutes"],0);
    let own=snapshot(&mut s,maker);
    let mut own_expected=expected.clone();own_expected.as_object_mut().unwrap().remove("reason");own_expected["busyMine"]=json!(true);
    assert!(own["unavailable"].as_array().unwrap().iter().any(|r|r["code"]=="E-ACT-BUSY"&&r["facts"]==own_expected));
    let own_reply=act(&mut s,maker,"obligation.fulfill",json!({"id":contract}));
    assert_eq!(own_reply["code"],"E-ACT-BUSY");assert_eq!(own_reply["facts"],own_expected);
    let outsider=snapshot(&mut s,&remote);
    assert!(!outsider.to_string().contains(&format!("\"busySubject\":\"{maker}\"")));
    let remote_reply=act(&mut s,&remote,"offer.accept",json!({"offer":offer_id}));
    assert!(remote_reply["facts"].get("busySubject").is_none());
    let bytes=s.encode(&s.game,0).unwrap();s.game=s.restore(&bytes).unwrap();
    assert_eq!(bytes,s.encode(&s.game,0).unwrap());
    assert_eq!(snapshot(&mut s,worker)["unavailable"],local["unavailable"]);
    s.game.advance(&s.data,due,Some(maker)).unwrap();
    assert!(s.game.actors()[maker].activity().is_none());
    let done=snapshot(&mut s,worker);
    assert!(done["scene"]["people"].as_array().unwrap().iter().any(|p|p["id"]==maker&&p["activity"]=="idle"));
    s.game.verify_invariants(&s.data).unwrap();
}

#[test]
fn desktop_r1_travelling_is_self_visible_and_stoppable_without_remote_leak(){
    let mut s=session();let sample=crate::samples::order();
    let maker=sample["seller"].as_str().unwrap();let worker=sample["buyer"].as_str().unwrap();
    s.configure(&json!({"seats":[maker,worker]})).unwrap();
    let mut offer=Selection::default();
    offer.lot=Some((maker.into(),s.game.payment(maker,sample["coin"].as_str().unwrap(),1).unwrap()));
    offer.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),s.data.day)]);
    s.game.trade(&s.data,maker,"offer.post",&offer).unwrap();
    let away_offer=s.game.posted(s.game.actors().id(maker)).next().unwrap().id.clone();
    let a=&s.game.actors()[maker];
    let speed=s.game.ledger().speed(&s.data,maker,&a.body);
    let menu=s.game.menu(&s.data,&[],Some(maker));
    let (place,(dt,landing))=menu.rows.iter().find(|r|r["op"]=="walk").unwrap()["slots"]["place"].as_array().unwrap()
        .iter().filter_map(|p|s.data.walk(a.site(),a.pos(),p.as_str().unwrap(),s.game.minute,speed).ok()
            .map(|route|(p.as_str().unwrap().to_owned(),route))).max_by_key(|(_,r)|r.0).unwrap();
    assert!(dt>1);let start=s.game.minute;let due=start+dt;
    s.game.begin(&s.data,maker,Action::Walk{place:place.clone(),landing},due).unwrap();
    let expected=json!({"busySubject":maker,"busyActivity":"walking","busyUntilDay":due/s.data.day,
        "busyUntilMinuteOfDay":due%s.data.day,"busyMine":true,"busyCanStop":true});
    let own=snapshot(&mut s,maker);
    assert!(own["unavailable"].as_array().unwrap().iter().any(|r|r["code"]=="E-ACT-BUSY"&&r["facts"]==expected));
    let refused=act(&mut s,maker,"obligation.post",json!({}));assert_eq!(refused["facts"],expected);
    let other=snapshot(&mut s,worker);
    assert!(!other["scene"]["people"].as_array().unwrap().iter().any(|p|p["id"]==maker));
    assert!(!other.to_string().contains(&format!("\"busySubject\":\"{maker}\"")));
    assert!(s.game.offers().get(&away_offer).is_none());
    assert!(!other["offers"].as_array().unwrap().iter().any(|o|o["id"]==away_offer));
    let hidden=act(&mut s,worker,"offer.accept",json!({"offer":away_offer}));
    assert_eq!(hidden["result"],"rejected");assert_eq!(hidden["advancedMinutes"],0);
    for key in ["busySubject","busyActivity","busyUntilDay","busyUntilMinuteOfDay","busyMine","busyCanStop"]{
        assert!(hidden["facts"].get(key).is_none(),"{hidden}");
    }
    let bytes=s.encode(&s.game,0).unwrap();s.game=s.restore(&bytes).unwrap();
    assert_eq!(snapshot(&mut s,maker)["unavailable"],own["unavailable"]);
    let action=op(&s,"walk");
    let stop=s.dispatch("act",json!({"route":"menu","seat":maker,"body":{"payload":"act","act":action,
        "targets":{"place":place},"stop":true}})).unwrap();
    assert_eq!(stop["result"],"ok");assert_eq!(stop["advancedMinutes"],0);
    assert_eq!(s.game.minute,start);assert_eq!(s.game.actors()[maker].site(),sample["home"].as_str().unwrap());
    assert!(s.game.actors()[maker].activity().is_none());
    s.game.verify_invariants(&s.data).unwrap();
}

#[test]
fn desktop_r1_expiry_refunds_only_escrow_and_retains_the_actual_publisher_view(){
    for escrow in [false,true]{
        let mut s=session();let sample=crate::samples::order();
        let maker=sample["seller"].as_str().unwrap();let worker=sample["buyer"].as_str().unwrap();
        let coin=sample["coin"].as_str().unwrap();
        s.configure(&json!({"seats":[maker,worker]})).unwrap();
        let money=|g:&Game|g.ledger().carried(maker).filter(|l|l.resource==coin&&l.spendable).map(|l|l.qty).sum::<i128>();
        let before=money(&s.game);let totals=s.game.ledger().opening_totals(&s.data).unwrap();
        let key=post(&mut s,maker,1,escrow);
        assert_eq!(money(&s.game),before-i128::from(escrow));
        s.game.advance(&s.data,s.game.minute+1,Some(maker)).unwrap();
        assert_eq!(money(&s.game),before);assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),totals);
        let view=snapshot(&mut s,maker);
        let event=&view["memory"]["records"].as_array().unwrap().iter().find(|r|r["event"]["type"]=="expireAgreement").unwrap()["event"];
        assert_eq!(event["actor"],maker);
        if escrow{assert_eq!(event["wanted"],coin);assert_eq!(event["wantedQuantity"]["qty"],"1");}
        else{assert!(event.get("wantedQuantity").is_none());}
        let expired=act(&mut s,worker,"obligation.accept",json!({"id":key}));
        assert_eq!(expired["facts"],json!({"reason":"why_accept_expired"}));assert_eq!(expired["advancedMinutes"],0);
        let bytes=s.encode(&s.game,0).unwrap();s.game=s.restore(&bytes).unwrap();
        assert_eq!(bytes,s.encode(&s.game,0).unwrap());
        assert_eq!(snapshot(&mut s,maker)["memory"],view["memory"]);
        s.game.verify_invariants(&s.data).unwrap();
    }
}

// 原生 CI 已有 --show-output；只测真实动作生成的同一事件序列，不改工作流。
#[test]
fn desktop_r1_event_writes_report_same_input_global_and_per_witness_cost(){
    let mut s=session();let sample=crate::samples::order();
    let ids=[sample["seller"].as_str().unwrap(),sample["buyer"].as_str().unwrap()];
    s.configure(&json!({"seats":ids})).unwrap();
    let mut inputs=Vec::new();
    for _ in 0..s.data.day/2+1{
        for id in ids{
            let mut choice=Selection::default();
            choice.lot=Some((id.into(),s.game.payment(id,sample["coin"].as_str().unwrap(),1).unwrap()));
            choice.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
            choice.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),s.data.day)]);
            s.game.trade(&s.data,id,"offer.post",&choice).unwrap();inputs.push(s.game.events.last().unwrap().clone());
            let offer=s.game.posted(s.game.actors().id(id)).next().unwrap().id.clone();
            let mut cancel=Selection::default();cancel.targets.insert("offer".into(),offer);
            s.game.trade(&s.data,id,"offer.cancel",&cancel).unwrap();inputs.push(s.game.events.last().unwrap().clone());
        }
    }
    for seats in [1,2]{
        let rows=inputs.iter().filter(|r|seats==2||r["audience"].get(ids[0]).is_some()).cloned().collect::<Vec<_>>();
        let hash=digest(serde_json::to_vec(&rows).unwrap());
        for round in 0..3{
            for global in if round%2==0{[true,false]}else{[false,true]}{
                s.game.events.clear();
                let start=Instant::now();
                for row in &rows{
                    if global{
                        // 317909974:game.rs log_event 的原全局队列路径。
                        s.game.metrics.event_count+=1;
                        if s.game.events.len()>=s.data.day as usize{s.game.events.remove(0);}
                        s.game.events.push(row.clone());
                    }else{s.game.log_event(&s.data,row.clone());}
                }
                let micros=start.elapsed().as_micros();
                let counts=ids.map(|id|s.game.events.iter().filter(|r|r["audience"].get(id).is_some()).count());
                if !global{assert_eq!(counts[0],s.data.day as usize);if seats==2{assert_eq!(counts[1],s.data.day as usize);}}
                assert!(s.game.events.len()<=seats*s.data.day as usize);
                println!("EVENT-WRITE {}",json!({"baseline":"317909974","algorithm":if global{"global"}else{"per-witness"},
                    "seats":seats,"round":round,"inputSha256":hash,"writes":rows.len(),"micros":micros,
                    "retained":s.game.events.len(),"witnessCounts":counts}));
            }
        }
    }
}

#[test]
fn desktop_r1_busy_facts_use_existing_scalar_wire_contract(){
    let wire:Value=serde_json::from_slice(&std::fs::read("../world/schema/wire-v1.json").unwrap()).unwrap();
    let mut reply=json!({"result":"rejected","code":"E-ACT-BUSY","facts":{"busySubject":"observer",
        "busyActivity":"walking","busyUntilDay":0,"busyUntilMinuteOfDay":10,"busyMine":true,"busyCanStop":true}});
    assert!(valid(&wire,"reply-result-v1",&reply));
    reply["facts"]["busyUntilDay"]=json!({"day":0});
    assert!(!valid(&wire,"reply-result-v1",&reply));
}
