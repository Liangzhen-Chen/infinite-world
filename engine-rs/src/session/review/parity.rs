use super::*;
use crate::{body::{curve,ratio},ledger::Source};

fn oracle()->Value{
    serde_json::from_slice(&fs::read("target/day0/parity.json").expect("run offline/parity.mjs")).unwrap()
}

#[test]
fn every_stage_matches_js_and_recovers_without_a_day_change(){
    let s=session();
    let c=&s.data;
    let mut slower=false;
    let mut affected=false;
    let reference=oracle();
    let cases=reference["skills"].as_array().unwrap();
    assert_eq!(cases.len(),c.learning.skills.len());
    for case in cases{
        let id=case["id"].as_str().unwrap();
        let skill=case["skill"].as_str().unwrap();
        let mut body=c.residents[id].body.starting_body();
        for n in &mut body.needs{n.severity=0;}
        let base=body.score(c,skill,c.at,None);
        assert_eq!(base.1,case["base"]["value"].as_i64());
        for row in case["rows"].as_array().unwrap(){
            let i=body.needs.iter().position(|n|row["status"]==n.status).unwrap();
            body.needs[i].severity=row["level"].as_i64().unwrap();
            let (stored,score)=body.score(c,skill,c.at,None);
            let profile=&c.parameters.motion[&body.species];
            assert_eq!(profile.factor(&body,None,skill,c.scale),row["factor"].as_i64(),"{id} {skill} {row}");
            assert_eq!(base.0,stored);
            assert_eq!(score,row["value"].as_i64(),"{id} {skill} {row}");
            for (j,cost) in row["costs"].as_array().unwrap().iter().enumerate(){
                let recipe=&c.recipes[cost["key"].as_str().unwrap()];
                let k=score.unwrap();
                let p=&c.parameters;
                let minutes=cost["minutes"].as_i64().unwrap();
                assert_eq!(p.craft_minutes(c.scale,recipe,k,1),if minutes>p.work_limit{Err("why_too_long")}else{Ok(minutes)});
                assert_eq!(curve(&p.failure,k-recipe.minimum),cost["fail"].as_i64().unwrap());
                for (out,want) in recipe.outputs.iter().zip(cost["spilled"].as_array().unwrap()){
                    assert_eq!(ratio(out.qty,curve(&p.spill,k),c.scale),want.as_i64().unwrap());
                }
                if score<base.1{
                    affected=true;
                    slower|=minutes>case["base"]["costs"][j]["minutes"].as_i64().unwrap();
                }
            }
            body.needs[i].severity=0;
            assert_eq!(body.score(c,skill,c.at,None),base);
            assert_eq!(profile.factor(&body,None,skill,c.scale),case["base"]["factor"].as_i64());
        }
    }
    assert!(affected&&slower);
}

