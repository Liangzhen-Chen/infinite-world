//! 逐簇严格隔离与划片无关的验收。期望值一律由另一种划分、另一种先后或全县一处推出，不取现有输出。
use super::*;
use crate::{game::{Action,Game},index::Person,ledger::{Leg,Source},save::assert_f0_state_and_behavior_equivalent as same,
    shard::{legal_shard_partitions,merged_shard_partition,shell::{return_component_shells,take_component_shell,LocalGameShell},tests::world,ShardMap,CROSS_CLUSTER_VIOLATION},view::Selection};
use std::panic::{catch_unwind,AssertUnwindSafe};

fn split_by(map:impl FnOnce(&County)->ShardMap)->(County,Game){
    let (mut c,_)=world(0,0);
    c.shard_map=map(&c);
    let mut g=Game::new(&c);
    g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
    (c,g)
}
fn blocked<T>(f:impl FnOnce()->T)->bool{
    catch_unwind(AssertUnwindSafe(f)).err().is_some_and(|why|why.downcast_ref::<String>().is_some_and(|m|m.contains(CROSS_CLUSTER_VIOLATION)))
}
fn board(c:&County,g:&mut Game,parts:&[ExecComponent])->Vec<LocalGameShell>{parts.iter().map(|p|take_component_shell(g,c,p,true)).collect()}
fn enter(c:&County,shell:&mut LocalGameShell,k:ClusterId){
    shell.game.activate(c.clusters.mask(k));
    shell.game.diary_mut().cluster=k.0;
}
fn part_of(c:&County,parts:&[ExecComponent],k:ClusterId)->usize{parts.iter().position(|p|p.clusters.contains(&k.0)).filter(|_|(k.0 as usize)<c.clusters.cluster_sites.len()).unwrap()}
// 每簇一处取得出实物的存量。
fn taps(c:&County)->Vec<(ClusterId,&crate::data::Source)>{
    let mut out=BTreeMap::new();
    for s in c.sources.values().flatten().filter(|s|s.qty.parse::<i128>().is_ok_and(|n|n>9)){
        if let Some(site)=c.shard_map.site(&s.unit){out.entry(c.clusters.of(site)).or_insert(s);}
    }
    out.into_iter().collect()
}
fn stash(s:&crate::data::Source,owner:&str,place:&str,qty:i64)->Leg{
    Leg{from:Source::Field(s.unit.clone(),s.stock.clone()),resource:s.product.clone(),qty:qty.into(),to:Some((owner.to_owned(),Some(place.to_owned())))}
}
// 拿随身的钱换一件货的单。
fn bid(c:&County,g:&Game,id:&str,minutes:i64)->Option<Selection>{
    let (key,have)=g.ledger().held(id).find(|(k,l)|c.items[&l.resource].medium&&g.can_pay(c,id,k,l)).map(|(k,l)|(k.clone(),l.resource.clone()))?;
    let want=c.items.iter().find(|(k,it)|it.trade&&!it.medium&&**k!=have)?.0.clone();
    let mut offer=Selection{lot:Some((id.to_owned(),key)),..Default::default()};
    offer.targets.insert("want".into(),want);
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),minutes)]);
    Some(offer)
}
// 同处一地、互不同户的两人，前一位手头有钱。另有一处远在别的片。
fn pair(c:&County,g:&Game)->([String;2],Person){
    let ids:Vec<_>=g.actors().ids().filter(|&i|g.actors()[i].able(c)).collect();
    let (a,b)=ids.iter().find_map(|&a|{
        bid(c,g,g.actors().name(a),1)?;
        ids.iter().find(|&&b|a!=b&&g.actors()[a].location()==g.actors()[b].location()&&!g.actors()[a].shares_household(&g.actors()[b])).map(|&b|(a,b))
    }).expect("two neighbours under one roof");
    let far=*ids.iter().find(|&&i|g.actors().shard_of(i)!=g.actors().shard_of(a)).unwrap();
    ([a,b].map(|i|g.actors().name(i).to_owned()),far)
}
fn send_away(c:&County,g:&mut Game,id:&str,beside:Person){
    let (place,pos)=(g.actors()[beside].site().clone(),g.actors()[beside].pos().clone());
    g.land(c,id,place,pos,None);
}
fn load(s:&crate::data::Source,owner:&str,qty:i64)->Leg{stash(s,owner,&s.unit,qty)}

