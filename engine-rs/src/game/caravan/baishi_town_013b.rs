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

// 真实首集开集时尚无居民买方，推进同一集日内的真实调度直至交易前提成立。
#[test]
fn baishi_013b_one_market_sells_multiple_salt_and_cloth_loads_then_stops(){
    use crate::day0::Day0;
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let control=c.residents.keys().next().unwrap().clone();
    g.resident_start(&c,BTreeSet::from([control])).unwrap();
    let market=c.routes[0].arrival(&c,c.at)+c.parameters.market.open_minute;
    let close=c.routes[0].arrival(&c,c.at)+c.parameters.market.close_minute;
    g.advance(&c,market,None).unwrap();
    let (seller,buyer)=loop{
      let pair=c.visitors.iter().find_map(|(seller,t)|{
        let a=g.actors().find(seller)?;
        if a.busy()||a.site()!=t.market.as_ref()?{return None;}
        let cash=&c.routes[t.route?].currency;
        let available=|good:&str|g.ledger.carried(seller).filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
        if available("res_salt")<1010||available("res_linen_cloth")<4{return None;}
        let buyer=c.residents.keys().find(|id|g.actors()[*id].visible_at(a.site())&&!g.actors()[*id].busy()&&g.payment(id,cash,20).is_some())?;
        Some((seller.clone(),buyer.clone()))
      });
      if let Some(pair)=pair{break pair;}
      assert!(g.minute+1<close,"cash buyer and fully stocked travellers at the real first market");
      g.advance(&c,g.minute+1,None).unwrap();
    };
    assert!(g.minute>=market&&g.minute<close);
    let total=g.ledger().opening_totals(&c).unwrap();
    let r=&c.routes[c.visitors[&seller].route.unwrap()];
    let goods=["res_salt","res_linen_cloth"];
    let stock=|g:&Game,id:&str,good:&str|g.ledger.carried(id)
        .filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
    let available=|g:&Game,good:&str|stock(g,&seller,good)-i128::from(r.equipment.get(good).copied().unwrap_or(0));
    let initial=goods.map(|good|available(&g,good));
    // 每次入口都同时核盐、布；居民收入从各自实物账独立取证，不能由行商末差倒推。
    let step=|g:&mut Game|{
        let before=goods.map(|good|available(g,good));
        let residents=c.residents.keys().map(|id|(id,goods.map(|good|stock(g,id,good)))).collect::<BTreeMap<_,_>>();
        g.caravan_step(&c,&seller,None).unwrap();
        let mut taken=[0i128;2];
        for (id,prior) in residents{
            for (i,good) in goods.iter().enumerate(){
                let received=stock(g,id,good)-prior[i];
                assert!(received>=0,"resident lost {good} during caravan step: {id}");
                if id==&buyer{assert_eq!(received,0,"test buyer must buy the posted load");}
                else{taken[i]+=received;}
            }
        }
        for (i,good) in goods.iter().enumerate(){
            let after=available(g,good);
            assert!(before[i]>=0&&after>=0,"equipment reserve: {good}");
            assert_eq!(before[i]-after,taken[i],"unaccounted caravan stock: {good}");
        }
        assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
        taken
    };
    let mut others=[0i128;2];
    let mut bought=[0i128;2];
    let mut paid=0;
    assert!(g.payment(&buyer,&r.currency,20).is_some());
    let mut deals=0;
    for (i,good) in goods.iter().enumerate(){
        let [price,n]=r.supply[*good];
        assert!(n>0&&price+1>0&&initial[i]>=2*i128::from(n));
        loop{
            assert!(g.minute<close,"all loads must sell within the first market");
            let taken=step(&mut g);
            for j in 0..goods.len(){others[j]+=taken[j];}
            let remaining=available(&g,good);
            let offer=g.posted(g.actors.id(&seller)).find(|o|o.give==*good);
            if remaining<i128::from(n){
                assert!(remaining>=0);
                assert!(offer.is_none(),"no listing below one saleable load");
                break;
            }
            let offer=offer.expect("saleable stock must be posted after every caravan step");
            assert_eq!([offer.qty,offer.want_qty],[n,price+1]);
            assert_eq!(offer.want,r.currency);
            paid+=offer.want_qty;
            assert!(paid<=20,"the selected buyer's verified payment must cover all loads");
            assert!(g.payment(&buyer,&r.currency,offer.want_qty).is_some());
            let key=offer.id.clone();
            let mut selection=Selection::default();selection.targets.insert("offer".into(),key);
            let now=g.minute;
            let buyer_before=stock(&g,&buyer,good);
            g.trade(&c,&buyer,"offer.accept",&selection).unwrap();deals+=1;bought[i]+=1;
            assert_eq!(available(&g,good),remaining-i128::from(n));
            assert_eq!(stock(&g,&buyer,good)-buyer_before,i128::from(n));
            assert_eq!(g.actors[&seller].alarm_time(),Some(now+1));
            assert!(g.trade(&c,&buyer,"offer.accept",&selection).is_err());
            assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
            // 下一分钟执行发布者入口，入口内仍照常处理其他居民的真实买单。
            g.minute=now+1;
            g.cancel_wake(g.actors.id(&seller));
        }
        assert!(bought[i]>=2,"test buyer must buy multiple loads of {good}");
    }
    assert!(deals>=4);
    let accept=g.metrics.accept;
    for _ in 0..3{assert_eq!(step(&mut g),[0,0]);}
    assert_eq!(g.metrics.accept,accept);
    assert!(g.actors[&seller].alarm_time().is_none_or(|at|at>g.minute+1));
    for (i,good) in goods.iter().enumerate(){
        let n=i128::from(r.supply[*good][1]);
        let final_stock=available(&g,good);
        assert!(0<=final_stock&&final_stock<n);
        assert!(!g.posted(g.actors.id(&seller)).any(|o|o.give==*good));
        assert_eq!(initial[i]-final_stock,others[i]+bought[i]*n,"complete sales accounting: {good}");
    }
    let now=g.minute;
    assert!(now>=market&&now<close);
    assert!(c.parameters.market.hours(now,c.day).1.is_some());
    assert_eq!(Some(g.actors[&seller].site().as_str()),c.visitors[&seller].market.as_deref());
    assert!(!g.actors[&seller].outside());
    assert!(g.actors[&seller].activity().is_none());
    assert!(!g.actors[&seller].busy());
    assert!(g.cash_continuation(&c,&seller,"res_salt",500));
    assert!(c.parameters.tick>0);
    g.begin(&c,&seller,Action::Sleep,now+c.parameters.tick).unwrap();
    assert!(g.actors[&seller].busy());
    assert!(!g.cash_continuation(&c,&seller,"res_salt",500));
    // 零分钟中断经统一结束入口清空活动，不推进其他居民或改变营业时段。
    g.interrupt(&c,&seller).unwrap();
    assert_eq!(g.minute,now);
    assert!(g.actors[&seller].activity().is_none());
    assert!(!g.actors[&seller].busy());
    assert_eq!(Some(g.actors[&seller].site().as_str()),c.visitors[&seller].market.as_deref());
    assert!(!g.actors[&seller].outside());
    assert!(c.parameters.market.hours(g.minute,c.day).1.is_some());
    assert!(g.cash_continuation(&c,&seller,"res_salt",500));
    g.minute=close;
    assert!(c.parameters.market.hours(g.minute,c.day).1.is_none());
    assert_eq!(Some(g.actors[&seller].site().as_str()),c.visitors[&seller].market.as_deref());
    assert!(!g.actors[&seller].outside());
    assert!(g.actors[&seller].activity().is_none());
    assert!(!g.actors[&seller].busy());
    assert!(!g.cash_continuation(&c,&seller,"res_salt",500));
}
