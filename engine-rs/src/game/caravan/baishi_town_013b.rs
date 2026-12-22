use super::*;

#[test]
fn baishi_013b_demand_loads_default_zero_negative_and_overflow(){
    let table:Value=serde_json::from_str(include_str!("../../../../world/rules/tables/economy/ledger.json")).unwrap();
    let authored=table["rows"].as_array().unwrap().iter().find(|r|r["key"]=="externalMarkets").unwrap()["value"][0].clone();
    let price:i64=authored["demand"].as_object().unwrap().values().map(|v|v[0].as_i64().unwrap()).sum();
    let coin=authored["currency"].as_str().unwrap();
    for (value,expected) in [(None,Some(price)),(Some(json!(1)),Some(price)),(Some(json!(2)),Some(2*price)),
        (Some(json!(0)),None),(Some(json!(-1)),None),(Some(json!(i64::MAX)),None)]{
        let mut row=authored.clone();
        row.as_object_mut().unwrap().remove("demandLoads");
        if let Some(v)=value{row["demandLoads"]=v;}
        let route:Route=serde_json::from_value(row).unwrap();
        assert_eq!(route.loadout().map(|load|load[coin]),expected);
    }
    let mut row=authored;
    for v in row["demand"].as_object_mut().unwrap().values_mut(){v[0]=json!(i64::MAX);}
    assert!(serde_json::from_value::<Route>(row).unwrap().loadout().is_none());
}

// 此场景经过真实首集的十日调度，由常规云端全测运行；本机只跑上面的数值边界小测。
#[test]
fn baishi_013b_one_market_sells_multiple_salt_and_cloth_loads_then_stops(){
    use crate::day0::Day0;
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let control=c.residents.keys().next().unwrap().clone();
    g.resident_start(&c,BTreeSet::from([control])).unwrap();
    let market=c.routes[0].arrival(&c,c.at)+c.parameters.market.open_minute;
    g.advance(&c,market,None).unwrap();
    let (seller,buyer)=c.visitors.iter().find_map(|(seller,t)|{
        let a=g.actors().find(seller)?;
        if a.busy()||a.site()!=t.market.as_ref()?{return None;}
        let cash=&c.routes[t.route?].currency;
        let available=|good:&str|g.ledger.carried(seller).filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
        if available("res_salt")<1010||available("res_linen_cloth")<4{return None;}
        let buyer=c.residents.keys().find(|id|g.actors()[*id].visible_at(a.site())&&!g.actors()[*id].busy()&&g.payment(id,cash,20).is_some())?;
        Some((seller.clone(),buyer.clone()))
    }).expect("cash buyer and fully stocked travellers at the real first market");
    let total=g.ledger().opening_totals(&c).unwrap();
    let r=&c.routes[c.visitors[&seller].route.unwrap()];
    let mut deals=0;
    for good in ["res_salt","res_linen_cloth"]{
        let [_,n]=r.supply[good];
        let keep=r.equipment.get(good).copied().unwrap_or(0);
        let have=g.ledger.carried(&seller).filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
        let count=(have-i128::from(keep))/i128::from(n);
        assert!(count>=2);
        for _ in 0..count{
            g.caravan_step(&c,&seller,None).unwrap();
            let key=g.posted(g.actors.id(&seller)).find(|o|o.give==good).unwrap().id.clone();
            let mut selection=Selection::default();selection.targets.insert("offer".into(),key);
            let now=g.minute;
            g.trade(&c,&buyer,"offer.accept",&selection).unwrap();deals+=1;
            assert_eq!(g.actors[&seller].alarm_time(),Some(now+1));
            assert!(g.trade(&c,&buyer,"offer.accept",&selection).is_err());
            assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
            // 单独执行成交产生的发布者事件，其他现场居民不抢本用例的余货。
            g.minute=now+1;
            g.cancel_wake(g.actors.id(&seller));
        }
        g.caravan_step(&c,&seller,None).unwrap();
        assert!(!g.posted(g.actors.id(&seller)).any(|o|o.give==good));
    }
    assert!(deals>=4);
    let accept=g.metrics.accept;
    for _ in 0..3{g.caravan_step(&c,&seller,None).unwrap();}
    assert_eq!(g.metrics.accept,accept);
    assert!(g.actors[&seller].alarm_time().is_none_or(|at|at>g.minute+1));
    let now=g.minute;
    g.begin(&c,&seller,Action::Wait,now+2).unwrap();
    assert!(!g.cash_continuation(&c,&seller,"res_salt",500));
    g.interrupt(&c,&seller).unwrap();
    g.minute=market-c.parameters.market.open_minute+c.parameters.market.close_minute;
    assert!(!g.cash_continuation(&c,&seller,"res_salt",500));
}
