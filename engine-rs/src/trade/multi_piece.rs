use super::*;
use crate::{data::Direction,day0::Day0,game::Action};
use std::path::Path;

mod wait;

fn start()->(County,Game){
    let mut d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    (c,g)
}

fn stow(c:&County,g:&mut Game,id:&str,owner:&str,key:&str,direction:Direction){
    let end=g.minute+c.parameters.stow_minutes;
    g.begin(c,id,Action::Stow{direction,owner:owner.into(),key:key.into(),qty:1,to:None},end).unwrap();
    g.advance(c,end,Some(id)).unwrap();
    assert!(!g.actors()[id].busy());
}

fn together(c:&County,g:&mut Game,id:&str,peer:&str){
    let a=&g.actors()[peer];
    g.land(c,id,a.site().clone(),a.pos().clone(),None);
}

fn post(c:&County,g:&mut Game,maker:&str,give:&str,qty:i64,want:&str,want_qty:i64)->String{
    let mut s=Selection::default();
    s.lot=Some((maker.into(),g.payment(maker,give,qty).unwrap()));
    s.targets.insert("want".into(),want.into());
    s.numbers.extend([("qty".into(),qty),("wantQty".into(),want_qty),("minutes".into(),c.parameters.expiry)]);
    g.trade(c,maker,"offer.post",&s).unwrap();
    g.posted(g.actors().id(maker)).last().unwrap().id.clone()
}

fn accept(key:&str)->Selection{
    let mut s=Selection::default();s.targets.insert("offer".into(),key.into());s
}

fn cannot(c:&County,g:&Game,id:&str,key:&str)->Option<Refusal>{
    let lots=g.perceive(c,id).lots;
    g.visible_terms(c,id,g.actors()[id].site(),&lots).into_iter().find(|q|q.id==key).unwrap().cannot()
}

fn coin(c:&County,g:&Game,id:&str)->String{
    c.items.iter().find(|(name,it)|it.medium&&g.payment(id,name,1).is_some()).unwrap().0.clone()
}

fn tools()->(County,Game,String,String,String){
    let (c,mut g)=start();
    // 从同一处居民各自有权取用的旧工具中选两件，取出后经磨损写者真实使用。
    let candidates:Vec<_>=c.inventory.iter().filter(|l|l.instance.is_some()&&l.place.is_some()&&
        c.items[&l.resource].trade&&c.items[&l.resource].fits.is_empty()&&
        c.usage.rules.get(&l.resource).is_some_and(|r|!r.days&&r.into.is_empty()))
        .filter_map(|l|{
            let id=c.residents.keys().find(|id|g.actors()[*id].able(&c)&&l.place.as_ref()==Some(g.actors()[*id].site())&&g.may_take(id,&l.owner))?;
            Some((id.clone(),l.owner.clone(),format!("{}/{}/{}",l.purpose,l.resource,l.key),l.resource.clone(),l.place.clone()))
        }).collect();
    let (a,b)=candidates.iter().enumerate().find_map(|(i,a)|candidates[i+1..].iter()
        .find(|b|a.0!=b.0&&a.3==b.3&&a.4==b.4&&g.ledger().carried(&b.0)
            .any(|l|l.qty>0&&c.items.get(&l.resource).is_some_and(|it|it.medium))).map(|b|(a.clone(),b.clone()))).expect("two local old tools");
    for p in [&a,&b]{
        stow(&c,&mut g,&p.0,&p.1,&p.2,Direction::Pick);
        g.use_pieces(&c,&p.0,vec![],&[(p.0.clone(),p.2.clone(),1)]).unwrap();
    }
    g.hand_over(&c,&[Leg{from:Source::Lot(b.0.clone(),b.2),resource:a.3.clone(),qty:1,to:Some((a.0.clone(),None))}]).unwrap();
    g.verify_invariants(&c).unwrap();
    (c,g,a.0,b.0,a.3)
}

fn balance(g:&Game,id:&str,good:&str)->i128{
    g.ledger().carried(id).filter(|l|l.resource==good).map(|l|l.qty).sum()
}

