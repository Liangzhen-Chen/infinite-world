use super::*;
use crate::game::Action;
use std::path::Path;

fn session(tag:&str)->Session{
    Session::open(Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap(),
        std::env::temp_dir().join(format!("county-017-{tag}-{}",std::process::id()))).unwrap()
}
fn snapshot(s:&mut Session)->Value{
    s.dispatch("snapshot",json!({"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap()
}
fn create(s:&mut Session){
    let r=&s.d.initial.opening[0];
    let cmd=json!({"payload":"act","act":r["act"],"slots":{
        "place":0,"lodge":r["cascade"]["lodge"]["allow"][0][0],"species":0,"origin":0}});
    assert_eq!(s.dispatch("act",json!({"route":"menu","body":cmd})).unwrap()["result"],"ok");
}

#[test]
fn reshape_projects_age_before_a_real_save_and_load(){
    let mut s=session("reshape");
    let r=&s.d.initial.opening[0];
    let choice=[("place",r["slots"]["place"][0].as_str().unwrap()),
        ("lodge",r["slots"]["lodge"][r["cascade"]["lodge"]["allow"][0][0].as_u64().unwrap() as usize].as_str().unwrap()),
        ("species",r["slots"]["species"][0].as_str().unwrap()),("origin",r["slots"]["origin"][0].as_str().unwrap())]
        .into_iter().map(|(k,v)|(k.to_owned(),v.to_owned())).collect();
    let index=s.data.birth(&choice).unwrap().body.profile.unwrap();
    let raw:Value=serde_json::from_slice(&fs::read("target/day0/state.json").unwrap()).unwrap();
    let growth=&raw["county"]["growth"];
    let offset=s.data.residents.len()+s.data.visitors.len();
    let mut profile=growth["avatars"][index-offset].clone();
    let stage=growth["stages"].as_array().unwrap().iter().find(|s|s[1].as_i64().unwrap()>0).unwrap();
    let n=profile["lifespan"][0].as_i64().unwrap();
    let d=profile["lifespan"][1].as_i64().unwrap();
    let age=(stage[1].as_i64().unwrap()*d+n-1)/n;
    profile["birth"]=json!(s.data.at-age+1);
    s.data.growth.people[index]=serde_json::from_value(profile).unwrap();
    for template in s.data.births.values_mut().flat_map(|h|h.values_mut())
        .flat_map(|b|b.values_mut()).flat_map(|o|o.values_mut()){
        if template.body.profile==Some(index){s.data.growth.apply(&mut template.body,s.data.at,None,s.data.scale);}
    }
    create(&mut s);
    let id=s.data.avatar.clone();
    let before=s.game.actors()[&id].body.clone();
    let c=&s.data;
    s.game.terminate(c,&id).unwrap();
    let reshape=s.game.actors()[&id].reshape.clone().unwrap();
    let parts=reshape.shown(c,&s.game,s.game.actors()[&id].site());
    let balances=std::array::from_fn(|i|parts["parts"][i]["need"].as_str().unwrap().parse::<i64>().unwrap());
    s.game.minute+=2;
    s.game.apply_reshape(c,&id,&[],reshape,balances,true,false).unwrap();
    assert!(!s.game.actors()[&id].lost);
    let after=&s.game.actors()[&id];
    assert!(after.body.mass!=before.mass||after.body.needs.iter().zip(&before.needs)
        .any(|(a,b)|a.reserve!=b.reserve||a.awake!=b.awake));
    assert!(after.body.meals.is_empty());
    let initial=&c.birth(s.game.birth.as_ref().unwrap()).unwrap().body;
    after.verify_body(c,initial,s.game.minute).unwrap();
    let mut broken:crate::game::Actor=serde_json::from_value(json!(after)).unwrap();
    broken.body.mass+=1;
    assert!(broken.verify_body(c,initial,s.game.minute).is_err());
    s.game.crossings(c).unwrap();
    s.game.verify_invariants(c).unwrap();
    let op=|save|json!({"route":"menu","body":{"payload":"act","save":save,"saveSlot":0}});
    assert_eq!(s.dispatch("act",op("save")).unwrap()["result"],"ok");
    let bytes=s.stored(0,"manifest.json").unwrap();
    assert_eq!(s.dispatch("act",op("load")).unwrap()["result"],"ok");
    assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
}

#[test]
fn halt_and_invalid_reply_quarantine_every_non_recovery_request(){
    for invalid_reply in [false,true]{
        let mut s=session(if invalid_reply{"schema"}else{"halt"});
        create(&mut s);
        let bytes=s.encode(&s.game,0).unwrap();
        let wire=s.d.wire.clone();
        if invalid_reply{
            s.d.wire["schemas"]["reply-result-v1"]["fields"]["result"]=json!({"type":"integer"});
        }else{
            s.game.halt=Some(json!({"cause":"E-ACT-PRECONDITION","advancedMinutes":0}));
            assert!(!s.game.panicked);
        }
        let failed=json!({"result":"error","code":FAULT});
        if invalid_reply{
            // 只读快照的回复校验失败不毁世界、不锁会话：回 FAULT 带边界序号，恢复契约后照常存档。
            let seq=s.game.seq();
            assert_eq!(snapshot(&mut s),json!({"result":"error","code":FAULT,"stateSeq":seq}));
            assert!(s.fault.is_none());
            let broken=s.d.wire.clone();
            s.d.wire=wire.clone();
            assert_eq!(s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0}})).unwrap()["result"],"ok");
            assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
            s.d.wire=broken;
            // 写操作的回复校验失败照旧隔离。
            assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap(),failed);
        }else{
            assert_eq!(snapshot(&mut s),failed);
        }
        assert!(s.fault.is_some());
        s.d.wire=wire;
        for (method,params) in [
            ("step",json!({"minutes":1})),
            ("snapshot",json!({"route":"menu","body":{"payload":"ui","command":"view","panel":"restart"}})),
            ("act",json!({"route":"menu","body":{"payload":"report","code":FAULT}})),
            ("act",json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0}}))]{
            assert_eq!(s.dispatch(method,params).unwrap(),failed);
        }
        assert_eq!(s.dispatch("act",json!({"route":"save_import","body":{"slot":0,"bytes":bytes}})).unwrap()["result"],"ok");
        assert!(s.fault.is_none());
        assert_eq!(snapshot(&mut s)["result"],"ok");
        assert_eq!(s.dispatch("snapshot",json!({"route":"menu","body":{"payload":"ui","command":"view","panel":"restart"}})).unwrap()["code"],FORMAT);
    }
}

