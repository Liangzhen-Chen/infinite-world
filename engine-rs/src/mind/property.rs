use super::*;
use crate::{day0::Day0,data::Direction,memory::Trace};
use std::path::Path;

#[test]
fn ordered_piece_stays_in_hand_and_urgent_supply_survives_sale(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,house,name,keys)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id).unwrap();
        let house=b.view.body.household.first()?;
        if b.residence!=Some(b.view.site){return None;}
        b.view.lots.iter().find_map(|(_,l)|{
            if l.owner!=*house||l.place.is_none()||l.wear.is_none()||b.surplus(&l.resource)<=0{return None;}
            let item=&c.items[&l.resource];
            if !item.fits.keys().any(|r|vessel::holds(item,r)>0){return None;}
            let keys=b.view.lots.iter().filter(|(_,k)|k.owner==*house&&k.place.is_some()&&k.wear.is_some()&&k.resource==l.resource)
                .map(|(k,_)|(*k).clone()).collect::<Vec<_>>();
            (keys.len()>=2).then(||(id.clone(),house.clone(),l.resource.clone(),keys))
        })
    }).unwrap();
    let good=c.products.id[&name];
    let when=Trace{minute:g.minute,repeats:0};
    g.recall_mut(&id).orders.push((good,1,when));
    let before=g.projected(&c,&id).unwrap().surplus(&name);
    let move_piece=|g:&mut Game,direction:Direction,key:&String|{
        let put=direction==Direction::Put;
        let end=g.minute+c.parameters.stow_minutes;
        let owner=if put{id.clone()}else{house.clone()};
        g.begin(&c,&id,Action::Stow{direction,owner,key:key.clone(),qty:1,to:put.then(||house.clone())},end).unwrap();
        g.minute=end;
        g.settle(&c,&id).unwrap();
    };
    let check=|g:&Game,expected:i128,unloaded:usize|{
        let mut b=g.projected(&c,&id).unwrap();
        for n in &mut b.view.body.to_mut().needs{n.severity=UNIT;}
        assert_eq!(b.surplus(&name),before);
        assert_eq!(b.ready_to_sell(good),expected);
        assert_eq!(b.can_sell_amount(good,1),expected>0);
        assert!(b.supply().is_none());
        let mut intent=work::Intent::default();
        let first=b.unload(&mut intent);
        let mut count=intent.extra.iter().filter(|(k,_)|keys.contains(k)).count();
        if let Some(Plan::Start(Action::Stow{key,..},_))=first{count+=usize::from(keys.contains(&key));}
        assert_eq!(count,unloaded);
    };
    move_piece(&mut g,Direction::Pick,&keys[0]);
    check(&g,0,0);
    move_piece(&mut g,Direction::Put,&keys[0]);
    assert_eq!(g.projected(&c,&id).unwrap().surplus(&name),before);
    move_piece(&mut g,Direction::Pick,&keys[0]);
    move_piece(&mut g,Direction::Pick,&keys[1]);
    check(&g,1,1);
    g.recall_mut(&id).stall.push((good,before as i64));
    check(&g,1,2);
    g.verify_invariants(&c).unwrap();
    eprintln!("ORDER-PIECES {id} {house} {name} {keys:?} spare={before}");
}

// 只在下列实跑开启。逐腿现场采样，事后投影无法还原已交割的容器内容和出价上限。
thread_local!{
    static SALES:std::cell::RefCell<Option<std::collections::BTreeSet<String>>>=const{std::cell::RefCell::new(None)};
}

