use super::*;
use crate::ledger::INVALID;

#[test]
fn every_origin_opens_with_its_skills_and_menu(){
    let mut s=session();
    let row=s.d.initial.opening[0].clone();
    let slots=&row["slots"];
    let town=slots["place"][0].as_str().unwrap();
    let lodge=slots["lodge"].as_array().unwrap().iter().position(|v|v==&s.data.homes[town][0]).unwrap();
    let origins=slots["origin"].as_array().unwrap();
    assert!(!origins.is_empty());
    for (index,origin) in origins.iter().enumerate(){
        s.game=Game::new(&s.data);
        let create=json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":index}});
        let result=s.dispatch("act",json!({"route":"menu","body":create})).unwrap();
        assert_eq!(result["result"],"ok","{origin} {result}");
        let v=s.dispatch("snapshot",json!({"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap();
        assert_eq!(v["result"],"ok","{origin} {v}");
        let choice=s.game.birth.as_ref().unwrap();
        assert_eq!(origin,&choice["origin"]);
        let t=s.data.birth(choice).unwrap();
        let keys=v["self"]["skills"].as_array().unwrap().iter().map(|r|r["skill"].as_str().unwrap());
        assert!(keys.eq(t.body.skills.keys().map(String::as_str)));
        let menu=s.game.menu(&s.data,&s.d.initial.opening,Some(&t.subject));
        assert!(!menu.rows.is_empty());
        assert_eq!(v["menu"],json!(menu.rows));
        s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    }
}

#[test]
fn incomplete_birth_skill_data_fails_at_mount(){
    for rules in [false,true]{
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=&mut day.initial.county;
        let t=c["births"].as_object_mut().unwrap().values_mut().next().unwrap()
            .as_object_mut().unwrap().values_mut().next().unwrap()
            .as_object_mut().unwrap().values_mut().next().unwrap()
            .as_object_mut().unwrap().values_mut().find(|t|!t["body"]["skills"].as_object().unwrap().is_empty()).unwrap();
        let skill=t["body"]["skills"].as_object().unwrap().keys().next().unwrap().clone();
        if rules{c["learning"]["skills"].as_object_mut().unwrap().remove(&skill).unwrap();}
        else{t["body"]["factors"].as_object_mut().unwrap().remove(&skill).unwrap();}
        assert!(County::take(&mut day).is_err());
    }
}

fn bid(s:&Session,id:&str,coin:&str,want:&str)->Selection{
    let mut offer=Selection::default();
    offer.lot=Some((id.into(),s.game.payment(id,coin,1).unwrap()));
    offer.targets.insert("want".into(),want.into());
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),s.data.parameters.expiry)]);
    offer
}

#[test]
fn menu_renewal_extends_the_original_deadline(){
    let mut s=session();
    let ex=order();
    let buyer=ex["buyer"].as_str().unwrap();
    start(&mut s,&[buyer]);
    let mut post=bid(&s,buyer,ex["coin"].as_str().unwrap(),ex["want"].as_str().unwrap());
    // 使其他居民无法在到期前完成交割，单独观察时钟和索引。
    post.numbers.insert("wantQty".into(),s.data.actions[&op(&s.data,"offer.post")]["slots"]["wantQty"]["max"].as_i64().unwrap());
    s.game.trade(&s.data,buyer,"offer.post",&post).unwrap();
    let key=s.game.offers().keys().next().unwrap().clone();
    let act=op(&s.data,"offer.renew");
    let mut prior=s.game.offers()[&key].expires;
    for field in ["default","min"]{
        let v=view(&mut s,buyer);
        let row=v["menu"].as_array().unwrap().iter().find(|a|a["act"]==act).unwrap();
        let minutes=row["numbers"]["minutes"][field].as_i64().unwrap();
        let slot=row["slots"]["offer"].as_array().unwrap().iter().position(|k|k==&key).unwrap();
        let result=s.dispatch("act",json!({"route":"menu","seat":buyer,"body":{"payload":"act","act":act,
            "slots":{"offer":slot},"numbers":{"minutes":minutes}}})).unwrap();
        assert_eq!(result["result"],"ok","{result}");
        assert_eq!(result["advancedMinutes"],0);
        prior+=minutes;
        assert_eq!(s.game.offers()[&key].expires,prior);
        assert_eq!(view(&mut s,buyer)["offers"][0]["expiresAtMinute"],prior);
    }
    let mut invalid=Selection::default();
    invalid.targets.insert("offer".into(),key.clone());
    for minutes in [0,1i64<<53,i64::MAX]{
        invalid.numbers.insert("minutes".into(),minutes);
        assert_eq!(s.game.trade(&s.data,buyer,"offer.renew",&invalid),Err(INVALID));
        assert_eq!(s.game.offers()[&key].expires,prior);
    }
    s.game.verify_invariants(&s.data).unwrap();
    let mut restored=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    assert_eq!(restored.offers()[&key].expires,prior);
    restored.advance(&s.data,prior-1,None).unwrap();
    assert_eq!(restored.offers()[&key].expires-restored.minute,1);
    restored.advance(&s.data,prior,None).unwrap();
    assert!(!restored.offers().contains_key(&key));
    restored.verify_invariants(&s.data).unwrap();
}