#[test]
fn posting_and_countering_worn_tools_require_the_selected_lot_quantity(){
    for op in ["offer.post","offer.counter"]{
        let (c,mut g,payer,maker,good)=tools();
        together(&c,&mut g,&maker,&payer);
        let money=coin(&c,&g,&maker);
        let pieces:Vec<_>=g.ledger().held(&payer).filter(|(_,l)|l.resource==good&&payment_eligible(&payer,l))
            .map(|(k,l)|{assert_eq!(l.qty,1);assert!(l.instance.is_some()&&l.wear.is_some_and(|w|w.0<c.scale));k.clone()}).collect();
        assert_eq!(pieces.len(),2);
        let mut s=Selection::default();
        s.lot=Some((payer.clone(),pieces[0].clone()));
        s.targets.insert("want".into(),money.clone());
        s.numbers.extend([("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
        if op=="offer.counter"{
            let key=post(&c,&mut g,&maker,&money,1,&good,1);
            s.targets.insert("offer".into(),key);
        }
        for (qty,reason) in [(2,"why_single_lot_limit"),(3,"why_not_enough")]{
            s.numbers.insert("qty".into(),qty);
            let before=serde_json::to_vec(&g).unwrap();
            assert_eq!(g.trade(&c,&payer,op,&s),Err(reason),"{op} qty={qty}");
            assert_eq!(serde_json::to_vec(&g).unwrap(),before);
        }
        s.numbers.insert("qty".into(),1);
        g.trade(&c,&payer,op,&s).unwrap();
        let offer=g.posted(g.actors().id(&payer)).last().unwrap();
        assert_eq!((offer.from.as_str(),offer.qty),(pieces[0].as_str(),1));
        assert_eq!(balance(&g,&payer,&good),2);
        g.verify_invariants(&c).unwrap();
    }
}

#[test]
fn two_worn_tools_settle_once_with_instances_and_holdings_conserved(){
    let (c,mut g,payer,maker,good)=tools();
    let money=coin(&c,&g,&maker);
    let before=[balance(&g,&payer,&money),balance(&g,&maker,&money),balance(&g,&payer,&good),balance(&g,&maker,&good)];
    let pieces:Vec<_>=g.ledger().held(&payer).filter(|(_,l)|l.resource==good)
        .map(|(k,l)|(k.clone(),l.instance.clone().unwrap(),l.wear)).collect();
    assert_eq!(pieces.len(),2);
    assert!(g.payment(&payer,&good,2).is_none(),"single-source contracts cannot use a group as one key");
    let totals=g.ledger().opening_totals(&c).unwrap();
    let key=post(&c,&mut g,&maker,&money,1,&good,2);
    assert_eq!(cannot(&c,&g,&payer,&key),None);
    g.trade(&c,&payer,"offer.accept",&accept(&key)).unwrap();
    assert_eq!([balance(&g,&payer,&money),balance(&g,&maker,&money),balance(&g,&payer,&good),balance(&g,&maker,&good)],
        [before[0]+1,before[1]-1,before[2]-2,before[3]+2]);
    for (k,instance,wear) in pieces{
        let l=&g.ledger().goods()[&maker][&k];
        assert_eq!((l.qty,l.instance.as_deref(),l.wear),(1,Some(instance.as_str()),wear));
        assert!(!g.ledger().goods()[&payer].contains_key(&k));
        assert_eq!(g.ledger().carried(&maker).filter(|l|l.instance.as_ref()==Some(&instance)).count(),1);
        assert!(!g.ledger().carried(&payer).any(|l|l.instance.as_ref()==Some(&instance)));
        assert_eq!(g.holdings(&c,&maker).iter().filter(|e|e["subject"]==instance).count(),1);
        assert!(!g.holdings(&c,&payer).iter().any(|e|e["subject"]==instance));
    }
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),totals);
    g.verify_invariants(&c).unwrap();
    let settled=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.trade(&c,&payer,"offer.accept",&accept(&key)),Err(DENIED));
    assert_eq!(serde_json::to_vec(&g).unwrap(),settled);
}

