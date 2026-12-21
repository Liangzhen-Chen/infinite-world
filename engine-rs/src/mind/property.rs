use super::*;
use crate::{day0::Day0,data::Direction,memory::Trace};
use std::path::Path;

#[test]
fn ordered_piece_stays_in_hand_and_urgent_supply_survives_sale(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,house,name,keys)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id).unwrap();
        let house=b.view.body.household.first()?;
        if b.residence!=Some(b.view.site){return None;}
        b.view.lots.iter().find_map(|(_,l)|{
            if l.owner!=*house||l.place.is_none()||l.wear.is_none()||b.surplus(&l.resource)<=0{return None;}
            let item=&c.items[&l.resource];
            if !item.fits.keys().any(|r|vessel::holds(item,r)>0){return None;}
            let keys=b.view.lots.iter().filter(|(_,k)|k.owner==*house&&k.place.is_some()&&k.wear.is_some()&&k.resource==l.resource)
                .map(|(k,_)|(*k).clone()).collect::<Vec<_>>();
            (keys.len()>=2).then(||(id.clone(),house.clone(),l.resource.clone(),keys))
        })
    }).unwrap();
    let good=c.products.id[&name];
    let when=Trace{minute:g.minute,repeats:0};
    g.recall_mut(&id).orders.push((good,1,when));
    let before=g.projected(&c,&id).unwrap().surplus(&name);
    let move_piece=|g:&mut Game,direction:Direction,key:&String|{
        let put=direction==Direction::Put;
        let end=g.minute+c.parameters.stow_minutes;
        let owner=if put{id.clone()}else{house.clone()};
        g.begin(&c,&id,Action::Stow{direction,owner,key:key.clone(),qty:1,to:put.then(||house.clone())},end).unwrap();
        g.minute=end;
        g.settle(&c,&id).unwrap();
    };
    let check=|g:&Game,expected:i128,unloaded:usize|{
        let mut b=g.projected(&c,&id).unwrap();
        for n in &mut b.view.body.to_mut().needs{n.severity=UNIT;}
        assert_eq!(b.surplus(&name),before);
        assert_eq!(b.ready_to_sell(good),expected);
        assert_eq!(b.can_sell_amount(good,1),expected>0);
        assert!(b.supply().is_none());
        let mut intent=work::Intent::default();
        let first=b.unload(&mut intent);
        let mut count=intent.extra.iter().filter(|(k,_)|keys.contains(k)).count();
        if let Some(Plan::Start(Action::Stow{key,..},_))=first{count+=usize::from(keys.contains(&key));}
        assert_eq!(count,unloaded);
    };
    move_piece(&mut g,Direction::Pick,&keys[0]);
    check(&g,0,0);
    move_piece(&mut g,Direction::Put,&keys[0]);
    assert_eq!(g.projected(&c,&id).unwrap().surplus(&name),before);
    move_piece(&mut g,Direction::Pick,&keys[0]);
    move_piece(&mut g,Direction::Pick,&keys[1]);
    check(&g,1,1);
    g.recall_mut(&id).stall.push((good,before as i64));
    check(&g,1,2);
    g.verify_invariants(&c).unwrap();
    eprintln!("ORDER-PIECES {id} {house} {name} {keys:?} spare={before}");
}
