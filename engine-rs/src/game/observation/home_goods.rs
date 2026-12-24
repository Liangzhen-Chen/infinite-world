//! 家仓只在本人在家时看得见。出门后家里和外地的家户货堆怎样变动，都不进新的见闻。
use super::*;
use crate::{day0::Day0,ledger::{Leg,Source}};
use std::path::Path;

fn seen(g:&Game,id:&str,site:Site)->Option<(i64,Vec<(Good,i128)>)>{
    g.actors[id].observations.iter().find(|o|o.site==site).map(|o|(o.minute,o.household.clone()))
}
// 期望只由账本推出：各户存放在某地、可支用的存量按货种合计。
fn stored(g:&Game,id:&str,place:&str)->BTreeMap<Good,i128>{
    total(g.actors[id].body.household.iter().flat_map(|h|g.ledger.held(h))
        .filter(|(_,l)|l.place.as_deref()==Some(place)&&l.spendable).filter_map(|(_,l)|Some((l.good?,l.qty))))
}
fn total(rows:impl Iterator<Item=(Good,i128)>)->BTreeMap<Good,i128>{
    let mut sum=BTreeMap::new();
    for (g,n) in rows{*sum.entry(g).or_insert(0)+=n;}
    sum
}

#[test]
fn leaving_home_stops_every_sight_of_the_household_store(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    // 家中有可分的散货的一位居民，由外部席位控制，途中不自作主张。
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,house,key,resource,good)=g.actors.ids().find_map(|i|{
        let a=&g.actors[i];
        if a.home.as_ref()!=Some(&a.site){return None;}
        let house=a.body.household.first()?;
        let (key,l)=g.ledger.held(house).find(|(_,l)|l.place.as_ref()==Some(&a.site)&&l.loose&&l.spendable&&l.qty>4&&
            !c.products.needs_vessel(&l.resource)&&c.items[&l.resource].fits.is_empty())?;
        Some((g.actors.name(i).to_owned(),house.clone(),key.clone(),l.resource.clone(),l.good?))
    }).unwrap();
    let home=g.actors[&id].site.clone();
    let ship=|g:&mut Game,to:&str|g.post(&c,&[Leg{from:Source::Lot(house.clone(),key.clone()),
        resource:resource.clone(),qty:1,to:Some((house.clone(),Some(to.into())))}]).unwrap();
    let speed=g.ledger.speed(&c,&id,&g.actors[&id].body);
    let (away,dt,landing)=c.places.iter().filter(|(k,p)|**k!=home&&p.town==c.places[&home].town&&p.anchor.is_some())
        .find_map(|(k,_)|c.walk(&home,g.actors[&id].pos(),k,g.minute,speed).ok().map(|(dt,cell)|(k.clone(),dt.max(1),cell))).unwrap();

    // 在家时只看见放在家里的部分，家户寄放在外地的不算。
    ship(&mut g,&away);
    g.minute+=1;
    g.observe_goods(&c,&id,false);
    let (_,at_home)=seen(&g,&id,g.actors[&id].location).unwrap();
    assert!(at_home.iter().any(|(k,_)|*k==good));
    assert_eq!(total(at_home.into_iter()),stored(&g,&id,&home));

    let end=g.minute+dt;
    g.begin(&c,&id,Action::Walk{place:away.clone(),landing},end).unwrap();
    g.advance(&c,end,Some(&id)).unwrap();
    assert_eq!(g.actors[&id].site(),&away);
    let left=c.geo.by_name[&home];
    let there=g.actors[&id].location;
    let remembered=seen(&g,&id,left).unwrap();
    for arrived in [false,true]{
        // 家里少一件，脚下多一件同户的货。两处都不是本人此刻的家仓见闻。
        ship(&mut g,&away);
        g.minute+=1;
        assert!(stored(&g,&id,&away)[&good]>0);
        assert!(stored(&g,&id,&home)[&good]<total(remembered.1.iter().copied())[&good]);
        g.observe_goods(&c,&id,arrived);
        assert_eq!(seen(&g,&id,there),Some((g.minute,vec![])),"在外不生成家仓见闻");
        assert!(seen(&g,&id,left)==Some(remembered.clone()),"离家后旧见闻不随实存更新");
    }
}
