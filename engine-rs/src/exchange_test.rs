//! 同户两位真实居民取出不同货物，当面还价、成交。所有候选经同一个菜单选择器和交易写者。
use crate::{data::County,day0::Day0,game::Game,view::Selection,ledger::DENIED};
use serde_json::{Value,json};
use std::path::Path;

fn opened()->(County,Game,Vec<Value>){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let opening=day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let mut g=Game::new(&c);
    let got=g.act(&c,&opening,&json!({"payload":"act","act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(got["result"],"ok");
    (c,g,opening)
}

fn choose(c:&County,g:&Game,opening:&[Value],id:&str,op:&str,targets:&[(&str,&str)],numbers:Value)->Selection{
    let menu=g.menu(c,opening,Some(id));
    let row=menu.rows.iter().find(|r|{
        let p=c.primitive(r["act"].as_str().unwrap()).unwrap();
        p["op"]==op&&(op!="stow"||c.direction(p)==Some(crate::data::Direction::Pick))
    }).unwrap_or_else(||panic!("missing action {op} for {id}"));
    let mut slots=json!({});
    for &(name,value) in targets{
        slots[name]=json!(row["slots"][name].as_array().unwrap().iter().position(|v|v==value)
            .unwrap_or_else(||panic!("missing {value} in {op} {row}")));
    }
    menu.choose(row["act"].as_str().unwrap(),&json!({"slots":slots,"numbers":numbers})).unwrap()
}

#[test]
fn face_to_face_counter_and_settlement(){
    let (c,mut g,opening)=opened();
    let (a,b,x,y)=g.occupants.values().find_map(|people|{
        let mut members=people.iter().filter(|id|g.actors[*id].autonomous.is_some());
        let a=members.next()?;
        let b=members.next()?;
        let lots=|id:&str|g.perceive(&c,id).lots.into_iter().filter(|(_,l)|l.place.is_some()&&l.loose&&l.qty>1&&
            c.items.get(&l.resource).is_some_and(|it|it.trade&&it.fits.is_empty()&&!it.medium)&&
            !c.sources.values().flatten().any(|s|s.vessel&&s.product==l.resource)).map(|(_,l)|l.resource.clone()).collect::<Vec<_>>();
        let x=lots(a).into_iter().next()?;
        let y=lots(b).into_iter().find(|k|*k!=x)?;
        Some((a.clone(),b.clone(),x,y))
    }).expect("two reachable resources in a real household");
    let pick=c.actions.keys().find_map(|name|c.primitive(name).filter(|p|c.direction(p)==Some(crate::data::Direction::Pick))).unwrap();
    for (id,good) in [(&a,&x),(&b,&y)]{
        let s=choose(&c,&g,&opening,id,"stow",&[("goods",good)],json!({"qty":2}));
        let (action,dt)=g.prepare(&c,id,pick,&s).unwrap();
        let due=g.minute+dt;
        g.begin(&c,id,action,due).unwrap();
        g.advance(&c,due,Some(id)).unwrap();
    }
    let balance=|g:&Game,id:&str,r:&str|g.ledger.carried(id).filter(|l|l.resource==r).map(|l|l.qty).sum::<i128>();
    let amounts=|g:&Game|[balance(g,&a,&x),balance(g,&a,&y),balance(g,&b,&x),balance(g,&b,&y)];
    let [ax,ay,bx,by]=amounts(&g);
    let post=choose(&c,&g,&opening,&a,"offer.post",&[("goods",&x),("want",&y)],
        json!({"qty":1,"wantQty":2,"minutes":c.parameters.expiry}));
    g.trade(&c,&a,"offer.post",&post).unwrap();
    let root=g.quotes(&b,&g.actors[&b].site).iter().find(|o|!o.mine&&o.give==x).unwrap().id.to_owned();
    let counter=choose(&c,&g,&opening,&b,"offer.counter",&[("offer",&root),("goods",&y)],json!({"qty":1,"wantQty":2}));
    g.trade(&c,&b,"offer.counter",&counter).unwrap();
    assert_eq!(g.trade(&c,&b,"offer.counter",&counter),Err(DENIED));
    let quotes=|g:&Game,id:&str|g.quotes(id,&g.actors[id].site).iter().filter(|o|o.reply)
        .map(|q|q.shown(g.minute)).collect::<Vec<_>>();
    assert!(quotes(&g,&a).is_empty());
    let reply=quotes(&g,&b).pop().unwrap();
    assert_eq!(reply["heardIn"],c.parameters.turn);
    assert_eq!(reply["thread"],root);
    assert!(reply.get("maker").is_none()&&reply.get("from").is_none());
    assert_eq!(amounts(&g),[ax,ay,bx,by]);
    assert_eq!(g.step(&c,c.parameters.turn)["result"],"ok");
    assert_eq!(quotes(&g,&a).len(),1);
    assert!(quotes(&g,&c.avatar).is_empty());
    let take=choose(&c,&g,&opening,&a,"offer.accept",&[("offer",reply["id"].as_str().unwrap())],json!({}));
    g.trade(&c,&a,"offer.accept",&take).unwrap();
    assert_eq!(amounts(&g),[ax-2,ay+1,bx+2,by-1]);
    assert_eq!(g.trade(&c,&a,"offer.accept",&take),Err(DENIED));
    assert_eq!(amounts(&g),[ax-2,ay+1,bx+2,by-1]);
    assert!(quotes(&g,&a).is_empty());
    g.withdraw(&a);
    assert!(!g.offers.contains_key(&root));
    println!("BARTER {a} {b} {x} {y} hearing, privacy, settlement and duplicate rejection checked");
}
