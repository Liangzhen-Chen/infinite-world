use super::*;
use crate::{body::{curve,ratio},ledger::Source};

#[test]
fn every_stage_reprices_work_and_recovers_without_a_day_change(){
    let s=session();
    let c=&s.data;
    let p=&c.parameters;
    let mut slower=false;
    let mut affected=false;
    for skill in c.residents.values().next().unwrap().body.opening_factors.keys(){
        let r=c.residents.values().max_by_key(|r|r.body.skills.get(skill).map_or(0,|v|v.stored)).unwrap();
        let mut body=r.body.starting_body();
        for n in &mut body.needs{n.severity=0;}
        let base=body.score(c,skill,c.at,None);
        let profile=&p.motion[&body.species];
        let factor=profile.factor(&body,None,skill,c.scale).unwrap();
        for i in 0..body.needs.len(){
            let lethal=body.needs[i].lethal;
            for level in body.needs[i].marks.clone().into_iter().filter(|&n|n>0&&Some(n)!=lethal){
                body.needs[i].severity=level;
                let (stored,score)=body.score(c,skill,c.at,None);
                assert_eq!(stored,base.0);
                let k=score.unwrap();
                let current=profile.factor(&body,None,skill,c.scale).unwrap();
                let raw=ratio(stored,current,c.scale);
                assert_eq!(k,raw/c.learning.quantum*c.learning.quantum);
                for recipe in c.recipes.values().filter(|r|r.skill==*skill){
                    let cost=|score| (recipe.minutes*curve(&p.mastery,score)+c.scale-1)/c.scale;
                    let minutes=cost(k);
                    assert_eq!(p.craft_minutes(c.scale,recipe,k,1),if minutes>p.work_limit{Err("why_too_long")}else{Ok(minutes)});
                    let fail=curve(&p.failure,k-recipe.minimum);
                    assert!((0..=c.scale).contains(&fail));
                    for out in &recipe.outputs{
                        let spill=ratio(out.qty,curve(&p.spill,k),c.scale);
                        assert!((0..=out.qty).contains(&spill));
                    }
                    if score<base.1{
                        affected=true;
                        slower|=minutes>cost(base.1.unwrap());
                    }
                }
                body.needs[i].severity=0;
                assert_eq!(body.score(c,skill,c.at,None),base);
                assert_eq!(profile.factor(&body,None,skill,c.scale),Some(factor));
            }
        }
    }
    assert!(affected&&slower);
}

