//! 推式待核集、来源索引与按户失效的反证，以及只在云上跑的增长阶基准。
use super::*;
use crate::day0::Day0;
use std::{path::Path,time::Instant};

fn day()->Day0{Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()}
fn county()->County{County::take(&mut day()).unwrap()}
fn started(c:&County)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    g
}
fn restored(c:&County,g:&Game)->Game{
    let mut copy:Game=serde_json::from_slice(&serde_json::to_vec(g).unwrap()).unwrap();
    copy.restore_indexes(c).unwrap();
    copy.verify_invariants(c).unwrap();
    copy
}

struct Job{maker:String,recipe:String,skill:i64,minutes:i64}
// 真实开局里能在自家用同户账户的料连做两批的人，每户至多一位。
fn home_jobs(c:&County,g:&Game)->Vec<Job>{
    let mut houses=BTreeSet::new();
    let mut jobs=vec![];
    for (id,r) in &c.residents{
        if r.home.as_ref()!=Some(&r.place)||g.seats.contains(id)||r.body.household.is_empty()
            ||r.body.household.iter().any(|h|houses.contains(h)){continue;}
        let Some(job)=c.recipes.keys().find_map(|name|{
            let plan=g.craft_plan(c,id,name,2,g.minute,None).ok()?;
            let shared=plan.legs.iter().any(|l|matches!(&l.from,Source::Lot(o,_) if r.body.household.contains(o)));
            shared.then(||Job{maker:id.clone(),recipe:name.clone(),skill:plan.skill,minutes:plan.minutes})
        }) else{continue};
        houses.extend(r.body.household.iter().cloned());
        jobs.push(job);
    }
    jobs
}
fn begin(c:&County,g:&mut Game,job:&Job)->Person{
    let end=g.minute+job.minutes;
    g.begin(c,&job.maker,Action::Craft{recipe:job.recipe.clone(),batches:2,skill:job.skill},end).unwrap();
    g.actors.id(&job.maker)
}
// 把同户的料用到只够做 keep 批，走正式过账。
fn drain(c:&County,g:&mut Game,job:&Job,keep:i64){
    let recipe=&c.recipes[&job.recipe];
    while g.craft_inputs(c,&job.maker,recipe,keep+1).is_ok(){
        let mut leg=g.craft_inputs(c,&job.maker,recipe,1).unwrap().remove(0);
        leg.qty=1;
        g.post(c,&[leg]).unwrap();
    }
}

#[test]
fn shared_store_change_requeues_the_home_maker(){
    let c=county();
    let mut g=started(&c);
    let jobs=home_jobs(&c,&g);
    let [job,other]=&jobs[..2] else{panic!("two home makers")};
    let i=begin(&c,&mut g,job);
    let j=begin(&c,&mut g,other);
    // 开工即待核，读档后同样全体待核。
    assert_eq!(g.take_pending(),BTreeSet::from([i,j]));
    assert_eq!(restored(&c,&g).take_pending(),BTreeSet::from([i,j]));
    assert!(g.take_pending().is_empty());
    let house=&c.residents[&job.maker].body.household[0];
    assert!(g.ledger.held(house).next().is_some());
    drain(&c,&mut g,job,1);
    // 只有读这一户的人待核。另一户的做工者不受牵连。
    assert_eq!(g.take_pending(),BTreeSet::from([i]));
    g.requeue(BTreeSet::from([i]));
    g.check_dependencies(&c,None,&mut None).unwrap();
    assert!(g.actors[i].activity.is_none()&&g.actors[j].activity.is_some());
    assert_eq!(g.metrics.craft_interrupted,1);
    assert_eq!(g.dependent,BTreeSet::from([j]));
    g.verify_invariants(&c).unwrap();
}