// 划片只是账本怎样分册，不是世界的规则。十天里天天相同：
// 正式各片各成一个分量；全县一片一个分量，八十一簇只靠掩码隔开；并成三片，一片几簇；随意三片，一簇横跨几片。
#[test]
fn shard_boundary_permutation_state_and_behavior_equivalent(){
    let mut worlds=[world(0,0),world(1,0),split_by(|c|merged_shard_partition(c,3)),split_by(|c|legal_shard_partitions(c,3,5))];
    let parts:Vec<_>=worlds.iter().map(|(c,_)|compute_exec_components(&c.clusters,&c.shard_map)).collect();
    let all=worlds[0].0.clusters.cluster_sites.len();
    assert!(all>worlds[0].0.shard_map.len()&&parts[0].len()==worlds[0].0.shard_map.len()&&parts[0].len()>1);
    assert!(parts[1].len()==1&&parts[1][0].clusters.len()==all&&worlds[1].0.shard_map.len()==1);
    assert!(parts[2].len()==3&&parts[2].iter().all(|p|p.shards.len()==1&&p.clusters.len()>1));
    assert!(parts[3].iter().any(|p|p.shards.len()>1));
    let mut most=0;
    for day in 1..=10{
        std::thread::scope(|scope|for (c,g) in &mut worlds{
            scope.spawn(move||assert_eq!(g.step(c,c.day)["result"],"ok","day {day}"));
        });
        let [(c,first),rest@..]=&worlds;
        for (_,g) in rest{same(first,g,c);}
        most=most.max(first.offers().len());
    }
    let [(c,first),rest@..]=&worlds;
    assert!(first.metrics.accept>0&&first.metrics.walk>0&&first.metrics.expired>0);
    // 挂单峰值按全县数，与怎样分片无关，也不少于每天收尾时真挂着的张数。
    assert!(most>0&&first.metrics.peak_open>=most);
    for (c,g) in rest{
        assert_eq!(g.metrics.peak_open,first.metrics.peak_open);
        g.verify_invariants(c).unwrap();
    }
    first.verify_invariants(c).unwrap();
}

// 发约人在别的片，活着的可以授，故去的不可授，生死都看户籍。
#[test]
fn grants_ask_the_register_about_a_distant_issuer(){
    let (c,mut g)=world(0,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let (at,alive,gone,point,good)=parts.iter().enumerate().find_map(|(k,p)|{
        let mut away=g.actors().ids().filter(|&i|!p.shards.contains(&g.actors().shard_of(i)));
        let (alive,gone)=(away.next()?,away.next()?);
        let (point,good)=p.shards.iter().flat_map(|&s|c.shard_map.sites_in(s)).find_map(|&site|{
            let point=c.geo.name(site);
            c.sources.get(point)?.iter().find(|r|g.grantable(&c,g.actors().name(alive),point,&r.product)).map(|r|(point.to_owned(),r.product.clone()))
        })?;
        Some((k,alive,gone,point,good))
    }).expect("open ground away from two people");
    let [alive,gone]=[alive,gone].map(|i|g.actors().name(i).to_owned());
    assert!(g.grantable(&c,gone.as_str(),&point,&good));
    g.mark_lost(&c,&gone,format!("corpse_{gone}"),None,false).unwrap();
    g.post_mail(&c);
    let mut shell=take_component_shell(&mut g,&c,&parts[at],true);
    enter(&c,&mut shell,c.clusters.of(c.shard_map.site(&point).unwrap()));
    for (who,open) in [(&alive,true),(&gone,false)]{
        assert!(shell.game.actors().nearby(shell.game.actors().id(who)).is_none());
        assert_eq!(shell.game.grantable(&c,who.as_str(),&point,&good),open,"{who}");
    }
    return_component_shells(&mut g,&c,&mut [shell]);
}

// 死者在同片的邻簇、在别的片都还有货。外壳里只动眼前的，其余各发一封信，下一分钟全数归到遗产户。
#[test]
fn an_estate_scattered_over_clusters_is_gathered_without_loss(){
    let (c,mut g)=world(0,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let (_,tap)=taps(&c)[0];
    let spot=|k:u32|c.geo.name(c.clusters.cluster_sites[k as usize][0]).to_owned();
    let (me,home,beside,away)=g.actors().ids().find_map(|i|{
        let k=c.clusters.of(g.actors()[i].location());
        let here=&parts[part_of(&c,&parts,k)].clusters;
        let near=*here.iter().find(|&&t|t!=k.0)?;
        let far=(0..c.clusters.cluster_sites.len() as u32).find(|t|!here.contains(t))?;
        Some((i,k,spot(near),spot(far)))
    }).expect("someone with a second cluster in the shard");
    let id=g.actors().name(me).to_owned();
    let corpse=format!("corpse_{id}");
    g.post(&c,&[stash(tap,&id,&beside,2),stash(tap,&id,&away,3)]).unwrap();
    let totals=g.ledger().opening_totals(&c).unwrap();
    let whole:i128=g.ledger().held(&id).map(|(_,l)|l.qty).sum();
    let mut shells=board(&c,&mut g,&parts);
    let shell=&mut shells[part_of(&c,&parts,home)];
    enter(&c,shell,home);
    shell.game.mark_lost(&c,&id,corpse.clone(),None,false).unwrap();
    return_component_shells(&mut g,&c,&mut shells);
    assert_eq!(g.ledger().held(&id).map(|(_,l)|l.qty).sum::<i128>(),5);
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),totals);
    g.verify_invariants(&c).unwrap();
    // 全县一处处理同一件事，各发几封信、盘面如何都一样。
    let (_,mut plain)=world(0,0);
    plain.post(&c,&[stash(tap,&id,&beside,2),stash(tap,&id,&away,3)]).unwrap();
    plain.mark_lost(&c,&id,corpse.clone(),None,false).unwrap();
    plain.post_mail(&c);
    assert!(g.blocks(&c).unwrap()==plain.blocks(&c).unwrap());
    g.minute+=1;
    g.deliver_mail(&c,None,&mut None).unwrap();
    assert!(g.ledger().held(&id).next().is_none());
    assert_eq!(g.ledger().held(&corpse).map(|(_,l)|l.qty).sum::<i128>(),whole);
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),totals);
}

