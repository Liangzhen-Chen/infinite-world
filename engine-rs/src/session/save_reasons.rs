use super::*;
use std::path::Path;

fn session(tag:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("county-read-{tag}-{}",std::process::id()))).unwrap();
    s.configure(&json!({"seats":[s.data.residents.keys().next().unwrap()]})).unwrap();
    s
}
fn act(s:&mut Session,op:&str)->Value{
    s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}})).unwrap()
}
fn summary(s:&mut Session)->Value{
    let reply=s.dispatch("snapshot",json!({"route":"menu","body":{"payload":"ui","command":"view","panel":"save"}})).unwrap();
    assert_eq!(reply["result"],"ok");
    reply["saveInfo"][0].clone()
}

#[test]
fn read_reasons_preserve_both_manifests_and_unsaved_progress(){
    let mut s=session("identity");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let valid=s.pack(&s.game,0).unwrap();
    let path=s.root.join("slot-0").join(&s.layout.manifest);
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
    let live=s.encode(&s.game,0).unwrap();
    let cache=s.verified.clone();
    assert!(live!=save::to_base64(&valid.bytes()));
    let cases:[(fn(&mut ManifestV2),&str,&str);8]=[
        (|m|m.engine_version="0.0.1".into(),MISMATCH,"why_save_old"),
        (|m|m.engine_version="100.0.0".into(),MISMATCH,"why_save_version"),
        (|m|m.engine_version="unknown".into(),MISMATCH,"why_save_version"),
        (|m|m.engine_rules_digest=digest("different rules"),MISMATCH,"why_save_rules"),
        (|m|m.data_packs_digest=digest("different pack"),MISMATCH,"why_save_world"),
        (|m|m.seed^=1,MISMATCH,"why_save_seed"),
        (|m|m.day0=digest("different origin"),MISMATCH,"why_save_origin"),
        (|m|m.format="if-save-v1".into(),CORRUPT,"why_save_old"),
    ];
    for (edit,code,reason) in cases{
        let mut m=valid.manifest.clone();
        edit(&mut m);
        fs::write(&path,serde_json::to_vec(&m).unwrap()).unwrap();
        let files=s.files(0);
        let bytes=s.stored(0,&s.layout.manifest).unwrap();
        assert_eq!(summary(&mut s),json!({"code":code,"reason":reason}));
        let check=|r:Value|{
            assert_eq!(r["result"],"rejected");
            assert_eq!(r["code"],code);
            assert_eq!(r["facts"]["reason"],reason);
        };
        check(act(&mut s,"load"));
        check(act(&mut s,"save"));
        check(s.dispatch("act",json!({"route":"save_export","body":{"slot":0}})).unwrap());
        for method in ["act",RECOVER_IMPORT]{
            check(s.dispatch(method,json!({"route":"save_import","body":{"slot":0,"bytes":bytes}})).unwrap());
        }
        assert!(s.files(0)==files&&s.verified==cache&&s.encode(&s.game,0).unwrap()==live);
    }
    fs::write(path,serde_json::to_vec(&valid.manifest).unwrap()).unwrap();
    assert_eq!(summary(&mut s)["previous"],false);
    assert_eq!(act(&mut s,"load")["result"],"ok");
    assert!(s.pack(&s.game,0).unwrap().bytes()==valid.bytes());
}

#[test]
fn unlisted_fragments_share_the_reason_across_list_load_save_import_and_recovery(){
    let mut s=session("unlisted");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let bytes=s.encode(&s.game,0).unwrap();
    fs::rename(s.root.join("slot-0").join(&s.layout.manifest),s.root.join("detached-manifest")).unwrap();
    let before=s.files(0);
    let reason=json!({"code":NO_SAVE,"reason":"why_save_incomplete"});
    assert_eq!(summary(&mut s),reason);
    for request in [json!({"route":"menu","body":{"payload":"act","save":"load","saveSlot":0}}),
        json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0,"guardBackup":true}}),
        json!({"route":"save_export","body":{"slot":0}})]{
        let reply=s.dispatch("act",request).unwrap();
        assert_eq!(reply["result"],"rejected");
        assert_eq!(reply["code"],reason["code"]);
        assert_eq!(reply["facts"]["reason"],reason["reason"]);
    }
    for method in ["act",RECOVER_IMPORT]{
        let reply=s.dispatch(method,json!({"route":"save_import","body":{"slot":0,"bytes":bytes,"guardBackup":true}})).unwrap();
        assert_eq!(reply["result"],"rejected");
        assert_eq!(reply["code"],NO_SAVE);
        assert_eq!(reply["facts"]["reason"],"why_save_incomplete");
        assert!(reply["replaceDigest"].is_string());
        assert!(s.files(0)==before);
        assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
    }
}

