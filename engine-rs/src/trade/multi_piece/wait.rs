//! 等待只改变活动，不改变随身账。交易仍在提交时重验两腿。
use super::*;

fn wait(c:&County,g:&mut Game,id:&str){
    g.begin(c,id,Action::Wait,g.minute+c.parameters.expiry).unwrap();
    assert!(!g.actors()[id].busy());
}

fn refused(c:&County,g:&mut Game,id:&str,key:&str,reason:Refusal){
    let before=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.trade(c,id,"offer.accept",&accept(key)),Err(reason));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
}

fn settle(c:&County,g:&mut Game,taker:&str,key:&str){
    let o=g.offers()[key].clone();
    let balances=|g:&Game|[balance(g,&o.maker,&o.give),balance(g,taker,&o.give),
        balance(g,taker,&o.want),balance(g,&o.maker,&o.want)];
    let [a,b,x,y]=balances(g);
    let (m,n)=(i128::from(o.qty),i128::from(o.want_qty));
    let totals=g.ledger().opening_totals(c).unwrap();
    let accepted=g.metrics.accept;
    let v=g.perceive(c,taker);
    let q=v.offers.iter().find(|q|q.id==key).unwrap();
    assert!(!q.busy&&q.reason.is_none()&&q.cannot().is_none());
    assert_eq!(g.ledger_terms(c,taker,v.site,&v.lots).iter().find(|q|q.id==key).unwrap().cannot(),None);
    g.trade(c,taker,"offer.accept",&accept(key)).unwrap();
    assert_eq!(balances(g),[a-m,b+m,x-n,y+n]);
    assert_eq!(g.metrics.accept,accepted+1);
    assert!(!g.offers().contains_key(key));
    assert_eq!(g.ledger().opening_totals(c).unwrap(),totals);
    g.verify_invariants(c).unwrap();
}

#[test]
fn waiting_through_save_ten_listings_two_buyers_and_one_instance(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let rival=c.residents.keys().find(|id|**id!=seller&&**id!=buyer&&g.actors()[*id].able(&c)
        &&g.payment(id,&money,1).is_some()&&g.actors()[*id].site()!=g.actors()[&seller].site()).unwrap().clone();
    let site=g.actors()[&seller].site().clone();
    for _ in 0..10{post(&c,&mut g,&seller,&good,1,&money,1);}
    let keys:Vec<_>=g.posted(g.actors().id(&seller)).map(|o|o.id.clone()).collect();
    assert_eq!(keys.len(),10);
    let from=g.offers()[&keys[0]].from.clone();
    let instance=g.ledger().lot(&seller,&from).unwrap().instance.clone().unwrap();
    assert!(keys.iter().all(|k|g.offers()[k].from==from));
    assert!(!g.perceive(&c,&rival).offers.iter().any(|q|q.id==keys[0]));
    refused(&c,&mut g,&rival,&keys[0],DENIED);
    together(&c,&mut g,&rival,&seller);
    let before=serde_json::to_vec(g.ledger()).unwrap();
    let orders=serde_json::to_vec(g.offers()).unwrap();
    let actors=g.actors().ids().count();
    for _ in 0..10{
        wait(&c,&mut g,&seller);
        assert!(g.standing(&c,&buyer,&site).any(|o|o.id==keys[0]));
        g.interrupt(&c,&seller).unwrap();
    }
    assert_eq!(g.actors().ids().count(),actors);
    assert_eq!(serde_json::to_vec(g.ledger()).unwrap(),before);
    assert_eq!(serde_json::to_vec(g.offers()).unwrap(),orders);
    wait(&c,&mut g,&seller);
    wait(&c,&mut g,&buyer);
    assert_eq!(cannot(&c,&g,&buyer,&keys[0]),None);
    let bytes=serde_json::to_vec(&g).unwrap();
    let mut loaded:Game=serde_json::from_slice(&bytes).unwrap();
    loaded.restore_indexes(&c).unwrap();
    assert_eq!(serde_json::to_vec(&loaded).unwrap(),bytes);
    assert!(matches!(loaded.actors()[&seller].activity().as_ref().unwrap().action,Action::Wait));
    assert!(loaded.standing(&c,&rival,&site).any(|o|o.id==keys[0]));
    let originals=keys.iter().map(|k|(k.clone(),loaded.offers()[k].clone())).collect::<BTreeMap<_,_>>();
    settle(&c,&mut loaded,&buyer,&keys[0]);
    refused(&c,&mut loaded,&rival,&keys[0],DENIED);
    for k in &keys[1..]{
        assert_eq!(loaded.maker_side(&c,&originals[k]),Err("why_maker_not_enough"));
        closed(&c,&mut loaded,&rival,&originals[k],"soldOut");
    }
    assert_eq!(loaded.ledger().lot(&buyer,&from).unwrap().instance.as_ref(),Some(&instance));
    assert_eq!(balance(&loaded,&seller,&good),1,"the other instance cannot replace the listed one");
}

