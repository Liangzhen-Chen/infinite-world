
// 取证专用，不合入。基线与本单各跑同一份二百天真实日程，只读外埠账目与县内汇总。
#[test]
fn evidence_025b_two_hundred_days(){
    let d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let nodes=d.initial.county["routes"].as_array().unwrap().iter().map(|r|r["node"].as_str().unwrap().to_owned()).collect::<Vec<_>>();
    let root=std::env::temp_dir().join(format!("county-evidence-{}",std::process::id()));
    let mut s=Session::open(d,root).unwrap();
    let opening=&s.d.initial.opening[0];
    let lodge=opening["cascade"]["lodge"]["allow"][0][0].clone();
    let create=json!({"payload":"act","act":opening["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
    assert_eq!(s.dispatch("act",json!({"route":"menu","body":create})).unwrap()["result"],"ok");
    let before=s.game.ledger().opening_totals(&s.data).unwrap();
    let mut deals=0;
    let mut sales=BTreeMap::<String,[i64;2]>::new();
    let mut caravan=BTreeMap::<String,[i64;2]>::new();
    let started=Instant::now();
    for day in 1..=200usize{
        let c=&s.data;
        let g=&mut s.game;
        g.metrics=Default::default();
        assert_eq!(g.step(c,c.day)["result"],"ok","day {day}");
        g.verify_invariants(c).unwrap_or_else(|e|panic!("day {day}: {e}"));
        deals+=g.metrics.accept;
        for (seller,_,res,n,_) in &g.metrics.sales{
            let row=if c.visitors.contains_key(seller){&mut caravan}else{&mut sales}.entry(res.clone()).or_default();
            row[0]+=1;row[1]+=*n;
        }
        if !matches!(day,10|45|90|140|170|200){continue;}
        assert_eq!(g.ledger().opening_totals(c).unwrap(),before);
        let alive=c.residents.keys().filter(|id|!g.actors()[id.as_str()].lost).count();
        let trade=|t:&BTreeMap<String,[i64;2]>|["res_salt","res_oats","res_oat_flatbread","res_clay_pot","res_clothes","res_linen_cloth"].map(|k|(k,t.get(k).copied().unwrap_or_default())).into_iter().collect::<BTreeMap<_,_>>();
        println!("EV day={day} alive={alive}/{} trades={deals} resident_sales={} caravan_sales={} seconds={:.1}",c.residents.len(),json!(trade(&sales)),json!(trade(&caravan)),started.elapsed().as_secs_f64());
        let parties=c.visitors.keys().map(|id|{
            let v=json!(g.actors()[id.as_str()]);
            (id.clone(),json!({"lost":v["lost"],"trips":v["visit"]["trips"],"departed":v["visit"]["departed"],"eaten":v["visit"]["eaten"],"gathered":v["visit"]["gathered"],
                "needs":v["body"]["needs"].as_array().unwrap().iter().map(|n|(n["id"].as_str().unwrap().to_owned(),n["severity"].clone())).collect::<BTreeMap<_,_>>()}))
        }).collect::<BTreeMap<_,_>>();
        println!("EV_PARTY day={day} {}",json!(parties));
        for node in &nodes{
            let base=node.trim_end_matches("station");
            for holder in [node.clone(),format!("{base}household")]{
                let mut stock=BTreeMap::<String,i64>::new();
                let mut lots=0;
                for (_,l) in g.ledger().held(&holder){*stock.entry(l.resource.clone()).or_default()+=l.qty as i64;lots+=1;}
                println!("EV_STOCK day={day} holder={holder} lots={lots} {}",json!(stock));
            }
        }
        let book=json!(g.ledger());
        let fields=book["reserves"].as_object().unwrap().iter().filter(|(k,_)|k.starts_with("org_east_")).collect::<BTreeMap<_,_>>();
        println!("EV_FIELD day={day} {}",json!(fields));
        println!("EV_SAVE day={day} bytes={}",s.encode(&s.game,0).unwrap().len());
        if matches!(day,45|140|200){snapshot(&mut s,day);}
    }
}