// 用真实配方、原料来源和制作用损生成新散货，再取水把其中的容器拆成旧单件。
fn pots(worn:i64,keep_water:bool)->(County,Game,String,String,String,String){
    let (c,mut g)=start();
    let (recipe,r)=c.recipes.iter().find(|(_,r)|r.outputs.iter().any(|o|
        c.items[&o.resource].trade&&!c.items[&o.resource].fits.is_empty()&&c.usage.rules.contains_key(&o.resource))&&r.mend.is_none()).unwrap();
    let good=r.outputs.iter().find(|o|!c.items[&o.resource].fits.is_empty()).unwrap().resource.clone();
    let (water,per)=c.items[&good].fits.iter().find_map(|(k,v)|match v{
        crate::data::Fit::Count(n) if *n>0&&c.sources.values().flatten().any(|s|s.product==*k)=>Some((k.clone(),*n)),_=>None}).unwrap();
    let site=c.places.iter().find(|(_,p)|r.inputs.iter().flatten().filter(|o|!o.consumed)
        .all(|o|o.items.iter().any(|item|p.tools.contains(item)))).unwrap().0.clone();
    let payer=c.residents.keys().filter(|id|g.actors()[*id].able(&c)&&g.ledger().room(&c,id,&water,None)==Ok(0))
        .max_by_key(|id|g.actors()[*id].score(&c,&r.skill,g.minute).1).unwrap().clone();
    let landing=c.places[&site].landing.clone().or_else(||c.places[&site].anchor.clone()).unwrap();
    g.land(&c,&payer,site.clone(),landing,None);
    for input in r.inputs.iter().flatten().filter(|o|o.consumed){
        let src=c.sources.values().flatten().find(|s|input.items.contains(&c.items[&s.product].item)).unwrap();
        g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:input.qty.into(),to:Some((payer.clone(),None))}]).unwrap();
    }
    let plan=g.craft_plan(&c,&payer,recipe,1,g.minute,None).unwrap();
    assert!(plan.legs.iter().any(|l|l.resource==good&&l.to.as_ref()==Some(&(payer.clone(),None))&&l.qty>=3));
    let end=g.minute+plan.minutes;
    g.begin(&c,&payer,Action::Craft{recipe:recipe.clone(),batches:1,skill:plan.skill},end).unwrap();
    g.advance(&c,end,Some(&payer)).unwrap();
    let src=c.sources.values().flatten().find(|s|s.product==water).unwrap();
    let qty=if worn==1{1}else{per+1};
    g.write_take(&c,&payer,Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:water.clone(),qty:qty.into(),to:Some((payer.clone(),None))}).unwrap();
    let water_key=g.payment(&payer,&water,qty).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(payer.clone(),water_key),resource:water.clone(),qty:i128::from(qty-i64::from(keep_water)),to:None}]).unwrap();
    let fresh=g.ledger().held(&payer).filter(|(_,l)|l.place.is_none()&&l.resource==good&&l.wear.is_none()&&l.instance.is_some())
        .map(|(k,l)|{assert_eq!(l.qty,1);assert!(!l.loose);k.clone()}).collect::<Vec<_>>();
    let leave=usize::from(worn==1);
    assert!(fresh.len()>=leave);
    for key in fresh.into_iter().skip(leave){
        g.post(&c,&[Leg{from:Source::Lot(payer.clone(),key.clone()),resource:good.clone(),qty:1,to:Some((payer.clone(),Some(site.clone())))}]).unwrap();
        g.set_holding(&c,&payer,&payer,&key,None).unwrap();
    }
    let (maker,owner,key)=c.inventory.iter().filter(|l|l.resource==good&&l.place.is_some()).find_map(|l|{
        let id=c.residents.keys().find(|id|**id!=payer&&g.actors()[*id].able(&c)&&g.may_take(id,&l.owner)&&l.place.as_ref()==Some(g.actors()[*id].site()))?;
        Some((id.clone(),l.owner.clone(),format!("{}/{}/{}",l.purpose,l.resource,l.key)))
    }).unwrap();
    stow(&c,&mut g,&maker,&owner,&key,Direction::Pick);
    together(&c,&mut g,&maker,&payer);
    g.write_take(&c,&maker,Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:water.clone(),qty:1,to:Some((maker.clone(),None))}).unwrap();
    g.verify_invariants(&c).unwrap();
    (c,g,payer,maker,good,water)
}

