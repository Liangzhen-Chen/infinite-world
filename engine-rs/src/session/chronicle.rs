use super::*;
use crate::{game::Action,ledger::{Leg,Source}};
use std::path::Path;

fn session()->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("county-memory-{}",std::process::id()))).unwrap()
}
fn memory(s:&mut Session,id:&str)->Vec<Value>{
    let v=s.dispatch("snapshot",json!({"route":"menu","seat":id,"body":{"payload":"ui","command":"view"}})).unwrap();
    assert_eq!(v["memory"]["observerId"],id);
    v["memory"]["records"].as_array().unwrap().clone()
}

#[test]
fn household_heat_is_witnessed_at_payment_not_inferred_from_balance(){
    let mut s=session();
    let order=crate::samples::order();
    let (actor,other)=(order["seller"].as_str().unwrap(),order["buyer"].as_str().unwrap());
    let home=order["home"].as_str().unwrap();
    let house=order["house"].as_str().unwrap();
    let outsider=s.data.residents.iter().find(|(_,r)|s.data.places[&r.place].town!=s.data.places[home].town).unwrap().0.clone();
    s.configure(&json!({"seats":[actor,other,outsider]})).unwrap();
    let c=&s.data;
    let source=c.sources.values().flatten().find(|r|c.usage.home.fuels.contains_key(&r.product)&&r.qty!="0").unwrap();
    let fuel=source.product.clone();
    let leg=Leg{from:Source::Field(source.unit.clone(),source.stock.clone()),resource:fuel.clone(),qty:1,
        to:Some((house.into(),Some(home.into())))};
    s.game.post(c,&[leg]).unwrap();
    let start=s.game.minute;
    let end=start+c.day/4;
    let opening=s.game.ledger().opening_totals(c).unwrap();
    let town=c.places[home].town.as_ref().unwrap();
    assert!(crate::environment::fixed(&c.season(town,start/c.day).unwrap().1["warmth"],crate::body::UNIT)<c.usage.home.comfort);
    s.game.begin(c,actor,Action::Sleep,end).unwrap();
    s.game.advance(c,end,None).unwrap();
    assert_eq!(opening,s.game.ledger().opening_totals(c).unwrap());
    assert_eq!(s.game.ledger().held(house).filter(|(_,l)|l.resource==fuel).map(|(_,l)|l.qty).sum::<i128>(),0);
    let bytes=s.encode(&s.game,0).unwrap();
    let burning=|v:&Value|v["event"]["type"]=="notice_heating"&&v["event"]["actor"]==actor;
    let seen=memory(&mut s,other);
    for (rows,source) in [(&seen,"firsthand"),(&memory(&mut s,actor),"self")]{
        let fire=rows.iter().filter(|v|burning(v)).collect::<Vec<_>>();
        assert_eq!(fire.len(),1);
        assert_eq!(fire[0]["source"],source);
        assert_eq!(fire[0]["event"]["item"],fuel);
        assert_eq!(fire[0]["event"]["itemQuantity"]["qty"],"1");
        assert_eq!(fire[0]["at"]["minute"],end);
        assert_eq!(fire[0]["event"]["started"],json!({"day":start/s.data.day,"minuteOfDay":start%s.data.day}));
        let duration=fire[0]["event"]["duration"].as_i64().unwrap();
        assert!((1..=end-start).contains(&duration));
    }
    assert!(!memory(&mut s,&outsider).iter().any(burning));
    assert_eq!(bytes,s.encode(&s.game,0).unwrap());
    s.game=s.restore(&bytes).unwrap();
    assert_eq!(memory(&mut s,other),seen);
    let mut forged=json!(s.game);
    let row=forged["events"].as_array_mut().unwrap().iter_mut().find(|e|e["code"]=="notice_heating"&&e["actor"]==actor).unwrap();
    row["audience"][&outsider]=json!(1);
    assert!(s.checked_state(serde_json::from_value(forged).unwrap()).is_err());
}