#[test]
fn large_public_demand_reaches_a_real_market_decision(){
    let mut s=session();
    let ex=order();
    let buyer=ex["buyer"].as_str().unwrap();
    let seller=ex["seller"].as_str().unwrap();
    start(&mut s,&[buyer,seller]);
    let market=s.game.actors()[seller].recall.market.unwrap();
    let place=s.data.geo.name(market).to_owned();
    for id in [buyer,seller]{go(&mut s,id,&place);}
    let want=ex["want"].as_str().unwrap();
    let g=s.data.products.id[want];
    assert!(s.data.products.made[g.0]||s.data.products.solid[g.0]);
    let mut post=bid(&s,buyer,ex["coin"].as_str().unwrap(),want);
    let seq=s.game.offer_seq();
    let max=s.data.actions[&op(&s.data,"offer.post")]["slots"]["wantQty"]["max"].as_i64().unwrap();
    for field in ["qty","wantQty"]{
        for amount in [0,-1,max+1,i64::MAX]{
            post.numbers.insert(field.into(),amount);
            assert_eq!(s.game.trade(&s.data,buyer,"offer.post",&post),Err(INVALID));
            assert_eq!(s.game.offer_seq(),seq);
        }
        post.numbers.insert(field.into(),1);
    }
    post.numbers.insert("wantQty".into(),max);
    let count=i64::MAX/max+1;
    for _ in 0..count{s.game.trade(&s.data,buyer,"offer.post",&post).unwrap();}
    assert_eq!(s.game.local(&s.data,seller).offers.iter().filter(|o|!o.mine&&!o.busy&&o.want==want).count(),count as usize);
    s.game.public_facts(&s.data,seller,false);
    let tally=&s.game.actors()[seller].recall.markets.iter().find(|m|m.key==market).unwrap().value;
    assert!(tally.bids.contains(&(g,i128::from(count)*i128::from(max))));
    s.game.seats.remove(seller);
    s.controls.remove(seller);
    s.game.resume_resident(seller,s.data.residents[seller].since,&s.data.parameters.seat);
    s.game.wake(seller,s.game.minute+1);
    let before=s.game.metrics.at_market;
    let result=s.dispatch("step",json!({"minutes":1})).unwrap();
    assert_eq!(result["result"],"ok","{result}");
    assert!(s.game.metrics.at_market>before);
    assert_ne!(s.game.actors()[seller].alarm_time(),Some(s.game.minute));
    s.game.verify_invariants(&s.data).unwrap();
    s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
}