#[test]
fn new_bulk_and_worn_piece_pay_together(){
    let (c,mut g,payer,maker,good,_)=pots(1,false);
    assert_eq!(balance(&g,&payer,&good),2);
    let pay=g.payment_group(&c,&payer,&good,2).unwrap();
    assert_eq!(pay.pieces().len(),2);
    assert!(pay.pieces().iter().all(|p|!p.lot.loose&&p.lot.instance.is_some()));
    assert_eq!(pay.pieces().iter().map(|p|p.lot.instance.as_deref().unwrap()).collect::<BTreeSet<_>>().len(),2);
    assert_eq!(pay.pieces().iter().filter(|p|p.lot.wear.is_none()).count(),1);
    assert_eq!(pay.pieces().iter().filter(|p|p.lot.wear.is_some_and(|w|w.0<c.scale)).count(),1);
    let totals=g.ledger().opening_totals(&c).unwrap();
    let money=coin(&c,&g,&maker);
    let key=post(&c,&mut g,&maker,&money,1,&good,2);
    assert_eq!(cannot(&c,&g,&payer,&key),None);
    g.trade(&c,&payer,"offer.accept",&accept(&key)).unwrap();
    assert_eq!(balance(&g,&payer,&good),0);
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),totals);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn both_given_pots_are_subtracted_before_receiving_liquid(){
    let (c,mut g,payer,maker,good,water)=pots(2,false);
    let key=post(&c,&mut g,&maker,&water,1,&good,2);
    assert_eq!(cannot(&c,&g,&payer,&key),Some("why_container_given_away"));
    let before=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.trade(&c,&payer,"offer.accept",&accept(&key)),Err("why_container_given_away"));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn full_piece_has_precise_refusal_even_with_an_empty_piece(){
    let (c,mut g,payer,maker,good,_)=pots(2,true);
    let money=coin(&c,&g,&maker);
    let key=post(&c,&mut g,&maker,&money,1,&good,2);
    assert_eq!(cannot(&c,&g,&payer,&key),Some("why_vessel_not_empty"));
    let before=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.trade(&c,&payer,"offer.accept",&accept(&key)),Err("why_vessel_not_empty"));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn wearing_one_of_two_pieces_reports_how_to_release_it(){
    let (c,mut g)=start();
    let clothes:Vec<_>=c.residents.keys().filter(|id|g.actors()[*id].able(&c)).flat_map(|id|
        g.ledger().held(id).filter(|(_,l)|l.instance.is_some()&&c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l))
            .map(|(k,l)|(id.clone(),k.clone(),l.resource.clone(),g.actors()[id].site().clone())).collect::<Vec<_>>()).collect();
    let (a,b)=clothes.iter().enumerate().find_map(|(i,a)|clothes[i+1..].iter()
        .find(|b|a.0!=b.0&&a.2==b.2&&a.3==b.3).map(|b|(a.clone(),b.clone()))).unwrap();
    stow(&c,&mut g,&b.0,&b.0,&b.1,Direction::Doff);
    g.hand_over(&c,&[Leg{from:Source::Lot(b.0.clone(),b.1),resource:a.2.clone(),qty:1,to:Some((a.0.clone(),None))}]).unwrap();
    let money=coin(&c,&g,&b.0);
    let key=post(&c,&mut g,&b.0,&money,1,&a.2,2);
    assert_eq!(cannot(&c,&g,&a.0,&key),Some("why_held_piece"));
    let before=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.trade(&c,&a.0,"offer.accept",&accept(&key)),Err("why_held_piece"));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn payment_order_is_stable_and_failed_multi_leg_delivery_is_atomic(){
    let (c,mut g,payer,maker,good)=tools();
    let lots:Vec<_>=g.ledger().held(&payer).filter(|(_,l)|l.resource==good).collect();
    let mut stock=PaymentStock::default();
    for &(k,l) in &lots{stock.add(&g,&c,&payer,k,l);}
    let forward=stock.select(&g,&c,&payer,&good,2,lots.iter().copied()).unwrap();
    let backward=stock.select(&g,&c,&payer,&good,2,lots.iter().copied().rev()).unwrap();
    let keys=|p:&Payment<'_>|p.pieces().iter().map(|p|(p.key.to_owned(),p.qty)).collect::<Vec<_>>();
    assert_eq!(keys(&forward),keys(&backward));
    let mut expected=lots.iter().map(|(k,_)|(k.to_string(),1)).collect::<Vec<_>>();expected.sort();
    assert_eq!(keys(&forward),expected);
    assert!(matches!(g.payment_group(&c,&payer,&good,1).unwrap(),Payment::One(_)));
    let mut legs:Vec<_>=forward.pieces().iter().map(|p|Leg{from:Source::Lot(payer.clone(),p.key.into()),resource:good.clone(),qty:p.qty.into(),to:Some((maker.clone(),None))}).collect();
    legs.push(legs[0].clone());
    let before=serde_json::to_vec(&g).unwrap();
    assert!(g.hand_over(&c,&legs).is_err());
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
    g.verify_invariants(&c).unwrap();
}

