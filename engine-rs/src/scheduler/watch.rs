use super::*;
use crate::{body::{ratio,UNIT},day0::Day0};
use std::path::Path;

fn opening()->Day0{
    Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()
}

fn wait(g:&mut Game,c:&County,id:&str,minutes:i64)->Value{
    let action=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="time")).unwrap();
    let reply=g.act_as(c,&[],&json!({"payload":"act","act":action,"numbers":{"minutes":minutes}}),Some(id));
    assert_eq!(reply["result"],"ok","{reply}");
    assert!(g.actors()[id].activity().is_none());
    reply
}

#[test]
fn wait_recalculates_starvation_after_teammate_wakes(){
    let mut day=opening();
    let pair=crate::samples::order();
    let (a,b)=(pair["buyer"].as_str().unwrap(),pair["seller"].as_str().unwrap());
    // 默认食物睡醒同速。通过生长参数给睡眠设三分之四的回补，再按同一公式重算开局身体。
    let mut growth=day.initial.county["growth"].clone();
    let mut c=County::take(&mut day).unwrap();
    let food=c.residents[b].body.needs.iter().find(|n|n.id==c.usage.home.energy_need).unwrap();
    growth["needs"].as_array_mut().unwrap().iter_mut().find(|v|v["id"]==food.id).unwrap()["asleep"]=json!(food.reserve*3/4);
    let mut rates:crate::growth::Growth=serde_json::from_value(growth).unwrap();
    rates.people=c.growth.people;
    c.growth=rates;
    for r in c.residents.values_mut().chain(c.visitors.values_mut()){c.growth.apply(&mut r.body,c.at,None,c.scale);}
    // 饱腹已耗尽，下一档是体内储备耗尽。余量够清醒约 80 分钟。
    let needs=&mut c.residents.get_mut(b).unwrap().body.needs;
    let food=needs.iter_mut().find(|n|n.id==c.usage.home.energy_need).unwrap();
    food.severity=UNIT;
    let (next,daily)=(food.overflow.clone().unwrap(),ratio(food.awake,food.reserve,UNIT));
    let reserve=needs.iter_mut().find(|n|n.id==next).unwrap();
    reserve.severity=reserve.lethal.unwrap()-ratio(ratio(daily,UNIT,reserve.reserve),80,c.day);
    let mut g=Game::new(&c);
    g.resident_start(&c,[a.to_owned(),b.to_owned()].into()).unwrap();
    let start=g.minute;
    g.begin(&c,b,Action::Sleep,start+10).unwrap();
    let before=g.actors()[b].body_at(&c,start);
    assert!(before.crisis(c.day,true).unwrap()>180);
    assert!(before.alarm(c.day,true,true).is_none_or(|t|t>180));
    let reply=wait(&mut g,&c,a,180);
    assert_eq!(reply["stoppedByWatch"],true,"{reply}");
    assert_eq!(reply["watchSeat"],b);
    assert!((11..180).contains(&(g.minute-start)));
    let peer=&g.actors()[b];
    assert!(peer.activity().is_none()&&!peer.lost&&!peer.body_at(&c,g.minute).fatal());
    assert!(peer.body_at(&c,g.minute+1).fatal(),"missed the last safe minute: {reply}");
}

#[test]
fn wait_recalculates_own_remaining_deficit_at_metabolic_tick(){
    let mut c=County::take(&mut opening()).unwrap();
    let id=crate::samples::order()["buyer"].as_str().unwrap().to_owned();
    // 九分钟正好走到档线。第四分钟过节拍，四分钟与五分钟分别取整会少一个定点单位。
    c.parameters.tick=c.at+4;
    let n=c.residents.get_mut(&id).unwrap().body.needs.iter_mut().find(|n|n.id==c.usage.home.energy_need).unwrap();
    let mark=n.marks[0];
    assert_eq!(n.awake,UNIT);
    n.severity=mark-9*UNIT/c.day;
    let mut g=Game::new(&c);
    g.resident_start(&c,[id.clone()].into()).unwrap();
    assert_eq!(g.actors()[&id].body.alarm(c.day,false,false),Some(9));
    let reply=wait(&mut g,&c,&id,30);
    assert_eq!(reply["stoppedByWatch"],true,"{reply}");
    assert!(reply.get("watchSeat").is_none());
    assert_eq!(reply["advancedMinutes"],10,"{reply}");
    let food=g.actors()[&id].body.needs.iter().find(|n|n.id==c.usage.home.energy_need).unwrap();
    assert!(food.severity>=mark);
}
