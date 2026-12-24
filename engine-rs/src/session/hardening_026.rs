use super::*;
use crate::{game::Action,ledger::{Leg,Source}};
use std::path::Path;

fn session(tag:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("county-026-{tag}-{}",std::process::id()))).unwrap()
}

fn storage(s:&mut Session,op:&str)->Value{
    s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}})).unwrap()
}

fn roundtrip(s:&mut Session){
    assert_eq!(storage(s,"save")["result"],"ok");
    let expected=s.stored(0,"manifest.json").unwrap();
    assert_eq!(storage(s,"save")["result"],"ok");
    assert_eq!(s.stored(0,"manifest.prev.json").unwrap(),expected);
    let export=s.dispatch("act",json!({"route":"save_export","body":{"slot":0}})).unwrap();
    assert_eq!(export["bytes"],expected);
    let loaded=storage(s,"load");
    assert_eq!(loaded["result"],"ok","{loaded}");
    assert!(loaded["save"].get("previous").is_none());
    assert_eq!(s.encode(&s.game,0).unwrap(),expected);
}

#[test]
fn caravan_trade_then_two_saves_export_and_load_without_rollback(){
    let mut s=session("trade");
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let c=&s.data;
    let arrival=c.routes.iter().map(|r|r.arrival(c,c.at)).min().unwrap();
    let market=c.visitors.values().next().unwrap().market.clone().unwrap();
    let coin=c.items.iter().find(|(_,i)|i.medium).unwrap().0;
    let buyer=c.residents.keys().filter(|id|s.game.payment(id,coin,10).is_some())
        .max_by_key(|id|s.game.actors()[*id].body.capacity).unwrap().clone();
    let a=&s.game.actors()[&buyer];
    let (dt,landing)=c.walk(a.site(),a.pos(),&market,s.game.minute,s.game.ledger().speed(c,&buyer,&a.body)).unwrap();
    let due=s.game.minute+dt.max(1);
    s.game.begin(c,&buyer,Action::Walk{place:market,landing},due).unwrap();
    s.game.advance(c,due,None).unwrap();
    s.game.advance(c,arrival+c.parameters.market.open_minute,None).unwrap();
    let close=arrival+c.parameters.market.close_minute;
    let (merchant,key,give,qty,want,count)=loop{
        let candidate=s.game.offers().values().find(|o|{
            c.visitors.contains_key(&o.maker)&&s.game.standing(c,&buyer,s.game.actors()[&buyer].site()).any(|v|v.id==o.id)
        }).map(|o|(o.maker.clone(),o.id.clone(),o.give.clone(),o.qty,o.want.clone(),o.want_qty));
        if let Some(pair)=candidate{break pair;}
        assert!(s.game.minute+1<close,"a funded player must meet a caravan offer");
        s.game.advance(c,s.game.minute+1,None).unwrap();
    };
    let quantity=|s:&Session,id:&str,good:&str|s.game.ledger().carried(id).filter(|l|l.resource==good).map(|l|l.qty).sum::<i128>();
    let before=[quantity(&s,&buyer,&give),quantity(&s,&buyer,&want),quantity(&s,&merchant,&give),quantity(&s,&merchant,&want)];
    let total=s.game.ledger().opening_totals(c).unwrap();
    let menu=s.game.menu(c,&s.d.initial.opening,Some(&buyer));
    let accept=menu.rows.iter().find(|r|c.primitive(r["act"].as_str().unwrap()).unwrap()["op"]=="offer.accept").unwrap();
    let index=accept["slots"]["offer"].as_array().unwrap().iter().position(|v|v==&key).unwrap();
    let answer=s.dispatch("act",json!({"route":"menu","seat":buyer,"body":{"payload":"act","stateSeq":s.game.seq(),
        "act":accept["act"],"slots":{"offer":index},"numbers":{}}})).unwrap();
    assert_eq!(answer["result"],"ok","{answer}");
    assert_eq!([quantity(&s,&buyer,&give),quantity(&s,&buyer,&want),quantity(&s,&merchant,&give),quantity(&s,&merchant,&want)],
        [before[0]+i128::from(qty),before[1]-i128::from(count),before[2]-i128::from(qty),before[3]+i128::from(count)]);
    assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),total);
    assert!(s.game.events.iter().any(|e|e["actor"]==merchant&&e["fact"]["Exchange"]["deal"]==true));
    roundtrip(&mut s);
}

