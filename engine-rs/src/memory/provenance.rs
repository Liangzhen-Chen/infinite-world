use super::*;

// 两个清扫对照都从未清扫的独立副本取 A-94 行情。库存及其附注保持清扫结果。
impl Recall{
    pub(crate) fn restore_market_exception(&mut self,before:&Self){
        self.markets=before.markets.clone();
        self.origins.markets=self.markets.iter().filter_map(|f|
            Some((f.key,before.origins.markets.get(&f.key)?.clone()))).collect();
        self.origins.left_markets=self.markets.iter().filter_map(|f|
            Some((f.key,*before.origins.left_markets.get(&f.key)?))).collect();
    }
}
use crate::day0::Day0;
use std::path::Path;

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

#[test]
fn repeated_reports_do_not_reinforce_or_disclose_other_recollections(){
    let c=county();
    let mut g=Game::new(&c);
    g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
    // 选同处的四人，只有第一人亲自去过一个家里看不到的取用点。
    let (people,tap,point,landing)=g.actors().ids().find_map(|i|{
        let a=&g.actors()[i];
        let people:Vec<_>=g.actors().ids().filter(|&j|!g.actors()[j].away()&&g.actors()[j].site()==a.site()
            &&g.actors()[j].recall.stock.is_empty()&&g.actors()[j].recall.markets.is_empty())
            .take(4).collect();
        if people.len()!=4||people[0]!=i{return None;}
        for (k,near) in c.geo.nearby.iter().enumerate(){
            let Some(&tap)=near.iter().find(|t|!c.geo.nearby[a.location().0].contains(t)) else{continue};
            let point=c.geo.name(Site(k));
            if let Ok((_,landing))=c.walk(a.site(),a.pos(),point,g.minute,a.body.speed){
                return Some((people,tap,point,landing));
            }
        }
        None
    }).expect("four people within sight and a reachable resource");
    let [a,b,d,outside]:[Person;4]=people.try_into().unwrap();
    let names=[a,b,d].map(|i|g.actors().name(i).to_owned());
    let site=g.actors()[a].site().clone();
    let home=g.actors()[a].pos().clone();
    let minute=g.minute;
    g.land(&c,&names[0],point.to_owned(),landing.clone(),None);
    g.public_facts(&c,&names[0],true);
    let src=c.geo.source(tap).1;
    let n=g.ledger().reserves()[&src.unit][&src.stock];
    g.land(&c,&names[0],site,home,None);
    let bystander=serde_json::to_vec(&g.actors()[outside].recall).unwrap();
    let private=|g:&Game|{
        let r=&g.actors()[d].recall;
        serde_json::to_vec(&(&r.kin,&r.prices,&r.people,&r.terms,&r.deals,&r.contracts)).unwrap()
    };
    let before=private(&g);
    g.tell(&c,a,b);
    g.tell(&c,b,d);
    let r=&g.actors()[d].recall;
    assert_eq!(r.draw(tap,&c.parameters,minute),Some(n));
    assert_eq!(&*r.origins.stock[&tap],&[Hop{speaker:Some(a),received:minute},Hop{speaker:Some(b),received:minute}]);
    let blocks=g.blocks(&c).unwrap();
    let mut saved=Game::from_blocks(&c,&blocks).unwrap();
    saved.restore_indexes(&c).unwrap();
    assert!(saved.blocks(&c).unwrap()==blocks);
    for world in [&mut g,&mut saved]{
        world.tell(&c,b,d);
        world.tell(&c,d,a);
        assert!(world.blocks(&c).unwrap()==blocks);
        world.tell(&c,a,d);
        let r=&world.actors()[d].recall;
        assert_eq!(&*r.origins.stock[&tap],&[Hop{speaker:Some(a),received:minute}]);
        assert_eq!(r.draw(tap,&c.parameters,minute+c.parameters.stability),Some(n));
        assert_eq!(r.draw(tap,&c.parameters,minute+c.parameters.stability+1),None);
        assert_eq!(private(world),before);
        assert_eq!(serde_json::to_vec(&world.actors()[outside].recall).unwrap(),bystander);
        let mut swept=world.actors()[d].clone();
        swept.forget_lapsed(&c.parameters,minute+c.parameters.stability+1);
        assert!(!swept.recall.origins.stock.contains_key(&tap));
        world.land(&c,&names[2],point.to_owned(),landing.clone(),None);
        world.public_facts(&c,&names[2],true);
        world.tell(&c,b,d);
        let r=&world.actors()[d].recall;
        assert!(!r.origins.stock.contains_key(&tap));
        assert_eq!(r.stock.iter().find(|f|f.key==tap).unwrap().time.repeats,0);
    }
    assert!(g.blocks(&c).unwrap()==saved.blocks(&c).unwrap());
}

