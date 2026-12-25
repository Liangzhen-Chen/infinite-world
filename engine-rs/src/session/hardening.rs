//! 只从本次开局找人、地点和货物。故障用例在独立会话里破坏输入。
use super::*;
use crate::{data::Direction,game::Action,ledger::{Ledger,Source},view::Selection};
use std::path::Path;

fn open(tag:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("county-{}-{tag}",std::process::id()))).unwrap()
}

fn avatar()->Session{
    let mut s=open("avatar");
    let row=&s.d.initial.opening[0];
    let home=&s.data.homes[row["slots"]["place"][0].as_str().unwrap()][0];
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==home).unwrap();
    let cmd=json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
    assert_eq!(s.game.act(&s.data,&s.d.initial.opening,&cmd)["result"],"ok");
    s
}

fn run(s:&mut Session,id:&str,action:Action,minutes:i64){
    let end=s.game.minute+minutes.max(1);
    s.game.begin(&s.data,id,action,end).unwrap();
    s.game.advance(&s.data,end,None).unwrap();
}
fn walk(s:&mut Session,id:&str,place:&str){
    let a=&s.game.actors()[id];
    let speed=s.game.ledger().speed(&s.data,id,&a.body);
    let (dt,landing)=s.data.walk(a.site(),a.pos(),place,s.game.minute,speed).unwrap();
    run(s,id,Action::Walk{place:place.into(),landing},dt);
}
fn pick(s:&mut Session,id:&str,owner:&str,key:&str,qty:i64){
    run(s,id,Action::Stow{direction:Direction::Pick,owner:owner.into(),key:key.into(),qty,to:None},s.data.parameters.stow_minutes);
}