// 两地各自从一号编起。同号的单、货、件与约互不相认，只有当地的那一张才算数。
#[test]
fn per_site_offer_id_job_match_wear_and_count_choice(){
    use crate::shard::{number_of,numbered,IdAuthority};
    let (c,mut g,worker,near,good)=tools();
    let money=coin(&c,&g,&near);
    let far=c.residents.keys().find(|id|g.actors()[*id].able(&c)&&g.actors()[*id].location()!=g.actors()[&near].location()
        &&g.payment(id,&money,1).is_some()).unwrap().clone();
    let makers=[near,far];
    let sites=makers.each_ref().map(|id|g.actors()[id].location());
    let copy=|g:&Game|{let mut g:Game=serde_json::from_value(json!(g)).unwrap();g.restore_indexes(&c).unwrap();g};

    // 散货与制造件：同一地点序号递增，两地同号不同名。
    let mut stocked=copy(&g);
    let made=c.usage.rules.keys().find(|k|c.craftable(k)).unwrap();
    let source=c.sources.values().flatten().find(|x|x.qty.parse::<i128>().unwrap()>4&&!c.products.needs_vessel(&x.product)).unwrap();
    let mut names=BTreeSet::new();
    for site in sites{
        let first=stocked.ledger().ids().site_ledger_next(site)+1;
        let to=Some(("a_new_household".to_owned(),Some(c.geo.name(site).to_owned())));
        stocked.post(&c,&[Leg{from:Source::Field(source.unit.clone(),source.stock.clone()),resource:source.product.clone(),qty:1,to:to.clone()},
            Leg{from:Source::Craft,resource:made.clone(),qty:2,to}]).unwrap();
        assert_eq!(stocked.ledger().ids().site_ledger_next(site),first+2);
        let here:Vec<_>=stocked.ledger().held("a_new_household").map(|r|r.1).filter(|l|l.place.as_deref()==Some(c.geo.name(site))).collect();
        assert!(here.iter().any(|l|l.key==numbered("b",site,first)));
        let mut pieces:Vec<_>=here.iter().filter_map(|l|c.usage.crafted_number(&l.resource,l.instance.as_ref()?)).collect();
        pieces.sort_unstable();
        assert_eq!(pieces,[(site,first+1),(site,first+2)]);
        let (key,instance)=c.usage.crafted_at(made,site,1).unwrap();
        assert!(names.insert(key)&&names.insert(instance)&&names.insert(numbered("b",site,1)));
    }
    // 被拒的一笔不耗号。
    let before:Vec<_>=stocked.ledger().ids().rows().collect();
    assert!(stocked.post(&c,&[Leg{from:Source::Craft,resource:made.clone(),qty:1,to:Some((worker.clone(),Some(c.geo.name(sites[0]).to_owned())))},
        Leg{from:Source::Lot(worker.clone(),"missing".into()),resource:money.clone(),qty:1,to:None}]).is_err());
    assert!(stocked.ledger().ids().rows().eq(before));
    stocked.verify_invariants(&c).unwrap();

    // 约定与它的托管批次。
    let mut hiring=copy(&g);
    for (maker,site) in makers.iter().zip(sites){
        let mut deal=Selection::default();
        deal.lot=Some((maker.clone(),hiring.payment(maker,&money,1).unwrap()));
        deal.targets.insert("want".into(),good.clone());
        deal.numbers.extend([("qty".into(),1),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
        let id=hiring.mutate_obligation(&c,maker,"obligation.post",&deal).unwrap()["id"].as_str().unwrap().to_owned();
        assert_eq!(number_of("a",&id),Some((site,1)));
        assert!(hiring.ledger().held(maker).any(|(_,l)|l.purpose==c.parameters.escrow&&l.key==id));
    }
    hiring.verify_invariants(&c).unwrap();

    for (maker,site) in makers.iter().zip(sites){
        assert_eq!(g.site_offer_seq(site),0);
        assert_eq!(post(&c,&mut g,maker,&money,1,&good,1),numbered("offer",site,1));
    }
    g.verify_invariants(&c).unwrap();

    // 决策计数只看本地，别处同期的挂单不算在内。
    assert_eq!(g.offer_seq(),2);
    let mut counted=copy(&g);
    counted.metrics.trace=Some(vec![]);
    for (seq,posted) in [(0,1),(1,0)]{
        counted.count_choice(&c,&makers[0],sites[0],seq);
        assert_eq!(counted.metrics.trace.as_ref().unwrap().last().unwrap()[5],posted);
    }

    // 错地点的前缀、超出本地已发的序号都不认，哪怕没有超出全县合计。
    let people:Vec<_>=g.actors().ids().map(|i|g.actors().name(i).to_owned()).collect();
    let admitted=|offers:&serde_json::Value,ids:&IdAuthority|{
        let mut book:Offers=serde_json::from_value(offers.clone()).unwrap();
        book.restore(&c,g.actors(),&people,ids,g.minute).is_ok()
    };
    let (rows,ids)=(json!(g.offers()),g.ledger().ids());
    assert!(admitted(&rows,ids));
    let own=numbered("offer",sites[0],1);
    for (site,seq) in [(sites[1],1),(sites[1],2),(sites[0],2),(sites[0],0)]{
        let mut bad=rows.clone();
        let mut row=bad.as_object_mut().unwrap().remove(&own).unwrap();
        let id=numbered("offer",site,seq);
        row["id"]=json!(id);row["seq"]=json!(seq);
        bad[&id]=row;
        assert!(!admitted(&bad,ids),"{id}");
    }
    // 总数不变，只把一地的计数挪到另一地。
    let moved=IdAuthority::resume([(sites[1],[0,2,0,0])]).unwrap();
    assert_eq!(moved.total_offer_seq(),ids.total_offer_seq());
    assert!(!admitted(&rows,&moved));
    assert!(g.offers().verify(&c,g.actors(),&moved,g.minute).is_err());
    g.offers().verify(&c,g.actors(),ids,g.minute).unwrap();

    // 记着甲地一号的活去乙地成交一号，记着的活还在。回甲地成交那一张才了结。
    let o=&g.offers()[own.as_str()];
    let job=crate::memory::Order{seq:o.seq,site:sites[0],expires:o.expires,give:o.goods().give,qty:o.qty,want:o.goods().want,count:o.want_qty};
    g.recall_mut(&worker).job=Some(job);
    together(&c,&mut g,&worker,&makers[1]);
    g.trade(&c,&worker,"offer.accept",&accept(&numbered("offer",sites[1],1))).unwrap();
    assert!(g.actors()[&worker].recall.job==Some(job));
    together(&c,&mut g,&worker,&makers[0]);
    g.trade(&c,&worker,"offer.accept",&accept(&own)).unwrap();
    assert!(g.actors()[&worker].recall.job.is_none());
    g.verify_invariants(&c).unwrap();
}
