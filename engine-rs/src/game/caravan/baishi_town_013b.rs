use super::*;

#[test]
fn baishi_013b_three_routes_real_first_round_and_fourteen_loads(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    c.validate_routes().unwrap();
    assert_eq!(c.routes.len(),3);
    assert_eq!(c.visitors.len(),12);
    let mut supply=BTreeMap::new();
    let mut demand=BTreeSet::new();
    let mut warehouses:BTreeMap<String,i128>=BTreeMap::new();
    let mut cash=0;
    for r in &c.routes{
        assert_eq!(r.party.len(),4);
        let load=r.loadout().unwrap();
        cash+=load[&r.currency]*r.party.len() as i64;
        for (good,[_,n]) in &r.supply{
            let actual=load[good]-r.equipment.get(good).copied().unwrap_or(0);
            assert_eq!(actual,n*r.loads.get(good).copied().unwrap_or(1));
            assert!(supply.insert(good.as_str(),actual*r.party.len() as i64*14).is_none());
        }
        for good in r.demand.keys(){assert!(demand.insert(good.as_str()));}
        for (good,n) in &r.warehouse{*warehouses.entry(good.clone()).or_default()+=i128::from(*n);}
        for (good,n) in &load{
            assert!(i128::from(*n)*r.party.len() as i128*14<=i128::from(r.warehouse[good]),"fourteen full loadouts {}/{good}",r.node);
        }
        println!("ROUTE024 {}",json!({"node":r.node,"party":r.party.iter().map(|m|m.id.as_str()).collect::<Vec<_>>(),
            "cash_each":load[&r.currency],"demand_loads":r.demand_loads,"warehouse":r.warehouse}));
    }
    assert_eq!(cash,552);
    assert_eq!(demand,BTreeSet::from(["res_wood","res_oat_flatbread","res_cloth_shoes","res_clay_pot","res_charcoal","res_wood_spoon","res_tool_handle"]));
    assert_eq!(supply,BTreeMap::from([("res_salt",420000),("res_linen_cloth",672),("res_clothes",168),
        ("res_patch_bundle",168),("res_pine_board",336),("res_iron",168),("res_sickle",168)]));
    assert_eq!(warehouses,BTreeMap::from([("res_water".into(),550000),("res_oats".into(),200000),("res_salt".into(),450000),
        ("res_coin_civic".into(),8000),("res_linen_cloth".into(),700),("res_pine_board".into(),360),("res_iron".into(),200),
        ("res_patch_bundle".into(),200),("res_sickle".into(),200),("res_clothes".into(),360),("res_clay_pot".into(),400)]));
    let mut daily_salt=0i128;
    for r in c.residents.values(){
        c.growth.rates(r.body.profile,c.at,None,c.scale,|_,id,_,_,amount|{
            if id=="bneed_salt"{
                let per_gram=i128::from(c.items["res_salt"].supply[&r.body.species][id]);
                daily_salt+=(i128::from(amount)+per_gram-1)/per_gram;
            }
        }).unwrap();
    }
    println!("SALT024 {}",json!({"opening_daily_g":daily_salt,"opening_daily_140_g":daily_salt*140,"fourteen_commercial_g":supply["res_salt"]}));
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let total=g.ledger.opening_totals(&c).unwrap();
    let arrival=c.routes[0].arrival(&c,c.at);
    assert!(c.routes.iter().all(|r|r.arrival(&c,c.at)==arrival));
    g.advance(&c,arrival,None).unwrap();
    for (id,t) in &c.visitors{
        let a=&g.actors[id];
        let r=&c.routes[t.route.unwrap()];
        assert_eq!(a.visit.as_ref().unwrap().imports,r.loadout().unwrap(),"full actual entry {id}");
        let mass=g.ledger.mass(&c,id);
        let motion=a.motion(&c,&a.body);
        assert!(mass<=i128::from(motion.capacity));
        let speed=motion.speed(&c.parameters.speed,c.scale,mass);
        let market=t.market.as_deref().unwrap();
        let (out,landing)=c.walk(a.site(),a.pos(),market,g.minute,speed).unwrap();
        let close=a.departure(&c).unwrap();
        let (back,_)=c.walk(market,&landing,&r.gate,close,speed).unwrap();
        assert!(g.minute+out<close);
        assert!(close+back<arrival+c.day);
        println!("ENTRY024 {}",json!({"id":id,"node":r.node,"mass":mass,"capacity":motion.capacity,"scale":c.scale,
            "out_minutes":out,"back_minutes":back,"close":close,"deadline":arrival+c.day,"manifest":a.visit.as_ref().unwrap().imports}));
    }
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
    g.advance(&c,arrival+c.day-1,None).unwrap();
    for (id,t) in &c.visitors{
        let a=&g.actors[id];
        let v=a.visit.as_ref().unwrap();
        let r=&c.routes[t.route.unwrap()];
        assert!(!a.lost);
        assert!(v.departed.is_some_and(|at|at<arrival+c.day),"actual return {id}");
        assert_eq!(g.ledger.mass(&c,id),0);
        let returned=v.exports.iter().map(|(good,n)|i128::from(*n)*i128::from(c.items[good].mass)).sum::<i128>();
        let capacity=a.motion(&c,&a.body).capacity;
        assert!(returned<=i128::from(capacity),"actual return capacity {id}");
        println!("EXIT024 {}",json!({"id":id,"node":r.node,"returned_mass":returned,"capacity":capacity,"departed":v.departed,
            "imports":v.imports,"exports":v.exports}));
    }
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
}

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
    let mut deals=0;
    for cargo in ["res_salt","res_linen_cloth"]{
    let mut g=Game::new(&c);
    let control=c.residents.keys().next().unwrap().clone();
    g.resident_start(&c,BTreeSet::from([control])).unwrap();
    let market=c.routes[0].arrival(&c,c.at)+c.parameters.market.open_minute;
    let close=c.routes[0].arrival(&c,c.at)+c.parameters.market.close_minute;
    g.advance(&c,market,None).unwrap();
    let seller=loop{
      let pair=c.visitors.iter().find_map(|(seller,t)|{
        let a=g.actors().find(seller)?;
        if a.busy()||a.site()!=t.market.as_ref()?{return None;}
        let r=&c.routes[t.route?];
        if !r.supply.contains_key(cargo){return None;}
        let cash=&r.currency;
        let available=|good:&str|g.ledger.carried(seller).filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
        let [_,n]=r.supply[cargo];
        let price=g.caravan_quote(&c,seller,r,cargo)?.ask(n)?;
        let freight=available(cargo)-i128::from(r.equipment.get(cargo).copied().unwrap_or(0));
        if freight<2*i128::from(n){return None;}
        // 逐位核真实钱包与收货能力，不要求同一居民付完整车货款。
        let funded=c.residents.keys().filter(|id|{
            let buyer=&g.actors()[*id];
            buyer.visible_at(a.site())&&!buyer.busy()&&buyer.able(&c)
        }).map(|id|{
            let Some(key)=g.payment(id,cash,price) else{return 0;};
            let mut packs=(g.ledger.goods()[id][&key].qty/i128::from(price)).min(freight/i128::from(n)) as i64;
            while packs>0&&g.mobile_exchange(&c,id,&key,packs*price,cargo,packs*n,false).is_err(){packs-=1;}
            packs
        }).sum::<i64>();
        if i128::from(funded)<freight/i128::from(n){return None;}
        Some(seller.clone())
      });
      if let Some(pair)=pair{break pair;}
      assert!(g.minute+1<close,"{cargo}: present specialist, multiple loads and real per-order funding must coexist");
      g.advance(&c,g.minute+1,None).unwrap();
    };
    assert!(g.minute>=market&&g.minute<close);
    let total=g.ledger().opening_totals(&c).unwrap();
    let r=&c.routes[c.visitors[&seller].route.unwrap()];
    assert!(r.supply.contains_key(cargo));
    let goods=vec![cargo];
    let stock=|g:&Game,id:&str,good:&str|g.ledger.carried(id)
        .filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
    let available=|g:&Game,good:&str|stock(g,&seller,good)-i128::from(r.equipment.get(good).copied().unwrap_or(0));
    let initial=goods.iter().map(|good|available(&g,good)).collect::<Vec<_>>();
    // 两条专营线路分别核盐、布；居民收入从各自实物账独立取证。
    let step=|g:&mut Game|{
        let before=goods.iter().map(|good|available(g,good)).collect::<Vec<_>>();
        let residents=c.residents.keys().map(|id|(id,goods.iter().map(|good|stock(g,id,good)).collect::<Vec<_>>())).collect::<BTreeMap<_,_>>();
        g.caravan_step(&c,&seller,None).unwrap();
        let mut taken=vec![0i128;goods.len()];
        for (id,prior) in residents{
            for (i,good) in goods.iter().enumerate(){
                let received=stock(g,id,good)-prior[i];
                assert!(received>=0,"resident lost {good} during caravan step: {id}");
                taken[i]+=received;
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
    let mut others=vec![0i128;goods.len()];
    let mut bought=vec![0i128;goods.len()];
    let mut paid=0;
    let mut quoted=0;
    let mut payers=BTreeSet::new();
    for (i,good) in goods.iter().enumerate(){
        let [_,n]=r.supply[*good];
        assert!(n>0&&initial[i]>=2*i128::from(n));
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
            // 挂出的每一包都按此刻的统一估值叫价，严格高于估值，也不是写死的价目加一。
            let quote=g.caravan_quote(&c,&seller,r,good).unwrap();
            assert_eq!([offer.qty,offer.want_qty],[n,quote.ask(n).unwrap()]);
            assert!(quote.above(offer.want_qty,n));
            quoted+=offer.want_qty;
            assert_eq!(offer.want,r.currency);
            let buyer=c.residents.keys().find(|id|{
                let a=&g.actors()[*id];
                a.visible_at(g.actors()[&seller].site())&&!a.busy()&&a.able(&c)&&
                    g.payment(id,&r.currency,offer.want_qty).is_some_and(|key|
                        g.mobile_exchange(&c,id,&key,offer.want_qty,good,n,false).is_ok())
            }).expect("each posted load has a present resident with real payment and carrying room").clone();
            assert!(g.payment(&buyer,&r.currency,offer.want_qty).is_some());
            let price=offer.want_qty;
            let buyer_cash=stock(&g,&buyer,&r.currency);
            let seller_cash=stock(&g,&seller,&r.currency);
            assert!(buyer_cash>=i128::from(price),"each buyer must fund this actual order");
            paid+=price;
            payers.insert(buyer.clone());
            let key=offer.id.clone();
            let mut selection=Selection::default();selection.targets.insert("offer".into(),key);
            let now=g.minute;
            let buyer_before=stock(&g,&buyer,good);
            g.trade(&c,&buyer,"offer.accept",&selection).unwrap();deals+=1;bought[i]+=1;
            assert_eq!(available(&g,good),remaining-i128::from(n));
            assert_eq!(stock(&g,&buyer,good)-buyer_before,i128::from(n));
            assert_eq!(stock(&g,&buyer,&r.currency),buyer_cash-i128::from(price));
            assert_eq!(stock(&g,&seller,&r.currency),seller_cash+i128::from(price));
            assert_eq!(g.actors[&seller].alarm_time(),Some(now+1));
            assert!(g.trade(&c,&buyer,"offer.accept",&selection).is_err());
            assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
            // 下一分钟执行发布者入口，入口内仍照常处理其他居民的真实买单。
            g.minute=now+1;
            g.deliver_mail(&c,None,&mut None).unwrap();g.embark(&c);g.post_mail(&c);
            g.cancel_wake(g.actors.id(&seller));
        }
        assert!(bought[i]>=2,"test buyer must buy multiple loads of {good}");
    }
    assert_eq!(paid,quoted);
    println!("MULTILOAD024 {}",json!({"cargo":cargo,"seller":seller,"buyers":payers,"manual_loads":bought[0],"paid":paid}));
    let accept=g.metrics.accept;
    for _ in 0..3{assert_eq!(step(&mut g),vec![0;goods.len()]);}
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
    assert!(r.supply.iter().any(|(good,[_,n])|available(&g,good)>=i128::from(*n))||
        r.demand.iter().any(|(good,[_,n])|g.caravan_quote(&c,&seller,r,good).and_then(|q|q.bid(*n)).is_some_and(|price|
            g.payment(&seller,&r.currency,price).is_some_and(|key|g.mobile_exchange(&c,&seller,&key,price,good,*n,false).is_ok()))),
        "续营必须有整包余货或真实可买的一份货");
    assert!(g.cash_continuation(&c,&seller));
    assert!(c.parameters.tick>0);
    g.begin(&c,&seller,Action::Sleep,now+c.parameters.tick).unwrap();
    assert!(g.actors[&seller].busy());
    assert!(!g.cash_continuation(&c,&seller));
    // 零分钟中断经统一结束入口清空活动，不推进其他居民或改变营业时段。
    g.interrupt(&c,&seller).unwrap();
    assert_eq!(g.minute,now);
    assert!(g.actors[&seller].activity().is_none());
    assert!(!g.actors[&seller].busy());
    assert_eq!(Some(g.actors[&seller].site().as_str()),c.visitors[&seller].market.as_deref());
    assert!(!g.actors[&seller].outside());
    assert!(c.parameters.market.hours(g.minute,c.day).1.is_some());
    assert!(g.cash_continuation(&c,&seller));
    // 将余货和现钱真实放下，装备仍随身，营业和空闲前提均保持。
    let mut extra=r.supply.keys().map(|good|(good.clone(),available(&g,good))).collect::<BTreeMap<_,_>>();
    let site=g.actors[&seller].site().clone();
    let mut legs=vec![];
    for (key,l) in g.ledger.held(&seller).filter(|(k,l)|l.place.is_none()&&g.can_pay(&c,&seller,k,l)){
        let qty=if l.resource==r.currency{l.qty}else if let Some(left)=extra.get_mut(&l.resource){
            let qty=l.qty.min(*left);*left-=qty;qty
        }else{0};
        if qty>0{legs.push(Leg{from:Source::Lot(seller.clone(),key.clone()),resource:l.resource.clone(),qty,to:Some((seller.clone(),Some(site.clone())))});}
    }
    let pieces=legs.iter().filter_map(|leg|match &leg.from{
        Source::Lot(_,key) if g.ledger.goods()[&seller][key].instance.is_some()=>Some(key.clone()),_=>None,
    }).collect::<Vec<_>>();
    g.post(&c,&legs).unwrap();
    for key in pieces{g.set_holding(&c,&seller,&seller,&key,None).unwrap();}
    assert_eq!(stock(&g,&seller,&r.currency),0);
    assert!(r.supply.iter().all(|(good,[_,n])|available(&g,good)<i128::from(*n)));
    assert!(!g.cash_continuation(&c,&seller));
    g.verify_invariants(&c).unwrap();
    g.minute=close;
    assert!(c.parameters.market.hours(g.minute,c.day).1.is_none());
    assert_eq!(Some(g.actors[&seller].site().as_str()),c.visitors[&seller].market.as_deref());
    assert!(!g.actors[&seller].outside());
    assert!(g.actors[&seller].activity().is_none());
    assert!(!g.actors[&seller].busy());
    assert!(!g.cash_continuation(&c,&seller));
    }
    assert!(deals>=4);
}

#[test]
fn baishi_013b_border_stages_before_install_and_half_capacity_load_is_safe(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let id=c.visitors.keys().next().unwrap().clone();
    let route=c.visitors[&id].route.unwrap();
    let arrival=c.routes[route].arrival(&c,c.at);
    while g.minute<arrival{
        g.minute=(g.minute/c.day+1)*c.day;
        g.grow_fields(&c).unwrap();
    }
    let liquid=c.routes[route].equipment.keys().find(|good|c.products.needs_vessel(good)).unwrap().clone();
    *c.routes[route].equipment.get_mut(&liquid).unwrap()+=1;
    let before=serde_json::to_vec(&g).unwrap();
    assert_eq!(g.crossings(&c),Err(DENIED));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before,"容量拒绝不能写入人物、visit、占位或账本");
    assert!(g.actors.find(&id).is_none());
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
    *c.routes[route].equipment.get_mut(&liquid).unwrap()-=1;
    g.crossings(&c).unwrap();
    let candidate=c.visitors.keys().find_map(|id|{
        let a=&g.actors()[id];
        let r=&c.routes[c.visitors[id].route.unwrap()];
        let full=r.loadout().unwrap().iter().map(|(good,n)|i128::from(*n)*i128::from(c.items[good].mass)).sum::<i128>();
        let gear=r.equipment.iter().map(|(good,n)|i128::from(*n)*i128::from(c.items[good].mass)).sum::<i128>();
        let normal=a.motion(&c,&a.body).capacity;
        for (need,n) in a.body.needs.iter().enumerate(){
            for &severity in n.marks.iter().filter(|&&s|s>0&&s<=crate::body::UNIT&&n.lethal.is_none_or(|limit|s<limit)){
                let mut body=a.body.clone();
                body.needs[need].severity=severity;
                let motion=a.motion(&c,&body);
                if motion.capacity>0&&motion.capacity<=normal/2&&full>i128::from(motion.capacity)
                    &&gear<=i128::from(motion.capacity)&&motion.stride>0{
                    return Some((id.clone(),need,severity,normal));
                }
            }
        }
        None
    });
    assert!(candidate.is_some(),"a legal nonlethal need stage must reduce real capacity by at least half while preserving equipment room");
    let (id,need,severity,normal)=candidate.unwrap();
    let route=c.visitors[&id].route.unwrap();
    let r=&c.routes[route];
    let total=g.ledger.opening_totals(&c).unwrap();
    g.border(&c,&id,r,false,None).unwrap();
    let a=g.actors.get_mut(&id).unwrap();
    let base=(a.body.capacity,a.body.speed);
    a.body.needs[need].severity=severity;
    let capacity=a.motion(&c,&a.body).capacity;
    assert!(a.able(&c));
    assert!(capacity>0&&capacity<=normal/2);
    assert_eq!((a.body.capacity,a.body.speed),base);
    println!("LOAD024 {}",json!({"id":id,"need":a.body.needs[need].id,"severity":severity,
        "normal_capacity":normal,"effective_capacity":capacity,"base_capacity":base.0,"base_speed":base.1,"scale":c.scale}));
    let full=r.loadout().unwrap().iter().map(|(good,n)|i128::from(*n)*i128::from(c.items[good].mass)).sum::<i128>();
    assert!(full>i128::from(capacity));
    assert!(g.border(&c,&id,r,true,None).unwrap());
    assert!(g.ledger.mass(&c,&id)<=i128::from(capacity));
    for (good,n) in &r.equipment{
        assert!(g.ledger.carried(&id).filter(|l|l.resource==*good).map(|l|l.qty).sum::<i128>()>=i128::from(*n));
    }
    let a=&g.actors[&id];
    let motion=a.motion(&c,&a.body);
    let speed=motion.speed(&c.parameters.speed,c.scale,g.ledger.mass(&c,&id));
    let market=c.visitors[&id].market.as_deref().unwrap();
    let (_,landing)=c.walk(a.site(),a.pos(),market,g.minute,speed).unwrap();
    let close=a.departure(&c).unwrap();
    let (back,_)=c.walk(market,&landing,&r.gate,close,speed).unwrap();
    assert!(close+back<a.visit.as_ref().unwrap().entered+c.day);
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
}

