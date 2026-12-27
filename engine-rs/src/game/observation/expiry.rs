//! 过期即不存在。同一局里，过期项留着与先剔除，此后的观测、决策和整盘状态必须相同。
use super::*;
use crate::{data::Parameters,day0::Day0,index::Tap,memory::{Fact,Tally}};
use std::path::Path;

const CLASSES:[&str;9]=["people","prices","observations","trials","stock","markets","kin","deals","orders"];

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}
fn copy(g:&Game,c:&County)->Game{
    let mut n:Game=serde_json::from_slice(&serde_json::to_vec(g).unwrap()).unwrap();
    n.restore_indexes(c).unwrap();
    n
}

// 真实开局推进到第二周后的开市时刻，由几位在场居民交出自主权，才会亲见人物与报价。
fn market_day(c:&County)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let open=c.parameters.market.hours(g.minute+c.parameters.stability+c.day,c.day).0;
    while g.minute<open{assert_eq!(g.step(c,c.day.min(open-g.minute))["result"],"ok");}
    assert_eq!(g.step(c,60)["result"],"ok");
    let seated:Vec<_>=g.actors.ids().filter(|&i|{
        let a=&g.actors[i];
        !a.away()&&a.autonomous.is_some()&&a.recall.market==Some(a.location)
            &&!g.visible_terms(c,g.actors.name(i),a.site(),&[]).is_empty()
    }).take(6).collect();
    assert_eq!(seated.len(),6);
    for i in seated{
        let id=g.actors.name(i).to_owned();
        g.interrupt(c,&id).unwrap();
        g.cancel_wake(i);
        let a=&mut g.actors[i];
        a.autonomous=None;
        a.body.attach(json!({"subject":id,"kind":c.parameters.seat,"template":null}));
        g.seats.insert(id.clone());
        g.observe(c,&id,true);
    }
    g.verify_invariants(c).unwrap();
    g
}

// 真实记忆每隔一条改到刚过稳定期，另一半保留原样。
fn age(a:&mut Actor,class:&str,p:&Parameters,now:i64)->usize{
    let old=Trace{minute:now-p.stability-1,repeats:0};
    let mut n=0;
    macro_rules! alternate{($rows:expr,$set:expr)=>{for row in $rows.iter_mut().step_by(2){$set(row);n+=1;}}}
    match class{
        "people"=>alternate!(a.recall.people,|r:&mut Fact<_,_>|r.time=old),
        "prices"=>alternate!(a.recall.prices,|r:&mut Fact<_,_>|r.time=old),
        "observations"=>alternate!(a.observations,|r:&mut Observation|{r.minute=old.minute;r.encounters=0;r.goods_seen=old;}),
        "trials"=>alternate!(a.trials,|r:&mut Experience|r.seen=old),
        "stock"=>alternate!(a.recall.stock,|r:&mut Fact<_,_>|r.time=old),
        "markets"=>alternate!(a.recall.markets,|r:&mut Fact<_,_>|r.time=old),
        "kin"=>alternate!(a.recall.kin,|r:&mut crate::memory::Kin|r.seen=old),
        "deals"=>alternate!(a.recall.deals,|r:&mut crate::memory::Deal|r.minute=old.minute),
        "orders"=>alternate!(a.recall.orders,|r:&mut (Good,i128,Trace)|r.2=old),
        _=>unreachable!(),
    }
    n
}

fn traders(g:&Game)->Vec<Person>{
    g.actors.ids().filter(|&i|{
        let a=&g.actors[i];
        !a.away()&&a.autonomous.is_some()&&a.recall.market.is_some()
    }).collect()
}
fn sweep(g:&mut Game,c:&County){
    for i in g.actors.ids(){g.actors[i].expire_memories(&c.parameters,g.minute);}
}
fn seen(g:&Game,c:&County)->Vec<Value>{
    g.actors.ids().filter(|&i|!g.actors[i].lost&&!g.actors[i].outside()).map(|i|{
        let id=g.actors.name(i);
        let mut goods=BTreeMap::new();
        g.known_inventory(c,id,|good,n|*goods.entry(good.0).or_insert(0)+=n);
        let mut view=g.local(c,id);
        g.bearings(c,&mut view);
        json!([id,goods,view.known,if g.seats.contains(id){g.memory_batch(c,id)}else{Value::Null}])
    }).collect()
}
// 家人自述过期后原位换新，先剔除则排到末尾，只差次序。按人物编号比较，
// 存档内的次序由 P1-G 的规范编码统一。
fn settled(g:&mut Game,c:&County)->Value{
    sweep(g,c);
    for i in g.actors.ids(){g.actors[i].recall.kin.sort_by_key(|k|k.id);}
    serde_json::to_value(&*g).unwrap()
}

