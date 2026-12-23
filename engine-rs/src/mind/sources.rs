//! 白取地点来自常识和见闻，不能从本人这一刻是否有必要出门反推。
use super::*;
use crate::day0::Day0;
use std::path::Path;

#[test]
fn known_draws_survive_trip_pruning(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let result=g.act(&c,opening,&serde_json::json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(result["result"],"ok");
    let mut pruned=0;
    let mut payers=0;
    for id in c.residents.keys(){
        let mut b=g.projected(&c,id).unwrap();
        g.routes(&c,id,&mut b);
        let a=&g.actors()[id];
        for place in &a.known{
            let Some(rows)=c.sources.get(place) else{continue};
            for row in rows{
                if b.view.here.iter().any(|x|x.point==place)||b.trips.iter().any(|t|t.place==place){continue;}
                // 开局未亲见的共知取用点未被告知枯竭。
                assert!(b.free_at_source(&row.product),"{id} at {} missing {}",a.site(),row.product);
                pruned+=1;
                if b.has_money()&&!b.kin().is_empty(){payers+=1;}
            }
        }
    }
    assert!(pruned>0&&payers>0);
    println!("FREE unplanned known draws={pruned} household payers={payers}");
}
