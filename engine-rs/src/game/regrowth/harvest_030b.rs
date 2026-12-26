//! FIX-030B：远方生长不改主观信息；亲见熟田后能否一趟趟收回家仓。
use super::*;
use crate::{day0::Day0,index::{Site,Tap}};
use std::{collections::BTreeSet,path::Path};

// 挑一块有本地居民的作物田，只把它的开局进度改到再长一天就熟。其余全照开局数据。
fn ripening()->(County,String,Site){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let start=c.at/c.day;
    let town_of=|c:&County,place:&str|c.geo.by_name.get(place).and_then(|s|c.geo.town[s.0]);
    let (unit,town)=c.regrowth.plots.iter().filter(|(_,p)|p.crop.is_some()&&p.cap>0).find_map(|(u,_)|{
        let town=town_of(&c,u)?;
        c.residents.values().any(|r|r.home.as_deref().and_then(|h|town_of(&c,h))==Some(town)).then(||(u.clone(),town))
    }).unwrap();
    let today=c.regrowth.plots[&unit].daily[c.season(&unit,start).unwrap().0];
    let p=c.regrowth.plots.get_mut(&unit).unwrap();
    let k=p.crop.as_ref().unwrap();
    assert!(today>=k.floor&&today<k.ripe);
    p.initial=Progress::Crop{stage:Stage::Growing,milli:k.ripe-today};
    (c,unit,town)
}
fn taps(c:&County,unit:&str)->Vec<Tap>{
    c.geo.sources.iter().enumerate().filter(|(_,(_,row))|row.unit==unit).map(|(k,_)|Tap(k)).collect()
}
fn home_town(c:&County,g:&Game,i:crate::index::Person)->Option<Site>{
    g.actors[i].home.as_ref().and_then(|h|c.geo.by_name.get(h)).and_then(|s|c.geo.town[s.0])
}

// 对照场景只改变身体当前缺口；货物始终取自真实成熟地块并经账本移交。
fn storage_scene()->(County,Game,String,Site,String){
    let (c,unit,town)=ripening();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    g.minute=(g.minute/c.day+1)*c.day;
    g.grow_fields(&c).unwrap();
    for i in g.actors.ids().collect::<Vec<_>>(){
        g.actors[i].project_body(&c,g.minute,false,true);
        for n in &mut g.actors[i].body.needs{n.severity=0;}
    }
    let point=c.geo.source(taps(&c,&unit)[0]).0.to_owned();
    assert!(c.parameters.market.hours(g.minute,c.day).1.is_none());
    assert!(c.parameters.market.hours(g.minute,c.day).0-g.minute>=c.day);
    (c,g,unit,town,point)
}

fn visit(c:&County,g:&mut Game,id:&str,place:&str){
    let a=&g.actors[id];
    let (_,landing)=c.walk(a.site(),a.pos(),place,g.minute,a.body.speed).unwrap();
    g.land(c,id,place.to_owned(),landing,None);
    g.public_facts(c,id,true);
}

#[test]
fn comfortable_storage_decisions_cannot_read_remote_crop_balances(){
    let (c,mut full,unit,town,point)=storage_scene();
    let stock=c.regrowth.plots[&unit].stock.clone();
    let id=full.actors.ids().find(|&i|home_town(&c,&full,i)==Some(town)&&full.actors[i].able(&c)
        &&full.actors[i].recall.buffer.is_some()&&full.actors[i].recall.wants.iter().all(|(g,_)|!c.products.fuel[g.0]))
        .map(|i|full.actors.name(i).to_owned()).expect("healthy local household without a fuel errand");
    full.resume_resident(&id,c.residents[&id].since,&c.parameters.seat);
    let home=full.actors[&id].home.clone().unwrap();
    visit(&c,&mut full,&id,&point);
    visit(&c,&mut full,&id,&home);
    // 本人刚见过熟田，回家后远田被取空。两世界保留相同的正见闻，
    // 不拨快时钟，保证身体、地块日序和调度仍处在同一个有效时刻。
    let i=full.actors.id(&id);
    assert!(full.actors[&id].body.needs.iter().all(|n|n.severity==0));
    assert!(full.actors[&id].recall.job.is_none()&&full.actors[&id].recall.orders.is_empty());
    assert!(!taps(&c,&unit).iter().any(|tap|c.geo.nearby[full.actors[&id].location().0].contains(tap)));
    let mut empty:Game=serde_json::from_slice(&serde_json::to_vec(&full).unwrap()).unwrap();
    empty.restore_indexes(&c).unwrap();
    let amount=empty.ledger.reserves()[&unit][&stock];
    let product=c.geo.stock_source(&unit,&stock).unwrap().product.clone();
    let elsewhere=c.residents.keys().find(|&other|other!=&id&&!full.actors[i].family.contains(&full.actors.id(other))).unwrap().clone();
    empty.post(&c,&[crate::ledger::Leg{from:crate::ledger::Source::Field(unit.clone(),stock.clone()),
        resource:product,qty:amount,to:Some((elsewhere,None))}]).unwrap();
    assert!(full.ledger.reserves()[&unit][&stock]>0);
    assert_eq!(empty.ledger.reserves()[&unit][&stock],0);
    full.verify_invariants(&c).unwrap();empty.verify_invariants(&c).unwrap();
    assert_eq!(serde_json::to_vec(&full.actors[&id]).unwrap(),serde_json::to_vec(&empty.actors[&id]).unwrap());
    for game in [&mut full,&mut empty]{
        game.cancel_wake(i);
        game.decide(&c,id.as_str()).unwrap();
    }
    let a=&full.actors[&id];
    assert!(matches!(a.activity().as_ref().map(|a|&a.action),Some(crate::game::Action::Walk{place,..}) if place==&point),
        "a comfortable resident with no job or fuel errand must enter the storage trip: {}",serde_json::to_string(a.activity()).unwrap());
    assert_eq!(serde_json::to_vec(a).unwrap(),serde_json::to_vec(&empty.actors[&id]).unwrap(),"remote crop balance changed a storage decision or memory");
    println!("A6-STORAGE actor={id} comfortable=true market=false storage_trip={point} remote_full={amount} remote_empty=0 actor_and_memory_bytes_equal=true");
}

