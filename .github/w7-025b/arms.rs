
// 取证专用，不合入。第二天起按 EV_K 岔开，逐十日记死因、缺盐、商队货与县内盐钱。
#[test]
fn arms_025b(){
    let k=std::env::var("EV_K").map_or(0,|v|v.parse::<usize>().unwrap());
    let d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let root=std::env::temp_dir().join(format!("county-arms-{}-{k}",std::process::id()));
    let mut s=Session::open(d,root).unwrap();
    let opening=&s.d.initial.opening[0];
    let lodge=opening["cascade"]["lodge"]["allow"][0][0].clone();
    let create=json!({"payload":"act","act":opening["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
    assert_eq!(s.dispatch("act",json!({"route":"menu","body":create})).unwrap()["result"],"ok");
    let c=&s.data;
    let g=&mut s.game;
    let houses:BTreeMap<_,_>=c.residents.iter().map(|(id,r)|(id.clone(),r.body.household.first().unwrap_or(id).clone())).collect();
    let children:BTreeSet<_>=c.residents.iter().filter_map(|(id,r)|
        c.growth.rates(r.body.profile,c.at,None,c.scale,|_,_,_,_,_|{}).unwrap().2.is_none().then(||id.clone())).collect();
    let cash=|g:&Game,k:&str|g.ledger().held(k).filter(|(_,l)|c.items.get(&l.resource).is_some_and(|v|v.medium)).map(|(_,l)|l.qty as i64).sum::<i64>();
    let salt=|g:&Game,k:&str|g.ledger().held(k).filter(|(_,l)|l.resource=="res_salt").map(|(_,l)|l.qty as i64).sum::<i64>();
    let mut gone=BTreeSet::new();
    let mut dead=BTreeMap::<String,usize>::new();
    let (mut kid,mut funded)=([0i64;2],[0i64;2]);
    let (mut sold,mut bought,mut resold,mut stall)=([0i64;2],0i64,[0i64;2],0usize);
    let mut buys=BTreeMap::<String,i64>::new();
    for day in 1..=140usize{
        if day==2&&k>0&&std::env::var("EV_SALT").is_ok(){
            let holders=c.residents.keys().filter_map(|id|g.ledger().held(id).find(|(_,l)|l.resource=="res_salt"&&l.spendable&&l.loose&&l.qty>1)
                .map(|(key,_)|(id.clone(),key.clone()))).collect::<Vec<_>>();
            for (id,key) in holders.into_iter().skip(k-1).step_by(23){
                g.post(c,&[crate::ledger::Leg{from:crate::ledger::Source::Lot(id,key),resource:"res_salt".into(),qty:1,to:None}]).unwrap();
            }
        }
        g.metrics=Default::default();
        // 集日拆成三段看开市时与开市一小时后的商队在做什么。
        if g.actors().find("npc_road_luo").is_some()&&c.visitors.keys().any(|id|g.actors().find(id).is_some_and(|a|!a.outside())){
            let open=c.parameters.market.open_minute;
            let levels=c.visitors.keys().map(|id|{let b=g.actors()[id.as_str()].body_at(c,g.minute);b.needs.iter().map(|n|n.severity/1_000_000).collect::<Vec<_>>()}).collect::<Vec<_>>();
            let doing=|g:&Game|c.visitors.keys().map(|id|{let a=&g.actors()[id.as_str()];
                let act=json!(a.activity());let act=act["action"].as_str().map(str::to_owned).or_else(||act["action"].as_object().and_then(|o|o.keys().next().cloned())).unwrap_or("-".into());
                format!("{}:{act}",u8::from(Some(a.site())==c.visitors[id].market.as_ref()))}).collect::<Vec<_>>();
            assert_eq!(g.step(c,open)["result"],"ok");
            let at_open=doing(g);
            assert_eq!(g.step(c,60)["result"],"ok");
            let early=g.metrics.sales.iter().filter(|v|c.visitors.contains_key(&v.0)&&v.2=="res_salt").map(|v|v.3).sum::<i64>();
            println!("ARM_FAIR {}",json!({"k":k,"day":day,"levels":levels,"open":at_open,"later":doing(g),"early":early}));
            assert_eq!(g.step(c,c.day-open-60)["result"],"ok");
        }else{assert_eq!(g.step(c,c.day)["result"],"ok","day {day}");}
        for id in c.residents.keys(){
            let a=&g.actors()[id.as_str()];
            if a.lost{
                if gone.insert(id.clone()){
                    let why=a.body.needs.iter().filter(|n|n.lethal.is_some_and(|m|n.severity>=m)).map(|n|n.status.trim_start_matches("status_")).collect::<Vec<_>>().join("+");
                    let why=if why.is_empty(){"other".to_owned()}else{why};
                    *dead.entry(format!("{}{why}",if children.contains(id){"child:"}else{"adult:"})).or_default()+=1;
                }
                continue;
            }
            if children.contains(id){
                let lack=usize::from(a.body_at(c,g.minute).needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity>=UNIT/2);
                kid[lack]+=1;
                let h=&houses[id];
                if cash(g,h)>0||houses.iter().any(|(i,x)|x==h&&!g.actors()[i.as_str()].lost&&cash(g,i)>0){funded[lack]+=1;}
            }
        }
        for (seller,buyer,res,n,_) in &g.metrics.sales{
            if c.visitors.contains_key(buyer){*buys.entry(res.clone()).or_default()+=n;bought+=1;}
            if res=="res_salt"{let row=if c.visitors.contains_key(seller){&mut sold}else{&mut resold};row[0]+=1;row[1]+=n;}
        }
        stall+=g.metrics.at_stall.len();
        if day%7==0{println!("ARM_WEEK {}",json!({"k":k,"week":day/7,"kid":kid,"funded":funded}));kid=[0;2];funded=[0;2];}
        if day%10==0{
            let imports=c.visitors.keys().filter_map(|id|g.actors().find(id.as_str()).map(|_|json!(g.actors()[id.as_str()])["visit"]["imports"]["res_salt"].as_i64().unwrap_or(0))).sum::<i64>();
            let held=houses.keys().chain(houses.values().collect::<BTreeSet<_>>()).collect::<BTreeSet<_>>();
            let mark=houses.keys().map(|id|{let a=&g.actors()[id.as_str()];(a.lost,a.site().clone(),a.body.needs.iter().map(|n|n.severity).collect::<Vec<_>>(),salt(g,id),cash(g,id))}).collect::<Vec<_>>();
            let mut hash=std::collections::hash_map::DefaultHasher::new();
            std::hash::Hash::hash(&serde_json::to_vec(&mark).unwrap(),&mut hash);
            println!("ARM {}",json!({"k":k,"day":day,"alive":c.residents.len()-gone.len(),"dead":dead,"sold":sold,"resold":resold,"buys":buys,"deals":bought,
                "stall":stall,"import":imports,"salt":held.iter().map(|h|salt(g,h)).sum::<i64>(),"cash":held.iter().map(|h|cash(g,h)).sum::<i64>(),
                "mark":std::hash::Hasher::finish(&hash).to_string()}));
        }
    }
}