#[test]
fn estate_and_reshape_writes_requeue_every_reader(){
    let c=county();
    let mut g=started(&c);
    let i=Person(0);
    let id=c.residents.keys().last().unwrap();
    let site=g.actors[id.as_str()].site.clone();
    let root=c.reshape["root"].as_str().unwrap();
    // 遗产户与重塑物料户都不经普通过账改写，直接登记读者核对两条移交写口。
    g.ledger.watch(i,vec!["estate".into()]);
    g.ledger.take_pending();
    g.ledger.leave_estate(&c,id,"estate",&site).unwrap();
    assert!(g.ledger.held("estate").next().is_some());
    assert_eq!(g.ledger.take_pending(),BTreeSet::from([i]));
    g.ledger.unwatch(i);
    g.ledger.watch(i,vec![root.into()]);
    g.ledger.take_pending();
    g.ledger.rebuild_body(&c,&site,&[],"body",[1,1],false).unwrap();
    assert_eq!(g.ledger.take_pending(),BTreeSet::from([i]));
    g.ledger.unwatch(i);
    g.ledger.rebuild_body(&c,&site,&[],"body",[0,0],false).unwrap();
    assert!(g.ledger.take_pending().is_empty());
}

#[test]
fn death_in_the_household_keeps_craft_and_resume_identical(){
    let c=county();
    let mut g=started(&c);
    let (job,mate)=home_jobs(&c,&g).into_iter().find_map(|job|{
        let house=&c.residents[&job.maker].body.household;
        let mate=c.residents.iter().find(|(id,r)|**id!=job.maker&&!g.seats.contains(*id)&&r.body.household==*house)?.0.clone();
        Some((job,mate))
    }).unwrap();
    let i=begin(&c,&mut g,&job);
    g.check_dependencies(&c,None,&mut None).unwrap();
    g.terminate(&c,&mate).unwrap();
    g.check_dependencies(&c,None,&mut None).unwrap();
    // 死者带走的只是本人名下的财物，同户账户里的料仍够，做工继续。
    assert!(g.actors[mate.as_str()].lost&&g.actors[i].activity.is_some());
    g.verify_invariants(&c).unwrap();
    let mut copy=restored(&c,&g);
    for world in [&mut g,&mut copy]{
        assert_eq!(world.step(&c,job.minutes)["result"],"ok");
        world.verify_invariants(&c).unwrap();
    }
    assert!(serde_json::to_vec(&g).unwrap()==serde_json::to_vec(&copy).unwrap());
}

#[test]
fn resumed_days_match_the_uninterrupted_world(){
    let c=county();
    let mut g=started(&c);
    // 停在有人做工的时刻，读档必须从登记与待核集都重建的状态续跑。
    while g.dependent.is_empty(){assert_eq!(g.step(&c,c.parameters.turn)["result"],"ok");}
    let mut copy=restored(&c,&g);
    for _ in 0..3{
        for world in [&mut g,&mut copy]{assert_eq!(world.step(&c,c.day)["result"],"ok");}
        assert!(serde_json::to_vec(&g).unwrap()==serde_json::to_vec(&copy).unwrap(),"at {}",g.minute);
    }
    g.verify_invariants(&c).unwrap();
}

#[test]
fn failed_recheck_leaves_the_rest_pending(){
    let mut c=county();
    let mut g=started(&c);
    let jobs=home_jobs(&c,&g);
    let [first,second]=&jobs[..2] else{panic!("two home makers")};
    let i=begin(&c,&mut g,first);
    let j=begin(&c,&mut g,second);
    assert!(i<j);
    g.check_dependencies(&c,None,&mut None).unwrap();
    g.minute+=first.minutes.max(second.minutes)-1;
    drain(&c,&mut g,first,1);
    drain(&c,&mut g,second,1);
    // 产出缺用途名时，先停手者已做完的一批无法入账，这不是前置条件错误。
    let purpose=c.parameters.outfit["purpose"].take();
    assert_eq!(g.check_dependencies(&c,None,&mut None),Err(UNKNOWN));
    assert!(g.actors[j].activity.is_some());
    c.parameters.outfit["purpose"]=purpose;
    g.check_dependencies(&c,None,&mut None).unwrap();
    assert!(g.actors[j].activity.is_none()&&g.dependent.is_empty());
}