#[test]
fn market_escrow_is_paid_for_food_without_a_source(){
    let mut s=open("market");
    let sample=crate::samples::order();
    let buyer=sample["buyer"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    let food=sample["resource"].as_str().unwrap();
    s.configure(&json!({"seats":[buyer]})).unwrap();
    let place=s.data.residents[buyer].market.clone().unwrap();
    let start=s.data.parameters.market.hours(s.game.minute,s.data.day).0;
    // 席位从开局即由测试控制。集前以真实摄入和步行维持生命，不替换身体或实物账。
    while s.game.minute<start{
        let c=&s.data;
        let v=s.game.local_goods(c,buyer);
        let mut needs=v.body.needs.iter().enumerate().filter(|(_,n)|n.awake>0&&n.severity>=n.feel.unwrap_or(i64::MAX));
        let meal=needs.clone().find_map(|(i,_)|{
            let room=v.body.room(v.minute,&c.parameters.emptying);
            v.lots.iter().find_map(|(key,l)|{
                let (qty,_)=v.body.serving(i,&c.items[&l.resource],l.qty,room)?;
                let dt=v.portion(c,&l.resource,qty).ok()?;
                Some((Action::Ingest{from:Source::Lot(l.owner.clone(),(*key).clone()),resource:l.resource.clone(),qty},dt))
            }).or_else(||v.here.iter().filter(|s|s.row.facility).find_map(|s|{
                let (qty,_)=v.body.serving(i,&c.items[&s.row.product],s.available,room)?;
                let dt=v.portion(c,&s.row.product,qty).ok()?;
                Some((Action::Ingest{from:Source::Field(s.row.unit.clone(),s.row.stock.clone()),resource:s.row.product.clone(),qty},dt))
            }))
        });
        if let Some((action,dt))=meal{run(&mut s,buyer,action,dt);continue;}
        let home=s.game.actors()[buyer].home.as_ref().unwrap();
        let dest=needs.find_map(|(_,n)|{
            let helps=|good:&str|c.items[good].supply[&v.body.species].get(&n.id).is_some_and(|q|*q>0);
            if home!=v.site&&s.game.actors()[buyer].body.household.iter().any(|h|
                s.game.ledger().held(h).any(|(_,l)|l.place.as_deref()==Some(home)&&helps(&l.resource))){return Some(home.clone());}
            c.sources.iter().find(|(point,rows)|point.as_str()!=v.site&&c.places[*point].town==c.places[v.site].town&&
                rows.iter().any(|r|r.facility&&helps(&r.product)&&s.game.ledger().reserves()[&r.unit][&r.stock]>0))
                .map(|(point,_)|point.clone())
        });
        if let Some(dest)=dest{walk(&mut s,buyer,&dest);}
        else{s.game.advance(&s.data,(s.game.minute+s.data.day/8).min(start),None).unwrap();}
        assert!(!s.game.actors()[buyer].lost);
    }
    walk(&mut s,buyer,&place);
    let c=&s.data;
    let close=c.parameters.market.hours(s.game.minute,c.day).1.unwrap();
    let delivered=|g:&Game|g.ledger().carried(buyer).filter(|l|l.spendable&&l.resource==food).map(|l|l.qty).sum::<i128>();
    let before=delivered(&s.game);
    let money=|g:&Game|g.ledger().carried(buyer).filter(|l|l.spendable&&l.resource==coin).map(|l|l.qty).sum::<i128>();
    let funds=i64::try_from(money(&s.game)).unwrap();
    assert!(funds>0);
    let post=c.actions.keys().find(|id|c.primitive(id).is_some_and(|p|p["op"]=="obligation.post")).unwrap();
    let reply=s.game.act_as(c,&[],&json!({"payload":"act","act":post,"targets":{"goods":coin,"want":food},
        "numbers":{"minutes":close-start,"duration":c.day,"qty":1,"reward":funds}}),Some(buyer));
    assert_eq!(reply["result"],"ok","{reply}");
    assert_eq!(money(&s.game),0);
    let id=s.game.known_agreements(buyer).find(|r|r.issuer==buyer).unwrap().id.clone();
    s.game.advance(c,close,None).unwrap();
    let row=s.game.personal_agreements(buyer).find(|r|r.id==id);
    assert!(row.is_some_and(|r|r.counterparty.is_some()&&r.status=="fulfilled"));
    assert_eq!(money(&s.game),0);
    assert_eq!(delivered(&s.game),before+1);
    assert!(s.game.payment(buyer,food,1).is_some());
    s.game.verify_invariants(c).unwrap();
    s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    // 从真实内存记录按原历史顺序构造旧对象数组，整包仍须逐字节回编。
    let mut old=serde_json::to_value(&s.game).unwrap();
    let mut records=std::collections::BTreeMap::new();
    for who in s.game.actors().ids(){
        for r in s.game.personal_agreements(s.game.actors().name(who)){
            if matches!(r.status.as_str(),"fulfilled"|"cancelled"|"breached"){
                records.insert(r.id.clone(),serde_json::to_value(r).unwrap());
            }
        }
    }
    let history=old["obligations"]["history"]["rows"].as_array().unwrap().iter()
        .map(|row|records[row[0].as_str().unwrap()].clone()).collect::<Vec<_>>();
    old["obligations"]["history"]=json!(history);
    let mut legacy:Game=serde_json::from_value(old).unwrap();
    legacy.restore_indexes(c).unwrap();
    let bytes=s.encode(&legacy,0).unwrap();
    let restored=s.restore(&bytes).unwrap();
    assert_eq!(s.encode(&restored,0).unwrap(),bytes);
}

#[test]
fn compact_history_empty_package_restore_preserves_bytes(){
    let s=open("empty-history");
    assert_eq!(json!(&s.game)["obligations"]["history"],json!([]));
    let bytes=s.encode(&s.game,0).unwrap();
    let restored=s.restore(&bytes).unwrap();
    assert_eq!(s.encode(&restored,0).unwrap(),bytes);
}

#[test]
fn human_barter_wakes_idle_seller(){
    let mut s=open("barter");
    let [a,b,x,y]=Game::trade_sample(false);
    s.configure(&json!({"seats":[a,b]})).unwrap();
    for (id,good) in [(&a,&x),(&b,&y)]{
        let v=s.game.perceive(&s.data,id);
        let (key,l)=v.lots.iter().find(|(_,l)|l.resource==*good&&l.place.is_some()&&l.qty>=2).unwrap();
        let (owner,k)=(l.owner.clone(),(*key).clone());
        pick(&mut s,id,&owner,&k,2);
    }
    let c=&s.data;
    s.game.seats.remove(&a);
    s.game.resume_resident(&a,c.residents[&a].since,&c.parameters.seat);
    s.game.wake(&a,s.game.minute+c.day);
    let mut post=Selection::default();
    post.lot=Some((a.clone(),s.game.payment(&a,&x,1).unwrap()));
    post.targets.insert("want".into(),y);
    post.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    s.game.trade(c,&a,"offer.post",&post).unwrap();
    let mut accept=Selection::default();
    accept.targets.insert("offer".into(),s.game.offers().values().find(|o|o.maker==a).unwrap().id.clone());
    s.game.trade(c,&b,"offer.accept",&accept).unwrap();
    assert_eq!(s.game.actors()[&a].alarm_time(),Some(s.game.minute+1));
}

fn delivery(block:Option<&str>){
    let busy=block==Some("why_delivery_busy");
    let mut s=open("delivery");
    let sample=crate::samples::order();
    let maker=sample["seller"].as_str().unwrap();
    let worker=sample["buyer"].as_str().unwrap();
    let house=sample["house"].as_str().unwrap();
    let food=sample["resource"].as_str().unwrap();
    let recipe=sample["recipe"].as_str().unwrap();
    let station=sample["station"].as_str().unwrap();
    s.configure(&json!({"seats":[maker,worker]})).unwrap();
    let key=s.game.ledger().held(house).find(|(_,l)|l.resource==food).unwrap().0.clone();
    if busy{pick(&mut s,maker,house,&key,sample["pick"].as_i64().unwrap());}
    pick(&mut s,worker,house,&key,if busy{2}else{1});
    if busy{for who in [maker,worker]{walk(&mut s,who,station);}}
    let c=&s.data;
    let mut post=Selection::default();
    post.targets.insert("want".into(),food.into());
    post.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let r=s.game.mutate_obligation(c,maker,"obligation.post",&post).unwrap();
    let mut choice=Selection::default();
    choice.targets.insert("id".into(),r["id"].as_str().unwrap().into());
    s.game.mutate_obligation(c,worker,"obligation.accept",&choice).unwrap();
    if busy{
        let plan=s.game.craft_plan(c,maker,recipe,1,s.game.minute,None).unwrap();
        s.game.begin(c,maker,Action::Craft{recipe:recipe.into(),batches:1,skill:plan.skill},s.game.minute+plan.minutes).unwrap();
    }
    if block==Some("why_delivery_absent"){
        walk(&mut s,maker,station);
    }
    let c=&s.data;
    if matches!(block,Some("why_delivery_asleep"|"why_delivery_absent")){
        s.game.begin(c,maker,Action::Sleep,s.game.minute+c.day).unwrap();
    }
    let balance=|g:&Game,id:&str|g.ledger().carried(id).filter(|l|l.resource==food).map(|l|l.qty).sum::<i128>();
    let before=balance(&s.game,maker);
    choice.lot=Some((worker.into(),s.game.payment(worker,food,1).unwrap()));
    let menu=s.game.menu(c,&[],Some(worker));
    let visible=menu.rows.iter().any(|a|a["op"]=="obligation.fulfill"&&a["slots"]["id"].as_array().unwrap().contains(&r["id"]));
    let action=c.actions.keys().find(|a|c.primitive(a).is_some_and(|p|p["op"]=="obligation.fulfill")).unwrap();
    if let Some(reason)=block{
        let refused=menu.unavailable.iter().find(|a|a["act"]==*action);
        let expected=if busy||block==Some("why_delivery_asleep"){
            let due=if busy{
                s.game.minute+s.game.craft_plan(c,maker,recipe,1,s.game.minute,None).unwrap().minutes
            }else{s.game.minute+c.day};
            json!({"reason":reason,"busySubject":maker,"busyActivity":if busy{"working"}else{"sleeping"},
                "busyUntilDay":due/c.day,"busyUntilMinuteOfDay":due%c.day,"busyMine":false,"busyCanStop":false})
        }else{json!({"reason":reason})};
        assert_eq!(refused.map(|a|&a["facts"]),Some(&expected),"{reason}");
        let body=json!({"payload":"act","act":action,"targets":{"id":r["id"],"goods":food}});
        assert_eq!(menu.choose(action,&body).err(),Some(reason));
        let reply=s.dispatch("act",json!({"seat":worker,"route":"menu","body":body})).unwrap();
        assert_eq!(reply["facts"],expected,"{reply}");
        assert_eq!(reply["advancedMinutes"],0);
    }
    let c=&s.data;
    let result=s.game.mutate_obligation(c,worker,"obligation.fulfill",&choice);
    assert_eq!(visible,block.is_none(),"menu should match delivery readiness, got {result:?}");
    if let Some(reason)=block{
        assert_eq!(result,Err(reason));
        assert_eq!(balance(&s.game,maker),before);
    }else{
        assert_eq!(result.unwrap()["status"],"fulfilled");
        assert_eq!(balance(&s.game,maker),before+1);
        assert_eq!(balance(&s.game,worker),0);
    }
    s.game.verify_invariants(c).unwrap();
}
#[test] fn craft_blocks_delivery(){delivery(Some("why_delivery_busy"));}
#[test] fn visible_sleep_blocks_delivery(){delivery(Some("why_delivery_asleep"));}
#[test] fn absent_maker_hides_sleep(){delivery(Some("why_delivery_absent"));}
#[test] fn split_only_transfers_due(){delivery(None);}

#[test]
fn avatar_ages_across_life_stages(){
    let s=avatar();
    let c=&s.data;
    let a=&s.game.actors()[&c.avatar];
    let body=&a.body;
    let year=&c.parameters.year;
    let later=c.at+c.day*year["num"].as_i64().unwrap()*70/year["den"].as_i64().unwrap();
    let mut aged=body.clone();
    c.growth.apply(&mut aged,later,Some(c.at),c.scale);
    assert!(aged.mass!=body.mass||aged.needs.iter().zip(&body.needs).any(|(n,m)|n.reserve!=m.reserve||n.awake!=m.awake));
    assert_eq!(s.restore(&s.encode(&s.game,0).unwrap()).unwrap().actors()[&c.avatar].body.profile,body.profile);
}

#[test]
fn skill_bands_follow_display_scores(){
    let mut s=open("skill");
    let actor=s.data.residents.keys().find(|id|{
        let b=&s.data.residents[*id].body;
        b.skills.keys().any(|k|b.score(&s.data,k,s.data.at,None).1.is_some())
    }).unwrap().clone();
    s.configure(&json!({"seats":[actor]})).unwrap();
    let vocab:Value=serde_json::from_str(&fs::read_to_string("../world/ontology/dimensions/_vocab.json").unwrap()).unwrap();
    let entries=vocab["families"]["sband"]["entries"].as_object().unwrap();
    let view=s.game.snapshot(&s.data,&[],&json!({}));
    let mut seen=0;
    for row in view["self"]["skills"].as_array().unwrap(){
        let Some(score)=row["value"].as_f64() else{continue};
        let expected=entries.iter().filter(|(_,b)|b["minScore"].as_f64().unwrap()<=score)
            .max_by_key(|(_,b)|b["minScore"].as_i64()).unwrap().0;
        assert_eq!(row["band"],expected.as_str());
        seen+=1;
    }
    assert!(seen>0);
}

#[test]
fn round_stops_on_first_panic(){
    let mut s=open("panic");
    let ids:Vec<_>=s.data.residents.keys().take(2).cloned().collect();
    s.configure(&json!({"seats":ids})).unwrap();
    let src=s.data.sources.values().flatten().next().unwrap();
    let end=s.game.minute+1;
    for id in &ids{
        let bad=Action::Ingest{from:Source::Field(String::new(),src.stock.clone()),resource:src.product.clone(),qty:1};
        s.game.begin(&s.data,id,bad,end).unwrap();
    }
    assert!(s.game.advance(&s.data,end,None).is_err());
    assert!(s.game.panicked);
    let failures:Vec<_>=s.game.events.iter().filter(|e|e["cause"]=="Panic").collect();
    assert_eq!(failures.len(),1,"second settlement after panic: {failures:?}");
    assert_eq!(failures[0]["phase"],"settle");
    assert!(s.game.actors()[failures[0]["actor"].as_str().unwrap()].activity().is_none());
    assert_eq!(ids.iter().filter(|id|s.game.actors()[*id].activity().is_some()).count(),1);
}

#[test]
fn second_metabolic_failure_forbids_save(){
    let mut s=open("metabolic");
    let ids:Vec<_>=s.data.residents.keys().cloned().collect();
    let need=s.data.residents.get_mut(&ids[1]).unwrap().body.needs.iter_mut().find(|n|n.lethal.is_some()).unwrap();
    need.severity=need.lethal.unwrap();
    s.configure(&json!({"seats":ids})).unwrap();
    s.data.reshape["cognition"]=Value::Null;
    let dt=s.data.parameters.tick-s.game.minute%s.data.parameters.tick;
    let reply=s.dispatch("step",json!({"minutes":dt})).unwrap();
    let saved=s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0}})).unwrap();
    assert_eq!(reply["code"],FAULT,"{reply} {saved}");
    assert_eq!(saved["code"],FAULT);
    assert!(!s.root.join("slot-0").exists());
}

