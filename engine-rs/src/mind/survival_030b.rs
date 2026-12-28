//! FIX-030B：井边快渴死先喝、超重自救卸货、外地人认得脚下聚落的公井、饿着剩几文也能挣钱。
use super::*;
use crate::{body::Body,day0::Day0,data::Direction,ledger::Leg};
use std::path::Path;

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    for r in c.residents.values_mut(){for n in &mut r.body.needs{n.severity=0;}}
    c
}
fn open(c:&County,id:&str)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,std::collections::BTreeSet::from([id.to_owned()])).unwrap();
    g
}
fn level(c:&mut County,id:&str,need:usize,severity:i64){
    c.residents.get_mut(id).unwrap().body.needs[need].severity=severity;
}
fn put(c:&County,g:&mut Game,id:&str,place:&str){
    let a=&g.actors()[id];
    let (_,landing)=c.walk(a.site(),a.pos(),place,g.minute,a.body.speed).unwrap();
    g.land(c,id,place.into(),landing,None);
}
fn live(c:&County,g:&mut Game,id:&str,days:i64){
    let end=g.minute+days*c.day;
    while g.minute<end&&!g.actors()[id].lost{
        if !g.actors()[id].busy(){g.decide(c,id).unwrap();}
        let a=&g.actors()[id];
        let next=a.activity().as_ref().map(|x|x.due).or(a.alarm_time()).unwrap_or(end).clamp(g.minute+1,end);
        g.advance(c,next,Some(id)).unwrap();
    }
}
fn plan(c:&County,g:&Game,id:&str)->Plan{
    let mut b=g.projected(c,id).unwrap();
    b.choose_plan(&mut work::Intent::default(),None).unwrap().unwrap()
}
fn town_of(c:&County,place:&str)->Option<String>{c.places[place].town.clone()}
// 能当场喝的公共水井、它解的需要，以及解渴那项的最后一道非致死线。
fn wells(c:&County,species:&str)->Vec<(String,String,usize)>{
    let r=c.residents.values().find(|r|r.body.species==species).unwrap();
    c.sources.iter().filter_map(|(place,rows)|{
        let row=rows.iter().find(|s|s.facility&&c.products.needs_vessel(&s.product))?;
        let need=r.body.needs.iter().position(|n|c.items[&row.product].supply[species].get(&n.id).is_some_and(|&q|q>0))?;
        Some((place.clone(),row.product.clone(),need))
    }).collect()
}
fn worst(b:&Body,need:usize)->i64{
    let n=&b.needs[need];
    n.marks.iter().copied().filter(|&m|m<n.lethal.unwrap()).next_back().unwrap()
}
// 有家、家所在聚落有公井的一位居民，及那口井。
fn dweller(c:&County)->(String,String,String,usize){
    c.residents.iter().filter(|(_,r)|r.home.is_some()).find_map(|(id,r)|{
        let town=town_of(c,r.home.as_ref().unwrap());
        let (place,product,need)=wells(c,&r.body.species).into_iter().find(|(p,..)|town_of(c,p)==town)?;
        Some((id.clone(),place,product,need))
    }).unwrap()
}

// 快渴死的人站在井边，手里一只空罐，又困得快过一道困倦线。先当场喝，不先睡、不先灌罐。
// 同一人只是渴得没那么急时，比的就是效率：要么先睡，要么先灌罐。
#[test]
fn a_parched_drinker_at_the_well_drinks_before_sleeping_or_filling_a_pot(){
    let scene=|severity:fn(&Body,usize)->i64|{
        let mut c=county();
        let (id,place,product,need)=dweller(&c);
        let body=c.residents[&id].body.clone();
        let rest=body.needs.iter().position(|n|n.asleep<0).unwrap();
        level(&mut c,&id,rest,body.needs[rest].marks[1]-1);
        level(&mut c,&id,need,severity(&body,need));
        let mut g=open(&c,&id);
        let pot=c.residents.keys().flat_map(|h|g.ledger().held(h).map(move |(k,l)|(h,k,l))).find(|(h,k,l)|l.place.is_some()&&l.spendable&&
            vessel::holds(&c.items[&l.resource],&product)>0&&g.ledger().contents(&c,h,k,1).unwrap().is_empty())
            .map(|(h,k,l)|(h.clone(),k.clone(),l.resource.clone())).unwrap();
        g.post(&c,&[Leg{from:Source::Lot(pot.0,pot.1),resource:pot.2,qty:1,to:Some((id.clone(),None))}]).unwrap();
        put(&c,&mut g,&id,&place);
        plan(&c,&g,&id)
    };
    let urgent=scene(|b,need|worst(b,need)+(b.needs[need].lethal.unwrap()-worst(b,need))/2);
    assert!(matches!(urgent,Plan::Start(Action::Ingest{from:Source::Field(..),..},_)),"must drink first: {:?}",urgent_name(&urgent));
    let mild=scene(|b,need|b.needs[need].feel.unwrap());
    assert!(matches!(mild,Plan::Start(Action::Sleep|Action::Work{..},_)),"mild thirst compares by pace: {:?}",urgent_name(&mild));
}
fn urgent_name(p:&Plan)->String{
    match p{Plan::Start(a,dt)=>format!("{} {dt}",serde_json::to_value(a).unwrap()),Plan::Idle(t)=>format!("idle {t:?}"),Plan::Negotiate(op,_)=>op.to_string()}
}

