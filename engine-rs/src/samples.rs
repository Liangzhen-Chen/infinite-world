//! 从本次构建的真实县域挑选有钱、同住、能加工自家主食的一对居民。
use crate::{body::curve,data::County,day0::Day0};
use serde_json::{json,Value};
use std::{path::Path,sync::OnceLock};

pub(crate) fn order()->Value{
    static ORDER:OnceLock<Value>=OnceLock::new();
    ORDER.get_or_init(||{
        let mut d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        select(&County::take(&mut d).unwrap()).expect("no funded shared production order")
    }).clone()
}

fn select(c:&County)->Option<Value>{
    select_with_buyer(c,|_|true)
}

// 闭市才验货的座席没有自治补给。只用开局负重、路程和身体投影预判，绝不试跑挑成交者。
pub(crate) fn market_order(c:&County)->Value{
    // Session::configure 之前原会话尚无居民。只构建独立的初始账，不推进时钟。
    let mut g=crate::game::Game::new(c);
    g.resident_start(c,c.residents.keys().cloned().collect()).unwrap();
    select_with_buyer(c,|id|{
        let Some(place)=&c.residents[id].market else{return false};
        let a=&g.actors()[id];
        let speed=g.ledger().speed(c,id,&a.body);
        let Ok((dt,_))=c.walk(a.site(),a.pos(),place,g.minute,speed)else{return false};
        let market=&c.parameters.market;
        let start=market.hours(g.minute+dt.max(1),c.day).0;
        market.hours(start,c.day).1.is_some_and(|close|!a.body_at(c,close).fatal())
    }).expect("no funded shared production order with a buyer able to wait until close")
}

fn select_with_buyer(c:&County,eligible:impl Fn(&str)->bool)->Option<Value>{
    let money=|id:&str|c.inventory.iter().find(|l|l.owner==id&&l.qty>0&&l.loose&&l.spendable&&l.place.is_none()&&
        c.items.get(&l.resource).is_some_and(|it|it.medium&&it.trade));
    let p=&c.parameters;
    for (seller,r) in &c.residents{
        let home=&r.place;
        if money(seller).is_none(){continue;}
        let Some((buyer,other))=c.residents.iter().rev().find(|(id,b)|*id!=seller&&b.place==*home&&money(id).is_some()&&
            b.body.household.iter().any(|h|r.body.household.contains(h))&&eligible(id)) else{continue};
        let pay=money(buyer)?;
        let house=r.body.household.iter().find(|h|other.body.household.contains(h))?;
        for (name,recipe) in &c.recipes{
            let Some(input)=recipe.inputs.iter().flatten().find(|x|x.consumed) else{continue};
            let Some(raw)=c.inventory.iter().find(|l|l.owner==*house&&l.loose&&l.spendable&&l.place.as_ref()==Some(home)&&
                c.items.get(&l.resource).is_some_and(|it|input.items.contains(&it.item)&&!it.supply[&r.body.species].is_empty())) else{continue};
            let Some((station,_))=c.places.iter().find(|(_,v)|v.anchor.is_some()&&v.landmark&&v.town==c.places[home].town&&
                recipe.inputs.iter().all(|g|g.iter().any(|x|x.consumed||x.items.iter().any(|it|v.tools.contains(it))))) else{continue};
            let (point,src)=c.sources.iter().find_map(|(k,v)|v.first().filter(|s|!s.vessel&&s.qty!="0"&&c.places[k].anchor.is_some()).map(|v|(k,v)))?;
            let method=p.methods.iter().find(|(_,v)|v.kinds.contains(&src.kind))?.0;
            let outsider=c.residents.values().flat_map(|r|&r.body.household).find(|k|!r.body.household.contains(k))?;
            let product=recipe.outputs.iter().find(|o|c.items[&o.resource].trade)?;
            let skill=r.body.score(c,&recipe.skill,c.at,None).1?;
            let per=curve(&p.mastery,skill)*recipe.minutes;
            let cap=p.work_limit*c.scale/per;
            if cap<1||raw.qty<i128::from(input.qty*(cap+1)){continue;}
            let duration=|n:i64|(per*n+c.scale-1)/c.scale;
            let made=cap*product.qty;
            let net=made-made*curve(&p.spill,skill)/c.scale;
            let wanted=net*(c.scale-curve(&p.failure,skill-recipe.minimum))/c.scale+1;
            return Some(json!({"buyer":buyer,"seller":seller,"home":home,"recipe":name,"house":house,
                "coin":pay.resource,"want":product.resource,"qty":i64::try_from(pay.qty).unwrap(),"minutes":p.stow_minutes,
                "pick":input.qty,"resource":raw.resource,"station":station,"limit":p.work_limit,"batches":cap+1,
                "method":method,"point":point,"stock":src.stock,"outsider":outsider,
                "split":{"wanted":wanted,"minutes":duration(cap)+duration(1),"trips":[
                    {"batches":cap,"minutes":duration(cap),"missing":wanted},{"batches":1,"minutes":duration(1),"missing":wanted-net}]}}));
        }
    }
    None
}

#[test]
fn browser_order(){
    let sample=order();
    std::fs::write("target/order.json",serde_json::to_vec(&sample).unwrap()).unwrap();
}
