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
    // 从已知地点选无主、无需容器的真实资源，不能假定任一商人家附近都有。
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (worker,point)=c.residents.keys().find_map(|id|{
        let v=g.perceive(&c,id);
        v.known.iter().find_map(|&p|{
            let name=c.geo.name(p);
            c.sources.get(name)?.iter().find(|s|s.unit==name&&!s.vessel&&s.owners.is_empty()&&
                s.qty.parse::<i128>().unwrap()>4&&c.items[&s.product].trade&&
                c.parameters.methods.values().any(|m|m.kinds.contains(&s.kind)))?;
            let a=&g.actors()[id];
            c.walk(a.site(),a.pos(),name,g.minute,g.ledger().speed(&c,id,&a.body)).ok()?;
            Some((id.clone(),name.to_owned()))
        })
    }).expect("known open source");
    let id=worker.as_str();
    let site=&point;
    let opening=&day.initial.opening;
    let name=|op:&str|c.actions.keys().find(|a|c.primitive(a).unwrap()["op"]==op).unwrap().clone();
    let walk=name("walk");
    let work=name("take");
    let a=&g.actors()[id];
    let species=a.body.species.clone();
    let (dt,landing)=c.walk(a.site(),a.pos(),site,g.minute,g.ledger().speed(&c,id,&a.body)).unwrap();
    let end=g.minute+dt.max(1);
    g.begin(&c,id,Action::Walk{place:site.clone(),landing},end).unwrap();
    g.advance(&c,end,Some(id)).unwrap();
    let menu=g.menu(&c,opening,Some(id));
    let mut jobs=vec![];
    for key in [&walk,&work]{
        let row=menu.rows.iter().find(|r|r["act"]==*key).expect("real candidate");
        let mut pick=Selection::default();
        for (slot,values) in obj(&row["slots"]).unwrap(){pick.targets.insert(slot.clone(),text(&values[0]).unwrap().into());}
        if key==&work{
            let point=g.actors()[id].site();
            let (src,method,minutes)=c.sources[point].iter().find_map(|s|c.parameters.methods.keys().find_map(|m|
                (1..=c.parameters.work_limit).find(|&n|g.harvest(&c,id,point,&s.stock,m,n).is_ok()).map(|n|(s,m,n)))).unwrap();
            pick.targets.extend([("point".into(),point.clone()),("stock".into(),src.stock.clone()),("method".into(),method.clone())]);
            pick.numbers.insert("minutes".into(),minutes);
        }
        let (action,dt)=g.prepare(&c,id,c.primitive(key).unwrap(),&pick).unwrap();
        jobs.push((key,pick,action,dt));
    }
    let cap=obj(w.vocab("capability").unwrap()).unwrap().iter().find(|(_,v)|v["dimKey"]=="consciousness").unwrap().0.clone();
    let plan=text(&w.table("species").unwrap()[&species]["bodyPlan"]).unwrap().to_owned();
    let original=fixed(w.get("capacity","awakeMin").unwrap()).unwrap();
    let mut rules=day.rules.clone();
    for min in [original,original+c.scale/10]{
        let row=rules.get_mut("capacity").unwrap()["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]=="awakeMin").unwrap();
        row["value"]=json!(min as f64/c.scale as f64);
        let mut w=World::read(root,&rules).unwrap();
        let growth=w.growth().unwrap();
        let profile=|w:&World|serde_json::from_value(w.motion(&species,&growth).unwrap()).unwrap();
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
                    assert_eq!(reply["facts"]["reason"],"why_unconscious");
                }
            }
            if !allowed{
                let control=c.residents.keys().find(|k|k.as_str()!=id).unwrap();
                let mut ai=Game::new(&c);
                ai.resident_start(&c,BTreeSet::from([control.clone()])).unwrap();
                assert!(!ai.actors()[id].able(&c));
                ai.decide(&c,id).unwrap();
                assert!(ai.actors()[id].activity().is_none());
            }
            println!("AWAKE boundary={} min={min} allowed={allowed}",min+delta);
        }
    }
    let profile=|w:&World|serde_json::from_value(w.motion(&species,&w.growth().unwrap()).unwrap()).unwrap();
    let status=text(&w.get("health","sleep").unwrap()["status"]).unwrap();
    let family=text(&w.table("status").unwrap()[status]["family"]).unwrap().to_owned();
    g.begin(&c,id,Action::Sleep,g.minute+c.parameters.tick).unwrap();
    assert!(!g.actors()[id].able(&c));
    assert_eq!(g.actors()[id].incapacity(&c),Some("why_asleep"));
    let asleep=g.menu(&c,opening,Some(id));
    for (key,pick,action,dt) in &jobs{
        assert!(asleep.unavailable.iter().any(|row|row["act"]==**key&&row["facts"]["reason"]=="why_asleep"));
        let reply=g.act_as(&c,opening,&json!({"payload":"act","act":key,"targets":pick.targets,"numbers":pick.numbers}),Some(id));
        assert_eq!(reply["facts"]["reason"],"why_asleep");
        assert_eq!(asleep.causes.get(*key),Some(&"E-ACT-CAPACITY"));
        assert!(matches!(g.prepare(&c,id,c.primitive(key).unwrap(),pick),Err("E-ACT-CAPACITY")));
        assert_eq!(g.begin(&c,id,action.clone(),g.minute+dt),Err("E-ACT-CAPACITY"));
    }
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