#[test]
fn stale_empty_local_source_is_revisited_using_only_its_observation_clock(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,tap,point,good)=c.residents.iter().filter(|(id,_)|g.actors()[*id].able(&c)).find_map(|(id,r)|{
        let home=c.geo.by_name.get(r.home.as_ref()?)?;
        c.geo.sources.iter().enumerate().find_map(|(k,(site,row))|{
            let good=c.products.tap_good[k];
            (c.geo.town[site.0]==c.geo.town[home.0]&&g.actors()[id].familiar.binary_search(site).is_ok()
                &&row.qty=="0"&&!row.vessel&&c.products.solid[good.0]&&c.items.at(good.0).trade
                &&c.products.nourishing[&r.body.species][good.0])
                .then(||(id.clone(),crate::index::Tap(k),c.geo.name(*site).to_owned(),good))
        })
    }).expect("resident with a familiar empty local food source");
    let home=g.actors()[&id].home.clone().unwrap();
    for destination in [&point,&home]{
        put(&c,&mut g,&id,destination);
        g.public_facts(&c,id.as_str(),true);
    }
    let fact=g.actors()[&id].recall.stock.iter().find(|f|f.key==tap).unwrap();
    let expiry=fact.time.minute+c.parameters.stability+1;
    assert_eq!(fact.value,0);
    assert!(g.projected(&c,&id).unwrap().storing(good).is_none());
    g.minute=expiry;
    let before=serde_json::to_value(&g.actors()[&id].recall.stock).unwrap();
    let mut b=g.projected(&c,&id).unwrap();
    assert!(b.storing(good).is_some(),"expired empty observation permits another look");
    g.routes(&c,id.as_str(),&mut b);
    assert!(b.trips.iter().any(|t|t.place==point&&t.products.contains(&c.products.name(good))));
    assert_eq!(g.ledger().reserves()[&c.geo.source(tap).1.unit][&c.geo.source(tap).1.stock],0);
    assert_eq!(serde_json::to_value(&g.actors()[&id].recall.stock).unwrap(),before,"considering a revisit does not write knowledge");
    let destinations=b.trips.iter().map(|t|t.place.to_owned()).collect::<Vec<_>>();
    let goods=b.store_goods().to_vec();
    drop(b);
    g.daily_memory(&c);
    assert!(g.actors()[&id].recall.stock.iter().all(|f|f.key!=tap));
    let mut b=g.projected(&c,&id).unwrap();
    g.routes(&c,id.as_str(),&mut b);
    assert_eq!(b.store_goods(),goods);
    assert_eq!(b.trips.iter().map(|t|t.place.to_owned()).collect::<Vec<_>>(),destinations,"sweeping expired knowledge preserves the revisit");
    println!("A6-REVISIT actor={id} tap={} minute={} remote_stock=0 remembered_stock=0 route=true",tap.0,g.minute);
}

// 背着一大批货、步子慢下来的人渴得快不行了。按眼下步速走不到井，空手走得到：先就地放下货，再去喝，活下来。
#[test]
fn a_slowed_dying_carrier_puts_cargo_down_and_reaches_water(){
    let mut c=county();
    let (id,well,_,need)=dweller(&c);
    let town=town_of(&c,c.residents[&id].home.as_ref().unwrap());
    let homes:std::collections::BTreeSet<_>=c.residents.values().filter_map(|r|r.home.clone()).collect();
    // 同一聚落里没有水、不是谁家的一处地方。
    let spot=c.places.keys().find(|p|town_of(&c,p)==town&&!homes.contains(*p)&&*p!=&well
        &&!c.sources.get(*p).is_some_and(|rows|rows.iter().any(|s|c.products.needs_vessel(&s.product)))).unwrap().clone();
    let mut probe=open(&c,&id);
    put(&c,&mut probe,&id,&spot);
    let (base,cap)={let b=probe.projected(&c,&id).unwrap();(b.view.motion.speed(&c.parameters.speed,c.scale,0),i128::from(b.view.motion.capacity))};
    // 货取自别人家里真有的整批实物，凑到步速剩一半左右。
    let mut cargo=Vec::new();
    let mut mass=0i128;
    for h in c.residents.keys(){
        for (k,l) in probe.ledger().held(h){
            let Some(g)=l.good else{continue};
            if l.place.is_none()||!l.spendable||c.products.container[g.0]||c.products.vessel[g.0]||c.products.medium[g.0]||l.instance.is_some(){continue;}
            let piece=i128::from(c.products.mass[g.0]);
            if piece<=0||c.items[&l.resource].supply.values().any(|m|m.contains_key(&c.residents[&id].body.needs[need].id)){continue;}
            let target=cap*3/2;
            if mass>=target{break;}
            let qty=l.qty.min((target-mass)/piece+1);
            mass+=qty*piece;
            cargo.push(Leg{from:Source::Lot(h.clone(),k.clone()),resource:l.resource.clone(),qty,to:Some((id.clone(),None))});
        }
    }
    let speed=|g:&Game|{let b=g.projected(&c,&id).unwrap();b.view.motion.speed(&c.parameters.speed,c.scale,b.carried_mass())};
    probe.post(&c,&cargo).unwrap();
    let slow=speed(&probe);
    assert!(0<slow&&slow<base,"cargo must slow but not stop: {slow} of {base}");
    let a=&probe.actors()[&id];
    let fast=c.walk(a.site(),a.pos(),&well,probe.minute,base).unwrap().0;
    let crawl=c.walk(a.site(),a.pos(),&well,probe.minute,slow).unwrap().0;
    // 渴到背着货差一分钟走不到，空手走过去还来得及放货和喝上几口。
    let life=crawl-1;
    assert!(life>fast+2*c.parameters.stow_minutes+10,"{fast} vs {crawl}");
    let body=c.residents[&id].body.clone();
    let sev=(worst(&body,need)..body.needs[need].lethal.unwrap()).rev().find(|&s|{
        let mut b=body.clone();b.needs[need].severity=s;b.lifetime(c.day,false).is_some_and(|t|t>=life)
    }).unwrap();
    level(&mut c,&id,need,sev);
    let mut g=open(&c,&id);
    g.post(&c,&cargo).unwrap();
    put(&c,&mut g,&id,&spot);
    let Plan::Start(Action::Stow{direction:Direction::Put,to:None,..},_)=plan(&c,&g,&id) else{panic!("did not put cargo down")};
    live(&c,&mut g,&id,1);
    assert!(!g.actors()[&id].lost,"crawled to death with the cargo");
    g.verify_invariants(&c).unwrap();
}

// 外村人到了有公井的聚落，就认得脚下这处聚落的公井；没去过的别处聚落，照样不知道那里的井。
#[test]
fn a_visitor_knows_the_public_well_where_they_stand_and_nowhere_else(){
    let mut c=county();
    let (id,..)=dweller(&c);
    let species=c.residents[&id].body.species.clone();
    let home_town=town_of(&c,c.residents[&id].home.as_ref().unwrap());
    let (well,_,need)=wells(&c,&species).into_iter().find(|(p,..)|town_of(&c,p).is_some()&&town_of(&c,p)!=home_town).unwrap();
    let town=town_of(&c,&well);
    // 在那处聚落里另找一处没有水的公共地方站着。
    let spot=c.places.keys().find(|p|town_of(&c,p)==town&&*p!=&well&&c.places[*p].landmark
        &&!c.sources.get(*p).is_some_and(|rows|rows.iter().any(|s|c.products.needs_vessel(&s.product)))).unwrap().clone();
    let feel=c.residents[&id].body.needs[need].feel.unwrap();
    level(&mut c,&id,need,feel);
    let mut g=open(&c,&id);
    put(&c,&mut g,&id,&spot);
    let mut b=g.projected(&c,&id).unwrap();
    g.routes(&c,&id,&mut b);
    let here=c.geo.town[b.location.0];
    let trip=b.trips.iter().find(|t|t.place==well).expect("the local well is a place to go");
    assert!(trip.common&&b.known_at(trip,need).is_some(),"a visitor may drink at the public well where they stand");
    let familiar=&g.actors()[&id].familiar;
    for t in b.trips.iter().filter(|t|t.common&&familiar.binary_search(&t.site).is_err()){
        assert_eq!(t.town,here,"{} in a town the visitor is not in",t.place);
    }
    let goes=matches!(plan(&c,&g,&id),Plan::Start(Action::Walk{ref place,..},_) if *place==well);
    assert!(goes,"thirsty visitor walks to the local well");
}