#[test]
fn waiting_payment_uses_both_tools_and_keeps_bulk_cache_independent(){
    let (c,mut g,payer,maker,good)=tools();
    let money=coin(&c,&g,&maker);
    let key=post(&c,&mut g,&maker,&money,1,&good,2);
    let o=&g.offers()[&key];
    let purse=o.from.clone();
    assert!(g.ledger().lot(&maker,&purse).unwrap().loose);
    assert_eq!(g.maker_side(&c,o),Ok(()));
    let counts=g.checked_counts(&key);
    let put=Action::Stow{direction:Direction::Put,owner:maker.clone(),key:purse.clone(),qty:1,to:None};
    g.begin(&c,&maker,put,g.minute+c.parameters.stow_minutes).unwrap();
    assert_eq!(g.maker_side(&c,&g.offers()[&key]),Ok(()));
    assert_eq!(g.checked_counts(&key),(counts.0+1,counts.1));
    refused(&c,&mut g,&payer,&key,"why_maker_busy");
    g.interrupt(&c,&maker).unwrap();
    let pieces:Vec<_>=g.ledger().in_hand(&payer).filter(|(_,l)|l.resource==good)
        .map(|(k,l)|(k.clone(),l.instance.clone().unwrap(),l.wear)).collect();
    assert_eq!(pieces.len(),2);
    let put=Action::Stow{direction:Direction::Put,owner:payer.clone(),key:pieces[0].0.clone(),qty:1,to:None};
    g.begin(&c,&payer,put,g.minute+c.parameters.stow_minutes).unwrap();
    assert_eq!(cannot(&c,&g,&payer,&key),Some("E-ACT-BUSY"));
    refused(&c,&mut g,&payer,&key,"E-ACT-BUSY");
    g.interrupt(&c,&payer).unwrap();
    wait(&c,&mut g,&payer);
    settle(&c,&mut g,&payer,&key);
    for (k,instance,wear) in pieces{
        let l=g.ledger().lot(&maker,&k).unwrap();
        assert_eq!((l.instance.as_ref(),l.wear),(Some(&instance),wear));
    }
}

fn clothing(c:&County,g:&mut Game,id:&str)->(String,String){
    let (k,good)=g.ledger().in_hand(id).find(|(_,l)|l.instance.is_some()&&c.items[&l.resource].trade
        &&c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l))
        .map(|(k,l)|(k.clone(),l.resource.clone())).unwrap();
    stow(c,g,id,id,&k,Direction::Doff);
    (k,good)
}