#[test]
fn private_reply_waits_for_hearing_and_never_becomes_a_public_price(){
    let mut s=session();
    let sample=crate::samples::order();
    let speaker=sample["seller"].as_str().unwrap();
    let listener=sample["buyer"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    let raw=sample["resource"].as_str().unwrap();
    let house=sample["house"].as_str().unwrap();
    s.configure(&json!({"seats":[speaker,listener]})).unwrap();
    let key=s.game.ledger().held(house).find(|(_,l)|l.resource==raw).unwrap().0.clone();
    let end=s.game.minute+s.data.parameters.stow_minutes;
    s.game.begin(&s.data,listener,Action::Stow{direction:crate::data::Direction::Pick,
        owner:house.into(),key,qty:1,to:None},end).unwrap();
    s.game.advance(&s.data,end,None).unwrap();
    let mut post=crate::view::Selection::default();
    post.lot=Some((listener.into(),s.game.payment(listener,raw,1).unwrap()));
    post.targets.insert("want".into(),coin.into());
    post.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),s.data.parameters.expiry)]);
    s.game.trade(&s.data,listener,"offer.post",&post).unwrap();
    let key=s.game.posted(s.game.actors().id(listener)).next().unwrap().id.clone();
    let mut reply=crate::view::Selection::default();
    reply.targets.insert("offer".into(),key);
    reply.lot=Some((speaker.into(),s.game.payment(speaker,coin,1).unwrap()));
    reply.numbers.extend([("qty".into(),1),("wantQty".into(),1)]);
    s.game.trade(&s.data,speaker,"offer.counter",&reply).unwrap();
    let heard=|v:&Value|v["source"]=="heard"&&v["event"]["actor"]==speaker;
    assert!(!memory(&mut s,listener).iter().any(heard));
    let due=s.game.minute+s.data.parameters.turn;
    s.game.advance(&s.data,due,None).unwrap();
    let rows=memory(&mut s,listener);
    let replies=rows.iter().filter(|v|heard(v)).collect::<Vec<_>>();
    assert_eq!(replies.len(),1);
    assert_eq!(replies[0]["at"]["minute"],due);
    assert_eq!(replies[0]["event"]["type"],"negotiate");
    assert!(!rows.iter().any(|r|r["kind"]=="price"&&r["item"]==raw));
    let bytes=s.encode(&s.game,0).unwrap();
    s.game=s.restore(&bytes).unwrap();
    assert_eq!(memory(&mut s,listener),rows);
    let mut accept=crate::view::Selection::default();
    let key=s.game.talks(listener).find(|o|o.maker==speaker).unwrap().id.clone();
    accept.targets.insert("offer".into(),key);
    s.game.trade(&s.data,listener,"offer.accept",&accept).unwrap();
    let shared=s.game.events.iter().filter(|e|e["fact"]["Exchange"]["deal"]==true).collect::<Vec<_>>();
    assert_eq!(shared.len(),1);
    assert_eq!(shared[0]["audience"].as_object().unwrap().len(),2);
    let bytes=s.encode(&s.game,0).unwrap();
    for (who,peer,pay,receive) in [(speaker,listener,coin,raw),(listener,speaker,raw,coin)]{
        let rows=memory(&mut s,who);
        let deal=rows.iter().find(|v|v["event"]["type"]=="trade").unwrap();
        assert_eq!(deal["source"],"self");
        assert_eq!(deal["event"]["actor"],who);
        assert_eq!(deal["event"]["counterparty"],peer);
        assert_eq!(deal["event"]["item"],pay);
        assert_eq!(deal["event"]["wanted"],receive);
        s.game=s.restore(&bytes).unwrap();
        assert_eq!(memory(&mut s,who),rows);
    }
}

#[test]
fn rollback_ignores_corrupt_header_and_unrelated_live_clock(){
    let mut s=session();
    let seats=json!({"seats":[crate::samples::order()["buyer"]]});
    s.configure(&seats).unwrap();
    let request=|op:&str|json!({"payload":"act","save":op,"saveSlot":0});
    let start=s.game.minute;
    s.storage("menu",&request("save")).unwrap();
    assert_eq!(s.game.step(&s.data,1)["result"],"ok");
    s.storage("menu",&request("save")).unwrap();
    s.redate(0,start+s.data.day);
    assert_eq!(s.game.step(&s.data,1)["result"],"ok");
    let warm=s.storage("menu",&request("load")).unwrap();
    assert_eq!(warm["save"]["clockMinute"],start);
    assert_eq!(warm["save"]["rollbackMinutes"],1);
    let mut cold=session();
    cold.configure(&seats).unwrap();
    let restored=cold.storage("menu",&request("load")).unwrap();
    assert_eq!(restored["save"]["previous"],true);
    assert_eq!(restored["save"]["day"],start/cold.data.day);
    assert_eq!(restored["save"]["minuteOfDay"],start%cold.data.day);
    assert!(restored["save"].get("rollbackMinutes").is_none());
    for name in ["manifest.prev.json","manifest.json"]{fs::remove_file(s.root.join("slot-0").join(name)).unwrap();}
    fs::remove_dir_all(s.root.join("slot-0")).unwrap();
}

