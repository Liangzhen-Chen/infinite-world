//! 玩家走四入口中的 act、snapshot。对手用同地真实居民的菜单主动还价，未改席位、库存或时钟。
use super::*;
use std::path::Path;
use crate::data::Direction;

fn request(s:&mut Session,body:Value)->Value{
    let method=if body["payload"]=="ui"{"snapshot"}else{"act"};
    let result=s.dispatch(method,json!({"route":"menu","body":body})).unwrap();
    assert_eq!(result["result"],"ok","{result}");
    result
}

fn view(s:&mut Session)->Value{request(s,json!({"payload":"ui","command":"view"}))}

fn action<'a>(s:&Session,v:&'a Value,op:&str)->&'a Value{
    v["menu"].as_array().unwrap().iter().find(|a|{
        let p=s.data.primitive(a["act"].as_str().unwrap()).unwrap();
        p["op"]==op&&(op!="stow"||s.data.direction(p)==Some(Direction::Pick))
    }).unwrap_or_else(||panic!("missing {op} at {}",v["here"]))
}

fn slot(a:&Value,key:&str,value:&str)->usize{
    a["slots"][key].as_array().unwrap().iter().position(|v|v==value).unwrap()
}

fn submit(s:&mut Session,v:&Value,a:&Value,slots:Value,numbers:Value)->Value{
    request(s,json!({"payload":"act","stateSeq":v["stateSeq"],"act":a["act"],"slots":slots,"numbers":numbers}))
}

#[test]
fn player_hears_counter_and_pays_through_wire(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("counter-{}",std::process::id()))).unwrap();
    let v=view(&mut s);
    let start=&v["menu"][0];
    let (place,lodge,peer,coin)=s.data.inventory.iter().find_map(|l|{
        if l.qty<2||!l.loose||!l.spendable||l.place.is_some()||!s.data.items.get(&l.resource)?.medium{return None;}
        let home=&s.data.residents.get(&l.owner)?.place;
        let town=s.data.homes.iter().find(|(_,homes)|homes.contains(home))?.0;
        Some((slot(start,"place",town),slot(start,"lodge",home),l.owner.clone(),l.resource.clone()))
    }).expect("one co-located resident with spendable money");
    submit(&mut s,&v,start,json!({"place":place,"lodge":lodge,"species":0,"origin":0}),json!({}));
    let v=view(&mut s);
    let pick=action(&s,&v,"stow");
    let index=pick["slots"]["goods"].as_array().unwrap().iter().enumerate().position(|(i,r)|{
        let it=&s.data.items[r.as_str().unwrap()];
        it.trade&&!it.medium&&it.fits.is_empty()&&pick["notes"]["goods"][i]["qty"].as_str().unwrap().parse::<i64>().unwrap()>=2
    }).unwrap();
    let item=pick["slots"]["goods"][index].as_str().unwrap();
    submit(&mut s,&v,pick,json!({"goods":index}),json!({"qty":2}));
    let v=view(&mut s);
    assert!(v["scene"]["people"].as_array().unwrap().iter().any(|r|r["id"]==peer));
    let post=action(&s,&v,"offer.post");
    let slots=json!({"goods":slot(post,"goods",item),"want":slot(post,"want",&coin)});
    let expiry=post["numbers"]["minutes"]["default"].clone();
    submit(&mut s,&v,post,slots,json!({"qty":1,"wantQty":2,"minutes":expiry}));
    let v=view(&mut s);
    let root=v["offers"].as_array().unwrap().iter().find(|o|o["mine"]==true).unwrap()["id"].as_str().unwrap();
    let peer_menu=s.game.menu(&s.data,&s.d.initial.opening,Some(&peer));
    let menu=json!({"menu":peer_menu.rows});
    let counter=action(&s,&menu,"offer.counter");
    let reply=peer_menu.choose(counter["act"].as_str().unwrap(),&json!({
        "slots":{"offer":slot(counter,"offer",root),"goods":slot(counter,"goods",&coin)},
        "numbers":{"qty":1,"wantQty":2}
    })).unwrap();
    s.game.trade(&s.data,&peer,"offer.counter",&reply).unwrap();
    let v=view(&mut s);
    assert!(!v["offers"].as_array().unwrap().iter().any(|o|o["counter"]==true));
    let wait=action(&s,&v,"time");
    let turn=s.data.parameters.turn;
    submit(&mut s,&v,wait,json!({}),json!({"minutes":turn}));
    let v=view(&mut s);
    let reply=v["offers"].as_array().unwrap().iter().find(|o|o["counter"]==true).unwrap();
    assert_eq!(reply["thread"],root);
    assert!(reply.get("maker").is_none()&&reply.get("from").is_none());
    let amount=|s:&Session,owner:&str,good:&str|s.game.ledger().carried(owner).filter(|l|l.resource==good).map(|l|l.qty).sum::<i128>();
    let totals=|s:&Session|[amount(s,&s.data.avatar,item),amount(s,&s.data.avatar,&coin),amount(s,&peer,item),amount(s,&peer,&coin)];
    let [a,b,x,y]=totals(&s);
    let accept=action(&s,&v,"offer.accept");
    let selected=slot(accept,"offer",reply["id"].as_str().unwrap());
    submit(&mut s,&v,accept,json!({"offer":selected}),json!({}));
    assert_eq!(totals(&s),[a-2,b+1,x+2,y-1]);
    let after=view(&mut s);
    assert!(!after["offers"].as_array().unwrap().iter().any(|o|o["id"]==reply["id"]));
    assert!(!after["self"]["carried"].as_array().unwrap().iter().any(|l|l["resource"]==item));
    println!("WIRE-TRADE {} {peer} {item} {coin} {:?} -> {:?}",after["here"]["place"],[a,b,x,y],totals(&s));
}
