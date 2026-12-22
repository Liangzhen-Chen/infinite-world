use super::*;
use crate::view::Selection;

#[test]
fn checked_save_rebuilds_live_agreement_index_without_changing_bytes(){
    let day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join("agreement-index-013a")).unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let c=&s.data;
    let (id,point,good)=c.residents.keys().find_map(|id|{
        if !s.game.actors()[id].able(c){return None;}
        let (point,goods)=s.game.commission_sources(c,&s.game.perceive(c,id)).into_iter().next()?;
        Some((id,point,goods[0].clone()))
    }).unwrap();
    let mut offer=Selection::default();
    offer.targets.extend([("source".into(),point),("want".into(),good)]);
    offer.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    for _ in 0..12{s.game.mutate_obligation(c,id,"obligation.post",&offer).unwrap();}
    let bytes=serde_json::to_vec(&s.game).unwrap();
    let raw:Game=serde_json::from_slice(&bytes).unwrap();
    assert!(raw.verify_invariants(c).unwrap_err().contains("agreement index"));
    let loaded=s.checked_state(raw).unwrap();
    assert_eq!(serde_json::to_vec(&loaded).unwrap(),bytes);
    for actor in c.residents.keys(){
        let keys=|g:&Game|g.known_agreements(actor).map(|r|r.id.clone()).collect::<Vec<_>>();
        assert_eq!(keys(&loaded),keys(&s.game));
    }
    let pack=s.encode(&s.game,0).unwrap();
    let loaded=s.restore(&pack).unwrap();
    assert_eq!(s.encode(&loaded,0).unwrap(),pack);
    loaded.verify_invariants(c).unwrap();
}
