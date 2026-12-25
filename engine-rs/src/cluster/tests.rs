use super::*;
use crate::{game::{Action,Game},index::Person,ledger::{Leg,Refusal,Source},
    shard::{legal_shard_partitions,shell::{return_component_shells,take_component_shell,LocalGameShell},tests::world,CROSS_CLUSTER_VIOLATION},view::Selection};
use std::{collections::BTreeSet,panic::{catch_unwind,AssertUnwindSafe}};

fn components(c:&County)->Vec<ExecComponent>{compute_exec_components(&c.clusters,&c.shard_map)}
fn board(c:&County,g:&mut Game,parts:&[ExecComponent])->Vec<LocalGameShell>{
    parts.iter().map(|part|take_component_shell(g,c,part,true)).collect()
}
// 各分量各进各的外壳，依次走完同一分钟。
fn split_minute(c:&County,g:&mut Game,parts:&[ExecComponent]){
    let mut shells=board(c,g,parts);
    for shell in &mut shells{shell.game.pass_minute(c,None,&mut None,&mut false).unwrap();}
    return_component_shells(g,c,&mut shells);
}
// 这一刻有人跨片落脚，两边没有共用的先后，留给跨簇消息。
fn crossing(c:&County,g:&Game,at:i64)->bool{
    g.due_until(at).any(|i|{
        let a=&g.actors()[i];
        a.activity().as_ref().is_some_and(|x|matches!(&x.action,Action::Walk{place,..} if c.shard_map.of(place)!=c.shard_map.at(a.location())))
    })
}
fn next(c:&County,g:&Game)->i64{
    let now=g.minute;
    [g.next_due(),g.next_hearing(),g.next_agreement(),Some(now+c.parameters.tick-now%c.parameters.tick)].into_iter().flatten().filter(|&t|t>now).min().unwrap()
}
// 调试版在断言处停下，发布版给出拒绝码。
fn refused<T>(f:impl FnOnce()->Result<T,Refusal>)->bool{
    match catch_unwind(AssertUnwindSafe(f)){
        Ok(out)=>out.err()==Some(CROSS_CLUSTER_VIOLATION),
        Err(why)=>why.downcast_ref::<String>().is_some_and(|m|m.contains(CROSS_CLUSTER_VIOLATION)),
    }
}
// 从头一处起，沿着连边一路铺开，得出整组。
fn flood(n:usize,linked:impl Fn(usize,usize)->bool)->Vec<BTreeSet<usize>>{
    let mut left:BTreeSet<_>=(0..n).collect();
    let mut out=vec![];
    while let Some(first)=left.pop_first(){
        let (mut group,mut edge)=(BTreeSet::from([first]),vec![first]);
        while let Some(a)=edge.pop(){
            let more:Vec<_>=left.iter().copied().filter(|&b|linked(a,b)).collect();
            for b in more{left.remove(&b);group.insert(b);edge.push(b);}
        }
        out.push(group);
    }
    out
}

#[test]
fn clusters_join_exactly_the_places_that_share_stock(){
    let (c,_)=world(0,0);
    // 一地动用的存量，连同本身就是存量的那一处。
    let stock:Vec<BTreeSet<_>>=(0..c.geo.names.len()).map(|site|{
        let mut all:BTreeSet<_>=c.geo.reach(Site(site)).map(|s|(s.unit.as_str(),s.stock.as_str())).collect();
        all.extend(c.sources.values().flatten().filter(|s|s.unit==c.geo.names[site]).map(|s|(s.unit.as_str(),s.stock.as_str())));
        all
    }).collect();
    let want=flood(stock.len(),|a,b|!stock[a].is_disjoint(&stock[b]));
    let found:Vec<BTreeSet<_>>=c.clusters.cluster_sites.iter().map(|sites|sites.iter().map(|s|s.0).collect()).collect();
    assert_eq!(found,want);
    for (k,sites) in found.iter().enumerate(){
        let mask=c.clusters.mask(ClusterId(k as u32));
        assert!((0..stock.len()).all(|s|mask[s]==sites.contains(&s)&&(c.clusters.of(Site(s)).0==k as u32)==sites.contains(&s)));
    }
    // 路通不等于同簇。
    assert!((0..stock.len()).any(|a|c.geo.adjacent[a].iter().any(|&b|c.clusters.of(Site(a))!=c.clusters.of(b))));
}