#[test]
fn hearing_a_counter_settles_the_meal_before_saving_shared_work(){
    let mut s=session();
    s.root.push("watch");
    let ex=order();
    let maker=ex["seller"].as_str().unwrap();
    let peer=ex["buyer"].as_str().unwrap();
    let recipe=ex["recipe"].as_str().unwrap();
    start(&mut s,&[maker,peer]);
    let home=s.game.actors()[maker].site();
    let rule=&s.data.recipes[recipe];
    let place=s.data.places.iter().find(|(_,p)|p.town==s.data.places[home].town&&p.anchor.is_some()&&p.landmark&&
        rule.inputs.iter().filter(|g|g.iter().all(|o|!o.consumed)).all(|g|g.iter().any(|o|o.items.iter().any(|i|p.tools.contains(i))))).unwrap().0.clone();
    let ingredient=rule.inputs.iter().flatten().find(|o|o.consumed).unwrap();
    let lots=s.game.ledger().reachable(maker,&s.game.actors()[maker].body,home,Some(home));
    let (key,raw)=lots.iter().copied().find(|(_,l)|l.loose&&l.place.is_some()&&l.qty>i128::from(ingredient.qty)
        &&ingredient.items.contains(&s.data.items[&l.resource].item)).unwrap();
    let (owner,key,resource,each)=(raw.owner.clone(),key.clone(),raw.resource.clone(),ingredient.qty);
    let (key2,piece)=lots.into_iter().find(|(_,l)|l.owner==owner&&l.instance.is_some()&&l.place.is_some()).unwrap();
    let (key2,item)=(key2.clone(),s.data.items[&piece.resource].item.clone());
    stow(&mut s,maker,Direction::Pick,&owner,&key2,1);
    stow(&mut s,maker,Direction::Pick,&owner,&key,each);
    stow(&mut s,peer,Direction::Pick,&owner,&key,1);
    go(&mut s,maker,&place);
    go(&mut s,peer,&place);
    let key=s.game.payment(maker,&resource,each).unwrap();
    stow(&mut s,maker,Direction::Put,maker,&key,each);
    // 先当面议价，双方空闲时合法发话。听到答复前同户两人都能开始使用地上的一批料。
    let coin=ex["coin"].as_str().unwrap();
    let post=bid(&s,peer,&resource,coin);
    s.game.trade(&s.data,peer,"offer.post",&post).unwrap();
    let root=s.game.posted(s.game.actors().id(peer)).next().unwrap().id.clone();
    let mut reply=bid(&s,maker,coin,&resource);
    reply.targets.clear();
    reply.targets.insert("offer".into(),root);
    reply.numbers.remove("minutes");
    reply.numbers.insert("wantQty".into(),1i64<<53);
    assert_eq!(s.game.trade(&s.data,maker,"offer.counter",&reply),Err(INVALID));
    assert_eq!(s.game.talks(peer).count(),0);
    reply.numbers.insert("wantQty".into(),1);
    s.game.trade(&s.data,maker,"offer.counter",&reply).unwrap();
    let now=s.game.minute;
    let ingest=op(&s.data,"ingest");
    let menu=s.game.menu(&s.data,&[],Some(peer));
    let slot=menu.keys[&ingest].iter().position(|(who,k)|who==maker&&s.game.ledger().goods()[who][k].resource==resource).unwrap();
    let meal=(1..=each).find_map(|qty|{
        let sel=menu.choose(&ingest,&json!({"slots":{"goods":slot},"numbers":{"qty":qty}})).ok()?;
        let (_,dt)=s.game.prepare(&s.data,peer,s.data.primitive(&ingest)?,&sel).ok()?;
        (dt>s.data.parameters.turn&&qty>=dt).then_some(qty)
    }).unwrap();
    let plan=s.game.craft_plan(&s.data,maker,recipe,1,now,None).unwrap();
    s.game.begin(&s.data,maker,Action::Craft{recipe:recipe.into(),batches:1,skill:plan.skill},now+plan.minutes).unwrap();
    let before=s.encode(&s.game,0).unwrap();
    // 模拟过账后遗漏中断的旧故障。守恒仍成立，缺掉的一份原料足以使写盘和恢复都拒绝。
    let (holder,key)=menu.keys[&ingest][slot].clone();
    s.game.post(&s.data,&[crate::ledger::Leg{from:crate::ledger::Source::Lot(holder,key),
        resource:resource.clone(),qty:1,to:None}]).unwrap();
    assert_eq!(s.game.craft_inputs(&s.data,maker,&s.data.recipes[recipe],1).err(),Some("why_missing_input"));
    assert!(s.game.verify_invariants(&s.data).is_err());
    assert_eq!(s.storage("menu",&json!({"payload":"act","save":"save","saveSlot":0})),Err(CORRUPT));
    assert_eq!(s.restore(&s.encode(&s.game,0).unwrap()).err(),Some(CORRUPT));
    for reason in ["why_missing_input","why_piece_input"]{
        // 当前配方没有逐件原料。隔离本次试验，把同一户取来的实物列为散料之后的候选。
        if reason=="why_piece_input"{
            let group=s.data.recipes.get_mut(recipe).unwrap().inputs.iter_mut().find(|g|g[0].consumed).unwrap();
            group.push(crate::data::Ingredient{items:vec![item.clone()],qty:1,consumed:true});
        }
        s.game=s.restore(&before).unwrap();
        assert_eq!(s.game.dependent().len(),1);
        let result=s.dispatch("act",json!({"seat":peer,"route":"menu","body":{"payload":"act","act":ingest,
            "slots":{"goods":slot},"numbers":{"qty":meal}}})).unwrap();
        assert_eq!(result["result"],"ok","{result}");
        assert_eq!(result["stoppedByWatch"],true,"{result}");
        assert_eq!(result["advancedMinutes"],s.data.parameters.turn);
        let eaten=result["facts"]["qty"].as_i64().unwrap();
        assert!(eaten>0&&eaten<meal);
        assert_eq!(s.game.craft_inputs(&s.data,maker,&s.data.recipes[recipe],1).err(),Some(reason));
        assert!(s.game.dependent().is_empty());
        assert!(s.game.actors()[maker].activity().is_none());
        assert!(s.game.events.iter().any(|e|e["actor"]==maker&&e["reason"]==reason&&e["facts"]["batches"]==0));
        let bytes=s.encode(&s.game,0).unwrap();
        for op in ["save","load"]{
            let answer=s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}})).unwrap();
            assert_eq!(answer["result"],"ok","{answer}");
        }
        assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
        assert_eq!(s.game.step(&s.data,1)["result"],"ok");
    }
}