#[test]
fn baishi_013b_exchange_capacity_and_strict_return_deadline(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let open=c.routes[0].arrival(&c,c.at)+c.parameters.market.open_minute;
    g.advance(&c,open,None).unwrap();
    let id=c.visitors.iter().find(|(id,t)|g.actors()[*id].site()==t.market.as_ref().unwrap()&&!g.actors()[*id].busy()).unwrap().0.clone();
    let route=c.visitors[&id].route.unwrap();
    let capacity=g.actors[&id].motion(&c,&g.actors[&id].body).capacity;
    assert!(g.caravan_exchange(&c,&id,i128::from(capacity)).is_ok());
    assert_eq!(g.caravan_exchange(&c,&id,i128::from(capacity)+1),Err("why_too_heavy"));
    assert!(g.caravan_exchange(&c,&id,0).is_ok());
    let a=&g.actors[&id];
    let motion=a.motion(&c,&a.body);
    let dt=c.walk(a.site(),a.pos(),&c.routes[route].gate,a.departure(&c).unwrap(),motion.speed(&c.parameters.speed,c.scale,0)).unwrap().0;
    c.parameters.market.close_minute=c.day-dt;
    assert_eq!(g.caravan_exchange(&c,&id,0),Err("why_too_heavy"));
    let cash=&c.routes[route].currency;
    let key=g.payment(&id,cash,1).unwrap();
    assert!(c.items[cash].mass>c.items["res_salt"].mass);
    assert_eq!(g.mobile_exchange(&c,&id,&key,1,"res_salt",1,false),Ok(()));
    assert_eq!(g.mobile_exchange(&c,&id,&key,1,"res_salt",1,true),Ok(()));
    let salt_key=g.payment(&id,"res_salt",1).unwrap();
    assert!(i128::from(c.items[cash].mass)>i128::from(c.items["res_salt"].mass));
    assert_eq!(g.mobile_exchange(&c,&id,&salt_key,1,cash,1,false),Err("why_too_heavy"));
    assert_eq!(g.mobile_exchange(&c,&id,&salt_key,1,cash,1,true),Err("why_maker_too_heavy"));
    c.parameters.market.close_minute-=1;
    assert!(g.caravan_exchange(&c,&id,0).is_ok());
    let resident=c.residents.keys().next().unwrap();
    assert!(g.caravan_exchange(&c,resident,i128::from(capacity)+1).is_ok());
}

