//! 在真实居民第一次摄入后存档，跨过该食物的非零末点再读档续走。
use super::*;
use std::path::Path;

fn checked(s:&mut Session, method:&str, params:Value) {
    let reply=s.dispatch(method,params).unwrap();
    assert_eq!(reply["result"],"ok","{reply}");
}

fn advance(s:&mut Session, at:i64){
    let delta=at-s.game.minute;
    assert!(delta>=0);
    if delta>0{checked(s,"step",json!({"minutes":delta}));}
    assert_eq!(s.game.minute,at);
}

fn sample(s:&Session,id:&str,at:i64)->Value{
    let body=&s.game.actors()[id].body;
    json!({"at":at,"id":id,"meals":body.meals,"room":body.room(at,&s.data.parameters.emptying)})
}

#[test]
fn nonzero_endpoint_survives_save_load(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("digestive-{}",std::process::id()))).unwrap();
    let row=&s.d.initial.opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&s.data.homes[town][0]).unwrap();
    let start=json!({"route":"menu","body":{"payload":"act","act":row["act"],
        "slots":{"place":0,"lodge":lodge,"origin":0,"species":0}}});
    checked(&mut s,"act",start);
    let (id,end)=loop{
        let next=*s.game.due().keys().next().unwrap();
        assert!(next>s.game.minute&&next<=s.data.at+s.data.day);
        advance(&mut s,next);
        let curves=&rule(&s.d.rules,"body","stomach").unwrap()["emptying"];
        let found=s.game.actors().ids().find_map(|i|{
            let [meal]=s.game.actors()[i].body.meals.as_slice() else{return None};
            let last=curves[&meal.matter].as_array()?.last()?;
            (last[1].as_f64()?>0.0).then_some((s.game.actors().name(i).to_string(),meal.at+last[0].as_i64()?))
        });
        if let Some(pair)=found{break pair;}
    };
    let times=[end-1,end,end+1];
    let cap=s.game.actors()[&id].body.stomach;
    let projected=times.map(|at|sample(&s,&id,at));
    assert!(projected[0]["room"].as_i64().unwrap()<cap);
    for r in &projected[1..]{assert_eq!(r["room"],cap);}
    advance(&mut s,end-1);
    let slot=|op:&str|json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}});
    checked(&mut s,"act",slot("save"));
    let original=times.map(|at|{advance(&mut s,at);sample(&s,&id,at)});
    let after=s.encode(&s.game,0).unwrap();
    checked(&mut s,"act",slot("load"));
    assert_eq!(s.game.minute,end-1);
    let restored=times.map(|at|{advance(&mut s,at);sample(&s,&id,at)});
    assert_eq!(original,restored);
    assert_eq!(s.encode(&s.game,0).unwrap(),after);
    let evidence=json!({"projected":projected,"original":original,"restored":restored});
    if let Some(path)=std::env::var_os("COUNTY_DIGESTION"){
        fs::write(path,evidence.to_string()).unwrap();
    }
    println!("DIGEST boundary actor={id} endpoint={end} before/at/after checked, resumed bytes match");
}
