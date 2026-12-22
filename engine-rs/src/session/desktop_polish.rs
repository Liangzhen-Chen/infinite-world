use super::*;
use crate::view::Selection;
use std::path::Path;

fn session()->Session{
    Session::open(Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap(),
        std::env::temp_dir().join(format!("desktop-polish-{}",std::process::id()))).unwrap()
}

#[test]
fn desktop_polish_event_windows_are_per_witness_and_roundtrip(){
    let mut s=session();
    let sample=crate::samples::order();
    let quiet=sample["seller"].as_str().unwrap();
    let noisy=sample["buyer"].as_str().unwrap();
    let remote=s.data.residents.iter().find(|(_,r)|s.data.places[&r.place].town!=s.data.places[sample["home"].as_str().unwrap()].town).unwrap().0.clone();
    s.configure(&json!({"seats":[quiet,noisy,remote]})).unwrap();
    let mut terms=Selection::default();
    terms.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    terms.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),30),("duration".into(),30)]);
    let r=s.game.mutate_obligation(&s.data,quiet,"obligation.post",&terms).unwrap();
    let mut accept=Selection::default();
    accept.targets.insert("id".into(),r["id"].as_str().unwrap().into());
    s.game.mutate_obligation(&s.data,noisy,"obligation.accept",&accept).unwrap();
    let quiet_before=s.game.memory_batch(&s.data,quiet);
    let remote_before=s.game.memory_batch(&s.data,&remote);
    let mut offer=Selection::default();
    offer.lot=Some((noisy.into(),s.game.payment(noisy,sample["coin"].as_str().unwrap(),1).unwrap()));
    offer.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),30)]);
    for _ in 0..s.data.day{
        s.game.trade(&s.data,noisy,"offer.post",&offer).unwrap();
        let key=s.game.posted(s.game.actors().id(noisy)).next().unwrap().id.clone();
        let mut cancel=Selection::default();cancel.targets.insert("offer".into(),key);
        s.game.trade(&s.data,noisy,"offer.cancel",&cancel).unwrap();
    }
    assert_eq!(s.game.memory_batch(&s.data,quiet),quiet_before);
    assert_eq!(s.game.memory_batch(&s.data,&remote),remote_before);
    assert_eq!(s.game.events.iter().filter(|e|e["audience"].get(noisy).is_some()).count(),s.data.day as usize);
    let shared=s.game.events.iter().filter(|e|e["fact"]["Agreement"]["action"]=="acceptAgreement").collect::<Vec<_>>();
    assert_eq!(shared.len(),1);
    assert!(shared[0]["audience"].get(quiet).is_some());
    assert!(shared[0]["audience"].get(noisy).is_none());
    assert!(s.game.events.len()>s.data.day as usize);
    s.game.verify_invariants(&s.data).unwrap();
    let bytes=s.encode(&s.game,0).unwrap();
    s.game=s.restore(&bytes).unwrap();
    assert_eq!(bytes,s.encode(&s.game,0).unwrap());
    assert_eq!(s.game.memory_batch(&s.data,quiet),quiet_before);
    let mut forged=json!(s.game);
    let extra=forged["events"].as_array().unwrap().iter().find(|e|e["audience"].get(noisy).is_some()).unwrap().clone();
    forged["events"].as_array_mut().unwrap().push(extra);
    assert!(s.checked_state(serde_json::from_value(forged).unwrap()).is_err());
}

#[test]
fn desktop_polish_late_acceptance_uses_its_own_reason_in_menu_and_execution(){
    let mut s=session();let sample=crate::samples::order();
    let maker=sample["seller"].as_str().unwrap();let worker=sample["buyer"].as_str().unwrap();
    s.configure(&json!({"seats":[maker,worker]})).unwrap();
    let mut post=Selection::default();post.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    post.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),1),("duration".into(),5)]);
    let r=s.game.mutate_obligation(&s.data,maker,"obligation.post",&post).unwrap();
    assert_eq!(s.game.step(&s.data,1)["result"],"ok");
    let mut select=Selection::default();select.targets.insert("id".into(),r["id"].as_str().unwrap().into());
    assert_eq!(s.game.mutate_obligation(&s.data,worker,"obligation.accept",&select),Err("why_accept_expired"));
    let action=s.data.actions.keys().find(|k|s.data.primitive(k).is_some_and(|p|p["op"]=="obligation.accept")).unwrap().clone();
    let body=json!({"payload":"act","act":action,"targets":{"id":r["id"]}});
    assert_eq!(s.game.menu(&s.data,&[],Some(worker)).choose(&action,&body).err(),Some("why_accept_expired"));
    let reply=s.dispatch("act",json!({"route":"menu","seat":worker,"body":body})).unwrap();
    assert_eq!(reply["facts"]["reason"],"why_accept_expired");
    assert_eq!(reply["advancedMinutes"],0);
}

#[test]
fn desktop_polish_busy_activity_is_visible_only_in_the_current_scene(){
    let mut s=session();let sample=crate::samples::order();
    let maker=sample["seller"].as_str().unwrap();let worker=sample["buyer"].as_str().unwrap();
    let remote=s.data.residents.iter().find(|(_,r)|s.data.places[&r.place].town!=s.data.places[sample["home"].as_str().unwrap()].town).unwrap().0.clone();
    s.configure(&json!({"seats":[maker,worker,remote]})).unwrap();
    let mut post=Selection::default();post.targets.insert("want".into(),sample["resource"].as_str().unwrap().into());
    post.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),30),("duration".into(),30)]);
    let r=s.game.mutate_obligation(&s.data,maker,"obligation.post",&post).unwrap();
    let mut choice=Selection::default();choice.targets.insert("id".into(),r["id"].as_str().unwrap().into());
    s.game.mutate_obligation(&s.data,worker,"obligation.accept",&choice).unwrap();
    s.game.begin(&s.data,maker,crate::game::Action::Sleep,s.game.minute+10).unwrap();
    let snapshot=|s:&mut Session,seat:&str|s.dispatch("snapshot",json!({"route":"menu","seat":seat,"body":{"payload":"ui","command":"view"}})).unwrap();
    let local=snapshot(&mut s,worker);
    assert!(local["scene"]["people"].as_array().unwrap().iter().any(|p|p["id"]==maker&&p["activity"]=="sleeping"));
    assert!(local["unavailable"].as_array().unwrap().iter().any(|r|r["facts"]["reason"]=="why_delivery_asleep"));
    let distant=snapshot(&mut s,&remote);
    assert!(!distant["scene"]["people"].as_array().unwrap().iter().any(|p|p["id"]==maker));
    assert!(!distant["unavailable"].as_array().unwrap().iter().any(|r|r["slots"]["id"]==choice.targets["id"]));
}