#[test]
fn baishi_013b_standing_caravan_gain_cache_tracks_version_and_same_minute_motion(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let peer=c.residents.keys().next().unwrap().clone();
    g.resident_start(&c,BTreeSet::from([peer.clone()])).unwrap();
    let arrival=c.routes[0].arrival(&c,c.at);
    g.advance(&c,arrival+c.parameters.market.open_minute,None).unwrap();
    let (seller,key,need,severity)=loop{
        for id in c.visitors.keys(){
            let a=g.actors.get_mut(id).unwrap();
            if !a.busy(){a.project_body(&c,g.minute,false,true);}
        }
        let found=c.visitors.keys().find_map(|id|{
            let a=&g.actors[id];
            if a.busy()||!a.able(&c)||!a.visible_at(a.site())||a.departure(&c).is_none(){return None;}
            let o=g.posted(g.actors.id(id)).find(|o|{
                g.ledger.goods()[id][&o.from].loose&&extra_mass_for_test(&c,o)>0
                    &&g.standing(&c,&peer,a.site()).any(|row|row.id==o.id)
            })?;
            let mass=g.ledger.mass(&c,id);
            let normal=a.motion(&c,&a.body).capacity;
            a.body.needs.iter().enumerate().find_map(|(need,n)|{
                n.marks.iter().copied().filter(|&s|s>0&&s<=crate::body::UNIT&&n.lethal.is_none_or(|limit|s<limit)).find_map(|severity|{
                    let mut body=a.body.clone();body.needs[need].severity=severity;
                    let motion=a.motion(&c,&body);
                    (motion.capacity>0&&motion.capacity<normal&&i128::from(motion.capacity)<mass)
                        .then(||(id.clone(),o.id.clone(),need,severity))
                })
            })
        });
        if let Some(found)=found{break found;}
        assert!(g.minute+1<arrival+c.parameters.market.close_minute,"native loose gain and fatigue witness exists");
        g.advance(&c,g.minute+1,None).unwrap();
    };
    let site=g.actors[&seller].site().clone();
    let visible=|g:&Game|g.standing(&c,&peer,&site).any(|o|o.id==key);
    assert!(visible(&g));
    let before=g.checked_counts(&key);
    assert!(visible(&g));assert!(visible(&g));
    let hits=g.checked_counts(&key);
    assert_eq!(hits,(before.0+2,before.1),"standing reuses the same gain offer twice");
    let slot=g.ledger.owner(&seller).unwrap();
    let version=g.ledger.version(slot);let minute=g.minute;
    let old=g.actors[&seller].body.needs[need].severity;
    assert!(g.actors[&seller].anchor.is_none());
    g.actors.get_mut(&seller).unwrap().body.needs[need].severity=severity;
    assert!(!visible(&g));
    let tired=g.checked_counts(&key);
    assert_eq!(tired.1,hits.1+1,"same minute/version crosses the motion key");
    assert_eq!(g.minute,minute);assert_eq!(g.ledger.version(slot),version);
    assert!(!visible(&g));
    assert_eq!(g.checked_counts(&key),(tired.0+1,tired.1));
    g.actors.get_mut(&seller).unwrap().body.needs[need].severity=old;
    assert!(visible(&g));
    let restored=g.checked_counts(&key);
    assert_eq!(restored.1,tired.1+1);
    let (lot,resource)=g.ledger.held(&seller).find(|(_,l)|l.loose&&l.qty>0).map(|(k,l)|(k.clone(),l.resource.clone())).unwrap();
    let totals=g.ledger.opening_totals(&c).unwrap();
    g.post(&c,&[crate::ledger::Leg{from:crate::ledger::Source::Lot(seller.clone(),lot),resource,qty:1,to:Some((seller.clone(),None))}]).unwrap();
    assert_ne!(g.ledger.version(slot),version);
    assert!(visible(&g));
    assert_eq!(g.checked_counts(&key).1,restored.1+1,"ledger version invalidates gain cache");
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),totals);
    g.verify_routes(&c).unwrap();g.verify_invariants(&c).unwrap();
    println!("MAKER_CACHE024 gain_hits=2 same_minute_motion_invalidated=true version_invalidated=true full_side_oracle=true");
}

