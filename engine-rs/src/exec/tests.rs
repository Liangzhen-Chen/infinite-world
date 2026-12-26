//! 线程数只影响快慢。期望值一律由单线程、另一种步长或公开的同刻抽签规则推出，不取现有输出。
use super::{pool::ClusterPool,ExecConfig};
use crate::{cluster::{compute_exec_components,ClusterId},data::County,game::{Action,Game},index::Person,ledger::Source,phases,save::assert_f0_state_and_behavior_equivalent as same,
    scheduler::Rejection,shard::{shell::{crew,return_component_shells,take_component_shell,LocalGameShell,Step,Trouble},tests::world}};
use serde_json::{json,Value};
use sha2::{Digest,Sha256};
use std::{collections::{BTreeMap,BTreeSet},panic::{catch_unwind,AssertUnwindSafe},sync::{atomic::{AtomicBool,AtomicU64,AtomicUsize,Ordering::SeqCst},Mutex},time::{Duration,Instant}};

const COUNTS:[usize;6]=[1,2,4,8,16,32];
fn config(threads:usize)->ExecConfig{ExecConfig{threads,diag_determinism:true}}
// 世界设定读一次即可，各局共用。
fn county()->County{world(0,0).0}
fn start(c:&County,threads:usize)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
    g.set_exec_config(config(threads));
    g
}
fn walk(c:&County,g:&mut Game,days:i64){for _ in 0..days{assert_eq!(g.step(c,c.day)["result"],"ok");}}
type Days=Vec<(i64,[String;3])>;
type Changes=Vec<(i64,String)>;
fn trace(g:&mut Game)->(Days,Changes){let t=g.trace_mut().as_ref().unwrap();(t.days.clone(),t.changes.clone())}
// 全部计数，连同不进报表的几张清单与最近一次完成。
fn counts(g:&Game)->Value{
    let m=&g.metrics;
    json!([m,m.last_completed.map(|(at,i,op)|(at,i.0,op)),m.combustion,m.moves,m.at_stall,m.lost_pieces,m.transformed,m.sales,m.eaten,m.losses,m.market_deals])
}
fn differing(a:&Game,b:&Game,c:&County)->Vec<String>{
    let (a,b)=(a.blocks(c).unwrap(),b.blocks(c).unwrap());
    a.keys().chain(b.keys()).filter(|k|a.get(*k)!=b.get(*k)).cloned().collect::<BTreeSet<_>>().into_iter().collect()
}
// 事件去掉输入序号。
fn plain(g:&Game)->Vec<Value>{
    g.events.iter().cloned().map(|mut e|{e.as_object_mut().unwrap().remove("seq");e}).collect()
}

#[test]
fn default_exec_config_is_single_threaded(){
    let single=ExecConfig{threads:1,diag_determinism:false};
    assert_eq!(ExecConfig::default(),single);
    assert_eq!(world(0,0).1.exec_config(),single);
    for bad in [None,Some(""),Some("0"),Some("-4"),Some("2.5"),Some("many")]{assert_eq!(ExecConfig::parse(bad,bad),single,"{bad:?}");}
    for off in ["0","false","yes"]{assert!(!ExecConfig::parse(None,Some(off)).diag_determinism);}
    for on in ["1","true"]{assert_eq!(ExecConfig::parse(Some("8"),Some(on)),config(8));}
}

