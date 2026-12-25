use super::*;
use crate::{day0::Day0,index::Person,memory::Trace};
use serde_json::json;
use std::path::Path;

// 过期的尝试不能让外村的非食用取用点重新进入可选路程；还记得时才算数。
#[test]
fn expired_attempts_open_no_road(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,std::collections::BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let end=c.at+c.parameters.stability+c.day;
    while g.minute<end{assert_eq!(g.step(&c,c.day)["result"],"ok");}
    let trips=|g:&Game,id:&str|{
        let mut b=g.projected(&c,id).unwrap();
        g.routes(&c,id,&mut b);
        b.trips.iter().map(|t|t.site).collect::<Vec<_>>()
    };
    let state=serde_json::to_value(&g).unwrap();
    let mut opened=0;
    for i in g.actors().ids().filter(|&i|!g.actors()[i].away()){
        let id=g.actors().name(i);
        let b=g.projected(&c,id).unwrap();
        let town=b.town;
        let mut view=g.perceive_core(&c,id);
        g.bearings(&c,&mut view);
        let usual=trips(&g,id);
        let Some(&site)=view.known.iter().find(|s|c.geo.town[s.0]!=town&&!c.geo.direct[s.0].is_empty()&&!usual.contains(s)) else{continue};
        let try_at=|minute:i64|{
            let mut v=state.clone();
            v["actors"][id]["trials"].as_array_mut().unwrap().push(json!({"seen":Trace{minute,repeats:0},"stuck":null,
                "site":site,"need":0,"resource":c.items.keys().next().unwrap(),"won":1,"lost":0}));
            let mut w:Game=serde_json::from_value(v).unwrap();
            w.restore_indexes(&c).unwrap();
            trips(&w,id)
        };
        assert_eq!(try_at(g.minute-c.parameters.stability-1),usual,"{id}");
        opened+=usize::from(try_at(g.minute-c.parameters.stability).contains(&site));
        if opened==3{break;}
    }
    assert_eq!(opened,3,"a live attempt never mattered");
}