fn extra_mass_for_test(c:&County,o:&crate::trade::Offer)->i128{
    i128::from(c.items[&o.want].mass)*i128::from(o.want_qty)-i128::from(c.items[&o.give].mass)*i128::from(o.qty)
}

#[test]
fn baishi_013b_tired_caravan_unloads_but_heavier_quotes_recheck_motion(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let arrival=c.routes[0].arrival(&c,c.at);
    g.advance(&c,arrival+c.parameters.market.open_minute,None).unwrap();
    let delta=|o:&crate::trade::Offer|i128::from(c.items[&o.want].mass)*i128::from(o.want_qty)
        -i128::from(c.items[&o.give].mass)*i128::from(o.qty);
    let witness=loop{
        for id in c.visitors.keys(){
            if let Some(a)=g.actors.get_mut(id){
                if !a.busy()&&c.visitors[id].market.as_ref()==Some(a.site()){
                    a.project_body(&c,g.minute,false,true);
                }
            }
        }
        let found=c.visitors.keys().find_map(|id|{
            let a=&g.actors[id];
            if a.busy()||!a.able(&c)||c.visitors[id].market.as_ref()!=Some(a.site()){return None;}
            let sale=g.posted(g.actors.id(id)).find(|o|delta(o)<0)?;
            let buy=g.posted(g.actors.id(id)).find(|o|delta(o)>0&&g.mobile_exchange(&c,id,&o.from,o.qty,&o.want,o.want_qty,true).is_ok())?;
            let buyer=c.residents.keys().find(|peer|{
                let p=&g.actors[*peer];
                p.visible_at(a.site())&&!p.busy()&&p.able(&c)&&g.payment(peer,&sale.want,sale.want_qty).is_some_and(|key|
                    g.mobile_exchange(&c,peer,&key,sale.want_qty,&sale.give,sale.qty,false).is_ok())
            })?;
            let mass=g.ledger.mass(&c,id);
            assert!(a.anchor.is_none());
            let current=a.body.clone();
            let normal=a.motion(&c,&current).capacity;
            let tired=current.needs.iter().enumerate().find_map(|(need,n)|{
                n.marks.iter().copied().filter(|&s|s>0&&s<=crate::body::UNIT&&n.lethal.is_none_or(|limit|s<limit)).find_map(|severity|{
                    let mut body=current.clone();body.needs[need].severity=severity;
                    let motion=a.motion(&c,&body);
                    (motion.capacity>0&&motion.capacity<normal&&motion.stride>0&&i128::from(motion.capacity)<mass).then_some((need,severity))
                })
            })?;
            Some((id.clone(),buyer.clone(),sale.id.clone(),buy.id.clone(),tired))
        });
        if let Some(found)=found{break found;}
        assert!(g.minute+1<arrival+c.parameters.market.close_minute,"real first-market unload, purchase and legal fatigue witness must exist");
        g.advance(&c,g.minute+1,None).unwrap();
    };
    let (seller,buyer,sale_id,buy_id,(need,severity))=witness;
    g.actors.get_mut(&seller).unwrap().project_body(&c,g.minute,false,true);
    assert!(g.actors[&seller].departure(&c).is_some(),"real caravan return deadline exists");
    assert!(g.actors[&seller].anchor.is_none(),"fatigue fixture uses committed body readings");
    let site=g.actors[&seller].site().clone();
    let reason=|g:&Game,key:&str|{
        let lots=g.ledger().held(&buyer).collect::<Vec<_>>();
        g.visible_terms(&c,&buyer,&site,&lots).into_iter().find(|q|q.id==key).expect("posted quote is visible").reason
    };
    assert_eq!(reason(&g,&sale_id),None);
    assert_eq!(reason(&g,&buy_id),None);
    assert!(g.standing(&c,&buyer,&site).any(|o|o.id==buy_id));
    let slot=g.ledger.owner(&seller).unwrap();
    let version=g.ledger().version(slot);
    let totals=g.ledger().opening_totals(&c).unwrap();
    let original=g.actors[&seller].body.clone();
    let normal=g.actors[&seller].motion(&c,&original).capacity;
    g.actors.get_mut(&seller).unwrap().body.needs[need].severity=severity;
    assert!(g.actors[&seller].anchor.is_none());
    let tired=g.actors[&seller].motion(&c,&g.actors[&seller].body).capacity;
    assert!(tired>0&&tired<normal&&i128::from(tired)<g.ledger().mass(&c,&seller));
    println!("FATIGUE024 {}",json!({"id":seller,"minute":g.minute,"need":g.actors[&seller].body.needs[need].id,
        "severity":severity,"normal_capacity":normal,"tired_capacity":tired,"mass":g.ledger().mass(&c,&seller),
        "departure":g.actors[&seller].departure(&c),"anchor_none":g.actors[&seller].anchor.is_none()}));
    assert!(g.actors[&seller].able(&c));
    assert_eq!(g.ledger().version(slot),version,"fatigue changes no ledger version");
    let buy=&g.offers()[&buy_id];
    assert!(delta(buy)>0);
    assert_eq!(g.mobile_exchange(&c,&seller,&buy.from,buy.qty,&buy.want,buy.want_qty,false),Err("why_too_heavy"));
    assert_eq!(g.mobile_exchange(&c,&seller,&buy.from,buy.qty,&buy.want,buy.want_qty,true),Err("why_maker_too_heavy"));
    assert_eq!(reason(&g,&buy_id),Some("why_maker_too_heavy"));
    assert!(!g.standing(&c,&buyer,&site).any(|o|o.id==buy_id),"standing maker_side and shown refusal agree without ledger invalidation");
    let sale=&g.offers()[&sale_id];
    let change=delta(sale);
    assert!(change<0);
    assert_eq!(reason(&g,&sale_id),None);
    let mass=g.ledger().mass(&c,&seller);
    assert_eq!(g.caravan_exchange(&c,&seller,mass),Err("why_too_heavy"));
    let mut selection=Selection::default();selection.targets.insert("offer".into(),sale_id);
    g.trade(&c,&buyer,"offer.accept",&selection).unwrap();
    assert_eq!(g.ledger().mass(&c,&seller),mass+change,"real unloading trade reduces carried mass");
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),totals);
    g.actors.get_mut(&seller).unwrap().body=original;
    assert_eq!(reason(&g,&buy_id),None);
    g.verify_routes(&c).unwrap();g.verify_invariants(&c).unwrap();
}