#[test]
fn own_error_codes_are_reportable(){
    let mut s=session("codes");
    for code in ["E-ACT-CRAFT-INPUT","E-ACT-CRAFT-TOOL","E-ENGINE-FAULT","E-ENGINE-LOST"]{
        assert_eq!(s.dispatch("act",json!({"route":"menu","body":{"payload":"report","code":code}})).unwrap()["result"],"received");
    }
}

#[test]
fn subplace_route_keeps_the_action_target_and_hides_unknown_towns(){
    let mut s=session("subplace");
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let c=&s.data;
    let (id,dest,dt,landing)=c.residents.keys().find_map(|id|{
        let a=&s.game.actors()[id];
        let origin=c.places[a.site()].town.as_ref()?;
        c.places.iter().find_map(|(dest,p)|{
            let town=p.town.as_ref()?;
            if town==origin||dest==town{return None;}
            let (dt,landing)=c.walk(a.site(),a.pos(),dest,s.game.minute,s.game.perceive(c,id).speed).ok()?;
            (dt>4).then(||(id.clone(),dest.clone(),dt,landing))
        })
    }).unwrap();
    let far=c.places[&dest].town.as_ref().unwrap().clone();
    let started=s.game.minute;
    // 真实动作启动，地图投影的 known 视野可独立收窄或扩展。
    s.game.begin(c,&id,Action::Walk{place:dest.clone(),landing},started+dt).unwrap();
    let mut view=s.game.perceive(c,&id);
    view.known.retain(|site|c.geo.name(*site)!=far);
    let hidden=s.game.spatial(c,&view);
    assert!(hidden["county"]["travel"]["roadTo"].is_null());
    assert!(hidden["county"]["travel"]["marker"].is_null());
    assert!(!hidden["county"]["towns"].as_array().unwrap().iter().any(|t|t["id"]==far));
    view.known.push(c.geo.by_name[&far]);
    let shown=s.game.spatial(c,&view);
    assert_eq!(shown["county"]["travel"]["to"],dest);
    assert_eq!(shown["county"]["travel"]["roadTo"],far);
    assert!(shown["county"]["travel"]["marker"].is_number());
    // 通过公开菜单选择器取得实际动作后，继续与停下仍发送真实子地点。
    let action=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="walk")).unwrap().clone();
    let onward=s.game.act_as(c,&[],&json!({"payload":"act","act":action,"targets":{"place":dest},"leg":1}),Some(&id));
    assert_eq!(onward["result"],"ok","{onward}");
    assert_eq!(s.game.actors()[&id].on_road().unwrap().0,dest);
    let stopped=s.game.act_as(c,&[],&json!({"payload":"act","act":action,"targets":{"place":dest},"stop":true}),Some(&id));
    assert_eq!(stopped["result"],"ok","{stopped}");
    assert!(s.game.actors()[&id].on_road().is_none());
}