#[test]
fn a_nearly_stocked_household_finishes_its_load_and_stows_without_micro_harvesting(){
    use crate::{body::{ratio,UNIT},ledger::{Leg,Source}};
    let (c,mut g,unit,town,point)=storage_scene();
    let product=c.geo.stock_source(&unit,&c.regrowth.plots[&unit].stock).unwrap().product.clone();
    let good=c.products.id[&product];
    let id=g.actors.ids().find(|&i|home_town(&c,&g,i)==Some(town)&&g.actors[i].able(&c)&&g.actors[i].family.len()>1
        &&g.actors[i].recall.buffer.is_some()&&g.actors[i].recall.wants.iter().all(|(g,_)|!c.products.fuel[g.0]))
        .map(|i|g.actors.name(i).to_owned()).expect("healthy local resident with family consumption");
    let home=g.actors[&id].home.clone().unwrap();
    visit(&c,&mut g,&id,&home);
    let (missing,daily,load)={
        let v=g.local_goods(&c,id.as_str());
        let kin=g.household(&c,id.as_str());
        let mut inventory=Vec::new();
        v.inventory(&c,&kin,|g,q|inventory.push((g,q)));
        let period=(c.parameters.year["num"].as_i64().unwrap()-1)/c.parameters.year["den"].as_i64().unwrap()+1;
        let gaps:Vec<_>=v.body.needs.iter().enumerate().filter_map(|(i,n)|{
            let piece=ratio(*c.items[&product].supply[&v.body.species].get(&n.id)?,UNIT,n.reserve);
            if piece<=0{return None;}
            let daily=n.awake+kin.iter().map(|k|ratio(k.courses[i].daily(),UNIT,n.reserve)).sum::<i64>();
            let worth=|k:crate::index::Good,q:i128|c.items.at(k.0).supply[&v.body.species].get(&n.id)
                .map_or(0,|&p|i128::from(ratio(p,UNIT,n.reserve))*q);
            let held=inventory.iter().map(|&(k,q)|worth(k,q)).sum::<i128>()
                -kin.iter().flat_map(|k|&k.carried).map(|&(k,q)|worth(k,q)).sum::<i128>();
            Some(((i128::from(daily)*i128::from(period)-held+i128::from(piece)-1)/i128::from(piece),
                (i128::from(daily)+i128::from(piece)-1)/i128::from(piece)))
        }).collect();
        let (missing,daily)=*gaps.iter().max_by_key(|r|r.0).unwrap();
        let load=v.motion.unslowed(&c.parameters.speed,c.scale,g.ledger.mass(&c,&id),c.items[&product].mass,i64::MAX.into());
        (missing,daily,load)
    };
    assert!(load>2&&missing>load);
    let hand=load/2;
    let house=g.actors[&id].body.household[0].clone();
    let stock=c.regrowth.plots[&unit].stock.clone();
    g.post(&c,&[Leg{from:Source::Field(unit.clone(),stock.clone()),resource:product.clone(),qty:missing-hand,to:Some((house.clone(),Some(home.clone())))},
        Leg{from:Source::Field(unit.clone(),stock),resource:product.clone(),qty:hand,to:Some((id.clone(),None))}]).unwrap();
    visit(&c,&mut g,&id,&home);
    visit(&c,&mut g,&id,&point);
    let before=g.ledger.held(&house).filter(|(_,l)|l.good==Some(good)).map(|(_,l)|l.qty).sum::<i128>();
    let start=g.minute;
    g.advance(&c,start+1,Some(id.as_str())).unwrap();
    g.resume_resident(&id,c.residents[&id].since,&c.parameters.seat);
    g.decide(&c,id.as_str()).unwrap();
    let mut consecutive=0;
    let mut work_seen=None;
    let mut deposits=0i128;
    let end=start+c.day/4;
    while g.minute<end{
        if let Some(a)=g.actors[&id].activity().as_ref().filter(|a|work_seen!=Some(a.started)){
            work_seen=Some(a.started);
            if let crate::game::Action::Work{point:p,asked,..}=&a.action{
                let micro=p==&point&&i128::from(*asked)*i128::from(c.day)<=daily*i128::from(a.due-a.started);
                if micro{consecutive+=1;}else{consecutive=0;}
                assert!(consecutive<2,"consecutive household-consumption-sized harvests at {}: asked={asked}",g.minute);
            }else{consecutive=0;}
        }
        let moves=g.metrics.moves.len();
        g.advance(&c,g.minute+1,None).unwrap();
        for (actor,resource,qty,put,_) in &g.metrics.moves[moves..]{
            if actor==&id&&resource==&product&&*put&&g.actors[&id].site()==&home{deposits+=qty;}
        }
    }
    assert!(deposits>=hand,"the carried crop never reached its household: {deposits} of {hand}");
    let after=g.ledger.held(&house).filter(|(_,l)|l.good==Some(good)).map(|(_,l)|l.qty).sum::<i128>();
    println!("B1-TRIP actor={id} minutes={} one_load={load} carried={hand} deposited={deposits} pantry_before={before} pantry_after={after} consecutive_micro_harvests={consecutive}",end-start);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn estate_diagnostics_stay_local_when_a_relative_is_away(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (victim,peer)=g.actors.ids().find_map(|i|g.actors[i].family.iter().copied()
        .find(|&peer|peer!=i&&g.ledger.carried(g.actors.name(peer)).next().is_some()).map(|peer|(i,peer)))
        .expect("real household with a relative carrying goods");
    let here=g.actors[victim].location();
    let cluster=c.clusters.of(here);
    let elsewhere=c.geo.names.iter().map(|n|c.geo.by_name[n]).find(|&site|c.clusters.of(site)!=cluster).unwrap();
    let place=c.geo.name(elsewhere).to_owned();
    let name=g.actors.name(peer).to_owned();
    let a=&g.actors[peer];
    let (_,landing)=c.walk(a.site(),a.pos(),&place,g.minute,a.body.speed).unwrap();
    g.land(&c,name.as_str(),place,landing,None);
    assert_ne!(c.clusters.of(g.actors[peer].location()),cluster);
    let before=g.blocks(&c).unwrap();
    let id=g.actors.name(victim).to_owned();
    // 与死亡结算外壳相同的分量视野。离场亲属的随身库存不在这份视野内。
    g.confine(Some(c.clusters.mask(cluster)));
    assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(||g.ledger.held(&name).count())).is_err(),
        "the away relative's whole account must remain inaccessible");
    g.trace_estate(&c,&id);
    g.confine(None);
    assert_eq!(g.blocks(&c).unwrap(),before,"diagnostics cannot change the world");
    g.verify_invariants(&c).unwrap();
    println!("ESTATE-LOCAL actor={id} away={name} state_unchanged=true");
}

