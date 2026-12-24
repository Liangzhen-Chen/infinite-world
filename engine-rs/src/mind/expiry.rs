use super::*;
use crate::{day0::Day0,memory::Trace};
use serde_json::json;
use std::path::Path;

// 过期的尝试不能让外村的非食用取用点重新进入可选路程；还记得时才算数。
#[test]
fn expired_attempts_open_no_road(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,std::collections::BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let end=c.at+c.parameters.stability+c.day;
    while g.minute<end{assert_eq!(g.step(&c,c.day)["result"],"ok");}
    let trips=|g:&Game,id:&str|{
        let mut b=g.projected(&c,id).unwrap();
        g.routes(&c,id,&mut b);
        b.trips.iter().map(|t|t.site).collect::<Vec<_>>()
    };
    let state=serde_json::to_value(&g).unwrap();
    let mut opened=0;
    for i in g.actors().ids().filter(|&i|!g.actors()[i].away()){
        let id=g.actors().name(i);
        let b=g.projected(&c,id).unwrap();
        let town=b.town;
        let mut view=g.perceive_core(&c,id);
        g.bearings(&c,&mut view);
        let usual=trips(&g,id);
        let Some(&site)=view.known.iter().find(|s|c.geo.town[s.0]!=town&&!c.geo.direct[s.0].is_empty()&&!usual.contains(s)) else{continue};
        let try_at=|minute:i64|{
            let mut v=state.clone();
            v["actors"][id]["trials"].as_array_mut().unwrap().push(json!({"seen":Trace{minute,repeats:0},"stuck":null,
                "site":site,"need":0,"resource":c.items.keys().next().unwrap(),"won":1,"lost":0}));
            let mut w:Game=serde_json::from_value(v).unwrap();
            w.restore_indexes(&c).unwrap();
            trips(&w,id)
        };
        assert_eq!(try_at(g.minute-c.parameters.stability-1),usual,"{id}");
        opened+=usize::from(try_at(g.minute-c.parameters.stability).contains(&site));
        if opened==3{break;}
    }
    assert_eq!(opened,3,"a live attempt never mattered");
}
