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

use crate::index::Good;
use serde_json::Value;

// 以下几条看“记得的家仓”。家仓记忆由测试写明，其余取自真实开局：家人是谁、每日吃多少、本人留用几天。
struct Staple{name:String,good:Good,need:usize,unit:i128,each:i128}
impl Parting{
    // 手里原有的口粮和柴先放在家中，家人也说过自己手里没有存货。
    fn empty_handed()->Self{
        use crate::ledger::Leg;
        let mut p=Self::new();
        let i=p.me();
        let a=&p.g.actors()[i];
        let parked:Vec<_>=p.g.ledger().held(&p.id).filter(|(_,l)|l.place.is_none()&&
            (l.for_home(&p.id,&a.body,&p.c.items,&p.c.products)||l.good.is_some_and(|g|p.c.products.fuel[g.0]&&l.can_put(&p.id,&p.c.parameters,&p.c.products))))
            .map(|(k,l)|Leg{from:Source::Lot(p.id.clone(),k.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((p.id.clone(),Some(a.site().clone())))}).collect();
        if !parked.is_empty(){p.g.post(&p.c,&parked).unwrap();}
        for k in &mut p.g.recall_at_mut(i).kin{k.carried.clear();}
        p
    }
    fn raw(&self,name:&str,n:usize)->i128{
        let b=&self.g.actors()[&self.id].body;
        i128::from(self.c.items[name].supply[&b.species].get(&b.needs[n].id).copied().unwrap_or(0))
    }
    fn pool(&self,name:&str)->i128{
        self.g.ledger().goods().values().flat_map(|row|row.values())
            .filter(|l|l.resource==name&&l.loose&&l.spendable&&l.place.is_some()).map(|l|l.qty).sum()
    }
    // 只补一种需要、附近取不到、县里存量够用的散货。
    fn staple(&self)->Staple{
        let c=&self.c;
        let own=self.g.actors()[&self.id].body_at(c,self.left);
        c.items.iter().find_map(|(name,item)|{
            let &good=c.products.id.get(name)?;
            if !item.trade||item.medium||c.products.vessel[good.0]||c.products.container[good.0]||c.products.fuel[good.0]
                ||c.geo.sources.iter().any(|(site,row)|row.product==*name&&c.places[&c.geo.names[site.0]].anchor.is_some()){return None;}
            let needs:Vec<_>=(0..own.needs.len()).filter(|&n|self.raw(name,n)>0).collect();
            let &[need]=needs.as_slice() else{return None};
            let unit=self.raw(name,need);
            let each=unit*i128::from(UNIT)/i128::from(own.needs[need].reserve);
            // 一家人一刻钟吃不完一件，一天吃得完好几件，才看得出整件折减。
            (each>0&&self.pool(name)>200&&self.eaten(need,c.day)/unit>4).then(||Staple{name:name.clone(),good,need,unit,each})
        }).expect("一种单一用途的家用货")
    }
    // 不算本人，家人这些分钟里共耗多少原始补给量。只从各人离别时的身体推。
    fn eaten(&self,n:usize,minutes:i64)->i128{
        let id=&self.g.actors()[&self.id].body.needs[n].id;
        self.bodies.iter().flat_map(|b|b.needs.iter().filter(|m|m.id==*id))
            .map(|m|i128::from(m.awake)*i128::from(m.reserve)/i128::from(UNIT)).sum::<i128>()*i128::from(minutes)/i128::from(self.c.day)
    }
    // 全家照本人的留用天数该留几件，向上取整。
    fn reserve(&self,s:&Staple)->i128{
        let own=self.g.actors()[&self.id].body_at(&self.c,self.left);
        let daily=i128::from(usage(&own,&self.bodies)[s.need]);
        let kept=daily*i128::from(self.g.actors()[&self.id].recall.buffer.unwrap())/i128::from(UNIT);
        (kept+s.each-1)/s.each
    }
    // 去到某地，记得离家时家仓里有这些。身上轻松无事，手里没有约定和待补的东西。
    fn go(&mut self,place:&str,pantry:&[(Good,i128)]){
        let home=self.c.geo.by_name[self.g.actors()[&self.id].home.as_ref().unwrap()];
        self.market=place.to_owned();
        self.leave();
        let seen=Trace{minute:self.left,repeats:0};
        // 又重温过一次，家人的近况先淡去，家仓还记得。
        let o=crate::game::Observation{merged_household:Vec::new(),goods_rev:None,minute:self.left,encounters:1,sequence:None,opening:None,site:home,goods_seen:seen,stored:vec![],household:pantry.to_vec()};
        self.edit(|a|{
            a["observations"]=json!([o]);
            a["trials"]=json!([]);
            for key in ["wants","orders","deals","markets","stall"]{a["recall"][key]=json!([]);}
            a["recall"]["job"]=Value::Null;
        });
    }
    fn edit(&mut self,f:impl FnOnce(&mut Value)){
        let mut v=serde_json::to_value(&self.g).unwrap();
        f(&mut v["actors"][&self.id]);
        self.g=serde_json::from_value(v).unwrap();
        self.g.restore_indexes(&self.c).unwrap();
    }
    fn give(&mut self,name:&str,qty:i128){self.send(name,qty,(self.id.clone(),None));}
    fn send(&mut self,name:&str,qty:i128,to:(String,Option<String>)){
        use crate::ledger::Leg;
        let mut left=qty;
        let legs:Vec<_>=self.g.ledger().goods().into_iter().flat_map(|(owner,row)|row.iter().map(move |(k,l)|(owner,k,l)))
            .filter(|(_,_,l)|l.resource==name&&l.loose&&l.spendable&&l.place.is_some()).map_while(|(owner,k,l)|{
                let take=left.min(l.qty);
                left-=take;
                (take>0).then(||Leg{from:Source::Lot((*owner).clone(),(*k).clone()),resource:name.to_owned(),qty:take,to:Some(to.clone())})
            }).collect();
        assert_eq!(left,0,"{name}");
        self.g.post(&self.c,&legs).unwrap();
    }
    fn at(&self,minute:i64)->Game{
        let mut g:Game=serde_json::from_slice(&serde_json::to_vec(&self.g).unwrap()).unwrap();
        g.restore_indexes(&self.c).unwrap();
        g.minute=minute;
        g
    }
    // 吃饱睡足、手头没有活动时，此刻会选什么。
    fn choice(&self,minute:i64)->(Option<Plan>,work::Intent){
        let mut v=serde_json::to_value(&self.g).unwrap();
        let a=&mut v["actors"][&self.id];
        for n in a["body"]["needs"].as_array_mut().unwrap(){n["severity"]=json!(0);}
        a["settled"]=json!(minute);
        a["activity"]=Value::Null;
        a.as_object_mut().unwrap().remove("anchor");
        let mut g:Game=serde_json::from_value(v).unwrap();
        g.restore_indexes(&self.c).unwrap();
        g.minute=minute;
        let mut b=g.projected(&self.c,&self.id).unwrap();
        let mut intent=work::Intent::default();
        let plan=b.choose_plan(&mut intent,None).unwrap();
        (plan,intent)
    }
    fn heads_home(&self,plan:&Option<Plan>)->bool{
        matches!(plan,Some(Plan::Start(Action::Walk{place,..},_)) if Some(place)==self.g.actors()[&self.id].home.as_ref())
    }
}

#[test]
fn the_remembered_pantry_runs_down_as_the_family_eats(){
    let mut p=Parting::empty_handed();
    let s=p.staple();
    let (c,market)=(&p.c,p.market.clone());
    let inert=|vessel:bool|c.items.iter().find(|(name,it)|!it.medium&&it.supply.values().all(|row|row.is_empty())&&
        c.products.container[c.products.id[*name].0]==vessel).map(|(name,_)|(name.clone(),c.products.id[name])).unwrap();
    let (tool,pot)=(inert(false),inert(true));
    // 在家时家仓是亲见的，多久都不靠记忆折减。
    let stock=|g:&Game,good:Good|{
        let mut b=g.projected(&p.c,&p.id).unwrap();
        b.household_enabled=true;
        b.stock(good)
    };
    assert_eq!(stock(&p.at(p.left),s.good),stock(&p.at(p.left+3*c.day),s.good));
    let full=p.eaten(s.need,5*c.day)/s.unit;
    let pantry=[(s.good,full),(tool.1,3),(pot.1,2)];
    p.go(&market,&pantry);
    let c=&p.c;
    let hand=|name:&str|p.g.ledger().held(&p.id).filter(|(_,l)|l.place.is_none()&&l.resource==name).map(|(_,l)|l.qty).sum::<i128>();
    assert_eq!(hand(&s.name),0);
    for days in [0,1,3,5,6,8]{
        let left=(full-p.eaten(s.need,days*c.day)/s.unit).max(0);
        assert_eq!(left>0,days<5);
        for g in p.after(days){
            let mut b=g.projected(c,&p.id).unwrap();
            b.household_enabled=true;
            for (name,good,n) in [(&s.name,s.good,left),(&tool.0,tool.1,3),(&pot.0,pot.1,2)]{
                assert_eq!(b.stock(good),hand(name)+n,"{name} day {days}");
                assert_eq!(g.known_count(c,&p.id,name),hand(name)+n,"{name} day {days}");
            }
            // 折减只在盘算时做，记下的见闻不改。
            assert!(g.actors()[&p.id].observations[0].household==pantry);
        }
    }
}

#[test]
fn someone_living_alone_remembers_the_pantry_as_it_was(){
    let mut p=Parting::empty_handed();
    let s=p.staple();
    let i=p.g.actors().ids().find(|&i|{
        let a=&p.g.actors()[i];
        !a.lost&&a.home.as_ref()==Some(a.site())&&a.recall.market.is_some_and(|m|c_name(&p.c,m)!=a.site())&&family(&p.g,i).is_empty()
    }).expect("独居的人");
    p.id=p.g.actors().name(i).to_owned();
    (p.peers,p.bodies)=(vec![],vec![]);
    let market=c_name(&p.c,p.g.actors()[i].recall.market.unwrap()).to_owned();
    p.go(&market,&[(s.good,40)]);
    let hand=p.g.ledger().held(&p.id).filter(|(_,l)|l.place.is_none()&&l.resource==s.name).map(|(_,l)|l.qty).sum::<i128>();
    for days in [0,1,6,8]{
        for g in p.after(days){assert_eq!(g.known_count(&p.c,&p.id,&s.name),hand+40,"day {days}");}
    }
}
fn c_name(c:&County,site:Site)->&String{&c.geo.names[site.0]}

#[test]
fn an_emptied_pantry_sends_someone_shopping_for_the_family(){
    let mut p=Parting::empty_handed();
    let s=p.staple();
    let (me,market)=(p.me(),p.market.clone());
    for k in &mut p.g.recall_at_mut(me).kin{
        k.medium=false;
        (k.courses[s.need].severity,k.courses[s.need].felt)=(UNIT,true);
    }
    let full=p.eaten(s.need,3*p.c.day)/s.unit;
    p.go(&market,&[(s.good,full)]);
    let (left,home)=(p.left,p.g.actors()[&p.id].home.clone().unwrap());
    let site=p.c.geo.by_name[&home];
    // 本人知道这样东西能补家人缺的那一项。
    p.edit(|a|a["trials"]=json!([{"seen":Trace{minute:left,repeats:0},"stuck":null,"site":site,"need":s.need,"resource":s.name,"won":1,"lost":0}]));
    for (days,empty) in [(1,false),(2,false),(3,true),(6,true)]{
        for g in p.after(days){
            let mut b=g.projected(&p.c,&p.id).unwrap();
            b.household_enabled=true;
            assert_eq!(b.shopping(vec![]).iter().any(|&(n,_)|n==s.need),empty,"day {days}");
        }
    }
}

#[test]
fn only_what_the_family_will_run_short_of_is_worth_a_trip_home(){
    let base=||{
        let p=Parting::empty_handed();
        let s=p.staple();
        (p,s)
    };
    let (p,s)=base();
    let away=p.c.day/2;
    let nibble=p.eaten(s.need,away)/s.unit;
    let day=p.eaten(s.need,p.c.day)/s.unit+1;
    let full=p.reserve(&s);
    let now=p.left+away;
    let market=&p.c.parameters.market;
    let (open,close)=market.hours(now,p.c.day);
    assert!(close.is_none()&&nibble>1&&open-now>2*p.c.day);
    // 离下一集不止两天。够吃一天的家仓不因集期远近而算告急。
    assert!(day>4&&3*day+nibble<full-day);
    for (label,home,carried,sent,urgent,idle) in [
        ("家里足够",full*3,10,0,false,false),
        ("离家后只吃掉零头，余货照旧等卖",full,nibble+10,nibble,false,false),
        ("手里全是家里要用的",full,nibble,nibble,false,true),
        ("留用不足，还够吃许多天",full-day,day+nibble+10,day+nibble,false,true),
        ("够吃一天多，撑不到下一集",day+nibble+1,10,10,false,true),
        ("不够再吃一天",day/2+nibble,10,10,true,true),
        ("家里已经空了",0,10,10,true,true),
    ]{
        let (mut p,s)=base();
        let place=p.market.clone();
        p.go(&place,&[(s.good,home)]);
        p.give(&s.name,carried);
        let g=p.at(now);
        let b=g.projected(&p.c,&p.id).unwrap();
        let got=match b.deliver(){Some(Plan::Start(Action::Stow{qty,..},_))=>i128::from(qty),None=>0,_=>panic!("{label}")};
        assert_eq!((got,b.homebound(false),b.homebound(true)),(sent,urgent,idle),"{label}");
    }
}

#[test]
fn what_relatives_carry_does_not_feed_those_at_home(){
    let mut p=Parting::empty_handed();
    let s=p.staple();
    let (me,market,left)=(p.me(),p.market.clone(),p.left);
    let home=p.c.geo.by_name[p.g.actors()[me].home.as_ref().unwrap()];
    // 一位家人离别时说自己带着一大批，另一位正缺着。
    let plenty=p.reserve(&s)*3;
    let (holder,lacking)=(p.peers[0],p.peers[1]);
    for k in &mut p.g.recall_at_mut(me).kin{
        k.medium=false;
        if k.id==holder{k.carried=vec![(s.good,plenty)];}
        if k.id==lacking{(k.courses[s.need].severity,k.courses[s.need].felt)=(UNIT,true);}
    }
    p.go(&market,&[]);
    p.edit(|a|a["trials"]=json!([{"seen":Trace{minute:left,repeats:0},"stuck":null,"site":home,"need":s.need,"resource":s.name,"won":1,"lost":0}]));
    let shops=|p:&Parting|{
        let g=p.at(p.left+1);
        let mut b=g.projected(&p.c,&p.id).unwrap();
        b.household_enabled=true;
        assert_eq!(b.stock(s.good)>=plenty,true,"全家的货仍照实清点");
        b.shopping(vec![]).iter().any(|&(n,_)|n==s.need)
    };
    assert!(shops(&p));
    p.give(&s.name,10);
    assert!(!shops(&p),"自己手里就有，不必再买");
    let g=p.at(left+1);
    let b=g.projected(&p.c,&p.id).unwrap();
    let Some(Plan::Start(Action::Stow{qty,..},_))=b.deliver() else{panic!("nothing sent home")};
    assert_eq!((qty,b.surplus(&s.name),b.homebound(false)),(10,0,true));
}

#[test]
fn a_short_pantry_comes_before_trade_and_a_full_one_does_not(){
    let p=Parting::empty_handed();
    let s=p.staple();
    let c=&p.c;
    let species=p.g.actors()[&p.id].body.species.clone();
    let market=p.market.clone();
    let home=p.g.actors()[&p.id].home.clone().unwrap();
    // 另一种可卖的口粮，家里堆得很满，手里带的都是余货。
    let (goods,plenty)=c.items.iter().find_map(|(name,it)|{
        let &g=c.products.id.get(name)?;
        (it.trade&&!it.medium&&*name!=s.name&&p.raw(name,s.need)==0&&!it.supply[&species].is_empty()&&
            !c.products.vessel[g.0]&&!c.products.container[g.0]&&!c.products.fuel[g.0]&&p.pool(name)>20).then(||(name.clone(),g))
    }).expect("另一种可卖的口粮");
    let fuel=c.items.keys().find(|k|c.products.fuel[c.products.id[*k].0]&&p.pool(k)>0).expect("柴").clone();
    let place=c.places.iter().find(|(k,v)|**k!=home&&**k!=market&&v.town==c.places[&home].town&&v.anchor.is_some()).map(|(k,_)|k.clone()).unwrap();
    let now=p.left+1;
    let open=c.parameters.market.hours(now,c.day).0;
    assert!(c.parameters.market.hours(now,c.day).1.is_none());
    let full=p.reserve(&s);
    let site=c.geo.by_name[&market];
    let scene=|place:&str,pantry:i128,carried:&[(&str,i128)]|{
        let mut p=Parting::empty_handed();
        p.go(place,&[(s.good,pantry),(plenty,10_000_000)]);
        let left=p.left;
        // 记得集市上有人收那种余货。
        p.edit(|a|a["recall"]["markets"]=json!([{"key":site,"value":{"bids":[[plenty,100]],"asks":[]},"time":Trace{minute:left,repeats:0}}]));
        for &(name,qty) in carried{p.give(name,qty);}
        p
    };
    for (pantry,urgent) in [(0,true),(full-1,false),(full*3,false)]{
        let p=scene(&place,pantry,&[(&s.name,10),(&goods,5)]);
        let (plan,_)=p.choice(now);
        assert!(matches!(plan,Some(Plan::Start(..))),"pantry {pantry}: nothing to do");
        assert_eq!(p.heads_home(&plan),urgent,"pantry {pantry}");
    }
    // 柴走同一条规则，照旧先送回家。
    let p=scene(&place,full*3,&[(&fuel,1),(&goods,5)]);
    assert!(p.heads_home(&p.choice(now).0));
    // 守着集市等开集的卖家，不为离家后家里吃掉的那点零头跑一趟。
    let later=p.left+c.day/2;
    let nibble=p.eaten(s.need,c.day/2)/s.unit;
    let p=scene(&market,full,&[(&s.name,nibble+10),(&goods,5)]);
    assert!(p.at(later).projected(c,&p.id).unwrap().deliver().is_some());
    assert!(!p.heads_home(&p.choice(later).0));
    // 正开市，或不在集期但记得有人收，都先把余货摆给人看，没有买卖可做才回去。
    // 本人缺柴也不先离开集市去捡，家里等着用的货排在前面。
    let wood=c.products.id[&fuel];
    for minute in [open+1,now]{
        let mut p=scene(&market,0,&[(&s.name,10),(&goods,5)]);
        p.edit(|a|a["recall"]["wants"]=json!([[wood,1]]));
        let (plan,intent)=p.choice(minute);
        assert!(p.heads_home(&plan)&&intent.stall.iter().any(|&(g,_)|g==plenty),"minute {minute}");
    }
    // 没人收也没人卖的空场子留不住人。
    let mut p=scene(&market,0,&[(&s.name,10),(&goods,5)]);
    p.edit(|a|a["recall"]["markets"]=json!([]));
    let (plan,intent)=p.choice(now);
    assert!(p.heads_home(&plan)&&intent.stall.is_empty());
}

// 两人同时在家，都看得见同一份余货。一人伸手去拿，另一人就不再当它是余货，拿走以后两边都站得住。
#[test]
fn relatives_at_home_never_claim_the_same_spare_goods_twice(){
    use crate::ledger::Leg;
    let mut p=Parting::empty_handed();
    let s=p.staple();
    let a=&p.g.actors()[&p.id];
    let (house,home)=(a.body.household.first().unwrap().clone(),a.site().clone());
    let peer=p.g.actors().name(p.peers[0]).to_owned();
    let qty=p.reserve(&s)*2;
    assert!(p.pool(&s.name)>=qty);
    p.send(&s.name,qty,(house.clone(),Some(home)));
    let spare=|g:&Game,id:&str|{
        let mut b=g.projected(&p.c,id).unwrap();
        b.household_enabled=true;
        assert!(b.stock(s.good)>b.surplus(&s.name));
        b.surplus(&s.name)
    };
    let before=p.at(p.left);
    let (mine,theirs)=(spare(&before,&p.id),spare(&before,&peer));
    assert!(mine>0&&theirs>0);
    let (key,_)=before.ledger().held(&house).find(|(_,l)|l.resource==s.name&&l.place.is_some()&&l.qty>=theirs).expect("家仓里成批的货");
    let pick=Action::Stow{direction:crate::data::Direction::Pick,owner:house.clone(),key:key.clone(),qty:theirs as i64,to:None};
    let mut v=serde_json::to_value(&before).unwrap();
    v["actors"][&peer]["activity"]=json!({"started":p.left,"due":p.left+p.c.parameters.stow_minutes,"action":pick});
    let mut during:Game=serde_json::from_value(v).unwrap();
    during.restore_indexes(&p.c).unwrap();
    let mut after=p.at(p.left);
    after.post(&p.c,&[Leg{from:Source::Lot(house,key.clone()),resource:s.name.clone(),qty:theirs,to:Some((peer.clone(),None))}]).unwrap();
    let rest=(mine-theirs).max(0);
    assert_eq!((spare(&during,&p.id),spare(&after,&p.id)),(rest,rest));
    // 拿在自己手里的仍是余货，不会一转身又放回去。
    assert_eq!(spare(&after,&peer),theirs);
}

// 对方背不动了，这笔买卖当面才知道做不成。被拒的人照样吃饭，不守着那张单挨饿。
#[test]
fn a_refused_deal_does_not_keep_a_hungry_seller_from_eating(){
    let mut p=Parting::empty_handed();
    let s=p.staple();
    let (me,market,full)=(p.me(),p.market.clone(),p.reserve(&s));
    let species=p.g.actors()[me].body.species.clone();
    let (food,hungry)=p.c.items.iter().find_map(|(name,it)|{
        let &g=p.c.products.id.get(name)?;
        (it.trade&&!it.medium&&p.raw(name,s.need)==0&&!it.supply[&species].is_empty()&&!p.c.products.vessel[g.0]&&
            !p.c.products.container[g.0]&&!p.c.products.fuel[g.0]&&p.pool(name)>20)
            .then(||(name.clone(),(0..p.g.actors()[me].body.needs.len()).find(|&n|p.raw(name,n)>0).unwrap()))
    }).expect("另一种口粮");
    let coin=p.c.items.iter().find(|(_,it)|it.medium&&it.trade).unwrap().0.clone();
    let kin=family(&p.g,me);
    let maker=p.c.residents.keys().find(|id|**id!=p.id&&!kin.contains(&p.g.actors().id(id))&&p.g.actors()[*id].able(&p.c)&&
        p.g.payment(id,&coin,3).is_some()).expect("手里有钱的邻人").clone();
    p.go(&market,&[(s.good,full*3)]);
    let (left,site)=(p.left,p.c.geo.by_name[&market]);
    p.edit(|a|a["recall"]["deals"]=json!([crate::memory::Deal{site,minute:left,sold:true,item:s.name.clone(),pieces:50,currency:coin.clone(),amount:1}]));
    p.give(&s.name,100);
    p.give(&food,20);
    // 那位邻人在集市上出高价收这样东西，身上已经重得迈不开步。
    let pos=p.g.actors()[&p.id].pos().clone();
    p.g.land(&p.c,&maker,market.clone(),pos,None);
    let now=p.left+1;
    let stuck=|p:&Parting|p.g.actors()[&maker].effective_motion(&p.c,p.g.minute).load(&p.c.parameters.speed,p.c.scale,p.g.ledger().mass(&p.c,&maker)).1<=0;
    let solids:Vec<_>=p.c.items.keys().filter(|k|**k!=s.name&&**k!=food&&p.c.products.solid[p.c.products.id[*k].0]).cloned().collect();
    for name in solids{
        if stuck(&p){break;}
        let qty=p.pool(&name);
        if qty>0{p.send(&name,qty,(maker.clone(),None));}
    }
    assert!(stuck(&p));
    let mut v=serde_json::to_value(p.at(now)).unwrap();
    for id in [&p.id,&maker]{
        let a=&mut v["actors"][id];
        for (n,need) in a["body"]["needs"].as_array_mut().unwrap().iter_mut().enumerate(){
            need["severity"]=json!(if *id==p.id&&n==hungry{UNIT*9/10}else{0});
        }
        a["settled"]=json!(now);
        a["activity"]=Value::Null;
        a.as_object_mut().unwrap().remove("anchor");
    }
    let mut g:Game=serde_json::from_value(v).unwrap();
    g.restore_indexes(&p.c).unwrap();
    let mut post=Selection::default();
    post.lot=Some((maker.clone(),g.payment(&maker,&coin,3).unwrap()));
    post.targets.insert("want".into(),s.name.clone());
    post.numbers.extend([("qty".into(),3),("wantQty".into(),50),("minutes".into(),p.c.day)]);
    g.trade(&p.c,&maker,"offer.post",&post).unwrap();
    let offer=g.offers().values().find(|o|o.maker==maker&&o.want==s.name).unwrap().id.clone();
    // 本人确实先想做这笔买卖，也确实做不成。
    let mut b=g.projected(&p.c,&p.id).unwrap();
    let Some(Plan::Negotiate("offer.accept",take))=b.choose_plan(&mut work::Intent::default(),None).unwrap() else{panic!("the offer did not appeal")};
    drop(b);
    assert_eq!(take.targets["offer"],offer);
    assert_eq!(g.trade(&p.c,&p.id,"offer.accept",&take).err(),Some("why_maker_too_heavy"));
    g.decide(&p.c,&p.id).unwrap();
    assert!(g.offers().contains_key(&offer));
    let doing=g.actors()[&p.id].activity().as_ref().map(|a|&a.action);
    assert!(matches!(doing,Some(Action::Ingest{resource,..}) if *resource==food),"{}",json!(doing));
}