#[test]
fn display_edits_preserve_saves_and_simulation_edits_change_identity(){
    fn copy_tree(from:&Path,to:&Path){
        fs::create_dir_all(to).unwrap();
        for entry in fs::read_dir(from).unwrap(){
            let entry=entry.unwrap();
            let next=to.join(entry.file_name());
            if entry.file_type().unwrap().is_dir(){copy_tree(&entry.path(),&next);}
            else{fs::copy(entry.path(),next).unwrap();}
        }
    }
    let root=std::env::temp_dir().join(format!("county-017-inputs-{}",std::process::id()));
    let world=root.join("world");
    copy_tree(Path::new("../world"),&world);
    let mut s=session("identity");
    create(&mut s);
    let saved=s.encode(&s.game,0).unwrap();
    for family in ["i18n","display","lore","people"]{
        let file=fs::read_dir(world.join(family)).unwrap().map(Result::unwrap)
            .find(|e|e.file_type().unwrap().is_file()).unwrap().path();
        let mut bytes=fs::read(&file).unwrap();bytes.push(b'\n');fs::write(file,bytes).unwrap();
    }
    let unchanged=Day0::load(&world,Path::new("target/day0")).unwrap();
    let other=Session::open(unchanged,root.join("saves")).unwrap();
    assert_eq!(other.encode(&other.restore(&saved).unwrap(),0).unwrap(),saved);
    let registry:Value=serde_json::from_slice(&fs::read(world.join("rules/registry.json")).unwrap()).unwrap();
    let rule_file=world.join("rules").join(registry["rows"][0]["file"].as_str().unwrap());
    let mut bytes=fs::read(&rule_file).unwrap();bytes.push(b'\n');fs::write(&rule_file,bytes).unwrap();
    assert!(Day0::load(&world,Path::new("target/day0")).is_err());
    let cache=root.join("day0");
    Day0::build(&world,&cache).unwrap();
    let changed=Session::open(Day0::load(&world,&cache).unwrap(),root.join("changed")).unwrap();
    assert_eq!(changed.restore(&saved).err(),Some(MISMATCH));
    let ontology=world.join("ontology/dimensions/place.json");
    let mut bytes=fs::read(&ontology).unwrap();bytes.push(b'\n');fs::write(ontology,bytes).unwrap();
    assert!(Day0::load(&world,&cache).is_err());
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn species_indexes_cover_visitors_births_and_every_declared_supply(){
    for visitors in [true,false]{
        let mut s=session(if visitors{"visitor-species"}else{"birth-species"});
        let body=if visitors{s.data.visitors.values().next().unwrap().body.clone()}
            else{s.data.births.values().flat_map(|h|h.values()).flat_map(|b|b.values())
                .flat_map(|o|o.values()).next().unwrap().body.clone()};
        s.data.residents.retain(|_,r|r.body.species!=body.species);
        if visitors{s.data.births.clear();}else{s.data.visitors.clear();}
        let products=crate::index::Products::compile(&s.data);
        let rows=&products.supply[&body.species];
        assert_eq!(rows.len(),body.needs.len());
        for ((id,qty),need) in rows.iter().zip(&body.needs){
            assert_eq!(id,&need.id);
            for (name,&value) in products.names.iter().zip(qty){
                assert_eq!(value,s.data.items[name].supply[&body.species].get(id).copied().unwrap_or(0));
            }
        }
        for species in s.data.items.values().flat_map(|it|it.supply.keys()){
            assert!(products.supply.contains_key(species));
            assert_eq!(products.nourishing[species].len(),products.names.len());
        }
    }
}