#[test]
fn install_registers_makers_in_the_new_ledger(){
    let c=county();
    let mut g=started(&c);
    let job=home_jobs(&c,&g).remove(0);
    let i=begin(&c,&mut g,&job);
    let actors:Table<Actor>=serde_json::from_value(json!(g.actors)).unwrap();
    let mut next=Game::new(&c);
    next.install(&c,actors,Ledger::open(&c,&[]).unwrap(),g.seats.clone(),Value::Null).unwrap();
    assert_eq!(next.dependent,BTreeSet::from([i]));
    next.verify_invariants(&c).unwrap();
}

#[test]
fn stock_source_is_first_match(){
    let mut c=county();
    // 真实县目前没有两处取用点共用同一份存量。补一条排在最后的同名行，产品换成别的货。
    let first=c.geo.sources[0].1.clone();
    let mut twin=first.clone();
    twin.product=c.items.keys().find(|k|**k!=first.product).unwrap().clone();
    c.sources.values_mut().last().unwrap().push(twin);
    c.geo=crate::index::Geography::compile(&c);
    let rows=&c.geo.sources;
    assert!(rows.iter().filter(|(_,s)|s.unit==first.unit&&s.stock==first.stock).count()>1);
    for (_,s) in rows{
        let k=rows.iter().position(|(_,r)|r.unit==s.unit&&r.stock==s.stock).unwrap();
        assert!(std::ptr::eq(c.geo.stock_source(&s.unit,&s.stock).unwrap(),&rows[k].1),"{}/{}",s.unit,s.stock);
    }
    assert!(c.geo.stock_source(&first.unit,"").is_none()&&c.geo.stock_source("",&first.stock).is_none());
}

#[test]
fn a_death_elsewhere_keeps_other_offers_checked(){
    let c=county();
    let mut g=started(&c);
    // 同一处的两位挂单人和一位旁观者，三人不同户。
    let purse=|id:&str|c.inventory.iter().find(|l|l.owner==id&&l.qty>0&&l.loose&&l.spendable&&l.place.is_none()
        &&c.items.get(&l.resource).is_some_and(|it|it.medium&&it.trade)).map(|l|l.resource.clone());
    let mut found=None;
    for place in c.places.keys(){
        let mut houses=BTreeSet::new();
        let here:Vec<_>=c.residents.iter().filter(|(id,r)|r.place==*place&&!g.seats.contains(*id)&&g.actors[id.as_str()].able(&c)
            &&r.body.household.first().is_some_and(|h|houses.insert(h.clone()))).map(|(id,_)|id.clone()).collect();
        let makers:Vec<_>=here.iter().filter_map(|id|purse(id).map(|coin|(id.clone(),coin))).take(2).collect();
        let Some(peer)=here.iter().find(|id|makers.iter().all(|(m,_)|m!=*id)) else{continue};
        if let [a,b]=&makers[..]{found=Some((a.clone(),b.clone(),peer.clone(),place.clone()));break;}
    }
    let (dying,other,peer,place)=found.expect("two funded makers and a watcher in one place");
    let want=crate::samples::order()["resource"].as_str().unwrap().to_owned();
    for (id,coin) in [&dying,&other]{
        let mut s=Selection::default();
        s.lot=Some((id.clone(),g.payment(id,coin,1).unwrap()));
        s.targets.insert("want".into(),want.clone());
        s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.day)]);
        g.trade(&c,id,"offer.post",&s).unwrap();
    }
    let minute=g.minute+c.parameters.stow_minutes;
    g.advance(&c,minute,Some(&dying.0)).unwrap();
    let mine=|g:&Game,id:&str|g.posted(g.actors.id(id)).next().map(|o|o.id.clone());
    let key=mine(&g,&other.0).unwrap();
    assert!(mine(&g,&dying.0).is_some());
    let seen=|g:&Game|{
        g.standing(&c,&peer,&place).filter(|o|o.id==key).count();
        g.offers()[&key].checked_counts.get()
    };
    seen(&g);
    let before=seen(&g);
    assert_eq!(seen(&g),(before.0+1,before.1));
    // 遗产移交只动死者的账，重塑只动地点名下的物料。旁人的挂单不必重核。
    g.terminate(&c,&dying.0).unwrap();
    assert!(mine(&g,&dying.0).is_none());
    assert_eq!(seen(&g),(before.0+2,before.1));
    assert!(!c.agent_names.contains_key(c.reshape["root"].as_str().unwrap()));
    let site=g.actors[dying.0.as_str()].site.clone();
    g.ledger.rebuild_body(&c,&site,&[],"body",[1,1],false).unwrap();
    assert_eq!(seen(&g),(before.0+3,before.1));
    // 挂单人自己的账一动，下一次必须重核。
    let lot=g.payment(&other.0,&other.1,1).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(other.0.clone(),lot),resource:other.1.clone(),qty:1,to:Some((other.0.clone(),None))}]).unwrap();
    assert_eq!(seen(&g),(before.0+3,before.1+1));
}