#[test]
fn shared_food_uses_menu_and_work_limits_reject_before_scheduling(){
    let mut s=session();
    let sample=order();
    let maker=sample["seller"].as_str().unwrap();
    let peer=sample["buyer"].as_str().unwrap();
    let case=order();
    let food=case["resource"].as_str().unwrap();
    let house=case["house"].as_str().unwrap();
    let outsider=case["outsider"].as_str().unwrap();
    start(&mut s,&[maker,peer]);
    let (key,_)=s.game.ledger().held(house).find(|(_,l)|l.resource==food&&l.place.is_some()).unwrap();
    let key=key.clone();
    let balance=|g:&Game|g.ledger().held(house).filter(|(_,l)|l.resource==food).map(|(_,l)|l.qty).sum::<i128>();
    let before=balance(&s.game);
    stow(&mut s,maker,Direction::Pick,house,&key,1);
    let c=&s.data;
    let put=c.actions.keys().find(|k|c.primitive(k).and_then(|p|c.direction(p))==Some(Direction::Put)).unwrap();
    let menu=s.game.menu(c,&[],Some(maker));
    let slot=menu.keys[put].iter().position(|(owner,k)|owner==maker&&s.game.ledger().goods()[owner][k].resource==food).unwrap();
    let mut intent=json!({"payload":"act","act":put,"slots":{"goods":slot},"numbers":{"qty":1}});
    let own=menu.choose(put,&intent).unwrap();
    assert!(matches!(s.game.prepare(c,maker,c.primitive(put).unwrap(),&own),Ok((Action::Stow{to:None,..},_))));
    intent["targets"]=json!({"to":outsider});
    assert!(menu.choose(put,&intent).is_err());
    assert!(s.game.can_receive(maker,Direction::Put,Some(peer)));
    assert!(!s.game.can_receive(maker,Direction::Pick,Some(peer)));
    let mut denied=own;
    denied.targets.insert("to".into(),outsider.into());
    assert_eq!(s.game.prepare(c,maker,c.primitive(put).unwrap(),&denied).err(),Some("why_not_yours"));
    assert_eq!(balance(&s.game),before-1);
    intent["targets"]=json!({"to":house});
    let mut branch=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    branch.seats.remove(peer);
    branch.resume_resident(peer,c.residents[peer].since,&c.parameters.seat);
    let (delivery,duration)=branch.prepare(c,maker,c.primitive(put).unwrap(),&menu.choose(put,&intent).unwrap()).unwrap();
    let end=branch.minute+duration;
    branch.begin(c,maker,delivery.clone(),end).unwrap();
    s.controls.remove(peer);
    let mut changed=s.restore(&s.encode(&branch,0).unwrap()).unwrap();
    s.controls.insert(peer.to_string());
    changed.wake(peer,end+duration);
    changed.advance(c,end,Some(maker)).unwrap();
    assert_eq!(balance(&changed),before);
    assert_eq!(changed.actors()[peer].alarm_time(),Some(end+duration));
    branch.interrupt(c,maker).unwrap();
    assert_eq!(balance(&branch),before-1);
    assert_eq!(branch.actors()[peer].alarm_time(),None);
    branch.metrics.trace=Some(Vec::new());
    branch.begin(c,maker,delivery,end).unwrap();
    branch.advance(c,end,Some(maker)).unwrap();
    assert_eq!(balance(&branch),before);
    assert!(branch.actors()[peer].activity().is_some()||branch.actors()[peer].alarm_time().is_some_and(|at|at>end));
    assert!(branch.metrics.trace.as_ref().unwrap().iter().any(|r|r[1]==peer&&r[0]==end));
    let result=s.game.act_as(c,&[],&intent,Some(maker));
    assert_eq!(result["result"],"ok","{result}");
    assert_eq!(result["advancedMinutes"],c.parameters.stow_minutes);
    assert_eq!(balance(&s.game),before);
    let stored=|g:&Game|g.local_goods(c,peer).lots.iter().filter(|(_,l)|l.owner==house&&l.resource==food).map(|(_,l)|l.qty).sum::<i128>();
    assert_eq!(stored(&s.game),before);
    let meal=op(c,"ingest");
    let menu=s.game.menu(c,&[],Some(peer));
    let index=menu.keys[&meal].iter().position(|(owner,k)|owner==house&&s.game.ledger().goods()[owner][k].resource==food).unwrap();
    let choose=menu.choose(&meal,&json!({"slots":{"goods":index},"numbers":{"qty":1}})).unwrap();
    let (eat,dt)=s.game.prepare(c,peer,c.primitive(&meal).unwrap(),&choose).unwrap();
    assert!(matches!(&eat,Action::Ingest{from:Source::Lot(owner,_),..} if owner==house));
    s.game.seats.remove(peer);
    s.game.resume_resident(peer,c.residents[peer].since,&c.parameters.seat);
    let end=s.game.minute+dt;
    s.game.begin(c,peer,eat,end).unwrap();
    s.game.advance(c,end,None).unwrap();
    assert_eq!(balance(&s.game),before-1);
    let limit=case["limit"].as_i64().unwrap();
    assert_eq!(limit,c.parameters.work_limit);
    let recipe=case["recipe"].as_str().unwrap();
    let batches=case["batches"].as_i64().unwrap();
    let work=Action::Work{point:case["point"].as_str().unwrap().into(),stock:case["stock"].as_str().unwrap().into(),
        method:case["method"].as_str().unwrap().into(),asked:1};
    let now=s.game.minute;
    for id in [maker,peer]{
        s.game.interrupt(c,id).unwrap();
        let skill=s.game.actors()[id].score(c,&c.recipes[recipe].skill,now).1.unwrap();
        let mut n=batches;
        while c.parameters.craft_minutes(c.scale,&c.recipes[recipe],skill,n).is_ok(){n+=1;}
        let craft=Action::Craft{recipe:recipe.into(),batches:n,skill};
        let wake=s.game.actors()[id].alarm_time();
        assert_eq!(s.game.begin(c,id,craft,now+limit),Err("why_too_long"));
        assert_eq!(s.game.begin(c,id,work.clone(),now+limit+1),Err("why_outing_too_long"));
        assert_eq!(s.game.actors()[id].alarm_time(),wake);
        assert!(s.game.actors()[id].activity().is_none());
        assert_eq!(s.game.minute,now);
    }
    s.game.verify_invariants(c).unwrap();
    println!("HOUSE-WORK {maker} {peer} {house} {food} limit={limit}");
}