// 饿着、身上只剩几文、眼前买不到吃的：照样可以挣钱。眼前有买得起的吃的就不算。
#[test]
fn hunger_with_a_few_coins_still_earns_unless_food_is_affordable_here(){
    let mut c=county();
    let probe=open(&c,c.residents.keys().next().unwrap());
    let id=c.residents.iter().filter(|(_,r)|r.home.is_some()).map(|(id,_)|id.clone()).find(|id|
        probe.ledger().held(id).any(|(_,l)|l.place.is_none()&&l.spendable&&c.items[&l.resource].medium)).unwrap();
    drop(probe);
    // 吃干粮能补、会饿死的那一项。
    let body=&c.residents[&id].body;
    // 吃干粮才补、喝水补不了的那一项。
    let gives=|n:&crate::body::Need,liquid:bool|c.items.iter().any(|(k,it)|c.products.needs_vessel(k)==liquid
        &&it.supply.get(&body.species).is_some_and(|m|m.get(&n.id).is_some_and(|&q|q>0)));
    let food=body.needs.iter().position(|n|n.feel.is_some()&&gives(n,false)&&!gives(n,true)).unwrap();
    let feel=c.residents[&id].body.needs[food].feel.unwrap();
    level(&mut c,&id,food,feel);
    let g=open(&c,&id);
    let market=g.actors()[&id].recall.market.map(|m|c.geo.name(m).to_owned()).unwrap();
    let mut g=g;
    put(&c,&mut g,&id,&market);
    let b=g.projected(&c,&id).unwrap();
    assert!(!critical(&b.view.body.needs[food]));
    let unmet=[(food,feel)];
    assert!(b.cannot_buy_here(&unmet,true),"no food offered here");
    drop(b);
    // 一位带着吃食的人在集上挂出一份要价不超过本人钱袋的卖单。
    let wallet=g.ledger().held(&id).filter(|(_,l)|l.place.is_none()&&l.spendable&&c.items[&l.resource].medium).map(|(_,l)|(l.resource.clone(),l.qty)).next().unwrap();
    // 卖家从某户家仓里取出两份能吃的干粮带在身上。
    let species=c.residents[&id].body.species.clone();
    let nid=c.residents[&id].body.needs[food].id.clone();
    let feeds=|r:&str|c.items[r].trade&&!c.products.needs_vessel(r)&&c.items[r].supply.get(&species).is_some_and(|m|m.get(&nid).is_some_and(|&q|q>0));
    let seller=c.residents.keys().find(|s|**s!=id&&g.actors()[*s].able(&c)).unwrap().clone();
    let houses:std::collections::BTreeSet<String>=c.residents.keys().flat_map(|r|g.actors()[r].body.household.clone()).collect();
    let (owner,k,resource)=houses.iter().find_map(|h|g.ledger().held(h).find(|(_,l)|l.qty>=2&&feeds(&l.resource))
        .map(|(k,l)|(h.clone(),k.clone(),l.resource.clone()))).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(owner,k),resource:resource.clone(),qty:2,to:Some((seller.clone(),None))}]).unwrap();
    let held=|g:&Game|g.ledger().held(&seller).find(|(_,l)|l.place.is_none()&&l.resource==resource).map(|(k,_)|k.clone()).unwrap();
    let key=held(&g);
    put(&c,&mut g,&seller,&market);
    let mut s=Selection::default();
    s.lot=Some((seller.clone(),key));
    s.targets.insert("want".into(),wallet.0.clone());
    s.numbers.extend([("qty".into(),1),("wantQty".into(),wallet.1 as i64),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&seller,"offer.post",&s).unwrap();
    let b=g.projected(&c,&id).unwrap();
    assert!(!b.cannot_buy_here(&unmet,true),"food affordable here comes first");
    // 要价高过钱袋时又回到能挣钱。
    drop(b);
    let key=g.offers().keys().next().unwrap().clone();
    let mut w=Selection::default();
    w.targets.insert("offer".into(),key);
    g.trade(&c,&seller,"offer.cancel",&w).unwrap();
    let lot=held(&g);
    s.lot=Some((seller.clone(),lot));
    s.numbers.insert("wantQty".into(),wallet.1 as i64+1);
    g.trade(&c,&seller,"offer.post",&s).unwrap();
    let b=g.projected(&c,&id).unwrap();
    assert!(b.cannot_buy_here(&unmet,true),"food priced beyond the purse");
}

