use super::*;

fn compare(g:&Game,c:&County){
    g.obligations.verify_index().unwrap();
    for id in c.residents.keys(){
        let a=&g.actors()[id];
        let scan=g.obligations.live.values().filter(|r|r.check_time(g.minute).is_ok()&&
            (r.party(id)||r.status=="open"&&!a.away()&&&r.place==a.site())).map(|r|r.id.as_str()).collect::<Vec<_>>();
        assert_eq!(g.known_agreements(id).map(|r|r.id.as_str()).collect::<Vec<_>>(),scan);
        let personal=g.obligations.live.values().filter(|r|r.check_time(g.minute).is_ok()&&r.party(id))
            .map(|r|r.id.as_str()).collect::<Vec<_>>();
        assert_eq!(g.obligations.known(id,a.site(),true,g.minute).map(|r|r.id.as_str()).collect::<Vec<_>>(),personal);
    }
    g.verify_invariants(c).unwrap();
}

#[test]
fn real_agreements_preserve_order_and_rebuild_only_the_projection(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (issuer,point,good)=c.residents.keys().find_map(|id|{
        if !g.actors()[id].able(&c){return None;}
        let (point,goods)=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next()?;
        Some((id,point,goods[0].clone()))
    }).unwrap();
    let mut offer=Selection::default();
    offer.targets.extend([("source".into(),point),("want".into(),good)]);
    offer.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    compare(&g,&c);
    let mut ids=Vec::new();
    for _ in 0..12{
        let row=g.mutate_obligation(&c,issuer,"obligation.post",&offer).unwrap();
        ids.push(row["id"].as_str().unwrap().to_owned());
        compare(&g,&c);
    }
    let saved=serde_json::to_vec(&g).unwrap();
    let mut restored:Game=serde_json::from_slice(&saved).unwrap();
    assert!(restored.obligations.lookup.parties.is_empty());
    assert!(restored.obligations.verify_index().is_err());
    restored.restore_indexes(&c).unwrap();
    compare(&restored,&c);
    assert_eq!(saved,serde_json::to_vec(&restored).unwrap());
    restored.obligations.lookup.parties.get_mut(issuer).unwrap().remove(&ids[0]);
    assert!(restored.verify_invariants(&c).unwrap_err().contains("agreement index"));
    restored.restore_indexes(&c).unwrap();
    {
        let mut active:Game=serde_json::from_slice(&saved).unwrap();
        active.restore_indexes(&c).unwrap();
        let worker=c.residents.keys().find(|id|*id!=issuer&&active.actors()[*id].able(&c)).unwrap();
        let a=&active.actors()[issuer];
        let (site,pos)=(a.site().clone(),a.pos().clone());
        active.land(&c,worker,site,pos,None);
        let mut take=Selection::default();
        take.targets.insert("id".into(),ids[0].clone());
        active.mutate_obligation(&c,worker,"obligation.accept",&take).unwrap();
        compare(&active,&c);
        active.terminate_agreements(&c,worker).unwrap();
        compare(&active,&c);
        active.minute+=c.day;
        active.expire_agreements(&c).unwrap();
        active.obligations.verify_index().unwrap();
        assert!(active.obligations.live.is_empty());
        assert!(active.obligations.lookup.public.is_empty()&&active.obligations.lookup.parties.is_empty());
        assert!(active.obligations.expiry.is_none());
    }
    for id in ids{
        let mut cancel=Selection::default();
        cancel.targets.insert("id".into(),id);
        restored.mutate_obligation(&c,issuer,"obligation.cancel",&cancel).unwrap();
        compare(&restored,&c);
    }
    assert!(restored.obligations.lookup.parties.is_empty());
    assert!(restored.obligations.lookup.public.is_empty());
}
