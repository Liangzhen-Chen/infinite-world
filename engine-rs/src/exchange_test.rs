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
    let [a,b,x,y]:[String;4]=crate::game::Game::trade_sample(false);
    assert_ne!(a,b);
    assert_ne!(x,y);
    assert_eq!(g.actors()[&a].site(),g.actors()[&b].site());
    assert!(g.actors()[&a].body.household.iter().any(|h|g.actors()[&b].body.household.contains(h)));
    assert!(!g.actors()[&a].busy()&&!g.actors()[&b].busy());
    let pick=c.actions.keys().find_map(|name|c.primitive(name).filter(|p|c.direction(p)==Some(crate::data::Direction::Pick))).unwrap();
    for (id,good) in [(&a,&x),(&b,&y)]{
        let s=choose(&c,&g,&opening,id,"stow",&[("goods",good)],json!({"qty":2}));
        let (action,dt)=g.prepare(&c,id,pick,&s).unwrap();
        let due=g.minute+dt;
        g.begin(&c,id,action,due).unwrap();
        g.advance(&c,due,Some(id)).unwrap();
    }
    assert!(!g.actors()[&a].busy()&&!g.actors()[&b].busy());
    let balance=|g:&Game,id:&str,r:&str|g.ledger().carried(id).filter(|l|l.resource==r).map(|l|l.qty).sum::<i128>();
    let amounts=|g:&Game|[balance(g,&a,&x),balance(g,&a,&y),balance(g,&b,&x),balance(g,&b,&y)];
    let [ax,ay,bx,by]=amounts(&g);
    let post=choose(&c,&g,&opening,&a,"offer.post",&[("goods",&x),("want",&y)],
        json!({"qty":1,"wantQty":2,"minutes":c.parameters.expiry}));
    g.trade(&c,&a,"offer.post",&post).unwrap();
    let root=g.quotes(&b,g.actors()[&b].site()).iter().find(|o|!o.mine&&o.give==x).unwrap().id.to_owned();
    // 场景里每人的挂单 = 本地报价中挂单人是他的那些，按报价次序。期望值照这条定义直接从挂单簿数。
    // 乙不是控制席位，取不了整屏快照；这里照场景投影的同一串调用，从乙的视野投影在场的人。
    let v=g.perceive(&c,&b);
    let listings=g.listings_here(&v);
    let people:Vec<_>=g.visible_projections(v.id,v.site).map(|other|g.visible_person(&other,&listings)).collect();
    assert!(people.iter().any(|p|p["id"]==a.as_str()));
    for p in &people{
        let who=p["id"].as_str().unwrap();
        let direct:Vec<_>=v.offers.iter().filter(|q|q.place==v.site&&g.offers().get(q.id).is_some_and(|o|o.maker==who))
            .map(|q|q.id.to_owned()).collect();
        assert_eq!(p["listings"],json!(direct),"{who}");
    }
    assert!(people.iter().any(|p|p["id"]==a.as_str()&&p["listings"].as_array().unwrap().contains(&json!(root))));
    let counter=choose(&c,&g,&opening,&b,"offer.counter",&[("offer",&root),("goods",&y)],json!({"qty":1,"wantQty":2}));
    g.trade(&c,&b,"offer.counter",&counter).unwrap();
    assert_eq!(g.trade(&c,&b,"offer.counter",&counter),Err(DENIED));
    let quotes=|g:&Game,id:&str|g.quotes(id,g.actors()[id].site()).iter().filter(|o|o.reply)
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
    assert!(!g.offers().contains_key(&root));
    println!("BARTER {a} {b} {x} {y} hearing, privacy, settlement and duplicate rejection checked");
}