// 同一真单分别看自主接单与分趟写账。第二趟按现有成品和练习后的技能重算。
#[test]
fn paid_order_keeps_the_balance_across_work_limits(){
    let mut s=session();
    let ex=order();
    let case=order();
    let split=&case["split"];
    let seller=ex["seller"].as_str().unwrap();
    let buyer=ex["buyer"].as_str().unwrap();
    let name=ex["recipe"].as_str().unwrap();
    let product=ex["want"].as_str().unwrap();
    let coin=ex["coin"].as_str().unwrap();
    let want=split["wanted"].as_i64().unwrap();
    let price=ex["qty"].as_i64().unwrap();
    let station=case["station"].as_str().unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let initial=s.game.ledger().opening_totals(&s.data).unwrap();
    let source=case["house"].as_str().unwrap();
    let raw=case["resource"].as_str().unwrap();
    let qty=case["batches"].as_i64().unwrap()*ex["pick"].as_i64().unwrap();
    let key=s.game.ledger().held(source).find(|(_,l)|l.resource==raw&&l.qty>=qty.into()&&l.place.is_some()).unwrap().0.clone();
    stow(&mut s,seller,Direction::Pick,source,&key,qty);
    for id in [seller,buyer]{go(&mut s,id,station);}
    let c=&s.data;
    let recipe=&c.recipes[name];
    let output=recipe.outputs.iter().find(|p|p.resource==product).unwrap().qty;
    let minutes=split["minutes"].as_i64().unwrap();
    let pay=s.game.payment(buyer,coin,price).unwrap();
    let post=|g:&mut Game,limit|{
        let mut offer=Selection::default();
        offer.lot=Some((buyer.into(),pay.clone()));
        offer.targets.insert("want".into(),product.into());
        offer.numbers.extend([("qty".into(),price),("wantQty".into(),want),("minutes".into(),limit)]);
        g.trade(c,buyer,"offer.post",&offer).unwrap();
        g.offers().values().find(|x|x.maker==buyer).unwrap().id.clone()
    };
    // 买家在场，其他席静置。仅交还卖家给决策器，交期恰等于工时不够，晚一分钟才接。
    let packed=s.encode(&s.game,0).unwrap();
    for deadline in [minutes,minutes+1]{
        let mut branch=s.restore(&packed).unwrap();
        post(&mut branch,deadline);
        branch.seats.remove(seller);
        branch.resume_resident(seller,c.residents[seller].since,&c.parameters.seat);
        branch.decide(c,seller).unwrap();
        let a=&branch.actors()[seller];
        if deadline==minutes{
            assert!(a.recall.job.is_none());
        }else{
            assert_eq!(a.recall.job.unwrap().count,want);
            let x=a.activity().as_ref().unwrap();
            let Action::Craft{batches,..}=&x.action else{panic!("expected work, got {}",json!(x.action))};
            assert_eq!(split["trips"][0]["batches"],*batches);
            assert_eq!(split["trips"][0]["minutes"],x.due-branch.minute);
        }
    }
    let id=post(&mut s.game,c.day);
    let mut accept=Selection::default();
    accept.targets.insert("offer".into(),id);
    let count=|g:&Game,who:&str|g.ledger().carried(who).filter(|l|l.resource==product).map(|l|l.qty).sum::<i128>();
    let received=count(&s.game,buyer);
    for (i,trip) in split["trips"].as_array().unwrap().iter().enumerate(){
        let missing=i128::from(want)-count(&s.game,seller);
        assert_eq!(missing,i128::from(trip["missing"].as_i64().unwrap()));
        let skill=s.game.actors()[seller].score(c,&recipe.skill,s.game.minute).1.unwrap();
        let run=c.parameters.production(c.scale,recipe,skill,output,missing).unwrap();
        if i==0{
            assert_eq!(run.minutes,minutes);
            assert_eq!(case["batches"],run.batches);
            assert!(run.minutes>c.parameters.work_limit);
        }
        assert_eq!(trip["batches"],run.first);
        let plan=s.game.craft_plan(c,seller,name,run.first,s.game.minute,None).unwrap();
        assert!(plan.minutes<=c.parameters.work_limit);
        let due=s.game.minute+plan.minutes;
        s.game.begin(c,seller,Action::Craft{recipe:name.into(),batches:run.first,skill},due).unwrap();
        s.game.advance(c,due,Some(seller)).unwrap();
        if i==0{
            assert!(s.game.trade(c,seller,"offer.accept",&accept).is_err());
            assert_eq!(count(&s.game,buyer),received);
            s.game=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
        }
    }
    s.game.trade(c,seller,"offer.accept",&accept).unwrap();
    assert_eq!(count(&s.game,buyer)-received,i128::from(want));
    assert_eq!(s.game.ledger().opening_totals(c).unwrap(),initial);
    s.game.verify_invariants(c).unwrap();
    println!("ORDER-SPLIT {seller} {buyer} {name} {minutes} minutes delivered={want}");
}

