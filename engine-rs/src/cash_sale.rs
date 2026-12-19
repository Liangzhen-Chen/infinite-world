//! 对照冻结程序实际成交的双方及商品，不向卖方提交应单动作。
use crate::{data::{County,Direction},day0::Day0,game::Game};
use serde_json::json;
use std::path::Path;

#[test]
fn resident_accepts_bid_after_picking_up_surplus(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let opening=&day.initial.opening;
    let start=&opening[0];
    let town=start["slots"]["place"][0].as_str().unwrap();
    let lodge=start["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let mut g=Game::new(&c);
    let create=json!({"payload":"act","act":start["act"],"slots":{"species":0,"origin":0,"place":0,"lodge":lodge}});
    assert_eq!(g.act(&c,opening,&create)["result"],"ok");
    let [seller,buyer,coin,item]:[String;4]=serde_json::from_slice(&std::fs::read("target/cash-sale.json").unwrap()).unwrap();
    let count=|g:&Game,id:&str,r:&str|g.ledger().carried(id).filter(|l|l.resource==r).map(|l|l.qty).sum::<i128>();
    let balances=|g:&Game|[count(g,&seller,&coin),count(g,&buyer,&coin),count(g,&seller,&item),count(g,&buyer,&item)];
    let [a,b,x,y]=balances(&g);
    let choose=|g:&Game,who:&str,op:&str,good:&str|{
        let menu=g.menu(&c,opening,Some(who));
        let row=menu.rows.iter().find(|r|{
            let p=c.primitive(r["act"].as_str().unwrap()).unwrap();
            p["op"]==op&&(op!="stow"||c.direction(p)==Some(Direction::Pick))
        }).unwrap();
        let slot=|key:&str,id:&str|row["slots"][key].as_array().unwrap().iter().position(|v|v==id).unwrap();
        let mut body=json!({"slots":{"goods":slot("goods",good)},"numbers":{"qty":1}});
        if op=="offer.post"{
            body["slots"]["want"]=json!(slot("want",&item));
            body["numbers"]["wantQty"]=json!(1);
            body["numbers"]["minutes"]=json!(c.parameters.expiry);
        }
        let action=row["act"].as_str().unwrap();
        (c.primitive(action).unwrap(),menu.choose(action,&body).unwrap())
    };
    let (_,post)=choose(&g,&buyer,"offer.post",&coin);
    g.trade(&c,&buyer,"offer.post",&post).unwrap();
    let (primitive,pick)=choose(&g,&seller,"stow",&item);
    let (action,dt)=g.prepare(&c,&seller,primitive,&pick).unwrap();
    g.begin(&c,&seller,action,g.minute+dt).unwrap();
    assert_eq!(balances(&g),[a,b,x,y]);
    assert_eq!(g.step(&c,dt)["result"],"ok");
    assert_eq!(balances(&g),[a+1,b-1,x,y+1]);
    for (who,sold) in [(&seller,true),(&buyer,false)]{
        let deal=g.actors()[who].recall.deals.last().unwrap();
        assert_eq!((deal.sold,deal.pieces,deal.amount),(sold,1,1));
        assert_eq!((&deal.item,&deal.currency),(&item,&coin));
    }
    println!("RUST-CASH {seller} {buyer} {coin} {item} {:?} -> {:?}",[a,b,x,y],balances(&g));
}