#[test]
fn components_cover_every_shard_once_and_never_cut_a_cluster(){
    let (mut c,_)=world(0,0);
    // 正式划分下各片互不相欠，各成一个分量。
    let own=components(&c);
    assert_eq!(own.iter().map(|p|p.shards.as_slice()).collect::<Vec<_>>(),(0..c.shard_map.len() as u32).map(|s|[ShardId(s)]).collect::<Vec<_>>());
    assert!(own.iter().any(|p|p.clusters.len()>1));
    let fine=(2..200).map(|seed|(40,seed)).chain([(1,0),(3,1),(7,2),(u32::MAX,3)]);
    for (k,seed) in fine{
        c.shard_map=legal_shard_partitions(&c,k,seed);
        let hosts:Vec<BTreeSet<u32>>=c.clusters.cluster_sites.iter().map(|sites|sites.iter().map(|&s|c.shard_map.at(s).0).collect()).collect();
        let want=flood(c.shard_map.len(),|a,b|hosts.iter().any(|h|h.contains(&(a as u32))&&h.contains(&(b as u32))));
        let parts=components(&c);
        assert_eq!(parts.iter().map(|p|p.shards.iter().map(|s|s.0 as usize).collect()).collect::<Vec<BTreeSet<_>>>(),want,"{k} {seed}");
        for (n,p) in parts.iter().enumerate(){
            assert!(p.id.0==n as u32&&p.shards.is_sorted_by(|a,b|a<b)&&p.clusters.is_sorted_by(|a,b|a<b));
            for (id,h) in hosts.iter().enumerate(){
                assert_eq!(p.clusters.contains(&(id as u32)),h.iter().all(|s|p.shards.contains(&ShardId(*s))),"{k} {seed} {id}");
            }
        }
    }
}

// 十五个分量各进各的外壳，与全县一起走到次日过午，每小时整盘字节相同。
#[test]
fn component_shells_settle_exactly_like_the_whole_county(){
    let ((c,mut g),(_,mut whole))=(world(0,0),world(0,0));
    let parts=components(&c);
    let (mut split,mut hour,end)=(0,0,c.at+c.day*3/2);
    while g.minute<end{
        let at=next(&c,&g);
        whole.advance(&c,at,None).unwrap();
        if at%c.day==0||crossing(&c,&g,at){
            g.advance(&c,at,None).unwrap();
        }else{
            split+=1;
            g.minute=at;
            split_minute(&c,&mut g,&parts);
        }
        if (at/60!=hour||at>=end)&&g.blocks(&c).unwrap()!=whole.blocks(&c).unwrap(){
            eprintln!("minute {at}");
            crate::save::assert_f0_state_and_behavior_equivalent(&g,&whole,&c);
        }
        hour=at/60;
    }
    assert!(split>1000,"{split}");
    g.verify_invariants(&c).unwrap();
}

// 一户在两只外壳里同时进货，还各自开出同一个新户头，归还后与全县一处记账相同。
#[test]
fn one_account_written_in_two_shells_merges_like_one_book(){
    let ((c,mut g),(_,mut whole))=(world(0,0),world(0,0));
    let parts=components(&c);
    let taps:Vec<_>=parts.iter().filter_map(|p|c.sources.values().flatten()
        .find(|s|p.shards.contains(&c.shard_map.of(&s.unit))&&c.shard_map.site(&s.unit).is_some()&&s.qty.parse::<i128>().is_ok_and(|n|n>4))).take(2).collect();
    assert_eq!(taps.len(),2);
    let house=g.actors()[Person(0)].body.household[0].clone();
    let fresh="hh_two_shells".to_owned();
    assert!(g.ledger().owner(&fresh).is_none());
    // 各自先开一个只有自己用的户，同名新户在两边因此排在不同的号上。
    let own=[0,1].map(|k|format!("hh_only_{k}"));
    let load=|k:usize|own[k..k+1].iter().chain([&house,&fresh]).map(|owner|Leg{from:Source::Field(taps[k].unit.clone(),taps[k].stock.clone()),resource:taps[k].product.clone(),
        qty:1+k as i128,to:Some((owner.clone(),Some(taps[k].unit.clone())))}).collect::<Vec<_>>();
    let mut shells=board(&c,&mut g,&parts);
    for k in [1,0]{
        let shell=&mut shells[parts.iter().position(|p|p.shards.contains(&c.shard_map.of(&taps[k].unit))).unwrap()];
        shell.game.post(&c,&load(k)).unwrap();
        // 另一边写的，这一边看不见。
        assert_eq!(shell.game.ledger().within(&fresh,&taps[k].unit).map(|(_,l)|l.qty).sum::<i128>(),1+k as i128);
    }
    return_component_shells(&mut g,&c,&mut shells);
    for k in [0,1]{whole.post(&c,&load(k)).unwrap();}
    assert_eq!(g.ledger().held(&fresh).map(|(_,l)|l.qty).sum::<i128>(),3);
    assert!(g.blocks(&c).unwrap()==whole.blocks(&c).unwrap());
    g.verify_invariants(&c).unwrap();
}