#[test]
fn suppressed_need_blocks_even_a_resident_with_a_valid_plan(){
    let root=Path::new("../world");
    let mut day=Day0::load(root,Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut w=World::read(root,&day.rules).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    // 等到居民确实开始一项清醒活动。中断后以同一存档副本确认正常决策能重新开工。
    for _ in 0..c.day {
        g.advance(&c,g.minute+1,None).unwrap();
        let Some(id)=c.residents.keys().find(|id|{
            let a=&g.actors()[*id];
            a.activity().as_ref().is_some_and(|x|x.started==g.minute&&matches!(x.action,Action::Walk{..}|Action::Work{..}|Action::Ingest{..}))
                &&a.anchor.is_none()&&a.body.needs.iter().any(|n|n.severity>0)&&a.able(&c)
        }).cloned() else{continue};
        let mut ai:Game=serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
        ai.restore_indexes(&c).unwrap();
        ai.interrupt(&c,&id).unwrap();
        let mut control:Game=serde_json::from_value(serde_json::to_value(&ai).unwrap()).unwrap();
        control.restore_indexes(&c).unwrap();
        control.decide(&c,&id).unwrap();
        if control.actors()[&id].activity().is_none(){continue;}
        let actor=&ai.actors()[&id];
        let species=actor.body.species.clone();
        let Some((_,n))=actor.body.needs.iter().enumerate().find(|(i,n)|actor.anchor.as_ref().map_or(n.severity,|(_,v)|v[*i])>0) else{continue};
        let family=text(&w.table("status").unwrap()[&n.status]["family"]).unwrap().to_owned();
        w.dims.get_mut("_vocab").unwrap()["families"]["status_family"]["entries"][&family]["suppressesAwake"]=json!(true);
        c.parameters.motion.insert(species.clone(),serde_json::from_value(w.motion(&species,&w.growth().unwrap()).unwrap()).unwrap());
        assert_eq!(actor.incapacity(&c),Some("why_unconscious"));
        ai.decide(&c,&id).unwrap();
        assert!(ai.actors()[&id].activity().is_none());
        return;
    }
    panic!("no active resident with a positive committed need");
}

#[test]
fn exhausted_player_can_sleep_but_waiting_does_not_repay_debt(){
    let root=Path::new("../world");
    let mut day=Day0::load(root,Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().max_by_key(|id|g.actors()[*id].body.capacity).unwrap();
    let sp=g.actors()[id].body.species.clone();
    // 原始规则的清醒线低于单纯困倦的最低意识。用真实身体的清醒读数作试验线，仅变更副本。
    let mut rules=day.rules.clone();
    let w=World::read(root,&rules).unwrap();
    let profile=w.motion(&sp,&w.growth().unwrap()).unwrap();
    let awake=profile["values"][0][profile["consciousness"].as_u64().unwrap() as usize].as_i64().unwrap();
    rules.get_mut("capacity").unwrap()["rows"].as_array_mut().unwrap().iter_mut()
        .find(|r|r["key"]=="awakeMin").unwrap()["value"]=json!(awake as f64/c.scale as f64);
    let w=World::read(root,&rules).unwrap();
    c.parameters.motion.insert(sp,serde_json::from_value(w.motion(&g.actors()[id].body.species,&w.growth().unwrap()).unwrap()).unwrap());
    assert!(g.actors()[id].able(&c));
    let opening=&day.initial.opening;
    let name=|op:&str|c.actions.keys().find(|a|c.primitive(a).unwrap()["op"]==op).unwrap().clone();
    let wait=name("time");
    let sleep=name("sleep");
    let walk=name("walk");
    let debt=|g:&Game|g.actors()[id].body_at(&c,g.minute).needs.iter().find(|n|n.asleep<0).unwrap().severity;
    let duration=g.actors()[id].body.needs.iter().find(|n|n.asleep<0).unwrap();
    let end=(duration.marks[0] as i128*c.day as i128/duration.awake as i128) as i64+c.parameters.tick;
    g.begin(&c,id,Action::Wait,end).unwrap();
    g.advance(&c,end,None).unwrap();
    assert_eq!(g.actors()[id].incapacity(&c),Some("why_exhausted"));
    let menu=g.menu(&c,opening,Some(id));
    for act in [&wait,&sleep]{assert!(menu.rows.iter().any(|r|r["act"]==*act));}
    let reject=g.act_as(&c,opening,&json!({"payload":"act","act":walk}),Some(id));
    assert_eq!(reject["facts"]["reason"],"why_exhausted");
    let before=debt(&g);
    let r=g.act_as(&c,opening,&json!({"payload":"act","act":wait,"numbers":{"minutes":1}}),Some(id));
    assert_eq!(r["result"],"ok","{r}");
    let after=debt(&g);
    assert!(after>=before&&!g.actors()[id].able(&c));
    for _ in 0..g.actors()[id].body.needs.len()+1{
        if g.actors()[id].able(&c){break;}
        let r=g.act_as(&c,opening,&json!({"payload":"act","act":sleep}),Some(id));
        assert_eq!(r["result"],"ok","{r}");
    }
    println!("RECOVERY wait={before}->{after} sleep={} able={}",debt(&g),g.actors()[id].able(&c));
    assert!(g.actors()[id].able(&c)&&debt(&g)<before);
    assert!(g.menu(&c,opening,Some(id)).rows.iter().any(|r|r["act"]==walk));
    g.verify_invariants(&c).unwrap();
}

#[test]
fn a_body_that_fails_mid_craft_reports_finished_batches_and_the_cause(){
    let root=Path::new("../world");
    let order=crate::samples::order();
    let field=|k:&str|order[k].as_str().unwrap();
    let (id,house,station,name,raw)=(field("seller"),field("house"),field("station"),field("recipe"),field("resource"));
    let each=order["pick"].as_i64().unwrap();
    let asked=order["split"]["trips"][0]["batches"].as_i64().unwrap();
    assert!(asked>1);
    for dies in [false,true]{
        let mut day=Day0::load(root,Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        let mut w=World::read(root,&day.rules).unwrap();
        let tick=c.parameters.tick;
        let beat=c.at+tick-c.at%tick;
        // 开工前毫无亏空，首个节拍才写回亏空，此时一例失去意识，另一例已到致死线。
        let body=&mut c.residents.get_mut(id).unwrap().body;
        for n in &mut body.needs{n.severity=0;}
        let species=body.species.clone();
        let need=body.needs.iter_mut().find(|n|n.awake>0).unwrap();
        if dies{
            let span=crate::body::ratio(beat-c.at,crate::body::UNIT,c.day);
            need.lethal=Some(crate::body::ratio(span,need.awake,crate::body::UNIT)-1);
        }
        else{
            let family=text(&w.table("status").unwrap()[&need.status]["family"]).unwrap().to_owned();
            w.dims.get_mut("_vocab").unwrap()["families"]["status_family"]["entries"][&family]["suppressesAwake"]=json!(true);
            c.parameters.motion.insert(species.clone(),serde_json::from_value(w.motion(&species,&w.growth().unwrap()).unwrap()).unwrap());
        }
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let qty=each*asked;
        let key=g.ledger().held(house).find(|(_,l)|l.resource==raw&&l.qty>=qty.into()&&l.place.is_some()).unwrap().0.clone();
        let end=g.minute+c.parameters.stow_minutes;
        g.begin(&c,id,Action::Stow{direction:crate::data::Direction::Pick,owner:house.into(),key,qty,to:None},end).unwrap();
        g.advance(&c,end,None).unwrap();
        let a=&g.actors()[id];
        let (dt,landing)=c.walk(a.site(),a.pos(),station,g.minute,g.ledger().speed(&c,id,&a.body)).unwrap();
        let end=g.minute+dt.max(1);
        g.begin(&c,id,Action::Walk{place:station.into(),landing},end).unwrap();
        g.advance(&c,end,None).unwrap();
        let minutes=g.craft_plan(&c,id,name,asked,g.minute,None).unwrap().minutes;
        // 节拍落在工时后段，已做完至少一批而未全部完成。
        let start=g.minute.max(beat-(minutes-1));
        if g.minute<start{g.advance(&c,start,None).unwrap();}
        let done=asked*(beat-start)/minutes;
        assert!(done>0&&done<asked);
        let ledger=|g:&Game|{
            let sum=|t:&crate::body::Table<i128>,k:&str|t.get(k).copied().unwrap_or(0);
            let out=&c.recipes[name].outputs[0];
            (sum(g.ledger().production(),&out.resource),sum(g.ledger().outflow(),raw))
        };
        let before=ledger(&g);
        let initial=g.ledger().opening_totals(&c).unwrap();
        let act=c.actions.keys().find(|a|c.primitive(a).unwrap()["op"]=="craft").unwrap();
        let reply=g.act_as(&c,&[],&json!({"payload":"act","act":act,"targets":{"recipe":name},"numbers":{"batches":asked}}),Some(id));
        println!("BODY-STOP dies={dies} {reply}");
        assert_eq!((&reply["result"],&reply["stoppedByWatch"],&reply["advancedMinutes"]),(&json!("ok"),&json!(true),&json!(beat-start)));
        assert_eq!((&reply["facts"]["batches"],&reply["facts"]["asked"]),(&json!(done),&json!(asked)));
        assert_eq!(reply["facts"]["reason"],if dies{"status_death"}else{"why_unconscious"});
        assert!(crate::wire::valid(&day.wire,"reply-result-v1",&reply));
        assert_eq!(g.actors()[id].lost,dies);
        assert!(g.actors()[id].activity().is_none());
        // 账上只有做完的批次：成品按成功批数入账，原料按做过的批数扣除。
        let after=ledger(&g);
        let good=done-reply["facts"]["failed"].as_i64().unwrap();
        assert_eq!(after.0-before.0,i128::from(c.recipes[name].outputs[0].qty*good));
        assert_eq!(after.1-before.1,i128::from(each*done));
        assert_eq!(g.ledger().opening_totals(&c).unwrap(),initial);
        g.verify_invariants(&c).unwrap();
    }
}