fn assert_same(kept:&Value,gone:&Value,class:&str){
    for (id,a) in kept["actors"].as_object().unwrap(){
        let b=&gone["actors"][id];
        for (field,v) in a.as_object().unwrap(){
            assert_eq!(v,&b[field],"{class} {id} {field}");
        }
    }
    assert!(kept==gone,"{class} world");
}

#[test]
fn expired_memories_change_neither_sight_nor_choice(){
    let c=county();
    let base=market_day(&c);
    for class in CLASSES{
        let mut kept=copy(&base,&c);
        let now=kept.minute;
        let n:usize=kept.actors.ids().map(|i|age(&mut kept.actors[i],class,&c.parameters,now)).sum();
        assert!(n>0,"no {class} to expire");
        let mut gone=copy(&kept,&c);
        sweep(&mut gone,&c);
        assert!(serde_json::to_value(&kept).unwrap()!=serde_json::to_value(&gone).unwrap(),"{class} not expired");
        assert_eq!(seen(&kept,&c),seen(&gone,&c),"{class}");
        for g in [&mut kept,&mut gone]{
            for id in g.seats.clone(){g.observe(&c,&id,true);}
            for _ in 0..6{assert_eq!(g.step(&c,60)["result"],"ok");}
        }
        assert_eq!(seen(&kept,&c),seen(&gone,&c),"{class}");
        println!("EXPIRY {class} rows={n}");
        assert_same(&settled(&mut kept,&c),&settled(&mut gone,&c),class);
    }
}

// 过期项只在两次清理之间留在记忆里，过期求购不得改写没过期的求购。
#[test]
fn an_expired_order_cannot_refresh_a_live_one(){
    let c=county();
    let base=market_day(&c);
    let (now,p)=(base.minute,&c.parameters);
    let old=Trace{minute:now-p.stability-1,repeats:0};
    let recent=Trace{minute:now-c.day,repeats:0};
    let alive=traders(&base);

    // 过期求购不能让另一条旧求购变成刚听到。挑看板上无人求购的人，清点只剩遗忘这一件事。
    let mut tested=0;
    for &i in &alive{
        let id=base.actors.name(i).to_owned();
        let mut g=copy(&base,&c);
        g.interrupt(&c,&id).unwrap();
        let goods:Vec<_>=(0..c.products.names.len()).map(Good).filter(|g|c.products.solid[g.0]&&!c.products.made[g.0]).take(2).collect();
        let here=g.actors[i].location;
        let r=g.recall_at_mut(i);
        r.market=Some(here);
        r.job=None;
        r.orders=vec![(goods[0],1,old),(goods[1],1,recent)];
        if g.standing(&c,&id,c.geo.name(here)).any(|o|!o.goods().wants_money){continue;}
        let mut gone=copy(&g,&c);
        gone.actors[i].recall.orders.remove(0);
        for w in [&mut g,&mut gone]{let _=w.decide(&c,&id);}
        let live=|g:&Game|g.actors[i].recall.orders.iter().filter(|o|o.2.fresh(p,now)).copied().collect::<Vec<_>>();
        assert!(live(&g)==live(&gone),"{id}");
        tested+=1;
        if tested==5{break;}
    }
    assert!(tested>0);
}