#[test]
fn a_reinforced_observation_cannot_lend_its_lifetime_to_a_report(){
    let c=county();
    let p=&c.parameters;
    let mut t=Trace{minute:c.at,repeats:0};
    t.revisit(p,c.at+1);
    let last=t.minute+p.stability;
    assert!(t.fresh(p,last+1));
    assert_eq!(t.relayed(p,last).unwrap().repeats,0);
    assert!(t.relayed(p,last+1).is_none());
    assert!(t.relayed(p,c.at).is_none());
    assert!(!t.fresh(p,i64::MIN));
    let mut old=Trace{minute:0,repeats:u32::MAX};
    old.revisit(p,i64::MAX);
    assert_eq!(old.minute,i64::MAX);
    assert_eq!(old.repeats,u32::MAX);
}

fn world(c:&County)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,c.residents.keys().cloned().collect()).unwrap();
    g
}

#[test]
fn return_requires_a_minute_out_of_sight_and_a_report_uses_its_original_minute(){
    let c=county();
    let p=&c.parameters;
    let (site,tap)=c.geo.nearby.iter().enumerate().find_map(|(i,v)|Some((Site(i),*v.first()?))).unwrap();
    let away:Vec<_>=c.geo.nearby.iter().enumerate().filter(|(_,v)|!v.contains(&tap)).take(2).map(|(i,_)|Site(i)).collect();
    let src=c.geo.source(tap).1;
    let n=src.qty.parse::<i128>().unwrap();
    let mut r=Recall::default();
    let start=c.at;
    let now=start+1;
    let sender=Fact{key:tap,value:n,time:Trace{minute:start,repeats:0}};
    let incoming=sender.relay(&Routes::new(),&r.stock,&r.origins.stock,
        Hop{speaker:Some(Person(0)),received:now},Person(1),p).unwrap();
    Fact::receive(incoming,&mut r.stock,&mut r.origins.stock,&mut r.origins.left_stock);
    r.see_stock(tap,n,now,p);
    let stamp=|r:&Recall|(r.stock[0].time.minute,r.stock[0].time.repeats);
    assert_eq!(stamp(&r),(now,1));
    assert!(r.origins.stock.is_empty());
    r.see_stock(tap,n,now+2,p);
    r.relocate(&c,Some(site),Some(away[0]),now+3);
    r.relocate(&c,Some(away[0]),Some(site),now+3);
    r.see_stock(tap,n,now+4,p);
    assert_eq!(stamp(&r),(now,1));
    r.relocate(&c,Some(site),Some(away[0]),now+5);
    r.relocate(&c,Some(away[0]),Some(away[1]),now+6);
    r.relocate(&c,Some(away[1]),Some(site),now+6);
    r.see_stock(tap,n,now+6,p);
    r.see_stock(tap,n,now+6,p);
    assert_eq!(stamp(&r),(now+6,2));
    let incoming=|value,minute,at|Fact{key:tap,value,time:Trace{minute,repeats:0}}
        .relay(&Routes::new(),&r.stock,&r.origins.stock,Hop{speaker:Some(Person(0)),received:at},Person(1),p);
    assert!(incoming(n,now+7,now+7).is_none());
    assert!(incoming(n+1,now+6,now+7).is_none());
    let update=incoming(n+1,now+7,now+8).unwrap();
    Fact::receive(update,&mut r.stock,&mut r.origins.stock,&mut r.origins.left_stock);
    assert_eq!(stamp(&r),(now+7,0));
    assert_eq!(r.draw(tap,p,now+8+p.stability),None);
    r.see_stock(tap,n+1,now+8+p.stability,p);
    assert_eq!(stamp(&r),(now+8+p.stability,0));
    assert!(r.origins.empty());
}