#[test]
fn busy_maker_refuses_trade_and_heavier_pack_cannot_erase_finished_work(){
    use crate::ledger::{Leg,Source};
    let mut s=session();
    let sample=order();
    let buyer=sample["buyer"].as_str().unwrap();
    let seller=sample["seller"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let c=&s.data;
    let initial=s.game.ledger().opening_totals(c).unwrap();
    let a=&s.game.actors()[buyer];
    let site=c.places.iter().find(|(site,p)|!p.targets.is_empty()&&
        c.walk(a.site(),a.pos(),site,s.game.minute,a.body.speed).is_ok()&&
        c.geo.nearby[c.geo.by_name[*site].0].iter().any(|&t|{
            let (_,r)=c.geo.source(t);
            !r.vessel&&s.game.limit(c,buyer,r).is_ok_and(|q|q>1)
        })).unwrap().0.clone();
    // 先取走真实家中一批有分量的货物，与同户买主走到同一取用点。
    let house=&s.game.actors()[seller].body.household[0];
    let (key,lot)=s.game.ledger().held(house).filter(|(_,l)|l.loose&&l.spendable&&l.place.as_ref()==Some(a.site())&&
        c.items.get(&l.resource).is_some_and(|i|i.trade&&i.mass>0&&!i.medium)&&!c.products.needs_vessel(&l.resource))
        .max_by_key(|(_,l)|l.qty*c.items[&l.resource].mass as i128).unwrap();
    let resource=lot.resource.clone();
    let (holder,key)=(house.clone(),key.clone());
    let mass=c.items[&resource].mass as i128;
    let mut post=bid(&s,buyer,coin,&resource);
    let qty=1+a.motion(c,&a.body).unslowed(&c.parameters.speed,c.scale,
        s.game.ledger().mass(c,buyer),mass as i64,lot.qty) as i64;
    stow(&mut s,seller,Direction::Pick,&holder,&key,qty);
    for id in [seller,buyer]{go(&mut s,id,&site);}
    let c=&s.data;
    let (point,r)=c.geo.nearby[s.game.actors()[buyer].location().0].iter().map(|&t|c.geo.source(t))
        .find(|(_,r)|!r.vessel&&s.game.limit(c,buyer,r).is_ok()).unwrap();
    let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&r.kind)).unwrap().0;
    post.numbers.insert("wantQty".into(),qty);
    s.game.trade(c,buyer,"offer.post",&post).unwrap();
    let mut accept=Selection::default();
    accept.targets.insert("offer".into(),s.game.offers().keys().next().unwrap().clone());
    let duration=60;
    let asked=s.game.harvest(c,buyer,point,&r.stock,method,duration).unwrap().qty as i64;
    let end=s.game.minute+duration;
    let work=Action::Work{point:point.into(),stock:r.stock.clone(),method:method.clone(),asked};
    let field=|g:&Game|g.ledger().reserves()[&r.unit][&r.stock];
    let ground=|g:&Game|g.ledger().held(buyer).filter(|(_,l)|l.resource==r.product&&l.place.as_ref()==Some(&site)).map(|(_,l)|l.qty).sum::<i128>();
    let before=(field(&s.game),ground(&s.game));
    let mut free=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    free.trade(c,seller,"offer.accept",&accept).unwrap();
    s.game.begin(c,buyer,work,end).unwrap();
    s.game.advance(c,end-duration/2,None).unwrap();
    assert_eq!(s.game.trade(c,seller,"offer.accept",&accept),Err("why_maker_busy"));
    // 忙时真实应单被拦。另以同一笔实物转账验证在途负重变化，不解除忙碌限制。
    let goods=s.game.payment(seller,&resource,qty).unwrap();
    s.game.post(c,&[Leg{from:Source::Lot(seller.into(),goods),resource,qty:qty.into(),to:Some((buyer.into(),None))}]).unwrap();
    assert_eq!(s.game.limit(c,buyer,r),Err("why_too_heavy"));
    let mut resume=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    let mut cut=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    let facts=cut.interrupt(c,buyer).unwrap();
    assert_eq!(facts["ground"],asked/2);
    assert_eq!(ground(&cut)-before.1,i128::from(asked/2));
    for g in [&mut s.game,&mut resume]{
        let facts=g.advance(c,end,Some(buyer)).unwrap();
        assert_eq!(facts,json!({"asked":asked,"ground":asked,"qty":0}));
        assert_eq!(before.0-field(g),i128::from(asked));
        assert_eq!(ground(g)-before.1,i128::from(asked));
        assert_eq!(g.ledger().opening_totals(c).unwrap(),initial);
        g.verify_invariants(c).unwrap();
    }
    assert_eq!(s.encode(&s.game,0).unwrap(),s.encode(&resume,0).unwrap());
    println!("GROUND {buyer} {site} {asked} in {duration} minutes");
}