#[test]
fn threads_1_2_4_8_16_32_bitwise_identical_baishi_5d(){
    let (c,mut slow)=world(0,0);
    let mut worlds=COUNTS.map(|n|start(&c,n));
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let growth=c.reshape["tickMinutes"].as_i64().unwrap();
    // 另走一遍，数一数有几分钟真有两个以上分量同时有事。只看到点的人，节拍那一分钟人人有事，不算数。
    let mut shared=0;
    std::thread::scope(|scope|{
        for g in &mut worlds{scope.spawn(||walk(&c,g,5));}
        for _ in 0..5*c.day{
            slow.minute+=1;
            if slow.minute%c.parameters.tick!=0&&slow.minute%growth!=0{
                let busy:BTreeSet<_>=slow.astir(false).into_iter().map(|s|c.clusters.of(s).0).collect();
                shared+=usize::from(parts.iter().filter(|p|p.clusters.iter().any(|k|busy.contains(k))).count()>1);
            }
            slow.minute-=1;
            assert_eq!(slow.step(&c,1)["result"],"ok");
        }
    });
    assert!(shared>1000,"only {shared} minutes with parallel work");
    let [one,rest@..]=&mut worlds;
    let (days,changes)=trace(one);
    assert_eq!(days.iter().map(|d|d.0-c.at/c.day).collect::<Vec<_>>(),[1,2,3,4,5]);
    // 诊断真的记到了东西：每天局面不同，天天有跨簇的信，待核者有过变化。
    for k in 0..2{assert_eq!(days.iter().map(|d|&d.1[k]).collect::<BTreeSet<_>>().len(),5);}
    assert!(!changes.is_empty()&&one.metrics.walk>0&&one.metrics.last_completed.is_some());
    for g in rest{
        let n=g.exec_config().threads;
        same(one,g,&c);
        assert_eq!(differing(one,g,&c),Vec::<String>::new(),"{n} threads");
        assert!(one.events[..]==g.events[..]);
        assert_eq!(trace(g),(days.clone(),changes.clone()),"{n} threads");
        assert_eq!(counts(g),counts(one),"{n} threads");
        g.verify_invariants(&c).unwrap();
    }
}

// 诊断只看不动：开着与关着，走出来的世界相同。
#[test]
fn diagnostics_do_not_touch_the_world(){
    let (c,mut off)=world(0,0);
    let mut on=start(&c,4);
    walk(&c,&mut on,2);
    walk(&c,&mut off,2);
    assert!(off.trace_mut().is_none());
    assert!(differing(&on,&off,&c).is_empty()&&on.inputs==off.inputs&&on.events[..]==off.events[..]);
    assert_eq!(counts(&on),counts(&off));
}

// 每次推进都记一条输入，事件带输入序号，这两样必然不同，其余逐字节相同。
#[test]
fn step_1440_equals_1440_step_1_multithreaded(){
    let c=county();
    let (mut day,mut minutes)=(start(&c,4),start(&c,4));
    std::thread::scope(|scope|{
        scope.spawn(||walk(&c,&mut day,2));
        for _ in 0..2*c.day{assert_eq!(minutes.step(&c,1)["result"],"ok");}
    });
    assert_eq!(differing(&day,&minutes,&c),["core"]);
    assert_eq!((day.inputs.len(),minutes.seq()),(2,2*c.day as usize));
    assert!(plain(&day)==plain(&minutes)&&!day.events.is_empty());
    assert_eq!(trace(&mut day),trace(&mut minutes));
    assert_eq!(trace(&mut day).0.len(),2);
    // 抹去这两样之后，core 也逐字节相同。
    for g in [&mut day,&mut minutes]{
        g.inputs.clear();
        g.offset=0;
        let rows=plain(g);
        g.events=Default::default();
        for row in rows{g.events.push(row);}
    }
    assert!(differing(&day,&minutes,&c).is_empty());
}

#[test]
fn midrun_save_load_across_different_thread_counts(){
    let c=county();
    let (mut broken,mut straight)=(start(&c,4),start(&c,8));
    std::thread::scope(|scope|{
        scope.spawn(||walk(&c,&mut straight,6));
        walk(&c,&mut broken,3);
        let saved=broken.blocks(&c).unwrap();
        let mut loaded=Game::from_blocks(&c,&saved).unwrap();
        loaded.restore_indexes(&c).unwrap();
        assert!(loaded.blocks(&c).unwrap()==saved);
        assert_eq!(loaded.exec_config().threads,1);
        loaded.set_exec_config(config(1));
        walk(&c,&mut loaded,3);
        broken=loaded;
    });
    assert_eq!(differing(&broken,&straight,&c),Vec::<String>::new());
    assert!(broken.events[..]==straight.events[..]);
    // 链按日重起，读档之后的几天照样逐日对得上。
    assert_eq!(trace(&mut broken).0,trace(&mut straight).0[3..]);
    broken.verify_invariants(&c).unwrap();
}