#[test]
fn a_starving_seller_keeps_cargo_when_unloading_cannot_open_a_food_route(){
    let mut c=county();
    let (id,..)=dweller(&c);
    let body=c.residents[&id].body.clone();
    let food=body.needs.iter().position(|n|n.overflow.is_some()&&c.items.iter().any(|(name,it)|
        !c.products.needs_vessel(name)&&it.supply[&body.species].get(&n.id).is_some_and(|&q|q>0))
        &&!c.items.iter().any(|(name,it)|c.products.needs_vessel(name)&&it.supply[&body.species].get(&n.id).is_some_and(|&q|q>0))).unwrap();
    let reserve=body.needs.iter().position(|n|Some(&n.id)==body.needs[food].overflow.as_ref()).unwrap();
    assert!(body.needs[reserve].lethal.is_some());
    level(&mut c,&id,food,UNIT);
    level(&mut c,&id,reserve,body.needs[reserve].lethal.unwrap()-1);
    let mut g=open(&c,&id);
    let sink=c.residents.keys().find(|other|**other!=id&&!g.actors()[&id].family.contains(&g.actors().id(other))).unwrap().clone();
    let sink=sink.as_str();
    let owners:Vec<_>=g.actors()[&id].body.household.iter().cloned().chain(std::iter::once(id.clone())).collect();
    let remove:Vec<_>=owners.iter().flat_map(|owner|g.ledger().held(owner).filter(|(_,l)|l.spendable&&
        c.items[&l.resource].supply[&body.species].get(&body.needs[food].id).is_some_and(|&q|q>0))
        .map(move |(key,l)|Leg{from:Source::Lot(owner.clone(),key.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((sink.to_owned(),None))})).collect();
    g.post(&c,&remove).unwrap();
    let cap=i128::from(g.actors()[&id].motion(&c,&g.actors()[&id].body).capacity);
    let mut cargo=Vec::new();
    let mut mass=0i128;
    let stores:std::collections::BTreeSet<_>=c.residents.keys()
        .chain(c.residents.values().flat_map(|r|r.body.household.iter())).collect();
    for owner in stores{
        for (key,l) in g.ledger().held(owner){
            let Some(good)=l.good else{continue};
            if l.place.is_none()||!l.spendable||!l.loose||!c.items[&l.resource].trade||c.products.container[good.0]||c.products.medium[good.0]
                ||c.items[&l.resource].supply[&body.species].get(&body.needs[food].id).is_some_and(|&q|q>0){continue;}
            let piece=i128::from(c.products.mass[good.0]);
            if piece<=0||mass>=cap*3/2{continue;}
            let qty=l.qty.min((cap*3/2-mass)/piece+1);
            mass+=qty*piece;
            cargo.push(Leg{from:Source::Lot(owner.clone(),key.clone()),resource:l.resource.clone(),qty,to:Some((id.clone(),None))});
        }
    }
    assert!(mass>0,"real nonfood sale stock must be available in household stores");
    g.post(&c,&cargo).unwrap();
    let home=g.actors()[&id].home.clone().unwrap();
    if g.actors()[&id].site()!=&home{put(&c,&mut g,&id,&home);}
    g.public_facts(&c,id.as_str(),true);
    let market=c.geo.name(g.actors()[&id].recall.market.unwrap()).to_owned();
    put(&c,&mut g,&id,&market);
    let mut b=g.projected(&c,&id).unwrap();
    g.routes(&c,id.as_str(),&mut b);
    assert!(b.view.speed<b.view.motion.speed(&c.parameters.speed,c.scale,0),"cargo must slow the hungry seller");
    assert!(b.journey(food,&b.view.body.needs[food],b.left(&b.view.body.needs[food])).is_none(),"no reachable food before unloading");
    assert!(b.shed(&[reserve]).is_none(),"unloading cannot manufacture a food source; keep the sale cargo");
    drop(b);
    let (key,resource)=g.ledger().held(sink).find(|(_,l)|l.spendable&&l.qty>0&&
        c.items[&l.resource].supply[&body.species].get(&body.needs[food].id).is_some_and(|&q|q>0))
        .map(|(k,l)|(k.clone(),l.resource.clone())).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(sink.to_owned(),key),resource,qty:1,to:Some((id.clone(),None))}]).unwrap();
    assert!(matches!(plan(&c,&g,&id),Plan::Start(Action::Ingest{from:Source::Lot(ref owner,_),..},_) if owner==&id),
        "food feeds the starving reserve through its upstream need; eat before shedding sale cargo");
    println!("P2-SHED actor={id} critical_hunger=true slowed=true reachable_food=false cargo_kept=true");
}

#[test]
fn a_sale_load_at_the_well_is_not_sent_home_by_storage_replenishment(){
    let c=county();
    let mut g=open(&c,c.residents.keys().next().unwrap());
    let (id,well,good)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id).ok()?;
        let &(good,_)=b.store_goods().first()?;
        let well=wells(&c,&b.view.body.species).into_iter().find(|(place,..)|town_of(&c,place)==b.town.map(|t|c.geo.name(t).to_owned()))?.0;
        Some((id.clone(),well,good))
    }).expect("local household with a storage opportunity and a public well");
    let product=c.products.name(good).to_owned();
    let home=g.actors()[&id].home.clone().unwrap();
    let market=c.geo.name(g.actors()[&id].recall.market.unwrap()).to_owned();
    if g.actors()[&id].site()!=&home{put(&c,&mut g,&id,&home);}
    g.public_facts(&c,id.as_str(),true);
    let load=g.projected(&c,&id).unwrap().spare(&product);
    let (owner,key)=c.residents.keys().flat_map(|id|g.actors()[id].body.household.iter()).find_map(|owner|
        g.ledger().held(owner).find(|(_,l)|l.resource==product&&l.spendable&&l.qty>=load)
            .map(|(key,_)|(owner.clone(),key.clone()))).unwrap();
    assert!(load>0);
    g.post(&c,&[Leg{from:Source::Lot(owner,key),resource:product.clone(),qty:load,to:Some((id.clone(),None))}]).unwrap();
    let buyer=c.residents.keys().filter(|other|**other!=id).find_map(|other|g.ledger().held(other)
        .find(|(_,l)|l.place.is_none()&&l.spendable&&c.items[&l.resource].medium&&l.qty>0)
        .map(|(key,_)|(other.clone(),key.clone()))).unwrap();
    if g.actors()[&buyer.0].site()!=&market{put(&c,&mut g,&buyer.0,&market);}
    let mut bid=Selection::default();
    bid.lot=Some(buyer.clone());bid.targets.insert("want".into(),product.clone());
    bid.numbers.extend([("qty".into(),1),("wantQty".into(),i64::try_from(load).unwrap()),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer.0,"offer.post",&bid).unwrap();
    put(&c,&mut g,&id,&market);g.public_facts(&c,id.as_str(),true);
    let mut b=g.projected(&c,&id).unwrap();
    // 需求来自真实当面报价，只提交正常观察的投影，仍未接下本单。
    let heard=g.order_update(&c,id.as_str(),&mut b);drop(b);
    if let Some((job,orders))=heard{
        assert!(job.is_none());g.recall_mut(id.as_str()).orders=orders;
    }
    put(&c,&mut g,&id,&well);g.public_facts(&c,id.as_str(),true);
    let b=g.projected(&c,&id).unwrap();
    assert!(b.order_qty(good)>0&&b.storing(good).is_some_and(|short|short>load));
    assert_eq!(b.spare(&product),0,"the sale load fills the actual unslowed allowance");
    assert!(!b.homebound(false),"the household has no urgent delivery need");drop(b);
    g.decide(&c,id.as_str()).unwrap();
    assert!(!matches!(g.actors()[&id].activity().as_ref().map(|a|&a.action),Some(Action::Walk{place,..}) if place==&home),
        "sale cargo must not be sent home by the storage fallback before preparing its real trip");
    println!("B1-SALE actor={id} cargo={load} well={well} order_heard=true storage_return=false");
}

