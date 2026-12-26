use super::*;

fn projected(s:&mut Session,id:&str)->Value{
    let old=view(s,id);
    let screen=s.dispatch("snapshot",json!({"seat":id,"route":"menu",
        "body":{"payload":"ui","command":"view","bindings":true}})).unwrap();
    assert_eq!(screen["result"],"ok");
    let mut plain=screen.clone();
    for row in plain["menu"].as_array_mut().unwrap(){
        let links=row.as_object_mut().unwrap().remove("bindings").unwrap();
        assert!(!links.as_array().unwrap().is_empty(),"{row}");
        let links=links.as_array().unwrap();
        for (n,link) in links.iter().enumerate(){
            assert!(!links[..n].contains(link),"duplicate {link}");
            for (slot,index) in link["slots"].as_object().unwrap(){
                assert!(row["slots"][slot][index.as_u64().unwrap() as usize].is_string());
            }
        }
        if matches!(row["op"].as_str(),Some("ingest"|"stow"|"offer.post")){
            let goods=row["slots"]["goods"].as_array().unwrap();
            assert_eq!(links.len(),goods.len());
            for (i,item) in goods.iter().enumerate(){
                let link=links.iter().find(|b|b["slots"]["goods"]==i).unwrap();
                let target=&link["target"];
                let index=target["key"].as_u64().unwrap() as usize;
                let note=&row["notes"]["goods"][i];
                if note["carried"]==true{
                    assert_eq!(target["kind"],"carried");
                    assert_eq!(target["key"],note["carriedIndex"]);
                    assert_eq!(&screen["self"]["carried"][index]["resource"],item);
                }else{
                    assert_eq!(target["kind"],"ground");
                    assert_eq!(&screen["scene"]["goods"][index]["resource"],item);
                }
            }
        }
    }
    assert_eq!(plain,old);
    screen
}

#[test]
fn ground_actions_resolve_the_selected_owner_and_reject_a_stale_second_click(){
    let mut s=session();
    let sample=order();
    let maker=sample["seller"].as_str().unwrap();
    let house=sample["house"].as_str().unwrap();
    let material=sample["resource"].as_str().unwrap();
    start(&mut s,&[maker,sample["buyer"].as_str().unwrap()]);
    let key=s.game.ledger().held(house).find(|(_,l)|l.resource==material&&l.spendable&&l.qty>1).unwrap().0.clone();
    stow(&mut s,maker,Direction::Pick,house,&key,1);
    let hand=s.game.payment(maker,material,1).unwrap();
    stow(&mut s,maker,Direction::Put,maker,&hand,1);
    let screen=projected(&mut s,maker);
    let pick=screen["menu"].as_array().unwrap().iter().find(|r|r["direction"]=="pick").unwrap();
    let menu=s.game.menu(&s.data,&[],Some(maker));
    let mut owners=std::collections::BTreeSet::new();
    let mut intent=None;
    for link in pick["bindings"].as_array().unwrap(){
        assert_eq!(link["target"]["kind"],"ground");
        let group=&screen["scene"]["goods"][link["target"]["key"].as_u64().unwrap() as usize];
        if group["resource"]!=material{continue;}
        let request=json!({"payload":"act","actionId":pick["actionId"],"stateSeq":screen["stateSeq"],
            "targets":{"goods":material},"slots":link["slots"],"numbers":{"qty":1}});
        let chosen=menu.choose(pick["act"].as_str().unwrap(),&request).unwrap();
        let owner=chosen.lot.unwrap().0;
        assert_eq!(group["mine"],owner==maker);
        owners.insert(owner);
        if group["mine"]==true{intent=Some(request);}
    }
    assert!(owners.contains(maker)&&owners.contains(house));
    let params=json!({"seat":maker,"route":"menu","body":intent.unwrap()});
    assert_eq!(s.dispatch("act",params.clone()).unwrap()["result"],"ok");
    let after=projected(&mut s,maker);
    assert_eq!(s.dispatch("act",params).unwrap()["code"],"E-ACT-STALE");
    assert_eq!(projected(&mut s,maker),after);
    s.game.verify_invariants(&s.data).unwrap();
}

#[test]
fn workshop_uses_the_actual_fixed_tool_in_the_recipe(){
    let mut s=session();
    let sample=order();
    let maker=sample["seller"].as_str().unwrap();
    let house=sample["house"].as_str().unwrap();
    let material=sample["resource"].as_str().unwrap();
    let station=sample["station"].as_str().unwrap();
    let recipe=sample["recipe"].as_str().unwrap();
    start(&mut s,&[maker,sample["buyer"].as_str().unwrap()]);
    let qty=sample["pick"].as_i64().unwrap();
    let key=s.game.ledger().held(house).find(|(_,l)|l.resource==material&&l.spendable&&l.qty>=i128::from(qty)).unwrap().0.clone();
    stow(&mut s,maker,Direction::Pick,house,&key,qty);
    go(&mut s,maker,station);
    let screen=projected(&mut s,maker);
    let craft=screen["menu"].as_array().unwrap().iter().find(|r|r["op"]=="craft").unwrap();
    let expected=s.data.recipes[recipe].inputs.iter().flatten().filter(|x|!x.consumed)
        .flat_map(|x|&x.items).find(|tool|s.data.places[station].tools.contains(tool)).unwrap();
    assert!(craft["bindings"].as_array().unwrap().iter().any(|b|{
        let i=b["slots"]["recipe"].as_u64().unwrap() as usize;
        craft["slots"]["recipe"][i]==recipe&&b["target"]["kind"]=="tool"&&b["target"]["key"]==expected.as_str()
    }));
    // Every tool group in this real order is supplied by the station.
    // A competing portable item must not also advertise this recipe.
    for b in craft["bindings"].as_array().unwrap(){
        let i=b["slots"]["recipe"].as_u64().unwrap() as usize;
        if craft["slots"]["recipe"][i]!=recipe{continue;}
        assert_eq!(b["target"]["kind"],"tool");
        assert!(s.data.places[station].tools.iter().any(|tool|b["target"]["key"]==tool.as_str()));
    }
}