#[test]
fn split_midnight_load_and_corrupt_growth(){
    let mut s=session();
    let sample=order();
    start(&mut s,&[sample["seller"].as_str().unwrap()]);
    let c=&s.data;
    let end=c.day*2;
    let mut whole=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    whole.advance(c,end,None).unwrap();
    for t in [c.day-1,c.day,c.day,c.day+1,end]{
        s.game.advance(c,t,None).unwrap();
        let bytes=s.encode(&s.game,0).unwrap();
        s.game=s.restore(&bytes).unwrap();
        assert!(s.encode(&s.game,0).unwrap()==bytes);
    }
    assert!(serde_json::to_vec(&s.game).unwrap()==serde_json::to_vec(&whole).unwrap());
    let state=serde_json::to_value(&s.game).unwrap();
    let plots=state["fields"]["plots"].as_object().unwrap();
    let crop=plots.iter().find(|(_,x)|x.get("stage").is_some()).unwrap().0;
    let wild=plots.iter().find(|(_,x)|x.get("rem").is_some()).unwrap().0;
    for (path,value) in [("/fields/day".to_owned(),json!(1)),(format!("/fields/plots/{crop}/milli"),json!(-1)),
        (format!("/fields/plots/{crop}/milli"),json!(plots[crop]["milli"].as_i64().unwrap()+1)),
        (format!("/fields/plots/{wild}/rem"),json!("-1")),("/ledger/regrowth".into(),json!({(c.regrowth.source()):{(crop):1}}))]{
        let mut bad=state.clone();
        *bad.pointer_mut(&path).unwrap()=value;
        let mut g:Game=serde_json::from_value(bad).unwrap();
        g.restore_indexes(c).unwrap();
        assert!(g.verify_invariants(c).is_err());
        assert_eq!(s.restore(&s.encode(&g,0).unwrap()).err(),Some(CORRUPT));
    }
}