// 原家庭和取货顺序不变。第二人取完即把没有余量的货交回家，期间不能当面应单或还价。
#[test]
fn home_delivery_occupies_counterparty_until_the_ledger_posts(){
    let (c,mut g,opening)=opened();
    let (a,b,x,y)=g.occupants().values().find_map(|people|{
        let mut members=people.iter().filter(|id|g.actors()[*id].autonomous.is_some());
        let a=members.next()?;
        let b=members.next()?;
        let lots=|id:&str|g.perceive(&c,id).lots.into_iter().filter(|(_,l)|l.place.is_some()&&l.loose&&l.qty>1&&
            c.items.get(&l.resource).is_some_and(|it|it.trade&&it.fits.is_empty()&&!it.medium)&&
            !c.sources.values().flatten().any(|s|s.vessel&&s.product==l.resource)).map(|(_,l)|l.resource.clone()).collect::<Vec<_>>();
        let x=lots(a).into_iter().next()?;
        let y=lots(b).into_iter().find(|k|*k!=x)?;
        Some((a.clone(),b.clone(),x,y))
    }).expect("two reachable resources in a real household");
    let house=g.actors()[&b].body.household.first().unwrap().clone();
    let stored=|g:&Game,resource:&str|g.ledger().held(&house).filter(|(_,l)|l.resource==resource&&
        l.place.as_ref()==Some(g.actors()[&b].site())).map(|(_,l)|l.qty).sum::<i128>();
    let before=[stored(&g,&x),stored(&g,&y)];
    let opening_totals=g.ledger().opening_totals(&c).unwrap();
    let pick=c.actions.keys().find_map(|name|c.primitive(name).filter(|p|c.direction(p)==Some(crate::data::Direction::Pick))).unwrap();
    for (id,good) in [(&a,&x),(&b,&y)]{
        let s=choose(&c,&g,&opening,id,"stow",&[("goods",good)],json!({"qty":2}));
        let (action,dt)=g.prepare(&c,id,pick,&s).unwrap();
        let due=g.minute+dt;
        g.begin(&c,id,action,due).unwrap();
        g.advance(&c,due,Some(id)).unwrap();
    }
    let balance=|g:&Game,id:&str,r:&str|g.ledger().carried(id).filter(|l|l.resource==r).map(|l|l.qty).sum::<i128>();
    let amounts=|g:&Game|[balance(g,&a,&x),balance(g,&a,&y),balance(g,&b,&x),balance(g,&b,&y)];
    let [ax,ay,bx,by]=amounts(&g);
    let post=choose(&c,&g,&opening,&a,"offer.post",&[("goods",&x),("want",&y)],
        json!({"qty":1,"wantQty":2,"minutes":c.parameters.expiry}));
    g.trade(&c,&a,"offer.post",&post).unwrap();
    let root=g.quotes(&b,g.actors()[&b].site()).iter().find(|o|!o.mine&&o.give==x).unwrap().id.to_owned();
    assert!(!g.actors()[&a].busy()&&g.actors()[&b].busy());
    let delivery=g.actors()[&b].activity().as_ref().unwrap();
    assert_eq!(delivery.started,g.minute);
    let due=delivery.due;
    assert_eq!(due-g.minute,c.parameters.stow["minutes"].as_i64().unwrap());
    assert!(matches!(&delivery.action,crate::game::Action::Stow{
        direction:crate::data::Direction::Put,owner,qty:2,to:Some(recipient),..
    } if owner==&b&&recipient==&house));
    assert_eq!([ax,ay,bx,by],[2,0,0,2]);
    assert_eq!([stored(&g,&x)+ax,stored(&g,&y)+by],before);
    let menu=g.menu(&c,&opening,Some(&b));
    for op in ["offer.accept","offer.counter"]{
        assert!(!menu.rows.iter().any(|r|c.primitive(r["act"].as_str().unwrap()).unwrap()["op"]==op
            &&r["slots"]["offer"].as_array().unwrap().contains(&json!(root))));
    }
    // 即便绕开菜单提交手中的这批货，写者也应拒绝且没有新报价或账目变化。
    let key=g.payment(&b,&y,1).unwrap();
    let mut counter=Selection::default();
    counter.targets.insert("offer".into(),root.clone());
    counter.lot=Some((b.clone(),key));
    counter.numbers.insert("qty".into(),1);
    counter.numbers.insert("wantQty".into(),2);
    let rejected=g.trade(&c,&b,"offer.counter",&counter).unwrap_err();
    assert_eq!(rejected,"E-ACT-BUSY");
    assert_eq!(g.trade(&c,&b,"offer.accept",&counter),Err("E-ACT-BUSY"));
    assert_eq!(amounts(&g),[ax,ay,bx,by]);
    assert!(g.offers().contains_key(&root));
    assert!(!g.offers().values().any(|o|o.thread.as_deref()==Some(root.as_str())));
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),opening_totals);
    assert_eq!(g.step(&c,due-g.minute)["result"],"ok");
    assert_eq!(g.minute,due);
    assert!(!g.actors()[&b].busy());
    assert_eq!(amounts(&g),[ax,ay,bx,0]);
    assert_eq!([stored(&g,&x)+ax,stored(&g,&y)],before);
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),opening_totals);
    println!("HOME-BUSY {a} {b} {x} {y} refused={rejected} due={due} held={by} returned={} conserved",stored(&g,&y));
}