// 各分量各取一位手头没事、够得着某份存量的人。
fn idle_people(c:&County,g:&Game)->BTreeMap<u32,Vec<(Person,String,String)>>{
    let mut out=BTreeMap::<_,Vec<_>>::new();
    for i in g.actors().ids(){
        let a=&g.actors()[i];
        let Some(source)=c.geo.reach(a.location()).find(|s|c.geo.by_name.contains_key(&s.unit)) else{continue};
        if a.activity().is_none()&&a.autonomous.is_some(){out.entry(c.shard_map.at(a.location()).0).or_default().push((i,source.unit.clone(),source.product.clone()));}
    }
    out
}
fn tie(c:&County,g:&Game,i:Person,at:i64)->[u8;32]{
    Sha256::digest(format!("{}|activity|{}|{at}|activity_tie",c.seed,g.actors().name(i))).into()
}
// 只推进一分钟，报出哪一处故障。
fn minute(c:&County,g:&mut Game,at:i64)->Option<Trouble>{
    std::thread::scope(|scope|{
        let mut crew=crew(g,c,None,scope);
        g.minute=at;
        crew.pass_minute(g,c,at%c.parameters.tick==0,&mut None).err()
    })
}

#[test]
fn deterministic_fault_and_panic_selection_across_threads(){
    #[derive(Copy,Clone,PartialEq,Debug)]
    enum Defect{Panic,Fault}
    use Defect::*;
    let (c,g)=world(0,0);
    let homes=idle_people(&c,&g);
    assert!(homes.len()>=3);
    let at=g.minute+1;
    // 三个分量各一位，按抽签先后排，故障安在不同的先后上，报出的必须跟着走。
    let mut people:Vec<_>=homes.values().take(3).map(|rows|rows[0].clone()).collect();
    people.sort_by_key(|p|tie(&c,&g,p.0,at));
    let mut reported=BTreeSet::new();
    for plan in [[Some(Panic),Some(Panic),Some(Panic)],[None,Some(Panic),Some(Panic)],[Some(Fault),Some(Fault),None],[None,Some(Fault),Some(Fault)],
        [Some(Fault),Some(Panic),None],[Some(Fault),Some(Fault),Some(Panic)],[Some(Panic),Some(Fault),Some(Panic)]]{
        // 有 panic 只报 panic，其中取步骤最早的。结算一律早于决策。
        let kind=if plan.contains(&Some(Panic)){Panic}else{Fault};
        let k=plan.iter().position(|d|*d==Some(kind)).unwrap();
        let who=people[k].0;
        let order=tie(&c,&g,who,at);
        for n in [1,2,4,8]{
            let mut g=start(&c,n);
            for ((i,unit,product),defect) in people.iter().zip(plan){
                let id=g.actors().name(*i).to_owned();
                match defect{
                    // 结算时去取一份不存在的存量。
                    Some(Panic)=>g.begin(&c,&id,Action::Ingest{from:Source::Field(unit.clone(),"nothing".into()),resource:product.clone(),qty:1},at).unwrap(),
                    // 决策时查不到自己在哪里。
                    Some(Fault)=>{g.corrupt_site(&id,String::new());g.wake(&id,at);}
                    None=>{}
                }
            }
            let found=minute(&c,&mut g,at).expect("fault");
            assert_eq!(found.fault.step,if kind==Panic{Step::Settle(order)}else{Step::Decide(order)},"{plan:?} on {n} threads");
            assert_eq!((found.cluster,found.fatal),(c.clusters.of(g.actors()[who].location()).0,kind==Panic));
            assert_eq!(found.fault.cause=="Panic",kind==Panic);
            assert!(g.all_home());
            // 各分量都走完了自己的这一分钟，不因别处先出错而停下。
            for ((i,..),defect) in people.iter().zip(plan){
                if defect.is_some(){assert!(g.events.iter().any(|e|e["actor"]==g.actors().name(*i)&&e["cause"]!=Value::Null),"{plan:?} on {n} threads");}
            }
            reported.insert((format!("{plan:?}"),format!("{:?}",found.fault.step),found.cluster,found.fault.cause));
            // 片都还在，同一个世界可以接着借、接着还。
            if kind==Fault{for (i,..) in &people{let site=c.geo.name(g.actors()[*i].location()).to_owned();let id=g.actors().name(*i).to_owned();g.corrupt_site(&id,site);}assert!(minute(&c,&mut g,at+1).is_none());}
        }
    }
    assert_eq!(reported.len(),7);
}