#[test]
fn sleeping_does_not_hide_a_second_seats_needs(){
    let mut s=open("shared");
    let sample=crate::samples::order();
    let a=sample["buyer"].as_str().unwrap();
    let b=sample["seller"].as_str().unwrap();
    let need=s.data.residents.get_mut(b).unwrap().body.needs.iter_mut().find(|n|n.awake>0&&n.feel.is_some_and(|v|v>0)).unwrap();
    need.severity=need.feel.unwrap()-1;
    s.configure(&json!({"seats":[a,b]})).unwrap();
    let before=s.game.minute;
    s.game.begin(&s.data,a,Action::Sleep,before+480).unwrap();
    s.game.advance(&s.data,before+480,Some(a)).unwrap();
    assert!(s.game.stopped&&s.game.minute<before+480&&!s.game.actors()[b].lost);
    assert!(s.game.actors()[a].activity().is_none());
    let wait=s.game.menu(&s.data,&[],Some(a)).rows.into_iter().find(|r|r["op"]=="time").unwrap();
    let need=s.data.residents.get_mut(b).unwrap().body.needs.iter_mut().find(|n|n.lethal.is_some()).unwrap();
    need.awake=need.awake.max(s.data.day*2);
    need.severity=need.lethal.unwrap()-1;
    let mut fresh=Game::new(&s.data);
    fresh.resident_start(&s.data,[a.to_owned(),b.to_owned()].into()).unwrap();
    s.game=fresh;
    let reply=s.dispatch("act",json!({"route":"menu","seat":a,"body":{"payload":"act","act":wait["act"],
        "numbers":{"minutes":wait["numbers"]["minutes"]["min"]}}})).unwrap();
    assert_eq!(reply["stoppedByWatch"],true,"{reply}");
    assert_eq!(reply["advancedMinutes"],0);
    assert_eq!(reply["watchSeat"],b);
    assert!(s.dispatch("snapshot",json!({"seat":b,"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap()["self"].is_object());
}

#[test]
fn weather_distinguishes_site_phase_in_one_cell(){
    let mut s=open("phase");
    let c=&mut s.data;
    let mut groups=std::collections::BTreeMap::<String,std::collections::BTreeSet<String>>::new();
    for p in c.places.values(){
        if let (Some(site),Some(cell))=(&p.town,&p.cell){
            if c.phases.contains_key(site){groups.entry(cell.clone()).or_default().insert(site.clone());}
        }
    }
    for (cell,sites) in &groups{
        let phases:std::collections::BTreeSet<_>=sites.iter().map(|site|c.phases[site]["value"].to_string()).collect();
        println!("CLIMATE {cell} sites={} phases={}",sites.len(),phases.len());
    }
    let sites=groups.values().max_by_key(|v|v.len()).unwrap();
    let mut pair=sites.iter();
    let a=pair.next().unwrap();
    let b=pair.next().unwrap();
    let places=[a,b].map(|id|c.places.iter().find(|(_,p)|p.town.as_ref()==Some(id)&&p.cell.is_some()).unwrap().0.clone());
    c.phases.get_mut(a).unwrap()["value"]=json!({"num":0,"den":1});
    c.phases.get_mut(b).unwrap()["value"]=json!({"num":1,"den":2});
    let pos=&c.residents.values().next().unwrap().pos;
    let weather=|i:usize,d:i64|c.now(&places[i],pos,None,d*c.day,(0,0))["weather"].clone();
    let year=&c.parameters.year;
    for d in 0..year["num"].as_i64().unwrap()/year["den"].as_i64().unwrap(){
        let left=weather(0,d);
        weather(1,d+1);
        let right=weather(1,d);
        if left==right{continue;}
        println!("WEATHER distinct on day {d}");
        assert_eq!(weather(0,d),left);
        assert_eq!(weather(1,d),right);
        return;
    }
    panic!("no phase-sensitive day sampled");
}

#[test]
fn prior_epoch_uses_last_day_of_cycle(){
    let s=avatar();
    let c=&s.data;
    let actor=&s.game.actors()[&c.avatar];
    let (id,rule)=c.environment["calendars"].as_object().unwrap().iter().find(|(_,r)|r["dayStart"]=="midnight").unwrap();
    let epoch=rule["epochMinute"].as_i64().unwrap();
    let end=rule["cycle"].as_array().unwrap().last().unwrap().as_array().unwrap().last().unwrap();
    for dt in [1,c.day]{
        let v=c.now(actor.site(),actor.pos(),Some(id),epoch-dt,(0,0));
        assert_eq!(v["calendar"]["day"],end["days"]);
        assert_eq!(v["calendar"]["year"],0);
        assert_eq!(v["minuteOfDay"],(epoch-dt).rem_euclid(c.day));
    }
}

fn save(slot:i64,op:&str)->Value{json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":slot}})}

#[test]
fn stale_pid_files_cannot_block_a_save(){
    let mut s=open("pid");
    let dir=s.root.join("slot-0");
    fs::create_dir_all(dir.join("blocks")).unwrap();
    // 清单和每个块都留下同进程号的残件，序号从头占起，新存档必须绕开。
    let mut targets=vec![dir.join("manifest.json")];
    targets.extend(s.pack(&s.game,0).unwrap().manifest.blocks.values().map(|b|dir.join("blocks").join(format!("{}.bin",b.raw_sha256))));
    for path in targets{
        for suffix in std::iter::once(String::new()).chain((0..64).map(|n|format!(".{n}"))){
            fs::write(format!("{}.{}{suffix}.tmp",path.display(),std::process::id()),b"partial").unwrap();
        }
    }
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    assert_eq!(s.stored(0,"manifest.json").unwrap(),s.encode(&s.game,0).unwrap());
}

#[test]
fn corrupt_overwrite_recovers_verified_previous_slot(){
    let mut s=avatar();
    s.root.push("backup");
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    let minute=s.game.minute;
    let old=s.encode(&s.game,0).unwrap();
    s.dispatch("step",json!({"minutes":1})).unwrap();
    assert_ne!(s.encode(&s.game,0).unwrap(),old);
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    fs::write(s.root.join("slot-0/manifest.json"),b"partial").unwrap();
    let fallback=s.dispatch("act",save(0,"load")).unwrap();
    assert_eq!(fallback["result"],"ok");
    assert_eq!(fallback["save"]["clockMinute"],minute);
    assert_eq!(s.encode(&s.game,0).unwrap(),old);
    let export=s.dispatch("act",json!({"route":"save_export","body":{"slot":0}})).unwrap();
    s.dispatch("step",json!({"minutes":1})).unwrap();
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    assert_eq!(s.stored(0,"manifest.prev.json").unwrap(),old);
    // 分块和摘要仍然配对，外部只改清单时间。不能把这份伪档当作已核验文件轮转。
    s.redate(0,minute);
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    assert_eq!(s.stored(0,"manifest.prev.json").unwrap(),old);
    fs::write(s.root.join("slot-0/manifest.json"),b"partial").unwrap();
    fs::write(s.root.join("slot-0/manifest.prev.json"),b"partial").unwrap();
    let live=s.encode(&s.game,0).unwrap();
    assert_eq!(s.dispatch("act",save(0,"load")).unwrap()["code"],CORRUPT);
    assert_eq!(s.encode(&s.game,0).unwrap(),live);
    assert_eq!(fallback["save"]["previous"],true,"{fallback}");
    assert_eq!(export["code"],CORRUPT);
}

#[test]
fn compare_fresh_and_overwrite_save(){
    let mut s=avatar();
    s.root.push("timing");
    let mut times=[vec![],vec![]];
    for slot in 0..s.slots.min(3){
        for row in &mut times{
            let start=std::time::Instant::now();
            let result=s.dispatch("act",save(slot,"save")).unwrap();
            row.push(start.elapsed().as_secs_f64()*1000.);
            assert_eq!(result["result"],"ok");
        }
        assert!(s.root.join(format!("slot-{slot}/manifest.prev.json")).is_file());
    }
    println!("saveMs fresh={:?} overwrite={:?}",times[0],times[1]);
}

#[test]
fn two_vessels_unload_real_batches_once(){
    let mut s=open("liquid");
    let c=&s.data;
    let (id,house,keys,point,row,method)=c.residents.iter().find_map(|(id,a)|{
        let house=a.body.household.first()?;
        for (p,rows) in &c.sources{
            if c.places[p].town!=c.places[&a.place].town||!c.places[p].points.contains(p)||
                c.walk(&a.place,&a.pos,p,c.at,a.body.speed).is_err(){continue;}
            for r in rows.iter().filter(|r|r.vessel){
                let Some((method,_))=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&r.kind))else{continue};
                let keys:Vec<_>=c.inventory.iter().filter(|l|l.owner==*house&&l.instance.is_some()&&l.place.as_ref()==Some(&a.place)
                    &&Ledger::capacity(c,l,&r.product).is_ok_and(|n|n>3))
                    .map(|l|format!("{}/{}/{}",l.purpose,l.resource,l.key)).take(2).collect();
                if keys.len()==2&&r.qty.parse::<i128>().unwrap()>0{return Some((id.clone(),house.clone(),keys,p.clone(),r.clone(),method.clone()));}
            }
        }
        None
    }).unwrap();
    s.configure(&json!({"seats":[id]})).unwrap();
    for key in &keys{pick(&mut s,&id,&house,key,1);}
    walk(&mut s,&id,&point);
    let c=&s.data;
    let product=&row.product;
    let qty=i64::try_from(s.game.ledger().room(c,&id,product,None).unwrap()).unwrap();
    let dt=(1..=c.parameters.work_limit).find(|&t|s.game.harvest(c,&id,&point,&row.stock,&method,t).is_ok_and(|l|l.qty>=qty.into())).unwrap();
    run(&mut s,&id,Action::Work{point,stock:row.stock,method,asked:qty},dt);
    let c=&s.data;
    let g=&mut s.game;
    // 实际卸下一只，留一只在身上。两个批号都由过账生成，合计等于现场采集量。
    let put=Action::Stow{direction:Direction::Put,owner:id.clone(),key:keys[0].clone(),qty:1,to:None};
    let end=g.minute+c.parameters.stow_minutes;
    g.begin(c,&id,put,end).unwrap();
    g.advance(c,end,Some(&id)).unwrap();
    let batches:Vec<_>=s.game.ledger().held(&id).filter(|(_,l)|l.resource==*product).collect();
    assert_eq!(batches.len(),2);
    assert_eq!(batches.iter().filter(|(_,l)|l.place.is_some()).count(),1);
    assert_eq!(batches.iter().map(|(_,l)|l.qty).sum::<i128>(),i128::from(qty));
    // 拾回会自动并批。在读档分支按真实遗物移交保留两个批号，落在同一点后逐腿核账。
    let mut other=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    other.terminate(c,&id).unwrap();
    let owner=other.abandoned.difference(&s.game.abandoned).next().unwrap();
    let book=other.ledger();
    let moves=book.contents_batch(c,owner,&[(&keys[0],1),(&keys[1],1)]).unwrap();
    for (key,lot) in batches{
        let batch=&book.goods()[owner][key];
        assert_eq!(batch.qty,lot.qty);
        assert_eq!(batch.place.as_ref(),Some(s.game.actors()[&id].site()));
        let used=moves.iter().filter(|leg|matches!(&leg.from,Source::Lot(who,k) if who==owner&&k==key))
            .map(|leg|leg.qty).sum::<i128>();
        assert_eq!(used,lot.qty);
    }
    other.verify_invariants(c).unwrap();
    pick(&mut s,&id,&id,&keys[0],1);
    let c=&s.data;
    let g=&mut s.game;
    assert!(g.payment(&id,product,qty).is_some());
    let put=Action::Stow{direction:Direction::Put,owner:id.clone(),key:keys[0].clone(),qty:1,to:None};
    let end=g.minute+c.parameters.stow_minutes;
    g.begin_with(c,&id,put,end,vec![(keys[1].clone(),1)]).unwrap();
    g.advance(c,end,Some(&id)).unwrap();
    let ground:Vec<_>=g.ledger().held(&id).filter(|(_,l)|l.resource==*product&&l.place.is_some()).collect();
    assert_eq!(ground.len(),1);
    assert_eq!(ground.iter().map(|(_,l)|l.qty).sum::<i128>(),i128::from(qty));
    assert!(keys.iter().all(|k|g.ledger().goods()[&id][k].place.is_some()));
    g.verify_invariants(c).unwrap();
}