fn outland()->County{
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}
fn opening(c:&County)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    g
}
// 只推进过境与地块：在场的行商散集即从口岸离境，随后翻到下一个零点。
fn nightfall(c:&County,g:&mut Game){
    for id in c.visitors.keys(){
        if g.actors.find(id).is_none_or(|a|a.lost||a.outside()){continue;}
        g.minute=g.actors[id].departure(c).unwrap();
        g.caravan_step(c,id,None).unwrap();
        assert!(g.actors[id].outside());
    }
    g.minute=(g.minute/c.day+1)*c.day;
    g.grow_fields(c).unwrap();
    g.crossings(c).unwrap();
}
fn need<'a>(g:&'a Game,id:&str,key:&str)->&'a crate::body::Need{
    g.actors[id].body.needs.iter().find(|n|n.id==key).unwrap()
}
// 登记过的最重一档，尚未致死。
fn worst(n:&crate::body::Need)->i64{
    let limit=n.lethal.unwrap_or(crate::body::UNIT+1);
    n.marks.iter().copied().filter(|&m|m<limit).max().unwrap()
}
fn burden(g:&mut Game,id:&str,keys:&[&str]){
    let a=g.actors.get_mut(id).unwrap();
    assert!(a.outside()&&a.anchor.is_none());
    for n in a.body.needs.iter_mut().filter(|n|keys.contains(&n.id.as_str())){n.severity=worst(n);}
}
fn stock(g:&Game,holder:&str,good:&str)->i128{
    g.ledger.carried(holder).filter(|l|l.resource==good).map(|l|l.qty).sum()
}
fn feeds(c:&County,g:&Game,id:&str,good:&str,keys:&[&str])->bool{
    c.items.get(good).and_then(|it|it.supply.get(&g.actors[id].body.species)).is_some_and(|s|keys.iter().any(|k|s.get(*k).is_some_and(|&n|n>0)))
}
// 把一处外埠里能满足这些需要的存货和地里的存量全部耗尽。照常过账，记作队员所耗。
fn exhaust(c:&County,g:&mut Game,r:&Route,keys:&[&str]){
    let eater=&r.party[0].id;
    let mut legs=vec![];
    for holder in [&r.node,&r.settlement.household]{
        for (key,l) in g.ledger.held(holder).filter(|(_,l)|feeds(c,g,eater,&l.resource,keys)){
            legs.push(Leg{from:Source::Lot(holder.clone(),key.clone()),resource:l.resource.clone(),qty:l.qty,to:None});
        }
    }
    let drained=legs.len();
    for s in r.settlement.plots.iter().flat_map(|p|&c.sources[&p.id]).filter(|s|feeds(c,g,eater,&s.product,keys)){
        let qty=g.ledger.reserves()[&s.unit][&s.stock];
        if qty>0{legs.push(Leg{from:Source::Field(s.unit.clone(),s.stock.clone()),resource:s.product.clone(),qty,to:None});}
    }
    assert!(drained>0);
    g.post(c,&legs).unwrap();
    let eaten=&mut g.actors.get_mut(eater).unwrap().visit.as_mut().unwrap().eaten;
    for l in &legs[..drained]{*eaten.entry(l.resource.clone()).or_default()+=l.qty as i64;}
    g.verify_routes(c).unwrap();
}
fn reload(c:&County,g:&Game)->Game{
    let bytes=serde_json::to_vec(g).unwrap();
    let mut out:Game=serde_json::from_slice(&bytes).unwrap();
    out.restore_indexes(c).unwrap();
    out.verify_invariants(c).unwrap();
    assert_eq!(serde_json::to_vec(&out).unwrap(),bytes);
    out
}

// 真实日程跑完首趟，离境时又困又缺盐。十天后回来已睡足补足，吃喝全从外埠实账里扣。
#[test]
fn outland_025b_rest_and_meals_come_from_real_stock(){
    let c=outland();
    let mut g=opening(&c);
    let first=c.routes[0].arrival(&c,c.at);
    g.advance(&c,first+c.day-1,None).unwrap();
    let total=g.ledger.opening_totals(&c).unwrap();
    let mut debts=BTreeMap::new();
    for id in c.visitors.keys(){
        burden(&mut g,id,&["bneed_sleep","bneed_salt"]);
        debts.insert(id.clone(),[need(&g,id,"bneed_sleep").severity,need(&g,id,"bneed_salt").severity]);
    }
    let out=g.actors[c.visitors.keys().next().unwrap()].visit.as_ref().unwrap().departed.unwrap();
    let back=c.routes[0].arrival(&c,out);
    assert!(back-first>=2*c.parameters.market.period_days*c.day);
    g.advance(&c,back,None).unwrap();
    for (id,[sleep,salt]) in &debts{
        let a=&g.actors[id];
        let v=a.visit.as_ref().unwrap();
        assert!(!a.lost&&!a.outside()&&v.trips==2&&v.entered==back,"return {id}");
        let now=[need(&g,id,"bneed_sleep").severity,need(&g,id,"bneed_salt").severity];
        println!("REST025 {}",json!({"id":id,"before":[sleep,salt],"after":now,"eaten":v.eaten,"gathered":v.gathered}));
        assert!(now[0]<sleep/2,"sleep {id}");
        assert!(now[1]<salt/2,"salt {id}");
        for key in ["bneed_water","bneed_satiety","bneed_salt"]{
            assert!(v.eaten.iter().any(|(k,&n)|n>0&&feeds(&c,&g,id,k,&[key])),"{key} {id}");
        }
    }
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
    // 重返当刻存盘，读回后与原局各续一天，逐字节相同。
    let mut twin=reload(&c,&g);
    for game in [&mut g,&mut twin]{game.advance(&c,back+c.day,None).unwrap();}
    g.verify_invariants(&c).unwrap();
    assert!(serde_json::to_vec(&g).unwrap()==serde_json::to_vec(&twin).unwrap(),"reload drift");
}