impl Game{
    pub(crate) fn observe_vessel_sale(&self,c:&County,legs:&[crate::ledger::Leg],before:bool){
        use serde_json::json;
        SALES.with_borrow_mut(|watch|{
            let Some(watch)=watch else{return;};
            for leg in legs{
                let Source::Lot(id,key)=&leg.from else{continue;};
                let name=&leg.resource;
                if c.items[name].fits.is_empty(){continue;}
                let actor=&self.actors()[id];
                let b=self.projected(c,id).unwrap();
                let Some(home)=actor.home.as_deref() else{continue;};
                let good=c.products.id[name];
                let mut owners=actor.body.household.clone();
                for member in self.actors().aboard(){
                    let peer=&self.actors()[member];
                    if self.actors().name(member)==id||peer.shares_household(actor){
                        owners.push(self.actors().name(member).to_string());
                    }
                }
                let mut held=vec![];
                let mut count=0;
                for owner in owners{
                    for (_,l) in self.ledger().within(&owner,actor.site()).filter(|(_,l)|l.spendable&&l.qty>0&&
                        c.items.get(&l.resource).is_some_and(|item|!item.fits.is_empty())){
                        if l.resource==*name{count+=l.qty;}
                        held.push(json!([owner,l.resource,l.place,l.instance,l.qty,l.wear]));
                    }
                }
                let carried=self.ledger().carried(id).map(|l|(&l.resource,l.qty)).collect::<Vec<_>>();
                let needs=b.view.body.needs.iter().map(|n|(&n.id,n.severity,n.feel,n.lethal,n.awake)).collect::<Vec<_>>();
                let speed=b.view.motion.speed(&c.parameters.speed,c.scale,self.ledger().mass(c,id));
                let route=c.walk(actor.site(),actor.pos(),home,self.minute,speed).map(|(dt,_)|(dt,b.affords(dt)));
                let contents=before.then(||self.ledger().contents(c,id,key,leg.qty).unwrap());
                eprintln!("VESSEL-SALE {}",json!({"minute":self.minute,"before":before,"who":id,"key":key,"to":leg.to,
                    "site":actor.site(),"home":home,"contents":contents,"held":held,"count":count,"known":b.stock(good),
                    "carried":carried,"spare":b.surplus(name),"ready":b.ready_to_sell(good),"wants":b.wants(good),
                    "canSell":b.can_sell_amount(good,leg.qty),"needs":needs,"return":route,"speed":speed}));
                if let Some(lots)=contents{assert!(lots.is_empty());}
                if !before&&actor.site()!=home{watch.insert(id.clone());}
            }
        });
    }
}

