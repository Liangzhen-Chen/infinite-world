use super::*;

#[test]
fn replacement_here_is_stable_and_keeps_existing_or_unconfirmed_goods(){
    assert_eq!(replacement_here("first",["third","second"].into_iter()),Some("second"));
    assert_eq!(replacement_here("first",["second","third"].into_iter()),Some("second"));
    assert_eq!(replacement_here("third",["second","third"].into_iter()),None);
    assert_eq!(replacement_here("first",std::iter::empty()),None);
}

#[test]
fn arrival_corrects_only_the_witnessed_need_and_not_from_carried_stock(){
    use crate::{day0::Day0,ledger::{Leg,Source}};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    // 选一处没有同需取用点、只有一种可食家存的住处，连同户旁观者一起留样。
    let (id,peer,site,i,other,old,actual,legs)=c.residents.keys().find_map(|id|{
        let a=&g.actors[id];
        if a.home.as_ref()!=Some(a.site()){return None;}
        let peer=g.family_here(g.actors.id(id)).find(|&p|p!=g.actors.id(id))?;
        let v=g.local_goods(&c,id);
        v.body.needs.iter().enumerate().find_map(|(i,n)|{
            n.feel?;
            let supports=|r:&str|c.items[r].supply[&v.body.species].get(&n.id).is_some_and(|&q|q>0);
            if v.here.iter().any(|s|supports(&s.row.product)){return None;}
            let lots:Vec<_>=v.lots.iter().filter(|(_,l)|supports(&l.resource)).collect();
            let actual=&lots.first()?.1.resource;
            if lots.iter().any(|(_,l)|l.place.is_none()||l.resource!=*actual||!l.loose){return None;}
            let old=c.items.keys().find(|k|*k!=actual&&supports(k))?;
            let other=v.body.needs.iter().enumerate().find(|(j,m)|*j!=i&&m.feel.is_some())?.0;
            let legs=lots.iter().map(|(k,l)|Leg{from:Source::Lot(l.owner.clone(),(**k).clone()),
                resource:l.resource.clone(),qty:l.qty,to:Some((id.clone(),None))}).collect::<Vec<_>>();
            Some((id,peer,a.location(),i,other,old.clone(),actual.clone(),legs))
        })
    }).expect("存在实物可领用的家庭");
    let who=g.actors.id(id);
    let seen=Trace{minute:g.minute,repeats:0};
    for p in [who,peer]{
        let a=&mut g.actors[p];
        a.trials.clear();
        for need in [i,other]{
            let n=&mut a.body.needs[need];
            n.severity=n.feel.unwrap().max(1);
            a.trials.push(Experience{site,need,resource:old.clone(),seen,stuck:None,won:2,lost:1});
        }
    }
    let arrive=|g:&mut Game|{
        g.recall_mut(id).goal=Some((site,i));
        g.check_goal(&c,id);
    };
    arrive(&mut g);
    assert_eq!(g.actors[who].trials[0].resource,actual);
    assert_eq!(g.actors[who].trials[1].resource,old);
    assert_eq!(g.actors[peer].trials[0].resource,old);
    assert_eq!(g.actors[peer].trials[0].won,2);
    arrive(&mut g);
    assert_eq!(g.actors[who].trials[0].resource,actual);
    // 全数领用后，归户前的旧记录和仅随身携带的货物都不能作为地点供应。
    g.ledger.post(&c,&legs).unwrap();
    g.actors[who].trials[0].resource=old.clone();
    arrive(&mut g);
    let trial=&g.actors[who].trials[0];
    assert_eq!(trial.resource,old);
    assert_eq!((trial.won,trial.lost),(5,1));
    assert_eq!(g.actors[who].trials[1].won,2);
}