// 两种真实散货各自重到能压停脚步，必须累计卸下才可能开路。
fn two_heavy_lots(tight:bool,money:bool,starving:bool)->(County,Game,String,usize,String){
    let mut c=county();
    let initial=open(&c,c.residents.keys().next().unwrap());
    let (id,well,need)=c.residents.iter().filter(|(id,r)|r.body.capacity>0&&r.body.speed>0&&initial.actors()[*id].able(&c)
        &&initial.ledger().carried(id).any(|l|l.spendable&&c.items[&l.resource].medium&&l.qty>0)).filter_map(|(id,r)|{
        let town=town_of(&c,r.home.as_ref()?);
        let (well,_,need)=wells(&c,&r.body.species).into_iter().find(|(p,..)|town_of(&c,p)==town)?;
        Some((id.clone(),well,need))
    }).min_by_key(|(id,..)|c.residents[id].body.capacity).unwrap();drop(initial);
    let home=c.residents[&id].home.clone().unwrap();
    let town=town_of(&c,&home);
    let homes:std::collections::BTreeSet<_>=c.residents.values().filter_map(|r|r.home.clone()).collect();
    let spot=c.places.keys().find(|p|town_of(&c,p)==town&&!homes.contains(*p)&&*p!=&well
        &&!c.sources.get(*p).is_some_and(|rows|rows.iter().any(|s|c.products.needs_vessel(&s.product)))).unwrap().clone();
    let body=c.residents[&id].body.clone();
    level(&mut c,&id,need,worst(&body,need));
    if tight{
        let probe=open(&c,&id);
        let speed=probe.actors()[&id].motion(&c,&probe.actors()[&id].body).speed(&c.parameters.speed,c.scale,0);
        let mut probe=probe;put(&c,&mut probe,&id,&spot);
        let a=&probe.actors()[&id];
        let dt=c.walk(a.site(),a.pos(),&well,probe.minute,speed).unwrap().0;
        let limit=dt+2*c.parameters.stow_minutes;
        let n=&body.needs[need];
        let severity=n.lethal.unwrap()-i64::try_from(i128::from(limit)*i128::from(n.awake)/i128::from(c.day)).unwrap();
        level(&mut c,&id,need,severity.max(worst(&body,need)).min(n.lethal.unwrap()-1));
    }
    if starving{
        let food=body.needs.iter().position(|n|n.overflow.is_some()&&c.items.iter().any(|(name,it)|!c.products.needs_vessel(name)
            &&it.supply[&body.species].get(&n.id).is_some_and(|&q|q>0))).unwrap();
        let reserve=body.needs.iter().position(|n|Some(&n.id)==body.needs[food].overflow.as_ref()).unwrap();
        level(&mut c,&id,food,UNIT);level(&mut c,&id,reserve,body.needs[reserve].lethal.unwrap()-1);
    }
    let mut g=open(&c,&id);
    if starving{
        let food=body.needs.iter().position(|n|n.overflow.is_some()&&c.items.iter().any(|(name,it)|!c.products.needs_vessel(name)
            &&it.supply[&body.species].get(&n.id).is_some_and(|&q|q>0))).unwrap();
        let sink=c.residents.keys().find(|other|**other!=id&&!g.actors()[&id].family.contains(&g.actors().id(other))).unwrap().clone();
        let own:Vec<_>=g.actors()[&id].body.household.iter().cloned().chain(std::iter::once(id.clone())).collect();
        let remove:Vec<_>=own.iter().flat_map(|owner|g.ledger().held(owner).map(move |(key,l)|(owner,key,l))).filter(|(_,_,l)|l.spendable
            &&c.items[&l.resource].supply[&body.species].get(&body.needs[food].id).is_some_and(|&q|q>0))
            .map(|(owner,key,l)|Leg{from:Source::Lot(owner.clone(),key.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((sink.clone(),None))}).collect();
        g.post(&c,&remove).unwrap();if g.actors()[&id].site()!=&home{put(&c,&mut g,&id,&home);}g.public_facts(&c,&id,true);
    }
    put(&c,&mut g,&id,&spot);
    let motion=g.actors()[&id].motion(&c,&g.actors()[&id].body);
    let stop=i128::from(motion.capacity)*i128::from(c.parameters.speed.last().unwrap()[0])/i128::from(c.scale)+1;
    let owners:std::collections::BTreeSet<_>=c.residents.keys().cloned()
        .chain(c.residents.values().flat_map(|r|r.body.household.iter().cloned())).collect();
    let mut goods=std::collections::BTreeMap::<String,i128>::new();
    for owner in &owners{for (_,l) in g.ledger().held(owner){
        let Some(good)=l.good else{continue};
        if !l.spendable||!l.loose||c.products.container[good.0]||c.products.vessel[good.0]
            ||c.items[&l.resource].supply[&body.species].get(&body.needs[need].id).is_some_and(|&q|q>0){continue;}
        if starving&&body.needs.iter().any(|n|n.overflow.is_some()&&c.items[&l.resource].supply[&body.species].get(&n.id).is_some_and(|&q|q>0)){continue;}
        *goods.entry(l.resource.clone()).or_default()+=l.qty;
    }}
    let mut chosen=Vec::new();
    let mut goods:Vec<_>=goods.into_iter().collect();
    goods.sort_by_key(|(name,_)|c.items[name].medium);
    for (resource,available) in goods{
        let good=c.products.id[&resource];
        let piece=i128::from(c.products.mass[good.0]);
        if piece<=0||available*piece<stop||c.products.medium[good.0]!=(money&&chosen.len()==1){continue;}
        let mut left=(stop+piece-1)/piece;
        let mut legs=Vec::new();
        for owner in &owners{for (key,l) in g.ledger().held(owner).filter(|(_,l)|l.resource==resource&&l.spendable&&l.loose){
            let qty=left.min(l.qty);left-=qty;
            if qty>0{legs.push(Leg{from:Source::Lot(owner.clone(),key.clone()),resource:resource.clone(),qty,to:Some((id.clone(),None))});}
        }}
        assert_eq!(left,0);
        g.post(&c,&legs).unwrap();chosen.push(resource);
        if chosen.len()==2{break;}
    }
    assert_eq!(chosen.len(),2,"two independently stopping real goods; money={money}");
    let b=g.projected(&c,&id).unwrap();
    let load=b.carried_mass();
    assert_eq!(b.view.motion.speed(&c.parameters.speed,c.scale,load),0);
    for name in &chosen{
        let mass=b.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.owner==id&&l.resource==*name)
            .map(|(_,l)|l.qty*i128::from(c.items[name].mass)).sum::<i128>();
        assert_eq!(b.view.motion.speed(&c.parameters.speed,c.scale,load-mass),0,"one lot alone cannot open a route");
    }
    drop(b);
    (c,g,id,need,well)
}