#[test]
fn known_places_are_sorted_once_each(){
    let c=county();
    let mut g=started(&c);
    for id in c.residents.keys(){
        let v=g.perceive(&c,id);
        assert!(v.known.windows(2).all(|p|p[0]<p[1]),"{id}");
        let a=&g.actors[id.as_str()];
        assert!(a.familiar.iter().chain([&a.location()]).all(|s|v.known.contains(s)),"{id}");
    }
    // 听来的取用点也成了知道的地点，多半不在原来所知之列。
    let mut told=0;
    for id in c.residents.keys().step_by(20){
        let before=g.perceive(&c,id).known;
        let time=crate::memory::Trace{minute:g.minute,repeats:0};
        for k in (0..c.geo.sources.len()).rev(){
            g.actors.get_mut(id).unwrap().recall.stock.push(crate::memory::Fact{key:crate::index::Tap(k),value:1,time});
        }
        let known=g.perceive(&c,id).known;
        let expected:BTreeSet<_>=before.iter().chain(c.geo.sources.iter().map(|(site,_)|site)).copied().collect();
        assert!(known.iter().eq(&expected),"{id}");
        told+=known.len()-before.len();
    }
    assert!(told>0);
    // 只能打听自己知道的地点。
    let seat=g.seats.first().unwrap();
    let v=g.perceive(&c,seat);
    let (mut known,mut hidden)=(0,0);
    for (k,name) in c.geo.names.iter().enumerate().step_by(c.geo.names.len()/64+1){
        let reply=g.snapshot_as(&c,&[],&json!({"panel":"place","subject":name}),Some(seat));
        let ok=v.known.contains(&Site(k));
        assert_eq!(reply["result"]=="ok",ok,"{name}");
        if ok{known+=1;}else{hidden+=1;}
    }
    assert!(known>0&&hidden>0,"{known}/{hidden}");
}