#[test]
fn avatar_and_autonomous_resident_can_each_sell_while_waiting_until_body_loss(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let create=json!({"act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":row["cascade"]["lodge"]["allow"][0][0]}});
    assert_eq!(g.act(&c,opening,&create)["result"],"ok");
    let player=g.subject(None).unwrap().unwrap().to_owned();
    let (k,good)=clothing(&c,&mut g,&player);
    let money=coin(&c,&g,&player);
    let peer=c.residents.keys().find(|id|{
        let a=&g.actors()[*id];
        a.autonomous.is_some()&&a.able(&c)&&a.activity().is_none()&&a.routine().is_none()&&g.payment(id,&money,1).is_some()
    }).unwrap().clone();
    together(&c,&mut g,&player,&peer);
    wait(&c,&mut g,&player);
    let mut s=Selection::default();
    s.targets.insert("want".into(),money);
    s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    for (seller,buyer) in [(&player,&peer),(&peer,&player)]{
        s.lot=Some((seller.clone(),k.clone()));
        g.trade(&c,seller,"offer.post",&s).unwrap();
        let key=crate::shard::numbered("offer",g.actors()[seller].location(),g.site_offer_seq(g.actors()[seller].location()));
        if seller==&peer{
            let put=Action::Stow{direction:Direction::Put,owner:peer.clone(),key:k.clone(),qty:1,to:None};
            g.begin(&c,&peer,put,g.minute+c.parameters.stow_minutes).unwrap();
            refused(&c,&mut g,&player,&key,"why_maker_busy");
            g.interrupt(&c,&peer).unwrap();
            wait(&c,&mut g,&peer);
        }
        settle(&c,&mut g,buyer,&key);
        assert_eq!(g.ledger().lot(buyer,&k).unwrap().resource,good);
    }
    s.lot=Some((player.clone(),k.clone()));
    g.trade(&c,&player,"offer.post",&s).unwrap();
    let key=g.posted(g.actors().id(&player)).next().unwrap().id.clone();
    g.terminate(&c,&player).unwrap();
    let a=&g.actors()[&player];
    assert!(a.lost&&a.reshape.is_some()&&a.activity().is_none()&&!a.able(&c));
    let primitive=c.actions.keys().find_map(|name|c.primitive(name).filter(|p|p["op"]=="await")).unwrap();
    let (action,dt)=g.prepare(&c,&player,primitive,&Selection::default()).unwrap();
    assert!(matches!(action,Action::Await));
    assert_eq!(g.begin(&c,&player,action,g.minute+dt),Err(DENIED));
    assert!(g.actors()[&player].activity().is_none()&&!g.offers().contains_key(&key));
    assert!(g.handover(&c,&player,&k,1).is_err());
    refused(&c,&mut g,&peer,&key,DENIED);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn counter_acceptance_and_put_down_are_exclusive_in_either_order(){
    for drop_first in [true,false]{
        let (c,mut g)=start();
        let seller=c.residents.keys().find(|id|g.actors()[*id].able(&c)&&g.ledger().in_hand(id)
            .any(|(_,l)|l.instance.is_some()&&c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l)&&c.items[&l.resource].trade)).unwrap().clone();
        let (k,good)=clothing(&c,&mut g,&seller);
        let (buyer,purse,money)=c.residents.keys().filter(|id|**id!=seller&&g.actors()[*id].able(&c)).find_map(|id|
            g.ledger().in_hand(id).find(|(k,l)|c.items[&l.resource].medium&&g.can_pay(&c,id,k,l))
                .map(|(k,l)|(id.clone(),k.clone(),l.resource.clone()))).unwrap();
        together(&c,&mut g,&buyer,&seller);
        let key=post(&c,&mut g,&seller,&good,1,&money,2);
        stow(&c,&mut g,&seller,&seller,&k,Direction::Wear);
        wait(&c,&mut g,&seller);
        refused(&c,&mut g,&buyer,&key,"why_maker_held_piece");
        g.interrupt(&c,&seller).unwrap();
        stow(&c,&mut g,&seller,&seller,&k,Direction::Doff);
        let mut s=accept(&key);
        s.lot=Some((buyer.clone(),purse));
        s.numbers.extend([("qty".into(),1),("wantQty".into(),1)]);
        g.trade(&c,&buyer,"offer.counter",&s).unwrap();
        let reply=g.posted(g.actors().id(&buyer)).find(|o|o.thread.as_ref()==Some(&key)).unwrap().id.clone();
        let put=Action::Stow{direction:Direction::Put,owner:seller.clone(),key:k.clone(),qty:1,to:None};
        let hear=g.offers()[&reply].hear;
        if drop_first{g.begin(&c,&seller,put.clone(),g.minute+c.parameters.stow_minutes).unwrap();}
        g.advance(&c,hear,None).unwrap();
        assert!(g.offers()[&reply].visible(&seller,g.actors()[&seller].site(),g.minute));
        wait(&c,&mut g,&seller);
        if drop_first{
            assert!(g.ledger().lot(&seller,&k).unwrap().place.is_some());
            refused(&c,&mut g,&seller,&reply,"why_not_enough");
            refused(&c,&mut g,&buyer,&key,"why_maker_put_down");
        }else{
            let original=g.offers()[&key].clone();
            settle(&c,&mut g,&seller,&reply);
            g.interrupt(&c,&seller).unwrap();
            assert_eq!(g.begin(&c,&seller,put,g.minute+c.parameters.stow_minutes),Err("why_not_enough"));
            assert_eq!(g.maker_side(&c,&original),Err("why_maker_not_enough"));
            closed(&c,&mut g,&buyer,&original,"soldOut");
            assert!(!g.offers().contains_key(&reply));
            refused(&c,&mut g,&seller,&reply,DENIED);
        }
        g.verify_invariants(&c).unwrap();
    }
}