#[test]
fn remote_ripening_cannot_change_memories_or_next_decisions(){
    let (c,unit,town)=ripening();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let stock=c.regrowth.plots[&unit].stock.clone();
    assert_eq!(g.ledger.reserves()[&unit][&stock],0,"crop field starts empty");
    let ids:Vec<_>=g.actors.ids().filter(|&i|g.actors[i].autonomous.is_some()&&g.actors[i].able(&c)).collect();
    let present=*ids.iter().find(|&&i|home_town(&c,&g,i)==Some(town)&&c.geo.town[g.actors[i].location().0]==Some(town)).unwrap();
    let away=*ids.iter().find(|&&i|i!=present&&home_town(&c,&g,i)==Some(town)).unwrap();
    let outsider=*ids.iter().find(|&&i|home_town(&c,&g,i).is_some_and(|t|t!=town)).unwrap();
    let taps=taps(&c,&unit);
    let point=c.geo.source(taps[0]).0.to_owned();
    let home=g.actors[present].home.clone().unwrap();
    let elsewhere=g.actors[outsider].home.clone().unwrap();
    for (i,destination) in [(present,home),(away,elsewhere.clone()),(outsider,elsewhere)]{
        let name=g.actors.name(i).to_owned();
        // 真正到场见过空田，再分别回本村屋内、外村。全程走正常观察入口。
        for destination in [&point,&destination]{
            let a=&g.actors[i];
            let (_,landing)=c.walk(a.site(),a.pos(),destination,g.minute,a.body.speed).unwrap();
            g.land(&c,name.as_str(),destination.clone(),landing,None);
            g.public_facts(&c,name.as_str(),true);
        }
        assert!(taps.iter().all(|tap|!c.geo.nearby[g.actors[i].location().0].contains(tap)));
        for &tap in &taps{assert_eq!(g.actors[i].recall.draw(tap,&c.parameters,g.minute),Some(0));}
    }
    assert_ne!(c.geo.town[g.actors[away].location().0],Some(town));
    let mut empty:Game=serde_json::from_slice(&serde_json::to_vec(&g).unwrap()).unwrap();
    empty.restore_indexes(&c).unwrap();
    // 唯一干预是远方积温：对照田今天仍未熟。居民的状态、所知历法与时间完全相同。
    *empty.field_mut(&unit).unwrap()=Progress::Crop{stage:Stage::Growing,milli:0};
    let before=serde_json::to_value(&g.actors[present].recall.stock).unwrap();
    g.minute=(g.minute/c.day+1)*c.day;
    empty.minute=g.minute;
    g.grow_fields(&c).unwrap();
    empty.grow_fields(&c).unwrap();
    let ripe=g.ledger.reserves()[&unit][&stock];
    assert!(ripe>0,"field did not ripen");
    assert_eq!(empty.ledger.reserves()[&unit][&stock],0);
    assert_eq!(serde_json::to_value(&g.actors[present].recall.stock).unwrap(),before);
    for age in [0,c.parameters.stability+1]{
        for i in [present,away,outsider]{
            let copy=|source:&Game|{
                let mut game:Game=serde_json::from_slice(&serde_json::to_vec(source).unwrap()).unwrap();
                game.restore_indexes(&c).unwrap();game.minute+=age;game
            };
            let (mut full,mut zero)=(copy(&g),copy(&empty));
            if age>0{
                full.actors[i].expire_memories(&c.parameters,full.minute);
                zero.actors[i].expire_memories(&c.parameters,zero.minute);
            }
            let name=g.actors.name(i).to_owned();
            // 去掉开局已到期的唤醒，使 Idle 的下一次唤醒也由这次真实自主决定写出。
            full.cancel_wake(i);zero.cancel_wake(i);
            assert_eq!(serde_json::to_value(&full.actors[i].recall.stock).unwrap(),serde_json::to_value(&zero.actors[i].recall.stock).unwrap());
            full.decide(&c,name.as_str()).unwrap();zero.decide(&c,name.as_str()).unwrap();
            // 整个人物逐字段一致，含行动、到期时刻、唤醒和全部 recall，不能只比较动作种类。
            assert_eq!(serde_json::to_value(&full.actors[i]).unwrap(),serde_json::to_value(&zero.actors[i]).unwrap(),"age={age} actor={name}");
            println!("A6-ISOLATED age={age} actor={name} whole_actor_equal=true");
        }
    }
    for game in [&mut g,&mut empty]{
        let name=game.actors.name(present).to_owned();
        let a=&game.actors[present];
        let (_,landing)=c.walk(a.site(),a.pos(),&point,game.minute,a.body.speed).unwrap();
        game.land(&c,name.as_str(),point.clone(),landing,None);
        game.public_facts(&c,name.as_str(),true);
    }
    assert_eq!(g.actors[present].recall.draw(taps[0],&c.parameters,g.minute),Some(ripe));
    assert_eq!(empty.actors[present].recall.draw(taps[0],&c.parameters,empty.minute),Some(0));
}