// 单独使用多席位开局，其余席位不操作。选有实物家粮的一户，仅由一人使用本户粮食。
// 他的饮食、睡眠和行程由真实决策器安排，正常推进至首熟，从不修改日期、状态或存量。
#[test]
fn living_harvest_and_resume_at_the_real_boundary(){
    let mut s=session();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let (field,ripe_day)=s.data.regrowth.first_harvest(&s.data);
    let c=&s.data;
    let src=c.sources[field].iter().find(|r|r.unit==field).unwrap();
    let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&src.kind)).unwrap().0;
    let product=&src.product;
    let stock=&src.stock;
    let id=c.residents.iter().filter(|(_,r)|c.places[&r.place].town==c.places[field].town)
        .max_by_key(|(_,r)|r.body.household.iter().flat_map(|h|s.game.ledger().held(h))
            .filter(|(_,l)|&l.resource==product).map(|(_,l)|l.qty).sum::<i128>()).unwrap().0.clone();
    let end=ripe_day*c.day;
    let original=s.game.ledger().opening_totals(c).unwrap();
    let available=|g:&Game|g.ledger().reserves()[&src.unit][stock];
    let pocket=|g:&Game|g.ledger().carried(&id).filter(|l|&l.resource==product).map(|l|l.qty).sum::<i128>();
    while s.game.minute<end{
        assert!(!s.game.actors()[&id].lost,"{id} lost at {}",s.game.minute);
        if s.game.actors()[&id].activity().is_none(){s.game.decide(c,&id).unwrap();}
        let next=s.game.actors()[&id].activity().as_ref().map_or(s.game.minute+c.parameters.tick,|x|x.due);
        assert_eq!(available(&s.game),0);
        s.game.advance(c,end.min(next),None).unwrap();
    }
    assert!(!s.game.actors()[&id].lost);
    assert!(available(&s.game)>0);
    if let Some(due)=s.game.actors()[&id].activity().as_ref().map(|x|x.due){s.game.advance(c,due,None).unwrap();}
    if s.game.actors()[&id].site()!=field{
        let a=&s.game.actors()[&id];
        let (dt,landing)=c.walk(a.site(),a.pos(),field,s.game.minute,s.game.ledger().speed(c,&id,&a.body)).unwrap();
        let at=s.game.minute+dt.max(1);
        s.game.begin(c,&id,Action::Walk{place:field.into(),landing},at).unwrap();
        s.game.advance(c,at,Some(&id)).unwrap();
    }
    let c=&s.data;
    let opening=available(&s.game);
    let held=pocket(&s.game);
    let harvest=op(c,"take");
    let intent=json!({"payload":"act","act":harvest,"targets":{"point":field,"stock":stock,"method":method},"numbers":{"minutes":1}});
    let menu=s.game.menu(c,&[],Some(&id));
    assert!(menu.choose(&harvest,&intent).is_ok());
    assert!(!s.game.directly_available(c,&id,&src.unit,stock,product));
    let saved=s.encode(&s.game,0).unwrap();
    let mut human=s.restore(&saved).unwrap();
    let result=human.act_as(c,&[],&intent,Some(&id));
    assert_eq!(result["result"],"ok","{result}");
    let qty=i128::from(c.parameters.methods[method].rate/c.items[product].mass);
    assert_eq!(opening-available(&human),qty);
    assert_eq!(pocket(&human)-held,qty);
    let eat=op(c,"ingest");
    let menu=human.menu(c,&[],Some(&id));
    let i=menu.keys[&eat].iter().position(|(owner,k)|owner==&id&&&human.ledger().goods()[owner][k].resource==product).unwrap();
    let bite=json!({"payload":"act","act":eat,"slots":{"goods":i},"numbers":{"qty":1}});
    let mut copy=s.restore(&s.encode(&human,0).unwrap()).unwrap();
    let result=human.act_as(c,&[],&bite,Some(&id));
    assert_eq!(result["result"],"ok","{result}");
    assert_eq!(copy.act_as(c,&[],&bite,Some(&id)),result);
    assert_eq!(pocket(&human),held+qty-1);
    assert!(s.encode(&copy,0).unwrap()==s.encode(&human,0).unwrap());
    assert_eq!(original,human.ledger().opening_totals(c).unwrap());

    // 同一现场等到身体产生真实饥饿，再交还此席位让本人拿主意。
    let mut npc=s.restore(&saved).unwrap();
    let hungry=|g:&Game|{
        let body=&g.actors()[&id].body;
        body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0)
            &&c.items[product].supply[&body.species].get(&n.id).is_some_and(|&x|x>0)&&n.overflow.is_some())
    };
    while !hungry(&npc)&&npc.minute<end+c.day{npc.advance(c,npc.minute+c.parameters.tick,None).unwrap();}
    assert!(hungry(&npc)&&!npc.actors()[&id].lost);
    s.controls.remove(&id);
    npc.seats.remove(&id);
    npc.resume_resident(&id,c.residents[&id].since,&c.parameters.seat);
    assert!(npc.perceive(c,&id).here.iter().any(|l|l.point==field&&l.available==opening&&&l.row.product==product));
    npc.decide(c,&id).unwrap();
    let action=npc.actors()[&id].activity().as_ref().expect("hungry resident");
    let Action::Work{point,stock:chosen,asked,..}=&action.action else{panic!("{} chose {}",id,json!(action))};
    assert_eq!((point.as_str(),chosen),(field,stock));
    let (n,due)=(i128::from(*asked),action.due);
    assert!(n>0&&due-npc.minute<=c.parameters.work_limit);
    let mut resumed=s.restore(&s.encode(&npc,0).unwrap()).unwrap();
    for g in [&mut npc,&mut resumed]{
        g.advance(c,due,None).unwrap();
        assert_eq!(opening-available(g),n);
        assert_eq!(pocket(g)-held,n);
        assert_eq!(original,g.ledger().opening_totals(c).unwrap());
        g.verify_invariants(c).unwrap();
    }
    assert!(s.encode(&npc,0).unwrap()==s.encode(&resumed,0).unwrap());
    println!("RIPE-HARVEST field={field} actor={id} at={end} opening={opening} player={qty} eaten=1 autonomous={n} due={due}");
}

