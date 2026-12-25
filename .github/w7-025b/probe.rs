
// 取证专用，不合入。逐日记孩子缺盐、各户存盐与盐的买卖食用，并开完整流水。
#[test]
fn probe_025b_week_three(){
    let d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let root=std::env::temp_dir().join(format!("county-probe-{}",std::process::id()));
    let mut s=Session::open(d,root).unwrap();
    let opening=&s.d.initial.opening[0];
    let lodge=opening["cascade"]["lodge"]["allow"][0][0].clone();
    let create=json!({"payload":"act","act":opening["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
    assert_eq!(s.dispatch("act",json!({"route":"menu","body":create})).unwrap()["result"],"ok");
    let c=&s.data;
    let houses:BTreeMap<_,_>=c.residents.iter().map(|(id,r)|(id.clone(),r.body.household.first().unwrap_or(id).clone())).collect();
    let children:BTreeSet<_>=c.residents.iter().filter_map(|(id,r)|
        c.growth.rates(r.body.profile,c.at,None,c.scale,|_,_,_,_,_|{}).unwrap().2.is_none().then(||id.clone())).collect();
    println!("P_MAP {}",json!({"houses":houses,"children":children,"day":c.day,"at":c.at}));
    for day in 1..=22usize{
        let c=&s.data;
        let g=&mut s.game;
        g.metrics=Default::default();
        g.metrics.flow=day>=8;
        assert_eq!(g.step(c,c.day)["result"],"ok");
        let severity=|id:&str|g.actors()[id].body_at(c,g.minute).needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity;
        let salt=|k:&str|g.ledger().held(k).filter(|(_,l)|l.resource=="res_salt").map(|(_,l)|l.qty as i64).sum::<i64>();
        let coin=|k:&str|g.ledger().held(k).filter(|(_,l)|c.items.get(&l.resource).is_some_and(|v|v.medium)).map(|(_,l)|l.qty as i64).sum::<i64>();
        let people=houses.iter().map(|(id,h)|(id.clone(),json!([h,severity(id),salt(id),coin(id),g.actors()[id.as_str()].site()]))).collect::<BTreeMap<_,_>>();
        let homes=houses.values().collect::<BTreeSet<_>>().into_iter().map(|h|(h.clone(),json!([salt(h),coin(h)]))).collect::<BTreeMap<_,_>>();
        println!("P_DAY {}",json!({"day":day,"minute":g.minute,"people":people,"homes":homes,
            "sales":g.metrics.sales.iter().filter(|r|r.2=="res_salt").collect::<Vec<_>>(),
            "eaten":g.metrics.eaten.iter().filter(|r|r.2=="res_salt").collect::<Vec<_>>()}));
        let v=c.visitors.keys().filter(|id|g.actors().find(id.as_str()).is_some()).map(|id|(id.clone(),{
            let a=json!(g.actors()[id.as_str()]);json!([a["visit"],a["site"],a["body"]["needs"]])})).collect::<BTreeMap<_,_>>();
        println!("P_VISIT {}",json!({"day":day,"v":v}));
    }
}