// 成熟当天本村人自主过半天，从这块田收进各家仓的量远超任何一人一趟不减速能背的量。
#[test]
fn villagers_keep_carrying_a_ripe_crop_home_well_past_one_load(){
    let (c,unit,town)=ripening();
    let mut g=Game::new(&c);
    // 席位给一位外村人，本村人全部自主。
    let seat=c.residents.iter().find(|(_,r)|r.home.as_deref().and_then(|h|c.geo.by_name.get(h)).and_then(|s|c.geo.town[s.0])!=Some(town))
        .map(|(id,_)|id.clone()).unwrap();
    g.resident_start(&c,BTreeSet::from([seat])).unwrap();
    let stock=c.regrowth.plots[&unit].stock.clone();
    let product=c.geo.stock_source(&unit,&stock).unwrap().product.clone();
    let houses:BTreeSet<String>=g.actors.ids().filter(|&i|home_town(&c,&g,i)==Some(town))
        .flat_map(|i|g.actors[i].body.household.clone()).collect();
    let stored=|g:&Game|houses.iter().flat_map(|h|g.ledger.held(h)).filter(|(_,l)|l.resource==product).map(|(_,l)|l.qty).sum::<i128>();
    let boundary=(g.minute/c.day+1)*c.day;
    g.advance(&c,boundary,None).unwrap();
    let ripe=g.ledger.reserves()[&unit][&stock];
    assert!(ripe>0,"field did not ripen");
    // 正面用例明确给在场目击者；远方成熟本身不再通知全村。
    let point=c.geo.source(taps(&c,&unit)[0]).0.to_owned();
    let witnesses:Vec<_>=g.actors.ids().filter(|&i|home_town(&c,&g,i)==Some(town)&&g.actors[i].able(&c)&&!g.committed(&c,i)).collect();
    for i in witnesses{
        let name=g.actors.name(i).to_owned();
        g.interrupt(&c,name.as_str()).unwrap();
        let a=&g.actors[i];
        let (_,landing)=c.walk(a.site(),a.pos(),&point,g.minute,a.body.speed).unwrap();
        g.land(&c,name.as_str(),point.clone(),landing,None);
        g.public_facts(&c,name.as_str(),true);
        assert_eq!(g.actors[i].recall.draw(taps(&c,&unit)[0],&c.parameters,g.minute),Some(ripe));
        g.decide(&c,name.as_str()).unwrap();
    }
    let before=stored(&g);
    g.advance(&c,boundary+c.day/2,None).unwrap();
    let taken=ripe-g.ledger.reserves()[&unit][&stock];
    let gained=stored(&g)-before;
    let mass=c.items[&product].mass;
    let load=g.actors.ids().filter(|&i|home_town(&c,&g,i)==Some(town)).map(|i|{
        let a=&g.actors[i];
        a.motion(&c,&a.body).unslowed(&c.parameters.speed,c.scale,0,mass,1<<40)
    }).max().unwrap();
    println!("HARVEST030B ripe={ripe} taken={taken} stored_gain={gained} one_load={load}");
    assert!(gained>=8*load,"only {gained} stored from {taken} taken; one load is {load}");
    g.verify_invariants(&c).unwrap();
}