#[test]
fn a_parched_carrier_sheds_across_multiple_heavy_lots_to_reach_water(){
    let (c,mut g,id,need,_)=two_heavy_lots(false,false,false);
    let before=g.ledger().opening_totals(&c).unwrap();
    let mut b=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut b);
    assert!(matches!(b.shed(&[need]),Some(Plan::Start(Action::Stow{direction:Direction::Put,to:None,..},_))));drop(b);
    live(&c,&mut g,&id,1);
    assert!(!g.actors()[&id].lost,"cumulative unloading must reach water");
    assert!(g.metrics.stow>=2&&g.metrics.ingest>0);
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),before);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn a_starving_carrier_keeps_multiple_lots_when_full_unload_opens_no_route(){
    let (c,g,id,_,_)=two_heavy_lots(true,false,true);
    let mut b=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut b);
    let food=b.view.body.needs.iter().position(|n|n.lethal.is_some()&&n.overflow.is_none()
        &&!c.items.iter().any(|(name,it)|c.products.needs_vessel(name)&&it.supply[&b.view.body.species].get(&n.id).is_some_and(|&q|q>0))).unwrap();
    // 没有补得了末端储备的直接来源，全卸也不能凭空造出食物路线。
    let before=serde_json::to_vec(g.ledger()).unwrap();
    assert!(b.shed(&[food]).is_none());
    assert_eq!(serde_json::to_vec(g.ledger()).unwrap(),before);
}

#[test]
fn shed_accounts_for_multi_step_stow_time_and_protects_money(){
    let (c,g,id,need,_)=two_heavy_lots(true,false,false);
    let mut b=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut b);
    assert!(b.shed(&[need]).is_none(),"the complete unload prefix must fit the remaining lifetime");
    let (c,mut g,id,need,_)=two_heavy_lots(false,true,false);
    let mut b=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut b);
    let Some(Plan::Start(Action::Stow{key,..},_))=b.shed(&[need]) else{panic!("money fallback must open the route")};
    assert!(!c.items[&g.ledger().lot(&id,&key).unwrap().resource].medium,"non-money is always unloaded first");drop(b);
    live(&c,&mut g,&id,1);
    assert!(!g.actors()[&id].lost);
    g.verify_invariants(&c).unwrap();
    let (c,mut g,id,need,_)=two_heavy_lots(false,true,false);
    let sink=c.residents.keys().find(|other|**other!=id).unwrap().clone();
    let coins:Vec<_>=g.ledger().held(&id).filter(|(_,l)|l.place.is_none()&&c.items[&l.resource].medium&&l.qty>1)
        .map(|(key,l)|Leg{from:Source::Lot(id.clone(),key.clone()),resource:l.resource.clone(),qty:l.qty-1,to:Some((sink.clone(),None))}).collect();
    g.post(&c,&coins).unwrap();
    let mut b=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut b);
    let Some(Plan::Start(action@Action::Stow{..},dt))=b.shed(&[need]) else{panic!("non-money alone opens the route")};
    let Action::Stow{ref key,..}=action else{unreachable!()};
    assert!(!c.items[&g.ledger().lot(&id,key).unwrap().resource].medium);drop(b);
    let end=g.minute+dt;g.begin(&c,&id,action,end).unwrap();g.advance(&c,end,Some(id.as_str())).unwrap();
    assert!(g.ledger().carried(&id).any(|l|c.items[&l.resource].medium&&l.qty>0),"money remains in hand when non-money suffices");
    g.verify_invariants(&c).unwrap();
}

