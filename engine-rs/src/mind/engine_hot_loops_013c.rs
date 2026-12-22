use super::*;
use crate::day0::Day0;
use std::path::Path;

#[test]
fn static_indices_and_projection_caches_match_sources(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let result=game.act(&c,opening,&serde_json::json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(result["result"],"ok");
    assert_eq!(c.parameters.carry_kind.as_deref(),c.parameters.stow["carryKind"].as_str());
    for recipe in c.recipes.values(){
        for (index,name) in c.products.names.iter().enumerate(){
            assert_eq!(recipe.output(crate::index::Good(index),&c.products).map(std::ptr::from_ref),
                recipe.outputs.iter().find(|out|out.resource==*name).map(std::ptr::from_ref));
        }
    }
    let mut checked=0;
    for id in c.residents.keys().take(24){
        let mut b=game.projected(&c,id).unwrap();
        let actual=game.available_crafts(&c,id);
        let actor=&game.actors()[id];
        let expected:Vec<_>=c.recipes.iter().filter(|(_,r)|!r.outputs.is_empty()).filter_map(|(name,r)|{
            let skill=actor.score(&c,&r.skill,game.minute).1?;
            c.parameters.craft_minutes(c.scale,r,skill,1).ok()?;
            r.outputs.iter().any(|out|super::yield_per_batch(&c.parameters,c.scale,r,skill,out.qty)>0)
                .then_some((name.as_str(),skill))
        }).collect();
        assert_eq!(actual.iter().map(|(name,_,score)|(*name,*score)).collect::<Vec<_>>(),expected);
        for (index,name) in c.products.names.iter().enumerate(){
            for (need,n) in b.view.body.needs.iter().enumerate(){
                let expected=b.items[name].supply[&b.view.body.species].get(&n.id).copied().unwrap_or(0);
                assert_eq!(b.nutrition_good(need,crate::index::Good(index)),expected);
            }
        }
        // 同一份感知先填本地缓存，再扩充路线，并重复查询所有配方。
        for ready in [false,true]{
            if ready{game.routes(&c,id,&mut b);}
            assert_eq!(b.routes_ready,ready);
            for recipe in c.recipes.values(){
                for workplace in [None,b.town,b.local_town]{
                    let expected=b.station_uncached(recipe,workplace).map(|station|station.map(|trip|trip.site));
                    for _ in 0..2{
                        assert_eq!(b.station(recipe,workplace).map(|station|station.map(|trip|trip.site)),expected);
                        checked+=1;
                    }
                }
            }
            let _=b.work_order();
            let _=b.work_order();
        }
    }
    assert!(checked>0);
}