// 节拍半途出错的世界整个作废，几处同时出错时报人物编号最小的。节拍里没有守卫，panic 只由外壳接住。
#[test]
fn a_broken_beat_is_fatal_whichever_thread_met_it(){
    let (mut c,g)=world(0,0);
    let mut dying:Vec<_>=idle_people(&c,&g).values().take(3).map(|rows|rows[0].0).collect();
    dying.sort();
    for i in &dying{
        let need=c.residents.get_mut(g.actors().name(*i)).unwrap().body.needs.iter_mut().find(|n|n.lethal.is_some()).unwrap();
        need.severity=need.lethal.unwrap();
    }
    let run=|c:&County,n:usize,panics:bool,whole:bool|{
        let mut g=start(c,n);
        let at=g.minute+c.parameters.tick-g.minute%c.parameters.tick;
        if whole{
            assert!(g.advance(c,at,None).is_err()&&g.panicked&&g.all_home());
            assert_eq!(g.halt.as_ref().unwrap()["cause"]=="Panic",panics);
            return Default::default();
        }
        let found=minute(c,&mut g,at).expect("fault");
        assert!(found.fatal&&g.all_home());
        assert_eq!((found.fault.cause=="Panic",found.fault.step.clone()),(panics,Step::Tick(dying[0])));
        (format!("{:?}",found.fault.step),found.cluster,found.fault.cause)
    };
    for panics in [true,false]{
        // 数值溢出直接 panic，缺规则是查得出的错。
        if panics{c.reshape["matter"]["gramsPerKg"]=json!(i64::MAX);}else{c.reshape["cognition"]=Value::Null;}
        let one=run(&c,1,panics,false);
        for n in [2,4,8]{assert_eq!(run(&c,n,panics,false),one);}
        for n in [1,4]{run(&c,n,panics,true);}
    }
}

// 受控席位在收信时可能已有答复。它随本人进出外壳：节拍不得盖掉，本人做完事才改写。
#[test]
fn the_watched_answer_travels_with_its_shell(){
    let c=county();
    let [one,four]=[1,4].map(|n|{
        let mut g=start(&c,n);
        let people=idle_people(&c,&g);
        let me=people.values().last().unwrap()[0].0;
        let id=g.actors().name(me).to_owned();
        let at=g.minute+1;
        let pass=|g:&mut Game,at:i64|{
            let mut answer=Some(Err(Rejection("earlier",json!({"n":1}))));
            std::thread::scope(|scope|{
                let mut crew=crew(g,&c,Some(&id),scope);
                g.minute=at;
                crew.pass_minute(g,&c,at%c.parameters.tick==0,&mut answer).unwrap();
            });
            answer.unwrap().map_err(|Rejection(code,_)|code)
        };
        let away=pass(&mut g,at);
        assert_eq!(away,Err("earlier"),"nobody finished anything");
        // 归还之后仍在原主手里，不留在外壳里。
        g.interrupt(&c,&id).unwrap();
        g.cancel_wake(me);
        g.begin(&c,&id,Action::Wait,at+1).unwrap();
        assert!(pass(&mut g,at+1).is_ok(),"{n} threads");
        // 整次推进的答复也与单线程相同。
        g.interrupt(&c,&id).unwrap();
        g.cancel_wake(me);
        g.begin(&c,&id,Action::Wait,at+30).unwrap();
        let answer=g.advance(&c,at+30,Some(&id)).unwrap();
        assert_eq!(g.minute,at+30);
        (answer,g.blocks(&c).unwrap())
    });
    assert!(one==four);
}