#[test]
fn last_fill_loses_both_old_and_new_water_after_restore(){
    let mut s=session();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let c=&s.data;
    let initial=s.game.ledger().opening_totals(c).unwrap();
    // 真档中只挑可步行到当地水源且尚能用的旧容器，逐次取一件直至磨尽。
    let mut choices=Vec::new();
    for (id,r) in &c.residents{
        for h in &r.body.household{
            for (key,l) in s.game.ledger().held(h){
                let Some((left,_))=l.wear else{continue};
                if l.place.as_deref()!=Some(&r.place){continue;}
                let per=c.usage.rules[&l.resource].per;
                let uses=(left+per-1)/per;
                if uses<2{continue;}
                for (site,p) in &c.places{
                    if p.town!=c.places[&r.place].town||p.targets.is_empty(){continue;}
                    for &tap in &c.geo.nearby[c.geo.by_name[site].0]{
                        let (_,row)=c.geo.source(tap);
                        if row.vessel&&crate::ledger::Ledger::capacity(c,l,&row.product).is_ok_and(|n|n>=uses.into())
                            &&s.game.ledger().room(c,id,&row.product,None)==Ok(0)
                            &&c.walk(&r.place,&r.pos,site,s.game.minute,r.body.speed).is_ok(){
                            choices.push((uses,id.clone(),h.clone(),key.clone(),site.clone(),tap));
                        }
                    }
                }
            }
        }
    }
    let (uses,id,house,key,site,tap)=choices.into_iter().min_by_key(|x|x.0).unwrap();
    stow(&mut s,&id,Direction::Pick,&house,&key,1);
    go(&mut s,&id,&site);
    let c=&s.data;
    let (point,row)=c.geo.source(tap);
    let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&row.kind)).unwrap().0;
    let work=Action::Work{point:point.into(),stock:row.stock.clone(),method:method.clone(),asked:1};
    let balance=|g:&Game|g.ledger().carried(&id).filter(|l|l.resource==row.product).map(|l|l.qty).sum::<i128>();
    let stock=|g:&Game|g.ledger().reserves()[&row.unit][&row.stock];
    let before=stock(&s.game);
    for n in 1..uses{
        let end=s.game.minute+1;
        s.game.begin(c,&id,work.clone(),end).unwrap();
        let f=s.game.advance(c,end,Some(&id)).unwrap();
        assert_eq!(f["qty"],1);
        assert_eq!(balance(&s.game),i128::from(n));
    }
    let end=s.game.minute+1;
    s.game.begin(c,&id,work,end).unwrap();
    let pending=s.encode(&s.game,0).unwrap();
    let wants=s.game.actors()[&id].recall.wants.clone();
    let mut resume=s.restore(&pending).unwrap();
    for g in [&mut s.game,&mut resume]{
        let old=balance(g);
        let f=g.advance(c,end,Some(&id)).unwrap();
        assert_eq!(f,json!({"asked":1,"qty":1-uses,"broken":1,"spill":uses}));
        assert_eq!(g.actors()[&id].recall.wants,wants);
        assert_eq!(balance(g)-old,i128::from(1-uses));
        assert_eq!(balance(g),0);
        assert_eq!(before-stock(g),i128::from(uses));
        assert_eq!(g.ledger().opening_totals(c).unwrap(),initial);
        g.verify_invariants(c).unwrap();
        println!("BROKEN {id} {point} {f}");
    }
    assert_eq!(s.encode(&s.game,0).unwrap(),s.encode(&resume,0).unwrap());
    // 从同一次取水完成前分支。交回自主资格后才会记补购，保留碎罐和回家两段读档对照。
    s.game=s.restore(&pending).unwrap();
    s.controls.remove(&id);
    s.game.seats.remove(&id);
    s.game.resume_resident(&id,c.residents[&id].since,&c.parameters.seat);
    let mut resume=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    for g in [&mut s.game,&mut resume]{
        g.advance(c,end,None).unwrap();
        assert_eq!(g.metrics.broken,1);
        assert_eq!(g.metrics.spilled,uses as u64);
        assert_eq!(balance(g),0);
        assert_eq!(before-stock(g),i128::from(uses));
        assert_eq!(g.ledger().opening_totals(c).unwrap(),initial);
        assert_eq!(g.actors()[&id].recall.wants.len(),wants.len()+1);
        // 下一项自主活动尚未耗时，停在这里分别核对报价和家中补货。
        g.interrupt(c,&id).unwrap();
        g.verify_invariants(c).unwrap();
    }
    assert_eq!(s.encode(&s.game,0).unwrap(),s.encode(&resume,0).unwrap());
    // 报价副本由用例逐步驱动。到集后若同时自主开工，忙碌时的易物单会被推迟。
    // 只暂停决策，碎罐后读回的需求、库存与报价条件均保留。返家分支仍自主。
    let mut quote=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    assert!(quote.actors()[&id].autonomous.is_some());
    quote.cancel_wake(quote.actors().id(&id));
    let mut state=json!(quote);
    state["actors"][&id]["autonomous"]=Value::Null;
    let quote=s.checked_state(serde_json::from_value(state).unwrap()).unwrap();
    assert_eq!(quote.actors()[&id].recall.wants,s.game.actors()[&id].recall.wants);
    quote.check_replacement_offer(c,&id);
    for g in [&mut s.game,&mut resume]{
        let &(good,n)=g.actors()[&id].recall.wants.first().unwrap();
        assert!(n>0);
        let product=c.products.name(good);
        let home=g.actors()[&id].home.clone().unwrap();
        let donor=c.residents.values().flat_map(|r|&r.body.household).filter(|h|*h!=&house).find_map(|h|{
            g.ledger().held(h).find(|(_,l)|l.resource==product&&l.instance.is_some()&&l.place.is_some())
                .map(|(k,_)|crate::ledger::Source::Lot(h.clone(),k.clone()))
        }).unwrap();
        g.post(c,&[crate::ledger::Leg{from:donor,resource:product.into(),qty:1,to:Some((house.clone(),Some(home.clone())))}]).unwrap();
        g.settle_wants(c,&id);
        assert!(g.actors()[&id].recall.wants.contains(&(good,n)));
        let a=&g.actors()[&id];
        let (dt,landing)=c.walk(a.site(),a.pos(),&home,g.minute,g.ledger().speed(c,&id,&a.body)).unwrap();
        let end=g.minute+dt.max(1);
        g.begin(c,&id,Action::Walk{place:home,landing},end).unwrap();
        g.advance(c,end,Some(&id)).unwrap();
        assert!(!g.actors()[&id].recall.wants.iter().any(|(k,_)|*k==good));
        assert_eq!(g.ledger().opening_totals(c).unwrap(),initial);
        g.verify_invariants(c).unwrap();
    }
    assert_eq!(s.encode(&s.game,0).unwrap(),s.encode(&resume,0).unwrap());
}