#[test]
fn calendar_boundaries_and_resident_terrain(){
    let s=session();
    let c=&s.data;
    let r=c.residents.values().next().unwrap();
    for (id,cal) in c.environment["calendars"].as_object().unwrap(){
        let mut day=0;
        for (year,months) in cal["cycle"].as_array().unwrap().iter().enumerate(){
            for m in months.as_array().unwrap(){
                let days=m["days"].as_i64().unwrap();
                for i in [0,days-1]{
                    let minute=(day+i)*c.day+cal["epochMinute"].as_i64().unwrap();
                    let now=c.now(&r.place,&r.pos,Some(id),minute,(0,c.scale));
                    assert_eq!(now["calendar"],json!({"id":id,"year":year+1,"month":m["month"],"leap":m["leap"],
                        "day":i+1,"weekOfMonth":1+i/cal["weekDays"].as_i64().unwrap()}));
                    assert_eq!(now["dayPart"],(minute-cal["dayParts"]["offsetMinutes"].as_i64().unwrap()).rem_euclid(c.day)
                        *cal["dayParts"]["count"].as_i64().unwrap()/c.day);
                }
                day+=days;
            }
        }
        assert_eq!(cal["length"],day);
    }
    for resident in c.residents.values(){
        let pos=&resident.pos;
        let now=c.now(&resident.place,pos,resident.calendar.as_deref(),c.at,(0,c.scale));
        assert_eq!(now["gaps"].as_array().unwrap().contains(&json!("calendar_from")),resident.calendar.is_none());
        let tile=c.terrain.iter().find(|t|t.w==pos.w&&(t.x..t.x+c.side()).contains(&pos.x)&&(t.y..t.y+c.side()).contains(&pos.y)).unwrap();
        assert_eq!(now["cellClass"],json!(tile.class));
        assert_eq!(now["elevationM"].as_f64(),Some(tile.z));
    }
}