// 零点结算只记账，不叫醒人。睡到一半跨零点的，要一直睡到原定醒来的时刻。
#[test]
fn outland_025b_midnight_does_not_wake_a_sleeper(){
    let c=outland();
    let mut g=opening(&c);
    while g.minute<c.routes[0].arrival(&c,c.at){nightfall(&c,&mut g);}
    let mut slept=0;
    for _ in 0..c.routes[0].journey_days{
        nightfall(&c,&mut g);
        g.verify_routes(&c).unwrap();
        for (id,t) in &c.visitors{
            let a=&g.actors[id];
            let Some(due)=a.visit.as_ref().unwrap().rest else{continue};
            assert!(a.outside()&&a.settled==g.minute&&due>g.minute&&due<g.minute+c.day,"{id}");
            // 按睡眠推到醒来那一刻的身体，与真正走完这段的身体逐项相同。
            let mut wanted=a.clone();
            wanted.project_body(&c,due,true,true);
            let mut run=reload(&c,&g);
            run.minute=due;
            run.sojourn(&c,id,&c.routes[t.route.unwrap()]).unwrap();
            let levels=|a:&Actor|a.body.needs.iter().map(|n|(n.id.clone(),n.severity)).collect::<Vec<_>>();
            assert_eq!(levels(&run.actors[id]),levels(&wanted),"woken {id} at {}",g.minute);
            assert!(run.actors[id].visit.as_ref().unwrap().rest.is_none());
            slept+=1;
        }
    }
    println!("SLEEP025 {slept}");
    assert!(slept>0);
}

// 家里没有余粮时，水、粮、盐都从外仓批次扣。
#[test]
fn outland_025b_node_itself_pays_water_grain_and_salt(){
    let mut c=outland();
    let homes=c.routes.iter().map(|r|r.settlement.household.clone()).collect::<BTreeSet<_>>();
    assert!(homes.iter().all(|h|c.inventory.iter().any(|l|&l.owner==h)));
    c.inventory.retain(|l|!homes.contains(&l.owner));
    let mut g=opening(&c);
    let total=g.ledger.opening_totals(&c).unwrap();
    while g.minute<c.routes[0].arrival(&c,c.at){nightfall(&c,&mut g);}
    nightfall(&c,&mut g);
    for id in c.visitors.keys(){burden(&mut g,id,&["bneed_salt"]);}
    let goods=["res_water","res_oats","res_salt"];
    let before:Vec<_>=c.routes.iter().map(|r|goods.map(|k|stock(&g,&r.node,k))).collect();
    let tally=|g:&Game,r:&Route|goods.map(|k|r.party.iter().map(|m|{
        let v=g.actors[&m.id].visit.as_ref().unwrap();
        v.eaten.get(k).copied().unwrap_or(0)
    }).sum::<i64>());
    let prior:Vec<_>=c.routes.iter().map(|r|tally(&g,r)).collect();
    nightfall(&c,&mut g);
    for (i,r) in c.routes.iter().enumerate(){
        let after=goods.map(|k|stock(&g,&r.node,k));
        let used=tally(&g,r);
        println!("NODE025 {}",json!({"node":r.node,"before":before[i].map(|n|n as i64),"after":after.map(|n|n as i64),"used":used}));
        for k in 0..goods.len(){
            assert!(used[k]>prior[i][k]&&after[k]<before[i][k],"{} {}",r.node,goods[k]);
        }
    }
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
}