#[test]
fn shared_food_uses_menu_and_work_limits_reject_before_scheduling(){
    let mut s=session();
    let sample=order();
    let maker=sample["seller"].as_str().unwrap();
    let peer=sample["buyer"].as_str().unwrap();
    let case=oracle();
    let food=case["resource"].as_str().unwrap();
    let house=case["house"].as_str().unwrap();
    let outsider=case["outsider"].as_str().unwrap();
    start(&mut s,&[maker,peer]);
    let (key,_)=s.game.ledger().held(house).find(|(_,l)|l.resource==food&&l.place.is_some()).unwrap();
    let key=key.clone();
    let balance=|g:&Game|g.ledger().held(house).filter(|(_,l)|l.resource==food).map(|(_,l)|l.qty).sum::<i128>();
    let before=balance(&s.game);
    stow(&mut s,maker,Direction::Pick,house,&key,1);
    let c=&s.data;
    let put=c.actions.keys().find(|k|c.primitive(k).and_then(|p|c.direction(p))==Some(Direction::Put)).unwrap();
    let menu=s.game.menu(c,&[],Some(maker));
    let slot=menu.keys[put].iter().position(|(owner,k)|owner==maker&&s.game.ledger().goods()[owner][k].resource==food).unwrap();
    let mut intent=json!({"payload":"act","act":put,"slots":{"goods":slot},"numbers":{"qty":1}});
    let own=menu.choose(put,&intent).unwrap();
    assert!(matches!(s.game.prepare(c,maker,c.primitive(put).unwrap(),&own),Ok((Action::Stow{to:None,..},_))));
    intent["targets"]=json!({"to":outsider});
    assert!(menu.choose(put,&intent).is_err());
    let mut denied=own;
    denied.targets.insert("to".into(),outsider.into());
    assert_eq!(s.game.prepare(c,maker,c.primitive(put).unwrap(),&denied).err(),Some("why_not_yours"));
    assert_eq!(balance(&s.game),before-1);
    intent["targets"]=json!({"to":house});
    let mut branch=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    branch.seats.remove(peer);
    branch.resume_resident(peer,c.residents[peer].since,&c.parameters.seat);
    let (delivery,duration)=branch.prepare(c,maker,c.primitive(put).unwrap(),&menu.choose(put,&intent).unwrap()).unwrap();
    let end=branch.minute+duration;
    branch.begin(c,maker,delivery.clone(),end).unwrap();
    branch.interrupt(c,maker).unwrap();
    assert_eq!(balance(&branch),before-1);
    assert_eq!(branch.actors()[peer].alarm_time(),None);
    branch.begin(c,maker,delivery,end).unwrap();
    branch.advance(c,end,Some(maker)).unwrap();
    assert_eq!(balance(&branch),before);
    assert!(branch.actors()[peer].activity().is_some()||branch.actors()[peer].alarm_time().is_some_and(|at|at>end));
    let result=s.game.act_as(c,&[],&intent,Some(maker));
    assert_eq!(result["result"],"ok","{result}");
    assert_eq!(result["advancedMinutes"],c.parameters.stow_minutes);
    assert_eq!(balance(&s.game),before);
    let stored=|g:&Game|g.local_goods(c,peer).lots.iter().filter(|(_,l)|l.owner==house&&l.resource==food).map(|(_,l)|l.qty).sum::<i128>();
    assert_eq!(stored(&s.game),before);
    let meal=op(c,"ingest");
    let menu=s.game.menu(c,&[],Some(peer));
    let index=menu.keys[&meal].iter().position(|(owner,k)|owner==house&&s.game.ledger().goods()[owner][k].resource==food).unwrap();
    let choose=menu.choose(&meal,&json!({"slots":{"goods":index},"numbers":{"qty":1}})).unwrap();
    let (eat,dt)=s.game.prepare(c,peer,c.primitive(&meal).unwrap(),&choose).unwrap();
    assert!(matches!(&eat,Action::Ingest{from:Source::Lot(owner,_),..} if owner==house));
    s.game.seats.remove(peer);
    s.game.resume_resident(peer,c.residents[peer].since,&c.parameters.seat);
    let end=s.game.minute+dt;
    s.game.begin(c,peer,eat,end).unwrap();
    s.game.advance(c,end,None).unwrap();
    assert_eq!(balance(&s.game),before-1);
    let limit=case["limit"].as_i64().unwrap();
    assert_eq!(limit,c.parameters.work_limit);
    let recipe=case["recipe"].as_str().unwrap();
    let batches=case["batches"].as_i64().unwrap();
    let work=Action::Work{point:case["point"].as_str().unwrap().into(),stock:case["stock"].as_str().unwrap().into(),
        method:case["method"].as_str().unwrap().into(),asked:1};
    let now=s.game.minute;
    for id in [maker,peer]{
        s.game.interrupt(c,id).unwrap();
        let skill=s.game.actors()[id].score(c,&c.recipes[recipe].skill,now).1.unwrap();
        let mut n=batches;
        while c.parameters.craft_minutes(c.scale,&c.recipes[recipe],skill,n).is_ok(){n+=1;}
        let craft=Action::Craft{recipe:recipe.into(),batches:n,skill};
        let wake=s.game.actors()[id].alarm_time();
        assert_eq!(s.game.begin(c,id,craft,now+limit),Err("why_too_long"));
        assert_eq!(s.game.begin(c,id,work.clone(),now+limit+1),Err("why_outing_too_long"));
        assert_eq!(s.game.actors()[id].alarm_time(),wake);
        assert!(s.game.actors()[id].activity().is_none());
        assert_eq!(s.game.minute,now);
    }
    s.game.verify_invariants(c).unwrap();
    println!("HOUSE-WORK {maker} {peer} {house} {food} limit={limit}");
}

#[test]
fn split_midnight_load_and_corrupt_growth(){
    let mut s=session();
    let sample=order();
    start(&mut s,&[sample["seller"].as_str().unwrap()]);
    let c=&s.data;
    let end=c.day*2;
    let mut whole=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    whole.advance(c,end,None).unwrap();
    for t in [c.day-1,c.day,c.day,c.day+1,end]{
        s.game.advance(c,t,None).unwrap();
        let bytes=s.encode(&s.game,0).unwrap();
        s.game=s.restore(&bytes).unwrap();
        assert!(s.encode(&s.game,0).unwrap()==bytes);
    }
    assert!(serde_json::to_vec(&s.game).unwrap()==serde_json::to_vec(&whole).unwrap());
    let state=serde_json::to_value(&s.game).unwrap();
    let plots=state["fields"]["plots"].as_object().unwrap();
    let crop=plots.iter().find(|(_,x)|x.get("stage").is_some()).unwrap().0;
    let wild=plots.iter().find(|(_,x)|x.get("rem").is_some()).unwrap().0;
    for (path,value) in [("/fields/day".to_owned(),json!(1)),(format!("/fields/plots/{crop}/milli"),json!(-1)),
        (format!("/fields/plots/{crop}/milli"),json!(plots[crop]["milli"].as_i64().unwrap()+1)),
        (format!("/fields/plots/{wild}/rem"),json!("-1")),("/ledger/regrowth".into(),json!({(c.regrowth.source()):{(crop):1}}))]{
        let mut bad=state.clone();
        *bad.pointer_mut(&path).unwrap()=value;
        let mut g:Game=serde_json::from_value(bad).unwrap();
        g.restore_indexes(c).unwrap();
        assert!(g.verify_invariants(c).is_err());
        assert_eq!(s.restore(&s.encode(&g,0).unwrap()).err(),Some(CORRUPT));
    }
}
