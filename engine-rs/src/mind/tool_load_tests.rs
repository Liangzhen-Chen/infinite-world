use super::*;
use crate::{day0::Day0,data::Direction,index::Good,memory::Trace};
use std::{path::Path,sync::Arc};

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

// 用真实人物、原生存取和挂牌形成订单，两档质量都来自隔离 Game 的实际库存。
fn act(c:&County,g:&mut Game,id:&str,a:Action,dt:i64){
    let end=g.minute+dt;g.begin(c,id,a,end).unwrap();g.advance(c,end,Some(id)).unwrap();
    assert!(!g.actors()[id].busy());
}
fn walk(c:&County,g:&mut Game,id:&str,place:&str){
    let b=g.projected(c,id).unwrap();
    let speed=b.view.motion.speed(&c.parameters.speed,c.scale,g.ledger().mass(c,id));
    let (dt,landing)=c.walk(g.actors()[id].site(),g.actors()[id].pos(),place,g.minute,speed).unwrap();
    act(c,g,id,Action::Walk{place:place.into(),landing},dt.max(1));
    assert_eq!(g.actors()[id].site(),place);
}
fn fixture(c:&County,g:&mut Game,boundary:bool)->(String,String,Good,i128,i128){
    let (id,place,good,qty,_)=find_fixture(c,g).expect("real tool, supply route and independent load boundary must exist");
    let (home,owner,key)={
        let b=g.projected(c,&id).unwrap();
        let Some(Plan::Start(Action::Stow{owner,key,..},_))=b.pack_tool(c,&place) else{panic!("real stored tool")};
        (b.view.site.to_owned(),owner,key)
    };
    act(c,g,&id,Action::Stow{direction:Direction::Pick,owner:owner.clone(),key:key.clone(),qty:1,to:None},c.parameters.stow_minutes);
    act(c,g,&id,Action::Stow{direction:Direction::Put,owner:id.clone(),key:key.clone(),qty:1,to:Some(owner)},c.parameters.stow_minutes);
    println!("FIXTURE-NATIVE tool roundtrip id={id} minute={}",g.minute);
    // 不预先探访尚未观察过的原料点；供货路线应使用本次真实订单形成时的知识。
    let market=g.actors()[&id].recall.market.expect("real market");
    let market=c.geo.name(market);
    let (buyer,money)=c.residents.keys().filter(|peer|**peer!=id&&g.actors()[*peer].recall.market==g.actors()[&id].recall.market)
        .filter_map(|peer|c.items.iter().filter(|(_,it)|it.medium).find_map(|(money,_)|{
            let key=g.payment(peer,money,1)?;
            g.mobile_exchange(c,peer,&key,1,c.products.name(good),qty as i64,true).ok()?;
            Some((peer.clone(),money.clone()))
        })).max_by_key(|(peer,_)|g.projected(c,peer).unwrap().view.motion.capacity).expect("real funded buyer with capacity for posted order");
    println!("FIXTURE-NATIVE buyer={buyer} market={market} qty={qty}");
    walk(c,g,&buyer,market);walk(c,g,&id,market);
    let mut terms=Selection::default();terms.lot=Some((buyer.clone(),g.payment(&buyer,&money,1).unwrap()));
    terms.targets.insert("want".into(),c.products.name(good).into());
    terms.numbers.extend([("qty".into(),1),("wantQty".into(),qty as i64),("minutes".into(),c.parameters.expiry)]);
    assert!(!g.actors()[&buyer].busy()&&!g.actors()[&id].busy());
    assert_eq!(g.actors()[&buyer].site(),g.actors()[&id].site());
    g.mobile_exchange(c,&buyer,terms.lot.as_ref().unwrap().1.as_str(),1,c.products.name(good),qty as i64,true).unwrap();
    g.trade(c,&buyer,"offer.post",&terms).unwrap();
    // 普通 offer.post 的 hear 就是当前分钟；在双方均空闲且同场时立即观察。
    let updated={
        let mut b=g.projected(c,&id).unwrap();g.routes(c,&id,&mut b);
        println!("FIXTURE-ORDER-PREDICATES {}",serde_json::json!({"minute":g.minute,"maker":buyer,
            "maker_controlled":g.seats.contains(&buyer),"reader_controlled":g.seats.contains(&id),
            "maker_busy":g.actors()[&buyer].busy(),"maker_site":g.actors()[&buyer].site(),"reader_site":b.view.site,
            "market":b.recall.market==Some(b.location),"raw_can_supply":b.heap(good),
            "prior_orders":b.recall.orders(),"quotes":b.view.offers.iter().map(|o|serde_json::json!({"id":o.id,
                "mine":o.mine,"reply":o.reply,"busy":o.busy,"reason":o.reason,"want":o.want,"qty":o.want_qty,"hear":o.hear})).collect::<Vec<_>>()}));
        assert!(b.view.offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.goods.want==good&&i128::from(o.want_qty)>=qty),"real available native bid");
        g.order_update(c,&id,&mut b)
    };
    if let Some((job,orders))=updated{let mut pending=PendingOverlay::default();pending.set(job,orders);pending.flush(g,&id);}
    assert!(g.actors()[&id].recall.orders.iter().any(|(item,n,_)|*item==good&&*n>=qty),"native quote produces order");
    println!("FIXTURE-NATIVE order observed minute={}",g.minute);
    walk(c,g,&id,&home);
    let (base,edge,stock_owner,stock_key,n)={
        let b=g.projected(c,&id).unwrap();
        let base=b.carried_mass();let mass=c.products.mass[good.0];
        let tool=c.items[&g.ledger().goods()[&id].get(&key).map(|l|l.resource.clone()).unwrap_or_else(||
            b.view.lots.iter().find(|(k,_)|*k==&key).unwrap().1.resource.clone())].mass;
        let motion=b.view.motion;
        let edge=(base..i128::from(motion.capacity)).step_by(mass as usize).find(|&held|
            motion.unslowed(&c.parameters.speed,c.scale,held,tool,1)==1&&
            motion.unslowed(&c.parameters.speed,c.scale,held,mass,1)==1&&
            motion.unslowed(&c.parameters.speed,c.scale,held+i128::from(tool),mass,1)==0).expect("physical ballast boundary");
        let n=(edge-base)/i128::from(mass);
        let (k,l)=b.view.lots.iter().find(|(_,l)|l.resource==c.products.name(good)&&l.place.as_deref()==Some(home.as_str())&&l.loose&&l.qty>=n&&g.may_take(&id,&l.owner)).expect("real accessible ballast stock");
        (base,edge,l.owner.clone(),(*k).clone(),n)
    };
    if boundary&&n>0{act(c,g,&id,Action::Stow{direction:Direction::Pick,owner:stock_owner,key:stock_key,qty:n as i64,to:None},c.parameters.stow_minutes);}
    println!("FIXTURE-NATIVE ballast boundary={boundary} base={base} edge={edge} units={n} minute={}",g.minute);
    let expected=if boundary{edge}else{base};assert_eq!(g.ledger().mass(c,&id),expected);
    g.verify_invariants(c).unwrap();
    (id,place,good,qty,edge)
}
fn find_fixture(c:&County,g:&Game)->Option<(String,String,Good,i128,i128)>{
    let goods=c.sources.values().flatten().map(|s|c.products.id[&s.product])
        .filter(|g|!c.products.made[g.0]&&c.products.solid[g.0]).collect::<std::collections::BTreeSet<_>>();
    let mut layers=[0usize;6];
    for id in c.residents.keys(){
        let mut b=g.projected(c,id).unwrap();
        if b.residence!=Some(b.view.site){continue;}
        layers[0]+=1;
        for &good in &goods{
            let qty=i128::from(b.view.motion.capacity)/(2*i128::from(c.products.mass[good.0]))+1;
            let overlay=Arc::new(Overlay{job:None,orders:vec![(good,qty,Trace{minute:g.minute,repeats:0})]});
            let core=g.perceive_core(c,id);
            b=g.believe(c,id,core,RecallView::new(&g.actors()[id].recall,Some(overlay))).unwrap();
            g.routes(c,id,&mut b);layers[1]+=1;
            let Some(Plan::Start(Action::Walk{place,..},_))=b.supply() else{continue};
            layers[2]+=1;
            let Some(Plan::Start(Action::Stow{owner,key,..},_))=b.pack_tool(c,&place) else{continue};
            layers[3]+=1;
            let lot=g.ledger().goods().get(&owner).and_then(|r|r.get(&key)).unwrap();
            let tool=c.items[&lot.resource].mass;
                let motion=b.view.motion;
                let mass=c.products.mass[good.0];
                if motion.unslowed(&c.parameters.speed,c.scale,b.carried_mass()+i128::from(tool),mass,1)==0{continue;}
                layers[4]+=1;
                let Some(boundary)=(b.carried_mass()..i128::from(motion.capacity)).find(|&held|
                    motion.unslowed(&c.parameters.speed,c.scale,held,tool,1)==1&&
                    motion.unslowed(&c.parameters.speed,c.scale,held,mass,1)==1&&
                    motion.unslowed(&c.parameters.speed,c.scale,held+i128::from(tool),mass,1)==0) else{continue};
                layers[5]+=1;println!("FIXTURE-SEARCH home/ordered/walk/tool/room/boundary={layers:?}");
                return Some((id.clone(),place,good,qty,boundary));
        }
    }
    println!("FIXTURE-SEARCH home/ordered/walk/tool/room/boundary={layers:?}");None
}