#[test]
fn market_exception_keeps_the_exact_path_and_departure_until_actual_sweep(){
    let c=county();
    let mut g=world(&c);
    let [a,b,d]=[Person(0),Person(1),Person(2)];
    let site=g.actors()[d].location();
    let at=g.minute;
    let good=c.products.id[c.items.iter().find(|(_,i)|i.trade&&!i.medium).unwrap().0];
    let value=Tally{bids:vec![(good,1)],asks:vec![]};
    let path=[Hop{speaker:Some(a),received:at},Hop{speaker:Some(b),received:at+1}];
    g.minute=at+2;
    let r=g.recall_at_mut(d);
    Fact::receive((Fact{key:site,value:value.clone(),time:Trace{minute:at,repeats:0}},Box::new(path)),
        &mut r.markets,&mut r.origins.markets,&mut r.origins.left_markets);
    r.relocate(&c,Some(site),None,at+2);
    let late=at+c.parameters.stability+1;
    let kept=|r:&Recall|{
        assert_eq!(&*r.origins.markets[&site],&path);
        assert_eq!(r.origins.left_markets[&site],at+2);
        assert!(r.markets.iter().any(|f|f.key==site&&f.time.minute==at&&f.value==value));
        assert!(r.market_at(site,&c.parameters,late).is_none());
    };
    g.minute=late;
    let mut actor=g.actors()[d].clone();
    actor.forget_lapsed(&c.parameters,late);
    kept(&actor.recall);
    let blocks=g.blocks(&c).unwrap();
    let mut saved=Game::from_blocks(&c,&blocks).unwrap();
    let mut plain:Game=serde_json::from_slice(&serde_json::to_vec(&g).unwrap()).unwrap();
    for candidate in [&mut saved,&mut plain]{
        candidate.restore_indexes(&c).unwrap();
        kept(&candidate.actors()[d].recall);
        assert!(candidate.blocks(&c).unwrap()==blocks);
    }
    actor.expire_memories(&c.parameters,late);
    assert!(!actor.recall.markets.iter().any(|f|f.key==site));
    assert!(!actor.recall.origins.markets.contains_key(&site));
    assert!(!actor.recall.origins.left_markets.contains_key(&site));
    // 同一份可逆编码也可能含坏引用，重编一致不能代替检查。
    for fault in 0..11{
        let mut bad=Game::from_blocks(&c,&blocks).unwrap();
        let r=bad.recall_at_mut(d);
        match fault{
            0=>{r.markets.clear();r.origins.left_markets.clear();}
            1=>r.origins.markets.get_mut(&site).unwrap()[0].speaker=Some(Person(g.actors().len())),
            2=>r.origins.markets.get_mut(&site).unwrap()[0].received=at+2,
            3=>r.origins.markets.get_mut(&site).unwrap()[1].received=late+1,
            4=>{r.origins.left_markets.insert(site,late+1);}
            5=>{r.origins.markets.insert(site,Box::new([]));}
            6=>r.origins.markets.get_mut(&site).unwrap()[1].speaker=Some(d),
            7=>r.origins.markets.get_mut(&site).unwrap()[1].speaker=Some(a),
            8=>{r.markets.clear();r.origins.markets.clear();}
            9=>r.origins.markets.get_mut(&site).unwrap()[0].received=at-1,
            _=>r.markets.iter_mut().find(|f|f.key==site).unwrap().time.repeats=1,
        }
        assert!(bad.restore_indexes(&c).is_err(),"accepted fault {fault}");
    }
}

#[test]
fn both_parties_see_the_live_offer_and_the_empty_board_after_payment(){
    use crate::{view::Selection,game::Action,data::Direction};
    let c=county();
    let mut g=world(&c);
    let sample=crate::samples::order();
    let seller=sample["buyer"].as_str().unwrap();
    let house=sample["house"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    let place=g.actors()[seller].site().clone();
    let site=g.actors()[seller].location();
    let buyer=c.residents.keys().filter(|id|id.as_str()!=seller&&g.payment(id,coin,1).is_some())
        .min_by_key(|id|g.actors()[id.as_str()].site()!=&place).unwrap().clone();
    let pos=g.actors()[seller].pos().clone();
    g.land(&c,&buyer,place.clone(),pos,None);
    let (key,good)=g.ledger().held(house).find_map(|(key,l)|{
        let item=c.items.get(&l.resource)?;
        (l.place.as_ref()==Some(&place)&&item.trade&&!item.fits.is_empty()&&l.wear.is_some())
            .then(||(key.clone(),c.products.id[&l.resource]))
    }).unwrap();
    let due=g.minute+c.parameters.stow_minutes;
    g.begin(&c,seller,Action::Stow{direction:Direction::Pick,owner:house.into(),key:key.clone(),qty:1,to:None},due).unwrap();
    g.advance(&c,due,Some(seller)).unwrap();
    let mut offer=Selection::default();
    offer.lot=Some((seller.into(),key));
    offer.targets.insert("want".into(),coin.into());
    offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.day)]);
    g.trade(&c,seller,"offer.post",&offer).unwrap();
    let mut take=Selection::default();
    take.targets.insert("offer".into(),g.posted(g.actors().id(seller)).next().unwrap().id.clone());
    let before=g.blocks(&c).unwrap();
    let mut swapped=Game::from_blocks(&c,&before).unwrap();
    swapped.restore_indexes(&c).unwrap();
    let p=&c.parameters;
    let live=Tally{bids:vec![],asks:vec![(good,1)]};
    for (w,x,y) in [(&mut g,seller,buyer.as_str()),(&mut swapped,buyer.as_str(),seller)]{
        w.exchange_news(&c,x,y);
        let r=&w.actors()[&buyer].recall;
        assert!(r.market_at(site,p,w.minute)==Some(&live)&&!r.origins.markets.contains_key(&site));
        // 本人看不见自己的挂单，只能听买家讲。
        let r=&w.actors()[seller].recall;
        assert!(r.market_at(site,p,w.minute)==Some(&live)&&r.origins.markets.contains_key(&site));
        w.trade(&c,&buyer,"offer.accept",&take).unwrap();
        assert!(w.standing(&c,&buyer,&place).next().is_none());
        for id in [seller,buyer.as_str()]{
            let r=&w.actors()[id].recall;
            assert!(r.market_at(site,p,w.minute)==Some(&Tally::default()));
            assert!(!r.origins.markets.contains_key(&site));
        }
        w.verify_invariants(&c).unwrap();
    }
    assert!(g.blocks(&c).unwrap()==swapped.blocks(&c).unwrap());
}

