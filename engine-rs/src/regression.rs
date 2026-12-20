use crate::{data::County,day0::Day0,game::{Game,Action},ledger::{Source,UNKNOWN}};
use serde_json::{json,Value};
use std::path::Path;

fn opened()->(County,Game,Vec<Value>){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let r=g.act(&c,&opening,&json!({"payload":"act","act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(r["result"],"ok");
    (c,g,opening)
}

#[test]
fn coded_decision_halt_keeps_completed_player_receipt(){
    let (c,mut g,opening)=opened();
    let food=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="ingest")).unwrap();
    let action=json!({"payload":"act","act":food,"slots":{"goods":0},"numbers":{"qty":1}});
    let selection=g.menu(&c,&opening,Some(&c.avatar)).choose(food,&action).unwrap();
    let (_,time)=g.prepare(&c,&c.avatar,c.primitive(food).unwrap(),&selection).unwrap();
    let mut people=c.residents.keys();
    let id=people.next().unwrap();
    let peer=people.next().unwrap();
    let before=g.minute;
    let actual=g.actors()[id].site().clone();
    let since=g.actors()[id].autonomous;
    g.corrupt_site(id,String::new());
    g.wake(id,before+time);
    g.wake(peer,before+time);
    let receipt=g.act(&c,&opening,&action);
    assert_eq!(receipt["result"],"error");
    assert_eq!(receipt["advancedMinutes"],time);
    assert_eq!(receipt["facts"]["qty"],1);
    assert_eq!(g.halt.as_ref().unwrap()["settled"]["facts"],receipt["facts"]);
    assert!(g.events.iter().any(|e|e["actor"]==*id&&e["phase"]=="decide"&&e["cause"]==UNKNOWN));
    assert!(g.actors()[id].alarm_time().is_none());
    assert_eq!(g.actors()[id].autonomous,since);
    assert!(g.actors()[peer].activity().is_some()||g.actors()[peer].alarm_time().is_some_and(|t|t>g.minute));
    g.corrupt_site(id,actual);
    g.wake(id,g.minute+1);
    assert_eq!(g.actors()[id].alarm_time(),Some(g.minute+1));
    assert_eq!(g.step(&c,1)["result"],"ok");
    assert!(g.actors()[id].activity().is_some()||g.actors()[id].alarm_time().is_some_and(|t|t>g.minute));
}

#[test]
fn unexpected_settlement_failure_releases_both_kinds_of_actor(){
    let (c,mut g,_)=opened();
    let resident=c.residents.keys().next().unwrap();
    for (who,watch) in [(resident,None),(&c.avatar,Some(c.avatar.as_str()))]{
        // 破坏已经开工的取用来源，真实落账缺少底层存量时触发未登记故障。
        let s=c.sources.values().flatten().next().unwrap();
        let action=Action::Ingest{from:Source::Field(String::new(),s.stock.clone()),resource:s.product.clone(),qty:1};
        g.begin(&c,who,action,g.minute+1).unwrap();
        let advanced=g.advance(&c,g.minute+1,watch);
        assert_eq!(advanced,Err("E-WIRE-REPLY"));
        assert!(g.events.iter().any(|e|e["actor"]==*who&&e["phase"]=="settle"&&e["cause"]=="Panic"));
        assert!(g.actors()[who].activity().is_none()&&g.actors()[who].alarm_time().is_none());
        assert_eq!(g.halt.as_ref().unwrap()["advancedMinutes"],1);
    }
}

#[test]
fn unseen_balances_cannot_change_subjective_choices(){
    let (c,mut g,opening)=opened();
    let here=g.actors()[&c.avatar].location();
    let features=&c.geo.nearby[here.0];
    let snapshot=g.snapshot(&c,&opening,&json!({}));
    let foreign=c.sources.values().flatten().find(|r|!features.iter().any(|&i|c.geo.source(i).1.unit==r.unit)).unwrap();
    g.corrupt_reserve(&foreign.unit,&foreign.stock);
    assert_eq!(g.snapshot(&c,&opening,&json!({})),snapshot);
    let id=c.residents.keys().next().unwrap();
    g.remove_home(id);
    assert_eq!(g.actors()[id].work_at(&c),g.actors()[id].site());
    g.decide(&c,id).unwrap();
}

#[test]
fn watched_fault_does_not_strand_earlier_resident(){
    let (c,mut g,_)=opened();
    let at=g.minute+1;
    let rank=|id:&str|crate::day0::digest(format!("{}|activity|{id}|{at}|activity_tie",c.seed));
    let peer=c.residents.keys().find(|id|rank(id)<rank(&c.avatar)).unwrap();
    g.begin(&c,peer,Action::Wait,at).unwrap();
    let source=c.sources.values().flatten().next().unwrap();
    let missing=Action::Ingest{from:Source::Field(String::new(),source.stock.clone()),resource:source.product.clone(),qty:1};
    g.begin(&c,&c.avatar,missing,at).unwrap();
    assert_eq!(g.advance(&c,at,Some(&c.avatar)),Err("E-WIRE-REPLY"));
    let a=&g.actors()[peer];
    let due=a.alarm_time().or_else(||a.activity().as_ref().map(|x|x.due)).unwrap();
    assert!(due>at && g.due()[&due].contains(&g.actors().id(peer)));
    assert_eq!(g.events.last().unwrap()["halt"],true);
    assert_eq!(g.step(&c,1)["result"],"ok");
}

#[test]
fn short_steps_and_click_share_elapsed_time_across_turns_and_reload(){
    let (c,mut clicked,opening)=opened();
    let v=clicked.snapshot(&c,&opening,&json!({}));
    let walk=v["menu"].as_array().unwrap().iter().find(|r|r["op"]=="walk").unwrap();
    let origin=&v["spatial"]["scene"]["pos"];
    let distance=|p:&Value,q:&Value|["x","y"].iter()
        .map(|&k|(p[k].as_i64().unwrap()-q[k].as_i64().unwrap()).abs()).sum::<i64>();
    let goal=v["spatial"]["scene"]["exits"].as_array().unwrap().iter()
        .max_by_key(|p|distance(origin,p)).unwrap();
    let send=|g:&mut Game,p:&Value|g.act(&c,&opening,&json!({"payload":"act","act":walk["act"],
        "cell":{"x":p["x"],"y":p["y"]}}));
    let restore=|g:&Game|{
        let bytes=serde_json::to_vec(g).unwrap();
        let mut loaded:Game=serde_json::from_slice(&bytes).unwrap();
        loaded.restore_indexes(&c).unwrap();
        loaded.verify_invariants(&c).unwrap();
        assert_eq!(serde_json::to_vec(&loaded).unwrap(),bytes);
        loaded
    };
    let mut held=restore(&clicked);
    let id=&c.avatar;
    let rate=clicked.perceive(&c,id).speed;
    let mut path=Vec::new();
    loop{
        let reply=send(&mut clicked,goal);
        assert_eq!(reply["result"],"ok");
        path.extend(reply["trail"].as_array().unwrap().iter().cloned());
        if reply["pathDone"]==true{break;}
        assert_eq!(reply["advancedMinutes"],1);
    }
    assert!(clicked.minute-c.at>=2);
    let mut prev=origin;
    for (i,p) in path.iter().enumerate(){
        assert_eq!(distance(prev,p),1);
        let r=send(&mut held,p);
        assert_eq!(r["result"],"ok");
        assert_eq!(json!(held.actors()[id].pos()),*p);
        assert!(held.actors()[id].activity().is_none());
        assert_eq!(held.minute-c.at,(i as i64+1)*c.parameters.metre/rate);
        if i==0{
            assert_eq!(r["advancedMinutes"],0);
            assert_eq!(send(&mut held,p)["result"],"rejected");
            held=restore(&held);
        }
        prev=p;
    }
    assert_eq!(held.minute,clicked.minute);
    assert_eq!(held.snapshot(&c,&opening,&json!({}))["self"]["needs"],
        clicked.snapshot(&c,&opening,&json!({}))["self"]["needs"]);
    held.verify_invariants(&c).unwrap();
}

#[test]
fn public_door_and_resident_landing_cells_keep_their_venue(){
    let (c,mut g,opening)=opened();
    let v=g.snapshot(&c,&opening,&json!({}));
    let walk=v["menu"].as_array().unwrap().iter().find(|r|r["op"]=="walk").unwrap();
    let plots=v["spatial"]["settlement"]["buildings"].as_array().unwrap();
    let pos=g.actors()[&c.avatar].pos();
    for plot in plots{
        let Some(id)=plot["id"].as_str() else {continue};
        let door=&plot["door"];
        let key=[pos.w,door["x"].as_i64().unwrap(),door["y"].as_i64().unwrap()];
        assert_eq!(c.outdoors.footprints.get(&key),c.geo.by_name.get(id),"door of {id}");
        for (cell,_) in &c.places[id].targets{
            assert_eq!(c.outdoors.footprints.get(&[cell.w,cell.x,cell.y]),c.geo.by_name.get(id),"arrival at {id}");
        }
    }
    let target=plots.iter().filter(|p|p["id"].is_string()&&p["id"]!=v["here"]["place"])
        .min_by_key(|p|(p["door"]["x"].as_i64().unwrap()-pos.x).abs()+(p["door"]["y"].as_i64().unwrap()-pos.y).abs()).unwrap();
    let mut seen=std::collections::BTreeSet::new();
    let r=loop{
        let at=g.actors()[&c.avatar].pos();
        assert!(seen.insert((at.x,at.y)),"route did not progress");
        let r=g.act(&c,&opening,&json!({"payload":"act","act":walk["act"],"cell":target["door"]}));
        assert_eq!(r["result"],"ok");
        if r["pathDone"]==true{break r;}
    };
    let next=g.snapshot(&c,&opening,&json!({}));
    assert_eq!(next["here"]["place"],target["id"]);
    assert_eq!(next["spatial"]["scene"]["pos"],*r["trail"].as_array().unwrap().last().unwrap());
    g.verify_invariants(&c).unwrap();
}

#[test]
fn walk_from_view_checks_the_observer_and_keeps_the_road_private(){
    let (c,mut g,opening)=opened();
    let snapshot=|g:&Game|g.snapshot(&c,&opening,&json!({}));
    let v=snapshot(&g);
    let walk=v["menu"].as_array().unwrap().iter().find(|r|r["op"]=="walk").unwrap();
    let places=walk["slots"]["place"].as_array().unwrap();
    let local=v["spatial"]["settlement"]["id"].as_str().unwrap();
    let destination=places.iter().find(|x|c.places[x.as_str().unwrap()].town.as_deref()!=Some(local)).unwrap();
    let there=c.places[destination.as_str().unwrap()].anchor.as_ref().unwrap();
    let rejected=g.act(&c,&opening,&json!({"act":walk["act"],"cell":{"x":there.x,"y":there.y}}));
    assert_eq!(rejected["result"],"rejected");
    assert_eq!(g.minute,c.at);
    for leg in [0,-1]{
        let invalid=json!({"payload":"act","act":walk["act"],"targets":{"place":destination},"leg":leg});
        assert_eq!(g.act(&c,&opening,&invalid)["result"],"rejected");
        assert_eq!(g.minute,c.at);
        assert!(!g.actors()[&c.avatar].busy());
    }
    let step=json!({"payload":"act","act":walk["act"],"targets":{"place":destination},"leg":1});
    let result=g.act(&c,&opening,&step);
    assert_eq!(result["advancedMinutes"],1);
    let mid=snapshot(&g);
    assert_eq!(mid["spatial"]["county"]["travel"]["to"],*destination);
    assert!(mid["spatial"]["county"]["travel"]["marker"].as_f64().is_some_and(|f|f>=0.));
    assert!(mid["scene"].is_null()&&mid["offers"].is_null()&&mid["spatial"]["settlement"].is_null());
    assert_eq!(g.act(&c,&opening,&json!({"act":walk["act"],"targets":{"place":destination}}))["result"],"ok");
    let next=snapshot(&g);
    assert_eq!(next["spatial"]["settlement"]["id"],*destination);
    assert_eq!(next["spatial"]["scene"]["pos"],json!(g.actors()[&c.avatar].pos()));
    assert!(next["scene"]["people"].as_array().unwrap().iter().all(|p|
        g.actors()[p["id"].as_str().unwrap()].site()==destination.as_str().unwrap()));
    g.verify_invariants(&c).unwrap();
}

#[test]
fn awaiting_reshape_advances_without_scheduling_a_lost_actor(){
    let (c,mut g,opening)=opened();
    let id=&c.avatar;
    g.terminate(&c,id).unwrap();
    let before=g.minute;
    let view=g.snapshot(&c,&opening,&json!({}));
    assert!(view.get("spatial").is_none());
    let row=view["menu"].as_array().unwrap().iter().find(|r|
        c.primitive(r["act"].as_str().unwrap()).unwrap()["op"]=="await").unwrap();
    let result=g.act(&c,&opening,&json!({"payload":"act","act":row["act"],"stateSeq":view["stateSeq"]}));
    assert_eq!(result["result"],"ok");
    assert_eq!(result["advancedMinutes"],g.minute-before);
    assert!(g.minute>before && g.minute-before<=c.day-before%c.day);
    assert!(g.actors()[id].activity().is_none());
    assert!(!g.due().values().any(|v|v.contains(&g.actors().id(id))));
    g.verify_invariants(&c).unwrap();
}

#[test]
fn cognition_and_reshape_obey_registered_dispositions(){
    let (c,mut g,opening)=opened();
    let id=&c.avatar;
    let home=&g.actors()[id].site().clone();
    let stored=g.snapshot(&c,&opening,&json!({}))["self"]["stored"].clone();
    assert!(!stored.as_array().unwrap().is_empty());
    let dest=c.landmarks(c.places[home].town.as_ref().unwrap()).into_iter()
        .find(|site|c.walk(home,g.actors()[id].pos(),site,g.minute,g.actors()[id].body.speed).is_ok()).unwrap();
    let go=|g:&mut Game,site:&str|{
        let a=&g.actors()[id];
        let (dt,landing)=c.walk(a.site(),a.pos(),site,g.minute,a.body.speed).unwrap();
        let due=g.minute+dt.max(1);
        g.begin(&c,id,Action::Walk{place:site.into(),landing},due).unwrap();
        g.advance(&c,due,Some(id)).unwrap();
    };
    let mass=g.actors()[id].body.mass*c.reshape["matter"]["gramsPerKg"].as_i64().unwrap()/c.scale;
    let floor=c.reshape["ambientGramsPerDay"]["dry"].as_i64().unwrap().min(c.reshape["ambientGramsPerDay"]["water"].as_i64().unwrap());
    let limit=(1+mass/floor)*c.day;
    let mut interval=c.parameters.stability;
    while interval<limit+c.day{
        go(&mut g,&dest);
        go(&mut g,home);
        interval=crate::body::ratio(interval,c.parameters.reinforce,crate::body::UNIT);
    }
    let last=g.minute;
    go(&mut g,&dest);
    g.terminate(&c,id).unwrap();
    assert!(g.actors()[id].reshape.is_some());
    // 单独结算从身毁到天然聚拢上界的一段，不推进其余居民做多日模拟。
    g.minute+=limit;
    g.reshape_tick(&c,id).unwrap();
    assert!(!g.actors()[id].lost);
    let after=g.snapshot(&c,&opening,&json!({}));
    for entry in stored.as_array().unwrap(){
        let mut expected=entry.clone();
        expected["seenAgo"]=json!(g.minute-last);
        assert!(after["self"]["stored"].as_array().unwrap().contains(&expected));
    }
    let other=c.residents.keys().next().unwrap();
    g.terminate(&c,other).unwrap();
    assert!(g.actors()[other].autonomous.is_none());
    assert!(g.actors()[other].alarm_time().is_none());
}
