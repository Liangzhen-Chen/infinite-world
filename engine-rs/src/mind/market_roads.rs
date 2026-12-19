//! 原始路表可能包含尚未登记的地理端点。以地点行独立松弛，核对首集跨村出行。
use super::*;
use crate::{day0::Day0,data::{Direction,Road}};
use std::{collections::BTreeMap,path::Path};

fn lengths<'a>(c:&County,day:&Day0,roads:&'a [Road],from:&'a str,at:i64)->BTreeMap<&'a str,i128>{
    let mut best=BTreeMap::from([(from,0i128)]);
    loop{
        let mut changed=false;
        for r in roads{
            if [&r.from,&r.to].into_iter().any(|p|!day.place_rows.contains(p)||
                !r.closed.is_empty()&&c.season(p,at/c.day).and_then(|(_,s)|s["order"].as_i64())
                    .is_none_or(|k|r.closed.contains(&k))){continue;}
            for (a,b) in [(&r.from,&r.to),(&r.to,&r.from)]{
                let Some(&d)=best.get(a.as_str()) else{continue};
                let n=d+r.length as i128;
                if best.get(b.as_str()).is_none_or(|&old|n<old){
                    best.insert(b.as_str(),n);
                    changed=true;
                }
            }
        }
        if !changed{return best;}
    }
}

#[test]
fn market_departures_use_only_registered_edges_and_current_load(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let roads:Vec<Road>=serde_json::from_value(day.initial.county["parameters"]["roads"].clone()).unwrap();
    let c=County::take(&mut day).unwrap();
    let legal=roads.iter().filter(|e|day.place_rows.contains(&e.from)&&day.place_rows.contains(&e.to)).count();
    assert!(legal>0&&legal<roads.len());
    assert_eq!(legal,c.parameters.roads.len());
    assert!(c.parameters.roads.iter().all(|e|day.place_rows.contains(&e.from)&&day.place_rows.contains(&e.to)));
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let r=g.act(&c,opening,&serde_json::json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(r["result"],"ok");
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let mut distances=BTreeMap::new();
    let mut packed=0;
    let mut walked=0;
    let mut loaded=0;
    for at in [open,open+c.parameters.stow_minutes,open+2*c.parameters.stow_minutes]{
        g.advance(&c,at,None).unwrap();
        for id in c.residents.keys(){
            let a=&g.actors()[id];
            let Some(m)=a.recall.market else{continue};
            let (Some(from),Some(to))=(c.geo.town[a.location().0],c.geo.town[m.0]) else{continue};
            if from==to||a.lost||a.settled!=at{continue;}
            let mut b=g.projected(&c,id).unwrap();
            g.routes(&c,id,&mut b);
            let Some(t)=b.market_only.as_ref().or_else(||b.trips.iter().find(|t|t.site==m)) else{continue};
            let mass=g.ledger().carried(id).filter_map(|l|c.items.get(&l.resource).map(|i|i.mass as i128*l.qty)).sum::<i128>();
            let fraction=(mass*c.scale as i128/a.body.capacity as i128) as i64;
            let speed=ratio(a.body.speed,crate::body::curve(&c.parameters.speed,fraction),c.scale);
            assert_eq!(b.view.speed,speed);
            loaded+=usize::from(speed<a.body.speed);
            let origin=c.geo.name(from);
            let end=c.geo.name(to);
            let map=distances.entry(from).or_insert_with(||lengths(&c,&day,&roads,origin,at));
            let road=map[end]*c.parameters.km as i128/c.scale as i128;
            let edge=|pos:&Cell,dest:&str|{
                let p=&c.places[dest];
                let square=|q:&Cell|i128::from(pos.x-q.x).pow(2)+i128::from(pos.y-q.y).pow(2);
                let d=p.cells.iter().filter(|q|q.w==pos.w).map(square).min().unwrap_or_else(||square(p.anchor.as_ref().unwrap()));
                let n=d*i128::from(c.parameters.metre).pow(2);
                if n==0{0}else{ceiling(n.isqrt()+i128::from(n.isqrt().pow(2)!=n),speed)}
            };
            let out=edge(a.pos(),origin);
            let into=if m==to{0}else{edge(c.places[end].anchor.as_ref().unwrap(),t.place)};
            let duration=(out+ceiling(road,speed)+into).max(1);
            assert_eq!(t.minutes,duration,"{id} {origin} -> {end}");
            let step=match a.activity().as_ref().filter(|x|x.started==at){
                Some(act)=>match &act.action{
                    Action::Walk{place,..} if place==t.place=>{
                        assert_eq!(act.due,at+duration);
                        walked+=1;
                        "go"
                    }
                    Action::Stow{direction:Direction::Pick,..}=>{packed+=1;"pack"}
                    _=>continue
                },
                None if at==open&&a.activity().is_none()&&a.home.as_ref()!=Some(a.site())=>"away-idle",
                None=>continue,
            };
            if step!="pack"||at>open{
                println!("MARKET-LEG {at} {id} {step} {origin} {end} road={road} mass={mass} speed={speed} legs={out}+{}+{into} minutes={duration} gather={} visit={} safe={} felt={:?} lots={:?}",
                    ceiling(road,speed),b.can_gather,b.visit(),b.affords(duration),
                    a.body.needs.iter().filter(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0)).map(|n|&n.id).collect::<Vec<_>>(),
                    g.ledger().carried(id).map(|l|(&l.resource,l.qty)).collect::<Vec<_>>());
            }
        }
    }
    assert!(packed>0&&walked>0&&loaded>0);
    println!("ROAD-GRAPH excluded={} packed={packed} walked={walked} slowed={loaded}",roads.len()-legal);
    // 继续到本次散集，核对每轮仍在场的当事人看见的挂单，不复用上一轮的成交或库存。
    let mut checked=0;
    let mut private=0;
    let close=c.parameters.market.hours(open,c.day).1.unwrap();
    while g.minute<close{
        let at=(*g.due().keys().next().unwrap()).max(g.minute+1).min(close);
        g.advance(&c,at,None).unwrap();
        for id in c.residents.keys(){
            let a=&g.actors()[id];
            if a.settled!=at||a.lost||a.recall.market!=Some(a.location()){continue;}
            let v=g.local(&c,id);
            let expected:Vec<_>=g.standing(&c,id,a.site()).map(|o|o.seq).collect();
            let projected:Vec<_>=v.offers.iter().filter(|o|!o.mine&&!o.reply&&!o.busy).map(|o|o.seq).collect();
            assert_eq!(projected,expected,"{id} at {at}");
            checked+=expected.len();
            for q in v.offers.iter().filter(|o|o.reply&&!o.mine){
                assert_eq!(g.offers()[q.id].party.as_deref(),Some(id.as_str()));
                private+=1;
            }
        }
    }
    assert!(checked>0);
    println!("MARKET-BOOK visible={checked} direct={private}");
}