#[test]
fn a_homecoming_does_not_rebroadcast_the_first_housemates_news(){
    let c=county();
    let mut g=world(&c);
    let (a,b,d,tap,point,landing)=g.actors().ids().find_map(|a|{
        let peers=g.housemates(a);
        if peers.len()<2{return None;}
        let here=g.actors()[a].location();
        c.geo.nearby.iter().enumerate().find_map(|(k,near)|{
            let &tap=near.iter().find(|&&t|{
                let src=c.geo.source(t).1;
                !c.geo.nearby[here.0].contains(&t)&&g.ledger().reserves()[&src.unit][&src.stock]>0
            })?;
            let point=c.geo.name(Site(k));
            let landing=c.arrive(g.actors().name(peers[0]),point,g.minute).ok()?;
            Some((a,peers[0],peers[1],tap,point,landing))
        })
    }).expect("three residents together at home");
    let names=g.names().clone();
    let src=c.geo.source(tap).1;
    let qty=g.ledger().reserves()[&src.unit][&src.stock];
    let at=g.minute;
    let home=g.actors()[a].site().clone();
    let visit=|g:&mut Game,who:Person|{
        let pos=g.actors()[who].pos().clone();
        g.land(&c,&names[who.0],point.into(),landing.clone(),None);
        g.public_facts(&c,&names[who.0],true);
        g.land(&c,&names[who.0],home.clone(),pos,None);
    };
    visit(&mut g,b);
    g.welcome(&c,&names[a.0]);
    assert_eq!(g.actors()[a].recall.draw(tap,&c.parameters,at),Some(qty));
    assert_eq!(g.actors()[d].recall.draw(tap,&c.parameters,at),None);
    let snapshot=g.blocks(&c).unwrap();
    let mut loaded=Game::from_blocks(&c,&snapshot).unwrap();
    loaded.restore_indexes(&c).unwrap();
    for w in [&mut g,&mut loaded]{
        w.welcome(&c,&names[a.0]);
        let r=&w.actors()[d].recall;
        assert_eq!(&*r.origins.stock[&tap],&[Hop{speaker:Some(b),received:at},Hop{speaker:Some(a),received:at}]);
        assert_eq!(r.draw(tap,&c.parameters,at+c.parameters.stability+1),None);
    }
    assert!(g.blocks(&c).unwrap()==loaded.blocks(&c).unwrap());
    // 后来的亲见改变实量。两种交谈顺序均按原事时刻处理，先收到的不能成为同场发言。
    g.minute+=1;
    g.post(&c,&[crate::ledger::Leg{from:crate::ledger::Source::Field(src.unit.clone(),src.stock.clone()),
        resource:src.product.clone(),qty:1,to:None}]).unwrap();
    visit(&mut g,d);
    let mut reversed=Game::from_blocks(&c,&g.blocks(&c).unwrap()).unwrap();
    reversed.restore_indexes(&c).unwrap();
    for (w,x,y) in [(&mut g,b,d),(&mut reversed,d,b)]{
        let mut reports=w.home_news(&c,x,a);
        reports.combine(w.home_news(&c,y,a));
        reports.resolve();
        let row=reports.stock.iter().find(|(f,_)|f.key==tap).unwrap();
        assert_eq!((row.0.value,row.0.time.minute),(qty-1,at+1));
        w.exchange_news(&c,&names[x.0],&names[y.0]);
        let known=&w.actors()[b].recall;
        assert_eq!(known.draw(tap,&c.parameters,w.minute),Some(qty-1));
        assert_eq!(&*known.origins.stock[&tap],&[Hop{speaker:Some(d),received:at+1}]);
        assert!(!w.actors()[d].recall.origins.stock.contains_key(&tap));
    }
    assert!(g.blocks(&c).unwrap()==reversed.blocks(&c).unwrap());
}