// 真实开局的交接实证。仅在云端全测执行，不改规则或验收门槛。
#[test]
fn takeover_140_day_trajectory_and_observed_household_deposits(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let row=&day.initial.opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let mut g=Game::new(&c);
    assert_eq!(g.act(&c,&day.initial.opening,&serde_json::json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    let crops:BTreeSet<_>=c.regrowth.plots.iter().filter(|(_,p)|p.crop.is_some())
        .filter_map(|(unit,p)|c.geo.stock_source(unit,&p.stock).map(|s|s.product.as_str())).collect();
    let houses:BTreeSet<_>=c.residents.values().flat_map(|r|r.body.household.iter().cloned()).collect();
    let towns:BTreeSet<_>=c.residents.values().filter_map(|r|r.home.as_ref().and_then(|h|c.geo.by_name.get(h))
        .and_then(|s|c.geo.town[s.0])).collect();
    let warehouse=|g:&Game|houses.iter().flat_map(|h|g.ledger.held(h)).filter(|(_,l)|l.spendable&&crops.contains(l.resource.as_str()))
        .map(|(_,l)|l.qty*i128::from(c.items[&l.resource].mass)).sum::<i128>();
    let taken=|g:&Game|c.regrowth.plots.iter().filter(|(unit,p)|p.crop.is_some()&&c.geo.by_name.get(*unit)
        .and_then(|s|c.geo.town[s.0]).is_some_and(|t|towns.contains(&t))).map(|(unit,p)|{
            let src=c.geo.stock_source(unit,&p.stock).unwrap();
            (src.qty.parse::<i128>().unwrap()+g.ledger.credited(&c,unit)-g.ledger.reserves()[unit][&p.stock])
                *i128::from(c.items[&src.product].mass)
        }).sum::<i128>();
    let mut before_harvest=None;
    let mut deposited_mass=0i128;
    for day in 1..=140{
        let end=c.at+day*c.day;
        let mut walks=std::collections::BTreeMap::<String,u64>::new();
        if day<116{g.advance(&c,end,None).unwrap();}
        else{
            // 逐分钟观察真实开工与成功交割；只计本户归仓，不把救命卸在路边算入。
            while g.minute<end{
                for i in g.actors.ids(){
                    let a=&g.actors[i];
                    let Some(act)=a.activity().as_ref().filter(|act|act.started==g.minute) else{continue};
                    if let crate::game::Action::Walk{place,..}=&act.action{
                        let felt=a.body.needs.iter().filter(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0))
                            .map(|n|n.id.as_str()).collect::<Vec<_>>().join("+");
                        let cargo=g.ledger.carried(g.actors.name(i)).filter(|l|crops.contains(l.resource.as_str()))
                            .map(|l|l.qty).sum::<i128>();
                        let key=format!("{} -> {} felt={felt} crop={} job={}",a.site(),place,cargo>0,a.recall.job.is_some());
                        *walks.entry(key).or_default()+=1;
                    }
                }
                let next=g.minute+1;
                let due:Vec<_>=g.actors.ids().filter_map(|i|{
                    let a=&g.actors[i];
                    let act=a.activity().as_ref()?;
                    if act.due!=next||a.home.as_deref()!=Some(a.site()){return None;}
                    let crate::game::Action::Stow{direction:crate::data::Direction::Put,owner,key,to:Some(house),..}=&act.action else{return None};
                    if !a.body.household.contains(house){return None;}
                    let primary=&g.ledger.lot(owner,key)?.resource;
                    let extra:i128=act.extra.iter().filter_map(|(key,asked)|{
                        let l=g.ledger.lot(g.actors.name(i),key)?;
                        crops.contains(l.resource.as_str()).then_some(l.qty.min(i128::from(*asked))*i128::from(c.items[&l.resource].mass))
                    }).sum();
                    Some((g.actors.name(i).to_owned(),primary.clone(),extra))
                }).collect();
                let before=g.metrics.moves.len();
                g.advance(&c,next,None).unwrap();
                assert_eq!(g.minute,next,"unwatched minute must finish before counting deposits");
                for (id,resource,extra) in due{
                    for (actor,good,qty,put,at) in &g.metrics.moves[before..]{
                        if *put&&*at==next&&*actor==id&&*good==resource{
                            deposited_mass+=extra;
                            if crops.contains(good.as_str()){deposited_mass+=qty*i128::from(c.items[good].mass);}
                        }
                    }
                }
            }
        }
        if day>=116{
            let mut walks:Vec<_>=walks.into_iter().collect();
            walks.sort_by_key(|(_,n)|std::cmp::Reverse(*n));
            println!("B1-DAY {}",serde_json::json!({"day":day,"metrics":g.metrics,
                "walk_samples":walks.iter().map(|(_,n)|n).sum::<u64>(),"top_walk_paths":walks.into_iter().take(40).collect::<Vec<_>>()}));
        }
        if day==115{before_harvest=Some((warehouse(&g),taken(&g)));}
        if [45,90,116,140].contains(&day){
            let mut towns=std::collections::BTreeMap::<String,serde_json::Value>::new();
            for id in c.residents.keys(){
                let a=&g.actors[id.as_str()];
                let home=c.residents[id].home.as_deref().unwrap_or(&c.residents[id].place);
                let town=c.geo.town[c.geo.by_name[home].0].map(|s|c.geo.name(s)).unwrap_or(home);
                let row=towns.entry(town.into()).or_insert_with(||serde_json::json!({"live":0,"lost":0,"causes":{}}));
                let key=if a.lost{"lost"}else{"live"};
                row[key]=serde_json::json!(row[key].as_u64().unwrap()+1);
                if a.lost{
                    let cause=a.body.needs.iter().filter(|n|n.lethal.is_some_and(|m|n.severity>=m)).map(|n|n.status.as_str()).collect::<Vec<_>>().join("+");
                    let count=row["causes"][&cause].as_u64().unwrap_or(0)+1;
                    row["causes"][cause]=serde_json::json!(count);
                }
            }
            g.verify_invariants(&c).unwrap();
            println!("TAKEOVER-CENSUS {}",serde_json::json!({"day":day,"towns":towns,
                "mass_units_per_kg":c.scale,
                "household_deposits_mass_units_since_day116":deposited_mass,
                "deposit_basis":"gross successful stows, including repeated returns",
                "household_crop_mass_units":warehouse(&g),
                "household_crop_net_mass_units_since_day116":before_harvest.map(|(stock,_)|warehouse(&g)-stock),
                "county_crop_taken_mass_units_since_day116":before_harvest.map(|(_,harvest)|taken(&g)-harvest)}));
        }
        g.metrics=Default::default();
    }
}

#[test]
#[ignore]
fn round2_same_runner_comparison_and_mutation_evidence(){
    let output=std::process::Command::new("python3").arg("-c").arg(r####"
from pathlib import Path
import json, os, subprocess, tempfile, time

engine=Path.cwd()
repo=engine.parent
proof=engine/'target/round2-proof'
proof.mkdir(parents=True,exist_ok=True)
def run(args,cwd,log=None,env=None):
    if log:
        with open(log,'w') as out:
            p=subprocess.run(args,cwd=cwd,env=env,stdout=out,stderr=subprocess.STDOUT)
        if p.returncode:
            print(Path(log).read_text()[-12000:],flush=True)
        return p.returncode
    return subprocess.run(args,cwd=cwd,env=env,check=True)

sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()
print('ROUND2-INPUT',sha,Path('/proc/cpuinfo').read_text().split('model name')[1].splitlines()[0],flush=True)
driver=r'''
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect} from './bridge.mjs';
import {inspect} from './offline/save.mjs';
import {c,opening} from './offline/browser.mjs';
const root=mkdtempSync(join(tmpdir(),'round2-'));
const rpc=connect(root);
const ok=x=>{assert.equal(x.result,'ok',JSON.stringify(x));return x;};
const crops=new Set(Object.entries(c.regrowth.plots).filter(([,p])=>p.crop).flatMap(([unit])=>Object.values(c.sources).flat().filter(s=>s.unit===unit).map(s=>s.product)));
const houses=new Set(Object.values(c.residents).flatMap(r=>r.body.household));
let autumn;
try{
 await rpc.call('createSession',{});
 const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
 ok(await rpc.call('act',{route:'menu',body:{payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}}}));
 for(let day=1;day<=Number(process.env.ROUND2_DAYS??140);day++){
  const start=performance.now();
  ok(await rpc.call('step',{minutes:c.day}));
  console.log('ROUND2-TIME',JSON.stringify({day,seconds:(performance.now()-start)/1000}));
  if(![45,90,115,116,140].includes(day))continue;
  ok(await rpc.call('act',{route:'menu',body:{payload:'act',save:'save',saveSlot:0}}));
  const {state}=inspect(join(root,'county','slot-0'));
  const towns={},deaths=[];
  for(const [id,r] of Object.entries(c.residents)){
   const a=state.actors[id],home=r.home??r.place,town=c.places[home]?.town??home;
   const t=towns[town]??={live:0,lost:0,thirst:0};t[a.lost?'lost':'live']++;
   if(a.lost){
    const cause=a.body.needs.filter(n=>n.lethal!==null&&n.severity>=n.lethal).map(n=>n.status);
    if(cause.some(x=>x.includes('thirst')))t.thirst++;
    deaths.push({id,at:a.settled,site:a.site,cause});
   }
  }
  const cropMass=[...houses].flatMap(h=>Object.values(state.ledger.goods[h]??{})).filter(l=>l.spendable&&crops.has(l.resource))
    .reduce((s,l)=>s+Number(l.qty)*c.items[l.resource].mass,0);
  if(day===115)autumn=cropMass;
  console.log('ROUND2-CENSUS',JSON.stringify({day,towns,deaths,cropMass,netAutumn:autumn===undefined?null:cropMass-autumn,scale:c.scale}));
 }
}finally{rpc.close();}
'''

def checkout(label,ref):
    root=Path(tempfile.mkdtemp(prefix='round2-'+label+'-'))
    run(['git','init',str(root)],repo)
    run(['git','-C',str(root),'remote','add','origin','https://github.com/Liangzhen-Chen/infinite-world.git'],repo)
    run(['git','-C',str(root),'fetch','--depth','1','origin',ref],repo)
    run(['git','-C',str(root),'checkout','--detach','FETCH_HEAD'],repo)
    return root/'engine-rs'

def build(where,label):
    assert run(['cargo','build','--release','--locked'],where,proof/(label+'-build.log'))==0
    assert run(['target/release/county','--day0','../world','target/day0'],where,proof/(label+'-day0.log'))==0

def measure(where,label,trace=False,days=140):
    env=os.environ.copy();env['COUNTY_METRICS']='1'
    env['ROUND2_DAYS']=str(days)
    if trace:
        env['COUNTY_FLOW']='1'
        env['COUNTY_TRACE']='1'
    assert run(['node','--input-type=module','--eval',driver],where,proof/(label+'-140.log'),env)==0

base=checkout('master','cbdd63f171e163daaab8850682294c54dde0518c')
build(base,'master');measure(base,'master')
measure(engine,'candidate')

old=checkout('old','7eadf3e37b331e4845fb1626f2e2858fbb7979d1')
old_vessel=(old/'src/mind/vessel.rs').read_text()
needle='let (key,qty,_)=best.or(money.filter(|_|speed<=0))?;'
assert needle in old_vessel
(old/'src/mind/vessel.rs').write_text(old_vessel.replace(needle,needle+'\n        eprintln!("P2-SHED-OBS {}",serde_json::json!([v.minute,v.id,key,qty,needs]));'))
build(old,'old');measure(old,'old')

def parse(label):
    lines=(proof/(label+'-140.log')).read_text().splitlines()
    counts=[json.loads(l[7:])['counts'] for l in lines if l.startswith('COUNTY ')]
    timing=[json.loads(l[12:]) for l in lines if l.startswith('ROUND2-TIME ')]
    census=[json.loads(l[14:]) for l in lines if l.startswith('ROUND2-CENSUS ')]
    assert len(counts)==len(timing)==140,(label,len(counts),len(timing))
    return counts,timing,census

keys=['walk','take_solid','stow','decisions','routes']
baseline=parse('master');candidate=parse('candidate');previous=parse('old')
for day in range(116,141):
    print('ROUND2-COMPARE-DAY',json.dumps({'day':day,'master':{k:baseline[0][day-1][k] for k in keys},'candidate':{k:candidate[0][day-1][k] for k in keys}}),flush=True)
for lo,hi in [(1,30),(31,60),(61,90),(91,120),(116,140),(121,140),(122,124)]:
    row={'from':lo,'through':hi}
    for label,data in [('master',baseline),('candidate',candidate)]:
        row[label]={k:sum(c[k] for c in data[0][lo-1:hi])/(hi-lo+1) for k in keys}
        row[label]['seconds']=sum(r['seconds'] for r in data[1][lo-1:hi])/(hi-lo+1)
    print('ROUND2-COMPARE-WINDOW',json.dumps(row),flush=True)
for label,data in [('master',baseline),('candidate',candidate)]:
    for row in data[2]:
        print('ROUND2-CENSUS-COMPARE',label,json.dumps(row),flush=True)

master_deaths={r['id'] for row in baseline[2] if row['day']==90 for r in row['deaths']}
old_deaths={r['id'] for row in previous[2] if row['day']==90 for r in row['deaths']}
sheds=[json.loads(l[12:]) for l in (proof/'old-140.log').read_text().splitlines() if l.startswith('P2-SHED-OBS ')]
print('ROUND2-D90-EXTRA',json.dumps({'old_extra':sorted(old_deaths-master_deaths),'master_only':sorted(master_deaths-old_deaths),
    'extra_actor_sheds':[r for r in sheds if r[1] in old_deaths-master_deaths and r[0]<90*1440]}),flush=True)
for lo,hi in [(122,124),(121,140)]:
    print('ROUND2-OLD-WINDOW',json.dumps({'from':lo,'through':hi,'old':{k:sum(c[k] for c in previous[0][lo-1:hi])/(hi-lo+1) for k in keys}}),flush=True)

# 同一旧头只关掉卸货选择，查九人增量是否由这一路径造成。
(old/'src/mind/vessel.rs').write_text(old_vessel.replace('pub(super) fn shed(&self,needs:&[usize])->Option<Plan>{',
    'pub(super) fn shed(&self,needs:&[usize])->Option<Plan>{\n        if !needs.is_empty(){return None;}'))
build(old,'old-no-shed');measure(old,'old-no-shed',days=90)
for line in (proof/'old-no-shed-140.log').read_text().splitlines():
    if line.startswith('ROUND2-CENSUS '):print('ROUND2-NO-SHED',line,flush=True)

# 原头只加观察代码，按逐分钟真实行动记录追查历史 D122--124 步行。
(old/'src/mind/vessel.rs').write_text(old_vessel)
(old/'src/game/regrowth/harvest_030b.rs').write_text((engine/'src/game/regrowth/harvest_030b.rs').read_text())
target='takeover_140_day_trajectory_and_observed_household_deposits'
assert run(['cargo','test','--release','--locked',target,'--','--nocapture'],old,proof/'old-paths.log')==0
for line in (proof/'old-paths.log').read_text().splitlines():
    if line.startswith('B1-DAY '):
        row=json.loads(line[7:])
        if row['day'] in [122,123,124]:print('ROUND2-OLD-PATHS',json.dumps(row),flush=True)

# 两项规则逐项故意破坏，目标测试必须确实失败，编译失败不能充数。
mutant=checkout('mutations',sha)
for source in ['target/day0']:
    import shutil
    shutil.copytree(engine/source,mutant/source)
original_mind=(mutant/'src/mind.rs').read_text()
original_work=(mutant/'src/mind/work.rs').read_text()
old_work=(old/'src/mind/work.rs').read_text()
(mutant/'src/mind/work.rs').write_text(old_work)
(mutant/'src/mind.rs').write_text((old/'src/mind.rs').read_text())
target='a_nearly_stocked_household_finishes_its_load_and_stows_without_micro_harvesting'
assert run(['cargo','test','--release','--locked',target,'--','--nocapture'],mutant,proof/'B1-mutant.log')!=0
result=(proof/'B1-mutant.log').read_text()
assert target+' ... FAILED' in result,result[-12000:]
print('ROUND2-MUTATION B1',result[-6000:],flush=True)
(mutant/'src/mind/work.rs').write_text(original_work.replace('let (site,row)=&c.geo.sources[tap.0];','let (site,row)=&c.geo.sources[tap.0];\n            if self.remote_stock[&row.unit][&row.stock]<=0{continue;}'))
(mutant/'src/mind.rs').write_text(original_mind.replace("pub(crate) struct Belief<'a>{","pub(crate) struct Belief<'a>{\n    remote_stock:crate::ledger::Reserves<'a>,").replace('Ok(Belief{cap,county:c,','Ok(Belief{cap,county:c,remote_stock:self.ledger().reserves(),'))
target='comfortable_storage_decisions_cannot_read_remote_crop_balances'
assert run(['cargo','test','--release','--locked',target,'--','--nocapture'],mutant,proof/'A6-mutant.log')!=0
result=(proof/'A6-mutant.log').read_text()
assert target+' ... FAILED' in result,result[-12000:]
print('ROUND2-MUTATION A6',result[-6000:],flush=True)
print('ROUND2-FORENSICS-DONE',sha,flush=True)

"####).output().unwrap();
    println!("{}\n{}",String::from_utf8_lossy(&output.stdout),String::from_utf8_lossy(&output.stderr));
    assert!(output.status.success(),"cloud forensics failed: {} caused an incomplete evidence run",output.status);
}


#[test]
fn round2_separate_delivery_shedding_and_lacking_effects(){
    let output=std::process::Command::new("python3").arg("-c").arg(r####"
from pathlib import Path
import os, subprocess, tempfile, json
engine=Path.cwd();repo=engine.parent
text=(engine/'src/game/regrowth/harvest_030b.rs').read_text()
driver=text.split("driver=r'''",1)[1].split("'''",1)[0]
out=engine/'target/round2-ablation';out.mkdir(parents=True,exist_ok=True)
sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()
work=Path(tempfile.mkdtemp(prefix='round2-ablation-'))
def run(args,cwd,path,env=None):
    with path.open('w') as f:r=subprocess.run(args,cwd=cwd,stdout=f,stderr=subprocess.STDOUT,env=env)
    if r.returncode:print(path.read_text()[-16000:],flush=True)
    assert r.returncode==0,(args,r.returncode)
run(['git','clone','--no-hardlinks',str(repo),str(work)],repo,out/'clone.log')
e=work/'engine-rs'
original={p:(engine/p).read_text() for p in ['src/mind.rs','src/mind/work.rs','src/mind/vessel.rs']}
def measure(label,changes,days):
    for path,content in original.items():(e/path).write_text(changes.get(path,content))
    run(['cargo','build','--release','--locked'],e,out/(label+'-build.log'))
    run(['target/release/county','--day0','../world','target/day0'],e,out/(label+'-day0.log'))
    env=os.environ.copy();env['COUNTY_METRICS']='1';env['ROUND2_DAYS']=str(days)
    run(['node','--input-type=module','--eval',driver],e,out/(label+'.log'),env)
    lines=(out/(label+'.log')).read_text().splitlines()
    counts=[json.loads(l[7:])['counts'] for l in lines if l.startswith('COUNTY ')]
    assert len(counts)==days
    for line in lines:
        if line.startswith('ROUND2-CENSUS '):print('ABLATION-CENSUS',label,line,flush=True)
    for lo,hi in [(1,30),(31,60),(61,90),(116,140),(121,140),(122,124)]:
        if hi>days:continue
        keys=['walk','take_solid','stow','decisions','routes']
        print('ABLATION-WINDOW',label,json.dumps({'from':lo,'through':hi,**{k:sum(r[k] for r in counts[lo-1:hi])/(hi-lo+1) for k in keys}}),flush=True)

w=original['src/mind/work.rs']
needle='if self.order_qty(g)>0||!self.store_open(){return None;}\n        self.store_short(g)'
assert needle in w
measure('source-qualified-delivery',{'src/mind/work.rs':w.replace(needle,'if self.order_qty(g)>0||!self.store_open(){return None;}\n        self.storing(g)')},140)
v=original['src/mind/vessel.rs']
needle='pub(super) fn shed(&self,needs:&[usize])->Option<Plan>{'
assert needle in v
measure('shed-disabled',{'src/mind/vessel.rs':v.replace(needle,needle+'\n        if !needs.is_empty(){return None;}')},90)
m=original['src/mind.rs']
needle='let safe=|step:&Plan|!(broke||lacking)||'
assert needle in m
measure('old-lacking-safety',{'src/mind.rs':m.replace(needle,'let safe=|step:&Plan|!broke||')},90)
print('ABLATION-DONE',sha,flush=True)

"####).output().unwrap();
    println!("{}\n{}",String::from_utf8_lossy(&output.stdout),String::from_utf8_lossy(&output.stderr));
    assert!(output.status.success(),"cloud ablation failed: {}",output.status);
}