#[test]
fn waiting_escrow_is_unavailable_for_sale_and_released_once_on_delivery(){
    let (c,mut g,issuer,worker,good)=tools();
    let money=coin(&c,&g,&worker);
    let key=post(&c,&mut g,&issuer,&good,1,&money,1);
    let from=g.offers()[&key].from.clone();
    let instance=g.ledger().lot(&issuer,&from).unwrap().instance.clone().unwrap();
    wait(&c,&mut g,&issuer);
    wait(&c,&mut g,&worker);
    assert_eq!(g.maker_side(&c,&g.offers()[&key]),Ok(()));
    let mut s=Selection::default();
    s.lot=Some((issuer.clone(),from));
    s.targets.insert("want".into(),money.clone());
    s.numbers.extend([("qty".into(),1),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let id=g.mutate_obligation(&c,&issuer,"obligation.post",&s).unwrap()["id"].as_str().unwrap().to_owned();
    let escrow=g.ledger().in_hand(&issuer).find(|(_,l)|l.instance.as_ref()==Some(&instance)).unwrap().0.clone();
    assert_eq!(g.handover(&c,&issuer,&escrow,1),Err("why_set_aside"));
    assert_eq!(g.maker_side(&c,&g.offers()[&key]),Err("why_maker_not_enough"));
    refused(&c,&mut g,&worker,&key,"why_maker_not_enough");
    let mut deliver=Selection::default();
    deliver.targets.insert("id".into(),id);
    g.mutate_obligation(&c,&worker,"obligation.accept",&deliver).unwrap();
    deliver.lot=Some((worker.clone(),g.payment(&worker,&money,1).unwrap()));
    let before=balance(&g,&worker,&money);
    assert_eq!(g.mutate_obligation(&c,&worker,"obligation.fulfill",&deliver).unwrap()["status"],"fulfilled");
    assert!(!g.offers().contains_key(&key));
    refused(&c,&mut g,&worker,&key,DENIED);
    let log=g.memory_batch(&c,&issuer);
    let entries=log["records"].as_array().unwrap();
    assert!(entries.iter().any(|r|r["reference"]==key&&r["event"]["type"]=="handedOver"));
    assert!(!entries.iter().any(|r|r["reference"]==key&&r["event"]["type"]=="takenAway"));
    assert!(g.mutate_obligation(&c,&worker,"obligation.fulfill",&deliver).is_err());
    assert_eq!(balance(&g,&worker,&money),before-1);
    assert!(g.ledger().carried(&worker).any(|l|l.instance.as_ref()==Some(&instance)&&l.spendable));
    g.verify_invariants(&c).unwrap();
}

#[test]
fn sleep_withdraws_an_unaffordable_offer_waking_allows_a_fresh_sale(){
    let (c,mut g,seller,buyer,good)=tools();
    let money=coin(&c,&g,&buyer);
    let key=post(&c,&mut g,&seller,&good,1,&money,MAX_SAFE);
    let k=g.offers()[&key].from.clone();
    wait(&c,&mut g,&seller);
    assert_eq!(cannot(&c,&g,&buyer,&key),Some("why_not_enough"));
    refused(&c,&mut g,&buyer,&key,"why_not_enough");
    let funds=balance(&g,&seller,&money);
    g.advance(&c,g.minute+1,None).unwrap();
    assert_eq!(balance(&g,&seller,&money),funds);
    assert_eq!(g.metrics.accept,0);
    assert!(g.offers().contains_key(&key));
    g.interrupt(&c,&seller).unwrap();
    let due=g.minute+g.actors()[&seller].body_at(&c,g.minute).sleep(c.day).unwrap();
    g.begin(&c,&seller,Action::Sleep,due).unwrap();
    assert_eq!(g.handover(&c,&seller,&k,1),Err("why_held_piece"));
    assert!(!g.offers().contains_key(&key));
    refused(&c,&mut g,&buyer,&key,DENIED);
    g.advance(&c,due,None).unwrap();
    assert!(g.actors()[&seller].activity().is_none());
    let new=post(&c,&mut g,&seller,&good,1,&money,1);
    wait(&c,&mut g,&seller);
    settle(&c,&mut g,&buyer,&new);
}

#[test]
fn working_crafting_eating_and_walking_block_the_same_piece(){
    let (c,mut g,seller,buyer,good)=tools();
    let k=g.payment(&seller,&good,1).unwrap();
    let money=coin(&c,&g,&buyer);
    let block=|g:&mut Game,action:Action,dt:i64|{
        g.begin(&c,&seller,action,g.minute+dt).unwrap();
        assert!(g.actors()[&seller].busy());
        assert_eq!(g.handover(&c,&seller,&k,1),Err("why_held_piece"));
        g.interrupt(&c,&seller).unwrap();
        assert_eq!(g.handover(&c,&seller,&k,1),Ok(()));
    };
    let (point,r,method)=c.sources.iter().filter(|(p,_)|c.places.get(*p).is_some_and(|site|site.points.contains(p)))
        .find_map(|(point,rows)|rows.iter().filter(|r|!r.vessel&&g.limit(&c,&seller,r).is_ok()).find_map(|r|{
            let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&r.kind))?.0;
            Some((point,r,method))
        })).unwrap();
    let land=|g:&mut Game,place:&String|{
        let p=&c.places[place];
        g.land(&c,&seller,place.clone(),p.landing.clone().or_else(||p.anchor.clone()).unwrap(),None);
    };
    land(&mut g,point);
    let dt=(1..=c.parameters.work_limit).find(|&t|g.harvest(&c,&seller,point,&r.stock,method,t).is_ok()).unwrap();
    block(&mut g,Action::Work{point:point.clone(),stock:r.stock.clone(),method:method.clone(),asked:1},dt);

    // 从真实来源领取能在本地工具条件下加工的原料。
    let (recipe,r)=c.recipes.iter().find(|(_,r)|r.mend.is_none()&&r.outputs.iter().any(|o|
        c.items[&o.resource].trade&&!c.items[&o.resource].fits.is_empty()&&c.usage.rules.contains_key(&o.resource))).unwrap();
    let site=c.places.iter().find(|(_,p)|r.inputs.iter().flatten().filter(|o|!o.consumed)
        .all(|o|o.items.iter().any(|item|p.tools.contains(item)))).unwrap().0;
    land(&mut g,site);
    for input in r.inputs.iter().flatten().filter(|o|o.consumed){
        let src=c.sources.values().flatten().find(|s|input.items.contains(&c.items[&s.product].item)).unwrap();
        g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:input.qty.into(),to:Some((seller.clone(),None))}]).unwrap();
    }
    let plan=g.craft_plan(&c,&seller,recipe,1,g.minute,None).unwrap();
    block(&mut g,Action::Craft{recipe:recipe.clone(),batches:1,skill:plan.skill},plan.minutes);

    let v=g.local_goods(&c,&seller);
    let (src,dt)=c.inventory.iter().filter(|l|l.place.is_some()&&l.loose&&l.spendable&&c.items[&l.resource].trade
        &&g.may_take(&seller,&l.owner)&&!c.products.needs_vessel(&l.resource)&&balance(&g,&seller,&l.resource)==0)
        .find_map(|l|v.portion(&c,&l.resource,1).ok().map(|dt|(l,dt))).unwrap();
    land(&mut g,src.place.as_ref().unwrap());
    stow(&c,&mut g,&seller,&src.owner,&format!("{}/{}/{}",src.purpose,src.resource,src.key),Direction::Pick);
    together(&c,&mut g,&buyer,&seller);
    let food=post(&c,&mut g,&seller,&src.resource,1,&money,1);
    let original=g.offers()[&food].clone();
    let from=Source::Lot(seller.clone(),g.offers()[&food].from.clone());
    let meal=Action::Ingest{from,resource:src.resource.clone(),qty:1};
    block(&mut g,meal.clone(),dt);
    let due=g.minute+dt;
    g.begin(&c,&seller,meal,due).unwrap();
    g.advance(&c,due,None).unwrap();
    wait(&c,&mut g,&seller);
    assert_eq!(g.maker_side(&c,&original),Err("why_maker_not_enough"));
    closed(&c,&mut g,&buyer,&original,"usedUp");
    g.interrupt(&c,&seller).unwrap();

    let key=post(&c,&mut g,&seller,&good,1,&money,1);
    let a=&g.actors()[&seller];
    let speed=g.perceive(&c,&seller).speed;
    let (place,dt,landing)=c.places.keys().filter(|p|*p!=a.site()).find_map(|p|{
        let (dt,cell)=c.walk(a.site(),a.pos(),p,g.minute,speed).ok()?;
        (dt>1).then(||(p.clone(),dt,cell))
    }).unwrap();
    block(&mut g,Action::Walk{place,landing},dt);
    assert!(!g.offers().contains_key(&key));
    g.verify_invariants(&c).unwrap();
}

fn closed(c:&County,g:&mut Game,other:&str,old:&Offer,cause:&str){
    assert!(!g.offers().contains_key(&old.id));
    assert!(!g.offers().values().any(|o|o.thread.as_ref()==Some(&old.id)));
    refused(c,g,other,&old.id,DENIED);
    let memory=g.memory_batch(c,&old.maker);
    assert!(memory["records"].as_array().unwrap().iter().any(|r|r["reference"]==old.id&&
        r["event"]["type"]==cause&&r["event"]["item"]==old.give&&r["event"]["itemQuantity"]["qty"]==old.qty.to_string()));
}

mod contacts;