// 乙告诉甲空板，甲再告诉丙。甲的忙板过期后与已清扫等价，最后有效分钟仍能更正。
#[test]
fn only_a_live_tally_can_pass_on_an_empty_board(){
    let c=county();
    let mut base=market_day(&c);
    let now=base.minute;
    let &[a,b,z]=&traders(&base)[..3] else{unreachable!()};
    let site=base.actors[z].recall.market.unwrap();
    let busy=Tally{bids:vec![(Good(0),1)],asks:vec![(Good(1),1)]};
    let old=Trace{minute:now-c.parameters.stability-1,repeats:0};
    let last=Trace{minute:now-c.parameters.stability,repeats:0};
    let heard=Trace{minute:now-10,repeats:0};
    let recent=Trace{minute:now-c.day,repeats:0};
    let [a_id,b_id,z_id]=[a,b,z].map(|i|base.actors.name(i).to_owned());
    // 在目标市场之外当面传旧闻，同一时刻没有脚下行情可写。
    let meeting=base.actors[a].location();
    let place=c.geo.name(meeting);
    assert!(meeting!=site,"meeting must be out of sight of the target board");
    for id in [&b_id,&z_id]{
        let guest=&base.actors[id];
        if guest.location()!=meeting{
            let (_,landing)=c.walk(guest.site(),guest.pos(),place,now,guest.body.speed)
                .expect("meeting place must be reachable");
            base.land(&c,id,place.to_owned(),landing,None);
        }
    }
    assert!(!base.has_local_offers(meeting),"meeting place has its own listings");
    for i in [a,b,z]{
        let guest=&base.actors[i];
        assert!(guest.location()==meeting&&guest.visible_at(place)
            &&!guest.visible_at(c.geo.name(site))&&!guest.away()&&!guest.busy()
            &&!base.actors.is_afloat(i)&&guest.able(&c),
            "{} must be able to meet and see locally",base.actors.name(i));
        assert!(base.standing(&c,base.actors.name(i),place).next().is_none());
    }
    base.verify_invariants(&c).unwrap();
    println!("Meeting at {place} in minute {now}, away from {}",c.geo.name(site));
    for (prior,swept,passes) in [(old,false,false),(old,true,false),(last,false,true)]{
        let mut g=copy(&base,&c);
        for (i,value,time) in [(a,busy.clone(),prior),(b,Tally::default(),heard),(z,busy.clone(),recent)]{
            let r=g.recall_at_mut(i);
            r.origins=Default::default();
            r.markets=vec![Fact{key:site,value,time}];
        }
        if swept{g.actors[a].expire_memories(&c.parameters,now);}
        g.exchange_news(&c,&b_id,&a_id);
        assert_eq!(g.actors[a].recall.markets.iter().any(|f|f.key==site&&f.value==Tally::default()&&f.time==heard),passes);
        g.exchange_news(&c,&a_id,&z_id);
        let [kept]=g.actors[z].recall.markets.as_slice() else{panic!("one market snapshot")};
        assert_eq!(kept.key,site);
        if passes{
            assert!(kept.value==Tally::default()&&kept.time==heard);
        }else{
            assert!(kept.value==busy&&kept.time==recent);
        }
    }
}

#[test]
fn repeats_need_a_later_minute_and_deals_lapse_by_both_windows(){
    let mut c=county();
    let mut t=Trace{minute:c.at,repeats:0};
    t.revisit(&c.parameters,c.at);
    assert_eq!((t.minute,t.repeats),(c.at,0));
    t.revisit(&c.parameters,c.at+1);
    assert_eq!((t.minute,t.repeats),(c.at+1,1));
    let deal=crate::memory::Deal{site:Site(0),minute:c.at,sold:true,item:String::new(),pieces:1,currency:String::new(),amount:1};
    // 稳定期含末分钟，成交窗口不含。谁短听谁的。
    for (stability,history,last) in [(100,500,100),(500,100,99)]{
        c.parameters.stability=stability;
        c.parameters.history=history;
        assert!(deal.fresh(&c.parameters,c.at+last)&&!deal.fresh(&c.parameters,c.at+last+1));
    }
    // 记得的余量和行情各有一个读取口。到期后等于没见过，不能再当成见底、还有或有人收。
    let (tap,site,time)=(Tap(0),Site(0),Trace{minute:c.at,repeats:0});
    let recall=crate::memory::Recall{
        market:Some(site),
        stock:vec![Fact{key:tap,value:0,time}],
        markets:vec![Fact{key:site,value:Tally{bids:vec![(Good(0),1)],asks:vec![]},time}],
        ..Default::default()
    };
    let last=c.at+c.parameters.stability;
    assert_eq!([last,last+1].map(|at|recall.draw(tap,&c.parameters,at)),[Some(0),None]);
    assert_eq!([last,last+1].map(|at|recall.market_evidence(&c.parameters,at)),[(true,false),(false,false)]);
}