#[test]
fn missing_equipment_defers_first_entry_and_next_market_can_restore(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut routes=day.initial.county["routes"].as_array().unwrap().clone();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("county-026-delay-{}",std::process::id()))).unwrap();
    let node=routes[0]["node"].as_str().unwrap().to_owned();
    // 从真实随行清单选一种无容器约束的散货，初始外仓只差一份基础配额。
    let (good,quota)=routes[0]["equipment"].as_object().unwrap().iter().find(|(good,_)|
        !s.data.products.needs_vessel(good)&&s.data.inventory.iter().any(|l|l.owner==node&&l.resource==**good&&l.loose))
        .map(|(good,q)|(good.clone(),q.as_i64().unwrap())).unwrap();
    let shortage=quota-1;
    let lots=s.data.inventory.iter_mut().filter(|l|l.owner==node&&l.resource==good).collect::<Vec<_>>();
    assert_eq!(lots.len(),1);
    lots.into_iter().next().unwrap().qty=i128::from(shortage);
    routes[0]["warehouse"][&good]=json!(shortage);
    s.data.routes[0]=serde_json::from_value(routes[0].clone()).unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let arrival=s.data.routes[0].arrival(&s.data,s.data.at);
    s.game.advance(&s.data,arrival,None).unwrap();
    let ids=routes[0]["party"].as_array().unwrap().iter().map(|p|p["id"].as_str().unwrap().to_owned()).collect::<Vec<_>>();
    assert!(ids.iter().all(|id|s.game.actors().find(id).is_none()));
    s.game.verify_invariants(&s.data).unwrap();
    s.game.caravan_audit(&s.data);
    roundtrip(&mut s);
    // 同一批真实外仓物资经账本调拨补足；同步外仓分配基准，全球实物总量保持不变。
    let other=routes.iter().enumerate().skip(1).find(|(_,r)|r["warehouse"][&good].as_i64().unwrap_or(0)>quota*(ids.len() as i64+1)).unwrap().0;
    let from=routes[other]["node"].as_str().unwrap().to_owned();
    let amount=quota*ids.len() as i64;
    let (key,lot)=s.game.ledger().held(&from).find(|(_,l)|l.resource==good&&l.loose&&l.qty>=i128::from(amount)).unwrap();
    let leg=Leg{from:Source::Lot(from.clone(),key.clone()),resource:lot.resource.clone(),qty:i128::from(amount),to:Some((node,None))};
    let total=s.game.ledger().opening_totals(&s.data).unwrap();
    s.game.post(&s.data,&[leg]).unwrap();
    for (i,delta) in [(0,amount),(other,-amount)]{
        routes[i]["warehouse"][&good]=json!(routes[i]["warehouse"][&good].as_i64().unwrap()+delta);
        s.data.routes[i]=serde_json::from_value(routes[i].clone()).unwrap();
    }
    assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),total);
    let next=(arrival/(s.data.parameters.market.period_days*s.data.day)+1)*s.data.parameters.market.period_days*s.data.day;
    s.game.advance(&s.data,next,None).unwrap();
    for id in &ids{
        assert_eq!(s.game.actors()[id].first_arrival(),Some(next));
        assert!(s.game.ledger().carried(id).filter(|l|l.resource==good).map(|l|l.qty).sum::<i128>()>=i128::from(quota));
    }
    s.game.verify_invariants(&s.data).unwrap();
    roundtrip(&mut s);
}

#[test]
fn structurally_invalid_live_save_preserves_primary_backup_and_cache(){
    let mut s=session("reject");
    s.configure(&json!({"seats":[s.data.residents.keys().next().unwrap()]})).unwrap();
    roundtrip(&mut s);
    let primary=s.stored(0,"manifest.json").unwrap();
    let backup=s.stored(0,"manifest.prev.json").unwrap();
    let files=s.files(0);
    let verified=s.verified.clone();
    s.game.events.push(json!({"kind":"invalid","ok":false,"seq":s.game.seq()}));
    s.game.verify_invariants(&s.data).unwrap();
    assert!(matches!(s.checked_state(serde_json::from_str(&serde_json::to_string(&s.game).unwrap()).unwrap()),Err(CORRUPT)));
    for _ in 0..2{
        assert_eq!(storage(&mut s,"save")["code"],CORRUPT);
        assert_eq!(s.stored(0,"manifest.json").unwrap(),primary);
        assert_eq!(s.stored(0,"manifest.prev.json").unwrap(),backup);
        assert!(s.files(0)==files);
        assert_eq!(s.verified,verified);
    }
}

#[test]
fn missing_primary_load_recovers_previous_and_preserves_original_error(){
    let mut s=session("missing");
    s.configure(&json!({"seats":[s.data.residents.keys().next().unwrap()]})).unwrap();
    assert_eq!(storage(&mut s,"load")["code"],NO_SAVE);
    roundtrip(&mut s);
    fs::remove_file(s.root.join("slot-0/manifest.json")).unwrap();
    let loaded=storage(&mut s,"load");
    assert_eq!(loaded["result"],"ok");
    assert_eq!(loaded["save"]["previous"],true);
    fs::write(s.root.join("slot-0/manifest.prev.json"),"damaged").unwrap();
    assert_eq!(storage(&mut s,"load")["code"],NO_SAVE);
}
