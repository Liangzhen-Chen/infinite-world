use super::*;
use crate::{data::Direction,game::Action,ledger::Source};
use std::path::Path;

fn command(s:&Session,id:&str,op:&str,targets:&[(&str,&str)],numbers:Value)->Value{
    let menu=s.game.menu(&s.data,&[],Some(id));
    let row=menu.rows.iter().find(|row|{
        let primitive=s.data.primitive(row["act"].as_str().unwrap()).unwrap();
        primitive["op"]==op && (op!="stow"||s.data.direction(primitive)==Some(Direction::Pick))
    }).unwrap();
    let mut slots=json!({});
    for &(name,value) in targets{
        slots[name]=json!(row["slots"][name].as_array().unwrap().iter().position(|v|v==value).unwrap());
    }
    json!({"seat":id,"route":"menu","body":{"payload":"act","act":row["act"],"stateSeq":s.game.seq(),"slots":slots,"numbers":numbers}})
}

#[test]
fn panic_discards_partial_payment_and_only_verified_saves_recover(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("county-fault-{}",std::process::id()))).unwrap();
    let [a,b,x,y]:[String;4]=crate::game::Game::trade_sample(false);
    s.configure(&json!({"seats":[a,b]})).unwrap();
    for (id,g) in [(&a,&x),(&b,&y)]{
        let cmd=command(&s,id,"stow",&[("goods",g)],json!({"qty":2}));
        let r=s.dispatch("act",cmd).unwrap();
        assert_eq!(r["result"],"ok","{r}");
    }
    let post=command(&s,&a,"offer.post",&[("goods",&x),("want",&y)],json!({"qty":1,"wantQty":1,"minutes":s.data.parameters.expiry}));
    assert_eq!(s.dispatch("act",post).unwrap()["result"],"ok");
    let offer=s.game.offers().values().find(|o|o.maker==a&&o.give==x).unwrap().id.clone();
    let accept=command(&s,&b,"offer.accept",&[("offer",&offer)],json!({}));
    let storage=|op:&str,n:i64|json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":n}});
    let save=storage("save",0);
    let load=storage("load",0);
    let step=json!({"minutes":1});
    let snapshot=json!({"seat":a,"route":"menu","body":{"payload":"ui","command":"view"}});
    let boundary=(s.game.minute,s.game.seq());
    assert_eq!(s.dispatch("act",save.clone()).unwrap()["result"],"ok");
    let bytes=s.encode(&s.game,0).unwrap();
    let mut control=s.restore(&bytes).unwrap();
    assert_eq!(control.act_as(&s.data,&[],&accept["body"],Some(&b))["result"],"ok");
    let paid=s.encode(&control,0).unwrap();
    assert!(!control.offers().contains_key(&offer));
    let failure=json!({"result":"error","code":"E-ENGINE-FAULT"});
    s.game.fail_exchange=true;
    assert_eq!(s.dispatch("act",accept.clone()).unwrap(),failure);
    assert_eq!(s.fault,Some(boundary));
    assert!(s.game.offers().is_empty()&&s.game.actors().is_empty()&&s.game.ledger().goods().is_empty());
    for (method,cmd) in [("snapshot",snapshot),("step",step.clone()),("act",accept.clone()),("act",save)]{
        assert_eq!(s.dispatch(method,cmd).unwrap(),failure);
    }
    let import=|text:&str|json!({"route":"save_import","body":{"slot":0,"bytes":text}});
    let mut wrong=s.restore(&bytes).unwrap();
    wrong.corrupt_quantity();
    let inconsistent=s.encode(&wrong,0).unwrap();
    for broken in ["{}",&bytes[..bytes.len()-4],inconsistent.as_str()]{
        assert_eq!(s.dispatch("act",import(broken)).unwrap()["code"],CORRUPT);
        assert_eq!(s.fault,Some(boundary));
        assert_eq!(s.dispatch("step",step.clone()).unwrap(),failure);
    }
    assert_eq!(s.stored(0,"manifest.json").unwrap(),bytes);
    assert_eq!(s.dispatch("act",storage("load",s.slots)).unwrap()["code"],SLOT);
    assert_eq!(s.dispatch("step",step.clone()).unwrap(),failure);
    assert_eq!(s.dispatch("act",load.clone()).unwrap()["result"],"ok");
    assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
    assert_eq!(s.dispatch("act",accept.clone()).unwrap()["result"],"ok");
    assert_eq!(s.dispatch("act",accept.clone()).unwrap()["code"],"E-ACT-STALE");
    assert_eq!(s.encode(&s.game,0).unwrap(),paid);
    let src=s.data.sources.values().flatten().next().unwrap();
    let bad=Action::Ingest{from:Source::Field(String::new(),src.stock.clone()),resource:src.product.clone(),qty:1};
    s.game.begin(&s.data,&a,bad,s.game.minute+1).unwrap();
    assert_eq!(s.dispatch("step",step.clone()).unwrap(),failure);
    assert_eq!(s.dispatch("step",step).unwrap(),failure);
    assert_eq!(s.dispatch("act",import(&bytes)).unwrap()["result"],"ok");
    assert!(s.fault.is_none());
    assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
    assert_eq!(s.dispatch("act",accept).unwrap()["result"],"ok");
    assert_eq!(s.encode(&s.game,0).unwrap(),paid);
    assert_eq!(s.dispatch("act",load).unwrap()["result"],"ok");
    assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
}