// 各片同一分钟各有一份约到期。谁先走完都一样，也与不经外壳、全县按约号依次关闭相同。
#[test]
fn components_closing_agreements_in_one_minute_commute(){
    #[derive(Copy,Clone,PartialEq)]
    enum Way{Plain,Forth,Back}
    let run=|k:u32,way:Way|{
        let ((c,mut g),(official,_))=(world(k,0),world(0,0));
        let mut deals=BTreeMap::new();
        for id in official.residents.keys(){
            let part=official.shard_map.at(g.actors()[id].location());
            if deals.contains_key(&part)||!g.actors()[id].able(&c){continue;}
            let Some((point,goods))=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next() else{continue};
            let mut deal=Selection::default();
            deal.targets.extend([("source".into(),point),("want".into(),goods[0].clone())]);
            deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),1),("duration".into(),c.parameters.turn)]);
            if let Ok(made)=g.mutate_obligation(&c,id,"obligation.post",&deal){deals.insert(part,(id.clone(),made["id"].as_str().unwrap().to_owned()));}
        }
        // 约号的先后须与片的先后不同，否则看不出归并次序。
        assert!(deals.len()>1&&!deals.values().map(|d|&d.1).is_sorted());
        g.minute=g.next_agreement().unwrap();
        g.deliver_mail(&c,None,&mut None).unwrap();
        let parts=compute_exec_components(&c.clusters,&c.shard_map);
        if way==Way::Plain{
            g.pass_minute(&c,None,&mut None,&mut false).unwrap();
            g.post_mail(&c);
        }else{
            let mut shells=board(&c,&mut g,&parts);
            let mut order:Vec<_>=(0..shells.len()).collect();
            if way==Way::Back{order.reverse();}
            for n in order{
                for &k in &parts[n].clusters{
                    enter(&c,&mut shells[n],ClusterId(k));
                    shells[n].game.pass_minute(&c,None,&mut None,&mut false).unwrap();
                }
            }
            return_component_shells(&mut g,&c,&mut shells);
        }
        for (id,key) in deals.values(){assert!(g.personal_agreements(id).any(|r|r.id==*key&&r.status!="open"),"{key}");}
        g.verify_invariants(&c).unwrap();
        (c,g)
    };
    let (c,plain)=run(0,Way::Plain);
    for (k,way) in [(0,Way::Forth),(0,Way::Back),(1,Way::Forth)]{same(&plain,&run(k,way).1,&c);}
}