#[test]
fn an_earlier_answer_outlives_a_beat_that_strikes_the_watched_person(){
    let (mut c,g)=world(0,0);
    let id=g.actors().name(idle_people(&c,&g).values().last().unwrap()[0].0).to_owned();
    let need=c.residents.get_mut(&id).unwrap().body.needs.iter_mut().find(|n|n.lethal.is_some()).unwrap();
    need.severity=need.lethal.unwrap();
    for n in [1,4]{
        for earlier in [false,true]{
            let mut g=start(&c,n);
            let at=g.minute+c.parameters.tick-g.minute%c.parameters.tick;
            let mut answer=earlier.then(||Err(Rejection("earlier",Value::Null)));
            std::thread::scope(|scope|{
                let mut crew=crew(&g,&c,Some(&id),scope);
                g.minute=at;
                crew.pass_minute(&mut g,&c,true,&mut answer).unwrap();
            });
            assert!(g.actors()[&id].lost&&g.stopped);
            match answer.unwrap(){
                Ok(facts)=>assert!(!earlier&&facts["reason"]==c.death.as_str(),"{facts}"),
                Err(Rejection(code,_))=>assert!(earlier&&code=="earlier"),
            }
        }
    }
}

// 节拍那一分钟，凡有人在的簇都要走到。平常的分钟只叫有事的。
#[test]
fn every_inhabited_cluster_is_astir_on_a_beat(){
    let (c,g)=world(0,0);
    let astir=|beat|g.astir(beat).map(|site|c.clusters.of(site).0).collect::<BTreeSet<_>>();
    let inhabited:BTreeSet<_>=g.actors().ids().map(|i|c.clusters.of(g.actors()[i].location()).0).collect();
    assert_eq!(astir(true),inhabited);
    assert!(astir(false).len()<inhabited.len());
}

#[test]
fn pool_drop_and_phases_merge_cleanly(){
    // 四件活非得同在四个线程手里才放行，等不齐就报错，不死等。
    let meet=|met:&AtomicUsize,all:usize|{
        met.fetch_add(1,SeqCst);
        let since=Instant::now();
        while met.load(SeqCst)<all{assert!(since.elapsed()<Duration::from_secs(20),"no parallel hands");std::thread::yield_now();}
    };
    for round in 0..40{
        let met=AtomicUsize::new(0);
        let mut items:Vec<(usize,usize)>=(0..4).map(|k|(k,0)).collect();
        std::thread::scope(|scope|{
            let mut pool=ClusterPool::new(scope,4,|item:&mut (usize,usize)|{
                item.1+=1;
                if item.1==1{meet(&met,4);}
                if item.1==3&&item.0==round%4{panic!("injected {round}");}
            });
            for wave in 1..=5{
                let out=catch_unwind(AssertUnwindSafe(||pool.run(&mut items,|_|true,|x|x.0)));
                assert_eq!(out.is_err(),wave==3);
                // 一件不丢，一件不重，panic 那件也交回来。
                items.sort();
                assert_eq!(items,(0..4).map(|k|(k,wave)).collect::<Vec<_>>());
            }
            // 没选中的不动。
            pool.run(&mut items,|x|x.0>1,|x|x.0);
            items.sort();
            assert_eq!(items,[(0,5),(1,5),(2,6),(3,6)]);
        });
    }
    // 外壳里恐慌之后，同一次推进的线程照样收得回来，换一个世界接着跑。
    let c=county();
    for n in [2,4,8]{
        let mut g=start(&c,n);
        let (i,unit,product)=idle_people(&c,&g).into_values().next().unwrap()[0].clone();
        let id=g.actors().name(i).to_owned();
        let at=g.minute+1;
        g.begin(&c,&id,Action::Ingest{from:Source::Field(unit,"nothing".into()),resource:product,qty:1},at).unwrap();
        assert!(g.advance(&c,at+60,None).is_err()&&g.panicked&&g.all_home());
        assert_eq!(g.halt.as_ref().unwrap()["cause"],"Panic");
    }
    // 各阶段次数与单线程相同，工作线程记下的一次不少。
    let calls=|n:usize|{
        let mut g=start(&c,n);
        let timing=phases::begin(true);
        walk(&c,&mut g,1);
        let report=phases::finish(timing).unwrap();
        ["parts","projectionDetails","settlementDetails"].iter().flat_map(|t|report[t].as_object().unwrap().clone())
            .map(|(name,row)|(name,row["calls"].as_u64().unwrap())).collect::<BTreeMap<_,_>>()
    };
    let one=calls(1);
    assert!(one.values().filter(|&&n|n>0).count()>10,"{one:?}");
    assert_eq!(calls(4),one);
}