// 还在世的同户家人。期望值从名册和各人身体推，不读记忆。
fn family(g:&Game,i:Person)->Vec<Person>{
    let a=&g.actors()[i];
    g.actors().ids().filter(|&j|j!=i&&!g.actors()[j].lost&&g.actors()[j].body.household.iter().any(|h|a.body.household.contains(h))).collect()
}
// 某人眼中几个人每日共耗多少，按各人当时的身体折算成本人单位。
fn usage(own:&crate::body::Body,peers:&[crate::body::Body])->Vec<i64>{
    let unit=i128::from(UNIT);
    own.needs.iter().map(|n|n.awake+peers.iter().map(|b|{
        let Some(m)=b.needs.iter().find(|m|m.id==n.id&&n.reserve>0) else{return 0};
        (i128::from(m.awake)*i128::from(m.reserve)/unit*unit/i128::from(n.reserve)) as i64
    }).sum::<i64>()).collect()
}
struct Parting{c:County,g:Game,id:String,peers:Vec<Person>,bodies:Vec<crate::body::Body>,market:String,left:i64}
impl Parting{
    // 真实开局过一日。一户人都在家时当面互通近况，随后其中一人去了市集，不记得家仓里有什么。
    fn new()->Self{
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,std::collections::BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
        assert_eq!(g.step(&c,c.day)["result"],"ok");
        let left=g.minute;
        let (i,peers)=g.actors().ids().find_map(|i|{
            let a=&g.actors()[i];
            let home=a.home.as_ref()?;
            let peers=family(&g,i);
            let rates=|at:i64|a.body_at(&c,at).needs.iter().map(|n|(n.awake,n.reserve)).collect::<Vec<_>>();
            // 本人已成年，日耗不随日子长，前后才可直接比较。
            (peers.len()>=2&&a.autonomous.is_some()&&a.recall.job.is_none()&&a.recall.market.is_some_and(|m|c.geo.name(m)!=home)
                &&rates(left)==rates(left+8*c.day)&&!a.lost&&a.site()==home
                &&peers.iter().all(|&j|g.actors()[j].site()==home&&g.actors()[j].home.as_ref()==Some(home))).then_some((i,peers))
        }).expect("一户至少三人同时在家");
        let id=g.actors().name(i).to_owned();
        g.recall_at_mut(i).kin.clear();
        g.meet(&c,&id);
        assert_eq!(g.actors()[i].recall.kin.len(),peers.len());
        let bodies=peers.iter().map(|&j|g.actors()[j].body_at(&c,left)).collect();
        let market=c.geo.name(g.actors()[i].recall.market.unwrap()).to_owned();
        Self{c,g,id,peers,bodies,market,left}
    }
    fn me(&self)->Person{self.g.actors().id(&self.id)}
    fn leave(&mut self){
        let landing=self.c.places[&self.market].landing.clone().unwrap_or_else(||self.g.actors()[&self.id].pos().clone());
        self.g.land(&self.c,&self.id,self.market.clone(),landing,None);
        let mut v=serde_json::to_value(&self.g).unwrap();
        v["actors"][&self.id]["observations"]=json!([]);
        self.g=serde_json::from_value(v).unwrap();
        self.g.restore_indexes(&self.c).unwrap();
    }
    // 离家满几日后的三种样子：过期而未清扫、清扫过、存盘再读回。
    fn after(&self,days:i64)->Vec<Game>{
        let c=&self.c;
        let copy=||{
            let mut g:Game=serde_json::from_slice(&serde_json::to_vec(&self.g).unwrap()).unwrap();
            g.restore_indexes(c).unwrap();
            g.minute=self.left+days*c.day;
            g
        };
        let mut swept=copy();
        swept.daily_memory(c);
        let mut loaded=Game::from_blocks(c,&copy().blocks(c).unwrap()).unwrap();
        loaded.restore_indexes(c).unwrap();
        let known=|g:&Game|{let r=&g.actors()[&self.id].recall;(r.kin.len(),r.relatives.rows().len())};
        let all=self.peers.len();
        let expected=if days*c.day>c.parameters.stability{(0,all)}else{(all,0)};
        assert_eq!([known(&swept),known(&loaded)],[expected;2],"day {days}");
        vec![copy(),swept,loaded]
    }
}

#[test]
fn a_week_away_does_not_shrink_the_household(){
    let mut p=Parting::new();
    p.leave();
    let (c,id)=(&p.c,&p.id);
    // 只有手里带着家里用得上的货，才会清点全户。这里给每种局面都直接打开。
    let daily=|g:&Game|{
        let mut b=g.projected(c,id).unwrap();
        b.household_enabled=true;
        b.daily_values().clone()
    };
    let own=p.g.actors()[id].body_at(c,p.left);
    let whole=usage(&own,&p.bodies);
    assert!(whole.iter().zip(&own.needs).any(|(n,m)|*n>m.awake));
    let edge=c.parameters.stability/c.day;
    for days in [1,edge,edge+1]{
        for g in p.after(days){assert_eq!(daily(&g),whole,"day {days}");}
    }
    // 家人离世，当即不再计入。
    let dead=p.peers[0];
    let rest=usage(&own,&p.bodies[1..]);
    assert_ne!(rest,whole);
    for days in [1,8]{
        for mut g in p.after(days){
            let name=g.actors().name(dead).to_owned();
            g.terminate(c,&name).unwrap();
            assert_eq!(daily(&g),rest,"day {days}");
        }
    }
}

#[test]
fn someone_living_alone_is_unaffected(){
    let p=Parting::new();
    let c=&p.c;
    let mut tested=0;
    for i in p.g.actors().ids().filter(|&i|!p.g.actors()[i].lost&&family(&p.g,i).is_empty()).take(5){
        let id=p.g.actors().name(i);
        for days in [1,8]{
            for g in p.after(days){
                let mut b=g.projected(c,id).unwrap();
                b.household_enabled=true;
                assert_eq!(*b.daily_values(),usage(&g.actors()[i].body_at(c,g.minute),&[]),"{id} day {days}");
                assert!(b.kin().is_empty()&&g.actors()[i].recall.relatives.rows().is_empty());
            }
        }
        tested+=1;
    }
    assert!(tested>0);
}

