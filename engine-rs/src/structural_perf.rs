//! Short equivalence checks use the real opening and production actions.
use crate::{data::County,day0::Day0,game::Game};
use serde_json::{json,Value};
use std::path::Path;

pub(crate) fn opened(seed:i64)->(County,Game,Vec<Value>){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    day.manifest.seed=seed;
    let c=County::take(&mut day).unwrap();
    let opening=day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let mut g=Game::new(&c);
    assert_eq!(g.act(&c,&opening,&json!({"payload":"act","act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    (c,g,opening)
}

#[test]
fn structural_carry_kind_matches_source_and_reloaded_opening(){
    for seed in [0,1]{
        let (c,g,_)=opened(seed);
        assert_eq!(Some(c.parameters.carry_kind.as_str()),c.parameters.stow["carryKind"].as_str());
        assert_eq!(g.verify_invariants(&c),Ok(()));
        let bytes=serde_json::to_vec(&g).unwrap();
        let loaded:Game=serde_json::from_slice(&bytes).unwrap();
        assert_eq!(serde_json::to_vec(&loaded).unwrap(),bytes);
        for i in g.actors().ids(){
            for (_,lot) in g.ledger().held(g.actors().name(i)){
                assert_eq!(lot.holding.as_deref()==Some(c.parameters.carry_kind.as_str()),
                    lot.holding.as_deref()==c.parameters.stow["carryKind"].as_str());
            }
        }
    }
}

#[test]
fn structural_deterministic_maps_match_standard_lookups_and_saved_bytes(){
    use crate::{body::Table,index::{Good,Person,Site},ledger::Lot,trade::Offer,view::Selection};
    use std::collections::{BTreeMap,HashMap};
    fn lookups<V:std::fmt::Debug+PartialEq>(fast:&crate::fast_hash::StringMap<V>,old:&HashMap<String,V>){
        assert_eq!(fast.len(),old.len());
        for (name,value) in old{assert_eq!(fast.get(name.as_str()),Some(value));}
    }
    fn sorted_bytes<V:serde::Serialize>(old:&HashMap<String,V>)->Vec<u8>{
        serde_json::to_vec(&old.iter().collect::<BTreeMap<_,_>>()).unwrap()
    }
    for seed in [0,1]{
        let (c,mut g,_)=opened(seed);
        let sites:HashMap<_,_>=c.places.keys().enumerate().map(|(i,n)|(n.clone(),Site(i))).collect();
        let products:HashMap<_,_>=c.items.keys().enumerate().map(|(i,n)|(n.clone(),Good(i))).collect();
        lookups(&c.geo.by_name,&sites);
        lookups(&c.products.id,&products);
        let mut names:Vec<_>=c.residents.keys().chain(c.visitors.keys()).cloned().chain(c.births.values().flat_map(|homes|homes.values())
            .flat_map(|species|species.values()).flat_map(|origins|origins.values()).map(|t|t.subject.clone())).collect();
        names.sort();
        names.dedup();
        let agents:HashMap<_,_>=names.into_iter().enumerate().map(|(i,n)|(n,i)).collect();
        lookups(&c.agent_names,&agents);
        let people:HashMap<_,_>=g.actors().ids().map(|i|(g.actors().name(i).to_owned(),i)).collect();
        for (name,&i) in &people{assert_eq!(g.actors().id(name),i);}
        let [a,_,give,want]=Game::trade_sample(false);
        let v=g.local_goods(&c,&a);
        let (key,lot)=v.lots.iter().find(|(_,l)|l.resource==give&&l.place.is_some()&&l.qty>=2).unwrap();
        let pick=crate::game::Action::Stow{direction:crate::data::Direction::Pick,owner:lot.owner.clone(),key:(*key).clone(),qty:2,to:None};
        let end=g.minute+c.parameters.stow_minutes;
        g.begin(&c,&a,pick,end).unwrap();
        g.advance(&c,end,Some(&a)).unwrap();
        let key=g.ledger().held(&a).find(|(_,l)|l.resource==give&&l.place.is_none()&&l.qty>=1).unwrap().0.clone();
        for _ in 0..12{
            let choice=Selection{targets:Table::from([("want".into(),want.clone())]),
                numbers:Table::from([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]),
                lot:Some((a.clone(),key.clone()))};
            g.trade(&c,&a,"offer.post",&choice).unwrap();
        }
        let bytes=serde_json::to_vec(&g).unwrap();
        let mut restored:Game=serde_json::from_slice(&bytes).unwrap();
        restored.restore_indexes(&c).unwrap();
        assert_eq!(restored.verify_invariants(&c),Ok(()));
        assert_eq!(serde_json::to_vec(&restored).unwrap(),bytes);
        for game in [&g,&restored]{
            let accounts=serde_json::to_vec(game.ledger().goods()).unwrap();
            let old_accounts:HashMap<String,Table<Lot>>=serde_json::from_slice(&accounts).unwrap();
            assert_eq!(accounts,sorted_bytes(&old_accounts));
            let old_keys:BTreeMap<_,_>=old_accounts.iter().collect();
            assert_eq!(game.ledger().goods().into_iter().map(|(n,_)|n).collect::<Vec<_>>(),old_keys.keys().copied().collect::<Vec<_>>());
            let offers=serde_json::to_vec(game.offers()).unwrap();
            let old_offers:HashMap<String,Offer>=serde_json::from_slice(&offers).unwrap();
            assert_eq!(old_offers.len(),12);
            assert_eq!(offers,sorted_bytes(&old_offers));
            for (name,row) in &old_offers{
                assert_eq!(serde_json::to_vec(game.offers().get(name).unwrap()).unwrap(),serde_json::to_vec(row).unwrap());
            }
            let actors=serde_json::to_vec(game.actors()).unwrap();
            let old_actors:HashMap<String,crate::game::Actor>=serde_json::from_slice(&actors).unwrap();
            // Population serializes by its stable arrival/name numbering.
            let mut order:Vec<_>=old_actors.keys().collect();
            order.sort_by_key(|name|people[*name]);
            assert_eq!(game.actors().ids().map(|i|game.actors().name(i)).collect::<Vec<_>>(),order.iter().map(|n|n.as_str()).collect::<Vec<_>>());
            for (name,i) in &people{assert_eq!(game.actors().id(name),Person(i.0));}
            for id in people.keys(){
                let v=game.local_goods(&c,id);
                // visible_terms retains the old cfg(test) projection comparison.
                game.visible_terms(&c,id,v.site,&v.lots);
            }
        }
    }
}
