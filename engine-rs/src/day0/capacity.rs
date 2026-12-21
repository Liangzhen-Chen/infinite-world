//! 用真实县域、合法出行和采收动作检验能力边界。变更只在各自的世界输入副本上生效。
use super::{Day0,world::*};
use crate::{data::County,game::{Game,Action},view::Selection};
use serde_json::{Value,json};
use std::{path::Path,collections::BTreeSet};

#[test]
fn awake_boundaries_and_suppression(){
    let root=Path::new("../world");
    let mut day=Day0::load(root,Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut w=World::read(root,&day.rules).unwrap();
    let sample=crate::samples::order();
    let id=text(&sample["seller"]);
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([id.to_owned()])).unwrap();
    let opening=&day.initial.opening;
    let name=|op:&str|c.actions.keys().find(|a|c.primitive(a).unwrap()["op"]==op).unwrap().clone();
    let walk=name("walk");
    let work=name("take");
    let a=&g.actors()[id];
    let species=a.body.species.clone();
    // 到达同一聚落可工作的一处真实取用点。
    let site=c.places.iter().find(|(k,v)|v.town==c.places[a.site()].town&&v.anchor.is_some()&&
        v.points.iter().any(|point|c.sources.get(point).is_some_and(|sources|sources.iter().any(|s|
            !s.vessel&&s.qty!="0"&&c.parameters.methods.values().any(|m|m.kinds.contains(&s.kind)))))&&
        c.walk(a.site(),a.pos(),k,g.minute,g.ledger().speed(&c,id,&a.body)).is_ok()).unwrap().0;
    let (dt,landing)=c.walk(a.site(),a.pos(),site,g.minute,g.ledger().speed(&c,id,&a.body)).unwrap();
    let end=g.minute+dt.max(1);
    g.begin(&c,id,Action::Walk{place:site.clone(),landing},end).unwrap();
    g.advance(&c,end,Some(id)).unwrap();
    let menu=g.menu(&c,opening,Some(id));
    let mut jobs=vec![];
    for key in [&walk,&work]{
        let row=menu.rows.iter().find(|r|r["act"]==*key).expect("real candidate");
        let mut pick=Selection::default();
        for (slot,values) in obj(&row["slots"]){pick.targets.insert(slot.clone(),text(&values[0]).into());}
        if key==&work{
            let (point,src,method)=c.places[g.actors()[id].site()].points.iter().find_map(|p|
                c.sources.get(p)?.iter().find_map(|s|c.parameters.methods.keys().find(|m|
                    g.harvest(&c,id,p,&s.stock,m,c.parameters.work_limit).is_ok()).map(|m|(p,s,m)))).unwrap();
            pick.targets.extend([("point".into(),point.clone()),("stock".into(),src.stock.clone()),("method".into(),method.clone())]);
            pick.numbers.insert("minutes".into(),c.parameters.work_limit);
        }
        let (action,dt)=g.prepare(&c,id,c.primitive(key).unwrap(),&pick).unwrap();
        jobs.push((key,pick,action,dt));
    }
    let cap=obj(w.vocab("capability")).iter().find(|(_,v)|v["dimKey"]=="consciousness").unwrap().0.clone();
    let plan=text(&w.table("species")[&species]["bodyPlan"]).to_owned();
    let min=fixed(w.get("capacity","awakeMin"));
    let growth=w.growth();
    let profile=|w:&World|serde_json::from_value(w.motion(&species,&growth)).unwrap();
    for (delta,allowed) in [(-1,false),(0,true),(1,true)]{
        let parts=w.dims.get_mut("body_plan").unwrap()["rows"][&plan]["parts"].as_array_mut().unwrap();
        let part=parts.iter_mut().find(|p|p["contributes"][&cap].is_number()).unwrap();
        part["contributes"][&cap]=json!((min+delta) as f64/c.scale as f64);
        c.parameters.motion.insert(species.clone(),profile(&w));
        assert_eq!(g.actors()[id].able(&c),allowed);
        let shown=g.menu(&c,opening,Some(id));
        for (key,pick,action,dt) in &jobs{
            assert_eq!(shown.rows.iter().any(|r|r["act"]==**key),allowed);
            assert_eq!(g.prepare(&c,id,c.primitive(key).unwrap(),pick).is_ok(),allowed);
            let begin=g.begin(&c,id,action.clone(),g.minute+dt);
            if allowed{begin.unwrap();g.interrupt(&c,id).unwrap();}
            else{
                assert_eq!(begin,Err("E-ACT-CAPACITY"));
                let reply=g.act_as(&c,opening,&json!({"payload":"act","act":key,"targets":pick.targets,"numbers":pick.numbers}),Some(id));
                assert_eq!(reply["code"],"E-ACT-CAPACITY");
            }
        }
        if !allowed{
            let peer=text(&sample["buyer"]);
            assert!(!g.actors()[peer].able(&c));
            g.decide(&c,peer).unwrap();
            assert!(g.actors()[peer].activity().is_none());
        }
        println!("AWAKE boundary={} min={min} allowed={allowed}",min+delta);
    }
    let status=text(&w.get("health","sleep")["status"]);
    let family=text(&w.table("status")[status]["family"]).to_owned();
    g.begin(&c,id,Action::Sleep,g.minute+c.parameters.tick).unwrap();
    assert!(!g.actors()[id].able(&c));
    for (down,suppress) in [(false,true),(true,false),(false,false)]{
        let f=&mut w.dims.get_mut("_vocab").unwrap()["families"]["status_family"]["entries"][&family];
        f["incapacitating"]=Value::Bool(down);
        f["suppressesAwake"]=Value::Bool(suppress);
        c.parameters.motion.insert(species.clone(),profile(&w));
        assert_eq!(g.actors()[id].able(&c),!(down||suppress));
    }
    g.interrupt(&c,id).unwrap();
    assert!(g.actors()[id].able(&c));
}