// 找一位有钱又有活要托人的居民，当场挂一张单、立一份约。返回这人与两份原话。
fn dealer(c:&County,g:&mut Game,fit:impl Fn(Site)->bool)->(String,Selection,Selection){
    c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        if !a.able(c)||!fit(a.location()){return None;}
        let (key,have)=g.ledger().held(id).find(|(k,l)|c.items[&l.resource].medium&&g.can_pay(c,id,k,l)).map(|(k,l)|(k.clone(),l.resource.clone()))?;
        let (point,goods)=g.commission_sources(c,&g.perceive(c,id)).into_iter().next()?;
        let want=c.items.iter().find(|(k,it)|it.trade&&!it.medium&&**k!=have)?.0.clone();
        let mut offer=Selection{lot:Some((id.clone(),key)),..Default::default()};
        offer.targets.insert("want".into(),want);
        offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
        let mut deal=Selection::default();
        deal.targets.extend([("source".into(),point),("want".into(),goods[0].clone())]);
        deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
        g.trade(c,id,"offer.post",&offer).ok()?;
        g.mutate_obligation(c,id,"obligation.post",&deal).ok()?;
        Some((id.clone(),offer,deal))
    }).expect("someone with coin and work to give")
}

// 单与约在外壳里立、在下一只外壳里撤，全县索引、往约与留底都跟得上。
#[test]
fn deals_made_and_withdrawn_in_shells_reach_the_county_books(){
    let ((c,mut g),(_,mut whole))=(world(0,0),world(0,0));
    let parts=components(&c);
    let (id,offer,deal)=dealer(&c,&mut whole,|_|true);
    let home=parts.iter().position(|p|p.shards.contains(&c.shard_map.at(g.actors()[&id].location()))).unwrap();
    let mut inside=|g:&mut Game,run:&dyn Fn(&mut Game)|{
        let mut shells=board(&c,g,&parts);
        run(&mut shells[home].game);
        return_component_shells(g,&c,&mut shells);
    };
    let post=|g:&mut Game|{g.trade(&c,&id,"offer.post",&offer).unwrap();g.mutate_obligation(&c,&id,"obligation.post",&deal).unwrap();};
    let named=|key:&str|{let mut s=Selection::default();for name in ["id","offer"]{s.targets.insert(name.into(),key.to_owned());}s};
    let cancel=|g:&mut Game|{
        let (listed,agreed)=(g.offers().keys().find(|k|g.offers()[k.as_str()].maker==id).unwrap().clone(),
            g.personal_agreements(&id).find(|r|r.status=="open").unwrap().id.clone());
        g.trade(&c,&id,"offer.cancel",&named(&listed)).unwrap();
        g.mutate_obligation(&c,&id,"obligation.cancel",&named(&agreed)).unwrap();
        assert!(g.offers().get(&listed).is_none());
    };
    let same=|g:&Game,whole:&Game,step:&str|{
        assert!(g.blocks(&c).unwrap()==whole.blocks(&c).unwrap(),"{step}");
        assert!(g.offers().keys().eq(whole.offers().keys())&&g.next_agreement()==whole.next_agreement());
        g.verify_invariants(&c).unwrap();
    };
    inside(&mut g,&post);
    same(&g,&whole,"posted");
    inside(&mut g,&cancel);
    cancel(&mut whole);
    same(&g,&whole,"withdrawn");
    let closed=|g:&Game|g.personal_agreements(&id).filter(|r|r.status=="cancelled").count();
    assert_eq!(closed(&g),1);
    // 旧约过了留存期，下一回在外壳里了结别的约时由全县裁掉。
    for world in [&mut g,&mut whole]{world.minute+=c.parameters.history+1;}
    let again=|g:&mut Game|{g.mutate_obligation(&c,&id,"obligation.post",&deal).unwrap();};
    inside(&mut g,&again);
    again(&mut whole);
    assert_eq!((closed(&g),closed(&whole)),(0,0));
    assert!(g.blocks(&c).unwrap()==whole.blocks(&c).unwrap());
}

