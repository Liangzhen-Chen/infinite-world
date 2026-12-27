//! 用创世的实物和存量经过实际写口，分别核算仍在场的、消耗的和流失的量。
use super::*;
use crate::{day0::Day0,game::Game};
use std::path::Path;

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

#[test]
fn broken_vessel_loses_old_and_incoming_contents_once(){
    let c=county();
    let (id,vessel,src,uses)=c.residents.iter().find_map(|(id,r)|{
        for l in c.inventory.iter().filter(|l|l.spendable&&l.instance.is_some()
            &&l.place.as_ref()==Some(&r.place)&&r.body.household.contains(&l.owner)){
            let Some(rule)=c.usage.rules.get(&l.resource) else{continue};
            if rule.into.is_empty()||rule.per<=0{continue;}
            let left=c.usage.aged.get(l.instance.as_ref().unwrap()).map_or(c.scale,|x|x.0);
            let uses=(left-1)/rule.per+1;
            if uses<2{continue;}
            if let Some(src)=c.sources.values().flatten().find(|s|s.vessel&&s.qty.parse::<i64>().unwrap()>uses
                &&Ledger::capacity(&c,l,&s.product).is_ok_and(|cap|cap>=2)
                &&c.inventory.iter().filter(|b|b.owner==*id&&b.place.is_none())
                    .all(|b|b.resource!=s.product&&Ledger::capacity(&c,b,&s.product)==Ok(0))){
                return Some((id,l,src,uses));
            }
        }
        None
    }).expect("household vessel with two or more draws left");
    let mut g=Game::new(&c);
    g.resident_start(&c,[id.clone()].into()).unwrap();
    let key=row_key(&vessel.purpose,&vessel.resource,&vessel.key);
    g.post(&c,&[Leg{from:Source::Lot(vessel.owner.clone(),key.clone()),resource:vessel.resource.clone(),
        qty:1,to:Some((id.clone(),None))}]).unwrap();
    let draw=|qty|Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),
        qty,to:Some((id.clone(),None))};
    let start=g.ledger().reserves()[&src.unit][&src.stock];
    for turn in 1..uses{
        assert_eq!(g.write_take(&c,id,draw(1)).unwrap(),(0,0));
        if turn<uses-1{
            let (k,_)=g.ledger().in_hand(id).find(|(_,l)|l.resource==src.product).unwrap();
            let leg=Leg{from:Source::Lot(id.clone(),k.clone()),resource:src.product.clone(),qty:1,to:None};
            g.post(&c,&[leg]).unwrap();
        }
    }
    let before=g.blocks(&c).unwrap();
    assert!(g.write_take(&c,id,draw(start+1)).is_err());
    assert!(g.blocks(&c).unwrap()==before);
    let mut restored=Game::from_blocks(&c,&before).unwrap();
    restored.restore_indexes(&c).unwrap();
    for world in [&mut g,&mut restored]{
        assert_eq!(world.write_take(&c,id,draw(1)).unwrap(),(2,1));
        let b=world.ledger();
        assert!(b.lot(id,&key).is_none());
        assert!(!b.carried(id).any(|l|l.resource==src.product));
        let flows=b.flows();
        let site=world.actors()[id].site();
        let [loss]=flows.losses[site].as_slice() else{panic!("one loss at the carrier's site")};
        assert_eq!((&loss.resource,loss.qty),(&src.product,2));
        let used=flows.outflow.get(&src.product).copied().unwrap_or_default();
        assert_eq!(used,i128::from(uses-2));
        assert_eq!(start-b.reserves()[&src.unit][&src.stock],used+loss.qty);
        assert_eq!(flows.outflow[&vessel.resource],1);
        world.verify_invariants(&c).unwrap();
    }
    let after=g.blocks(&c).unwrap();
    assert!(restored.blocks(&c).unwrap()==after);
    let mut saved=Game::from_blocks(&c,&after).unwrap();
    saved.restore_indexes(&c).unwrap();
    saved.verify_invariants(&c).unwrap();
    assert!(saved.blocks(&c).unwrap()==after);
    let mut damaged=serde_json::to_value(g.ledger()).unwrap();
    damaged["losses"][g.actors()[id].site().as_str()][0]["qty"]="1".into();
    let mut damaged:Ledger=serde_json::from_value(damaged).unwrap();
    damaged.restore_indexes(&c);
    assert!(damaged.verify(&c,&[]).is_err());
}

#[test]
fn resource_identity_and_accumulated_outflow_are_checked_before_commit(){
    let c=county();
    let mut b=Ledger::open(&c,&[]).unwrap();
    let src=c.sources.values().flatten().find(|s|s.qty.parse::<i128>().unwrap()>1).unwrap();
    let leg=Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,to:None};
    let other=c.items.keys().find(|r|*r!=&src.product).unwrap();
    let wrong=Leg{resource:other.clone(),..leg.clone()};
    let before=serde_json::to_vec(&b).unwrap();
    assert_eq!(b.post(&c,std::slice::from_ref(&wrong)),Err(INVALID));
    assert_eq!(b.post(&c,&[leg.clone(),wrong]),Err(INVALID));
    assert_eq!(serde_json::to_vec(&b).unwrap(),before);
    let shard=c.shard_map.of(&src.unit);
    b.shards.at_mut(shard).outflow.insert(src.product.clone(),i128::MAX-1);
    let before=serde_json::to_vec(&b).unwrap();
    let legs=[leg.clone(),leg];
    assert_eq!(b.check_post(&c,&legs),Err(INVALID));
    assert_eq!(b.post(&c,&legs),Err(INVALID));
    assert_eq!(serde_json::to_vec(&b).unwrap(),before);
}