#[test]
fn missing_is_distinct_from_unreadable_and_damaged_backup(){
    let mut s=session("missing");
    assert_eq!(summary(&mut s)["reason"],NO_SAVE);
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let dir=s.root.join("slot-0");
    let main=dir.join(&s.layout.manifest);
    let previous=dir.join(&s.layout.prev_manifest);
    fs::rename(&main,&previous).unwrap();
    assert_eq!(summary(&mut s)["previous"],true);
    assert_eq!(act(&mut s,"load")["save"]["previous"],true);
    fs::write(previous,b"{").unwrap();
    let e=act(&mut s,"load");
    assert_eq!(e["code"],NO_SAVE);
    assert_eq!(e["facts"]["reason"],"why_save_manifest");
    assert_eq!(summary(&mut s)["reason"],e["facts"]["reason"]);
    fs::create_dir(main).unwrap();
    assert_eq!(summary(&mut s)["reason"],"why_save_access");
    assert_eq!(act(&mut s,"load")["facts"]["reason"],"why_save_access");
    assert!(s.fault.is_none());
}

#[test]
fn confirm_the_exact_slot_for_save_import_and_recovery(){
    let mut s=session("confirm");
    let other=json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":1}});
    assert_eq!(s.dispatch("act",other).unwrap()["result"],"ok");
    let untouched=s.files(1);
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let package=s.pack(&s.game,0).unwrap();
    let path=s.root.join("slot-0").join(&s.layout.manifest);
    let mut m=package.manifest.clone();
    m.slot=1;
    fs::write(&path,serde_json::to_vec(&m).unwrap()).unwrap();
    let wrong=s.files(0);
    for extra in [json!({"guardBackup":"true"}),json!({"replaceDigest":true}),json!({"approve":true})]{
        let mut bad=json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0}});
        bad["body"].as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        assert_eq!(s.dispatch("act",bad).unwrap()["code"],FORMAT);
    }
    let refused=act(&mut s,"save");
    assert_eq!(refused["facts"]["reason"],"why_save_slot");
    assert!(refused["replaceDigest"].is_string()&&s.files(0)==wrong);
    let mut request=json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0,
        "guardBackup":true,"replaceDigest":refused["replaceDigest"]}});
    m.slot=0;
    m.engine_version="0.0.1".into();
    let old=serde_json::to_vec(&m).unwrap();
    fs::write(&path,&old).unwrap();
    let files=s.files(0);
    let stale=s.dispatch("act",request.clone()).unwrap();
    assert_eq!(stale["facts"]["reason"],"why_save_changed");
    assert!(stale["replaceDigest"].is_string()&&stale["replaceDigest"]!=refused["replaceDigest"]);
    let prompt=act(&mut s,"save");
    assert_eq!(prompt["facts"]["reason"],"why_save_old");
    assert!(s.files(0)==files);
    request["body"]["replaceDigest"]=prompt["replaceDigest"].clone();
    assert_eq!(s.dispatch("act",request).unwrap()["result"],"ok");
    assert_eq!(fs::read(&path).unwrap(),serde_json::to_vec(&package.manifest).unwrap());
    for method in ["act",RECOVER_IMPORT]{
        fs::write(&path,&old).unwrap();
        let mut request=json!({"route":"save_import","body":{"slot":0,"guardBackup":true,"bytes":save::to_base64(&package.bytes())}});
        let prompt=s.dispatch(method,request.clone()).unwrap();
        assert_eq!(prompt["result"],"rejected");
        assert_eq!(fs::read(&path).unwrap(),old);
        request["body"]["replaceDigest"]=prompt["replaceDigest"].clone();
        let saved=s.dispatch(method,request).unwrap();
        assert_eq!(saved["result"],"ok");
        assert_eq!(saved["facts"]["switched"],method==RECOVER_IMPORT);
        assert_eq!(act(&mut s,"load")["result"],"ok");
    }
    assert!(s.files(1)==untouched);
}

#[test]
fn a_guarded_save_keeps_the_fallback_through_cancel_failure_and_success(){
    let mut s=session("fallback");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let dir=s.root.join("slot-0");
    let path=dir.join(&s.layout.manifest);
    fs::write(&path,b"{").unwrap();
    let before=s.files(0);
    let previous=s.stored(0,&s.layout.prev_manifest).unwrap();
    let mut request=json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0,"guardBackup":true}});
    let prompt=s.dispatch("act",request.clone()).unwrap();
    assert_eq!(prompt["result"],"rejected");
    assert_eq!(prompt["replacePrevious"],true);
    assert!(s.files(0)==before);
    request["body"]["replaceDigest"]=prompt["replaceDigest"].clone();
    // 确认后路径被占用，不能挤掉上一份。
    let displaced=dir.join("displaced");
    fs::rename(&path,&displaced).unwrap();
    fs::create_dir(&path).unwrap();
    assert_eq!(s.dispatch("act",request.clone()).unwrap()["result"],"rejected");
    assert_eq!(act(&mut s,"load")["facts"]["reason"],"why_save_access");
    assert!(s.stored(0,&s.layout.prev_manifest).as_deref()==Some(previous.as_str()));
    fs::rename(&path,s.root.join("obstruction")).unwrap();
    fs::rename(displaced,&path).unwrap();
    assert_eq!(act(&mut s,"load")["save"]["previous"],true);
    let restored=s.game.minute;
    assert_eq!(s.dispatch("step",json!({"minutes":2})).unwrap()["result"],"ok");
    assert_eq!(s.dispatch("act",request).unwrap()["result"],"ok");
    assert!(s.stored(0,&s.layout.prev_manifest).unwrap()==previous);
    assert!(act(&mut s,"load")["save"].get("previous").is_none());
    assert_eq!(s.game.minute,restored+2);
}