// 邻簇这一分钟刚关的约，同一只外壳里的别簇看不见，归还之后才看得见。
#[test]
fn a_closure_next_door_is_unseen_until_the_barrier(){
    let (c,mut g)=world(1,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let (id,key)=c.residents.keys().find_map(|id|{
        if !g.actors()[id].able(&c){return None;}
        let (point,goods)=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next()?;
        let mut deal=Selection::default();
        deal.targets.extend([("source".into(),point),("want".into(),goods[0].clone())]);
        deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
        Some((id.clone(),g.mutate_obligation(&c,id,"obligation.post",&deal).ok()?["id"].as_str().unwrap().to_owned()))
    }).unwrap();
    let home=c.clusters.of(g.actors()[&id].location());
    let next=ClusterId(*parts[0].clusters.iter().find(|&&k|k!=home.0).unwrap());
    let closed=|g:&Game|g.personal_agreements(&id).any(|r|r.id==key&&r.status=="cancelled");
    let mut shell=take_component_shell(&mut g,&c,&parts[0],true);
    enter(&c,&mut shell,home);
    let mut cancel=Selection::default();
    cancel.targets.insert("id".into(),key.clone());
    shell.game.mutate_obligation(&c,&id,"obligation.cancel",&cancel).unwrap();
    assert!(closed(&shell.game));
    enter(&c,&mut shell,next);
    assert!(!closed(&shell.game));
    return_component_shells(&mut g,&c,&mut [shell]);
    assert!(closed(&g));
}

// 一户的货分在两处，同一分钟各被搬空。先后不影响账面，户头照旧收走。
#[test]
fn two_components_emptying_one_household_in_one_minute_commute(){
    let run=|order:Option<[usize;2]>|{
        let (c,mut g)=world(0,0);
        let parts=compute_exec_components(&c.clusters,&c.shard_map);
        let taps=taps(&c);
        let (a,b)=(&taps[0],taps.iter().find(|t|part_of(&c,&parts,t.0)!=part_of(&c,&parts,taps[0].0)).unwrap());
        let house="hh_emptied_twice";
        g.post(&c,&[load(a.1,house,2),load(b.1,house,3)]).unwrap();
        let legs=[a,b].map(|t|{
            let (key,l)=g.ledger().held(house).find(|(_,l)|l.place.as_ref()==Some(&t.1.unit)).unwrap();
            Leg{from:Source::Lot(house.into(),key.clone()),resource:l.resource.clone(),qty:l.qty,to:None}
        });
        if let Some(order)=order{
            let mut shells=board(&c,&mut g,&parts);
            for n in order{
                let k=[a,b][n].0;
                let shell=&mut shells[part_of(&c,&parts,k)];
                enter(&c,shell,k);
                shell.game.post(&c,&legs[n..n+1]).unwrap();
            }
            return_component_shells(&mut g,&c,&mut shells);
        }else{for leg in legs{g.post(&c,&[leg]).unwrap();}}
        assert!(g.ledger().held(house).next().is_none());
        g.verify_invariants(&c).unwrap();
        // 之后照常往来，户头的修订数与版本仍接得上。
        g.post(&c,&[load(a.1,house,1)]).unwrap();
        g.verify_invariants(&c).unwrap();
        // 搬空的那处不留空行，只剩的一处在手就能整户读。
        let mut shell=take_component_shell(&mut g,&c,&parts[part_of(&c,&parts,a.0)],true);
        enter(&c,&mut shell,a.0);
        assert_eq!(shell.game.ledger().held(house).count(),1);
        return_component_shells(&mut g,&c,&mut [shell]);
        g.blocks(&c).unwrap()
    };
    let whole=run(None);
    assert!(run(Some([0,1]))==whole);
    assert!(run(Some([1,0]))==whole);
}

// 同一片里另有别的簇。那边的人读不得也动不得，那边的货整户读即停，挑近处读则看不见。
#[test]
fn direct_access_to_a_neighbouring_cluster_is_refused(){
    let (c,mut g)=world(1,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let everyone:Vec<Person>=g.actors().ids().collect();
    let me=everyone[0];
    let home=c.clusters.of(g.actors()[me].location());
    let peer=*everyone.iter().find(|&&i|c.clusters.of(g.actors()[i].location())!=home).unwrap();
    let (name,mine)=(g.actors().name(peer).to_owned(),g.actors().name(me).to_owned());
    let (_,far)=*taps(&c).iter().find(|(k,_)|*k!=home).unwrap();
    g.post(&c,&[load(far,&mine,1)]).unwrap();
    let key=g.ledger().held(&mine).find(|(_,l)|l.place.as_ref()==Some(&far.unit)).unwrap().0.clone();
    let mut shell=take_component_shell(&mut g,&c,&parts[0],true);
    enter(&c,&mut shell,home);
    let game=&mut shell.game;
    assert!(game.actors().try_actor(me).is_ok()&&game.actors().nearby(peer).is_none());
    assert!(blocked(||{let _=&game.actors()[peer];}));
    assert!(blocked(||{let _=&game.actors()[name.as_str()];}));
    assert!(blocked(||game.actors().find(&name).is_some()));
    assert!(game.actors().aboard().all(|i|c.clusters.of(game.actors()[i].location())==home));
    assert!(blocked(||game.ledger().held(&mine).count()));
    assert!(game.ledger().lot(&mine,&key).is_none());
    assert!(blocked(||game.ledger().carried(&name).count()));
    let leg=load(far,&mine,1);
    let refused=catch_unwind(AssertUnwindSafe(||game.post(&c,&[leg])));
    assert!(refused.map_or(true,|r|r.err()==Some(CROSS_CLUSTER_VIOLATION)));
    // 换到那一簇，两边的看见与看不见恰好对调。
    enter(&c,&mut shell,c.clusters.of(c.shard_map.site(&far.unit).unwrap()));
    assert!(shell.game.actors().nearby(me).is_none()&&shell.game.ledger().lot(&mine,&key).is_some());
    return_component_shells(&mut g,&c,&mut [shell]);
    assert_eq!(g.ledger().held(&mine).filter(|(k,_)|**k==key).count(),1);
    g.verify_invariants(&c).unwrap();
}

// 用坏别人放在眼前的器物，物主远在别处。器物没了，物主本人一点不动。
#[test]
fn breaking_a_distant_owners_tool_leaves_the_owner_alone(){
    let run=|shell:bool|{
        let (c,mut g)=world(0,0);
        let parts=compute_exec_components(&c.clusters,&c.shard_map);
        let me=g.actors().ids().next().unwrap();
        let here=c.clusters.of(g.actors()[me].location());
        let owner=g.actors().ids().find(|&i|c.clusters.of(g.actors()[i].location())!=here).unwrap();
        let [id,owner]=[me,owner].map(|i|g.actors().name(i).to_owned());
        let (tool,rule)=c.usage.rules.iter().find(|(_,r)|!r.days&&r.per>0&&r.into.is_empty()).unwrap();
        let site=g.actors()[me].site().clone();
        g.post(&c,&[Leg{from:Source::Craft,resource:tool.clone(),qty:1,to:Some((owner.clone(),Some(site)))}]).unwrap();
        let find=|g:&Game|g.ledger().held(&owner).find(|(_,l)|l.resource==*tool&&l.place.is_some()).map(|(k,_)|k.clone());
        let used=[(owner.clone(),find(&g).unwrap(),c.scale/rule.per+1)];
        let body=serde_json::to_value(&g.actors()[owner.as_str()].body).unwrap();
        if shell{
            let mut shells=board(&c,&mut g,&parts);
            let shell=&mut shells[part_of(&c,&parts,here)];
            enter(&c,shell,here);
            shell.game.use_pieces(&c,id.as_str(),vec![],&used).unwrap();
            return_component_shells(&mut g,&c,&mut shells);
        }else{g.use_pieces(&c,id.as_str(),vec![],&used).unwrap();}
        assert_eq!((find(&g),g.metrics.broken),(None,1));
        assert_eq!(serde_json::to_value(&g.actors()[owner.as_str()].body).unwrap(),body);
        g.verify_invariants(&c).unwrap();
        g.blocks(&c).unwrap()
    };
    assert!(run(true)==run(false));
}

// 户头在外壳里改过几回，归还后修订数都接着往上走。几只外壳都动过的，与哪一只记下的都不同。
#[test]
fn an_accounts_revision_never_repeats_across_barriers(){
    let (c,mut g)=world(0,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let taps=taps(&c);
    let (a,b)=(&taps[0],taps.iter().find(|t|part_of(&c,&parts,t.0)!=part_of(&c,&parts,taps[0].0)).unwrap());
    let house="hh_revised";
    g.post(&c,&[load(a.1,house,1),load(b.1,house,1)]).unwrap();
    let version=|g:&Game|g.ledger().version(g.ledger().owner(house).unwrap());
    for both in [false,true,false]{
        let mut seen=vec![version(&g)];
        let mut shells=board(&c,&mut g,&parts);
        for t in if both{vec![a,b]}else{vec![a]}{
            let shell=&mut shells[part_of(&c,&parts,t.0)];
            enter(&c,shell,t.0);
            shell.game.post(&c,&[load(t.1,house,1)]).unwrap();
            seen.push(version(&shell.game));
        }
        return_component_shells(&mut g,&c,&mut shells);
        let own=seen.pop().unwrap();
        assert!(own>seen[0]);
        if both{assert!(version(&g)>own&&version(&g)>seen[1]);}else{assert_eq!(version(&g),own);}
    }
}

// 人人都由玩家执掌，没有谁会自己醒来。单与约仍在到期那一分钟了结，不拖到下一个节拍。
#[test]
fn listings_and_agreements_lapse_on_time_where_nobody_stirs(){
    let (c,_)=world(0,0);
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    // 错开节拍，到期那一分钟别无他事。
    g.advance(&c,g.minute+1,None).unwrap();
    let span=c.parameters.expiry;
    let id=c.residents.keys().find(|id|{
        if !g.actors()[id.as_str()].able(&c){return false;}
        let Some(offer)=bid(&c,&g,id,span) else{return false};
        let Some((point,goods))=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next() else{return false};
        let mut deal=Selection::default();
        deal.targets.extend([("source".into(),point),("want".into(),goods[0].clone())]);
        deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),span+1),("duration".into(),c.day)]);
        g.mutate_obligation(&c,id,"obligation.post",&deal).is_ok()&&g.trade(&c,id,"offer.post",&offer).is_ok()
    }).expect("someone with coin and work to give").clone();
    let at=g.minute+span;
    for beat in [c.parameters.tick,c.reshape["tickMinutes"].as_i64().unwrap()]{assert!(at%beat!=0&&(at+1)%beat!=0);}
    assert!(g.due_until(at+1).next().is_none());
    let open=|g:&Game|(g.offers().len(),g.personal_agreements(&id).filter(|r|r.status=="open").count());
    // 单先到期，约晚一分钟，各凭自己叫醒那一簇。
    for (minute,left) in [(at-1,(1,1)),(at,(0,1)),(at+1,(0,0))]{
        g.advance(&c,minute,None).unwrap();
        assert_eq!(open(&g),left,"minute {minute}");
    }
    g.verify_invariants(&c).unwrap();
}