// 只读快照的回复校验失败不得销毁活世界，也不得锁死会话；写操作的隔离语义另由上一条测试守住。
#[test]
fn snapshot_reply_rejection_keeps_world_and_saves(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("county-fault-snap-{}",std::process::id()))).unwrap();
    let [a,b,x,_]:[String;4]=crate::game::Game::trade_sample(false);
    s.configure(&json!({"seats":[a,b]})).unwrap();
    let cmd=command(&s,&a,"stow",&[("goods",&x)],json!({"qty":2}));
    assert_eq!(s.dispatch("act",cmd).unwrap()["result"],"ok");
    let snapshot=json!({"seat":a,"route":"menu","body":{"payload":"ui","command":"view"}});
    assert_eq!(s.dispatch("snapshot",snapshot.clone()).unwrap()["result"],"ok");
    let before=s.encode(&s.game,0).unwrap();
    let (minute,seq)=(s.game.minute,s.game.seq());
    // 让回复契约对任何回复都不成立：判别字段永远缺失，request 必返回 Invalid reply。
    let schema=s.d.wire["schemas"]["reply-result-v1"].clone();
    s.d.wire["schemas"]["reply-result-v1"]=json!({"discriminator":"absent-tag"});
    assert!(matches!(s.request("snapshot",snapshot.clone()),Err((-32603,_))));
    let r=s.dispatch("snapshot",snapshot.clone()).unwrap();
    assert_eq!(r,json!({"result":"error","code":FAULT,"stateSeq":seq}));
    assert!(s.fault.is_none());
    assert_eq!((s.game.minute,s.game.seq()),(minute,seq));
    assert_eq!(s.encode(&s.game,0).unwrap(),before);
    // 写操作同样校验失败时照旧隔离，不放水。
    let mut w=Session::open(Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap(),
        std::env::temp_dir().join(format!("county-fault-step-{}",std::process::id()))).unwrap();
    w.d.wire["schemas"]["reply-result-v1"]=json!({"discriminator":"absent-tag"});
    assert_eq!(w.dispatch("step",json!({"minutes":1})).unwrap(),json!({"result":"error","code":FAULT}));
    assert!(w.fault.is_some());
    s.d.wire["schemas"]["reply-result-v1"]=schema;
    let save=json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0}});
    assert_eq!(s.dispatch("act",save).unwrap()["result"],"ok");
    assert_eq!(s.stored(0,"manifest.json").unwrap(),before);
    assert_eq!(s.dispatch("snapshot",snapshot).unwrap()["result"],"ok");
}
