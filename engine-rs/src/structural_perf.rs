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
