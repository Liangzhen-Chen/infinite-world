// The original assertion runs separately, on the untouched checkout.
#[test]
fn trace_three_board_inputs(){
    let c=county();
    let base=market_day(&c);
    let now=base.minute;
    let &[a,b,z]=&traders(&base)[..3] else{unreachable!()};
    let site=base.actors[z].recall.market.unwrap();
    let busy=Tally{bids:vec![(Good(0),1)],asks:vec![(Good(1),1)]};
    let old=Trace{minute:now-c.parameters.stability-1,repeats:0};
    let last=Trace{minute:now-c.parameters.stability,repeats:0};
    let heard=Trace{minute:now-10,repeats:0};
    let recent=Trace{minute:now-c.day,repeats:0};
    let [a_id,b_id,z_id]=[a,b,z].map(|i|base.actors.name(i).to_owned());
    for (prior,swept,passes) in [(old,false,false),(old,true,false),(last,false,true)]{
        let prepare=||{
            let mut g=copy(&base,&c);
            for (i,value,time) in [(a,busy.clone(),prior),(b,Tally::default(),heard),(z,busy.clone(),recent)]{
                let r=g.recall_at_mut(i);
                r.origins=Default::default();
                r.markets=vec![Fact{key:site,value,time}];
            }
            if swept{g.actors[a].expire_memories(&c.parameters,now);}
            g
        };
        let people=[a_id.as_str(),b_id.as_str(),z_id.as_str()];
        let mut actual=prepare();
        println!("CASE {}",serde_json::json!({
            "minute":now,"swept":swept,"passes":passes,"prior":prior,"heard":heard,
            "recent":recent,"busy":busy,"peopleABZ":people,"stability":c.parameters.stability
        }));
        let mut a_after_first = false;
        for (step,x,y) in [(1,people[1],people[0]),(2,people[0],people[2])] {
            println!("PAIR {step} {x} {y}");
            let mut preview=prepare();
            if step==2 {preview.exchange_news(&c,&b_id,&a_id);}
            assert!(serde_json::to_vec(&actual).unwrap()==serde_json::to_vec(&preview).unwrap(),
                "observation prefix differs at step {step}");
            preview.board_preview(&c,people,site,x,y);
            actual.exchange_news(&c,x,y);
            actual.board_memory(&c,people,site,"after-exchange");
            if step == 1 {
                a_after_first = actual.actors[a].recall.markets.iter()
                    .any(|f| f.key == site && f.value == Tally::default() && f.time == heard);
            }
        }
        let z_rows = actual.actors[z].recall.markets.as_slice();
        let z_expected_value = if passes { Tally::default() } else { busy.clone() };
        let z_expected_time = if passes { heard } else { recent };
        println!("ORIGINAL EXPECTATION {}", serde_json::json!({
            "aAfterFirst": a_after_first,
            "aExpectedAfterFirst": passes,
            "zRowCount": z_rows.len(),
            "zExpectedSite": site,
            "zExpectedValue": z_expected_value,
            "zExpectedTime": z_expected_time,
            "zMatches": matches!(z_rows, [f] if f.key == site && f.value == z_expected_value && f.time == z_expected_time),
        }));
    }
}
