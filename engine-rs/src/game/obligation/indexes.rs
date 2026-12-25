//! 约定索引的反证与增长阶基准。对照值一律由 live 与 history 朴素遍历或到期规则推出。
//! 只调用基线已有的入口，同一份文件可放到基线提交上跑 A 侧。
use super::*;

fn ids<'a>(rows:impl Iterator<Item=&'a Agreement>)->Vec<String>{rows.map(|r|r.id.clone()).collect()}

fn compare(g:&Game,c:&County){
    g.obligations.verify_index().unwrap();
    g.verify_agreements(c).unwrap();
    let book=&g.obligations;
    assert_eq!(g.next_agreement(),book.live().map(Agreement::due).min());
    for id in c.residents.keys(){
        let site=g.actors()[id].site();
        assert_eq!(ids(g.personal_agreements(id)),ids(book.live().chain(&book.history).filter(|r|r.party(id))));
        assert_eq!(ids(g.expired_invitations(id)),ids(book.history.iter().filter(|r|r.expired&&r.issuer!=*id&&r.place==*site)));
        assert_eq!(ids(book.receiving(id)),ids(book.live().filter(|r|r.issuer==*id&&r.status=="active")));
        assert_eq!(book.has_assignment(id),book.live().any(|r|r.counterparty.as_ref()==Some(id)));
    }
}

// 约号由发约地点与当地序号拼成，发约人始终在同一处。
fn tag(g:&Game,issuer:&str,n:u64)->String{format!("a_{}_{n}",g.actors()[issuer].location().0)}

struct Scene{c:County,g:Game,issuer:String,workers:[String;2],point:String,good:String,step:i64}

// 约号与到期先后相反：第 i 份在 (8-i) 步到期。四步等于一个历史窗口，后几步必然裁剪。
// 第 2 份接单后第 3 步违约，第 3 份的承约人随后退出，故第 0 刻就有一条已取消的历史。
fn scene()->Scene{
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let able=c.residents.keys().filter(|id|g.actors()[*id].able(&c)).cloned().collect::<Vec<_>>();
    let (issuer,point,good)=able.iter().find_map(|id|{
        let (point,goods)=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next()?;
        Some((id.clone(),point,goods[0].clone()))
    }).unwrap();
    let mut others=able.into_iter().filter(|id|*id!=issuer);
    let workers=[others.next().unwrap(),others.next().unwrap()];
    let step=c.parameters.history/4;
    assert!(step>1);
    for i in 0..8{
        let mut offer=Selection::default();
        offer.targets.extend([("source".into(),point.clone()),("want".into(),good.clone())]);
        offer.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),(8-i)*step),("duration".into(),3*step)]);
        assert_eq!(g.mutate_obligation(&c,&issuer,"obligation.post",&offer).unwrap()["id"],tag(&g,&issuer,i as u64+1));
    }
    let (site,pos)=(g.actors()[&issuer].site().clone(),g.actors()[&issuer].pos().clone());
    for (worker,key) in workers.iter().zip([2,3].map(|n|tag(&g,&issuer,n))){
        g.land(&c,worker,site.clone(),pos.clone(),None);
        g.mutate_obligation(&c,worker,"obligation.accept",&choose(&key)).unwrap();
        compare(&g,&c);
    }
    g.terminate_agreements(&c,&workers[1]).unwrap();
    compare(&g,&c);
    Scene{c,g,issuer,workers,point,good,step}
}
fn choose(key:&str)->Selection{
    let mut s=Selection::default();
    s.targets.insert("id".into(),key.into());
    s
}
fn reload(g:&Game,c:&County)->Game{
    let mut out:Game=serde_json::from_slice(&serde_json::to_vec(g).unwrap()).unwrap();
    out.restore_indexes(c).unwrap();
    out
}

#[test]
fn due_history_and_party_indexes_survive_trim_and_reload(){
    let Scene{c,mut g,issuer,workers,step,..}=scene();
    let no=[0,1,2,3,4,5,6,7,8,9].map(|n|tag(&g,&issuer,n));
    let numbers=|list:&[usize]|list.iter().map(|&n|no[n].clone()).collect::<Vec<_>>();
    let start=g.minute;
    let history=|g:&Game|ids(g.obligations.history.iter());
    assert_eq!(history(&g),numbers(&[3]));
    // 一次越过第 1 至 3 步：8、7、6 过期，2 违约。关闭仍按约号，不按到期先后。
    g.minute=start+3*step;
    g.expire_agreements(&c).unwrap();
    compare(&g,&c);
    assert_eq!(history(&g),numbers(&[3,2,6,7,8]));
    assert_eq!(g.next_agreement(),Some(start+4*step));
    // 历史里的约仍说明原因；从未有过的约号只回一般拒因。
    let refuse=|g:&mut Game,key:&str|g.mutate_obligation(&c,&workers[0],"obligation.accept",&choose(key)).unwrap_err();
    g.minute=start;
    assert_eq!(refuse(&mut g,&no[8]),"why_accept_expired");
    assert_eq!(refuse(&mut g,&no[2]),"why_delivery_expired");
    assert_eq!(refuse(&mut g,&no[3]),REFUSED);
    assert_eq!(refuse(&mut g,&no[9]),REFUSED);
    // 连续运行与途中存读档，每一步都须逐字节相同。
    let mut loaded=reload(&g,&c);
    for (at,first) in [(4,3),(5,2),(7,2),(8,5)]{
        for g in [&mut g,&mut loaded]{
            g.minute=start+at*step;
            g.expire_agreements(&c).unwrap();
            compare(g,&c);
            assert_eq!(history(g)[0],no[first],"step {at}");
        }
        assert!(serde_json::to_vec(&g).unwrap()==serde_json::to_vec(&loaded).unwrap(),"step {at}");
        loaded=reload(&loaded,&c);
        compare(&loaded,&c);
    }
    assert!(g.obligations.is_empty()&&g.next_agreement().is_none());
    g.minute=start;
    assert_eq!(refuse(&mut g,&no[8]),REFUSED,"trimmed agreement stayed reachable");
}