// 物主在自己那一簇换了地方，同一分钟别的片有人动了他搁着的货。那一片先归还还是后归还，账上的去处都随本人。
#[test]
fn an_owner_on_the_move_keeps_their_seat_while_others_touch_their_goods(){
    for later in [false,true]{
        let (c,mut g)=world(0,0);
        let parts=compute_exec_components(&c.clusters,&c.shard_map);
        let taps=taps(&c);
        let (id,home,to,far,tap)=g.actors().ids().find_map(|i|{
            let from=g.actors()[i].location();
            let k=c.clusters.of(from);
            let to=*c.clusters.cluster_sites[k.0 as usize].iter().find(|&&s|s!=from)?;
            let here=part_of(&c,&parts,k);
            let &(far,tap)=taps.iter().find(|t|{let there=part_of(&c,&parts,t.0);if later{there>here}else{there<here}})?;
            Some((g.actors().name(i).to_owned(),k,to,far,tap))
        }).unwrap();
        let mut shells=board(&c,&mut g,&parts);
        for k in [home,far]{
            let shell=&mut shells[part_of(&c,&parts,k)];
            enter(&c,shell,k);
            if k==home{
                let place=c.geo.name(to).to_owned();
                let landing=c.arrive(&id,&place,shell.game.minute).unwrap();
                shell.game.land(&c,id.as_str(),place,landing,None);
            }else{shell.game.post(&c,&[load(tap,&id,1)]).unwrap();}
        }
        return_component_shells(&mut g,&c,&mut shells);
        assert!(g.actors()[id.as_str()].location()==to&&g.ledger().stands_at(&id,to));
        g.verify_invariants(&c).unwrap();
    }
}