// 同一片里另有别的簇时，那边的货、单、约都看不见，也不许过账。
#[test]
fn books_refuse_another_cluster_inside_the_same_shard(){
    let (c,mut g)=world(0,0);
    let parts=components(&c);
    let part_of=|s:Site|parts.iter().find(|p|p.shards.contains(&c.shard_map.at(s))).unwrap();
    let (id,..)=dealer(&c,&mut g,|site|part_of(site).clusters.len()>1);
    let here=g.actors()[&id].location();
    let place=c.geo.name(here).to_owned();
    let offer=g.offers().keys().find(|k|g.offers()[k.as_str()].maker==id).unwrap().clone();
    let src=c.geo.reach(here).find(|s|s.qty.parse::<i128>().is_ok_and(|n|n>1)).expect("stock in reach");
    let (house,part)=(g.actors()[&id].body.household[0].clone(),part_of(here));
    let near=c.clusters.of(here);
    let away=ClusterId(*part.clusters.iter().find(|&&k|k!=near.0).unwrap());
    let there=c.geo.name(c.clusters.cluster_sites[away.0 as usize][0]).to_owned();
    let give=|to:&str|Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,to:Some((house.clone(),Some(to.to_owned())))};
    g.post(&c,&[give(&place)]).unwrap();
    let (key,lot)=g.ledger().held(&house).find(|(_,l)|l.place.as_ref()==Some(&place)).map(|(k,l)|(k.clone(),l.clone())).unwrap();
    let shift=|to:&str|Leg{from:Source::Lot(house.clone(),key.clone()),resource:lot.resource.clone(),qty:1,to:Some((house.clone(),Some(to.to_owned())))};
    for (mask,open) in [(near,true),(away,false)]{
        let mut shell=take_component_shell(&mut g,&c,part,true);
        let game=&mut shell.game;
        game.activate(c.clusters.mask(mask));
        assert_eq!(game.offers().get(&offer).is_some(),open);
        assert_eq!(game.personal_agreements(&id).next().is_some(),open);
        assert_eq!(game.ledger().lot(&house,&key).is_some(),open);
        // 出处与落点都在当前簇才过账。
        for leg in [give(&there),shift(&there)]{assert!(refused(||game.post(&c,&[leg])),"{mask:?}");}
        for leg in [give(&place),shift(&place)]{assert_eq!(refused(||game.post(&c,&[leg])),!open,"{mask:?}");}
        return_component_shells(&mut g,&c,&mut [shell]);
    }
    g.verify_invariants(&c).unwrap();
}

// 看不见的家人以分钟屏障上的户籍表为准。这一分钟里别处的变故，下一分钟才知道。
#[test]
fn distant_kin_are_read_from_the_register_of_the_last_barrier(){
    let (c,mut g)=world(0,0);
    let parts=components(&c);
    let kin=|g:&Game,i:Person|g.actors().ids().find(|&j|j!=i&&g.actors().share_house(i,j));
    let (me,gone)=g.actors().ids().find_map(|i|Some((i,kin(&g,i)?))).unwrap();
    // 户籍与住处无关，只看这只外壳里有没有本人。
    let home=c.shard_map.at(g.actors()[gone].location());
    let far=parts.iter().position(|p|!p.shards.contains(&home)).unwrap();
    let near=parts.iter().position(|p|p.shards.contains(&home)).unwrap();
    let id=g.actors().name(gone).to_owned();
    let see=|shell:&LocalGameShell|(shell.game.actors().nearby(gone).is_some(),shell.game.actors().is_lost(gone),shell.game.actors().share_house(me,gone));
    let mut shells=board(&c,&mut g,&parts);
    assert_eq!(see(&shells[far]),(false,false,true));
    shells[near].game.mark_lost(&c,&id,format!("corpse_{id}"),None,false).unwrap();
    assert_eq!(see(&shells[near]),(true,true,false));
    assert_eq!(see(&shells[far]),(false,false,true));
    return_component_shells(&mut g,&c,&mut shells);
    let mut shells=board(&c,&mut g,&parts);
    assert_eq!(see(&shells[far]),(false,true,false));
    return_component_shells(&mut g,&c,&mut shells);
}
