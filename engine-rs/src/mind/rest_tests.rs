use super::*;
use crate::{body::Body,day0::Day0};
use std::path::Path;

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    // 各例只留要考的那几项亏空。
    for r in c.residents.values_mut(){for n in &mut r.body.needs{n.severity=0;}}
    c
}
// 只有当事人占席位，其余居民照常自主过活。
fn open(c:&County,id:&str)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,std::collections::BTreeSet::from([id.to_owned()])).unwrap();
    g
}
fn level(c:&mut County,id:&str,need:usize,severity:i64){
    c.residents.get_mut(id).unwrap().body.needs[need].severity=severity;
}
fn put(c:&County,g:&mut Game,id:&str,place:&str)->i64{
    let a=&g.actors()[id];
    let (dt,landing)=c.walk(a.site(),a.pos(),place,g.minute,a.body.speed).unwrap();
    g.land(c,id,place.into(),landing,None);
    dt
}
fn act(c:&County,g:&mut Game,id:&str,a:Action,dt:i64){
    let end=g.minute+dt;
    g.begin(c,id,a,end).unwrap();
    g.advance(c,end,Some(id)).unwrap();
}
fn choose(c:&County,g:&Game,id:&str)->Plan{
    let mut b=g.projected(c,id).unwrap();
    b.choose_plan(&mut work::Intent::default(),None).unwrap().unwrap()
}
// 照真实的醒来、盘算、做事一路过下去。
fn live(c:&County,g:&mut Game,id:&str,days:i64){
    let end=g.minute+days*c.day;
    while g.minute<end&&!g.actors()[id].lost{
        if !g.actors()[id].busy(){g.decide(c,id).unwrap();}
        let a=&g.actors()[id];
        let next=a.activity().as_ref().map(|x|x.due).or(a.alarm_time()).unwrap_or(end).clamp(g.minute+1,end);
        g.advance(c,next,Some(id)).unwrap();
    }
}
fn twin(c:&County,g:&Game)->Game{
    let mut out:Game=serde_json::from_value(serde_json::to_value(g).unwrap()).unwrap();
    out.restore_indexes(c).unwrap();
    out
}
fn after(b:&Body,minutes:i64,day:i64,asleep:bool)->Body{
    let mut b=b.clone();
    b.settle(minutes,day,asleep);
    b
}
fn tired(b:&Body)->usize{b.needs.iter().position(|n|n.asleep<0).unwrap()}
// 镇上能当场喝的水井，以及它解的那种需要。
fn wells(c:&County,species:&str)->Vec<(String,String,usize)>{
    let r=c.residents.values().find(|r|r.body.species==species).unwrap();
    c.sources.iter().filter_map(|(place,rows)|{
        let row=rows.iter().find(|s|s.facility&&c.products.needs_vessel(&s.product))?;
        let need=r.body.needs.iter().position(|n|c.items[&row.product].supply[species].get(&n.id).is_some_and(|&q|q>0))?;
        Some((place.clone(),row.product.clone(),need))
    }).collect()
}

// 饿久了背力减弱的人攒了几只空坛罐，来到井边。全装满会超过两倍背力，一步也挪不动。
fn carrier()->(County,Game,String,String,usize){
    let mut c=county();
    for r in c.residents.values_mut(){
        for n in r.body.needs.iter_mut().filter(|n|n.lethal.is_some()&&n.awake==0){n.severity=n.marks[0];}
    }
    let g=open(&c,c.residents.keys().next().unwrap());
    let id=c.residents.keys().filter(|id|c.residents[*id].home.is_some()&&g.actors()[*id].able(&c))
        .min_by_key(|id|g.projected(&c,id).unwrap().view.motion.capacity).unwrap().clone();
    let town=&c.places[c.residents[&id].home.as_ref().unwrap()].town;
    let (place,product,need)=wells(&c,&c.residents[&id].body.species).into_iter().find(|(p,..)|c.places[p].town==*town).unwrap();
    let feel=c.residents[&id].body.needs[need].feel.unwrap();
    level(&mut c,&id,need,feel);
    let mut g=open(&c,&id);
    let (limit,mut mass)={let b=g.projected(&c,&id).unwrap();(2*i128::from(b.view.motion.capacity),b.carried_mass())};
    // 坛罐取自县里各家真有的空器皿，整件过到本人手上。
    let pots=c.residents.keys().flat_map(|h|g.ledger().held(h).map(move |(k,l)|(h,k,l))).filter(|(h,k,l)|l.place.is_some()&&l.spendable&&
        vessel::holds(&c.items[&l.resource],&product)>0&&g.ledger().contents(&c,h,k,1).unwrap().is_empty())
        .map(|(h,k,l)|(h.clone(),k.clone(),l.resource.clone())).collect::<Vec<_>>();
    for (owner,key,resource) in pots{
        if mass>limit{break;}
        mass+=i128::from(c.items[&resource].mass)+vessel::holds(&c.items[&resource],&product)*i128::from(c.items[&product].mass);
        g.post(&c,&[crate::ledger::Leg{from:Source::Lot(owner,key),resource,qty:1,to:Some((id.clone(),None))}]).unwrap();
    }
    assert!(mass>limit);
    put(&c,&mut g,&id,&place);
    (c,g,id,product,need)
}