fn run(boundary:bool){
    let c=county();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,place,good,qty,edge)=fixture(&c,&mut g,boundary);
    let ordinary=g.projected(&c,&id).unwrap().carried_mass();
    let mass=if boundary{edge}else{ordinary};
    assert!(g.actors()[&id].recall.orders.iter().any(|(item,n,_)|*item==good&&*n>=qty));
    let mut b=g.projected(&c,&id).unwrap();
    g.routes(&c,&id,&mut b);
    assert!(matches!(b.supply(),Some(Plan::Start(Action::Walk{place:ref p,..},_)) if p==&place));
    let Some(Plan::Start(Action::Stow{owner,key,..},_))=b.pack_tool(&c,&place) else{panic!("optional tool exists")};
    let added=i128::from(c.items[&g.ledger().goods()[&owner][&key].resource].mass);
    let lots=b.view.lots.iter().map(|(k,l)|((*k).clone(),serde_json::to_value(l).unwrap())).collect::<Vec<_>>();
    let body=serde_json::to_value(&*b.view.body).unwrap();
    let harvest=serde_json::to_value(b.harvest().unwrap()).unwrap();
    let state=serde_json::to_value(&g).unwrap();
    let metrics=serde_json::to_value(&g.metrics).unwrap();
    let check=||b.checked_tool(&c,&place,|probe|{
        assert_eq!(probe.carried_mass(),mass+added);
        assert_eq!(probe.mass.get().copied(),Some(mass+added));
        assert_eq!(serde_json::to_value(&*probe.view.body).unwrap(),body);
        assert_eq!(probe.view.lots.iter().map(|(k,l)|((*k).clone(),serde_json::to_value(l).unwrap())).collect::<Vec<_>>(),lots);
        // 新投影尚未访问 Draws，不能继承已预热的原缓存。
        assert!(probe.harvest.get().is_none());
        let plan=probe.supply();probe.check()?;
        Ok(matches!(plan,Some(Plan::Start(Action::Walk{place:ref p,..},_)) if p==&place))
    }).unwrap();
    for _ in 0..2{
        let picked=check();
        if boundary{
            let original=b.supply().unwrap();
            assert!(matches!(picked.unwrap_or(original),Plan::Start(Action::Walk{place:ref p,..},_) if p==&place));
        }else{assert!(matches!(picked,Some(Plan::Start(Action::Stow{direction:Direction::Pick,..},_))));}
    }
    assert_eq!(b.carried_mass(),mass);
    assert_eq!(serde_json::to_value(b.harvest().unwrap()).unwrap(),harvest);
    assert_eq!(serde_json::to_value(&g).unwrap(),state);
    assert_eq!(serde_json::to_value(&g.metrics).unwrap(),metrics);
    let chosen=check().unwrap_or_else(||b.supply().unwrap());
    drop(b);
    let start=g.metrics.moves.len();
    if !boundary{
        let Plan::Start(pick@Action::Stow{direction:Direction::Pick,..},dt)=chosen else{panic!("roomy load keeps real tool pickup")};
        act(&c,&mut g,&id,pick,dt);
        assert!(g.metrics.moves[start..].iter().any(|(who,_,n,put,_)|who==&id&&*n==1&&!*put));
        let mut after=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut after);
        assert!(matches!(after.supply(),Some(Plan::Start(Action::Walk{place:ref p,..},_)) if p==&place));
    }else{assert!(matches!(chosen,Plan::Start(Action::Walk{place:ref p,..},_) if p==&place));}
    let before_walk=g.metrics.moves.len();walk(&c,&mut g,&id,&place);
    assert_eq!(g.metrics.moves.len(),before_walk,"actual departure cannot oscillate storage");
    g.verify_invariants(&c).unwrap();
}

#[test]
fn tool_load_boundary_keeps_walk_without_repeated_packing(){run(true);}
#[test]
fn tool_load_room_keeps_pick_and_isolates_projection_caches(){run(false);}