#[test]
fn unfilled_lookup_stops_at_the_requested_time(){
    let Scene{c,mut g,issuer,workers,point,good,step}=scene();
    let place=g.actors()[&issuer].site().clone();
    let start=g.minute;
    for at in 1..=3{
        g.minute=start+at*step;
        g.expire_agreements(&c).unwrap();
    }
    // 第 3 步的违约不算无人应征，但同刻过期的第 6 份算。边界时刻本身不算在 since 之后。
    for (since,found) in [(start,true),(start+3*step-1,true),(start+3*step,false)]{
        assert_eq!(g.previously_unfilled(&issuer,&place,&point,&good,since),found,"since {since}");
        assert!(!g.previously_unfilled(&workers[0],&place,&point,&good,since));
    }
    // 末条是没有过期旗标的历史时，仍须越过它找到更早的过期约；早于 since 的不得算入。
    g.minute+=1;
    g.terminate_agreements(&c,&issuer).unwrap();
    compare(&g,&c);
    assert!(g.previously_unfilled(&issuer,&place,&point,&good,start+3*step-1));
    assert!(!g.previously_unfilled(&issuer,&place,&point,&good,start+3*step));
}

#[test]
fn loading_rejects_history_that_breaks_index_order(){
    let Scene{c,mut g,issuer,step,..}=scene();
    g.minute+=step;
    g.expire_agreements(&c).unwrap();
    compare(&g,&c);
    let check=|rows:Vec<Agreement>|{
        let mut bad=reload(&g,&c);
        bad.obligations.history=History::default();
        for row in rows{bad.obligations.history.push_back(row);}
        let bad=reload(&bad,&c);
        bad.obligations.verify_index().unwrap();
        bad.verify_agreements(&c)
    };
    let rows=g.obligations.history.iter().cloned().collect::<Vec<_>>();
    assert_eq!(rows.len(),2);
    assert!(rows[0].closed_at_minute<rows[1].closed_at_minute);
    check(rows.clone()).unwrap();
    let mut twice=rows.clone();twice[1].id.clone_from(&rows[0].id);
    let mut open=rows.clone();open[1].id=tag(&g,&issuer,1);
    for bad in [vec![rows[1].clone(),rows[0].clone()],twice,open]{
        assert!(check(bad).unwrap_err().contains("disordered closed agreement"));
    }
}

// 只在云上手动跑：每人名下的约数固定，只放大全县约数。
#[test]
#[ignore]
fn agreement_lookup_growth(){
    use std::{hint::black_box,time::Instant};
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let row=|n:usize,live:bool|Agreement{id:format!("a_0_{n}"),issuer:format!("p{}",n/4),counterparty:Some(format!("q{}",n/4)),
        place:"market".into(),deliver:Delivery{resource:"food".into(),qty:2,source:None,receiver:format!("p{}",n/4)},
        reward:Reward{resource:"coin".into(),qty:1,account:None,purpose:None},remaining:0,created_at_minute:0,
        expires_at_minute:n as i64+1,duration:1,deadline_minute:Some(n as i64+1),status:if live{"active"}else{"fulfilled"}.into(),
        closed_at_minute:(!live).then_some(n as i64),expired:false};
    for size in [1_000,10_000,100_000]{
        let mut g=Game::new(&c);
        let book=&mut g.obligations;
        for n in 0..size{
            let r=row(size+n,true);
            book.adopt(r);
            book.history.push_back(row(n,false));
        }
        book.restore();
        let timed=|work:&mut dyn FnMut(usize)|{
            let start=Instant::now();
            for n in 0..100{work(n*size/100);}
            start.elapsed().as_secs_f64()*1e4
        };
        let receiving=timed(&mut |n|{assert!(black_box(g.obligations.receiving(&format!("p{}",(size+n)/4)).count())>0);});
        let personal=timed(&mut |n|{assert!(black_box(g.personal_agreements(&format!("p{}",n/4)).count())>0);});
        let record=timed(&mut |n|g.obligations.record(row(size+n,true),true));
        println!("AGREEMENT-GROWTH size={size} receiving_us={receiving:.3} personal_us={personal:.3} record_us={record:.3}");
    }
}