#[test]
fn storage_030c_releases_excess_gradually_while_preserving_the_food_buffer(){
    let c=county();
    let mut g=open(&c,c.residents.keys().next().unwrap());
    let (id,good)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id).ok()?;
        b.store_goods().iter().find(|(_,short)|*short>0).map(|&(good,_)|(id.clone(),good))
    }).expect("a household with an active local storage opportunity");
    let home=g.actors()[&id].home.clone().unwrap();
    if g.actors()[&id].site()!=&home{put(&c,&mut g,&id,&home);}g.public_facts(&c,&id,true);
    let b=g.projected(&c,&id).unwrap();
    let name=c.products.name(good).to_owned();
    let margins:Vec<_>=b.view.body.needs.iter().enumerate().filter_map(|(i,n)|{
        let p=ratio(*c.items[&name].supply[&b.view.body.species].get(&n.id)?,UNIT,n.reserve);
        (p>0&&b.daily(i)>0).then_some((i,p))
    }).collect();
    let safe=margins.iter().filter_map(|&(i,p)|b.buffer(i,p)).max().unwrap();
    let rich=margins.iter().map(|&(i,p)|i128::from(b.daily(i))*c.parameters.year_period.unwrap()/i128::from(p)/2).max().unwrap();
    let hand=b.spare(&name).min(safe);
    assert!(rich>safe&&safe>0&&hand>0);drop(b);
    let house=g.actors()[&id].body.household[0].clone();
    let sink=c.residents.keys().find(|other|**other!=id&&!g.actors()[&id].family.contains(&g.actors().id(other))).unwrap().clone();
    let owners:Vec<_>=g.actors()[&id].body.household.iter().cloned().chain(std::iter::once(id.clone())).collect();
    let remove:Vec<_>=owners.iter().flat_map(|owner|g.ledger().held(owner).map(move |(k,l)|(owner,k,l))).filter(|(_,_,l)|l.spendable
        &&margins.iter().any(|&(i,_)|c.items[&l.resource].supply[&g.actors()[&id].body.species]
            .get(&g.actors()[&id].body.needs[i].id).is_some_and(|&q|q>0)))
        .map(|(owner,k,l)|Leg{from:Source::Lot(owner.clone(),k.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((sink.clone(),None))}).collect();
    g.post(&c,&remove).unwrap();
    let mut remaining=rich+hand;
    let stores:std::collections::BTreeSet<_>=c.residents.keys().cloned().chain(c.residents.values().flat_map(|r|r.body.household.iter().cloned())).collect();
    let mut supplies=Vec::new();
    for owner in stores{for (key,l) in g.ledger().held(&owner).filter(|(_,l)|l.resource==name&&l.spendable){
        let qty=remaining.min(l.qty);remaining-=qty;
        if qty>0{supplies.push(Leg{from:Source::Lot(owner.clone(),key.clone()),resource:name.clone(),qty,to:Some((house.clone(),Some(home.clone())))});}
    }}
    assert_eq!(remaining,0,"real county food supplies for the pantry comparison");
    g.post(&c,&supplies).unwrap();
    let key=g.ledger().held(&house).find(|(_,l)|l.resource==name).unwrap().0.clone();
    g.post(&c,&[Leg{from:Source::Lot(house.clone(),key),resource:name.clone(),qty:hand,to:Some((id.clone(),None))}]).unwrap();
    let buyer=c.residents.keys().find_map(|buyer|{
        if *buyer==id{return None;}
        g.ledger().held(buyer).find(|(_,l)|l.place.is_none()&&l.spendable&&c.items[&l.resource].medium&&l.qty>0)
            .map(|(k,l)|(buyer.clone(),k.clone(),l.resource.clone()))
    }).unwrap();
    let market=c.geo.name(g.actors()[&id].recall.market.unwrap()).to_owned();
    put(&c,&mut g,&buyer.0,&market);
    let mut bid=Selection::default();bid.lot=Some((buyer.0.clone(),buyer.1));bid.targets.insert("want".into(),name.clone());
    bid.numbers.extend([("qty".into(),1),("wantQty".into(),hand as i64),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer.0,"offer.post",&bid).unwrap();
    put(&c,&mut g,&id,&market);g.public_facts(&c,&id,true);
    put(&c,&mut g,&id,&home);g.public_facts(&c,&id,true);
    let b=g.projected(&c,&id).unwrap();
    assert!(b.storing(good).is_some_and(|n|n>hand));
    let released=b.ready_to_sell(good);
    assert!(released>0&&released<b.surplus(&name),"surplus should be released continuously before the annual target: {released}");
    assert!(b.storage_sale(good)>=hand,"a full sales load remains available before the annual target");
    if let Some(Plan::Start(Action::Stow{key,direction:Direction::Put,..},_))=b.deliver(){
        assert_ne!(g.ledger().lot(&id,&key).unwrap().good,Some(good),"released sale cargo must not be immediately returned");
    }
    drop(b);
    let key=g.ledger().held(&house).find(|(_,l)|l.resource==name).unwrap().0.clone();
    g.post(&c,&[Leg{from:Source::Lot(house,key),resource:name.clone(),qty:rich-safe,to:Some((sink,None))}]).unwrap();
    g.public_facts(&c,&id,true);
    let b=g.projected(&c,&id).unwrap();
    assert!(b.storing(good).is_some_and(|n|n>hand));
    assert_eq!(b.ready_to_sell(good),0,"a pantry at the basic buffer must keep the entire incoming load");drop(b);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn critical_030c_earnings_fit_real_lifetime_and_yield_to_immediate_relief(){
    let mut c=county();let (id,well,_,thirst)=dweller(&c);
    let body=c.residents[&id].body.clone();
    let food=body.needs.iter().position(|n|n.overflow.is_some()&&c.items.iter().any(|(name,it)|!c.products.needs_vessel(name)
        &&it.supply[&body.species].get(&n.id).is_some_and(|&q|q>0))).unwrap();
    let reserve=body.needs.iter().position(|n|Some(&n.id)==body.needs[food].overflow.as_ref()).unwrap();
    level(&mut c,&id,food,UNIT);level(&mut c,&id,reserve,worst(&body,reserve));
    let mut g=open(&c,&id);
    let sink=c.residents.keys().find(|other|**other!=id&&!g.actors()[&id].family.contains(&g.actors().id(other))).unwrap().clone();
    let owners:Vec<_>=g.actors()[&id].body.household.iter().cloned().chain(std::iter::once(id.clone())).collect();
    let remove:Vec<_>=owners.iter().flat_map(|o|g.ledger().held(o).map(move |(k,l)|(o,k,l))).filter(|(_,_,l)|l.spendable&&
        c.items[&l.resource].supply[&body.species].get(&body.needs[food].id).is_some_and(|&q|q>0))
        .map(|(o,k,l)|Leg{from:Source::Lot(o.clone(),k.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((sink.clone(),None))}).collect();
    g.post(&c,&remove).unwrap();
    let market=c.geo.name(g.actors()[&id].recall.market.unwrap()).to_owned();put(&c,&mut g,&id,&market);
    let b=g.projected(&c,&id).unwrap();let life=b.view.body.lifetime(c.day,false).unwrap();
    assert!(critical(&b.view.body.needs[reserve])&&life>1);
    assert!(!b.affords(1),"ordinary travel retains its conservative safety line");
    assert!(b.earnings_safe(life-1),"a hungry worker may finish before the real lethal boundary");
    assert!(!b.earnings_safe(life),"completion exactly at the lethal boundary is too late");drop(b);
    // 同一个人眼前有井且正快渴死时，工作不能抢在喝水前面。
    level(&mut c,&id,thirst,worst(&body,thirst));
    let mut thirsty=open(&c,&id);thirsty.post(&c,&remove).unwrap();put(&c,&mut thirsty,&id,&well);
    assert!(!thirsty.projected(&c,&id).unwrap().earnings_safe(1));
    // 食物送到眼前也立即停止挣钱准备。
    let (key,resource)=g.ledger().held(&sink).find(|(_,l)|l.spendable&&c.items[&l.resource].supply[&body.species]
        .get(&body.needs[food].id).is_some_and(|&q|q>0)).map(|(k,l)|(k.clone(),l.resource.clone())).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(sink,key),resource,qty:1,to:Some((id.clone(),None))}]).unwrap();
    assert!(!g.projected(&c,&id).unwrap().earnings_safe(1));
}

fn native_material_source(c:&County,g:&Game,name:&str,qty:i128)->Option<Source>{
    let stock=c.residents.keys().chain(c.residents.values().flat_map(|r|&r.body.household)).find_map(|owner|
        g.ledger().held(owner).find(|(_,l)|l.spendable&&l.resource==name&&l.qty>=qty).map(|(k,_)|Source::Lot(owner.clone(),k.clone())));
    stock.or_else(||c.sources.iter().filter(|(place,_)|{
        let town=c.geo.town[c.geo.by_name[*place].0];
        town.is_some()&&c.residents.values().any(|r|r.home.as_ref().is_some_and(|h|c.geo.town[c.geo.by_name[h].0]==town))
    }).flat_map(|(_,rows)|rows).find(|s|s.product==name&&g.ledger().reserves()[&s.unit][&s.stock]>=qty)
        .map(|s|Source::Field(s.unit.clone(),s.stock.clone())))
}