// 抹去见闻的死者，不论见闻是早先记下的还是这一分钟别的外壳刚记下的，名单上都不再有他。
#[test]
fn a_forgotten_witness_leaves_every_event_window(){
    let (c,mut g)=world(0,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let [me,other]=[0,1].map(|n|g.actors().name(g.actors().ids().nth(n).unwrap()).to_owned());
    let home=c.clusters.of(g.actors()[me.as_str()].location());
    let seen=|g:&Game,id:&str|g.events.iter().filter(|e|e["audience"].get(id).is_some()).count();
    for round in 0..2{
        let mut shells=board(&c,&mut g,&parts);
        let shell=&mut shells[part_of(&c,&parts,home)];
        enter(&c,shell,home);
        shell.game.log_event(&c,serde_json::json!({"kind":"event","minute":round,"audience":{(me.as_str()):{},(other.as_str()):{}}}));
        if round==1{shell.game.mark_lost(&c,&me,format!("corpse_{me}"),None,true).unwrap();}
        return_component_shells(&mut g,&c,&mut shells);
        assert_eq!((seen(&g,&me),seen(&g,&other)),if round==0{(1,1)}else{(0,2)});
    }
}

// 收货人做完手头的事，会看看承约人是否已等在这里。承约人还在远处，就当没来，既不去读他，也不叫醒他。
#[test]
fn finishing_a_task_ignores_a_worker_who_is_still_far_away(){
    let run=|shell:bool|{
        let (c,mut g)=world(0,0);
        let parts=compute_exec_components(&c.clusters,&c.shard_map);
        let ([maker,worker],far)=pair(&c,&g);
        // 不指明产地的约没有采集一步，接下就只等交货。
        let mut deal=Selection::default();
        deal.targets.insert("want".into(),c.items.iter().find(|(_,it)|it.trade&&!it.medium).unwrap().0.clone());
        deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
        let key=g.mutate_obligation(&c,&maker,"obligation.post",&deal).unwrap()["id"].as_str().unwrap().to_owned();
        let mut accept=Selection::default();
        accept.targets.insert("id".into(),key.clone());
        g.mutate_obligation(&c,&worker,"obligation.accept",&accept).unwrap();
        send_away(&c,&mut g,&worker,far);
        let before=serde_json::to_value(&g.actors()[worker.as_str()]).unwrap();
        let end=g.minute+1;
        g.begin(&c,maker.as_str(),Action::Wait,end).unwrap();
        g.minute=end;
        if shell{
            let home=c.clusters.of(g.actors()[maker.as_str()].location());
            let mut shells=board(&c,&mut g,&parts);
            let shell=&mut shells[part_of(&c,&parts,home)];
            enter(&c,shell,home);
            shell.game.settle(&c,maker.as_str()).unwrap();
            return_component_shells(&mut g,&c,&mut shells);
        }else{g.settle(&c,maker.as_str()).unwrap();}
        assert!(g.actors()[maker.as_str()].activity().is_none());
        assert!(g.personal_agreements(&maker).any(|r|r.id==key&&r.status=="active"));
        assert_eq!(serde_json::to_value(&g.actors()[worker.as_str()]).unwrap(),before);
        g.verify_invariants(&c).unwrap();
        g.blocks(&c).unwrap()
    };
    assert!(run(true)==run(false));
}

// 挂单人已去了远处，单还留在原地。应单的人得到的回话与全县一处时一样。
#[test]
fn answering_a_listing_whose_maker_left_reports_them_away(){
    let (c,mut g)=world(0,0);
    let parts=compute_exec_components(&c.clusters,&c.shard_map);
    let ([maker,viewer],far)=pair(&c,&g);
    let offer=bid(&c,&g,&maker,c.parameters.expiry).unwrap();
    g.trade(&c,&maker,"offer.post",&offer).unwrap();
    let mut accept=Selection::default();
    accept.targets.insert("offer".into(),g.offers().keys().next().unwrap().clone());
    send_away(&c,&mut g,&maker,far);
    let whole=g.trade(&c,&viewer,"offer.accept",&accept).unwrap_err();
    let home=c.clusters.of(g.actors()[viewer.as_str()].location());
    let mut shells=board(&c,&mut g,&parts);
    let shell=&mut shells[part_of(&c,&parts,home)];
    enter(&c,shell,home);
    let local=shell.game.trade(&c,&viewer,"offer.accept",&accept).unwrap_err();
    return_component_shells(&mut g,&c,&mut shells);
    assert_eq!((whole,local),("why_maker_away","why_maker_away"));
}