fn opening()->(County,Game){
    use serde_json::json;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    assert_eq!(g.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    (c,g)
}

#[test]
fn stationary_meal_preserves_replacement_until_observation_or_day_boundary(){
    let (c,mut g)=opening();
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(open,c.day).1.unwrap();
    g.advance(&c,open,None).unwrap();
    // 只取开集时自然发生的样本。补齐了本人记得的数量，原地开始进食，
    // 不得把这个动作的结算误当成到离场。
    while g.minute<close{
        let at=g.next_hearing().unwrap_or(close).min(*g.due().keys().next().unwrap()).min(close).max(g.minute+1);
        g.advance(&c,at,None).unwrap();
        let candidate=g.actors().ids().find_map(|i|{
            let a=&g.actors()[i];
            let act=a.activity().as_ref()?;
            if act.started!=at||!matches!(act.action,Action::Ingest{..})||a.recall.wants.is_empty()||
                act.due/c.day!=at/c.day{return None;}
            let id=g.actors().name(i);
            let b=g.projected(&c,id).unwrap();
            let &(good,n)=a.recall.wants.iter().find(|&&(good,n)|b.stock(good)==i128::from(n))?;
            Some((id.to_owned(),act.due,good,n))
        });
        let Some((id,end,good,n))=candidate else{continue;};
        g.advance(&c,end,Some(&id)).unwrap();
        assert_eq!(g.minute,end);
        assert!(g.actors()[&id].recall.wants.contains(&(good,n)));
        let b=g.projected(&c,&id).unwrap();
        assert_eq!(b.stock(good),i128::from(n));
        assert_eq!(b.ready_to_sell(good),0);
        let bytes=serde_json::to_vec(&g).unwrap();
        for arrived in [Some(true),Some(false),None]{
            let mut loaded:Game=serde_json::from_slice(&bytes).unwrap();
            loaded.restore_indexes(&c).unwrap();
            assert!(loaded.actors()[&id].recall.wants.contains(&(good,n)));
            if let Some(value)=arrived{loaded.observe(&c,&id,value);}else{loaded.daily_memory(&c);}
            assert!(!loaded.actors()[&id].recall.wants.contains(&(good,n)));
        }
        eprintln!("REPLACEMENT {id} {at} {end} {} {n}",c.products.name(good));
        return;
    }
    panic!("没有遇到补齐器物后原地进食的样本");
}

#[test]
fn observe_market_vessel_handover_and_homeward_journey(){
    use serde_json::json;
    let (c,mut g)=opening();
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(open,c.day).1.unwrap();
    g.advance(&c,open,None).unwrap();
    SALES.set(Some(Default::default()));
    while g.minute<close+c.day{
        let end=if g.minute<close{close}else{close+c.day};
        let at=g.next_hearing().unwrap_or(end).min(*g.due().keys().next().unwrap()).min(end).max(g.minute+1);
        g.advance(&c,at,None).unwrap();
        let done=SALES.with_borrow_mut(|watch|{
            let watch=watch.as_mut().unwrap();
            watch.retain(|id|{
                let a=&g.actors()[id];
                let home=a.home.as_deref()==Some(a.site());
                let act=a.activity().as_ref().filter(|x|x.started==at);
                if home||a.lost||act.is_some(){
                    let body=a.body_at(&c,at);
                    let needs=body.needs.iter().filter(|n|n.lethal.is_some()).map(|n|(&n.id,n.severity,n.lethal)).collect::<Vec<_>>();
                    eprintln!("VESSEL-RETURN {}",json!([at,id,a.site(),home,a.lost,act.map(|x|(&x.action,x.due)),needs]));
                }
                !home&&!a.lost
            });
            watch.is_empty()
        });
        if done&&at>=close{break;}
    }
    SALES.set(None);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn stocked_vessels_on_the_ground_are_not_sale_inventory(){
    let (c,mut g)=opening();
    let at=c.parameters.market.hours(g.minute,c.day).0;
    g.advance(&c,at,None).unwrap();
    let mut count=0;
    for id in c.residents.keys(){
        if g.actors()[id].lost{continue;}
        let b=g.projected(&c,id).unwrap();
        for (i,&(key,l)) in b.view.lots.iter().enumerate(){
            if l.place.is_none()||!l.spendable||l.instance.is_none()||!l.good.is_some_and(|k|c.products.container[k.0]){continue;}
            let full=!g.ledger().contents(&c,&l.owner,key,1).unwrap().is_empty();
            assert_eq!(b.sale_stock(i),!full,"{id} {key}");
            if full{
                count+=1;
                let stock=b.view.lots.iter().enumerate().filter(|(j,(_,other))|
                    other.resource==l.resource&&b.sale_stock(*j)).map(|(_,(_,other))|other.qty).sum::<i128>();
                assert!(b.surplus(&l.resource)<=stock);
            }
        }
    }
    assert!(count>0);
}

#[test]
fn household_offer_is_public_but_not_outside_income(){
    let (c,mut g)=opening();
    // 一人持有真币，一名同户成员身无现金。按真实路线、承载和需要筛选，
    // 确保没有其他理由挡住承约，最后再由当事人自愿接下同一张约。
    let (maker,worker,source,want,key)=g.actors().ids().find_map(|i|{
        let maker=g.actors().name(i);
        let (key,_)=g.ledger().held(maker).find(|(_,l)|l.spendable&&l.place.is_none()&&l.qty>0&&c.items.get(&l.resource).is_some_and(|it|it.medium))?;
        let v=g.perceive(&c,maker);
        let sources=g.commission_sources(&c,&v);
        g.family_here(i).filter(|&p|p!=i).find_map(|p|{
            let worker=g.actors().name(p);
            let b=g.projected(&c,worker).ok()?;
            if b.payer||b.recall.job().is_some()||b.view.body.needs.iter().enumerate().any(|(n,t)|
                t.severity>0&&t.severity>=t.feel.unwrap_or(0)&&b.relief(n,t,b.left(t)).is_some()){return None;}
            let a=&g.actors()[p];
            let speed=b.view.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
            sources.iter().find_map(|(point,goods)|{
                if point==a.site(){return None;}
                let (dt,_)=c.walk(a.site(),a.pos(),point,g.minute,speed).ok()?;
                if !b.affords(dt.max(1))||dt.max(1)*2>=c.day{return None;}
                let product=goods.iter().find(|good|b.unslowed(good,1)>0)?;
                Some((maker.to_owned(),worker.to_owned(),point.clone(),product.clone(),key.clone()))
            })
        })
    }).expect("same household, funded issuer and feasible journey");
    let mut offer=Selection::default();
    offer.lot=Some((maker.clone(),key));
    offer.targets.extend([("source".into(),source),("want".into(),want)]);
    offer.numbers.extend([("qty".into(),1),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let row=g.mutate_obligation(&c,&maker,"obligation.post",&offer).unwrap();
    let id=row["id"].as_str().unwrap();
    assert!(g.known_agreements(&worker).any(|r|r.id==id));
    let b=g.projected(&c,&worker).unwrap();
    assert!(!matches!(g.agreement_step(&c,&worker,&b),Some(agreements::Step::Commit("obligation.accept",_))));
    let mut accept=Selection::default();
    accept.targets.insert("id".into(),id.into());
    g.mutate_obligation(&c,&worker,"obligation.accept",&accept).unwrap();
    g.verify_invariants(&c).unwrap();
    println!("VOLUNTARY {maker} {worker} {id}");
}

#[test]
fn overloaded_issuer_unloads_before_receiving_the_share(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (maker,worker,house,key,name,load)=g.actors().ids().find_map(|i|{
        let maker=g.actors().name(i);
        let worker=g.family_here(i).find(|&j|j!=i)?;
        let house=g.actors()[i].body.household.first()?;
        let (key,l)=g.ledger().held(house).find(|(_,l)|l.loose&&l.spendable&&l.qty>3&&l.place.as_ref()==Some(g.actors()[i].site())&&
            c.items[&l.resource].trade&&!c.products.needs_vessel(&l.resource)&&!c.items[&l.resource].medium&&
            g.can_receive_share(&c,maker,&l.resource,1)&&!g.can_receive_share(&c,maker,&l.resource,(l.qty-2) as i64))?;
        Some((maker.to_owned(),g.actors().name(worker).to_owned(),house.clone(),key.clone(),l.resource.clone(),(l.qty-2) as i64))
    }).expect("shared heavy provisions");
    let run=|g:&mut Game,id:&str,action,dt|{
        let end=g.minute+dt;
        g.begin(&c,id,action,end).unwrap();
        g.advance(&c,end,Some(id)).unwrap();
    };
    for (id,n) in [(&maker,load),(&worker,2)]{
        run(&mut g,id,Action::Stow{direction:Direction::Pick,owner:house.clone(),key:key.clone(),qty:n,to:None},c.parameters.stow_minutes);
    }
    let mut s=Selection::default();
    s.targets.insert("want".into(),name.clone());
    s.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let row=g.mutate_obligation(&c,&maker,"obligation.post",&s).unwrap();
    let mut hand=Selection::default();
    hand.targets.insert("id".into(),row["id"].as_str().unwrap().into());
    g.mutate_obligation(&c,&worker,"obligation.accept",&hand).unwrap();
    hand.lot=Some((worker.clone(),g.ledger().held(&worker).find(|(_,l)|l.resource==name).unwrap().0.clone()));
    assert_eq!(g.mutate_obligation(&c,&worker,"obligation.fulfill",&hand),Err("why_maker_too_heavy"));
    let b=g.projected(&c,&maker).unwrap();
    let Some(agreements::Step::Go(put@Action::Stow{direction:Direction::Put,..},dt))=g.agreement_step(&c,&maker,&b) else{panic!("no unloading")};
    run(&mut g,&maker,put,dt);
    assert!(g.can_receive_share(&c,&maker,&name,1));
    assert_eq!(g.mutate_obligation(&c,&worker,"obligation.fulfill",&hand).unwrap()["status"],"fulfilled");
    for id in [&maker,&worker]{assert_eq!(g.ledger().carried(id).filter(|l|l.resource==name).map(|l|l.qty).sum::<i128>(),1);}
    g.verify_invariants(&c).unwrap();
}

#[test]
fn submit_requires_enough_time_to_survive_a_rejected_delivery(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (maker,worker,house,key,name,load)=g.actors().ids().find_map(|i|{
        let maker=g.actors().name(i);
        let worker=g.family_here(i).find(|&j|j!=i)?;
        let house=g.actors()[i].body.household.first()?;
        let (key,l)=g.ledger().held(house).find(|(_,l)|l.loose&&l.spendable&&l.qty>3&&l.place.as_ref()==Some(g.actors()[i].site())&&
            c.items[&l.resource].trade&&!c.products.needs_vessel(&l.resource)&&!c.items[&l.resource].medium&&
            g.can_receive_share(&c,maker,&l.resource,1)&&!g.can_receive_share(&c,maker,&l.resource,(l.qty-2) as i64))?;
        Some((maker.to_owned(),g.actors().name(worker).to_owned(),house.clone(),key.clone(),l.resource.clone(),(l.qty-2) as i64))
    }).expect("shared heavy provisions");
    let run=|g:&mut Game,id:&str,action,dt|{
        let end=g.minute+dt;
        g.begin(&c,id,action,end).unwrap();
        g.advance(&c,end,Some(id)).unwrap();
    };
    for (id,n) in [(&maker,load),(&worker,2)]{
        run(&mut g,id,Action::Stow{direction:Direction::Pick,owner:house.clone(),key:key.clone(),qty:n,to:None},c.parameters.stow_minutes);
    }
    let mut s=Selection::default();
    s.targets.insert("want".into(),name.clone());
    s.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let row=g.mutate_obligation(&c,&maker,"obligation.post",&s).unwrap();
    let mut hand=Selection::default();
    hand.targets.insert("id".into(),row["id"].as_str().unwrap().into());
    g.mutate_obligation(&c,&worker,"obligation.accept",&hand).unwrap();
    hand.lot=Some((worker.clone(),g.ledger().held(&worker).find(|(_,l)|l.resource==name).unwrap().0.clone()));
    assert_eq!(g.mutate_obligation(&c,&worker,"obligation.fulfill",&hand),Err("why_maker_too_heavy"));
    let mut b=g.projected(&c,&worker).unwrap();
    let Some(agreements::Step::Submit(_,retry))=g.agreement_step(&c,&worker,&b) else{panic!("safe submit unavailable")};
    assert!(retry>g.minute&&b.affords(retry-g.minute));
    // 保留同一实物、约号和超载委托人，只把主观储备投影到最后一道危险线。
    let n=b.view.body.to_mut().needs.iter_mut().find(|n|n.lethal.is_some()&&
        c.items.values().all(|it|it.supply.values().all(|s|!s.contains_key(&n.id)))).unwrap();
    let end=n.lethal.unwrap();
    n.severity=n.marks.iter().copied().filter(|&m|m<end).next_back().unwrap();
    assert!(!b.affords(1));
    assert!(g.agreement_step(&c,&worker,&b).is_none(),"unaffordable submit");
    println!("AFFORDS refusing retry after actual overweight rejection at {}",g.minute);
    g.verify_invariants(&c).unwrap();
}