#[test]
fn critical_030c_crafter_buys_real_materials_for_a_visible_paid_order(){
    let mut c=county();let initial=open(&c,c.residents.keys().next().unwrap());
    let (id,recipe,input,output)=c.residents.keys().find_map(|id|{
        initial.available_crafts(&c,id).into_iter().filter(|(_,r,skill)|*skill>=r.minimum).find_map(|(name,r,_)|{
            let groups:Vec<_>=r.inputs.iter().filter(|g|g.iter().all(|i|i.consumed)).collect();
            let usable=|it:&String,qty:i64|{
                let &good=c.products.physical.get(it)?;
                let name=c.products.name(good);
                let feeds=c.residents[id].body.needs.iter().any(|n|n.overflow.is_some()&&c.items[name].supply[&c.residents[id].body.species]
                    .get(&n.id).is_some_and(|&q|q>0));
                (!feeds&&native_material_source(&c,&initial,name,qty.into()).is_some()).then_some(good)
            };
            if groups.is_empty()||!groups.iter().all(|group|group.iter().any(|i|i.items.iter().any(|it|usable(it,i.qty).is_some()))){return None;}
            let good=groups.iter().flat_map(|group|group.iter()).find_map(|i|i.items.iter().find_map(|it|usable(it,i.qty))
                .filter(|g|c.products.solid[g.0]))?;
            let output=r.outputs.iter().find(|o|!c.products.nourishing[&c.residents[id].body.species][c.products.id[&o.resource].0])?;
            Some((id.clone(),name.to_owned(),c.products.name(good).to_owned(),output.resource.clone()))
        })
    }).expect("a skilled crafter whose nonfood materials exist in native stocks or natural sources");drop(initial);
    let body=c.residents[&id].body.clone();
    let food=body.needs.iter().position(|n|n.overflow.is_some()&&c.items.iter().any(|(name,it)|!c.products.needs_vessel(name)
        &&it.supply[&body.species].get(&n.id).is_some_and(|&q|q>0))).unwrap();
    let reserve=body.needs.iter().position(|n|Some(&n.id)==body.needs[food].overflow.as_ref()).unwrap();
    level(&mut c,&id,food,UNIT);level(&mut c,&id,reserve,worst(&body,reserve));
    let mut g=open(&c,&id);
    let coin=g.ledger().carried(&id).find(|l|c.items[&l.resource].medium).unwrap().resource.clone();
    let buyer=c.residents.keys().find(|other|**other!=id&&g.payment(other,&coin,4).is_some()).unwrap().clone();
    let seller=c.residents.keys().find(|other|**other!=id&&**other!=buyer&&g.actors()[*other].able(&c)).unwrap().clone();
    let owners:Vec<_>=g.actors()[&id].body.household.iter().cloned().chain(std::iter::once(id.clone())).collect();
    let remove:Vec<_>=owners.iter().flat_map(|o|g.ledger().held(o).map(move |(k,l)|(o,k,l))).filter(|(_,_,l)|l.spendable&&
        (l.resource==input||l.resource==output||c.items[&l.resource].supply[&body.species].get(&body.needs[food].id).is_some_and(|&q|q>0)))
        .map(|(o,k,l)|Leg{from:Source::Lot(o.clone(),k.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((seller.clone(),None))}).collect();
    g.post(&c,&remove).unwrap();
    let r=&c.recipes[&recipe];
    for group in r.inputs.iter().filter(|g|g.iter().all(|i|!i.consumed)){
        let tool=group.iter().find_map(|i|i.items.iter().find_map(|it|{
            let &good=c.products.physical.get(it)?;
            if g.projected(&c,&id).unwrap().spare(c.products.name(good))<i128::from(i.qty){return None;}
            c.residents.keys().chain(c.residents.values().flat_map(|r|&r.body.household)).find_map(|owner|g.ledger().held(owner).find(|(_,l)|l.spendable&&l.good==Some(good)&&l.qty>=i128::from(i.qty))
                .map(|(key,l)|Leg{from:Source::Lot(owner.clone(),key.clone()),resource:l.resource.clone(),qty:i128::from(i.qty),to:Some((id.clone(),None))}))
        }));
        if let Some(tool)=tool{g.post(&c,&[tool]).unwrap();}
    }
    let mut amount=0;
    for group in r.inputs.iter().filter(|group|group.iter().all(|i|i.consumed)){
        let (name,qty,source)=group.iter().find_map(|i|i.items.iter().find_map(|it|{
            let &good=c.products.physical.get(it)?;let name=c.products.name(good);
            if body.needs.iter().any(|n|n.overflow.is_some()&&c.items[name].supply[&body.species]
                .get(&n.id).is_some_and(|&q|q>0)){return None;}
            native_material_source(&c,&g,name,i.qty.into()).map(|source|(name.to_owned(),i.qty,source))
        })).unwrap();
        let to=if name==input{amount=qty;&seller}else{&id};
        g.post(&c,&[Leg{from:source,resource:name,qty:qty.into(),to:Some((to.clone(),None))}]).unwrap();
    }
    assert!(amount>0);
    let home=g.actors()[&id].home.clone().unwrap();if g.actors()[&id].site()!=&home{put(&c,&mut g,&id,&home);}g.public_facts(&c,&id,true);
    let market=c.geo.name(g.actors()[&id].recall.market.unwrap()).to_owned();
    for who in [&id,&buyer,&seller]{if g.actors()[who].site()!=&market{put(&c,&mut g,who,&market);}}
    let mut bid=Selection::default();bid.lot=Some((buyer.clone(),g.payment(&buyer,&coin,4).unwrap()));bid.targets.insert("want".into(),output.clone());
    bid.numbers.extend([("qty".into(),4),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer,"offer.post",&bid).unwrap();
    let mut ask=Selection::default();ask.lot=Some((seller.clone(),g.payment(&seller,&input,amount).unwrap()));ask.targets.insert("want".into(),coin.clone());
    ask.numbers.extend([("qty".into(),amount),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&seller,"offer.post",&ask).unwrap();
    let offer=g.posted(g.actors().id(&seller)).next().unwrap().id.clone();
    let mut b=g.projected(&c,&id).unwrap();
    let heard=g.order_update(&c,&id,&mut b).unwrap();drop(b);g.recall_mut(&id).orders=heard.1;
    let mut b=g.projected(&c,&id).unwrap();g.routes(&c,&id,&mut b);
    assert!(b.view.body.needs.iter().any(critical));
    assert!(b.materials().iter().any(|(good,n)|*good==c.products.id[&input]&&*n>0),"critical hunger must not suppress a timely paid material requirement");
    assert!(matches!(b.buy(&[],false),Some(Plan::Negotiate("offer.accept",ref s)) if s.targets.get("offer")==Some(&offer)),"buy the real input before working");
    drop(b);
    let mut accept=Selection::default();accept.targets.insert("offer".into(),offer);g.trade(&c,&id,"offer.accept",&accept).unwrap();
    let b=g.projected(&c,&id).unwrap();assert!(b.earnings_safe(r.minutes));
    g.verify_invariants(&c).unwrap();
}