#[test]
fn returning_tools_and_containers_does_not_wake_kin_and_notes_follow_each_piece(){
    let mut s=session();
    let ex=order();
    let maker=ex["buyer"].as_str().unwrap();
    let peer=ex["seller"].as_str().unwrap();
    let case=order();
    let house=case["house"].as_str().unwrap();
    start(&mut s,&[maker,peer]);
    let menu=s.game.menu(&s.data,&[],Some(maker));
    let pick=menu.rows.iter().find(|r|r["direction"]==json!(Direction::Pick)).unwrap();
    let mut goods=Vec::new();
    for (i,(owner,key)) in menu.keys[pick["act"].as_str().unwrap()].iter().enumerate(){
        if owner!=house{continue;}
        let l=&s.game.ledger().goods()[owner][key];
        let item=&s.data.items[&l.resource];
        if !item.trade||item.medium||!item.supply[&s.game.actors()[maker].body.species].is_empty(){continue;}
        let wear=l.wear.map(|w|w.0 as f64/s.data.scale as f64);
        assert_eq!(pick["notes"]["goods"][i]["durability"],json!(wear));
        goods.push((key.clone(),l.resource.clone(),wear,!item.fits.is_empty()));
    }

    assert!(goods.iter().any(|a|a.3&&a.2.is_some()&&goods.iter().any(|b|b.1==a.1&&b.2!=a.2)));
    for (key,_,_,_) in &goods{stow(&mut s,maker,Direction::Pick,house,key,1);}
    let coin=ex["coin"].as_str().unwrap();
    let key=s.game.payment(maker,coin,1).unwrap();
    let l=&s.game.ledger().goods()[maker][&key];
    assert!(s.data.items[coin].medium&&s.data.items[coin].fits.is_empty());
    goods.push((key,l.resource.clone(),None,false));
    assert!(goods.iter().any(|g|!g.3));
    let c=&s.data;
    let menu=s.game.menu(c,&[],Some(maker));
    let mut put=Vec::new();
    for row in &menu.rows{
        let Some(keys)=menu.keys.get(row["act"].as_str().unwrap()) else{continue};
        for (i,(holder,key)) in keys.iter().enumerate(){
            let l=&s.game.ledger().goods()[holder][key];
            if holder!=maker||!goods.iter().any(|g|g.1==l.resource){continue;}
            assert_eq!(row["notes"]["goods"][i]["durability"],json!(l.wear.map(|w|w.0 as f64/c.scale as f64)));
            if row["direction"]==json!(Direction::Put){put.push(key.clone());}
        }
    }
    assert!(put.len()>=goods.len());
    s.game.seats.remove(peer);
    s.game.resume_resident(peer,c.residents[peer].since,&c.parameters.seat);
    s.game.metrics.trace=Some(vec![]);
    for key in put{
        let end=s.game.minute+c.parameters.stow_minutes;
        let give=Action::Stow{direction:Direction::Put,owner:maker.into(),key,qty:1,to:Some(house.into())};
        s.game.begin(c,maker,give,end).unwrap();
        s.game.advance(c,end,Some(maker)).unwrap();
        assert_eq!(s.game.actors()[peer].alarm_time(),None);
        assert!(s.game.actors()[peer].activity().is_none());
        assert!(!s.game.metrics.trace.as_ref().unwrap().iter().any(|r|r[1]==peer));
    }
    s.game.decide(c,peer).unwrap();
    s.game.verify_invariants(c).unwrap();
}