// 以下基准只在云上跑，只调用基线上已有的入口，同一份文件可放到基线分支对照。
fn renamed(v:&Value,names:&BTreeSet<String>,tail:&str)->Value{
    let name=|s:&str|if names.contains(s.strip_prefix("goods.").unwrap_or(s)){format!("{s}{tail}")}else{s.to_owned()};
    match v{
        Value::String(s)=>name(s).into(),
        Value::Array(a)=>a.iter().map(|x|renamed(x,names,tail)).collect(),
        Value::Object(o)=>Value::Object(o.iter().map(|(k,x)|(name(k),renamed(x,names,tail))).collect()),
        other=>other.clone(),
    }
}
// 居民、同户账户和名下实物整套改名复制，场地与取用点仍共用一份。
fn crowd(copies:usize)->County{
    let mut day=day();
    let c=&mut day.initial.county;
    let mut names=BTreeSet::new();
    for (id,r) in c["residents"].as_object().unwrap(){
        names.insert(id.clone());
        names.extend(r["body"]["household"].as_array().unwrap().iter().map(|h|h.as_str().unwrap().to_owned()));
    }
    let lots:Vec<_>=c["inventory"].as_array().unwrap().iter().filter(|l|names.contains(l["owner"].as_str().unwrap())).cloned().collect();
    names.extend(lots.iter().filter_map(|l|l["instance"].as_str()).map(str::to_owned));
    let people=c["residents"].clone();
    let aged=c["usage"]["aged"].clone();
    let growth:Vec<_>=c["growth"]["people"].as_array().unwrap().clone();
    for k in 1..copies{
        let tail=format!("~{k:02}");
        for (path,rows) in [("residents",&people),("aged",&aged)]{
            let target=if path=="aged"{&mut c["usage"]["aged"]}else{&mut c[path]};
            let Value::Object(rows)=renamed(rows,&names,&tail) else{unreachable!()};
            target.as_object_mut().unwrap().extend(rows.into_iter().filter(|(id,_)|id.ends_with(&tail)));
        }
        c["inventory"].as_array_mut().unwrap().extend(lots.iter().map(|l|renamed(l,&names,&tail)));
        c["growth"]["people"].as_array_mut().unwrap().extend(growth.iter().map(|p|renamed(p,&names,&tail)));
    }
    // 出身模板的生长档案排在全部居民之后，下标随复制人数后移。
    let shift=growth.len()*(copies-1);
    let births=c["births"].as_object_mut().unwrap().values_mut().flat_map(|v|v.as_object_mut().unwrap().values_mut())
        .flat_map(|v|v.as_object_mut().unwrap().values_mut()).flat_map(|v|v.as_object_mut().unwrap().values_mut());
    for birth in births{
        let index=birth["body"]["profile"].as_u64().unwrap() as usize+shift;
        birth["body"]["profile"]=index.into();
    }
    County::take(&mut day).unwrap()
}

#[test]
#[ignore="增长阶基准，只在云上跑"]
fn bench_dependency_rechecks(){
    let sizes=std::env::var("COUNTY_BENCH_COPIES").unwrap_or("1,4,16".into());
    for copies in sizes.split(',').map(|n|n.parse().unwrap()){
        let c=crowd(copies);
        let mut g=started(&c);
        let mut rechecks=0;
        let from=g.ledger.revision();
        let start=Instant::now();
        for _ in 0..3{
            g.metrics=Default::default();
            assert_eq!(g.step(&c,c.day)["result"],"ok");
            rechecks+=g.metrics.craft_rechecks;
        }
        let elapsed=start.elapsed();
        g.verify_invariants(&c).unwrap();
        let writes=g.ledger.revision()-from;
        println!("BENCH-E1 copies={copies} people={} rechecks={rechecks} revisions={writes} per_revision={:.4} seconds={:.2}",
            c.residents.len(),rechecks as f64/writes as f64,elapsed.as_secs_f64());
    }
}

#[test]
#[ignore="增长阶基准，只在云上跑"]
fn bench_stock_sources(){
    for copies in [1usize,10,100]{
        let mut c=county();
        for rows in c.sources.values_mut(){
            let base=rows.clone();
            for k in 1..copies{
                rows.extend(base.iter().cloned().map(|mut s|{s.unit=format!("{}~{k:02}",s.unit);s}));
            }
        }
        c.geo=crate::index::Geography::compile(&c);
        let mut ledger=Ledger::open(&c,&[]).unwrap();
        let mut credits=vec![];
        for (_,s) in &c.geo.sources{
            let room=s.qty.parse::<i128>().unwrap();
            let Some(n)=(1..=room.min(10_000)).find(|&n|c.regrowth.credit_stock(&s.unit,n)==Some(s.stock.as_str())) else{continue};
            ledger.post(&c,&[Leg{from:Source::Field(s.unit.clone(),s.stock.clone()),resource:s.product.clone(),qty:n,to:None}]).unwrap();
            credits.push((s.unit.as_str(),n));
        }
        assert!(!credits.is_empty());
        let start=Instant::now();
        for _ in 0..10{std::hint::black_box(ledger.opening_totals(&c).unwrap());}
        let totals=start.elapsed()/10;
        let start=Instant::now();
        ledger.credit_growth(&c,&credits).unwrap();
        println!("BENCH-E3 sources={} opening_totals_us={} credits={} credit_growth_us={}",
            c.geo.sources.len(),totals.as_micros(),credits.len(),start.elapsed().as_micros());
    }
}