#[test]
fn visible_stock_is_reobserved_after_expiry_but_not_in_sleep_or_in_transit(){
    use crate::{game::Action,ledger::{Leg,Source}};
    let c=county();
    let mut g=world(&c);
    let id=c.residents.keys().find(|id|g.actors()[*id].able(&c)&&g.perceive(&c,id).speed>0).unwrap();
    let i=g.actors().id(id);
    let speed=g.perceive(&c,id).speed;
    let (site,pos,tap,dest,dt,landing)=c.geo.nearby.iter().enumerate().find_map(|(k,near)|{
        let &tap=near.iter().find(|&&t|{
            let s=c.geo.source(t).1;
            g.ledger().reserves()[&s.unit][&s.stock]>=2
        })?;
        let site=Site(k);
        let here=c.geo.name(site);
        let pos=c.arrive(id,here,g.minute).ok()?;
        let (dest,dt,landing)=c.places.keys().filter_map(|p|{
            let there=c.geo.by_name[p];
            if c.clusters.of(there)==c.clusters.of(site)||c.geo.nearby[there.0].contains(&tap){return None;}
            let (dt,landing)=c.walk(here,&pos,p,g.minute,speed).ok()?;
            (dt>=3&&dt<c.day).then(||(p.clone(),dt,landing))
        }).min_by_key(|x|x.1)?;
        Some((site,pos,tap,dest,dt,landing))
    }).expect("visible reserve with a walk into another cluster");
    g.land(&c,id,c.geo.name(site).into(),pos,None);
    let src=c.geo.source(tap).1;
    let draw=Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,to:None};
    let stock=|w:&Game|w.ledger().reserves()[&src.unit][&src.stock];
    let remembered=|w:&Game|w.actors()[i].recall.draw(tap,&c.parameters,w.minute);
    g.before_talking(&c,&[i]);
    assert_eq!(remembered(&g),Some(stock(&g)));
    let mut late=Game::from_blocks(&c,&g.blocks(&c).unwrap()).unwrap();
    late.restore_indexes(&c).unwrap();
    late.minute+=c.parameters.stability+1;
    let mut swept=Game::from_blocks(&c,&late.blocks(&c).unwrap()).unwrap();
    swept.restore_indexes(&c).unwrap();
    for w in [&mut late,&mut swept]{
        assert_eq!(remembered(w),None);
        w.before_talking(&c,&[i]);
        assert_eq!(remembered(w),Some(stock(w)));
        let t=w.actors()[i].recall.stock.iter().find(|f|f.key==tap).unwrap().time;
        assert_eq!((t.minute,t.repeats),(w.minute,0));
    }
    assert!(late.blocks(&c).unwrap()==swept.blocks(&c).unwrap());
    let old=stock(&g);
    g.begin(&c,id,Action::Sleep,g.minute+1).unwrap();
    g.post(&c,std::slice::from_ref(&draw)).unwrap();
    g.before_talking(&c,&[i]);
    assert_eq!(remembered(&g),Some(old));
    g.advance(&c,g.minute+1,None).unwrap();
    g.before_talking(&c,&[i]);
    assert_eq!(remembered(&g),Some(old-1));
    let due=g.minute+dt;
    g.begin(&c,id,Action::Walk{place:dest,landing},due).unwrap();
    g.advance(&c,due-1,None).unwrap();
    assert!(g.actors().is_afloat(i));
    let before=remembered(&g);
    g.post(&c,&[draw]).unwrap();
    g.before_talking(&c,&[i]);
    assert_eq!(remembered(&g),before);
    let transit=g.blocks(&c).unwrap();
    assert!(!transit["mailbox"].is_empty());
    let mut resumed=Game::from_blocks(&c,&transit).unwrap();
    resumed.restore_indexes(&c).unwrap();
    assert!(resumed.blocks(&c).unwrap()==transit);
    for w in [&mut g,&mut resumed]{
        w.advance(&c,due,None).unwrap();
        assert_eq!(w.actors()[i].recall.origins.left_stock.get(&tap),Some(&due));
        w.verify_invariants(&c).unwrap();
    }
    assert!(g.blocks(&c).unwrap()==resumed.blocks(&c).unwrap());
}