#[test]
fn terms_use_acceptance_deadline_and_reject_late_delivery(){
    let mut s=session();
    let order=crate::samples::order();
    let maker=order["seller"].as_str().unwrap();
    let worker=order["buyer"].as_str().unwrap();
    s.configure(&json!({"seats":[maker,worker]})).unwrap();
    let act=|s:&mut Session,seat:&str,op:&str,mut body:Value|{
        let action=s.data.actions.keys().find(|id|s.data.primitive(id).is_some_and(|p|p["op"]==op)).unwrap();
        body["act"]=json!(action);
        body["payload"]=json!("act");
        s.dispatch("act",json!({"route":"menu","seat":seat,"body":body})).unwrap()
    };
    let r=act(&mut s,maker,"obligation.post",json!({"targets":{"want":order["resource"]},
        "numbers":{"qty":2,"reward":1,"minutes":30,"duration":5}}));
    assert_eq!(r["result"],"ok","{r}");
    let terms=|s:&mut Session,who:&str|memory(s,who).into_iter().find(|v|v["agreement"]["id"]==r["facts"]["id"]);
    assert!(terms(&mut s,worker).is_none());
    let choice=json!({"targets":{"id":r["facts"]["id"]}});
    assert_eq!(act(&mut s,worker,"obligation.accept",choice.clone())["result"],"ok");
    for left in (0..=5).rev(){
        for id in [maker,worker]{
            let entry=terms(&mut s,id).unwrap();
            let row=&entry["agreement"];
            assert_eq!(row["counterparty"],worker);
            assert_eq!(row["place"],order["home"]);
            if left>0{
                assert_eq!(row["expiresIn"],left);
                assert_eq!(row["status"],"active");
            }else{
                assert_eq!(row["status"],"breached");
                assert!(row["expiresIn"].is_null());
            }
        }
        if left>0{assert_eq!(s.game.step(&s.data,1)["result"],"ok");}
    }
    assert_eq!(act(&mut s,worker,"obligation.fulfill",choice)["facts"]["reason"],"why_delivery_expired");
    let bytes=s.encode(&s.game,0).unwrap();
    for id in [maker,worker]{
        let rows=memory(&mut s,id);
        for event in ["acceptAgreement","breachAgreement"]{
            let actions=rows.iter().filter(|v|v["event"]["type"]==event).collect::<Vec<_>>();
            assert_eq!(actions.len(),1);
            assert_eq!(actions[0]["event"]["actor"],worker);
        }
        assert!(rows.iter().any(|v|v["interaction"]["type"]=="breachAgreement"));
        s.game=s.restore(&bytes).unwrap();
        assert_eq!(rows,memory(&mut s,id));
    }
}

#[test]
fn revisited_home_outlasts_a_single_sighting_even_after_restore(){
    let mut s=session();
    let order=crate::samples::order();
    let id=order["buyer"].as_str().unwrap();
    s.configure(&json!({"seats":[id]})).unwrap();
    let first=s.encode(&s.game,0).unwrap();
    assert_eq!(s.game.step(&s.data,1)["result"],"ok");
    s.game.observe(&s.data,id,true);
    let twice=s.encode(&s.game,0).unwrap();
    let later=s.game.minute+s.data.parameters.stability+1;
    for (bytes,fresh) in [(&first,false),(&twice,true)]{
        let mut game=s.restore(bytes).unwrap();
        // 只隔离考察同一批观察的衰减，不执行额外到访或现场刷新。
        game.minute=later;
        let before=game.memory_batch(&s.data,id);
        game.daily_memory(&s.data);
        let after=game.memory_batch(&s.data,id);
        assert_eq!(before,after);
        let rows=after["records"].as_array().unwrap();
        assert_eq!(rows.iter().any(|r|r["kind"]=="visit"&&r["place"]==order["home"]),fresh);
        assert!(!rows.iter().any(|r|r["event"]["type"]=="arrive"));
    }
}