// 三种常见的写错法，照样写一遍，线程数对照必须抓得住。写对的那一种在任何线程数下都相同。
#[derive(Copy,Clone,PartialEq,Debug)]
enum Trap{None,ArrivalOrder,SharedCounter,QuotaByThreads}
fn trial(c:&County,threads:usize,trap:Trap)->(Vec<Value>,Vec<u8>){
    let mut g=start(c,threads);
    g.minute+=1;
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let mut shells:Vec<_>=parts.iter().map(|p|take_component_shell(&mut g,c,p,true)).collect();
    let (last,arrived,counter)=(AtomicBool::new(false),Mutex::new(vec![]),AtomicU64::new(0));
    let work=|shell:&mut LocalGameShell|{
        let k=shell.component.0;
        // 多线程时故意让头一件等第二件先做完，把先后颠倒过来。
        if k==0&&threads>1{
            let since=Instant::now();
            while !last.load(SeqCst){assert!(since.elapsed()<Duration::from_secs(20));std::thread::yield_now();}
        }
        let g=&mut shell.game;
        let cluster=parts[k as usize].clusters[0];
        g.activate(c.clusters.mask(ClusterId(cluster)));
        g.diary_mut().cluster=cluster;
        g.mark(||Step::Open);
        let site=c.geo.names.iter().map(|n|c.geo.by_name[n]).find(|&s|c.clusters.of(s).0==cluster).unwrap();
        let number=match trap{
            Trap::SharedCounter=>counter.fetch_add(1,SeqCst),
            _=>(site.0 as u64)<<32|g.ledger().ids().site_msg_seq(site),
        };
        let quota=if trap==Trap::QuotaByThreads{parts.len()/threads}else{parts.len()};
        let row=json!({"seq":g.seq(),"kind":"event","ok":false,"code":format!("{site:?}"),"number":number,"admitted":(k as usize)<quota});
        if trap==Trap::ArrivalOrder{arrived.lock().unwrap().push(row);}else{g.log_event(c,row);}
        g.confine(None);
        if k==1{last.store(true,SeqCst);}
    };
    std::thread::scope(|scope|ClusterPool::new(scope,threads,&work).run(&mut shells,|_|true,|s|s.component));
    return_component_shells(&mut g,c,&mut shells);
    for row in arrived.into_inner().unwrap(){g.log_event(c,row);}
    assert_eq!(g.events.len(),parts.len());
    (g.events.to_vec(),g.blocks(c).unwrap().remove("core").unwrap())
}
#[test]
fn determinism_gate_catches_injected_faults(){
    let c=county();
    let right=trial(&c,1,Trap::None);
    for n in COUNTS{assert!(trial(&c,n,Trap::None)==right,"{n} threads");}
    for trap in [Trap::ArrivalOrder,Trap::SharedCounter,Trap::QuotaByThreads]{
        let (one,four)=(trial(&c,1,trap),trial(&c,4,trap));
        assert!(one.0!=four.0&&one.1!=four.1,"{trap:?} slipped through");
    }
}