#[test]
fn water_drawn_stays_within_what_the_carrier_can_walk_with(){
    let (c,mut g,id,product,_)=carrier();
    let (action,time)={
        let b=g.projected(&c,&id).unwrap();
        let pace=|q:i64|i128::from(b.view.motion.speed(&c.parameters.speed,c.scale,
            b.carried_mass()+i128::from(q)*i128::from(c.items[&product].mass)));
        let full=b.harvest().unwrap().iter().find(|r|r.2==product).unwrap().3;
        assert_eq!(pace(full),0,"the filled pots must pin the carrier down");
        let (draw,time,_,qty)=b.draws().unwrap().find(|r|r.2==product).unwrap();
        assert_eq!(draw.asked,qty);
        assert!(qty>0&&pace(qty)>0);
        // 走同一段路，单位时间送到的水不会比别的装法少。步速按定点取整，容千分之一。
        for q in (0..=full).step_by(7){assert!(i128::from(q)*pace(q)*999<=i128::from(qty)*pace(qty)*1000,"{q} beats {qty}");}
        (Action::from(draw),time)
    };
    act(&c,&mut g,&id,action,time);
    let b=g.projected(&c,&id).unwrap();
    assert!(b.view.motion.speed(&c.parameters.speed,c.scale,g.ledger().mass(&c,&id))>0);
    drop(b);
    live(&c,&mut g,&id,8);
    assert!(!g.actors()[&id].lost,"died beside the well");
    g.verify_invariants(&c).unwrap();
}

#[test]
fn nobody_sets_out_on_a_road_they_cannot_survive(){
    let (c,mut g,id,product,_)=carrier();
    // 真的装到只剩一点点步速，再看哪里还算去处。
    let (action,time)={
        let b=g.projected(&c,&id).unwrap();
        let &(mut draw,_,_,full)=b.harvest().unwrap().iter().find(|r|r.2==product).unwrap();
        let mass=i128::from(c.items[&product].mass);
        draw.asked=(1..=full).rev().find(|&q|b.view.motion.speed(&c.parameters.speed,c.scale,b.carried_mass()+i128::from(q)*mass)>0).unwrap();
        let rate=c.parameters.methods[draw.method].rate;
        (Action::from(draw),ceiling(i128::from(draw.asked)*mass,rate))
    };
    act(&c,&mut g,&id,action,time);
    let mut b=g.projected(&c,&id).unwrap();
    g.routes(&c,&id,&mut b);
    let home=b.residence.unwrap();
    let a=&g.actors()[&id];
    let (far,_)=c.walk(a.site(),a.pos(),home,g.minute,b.view.speed).unwrap();
    assert!(after(&b.view.body,far,c.day,false).fatal(),"home must be out of reach at this pace: {far}");
    assert!(b.trips.iter().all(|t|!after(&b.view.body,t.minutes,c.day,false).fatal()));
    assert!(b.trips.iter().all(|t|t.place!=home));
    drop(b);
    live(&c,&mut g,&id,8);
    assert!(!g.actors()[&id].lost,"walked to death with water in hand");
    g.verify_invariants(&c).unwrap();
}

#[test]
fn a_full_stomach_does_not_sleep_through_lethal_thirst(){
    let mut c=county();
    let id=c.residents.keys().next().unwrap().clone();
    let (place,product,need)=wells(&c,&c.residents[&id].body.species).into_iter()
        .find(|(p,..)|c.places[p].town==c.places[c.residents[&id].home.as_ref().unwrap()].town).unwrap();
    let body=&c.residents[&id].body;
    let (rest,end)=(tired(body),body.needs[need].lethal.unwrap());
    let worst=body.needs[need].marks.iter().copied().filter(|&m|m<end).next_back().unwrap();
    let empty=body.needs.iter().position(|n|n.overflow.is_some()).unwrap();
    // 人又困又饿又渴。身体剩下的警戒线只有渴死那一条。
    level(&mut c,&id,rest,UNIT);
    level(&mut c,&id,empty,UNIT);
    level(&mut c,&id,need,worst+(end-worst)*9/10);
    let mut g=open(&c,&id);
    put(&c,&mut g,&id,&place);
    // 先一口气喝满肚子。还缺着水，可胃里暂时装不下了。
    let (from,qty,time)={
        let b=g.projected(&c,&id).unwrap();
        let s=b.view.here.iter().find(|s|s.row.facility&&s.row.product==product).unwrap();
        let (qty,time,_)=b.portion(need,&c.items[&product],s.available).unwrap();
        (Source::Field(s.row.unit.clone(),s.row.stock.clone()),qty,time)
    };
    act(&c,&mut g,&id,Action::Ingest{from,resource:product.clone(),qty},time);
    let (whole,plan)={
        let b=g.projected(&c,&id).unwrap();
        assert!(b.portion(need,&c.items[&product],1).is_none(),"no room for another drop");
        let whole=b.view.body.sleep(c.day).unwrap();
        (whole,b.doze(Plan::Start(Action::Sleep,whole)))
    };
    // 照原定时长一觉睡下去真的会死。
    let mut out=twin(&c,&g);
    let end=out.minute+whole;
    out.begin(&c,&id,Action::Sleep,end).unwrap();
    out.advance(&c,end+1,Some(&id)).unwrap();
    assert!(out.actors()[&id].lost,"an unbroken sleep must be lethal here");
    let Plan::Start(rest@Action::Sleep,dt)=plan else{panic!("still a sleep")};
    assert!(0<dt&&dt<whole);
    act(&c,&mut g,&id,rest,dt);
    live(&c,&mut g,&id,3);
    assert!(!g.actors()[&id].lost,"slept to death beside the well");
    g.verify_invariants(&c).unwrap();
}

