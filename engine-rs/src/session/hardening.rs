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
    walk(&mut s,buyer,&place);
    let c=&s.data;
    let start=c.parameters.market.hours(s.game.minute,c.day).0;
    let close=c.parameters.market.hours(start,c.day).1.unwrap();
    s.game.advance(c,start,None).unwrap();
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
    let book=json!(&s.game);
    let row=book["obligations"]["history"].as_array().unwrap().iter().find(|r|r["id"]==id);
    assert!(row.is_some_and(|r|r["counterparty"].is_string()&&r["status"]=="fulfilled"),"{row:?}");
    assert_eq!(money(&s.game),0);
    assert!(s.game.payment(buyer,food,1).is_some());
    s.game.verify_invariants(c).unwrap();
    s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
}

#[test]
fn residents_vary_payment_and_deadlines(){
    let mut s=avatar();
    let c=&s.data;
    for day in [45,140]{
        let timing=crate::phases::begin(true);
        s.game.advance(c,c.at+c.day*day,None).unwrap();
        s.game.verify_invariants(c).unwrap();
        println!("INVARIANTS day={day} verified {:?}",crate::phases::finish(timing));
    }
    let state=json!(&s.game);
    let book=&state["obligations"];
    let terms=book["history"].as_array().unwrap().iter().chain(book["live"].as_object().unwrap().values());
    let mut split=false;
    let mut cash=false;
    let mut deadlines=std::collections::BTreeSet::new();
    for r in terms{
        // 商队也会按商路条款锁钱雇工，不能替代在籍居民自己的报价。
        if !c.residents.contains_key(r["issuer"].as_str().unwrap()){continue;}
        deadlines.insert((r["expiresAtMinute"].as_i64().unwrap()-r["createdAtMinute"].as_i64().unwrap(),r["duration"].as_i64().unwrap()));
        if r["reward"]["account"].is_null(){
            split|=r["reward"]["qty"].as_i64().unwrap()*2!=r["deliver"]["qty"].as_i64().unwrap();
        }else{
            cash|=c.items[r["reward"]["resource"].as_str().unwrap()].medium;
        }
    }
    assert!(split&&cash&&deadlines.len()>1,"split={split} cash={cash} deadlines={deadlines:?}");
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

fn delivery(busy:bool){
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
    let balance=|g:&Game,id:&str|g.ledger().carried(id).filter(|l|l.resource==food).map(|l|l.qty).sum::<i128>();
    let before=balance(&s.game,maker);
    choice.lot=Some((worker.into(),s.game.payment(worker,food,1).unwrap()));
    let menu=s.game.menu(c,&[],Some(worker));
    let visible=menu.rows.iter().any(|a|a["op"]=="obligation.fulfill"&&a["slots"]["id"].as_array().unwrap().contains(&r["id"]));
    let result=s.game.mutate_obligation(c,worker,"obligation.fulfill",&choice);
    assert_eq!(visible,!busy,"menu should match delivery readiness, got {result:?}");
    if busy{
        assert_eq!(result,Err("why_obligation"));
        assert_eq!(balance(&s.game,maker),before);
    }else{
        assert_eq!(result.unwrap()["status"],"fulfilled");
        assert_eq!(balance(&s.game,maker),before+1);
        assert_eq!(balance(&s.game,worker),0);
    }
    s.game.verify_invariants(c).unwrap();
}
#[test] fn craft_blocks_delivery(){delivery(true);}
#[test] fn split_only_transfers_due(){delivery(false);}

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
    assert!(!s.root.join("0.json").exists());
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
    fs::create_dir_all(&s.root).unwrap();
    for suffix in ["".to_owned(),".0".to_owned()]{
        fs::write(s.root.join(format!("0.{}{suffix}.tmp",std::process::id())),b"partial").unwrap();
    }
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
}

#[test]
fn corrupt_overwrite_recovers_verified_previous_slot(){
    let mut s=avatar();
    s.root.push("backup");
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    let old=s.encode(&s.game,0).unwrap();
    s.dispatch("step",json!({"minutes":1})).unwrap();
    assert_ne!(s.encode(&s.game,0).unwrap(),old);
    assert_eq!(s.dispatch("act",save(0,"save")).unwrap()["result"],"ok");
    fs::write(s.root.join("0.json"),b"partial").unwrap();
    assert_eq!(s.dispatch("act",save(0,"load")).unwrap()["result"],"ok");
    assert_eq!(s.encode(&s.game,0).unwrap(),old);
}

#[test]
fn two_vessels_unload_two_purposes_once(){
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
    let key=s.game.payment(&id,product,qty).unwrap();
    // 对同一份实收液体作等量分区，保留真实器物、负重、储量和守恒账。
    let mut state=json!(&s.game);
    let lots=&mut state["ledger"]["goods"][&id];
    let mut part=lots[&key].clone();
    // 当前词表仅有一个可支付用途。按开放用途族派生第二个同权限分区。
    let other=format!("{}_second",part["purpose"].as_str().unwrap());
    let another=format!("{}/{}/{}",other,product,part["key"].as_str().unwrap());
    part["purpose"]=json!(other);
    part["qty"]=json!((qty/2).to_string());
    lots[&key]["qty"]=json!((qty-qty/2).to_string());
    lots[another]=part;
    let mut g:Game=serde_json::from_value(state).unwrap();
    g.restore_indexes(c).unwrap();
    g.verify_invariants(c).unwrap();
    let put=Action::Stow{direction:Direction::Put,owner:id.clone(),key:keys[0].clone(),qty:1,to:None};
    let end=g.minute+c.parameters.stow_minutes;
    g.begin_with(c,&id,put,end,vec![(keys[1].clone(),1)]).unwrap();
    g.advance(c,end,Some(&id)).unwrap();
    let ground:Vec<_>=g.ledger().held(&id).filter(|(_,l)|l.resource==*product&&l.place.is_some()).collect();
    assert_eq!(ground.len(),2);
    assert_eq!(ground.iter().map(|(_,l)|l.qty).sum::<i128>(),i128::from(qty));
    assert!(keys.iter().all(|k|g.ledger().goods()[&id][k].place.is_some()));
    g.verify_invariants(c).unwrap();
}