#[test]
fn goods_the_family_needs_all_go_home_and_only_the_excess_is_spare(){
    use crate::ledger::Leg;
    let mut p=Parting::new();
    let i=p.me();
    // 手里原有的口粮和柴先放在家中，只看新带的一种货。
    let a=&p.g.actors()[i];
    let parked:Vec<_>=p.g.ledger().held(&p.id).filter(|(_,l)|l.place.is_none()&&
        (l.for_home(&p.id,&a.body,&p.c.items,&p.c.products)||l.good.is_some_and(|g|p.c.products.fuel[g.0]&&l.can_put(&p.id,&p.c.parameters,&p.c.products))))
        .map(|(k,l)|Leg{from:Source::Lot(p.id.clone(),k.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((p.id.clone(),Some(a.site().clone())))}).collect();
    if !parked.is_empty(){p.g.post(&p.c,&parked).unwrap();}
    // 家人说过自己手里没有存货，全户的存货就只剩本人带着的。
    for k in &mut p.g.recall_at_mut(i).kin{k.carried.clear();}
    p.leave();
    let (c,id)=(&p.c,&p.id);
    let own=p.g.actors()[id].body_at(c,p.left);
    let whole=usage(&own,&p.bodies);
    let days=i128::from(p.g.actors()[id].recall.buffer.unwrap());
    let reserve=|daily:i64|i128::from(daily)*days/i128::from(UNIT);
    let piece=|name:&str,n:usize|{
        let need=&own.needs[n];
        let q=c.items[name].supply[&own.species].get(&need.id).copied().unwrap_or(0);
        if need.reserve==0{0}else{i128::from(q)*i128::from(UNIT)/i128::from(need.reserve)}
    };
    // 只供一种需要、县里存量够用的散货。家人各占一份，本人那份远少于全户的。
    let on_hand=|n:usize|p.g.projected(c,id).unwrap().view.lots.iter().map(|(_,l)|piece(&l.resource,n)*l.qty).sum::<i128>();
    let mut tested=0;
    for (name,item) in &c.items{
        let Some(&good)=c.products.id.get(name) else{continue};
        if !item.trade||item.medium||c.products.vessel[good.0]||c.products.container[good.0]||c.products.fuel[good.0]{continue;}
        let needs:Vec<_>=(0..own.needs.len()).filter(|&n|own.needs[n].awake>0&&piece(name,n)>0).collect();
        let &[n]=needs.as_slice() else{continue};
        let (each,base)=(piece(name,n),on_hand(n));
        let full=(reserve(whole[n])-base)/each;
        let excess=full/2+2;
        if full<=0||full*each+base-reserve(own.needs[n].awake)<each{continue;}
        let mut stock:Vec<_>=p.g.ledger().goods().into_iter().flat_map(|(owner,row)|row.iter().map(move |(k,l)|(owner,k,l)))
            .filter(|(_,_,l)|l.resource==*name&&l.loose&&l.spendable&&l.place.is_some()).collect();
        let Some(purpose)=stock.first().map(|s|s.2.purpose.clone()) else{continue};
        stock.retain(|s|s.2.purpose==purpose);
        if stock.iter().map(|s|s.2.qty).sum::<i128>()<full+excess{continue;}
        for qty in [full,full+excess]{
            let mut left=qty;
            let legs:Vec<_>=stock.iter().map_while(|(owner,k,l)|{
                let take=left.min(l.qty);
                left-=take;
                (take>0).then(||Leg{from:Source::Lot((*owner).clone(),(*k).clone()),resource:name.clone(),qty:take,to:Some((id.clone(),None))})
            }).collect();
            let spare=((qty*each+base-reserve(whole[n]))/each).max(0);
            assert_eq!(spare>0,qty>full);
            for days in [1,8]{
                for mut g in p.after(days){
                    g.post(c,&legs).unwrap();
                    let b=g.projected(c,id).unwrap();
                    let Some(Plan::Start(Action::Stow{direction:crate::data::Direction::Put,qty:sent,to:Some(_),..},_))=b.deliver() else{
                        panic!("{name} {qty} day {days}: nothing sent home");
                    };
                    assert_eq!(i128::from(sent),qty-spare,"{name} {qty} day {days}");
                    assert_eq!((b.surplus(name),b.ready_to_sell(good)),(spare,spare),"{name} {qty} day {days}");
                }
            }
        }
        tested+=1;
        if tested==2{break;}
    }
    assert!(tested>0);
}

#[test]
fn faded_relatives_carry_no_news_and_are_never_retold(){
    let mut p=Parting::new();
    let (c,me)=(&p.c,p.me());
    let good=c.products.id[c.items.iter().find(|(_,it)|it.trade&&!it.medium).unwrap().0];
    // 分别时每样近况都有内容。
    for k in &mut p.g.recall_at_mut(me).kin{
        k.carried=vec![(good,7)];
        (k.bids,k.asks,k.stall,k.wants)=(vec![(good,1)],vec![(good,2)],vec![(good,3)],vec![(good,4)]);
        k.medium=true;
        for r in k.courses.iter_mut().filter(|r|r.reserve>0){(r.severity,r.felt)=(UNIT,true);}
    }
    let (listener,subject)=(p.peers[0],p.peers[1]);
    let home=p.g.actors()[me].home.clone().unwrap();
    let spot=p.g.actors()[me].pos().clone();
    p.leave();
    let (c,id)=(&p.c,&p.id);
    let own=p.g.ledger().reachable(id,&p.g.actors()[id].body,p.g.actors()[id].site(),Some(&home)).iter().filter(|(_,l)|l.good==Some(good)).map(|(_,l)|l.qty).sum::<i128>();
    let counted=|g:&Game|{
        let mut n=0;
        g.known_inventory(c,id,|g,q|if g==good{n+=q;});
        n
    };
    for (days,fresh) in [(1,true),(8,false)]{
        for mut g in p.after(days){
            assert_eq!(counted(&g),own+if fresh{7*p.peers.len() as i128}else{0});
            let kin=g.household(c,id);
            assert_eq!(kin.iter().map(|k|k.id).collect::<Vec<_>>(),p.peers);
            for k in &kin{
                assert_eq!([k.carried.len(),k.bids.len(),k.asks.len(),k.stall.len(),k.wants.len()],[usize::from(fresh);5]);
                assert_eq!((k.medium,k.courses.iter().any(|r|r.felt||r.severity>0)),(fresh,fresh));
            }
            drop(kin);
            {
                let mut b=g.projected(c,id).unwrap();
                b.household_enabled=true;
                assert_eq!((b.sought(good),b.wants(good)>=4),(if fresh{p.peers.len() as i128}else{0},fresh));
                if !fresh{assert!(b.shopping(vec![]).is_empty());}
            }
            // 本人回家碰见 listener，subject 不在。只有还新鲜的话才转述。
            let landing=c.places[&p.market].landing.clone().unwrap_or_else(||spot.clone());
            for &j in &p.peers[1..]{
                let name=g.actors().name(j).to_owned();
                g.land(c,&name,p.market.clone(),landing.clone(),None);
            }
            g.land(c,id,home.clone(),spot.clone(),None);
            g.recall_at_mut(listener).kin.clear();
            let before=g.actors()[listener].recall.relatives.rows().iter().any(|k|k.id==subject);
            g.welcome(c,id);
            let told=&g.actors()[listener].recall;
            assert_eq!(told.kin.iter().any(|k|k.id==subject&&!k.direct),fresh,"day {days}");
            assert_eq!(told.relatives.rows().iter().any(|k|k.id==subject),before&&!fresh);
            // 重逢后换成当面听到的近况，旧条目让位。
            let name=g.actors().name(subject).to_owned();
            g.land(c,&name,home.clone(),spot.clone(),None);
            g.meet(c,&name);
            let r=&g.actors()[me].recall;
            let met=r.kin.iter().find(|k|k.id==subject).unwrap();
            assert!(met.direct&&met.seen.fresh(&c.parameters,g.minute));
            assert!(r.relatives.rows().iter().all(|k|k.id!=subject));
            assert!(r.kin.is_sorted_by_key(|k|k.id));
        }
    }
}