#[test]
fn interrupted_sleep_has_one_start_and_one_actual_wake(){
    let mut s=session();
    let order=crate::samples::order();
    let id=order["buyer"].as_str().unwrap();
    s.configure(&json!({"seats":[id]})).unwrap();
    let start=s.game.minute;
    s.game.begin(&s.data,id,Action::Sleep,start+s.data.day/4).unwrap();
    s.game.advance(&s.data,start+1,None).unwrap();
    s.game.interrupt(&s.data,id).unwrap();
    let rows=memory(&mut s,id);
    let rest=rows.iter().filter(|v|matches!(v["event"]["type"].as_str(),Some("sleep"|"awaken"|"stop"))).collect::<Vec<_>>();
    assert_eq!(rest.len(),2);
    assert_eq!(rest[0]["event"]["type"],"sleep");
    assert_eq!(rest[0]["at"]["minute"],start);
    assert_eq!(rest[1]["event"]["type"],"awaken");
    assert_eq!(rest[1]["event"]["duration"],1);
    assert_eq!(rest[1]["at"]["minute"],start+1);
    let bytes=s.encode(&s.game,0).unwrap();
    s.game=s.restore(&bytes).unwrap();
    assert_eq!(memory(&mut s,id),rows);
}

#[test]
fn dawn_arrival_stays_visible_through_restore_without_renewing(){
    let mut s=session();
    let opening=&s.d.initial.opening;
    let start=json!({"payload":"act","act":opening[0]["act"],"stateSeq":0});
    assert_eq!(s.game.act(&s.data,opening,&start)["result"],"ok");
    let choice=s.game.birth.as_ref().unwrap();
    let id=s.data.birth(choice).unwrap().subject.clone();
    let at=s.game.minute;
    let actor=&s.game.actors()[id.as_str()];
    let site=actor.location();
    let place=s.data.geo.name(site).to_owned();
    let first=actor.observations.iter().find(|o|o.site==site).unwrap().opening.unwrap();

    let snapshot=|s:&mut Session|{
        let v=s.dispatch("snapshot",json!({"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap();
        assert_eq!(v["memory"]["observerId"],id);
        v["memory"]["records"].as_array().unwrap().clone()
    };
    let arrival=|row:&Value|row["event"]["type"]=="arrive";
    let check_arrival=|rows:&[Value]|{
        let seen:Vec<_>=rows.iter().filter(|r|arrival(r)).collect();
        assert_eq!(seen.len(),1);
        let row=seen[0];
        assert_eq!(row["event"]["actor"],id);
        assert_eq!(row["event"]["place"],place);
        assert_eq!(row["at"]["minute"],at);
        assert_eq!(row["at"]["sequence"],first);
    };

    check_arrival(&snapshot(&mut s));
    let first_package=s.encode(&s.game,0).unwrap();
    assert_eq!(s.game.step(&s.data,1)["result"],"ok");
    s.game.observe(&s.data,id.as_str(),true);
    let live=snapshot(&mut s);
    check_arrival(&live);
    assert!(live.iter().any(|r|r["kind"]=="visit"&&r["place"]==place&&r["at"]["minute"]==at+1));
    let revisited_package=s.encode(&s.game,0).unwrap();
    s.game=s.restore(&revisited_package).unwrap();
    let restored=snapshot(&mut s);
    check_arrival(&restored);
    assert_eq!(restored,live);
    assert_eq!(s.encode(&s.game,0).unwrap(),revisited_package);

    // 单独核记忆期限，不让这段间隔内的动作或生理变化改变被测记录。
    let limit=at+s.data.parameters.stability;
    s.game.minute=limit;
    check_arrival(s.game.memory_batch(&s.data,&id)["records"].as_array().unwrap());
    s.game.minute=limit+1;
    let late=s.game.memory_batch(&s.data,&id);
    let late=late["records"].as_array().unwrap();
    assert!(!late.iter().any(arrival));
    assert!(late.iter().any(|r|r["kind"]=="visit"&&r["place"]==place));

    let mut swept=s.restore(&first_package).unwrap();
    swept.minute=limit+1;
    swept.daily_memory(&s.data);
    assert!(swept.actors()[id.as_str()].observations.iter().all(|o|o.site!=site));
    swept.observe(&s.data,id.as_str(),true);
    let again=swept.memory_batch(&s.data,&id);
    let again=again["records"].as_array().unwrap();
    assert!(!again.iter().any(arrival));
    assert!(again.iter().any(|r|r["kind"]=="visit"&&r["place"]==place));
}