// 粮盐断绝、只剩水：觉照睡，饥饿与缺盐按本人每日用量加重，不会凭空回满。
#[test]
fn outland_025b_empty_store_never_refills_hunger_or_salt(){
    let c=outland();
    let mut g=opening(&c);
    let total=g.ledger.opening_totals(&c).unwrap();
    while g.minute<c.routes[0].arrival(&c,c.at){nightfall(&c,&mut g);}
    nightfall(&c,&mut g);
    for r in &c.routes{exhaust(&c,&mut g,r,&["bneed_salt","bneed_satiety"]);}
    for id in c.visitors.keys(){burden(&mut g,id,&["bneed_sleep"]);}
    let keys=["bneed_salt","bneed_satiety"];
    let start:BTreeMap<_,_>=c.visitors.keys().map(|id|(id.clone(),(g.minute,g.actors[id].body.needs.clone()))).collect();
    let mut last=start.iter().map(|(id,(_,needs))|(id.clone(),needs.clone())).collect::<BTreeMap<_,_>>();
    for _ in 0..3{
        nightfall(&c,&mut g);
        for (id,(from,needs)) in &start{
            let elapsed=i128::from(g.minute-from);
            for key in keys{
                let n=needs.iter().find(|n|n.id==key).unwrap();
                assert_eq!(n.awake,n.asleep);
                let now=need(&g,id,key).severity;
                assert!(now>=last[id].iter().find(|n|n.id==key).unwrap().severity,"{key} refilled {id}");
                let due=i128::from(n.severity)+i128::from(n.awake)*elapsed/i128::from(c.day);
                let due=due.min(n.lethal.unwrap_or(crate::body::UNIT).into());
                // 每段推进各舍入一次，误差不会超过历时的分钟数。
                assert!((i128::from(now)-due).abs()<=elapsed,"{key} {id} {now} {due}");
            }
            let debt=needs.iter().find(|n|n.id=="bneed_sleep").unwrap();
            let slept=need(&g,id,"bneed_sleep").severity;
            assert!(i128::from(debt.severity-slept)<=i128::from(-debt.asleep)*elapsed/i128::from(c.day)+elapsed,"sleep faster than rest {id}");
            last.insert(id.clone(),g.actors[id].body.needs.clone());
        }
    }
    for (id,(_,needs)) in &start{
        let debt=needs.iter().find(|n|n.id=="bneed_sleep").unwrap().severity;
        assert!(need(&g,id,"bneed_sleep").severity<debt/2,"rested {id}");
        assert!(!g.actors[id].lost);
    }
    g.verify_invariants(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
}

// 连水也断了的那一队在县外渴死。按期登记死亡，不再入境，其余两队照常，存读无碍。
#[test]
fn outland_025b_thirst_outside_is_a_plain_death(){
    let c=outland();
    let mut g=opening(&c);
    let total=g.ledger.opening_totals(&c).unwrap();
    while g.minute<c.routes[0].arrival(&c,c.at){nightfall(&c,&mut g);}
    nightfall(&c,&mut g);
    let r=&c.routes[0];
    exhaust(&c,&mut g,r,&["bneed_water","bneed_salt","bneed_satiety"]);
    // 期限由本人每日需水量推出，跨过致死线后的第一个零点登记。
    let due:BTreeMap<_,_>=r.party.iter().map(|m|{
        let n=need(&g,&m.id,"bneed_water");
        assert_eq!(n.awake,n.asleep);
        let gap=i128::from(n.lethal.unwrap()-n.severity)*i128::from(c.day);
        (m.id.clone(),g.minute+(gap/i128::from(n.awake)) as i64)
    }).collect();
    let end=due.values().max().unwrap()+2*c.day;
    while g.minute<end{
        nightfall(&c,&mut g);
        for (id,&at) in &due{
            // 分段舍入可能让越线时刻差几分钟，零点恰落在这几分钟里时不判。
            if (g.minute-at).abs()>c.parameters.tick{assert_eq!(g.actors[id].lost,g.minute>at,"{id} {} {at}",g.minute);}
        }
        g.verify_routes(&c).unwrap();
    }
    g.verify_invariants(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
    let mut twin=reload(&c,&g);
    let again=c.routes[0].arrival(&c,g.minute);
    while g.minute<again{
        nightfall(&c,&mut g);
        nightfall(&c,&mut twin);
    }
    assert!(serde_json::to_vec(&g).unwrap()==serde_json::to_vec(&twin).unwrap(),"reload drift");
    for id in c.visitors.keys(){
        let a=&g.actors[id];
        assert_eq!(a.lost,due.contains_key(id),"{id}");
        if a.lost{
            assert_eq!(a.visit.as_ref().unwrap().trips,1);
            assert!(g.ledger.held(id).next().is_none());
        }else{assert!(a.visit.as_ref().unwrap().trips>1);}
    }
    g.verify_invariants(&c).unwrap();
}

// 九百天、每趟盐货都卖光。开局余粮只够半年多，之后全靠自己的井、田、盐坑，跨过三次收成仍装得齐行装，登记规模不随天数增长。
#[test]
fn outland_025b_settlement_outlasts_its_opening_stock(){
    let c=outland();
    let mut g=opening(&c);
    let total=g.ledger.opening_totals(&c).unwrap();
    let buyer=c.residents.keys().next().unwrap().clone();
    let size=|g:&Game,r:&Route|[&r.node,&r.settlement.household].into_iter().map(|h|g.ledger.held(h).count()).sum::<usize>();
    let opened:Vec<_>=c.routes.iter().map(|r|size(&g,r)).collect();
    let yields=|r:&Route|r.settlement.plots.iter().flat_map(|p|&c.sources[&p.id]).map(|s|s.product.clone()).collect::<BTreeSet<_>>();
    let mut sold=vec![Table::<i128>::new();c.routes.len()];
    let end=c.at/c.day*c.day+900*c.day;
    while g.minute<end{
        for (i,r) in c.routes.iter().enumerate(){
            let load=r.loadout().unwrap();
            let present=r.party.iter().filter(|m|g.actors.find(&m.id).is_some_and(|a|!a.outside())).collect::<Vec<_>>();
            if present.is_empty(){continue;}
            assert_eq!(present.len(),r.party.len(),"whole party {} {}",r.node,g.minute);
            for good in yields(r){
                let have=stock(&g,&r.node,&good)+present.iter().map(|m|stock(&g,&m.id,&good)).sum::<i128>();
                assert!(have>=i128::from(load.get(&good).copied().unwrap_or(0))*r.party.len() as i128,"{} short of {good} at {}",r.node,g.minute);
            }
            for m in present{
                for (good,n) in &r.equipment{assert!(stock(&g,&m.id,good)>=i128::from(*n),"{} {good}",m.id);}
                for good in yields(r).iter().filter(|k|r.supply.contains_key(*k)){
                    let mut left=stock(&g,&m.id,good)-i128::from(r.equipment.get(good).copied().unwrap_or(0));
                    let mut legs=vec![];
                    for (key,l) in g.ledger.held(&m.id).filter(|(_,l)|l.resource==*good){
                        let qty=l.qty.min(left);
                        left-=qty;
                        if qty>0{legs.push(Leg{from:Source::Lot(m.id.clone(),key.clone()),resource:good.clone(),qty,to:Some((buyer.clone(),Some(r.gate.clone())))});}
                    }
                    *sold[i].entry(good.clone()).or_default()+=legs.iter().map(|l|l.qty).sum::<i128>();
                    if !legs.is_empty(){g.post(&c,&legs).unwrap();}
                }
            }
        }
        nightfall(&c,&mut g);
        for id in c.visitors.keys(){assert!(g.actors.find(id).is_none_or(|a|!a.lost),"died {id} at {}",g.minute);}
    }
    for (i,r) in c.routes.iter().enumerate(){
        let first=r.arrival(&c,c.at);
        let trips=1+(g.minute-first)/(r.arrival(&c,first+1)-first);
        for m in &r.party{assert_eq!(g.actors[&m.id].visit.as_ref().unwrap().trips,trips,"{}",m.id);}
        for (good,n) in &sold[i]{assert!(*n>i128::from(r.warehouse[good]),"{} {good} only {n}",r.node);}
        // 收成确实入账，吃掉的粮已超过开局的全部存粮。
        for s in r.settlement.plots.iter().flat_map(|p|&c.sources[&p.id]).filter(|s|feeds(&c,&g,&r.party[0].id,&s.product,&["bneed_satiety"])){
            assert!(g.ledger.credited(&c,&s.unit)>0,"no harvest {}",s.unit);
            let had=c.inventory.iter().filter(|l|(l.owner==r.node||l.owner==r.settlement.household)&&l.resource==s.product).map(|l|l.qty).sum::<i128>();
            let used=r.party.iter().map(|m|i128::from(g.actors[&m.id].visit.as_ref().unwrap().eaten[&s.product])).sum::<i128>();
            assert!(used>had,"{} {used} {had}",r.node);
        }
        // 每种地里的出产在外仓和家里至多各多占一批。
        assert!(size(&g,r)<=opened[i]+2*yields(r).len(),"{} {} {}",r.node,opened[i],size(&g,r));
        println!("OUTLAND025 {}",json!({"node":r.node,"trips":trips,"sold":sold[i].iter().map(|(k,n)|(k.clone(),*n as i64)).collect::<Table<i64>>(),
            "node_stock":r.warehouse.keys().map(|k|(k.clone(),stock(&g,&r.node,k) as i64)).collect::<Table<i64>>(),
            "home_stock":g.ledger.carried(&r.settlement.household).map(|l|(l.resource.clone(),l.qty as i64)).collect::<Table<i64>>(),
            "reserves":r.settlement.plots.iter().flat_map(|p|&c.sources[&p.id]).map(|s|(s.unit.clone(),g.ledger.reserves()[&s.unit][&s.stock] as i64)).collect::<Table<i64>>()}));
    }
    assert!(sold.iter().any(|s|!s.is_empty()));
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
}

// 025a-2：外埠清到期初两成后再动身，同一包货的叫价严格高于满仓那一趟。囤多了、现钱紧了，估值可以跌破价目，没有加价下限。
#[test]
fn caravan_025a2_scarce_depot_quotes_strictly_higher(){
    let c=outland();
    let mut g=opening(&c);
    let arrival=c.routes[0].arrival(&c,c.at);
    g.advance(&c,arrival,None).unwrap();
    let total=g.ledger.opening_totals(&c).unwrap();
    let u=i128::from(crate::body::UNIT);
    for r in &c.routes{
        let id=r.party[0].id.clone();
        let depot=g.actors[&id].visit.as_ref().unwrap().depot.clone();
        let fund=depot[&r.currency];
        let mut before=vec![];
        for (good,&[p,n]) in &r.supply{
            let held=depot[good];
            // 首趟动身时外埠存量正是期初水位，估值就是价目。
            assert_eq!(held[0],held[1],"{} {good}",r.node);
            let q=g.caravan_quote(&c,&id,r,good).unwrap();
            assert_eq!(q.value*i128::from(n),i128::from(p)*u,"{} {good}",r.node);
            // 囤到十倍或现钱见底，估值都跌破价目。
            let base=held.map(i128::from);
            let glut=g.quote_with(&c,&id,r,good,[base[1]*10,base[1]],fund.map(i128::from)).unwrap();
            let broke=g.quote_with(&c,&id,r,good,base,[0,i128::from(fund[1])]).unwrap();
            assert!(glut.value<q.value&&broke.value<q.value,"{} {good}",r.node);
            assert!(glut.ask(n).unwrap()<=q.ask(n).unwrap());
            before.push((good.clone(),n,q));
        }
        // 外仓里这些货照常过账耗掉，只剩期初的两成。
        let mut legs=vec![];
        for (good,_,_) in &before{
            let left=i128::from(depot[good][1])/5;
            let mut over=g.route_stock(r,good)-left;
            for (key,l) in g.ledger.held(&r.node).filter(|(_,l)|l.resource==*good){
                let qty=l.qty.min(over);
                if qty>0{legs.push(Leg{from:Source::Lot(r.node.clone(),key.clone()),resource:good.clone(),qty,to:None});over-=qty;}
            }
            assert_eq!(over,0,"{} {good}",r.node);
        }
        g.post(&c,&legs).unwrap();
        let eaten=&mut g.actors.get_mut(&id).unwrap().visit.as_mut().unwrap().eaten;
        for l in &legs{*eaten.entry(l.resource.clone()).or_default()+=l.qty as i64;}
        g.verify_routes(&c).unwrap();
        let low=before.iter().map(|(good,..)|i128::from(depot[good][1])/5).collect::<Vec<_>>();
        before.iter().zip(low).for_each(|((good,..),left)|assert_eq!(g.route_stock(r,good),left));
    }
    // 下一趟动身清点的就是只剩两成的外埠。
    let trips=g.actors[&c.routes[0].party[0].id].visit.as_ref().unwrap().trips;
    while g.actors[&c.routes[0].party[0].id].visit.as_ref().unwrap().trips==trips{nightfall(&c,&mut g);}
    for r in &c.routes{
        let id=&r.party[0].id;
        for (good,&[_,n]) in &r.supply{
            let first=g.quote_with(&c,id,r,good,[1,1],[1,1]).unwrap();
            let now=g.caravan_quote(&c,id,r,good).unwrap();
            let held=g.actors[id].visit.as_ref().unwrap().depot[good];
            assert!(held[0]*5<=held[1],"{} {good} {held:?}",r.node);
            assert!(now.value>first.value,"{} {good}",r.node);
            assert!(now.ask(n).unwrap()>first.ask(n).unwrap(),"{} {good} {:?} {:?}",r.node,now,first);
        }
    }
    // nightfall 只推进过境，不经调度器，这里只核外埠实物账。
    g.verify_routes(&c).unwrap();
    assert_eq!(g.ledger.opening_totals(&c).unwrap(),total);
}

// 025a-2：同一时刻同一商队，任何存量与现钱下，收购价都严格低于估值、叫卖价严格高于估值。
// 实际从商队买下一包再按原价甚至更低反卖给它，它一概不收。
#[test]
fn caravan_025a2_no_round_trip_profit_against_one_caravan(){
    let c=outland();
    let mut g=opening(&c);
    let arrival=c.routes[0].arrival(&c,c.at);
    let open=arrival+c.parameters.market.open_minute;
    let close=arrival+c.parameters.market.close_minute;
    g.advance(&c,arrival,None).unwrap();
    for r in &c.routes{
        assert!(r.supply.keys().all(|k|!r.demand.contains_key(k)));
        let id=&r.party[0].id;
        let depot=&g.actors[id].visit.as_ref().unwrap().depot;
        for (good,&[_,n]) in r.supply.iter().chain(&r.demand){
            let base=i128::from(depot[good][1]);
            let fund=i128::from(depot[&r.currency][1]);
            for held in [0,base/5,base,base*2,base*10]{
                for cash in [0,fund/5,fund,fund*5]{
                    let q=g.quote_with(&c,id,r,good,[held,base],[cash,fund]).unwrap();
                    let ask=q.ask(n).unwrap();
                    assert!(q.above(ask,n),"{} {good} {held} {cash}",r.node);
                    if let Some(bid)=q.bid(n){assert!(q.below(bid,n)&&bid<ask,"{} {good} {held} {cash}",r.node);}
                }
            }
        }
    }
    g.advance(&c,open,None).unwrap();
    let stock=|g:&Game,id:&str,good:&str|g.ledger.carried(id).filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum::<i128>();
    let mut tried=0;
    while g.minute<close&&tried==0{
        for (seller,t) in &c.visitors{
            let r=&c.routes[t.route.unwrap()];
            let Some(offer)=g.posted(g.actors.id(seller)).find(|o|r.supply.contains_key(&o.give)).cloned() else{continue};
            let site=g.actors[seller].site().clone();
            let Some(buyer)=c.residents.keys().find(|id|{
                let a=&g.actors()[*id];
                a.visible_at(&site)&&!a.busy()&&a.able(&c)&&g.payment(id,&r.currency,offer.want_qty).is_some_and(|key|
                    g.mobile_exchange(&c,id,&key,offer.want_qty,&offer.give,offer.qty,false).is_ok())
            }).cloned() else{continue};
            let mut s=Selection::default();
            s.targets.insert("offer".into(),offer.id.clone());
            g.trade(&c,&buyer,"offer.accept",&s).unwrap();
            let cash=stock(&g,&buyer,&r.currency);
            // 原价、低一枚、只要一枚，挂回给同一商队。
            for price in [offer.want_qty,offer.want_qty-1,1].into_iter().filter(|p|*p>=1){
                let mut post=Selection::default();
                post.lot=Some((buyer.clone(),g.payment(&buyer,&offer.give,offer.qty).unwrap()));
                post.targets.insert("want".into(),r.currency.clone());
                post.numbers.extend([("qty".into(),offer.qty),("wantQty".into(),price),("minutes".into(),c.parameters.expiry)]);
                g.trade(&c,&buyer,"offer.post",&post).unwrap();
                let mine=g.posted(g.actors.id(&buyer)).max_by_key(|o|o.seq).unwrap().id.clone();
                for m in &r.party{
                    if g.actors.find(&m.id).is_some_and(|a|!a.outside()&&!a.busy()){g.caravan_step(&c,&m.id,None).unwrap();}
                }
                assert!(g.offers().contains_key(mine.as_str()),"{} bought back {} at {price}",r.node,offer.give);
                assert_eq!(stock(&g,&buyer,&r.currency),cash);
                g.withdraw(&buyer);
            }
            tried+=1;
            break;
        }
        if tried==0{g.advance(&c,g.minute+1,None).unwrap();}
    }
    assert_eq!(tried,1,"no caravan sale to try");
    g.verify_routes(&c).unwrap();
    g.verify_invariants(&c).unwrap();
}
