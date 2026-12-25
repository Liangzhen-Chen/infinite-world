//! 会话里换世界的每一处都保住线程与诊断设置。
use super::*;
use std::path::Path;

fn open(name:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("county-threads-{name}-{}",std::process::id()))).unwrap()
}

#[test]
fn every_replaced_world_keeps_its_thread_count(){
    let mut s=open("keep");
    let want=ExecConfig{threads:3,diag_determinism:true};
    s.game.set_exec_config(want);
    let row=s.d.initial.opening[0].clone();
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|*v==s.data.homes[town][0]).unwrap();
    let slots=json!({"place":0,"species":0,"origin":0,"lodge":lodge});
    let create=json!({"route":"menu","body":{"payload":"act","act":row["act"],"stateSeq":s.game.seq(),"slots":slots}});
    // 建人换掉整个世界。
    assert!(s.game.actors().is_empty());
    let made=s.dispatch("act",create).unwrap();
    assert_eq!(made["result"],"ok","{made}");
    assert!(!s.game.actors().is_empty());
    assert_eq!(s.game.exec_config(),want);
    // 外壳里照样查得到玩家的开局模板。
    let me=s.game.seats.first().unwrap().clone();
    let home=s.game.actors().shard_of(s.game.actors().id(&me));
    let parts=crate::cluster::compute_exec_components(&s.data.clusters,&s.data.shard_map);
    let part=parts.iter().find(|p|p.shards.contains(&home)).unwrap();
    let mut shell=[crate::shard::shell::take_component_shell(&mut s.game,&s.data,part,true)];
    assert!(shell[0].game.opening_body(&s.data,&me).is_some());
    crate::shard::shell::return_component_shells(&mut s.game,&s.data,&mut shell);
    let storage=|op:&str|json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}});
    assert_eq!(s.dispatch("act",storage("save")).unwrap()["result"],"ok");
    let bytes=s.encode(&s.game,0).unwrap();
    // 读档。
    assert_eq!(s.dispatch("act",storage("load")).unwrap()["result"],"ok");
    assert_eq!(s.game.exec_config(),want);
    assert_eq!(s.dispatch("step",json!({"minutes":s.data.day})).unwrap()["result"],"ok");
    assert_eq!(s.game.trace_mut().as_ref().unwrap().days.len(),1);
    // 故障后销毁的世界，以及隔离中导入的世界。
    s.game.panicked=true;
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["code"],FAULT);
    assert!(s.fault.is_some()&&s.game.actors().is_empty());
    assert_eq!(s.game.exec_config(),want);
    let import=json!({"route":"save_import","body":{"slot":0,"bytes":bytes}});
    assert_eq!(s.dispatch("act",import).unwrap()["result"],"ok");
    assert!(!s.game.actors().is_empty());
    assert_eq!(s.game.exec_config(),want);
}

// 环境变量全进程共用，另起一个进程核对，不影响同时在跑的别的测试。
#[test]
fn a_session_reads_the_thread_count_from_its_environment(){
    let s=open("env");
    assert_eq!(s.game.exec_config(),ExecConfig::from_env());
    if std::env::var_os("COUNTY_THREADS").is_some_and(|n|n=="3"){
        assert_eq!(s.game.exec_config(),ExecConfig{threads:3,diag_determinism:true});
        return;
    }
    let child=std::process::Command::new(std::env::current_exe().unwrap())
        .args(["session::threads::a_session_reads_the_thread_count_from_its_environment","--exact"])
        .env("COUNTY_THREADS","3").env("COUNTY_DIAG_DET","1").output().unwrap();
    assert!(child.status.success()&&String::from_utf8_lossy(&child.stdout).contains("1 passed"),"{child:?}");
}