#[test]
#[ignore="增长阶基准，只在云上跑"]
fn bench_road_search(){
    let mut c=county();
    for side in [10usize,32,100]{
        let name=|x:usize,y:usize|format!("node_{:05}",y*side+x);
        c.parameters.roads=(0..side*side).flat_map(|k|{
            let (x,y)=(k%side,k/side);
            [(x+1<side).then(||name(x+1,y)),(y+1<side).then(||name(x,y+1))].into_iter().flatten()
                .map(move |to|crate::data::Road{from:name(x,y),to,length:(1+(x*7+y*13)%5) as i64,closed:vec![]})
        }).collect();
        c.outdoors=crate::travel::Ground::compile(&mut c);
        let (from,to)=(name(0,0),name(side-1,side-1));
        let start=Instant::now();
        for _ in 0..3{assert!(c.road(&from,&to,c.at).unwrap().len()>=2*side-1);}
        println!("BENCH-E4 nodes={} edges={} road_us={}",side*side,c.parameters.roads.len(),(start.elapsed()/3).as_micros());
    }
}

#[test]
#[ignore="增长阶基准，只在云上跑"]
fn bench_event_window(){
    let mut c=county();
    let mut g=started(&c);
    let day=c.day;
    let row=|n:i64|{
        let seat=if n%2==0{"left"}else{"right"};
        json!({"seq":n,"kind":"event","ok":true,"actor":seat,"minute":n,"code":"notice_heating","audience":{seat:true}})
    };
    for scale in [1,4,16]{
        c.day=day*scale;
        let full=2*c.day;
        g.events.clear();
        for n in 0..full{g.events.push(row(n));}
        g.log_event(&c,row(full));
        let start=Instant::now();
        for n in 1..=400{g.log_event(&c,row(full+n));}
        let elapsed=start.elapsed();
        assert_eq!(g.events.len() as i64,full);
        assert_eq!(g.events[0]["seq"],401);
        println!("BENCH-E5 seats=2 cap={} rows={full} log_ns={}",c.day,elapsed.as_nanos()/400);
    }
}

#[test]
#[ignore="增长阶基准，只在云上跑"]
fn bench_bearings(){
    let sizes=std::env::var("COUNTY_BENCH_PLACES").unwrap_or("1,10,100".into());
    for copies in sizes.split(',').map(|n|n.parse::<usize>().unwrap()){
        let mut day=day();
        // 只添没有聚落、也没人认得的远处地点，居民所知不变。
        let places=day.initial.county["places"].as_object_mut().unwrap();
        for (name,p) in places.clone(){
            for k in 1..copies{
                let mut p=p.clone();
                for key in ["structure","town","facility","anchor","landing","scheme","cell"]{p[key]=Value::Null;}
                for key in ["chain","points","tools","cells","targets","dry","blocked"]{p[key]=json!([]);}
                p["landmark"]=json!(false);
                places.insert(format!("{name}~{k:02}"),p);
            }
        }
        let c=County::take(&mut day).unwrap();
        let g=started(&c);
        let ids:Vec<_>=c.residents.keys().collect();
        let mut known=0;
        let mut elapsed=std::time::Duration::ZERO;
        for _ in 0..20{
            for id in &ids{
                let mut v=g.local_goods(&c,id);
                let start=Instant::now();
                g.bearings(&c,&mut v);
                elapsed+=start.elapsed();
                known+=v.known.len();
            }
        }
        let calls=20*ids.len();
        println!("BENCH-E7 places={} mean_known={} bearings_ns={}",c.geo.names.len(),known/calls,elapsed.as_nanos()/calls as u128);
    }
}