// 一个人困了却在井边，家里有柴或没柴。
fn sleepy(comfort:i64,wood:bool,abroad:bool)->(County,Game,String,String,i64){
    let mut c=county();
    let g=open(&c,c.residents.keys().next().unwrap());
    let (id,place)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id).ok()?;
        if b.residence!=Some(b.view.site){return None;}
        let town=c.places[b.view.site].town.as_ref();
        let (place,..)=wells(&c,&b.view.body.species).into_iter().find(|(p,..)|(c.places[p].town.as_ref()!=town)==abroad)?;
        Some((id.clone(),place))
    }).unwrap();
    let rest=tired(&c.residents[&id].body);
    let n=&c.residents[&id].body.needs[rest];
    let severity=n.marks.iter().copied().chain(n.feel).filter(|&m|m<UNIT).max().unwrap()+UNIT/20;
    level(&mut c,&id,rest,severity);
    c.usage.home.comfort=comfort;
    let home=c.residents[&id].home.clone().unwrap();
    let mut g=open(&c,&id);
    if wood{
        // 从真实林地取够烧两晚的柴堆在家里，再在家待一会儿，亲眼看见。
        let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
        let owner=c.residents[&id].body.household.first().unwrap_or(&id).clone();
        let qty=2*c.day/c.usage.home.minutes(&c,&src.product).unwrap()+1;
        g.post(&c,&[crate::ledger::Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),
            qty:qty.into(),to:Some((owner,Some(home.clone())))}]).unwrap();
    }
    act(&c,&mut g,&id,Action::Wait,1);
    let away=put(&c,&mut g,&id,&place);
    (c,g,id,home,away)
}
// 沿溢出链合计实际欠下的能量。
fn debt(c:&County,g:&Game,id:&str)->i128{
    let b=g.projected(c,id).unwrap();
    let needs=&b.view.body.needs;
    let mut link=Some(&c.usage.home.energy_need);
    let mut sum=0;
    while let Some(n)=link.and_then(|k|needs.iter().find(|n|n.id==*k)){
        sum+=i128::from(n.severity)*i128::from(n.reserve)/i128::from(UNIT);
        link=n.overflow.as_ref();
    }
    sum
}

#[test]
fn a_cold_night_near_home_ends_at_the_hearth(){
    let (c,mut g,id,home,_)=sleepy(UNIT,true,false);
    let Plan::Start(go@Action::Walk{..},walk)=choose(&c,&g,&id) else{panic!("a warmer bed is a short walk away")};
    assert!(matches!(&go,Action::Walk{place,..} if *place==home));
    // 两种睡法都真的睡一遍，回家确实少欠能量。
    let mut out=twin(&c,&g);
    let nap=out.projected(&c,&id).unwrap().view.body.sleep(c.day).unwrap();
    act(&c,&mut out,&id,Action::Sleep,nap);
    act(&c,&mut g,&id,go,walk);
    // 到家就睡，不再折返。
    let Plan::Start(Action::Sleep,nap)=choose(&c,&g,&id) else{panic!("home at last")};
    act(&c,&mut g,&id,Action::Sleep,nap);
    let (inside,outside)=(debt(&c,&g,&id),debt(&c,&out,&id));
    println!("BED walk={walk} home={inside} outside={outside}");
    assert!(inside<outside);
}

#[test]
fn no_one_walks_home_for_warmth_that_is_not_there(){
    for (comfort,wood,abroad) in [(1,true,false),(UNIT,false,false),(UNIT,true,true)]{
        let (c,g,id,home,away)=sleepy(comfort,wood,abroad);
        let mut b=g.projected(&c,&id).unwrap();
        g.routes(&c,&id,&mut b);
        assert!(b.trips.iter().any(|t|t.place==home),"home stays reachable");
        assert!(matches!(choose(&c,&g,&id),Plan::Start(Action::Sleep,_)),"comfort={comfort} wood={wood} away={away}");
    }
}
