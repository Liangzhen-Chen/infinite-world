//! 运行期新来的人没有开局模板。从建人、取水、记事、开面板到存读续跑，全程走生产入口。
use super::*;
use crate::{body::Body,game::{Actor,ActorSpec},ledger::{Leg,Source}};
use std::path::Path;

const SEED:u64=u64::MAX-6;

fn session(tag:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("spawn-{tag}-{}",std::process::id()))).unwrap()
}
// 有户有家、当地有器具可用的居民。新来的人照他的身形另写一份身体，不带生长档案和随身边。
fn host(c:&County)->String{
    c.residents.iter().find(|(_,r)|!r.body.household.is_empty()&&r.home.as_ref()==Some(&r.place)).unwrap().0.clone()
}
fn spec(c:&County,id:&str,like:&str,household:Value,holdings:Value)->ActorSpec{
    let r=&c.residents[like];
    let mut body=json!(r.body.starting_body());
    body.as_object_mut().unwrap().remove("profile");
    body["household"]=household;
    body["holdings"]=holdings;
    let body:Body=serde_json::from_value(body).unwrap();
    let mut actor=Actor::blank(c,body,&r.place,r.pos.clone(),r.home.clone()).unwrap();
    actor.appearance_seed=SEED;
    ActorSpec{id:id.into(),actor}
}
fn autonomous(mut s:ActorSpec,now:i64)->ActorSpec{
    s.actor.autonomous=Some(now);
    s.actor.recall.buffer=Some(crate::body::UNIT);
    s
}
// 从别人名下真实过户一只盛水器具，再抹掉件号布成散件。现有来源全都发件号，只能这样走到拆件那一步。
fn give_vessel(s:&mut Session,id:&str,water:&str){
    let c=&s.data;
    let (owner,key,lot)=s.game.ledger().goods().into_iter().flat_map(|(o,row)|row.iter().map(move |(k,l)|(o,k,l)))
        .find(|(_,_,l)|l.place.is_some()&&l.spendable&&c.usage.rules.contains_key(&l.resource)
            &&crate::ledger::Ledger::capacity(c,l,water).is_ok_and(|n|n>0)).expect("placed vessel");
    let leg=Leg{from:Source::Lot(owner.clone(),key.clone()),resource:lot.resource.clone(),qty:1,to:Some((id.into(),None))};
    s.game.post(c,&[leg]).unwrap();
    let mut state=json!(s.game);
    let lot=state["ledger"]["goods"][id].as_object_mut().unwrap().values_mut().next().unwrap();
    lot["loose"]=json!(true);
    for key in ["instance","holding"]{lot[key]=Value::Null;}
    lot.as_object_mut().unwrap().remove("wear");
    s.game=serde_json::from_value(state).unwrap();
    s.game.restore_indexes(c).unwrap();
}

#[test]
fn a_newcomer_draws_water_witnesses_and_survives_save_and_load(){
    let mut s=session("life");
    let like=host(&s.data);
    s.configure(&json!({"seats":[like]})).unwrap();
    let arrival=s.data.routes.iter().map(|r|r.arrival(&s.data,s.data.at)).min().unwrap();
    while s.game.minute<arrival-s.data.day{assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");}
    assert!(s.data.visitors.keys().all(|id|s.game.actors().find(id).is_none()));
    let people=s.data.residents.len();
    let now=s.game.minute;
    let seat=s.data.parameters.seat.clone();
    // 两人的姓名都排在居民中间。按姓名重排的话，后面所有人的编号都会移位。
    let (kin,guest)=("npc_c_kin","npc_c_guest");
    assert!(s.data.residents.keys().next_back().unwrap().as_str()>kin);
    let household=json!(s.data.residents[&like].body.household.to_vec());
    let a=s.game.instantiate(&s.data,autonomous(spec(&s.data,kin,&like,household,json!([])),now)).unwrap();
    let mut seated=spec(&s.data,guest,&like,json!([]),json!([{"subject":guest,"kind":seat,"template":null}]));
    seated.actor.calendar=Some("cal_default".into());
    let b=s.game.instantiate(&s.data,seated).unwrap();
    s.game.seats.insert(guest.into());
    s.controls.insert(guest.into());
    assert_eq!((a.0,b.0),(people,people+1));
    // 开局的人按姓名升序编号，与读档时的排法一致。这里还没有读过档，看到的是建人当时的顺序。
    assert!(s.game.names()[..people].iter().eq(s.data.residents.keys()));
    s.game.wake(kin,now+1);
    s.game.verify_invariants(&s.data).unwrap();
    assert!(s.game.actors()[&like].family.contains(&a)&&s.game.actors()[kin].family.contains(&s.game.actors().id(&like)));

    // 取水磨损拆出实例件，件号与全县不重。
    let src=s.data.sources.values().flatten().find(|x|s.data.products.needs_vessel(&x.product)&&x.qty.parse::<i128>().unwrap()>4).unwrap();
    let water=src.product.clone();
    let from=Source::Field(src.unit.clone(),src.stock.clone());
    for id in [kin,guest]{
        give_vessel(&mut s,id,&water);
        s.game.write_take(&s.data,id,Leg{from:from.clone(),resource:water.clone(),qty:1,to:Some((id.into(),None))}).unwrap();
        let piece=s.game.ledger().held(id).find_map(|(_,l)|l.wear.and(l.instance.clone())).expect("numbered vessel");
        assert!(piece.contains(id),"{piece}");
        let twins=s.game.ledger().goods().values().flat_map(|r|r.values()).filter(|l|l.instance.as_ref()==Some(&piece)).count();
        assert_eq!(twins,1);
    }
    // 同户的玩家席看见他生火，另一位新来者记下自己的事。
    let fuel=s.data.usage.home.fuels.keys().next().unwrap().clone();
    s.game.notice(&s.data,kin,"notice_firing",&fuel,1);
    s.game.notice(&s.data,guest,"notice_cold","",0);
    for id in [kin,guest]{assert!(s.game.events.iter().any(|e|e["actor"]==id&&!e["audience"].as_object().unwrap().is_empty()),"{id}");}
    s.game.verify_invariants(&s.data).unwrap();

    // 自带历法照本人的显示，没写的和当地居民一样标缺。
    let view=s.dispatch("snapshot",json!({"seat":guest,"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap();
    assert_eq!(view["result"],"ok","{view}");
    assert_eq!(view["self"]["subject"],guest);
    assert_eq!(view["now"]["calendar"]["id"],"cal_default","{}",view["now"]);
    let view=s.dispatch("snapshot",json!({"seat":like,"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap();
    assert!(view["now"]["calendar"].is_null()&&view["now"]["gaps"].as_array().unwrap().contains(&json!("calendar_from")));

    let bytes=s.encode(&s.game,0).unwrap();
    let mut loaded=s.restore(&bytes).unwrap();
    assert!(s.encode(&loaded,0).unwrap()==bytes);
    assert_eq!(loaded.names(),s.game.names());
    assert_eq!(loaded.actors()[kin].appearance_seed,SEED);
    assert_eq!(loaded.actors()[kin].autonomous,Some(now));
    for day in 1..=3{
        assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
        assert_eq!(loaded.step(&s.data,s.data.day)["result"],"ok");
        assert!(s.encode(&s.game,0).unwrap()==s.encode(&loaded,0).unwrap(),"day {day}");
        loaded.verify_invariants(&s.data).unwrap();
    }
    assert!(s.game.actors().len()>people+2,"visitors arrived after the newcomers");

    // 访客之后再来一人，自带新户。死后读档，曾属的户和亲属都不能丢。
    let c=&s.data;
    let now=s.game.minute;
    for id in ["npc_c_late","npc_c_later"]{
        s.game.instantiate(c,autonomous(spec(c,id,&like,json!(["household_new"]),json!([])),now)).unwrap();
    }
    s.game.wake("npc_c_later",now+1);
    // 新户头一次存水，账户由过账当场开出，此前没有登记过。
    let site=c.residents[&like].place.clone();
    assert!(s.game.ledger().owner("household_new").is_none());
    s.game.post(c,&[Leg{from,resource:water.clone(),qty:1,to:Some(("household_new".into(),Some(site)))}]).unwrap();
    s.game.verify_invariants(c).unwrap();
    s.game.terminate(c,"npc_c_late").unwrap();
    let family=|g:&Game|["npc_c_late","npc_c_later"].map(|id|g.actors()[id].family.clone());
    assert!(family(&s.game).iter().all(|f|f.len()==2));
    let bytes=s.encode(&s.game,0).unwrap();
    let mut loaded=s.restore(&bytes).unwrap();
    assert!(s.encode(&loaded,0).unwrap()==bytes);
    assert_eq!(family(&loaded),family(&s.game));
    assert_eq!(loaded.names(),s.game.names());
    assert_eq!(s.game.step(c,c.day)["result"],"ok");
    assert_eq!(loaded.step(c,c.day)["result"],"ok");
    assert!(s.encode(&s.game,0).unwrap()==s.encode(&loaded,0).unwrap());
}

// 户号按开户先后发，读档时按户名重发。地面货物的遍历次序只看户名和批次键，不随户号变。
#[test]
fn ground_goods_keep_their_order_after_a_new_household_is_reloaded(){
    let mut s=session("ground");
    let like=host(&s.data);
    s.configure(&json!({"seats":[like]})).unwrap();
    let c=&s.data;
    let now=s.game.minute;
    // 户名排在所有户之前，户号却是最后发的。
    let (id,house)=("npc_c_new","a_new_household");
    assert!(s.game.ledger().accounts().all(|o|house<o.as_str()));
    let site=c.places.keys().find(|p|s.game.ledger().ground_at(p).next().is_some()).unwrap().clone();
    s.game.instantiate(c,autonomous(spec(c,id,&like,json!([house]),json!([])),now)).unwrap();
    s.game.wake(id,now+1);
    let src=c.sources.values().flatten().find(|x|x.qty.parse::<i128>().unwrap()>4).unwrap();
    s.game.post(c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,
        to:Some((house.into(),Some(site.clone())))}]).unwrap();
    s.game.verify_invariants(c).unwrap();

    let order=|g:&Game|c.places.keys().map(|p|g.ledger().ground_at(p).map(|(k,l)|(l.owner.clone(),k.clone())).collect::<Vec<_>>()).collect::<Vec<_>>();
    let before=order(&s.game);
    assert!(before.iter().all(|row|row.is_sorted()));
    let here:Vec<_>=s.game.ledger().ground_at(&site).map(|(_,l)|l.owner.as_str()).collect();
    assert_eq!(here[0],house);
    assert!(here.iter().any(|o|*o!=house),"需要与别户的货同处一地");
    let bytes=s.encode(&s.game,0).unwrap();
    let mut loaded=s.restore(&bytes).unwrap();
    assert_ne!(loaded.ledger().owner(house),s.game.ledger().owner(house),"户号须真的重发过");
    assert_eq!(order(&loaded),before);
    assert_eq!(s.game.step(c,c.day)["result"],"ok");
    assert_eq!(loaded.step(c,c.day)["result"],"ok");
    assert_eq!(order(&loaded),order(&s.game));
    assert!(s.encode(&s.game,0).unwrap()==s.encode(&loaded,0).unwrap());
}

#[test]
fn invalid_newcomers_are_refused_without_touching_the_world(){
    let mut s=session("refuse");
    let c=&s.data;
    let like=host(c);
    s.game.resident_start(c,[like.clone()].into()).unwrap();
    s.controls=[like.clone()].into();
    let now=s.game.minute;
    let id="npc_c_new";
    let before=serde_json::to_vec(&s.game).unwrap();
    let house=c.residents[&like].body.household[0].clone();
    let owner=c.inventory.iter().map(|l|&l.owner).find(|o|s.game.actors().find(o).is_none()).unwrap();
    let make=|name:&str|autonomous(spec(c,name,&like,json!([house]),json!([])),now);
    let mut bad:Vec<(&str,ActorSpec)>=vec![("duplicate",make(&like)),("nameless",make("")),
        ("someone's account",make(owner)),("a household",make(&house)),("author visitor",make(c.visitors.keys().next().unwrap()))];
    type Edit=fn(&mut Actor);
    let edits:[(&str,Edit);13]=[
        ("mass",|a|a.body.mass=0),("capacity",|a|a.body.capacity=0),("stomach",|a|a.body.stomach=-1),
        ("speed",|a|a.body.speed=0),("species",|a|a.body.species="species_none".into()),
        ("no needs",|a|a.body.needs.clear()),("severity",|a|a.body.needs[0].severity=crate::body::UNIT+1),
        ("reserve",|a|a.body.needs[0].reserve=0),("overflow cycle",|a|{let own=a.body.needs[0].id.clone();a.body.needs[0].overflow=Some(own);}),
        ("borrowed growth",|a|a.body.profile=Some(0)),("buffer",|a|a.recall.buffer=Some(-1)),
        ("future",|a|a.autonomous=Some(i64::MAX)),("calendar",|a|a.calendar=Some("calendar_none".into())),
    ];
    for (why,edit) in edits{
        let mut one=make(id);
        edit(&mut one.actor);
        bad.push((why,one));
    }
    for (why,one) in bad{
        assert!(s.game.instantiate(c,one).is_err(),"accepted {why}");
        assert!(serde_json::to_vec(&s.game).unwrap()==before,"{why} changed the world");
        s.game.verify_invariants(c).unwrap();
    }
    // 同一份履历没有改坏时可以建人，同名再来一次被拒。
    s.game.instantiate(c,make(id)).unwrap();
    assert!(s.game.instantiate(c,make(id)).is_err());
    s.game.verify_invariants(c).unwrap();

    // 存档里的编号、身体和自主时刻被改过，都不能读回。
    let state=json!(s.game);
    assert!(s.checked_state(serde_json::from_value(state.clone()).unwrap()).is_ok());
    let slot=state["actors"][id]["person_slot"].as_u64().unwrap();
    for (path,value) in [("person_slot",json!(slot+1)),("person_slot",json!(0)),("person_slot",Value::Null),("origin_houses",json!([])),
        ("body/mass",json!(0)),("body/profile",json!(0)),("autonomous",json!(now+1)),("recall/buffer",json!(-1))]{
        let mut forged=state.clone();
        let actor=&mut forged["actors"][id];
        if path=="body/profile"{actor["body"]["profile"]=value.clone();}
        else{*actor.pointer_mut(&format!("/{path}")).unwrap()=value.clone();}
        assert!(s.checked_state(serde_json::from_value(forged).unwrap()).is_err(),"accepted {path}={value}");
    }
    // 居民不得和新来的人对调编号，也不得自报没有过的户。
    let mut forged=state.clone();
    forged["actors"][id]["person_slot"]=state["actors"][&like]["person_slot"].clone();
    forged["actors"][&like]["person_slot"]=json!(slot);
    assert!(s.checked_state(serde_json::from_value(forged).unwrap()).is_err());
    let mut forged=state.clone();
    forged["actors"][&like]["origin_houses"].as_array_mut().unwrap().push(json!("household_forged"));
    assert!(s.checked_state(serde_json::from_value(forged).unwrap()).is_err());
}

#[test]
fn person_slot_preserved_across_v2_save_load(){
    let mut s=session("slot");
    let like=host(&s.data);
    s.configure(&json!({"seats":[like]})).unwrap();
    assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
    let opened=s.game.names().to_vec();
    // 姓名排在所有人之前。按姓名或到达时刻重排，全县编号都会后移一位。
    let id="npc_a_first";
    assert!(opened.iter().all(|n|id<n.as_str()));
    let now=s.game.minute;
    let home=json!(s.data.residents[&like].body.household.to_vec());
    let slot=s.game.instantiate(&s.data,autonomous(spec(&s.data,id,&like,home,json!([])),now)).unwrap();
    s.game.wake(id,now+1);
    assert_eq!(slot.0,opened.len());
    assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
    // 每人记得的亲属，连同编号和它指的是谁。
    let kin=|g:&Game|g.actors().ids().map(|i|g.actors()[i].recall.kin.iter()
        .map(|k|(k.id,g.actors().name(k.id).to_owned())).collect::<Vec<_>>()).collect::<Vec<_>>();
    let before=kin(&s.game);
    assert!(before.iter().flatten().any(|(i,_)|i.0>0),"no kin remembered yet");
    let op=|op:&str|json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}});
    assert_eq!(s.dispatch("act",op("save")).unwrap()["result"],"ok");
    let names=s.game.names().to_vec();
    assert_eq!(s.dispatch("act",op("load")).unwrap()["result"],"ok");
    assert_eq!(s.game.names().to_vec(),names);
    assert_eq!(names[..opened.len()],opened);
    assert_eq!(s.game.actors().id(id),slot);
    assert_eq!(kin(&s.game),before);
    // 存档里逐人写着编号和稳定身份。
    let raw=s.game.blocks(&s.data).unwrap();
    let dict=save::Decoder::dictionary(&raw).unwrap();
    #[derive(serde::Deserialize)]
    struct Row{person_slot:usize,actor_key:String,id:String}
    // 只取人物行，别的字段略过。
    #[derive(serde::Deserialize)]
    struct Part{actors:Vec<Row>}
    let mut rows:Vec<Row>=(0..s.data.shard_map.len()).flat_map(|k|
        save::Decoder::new(&raw,&dict).block::<Part>(&format!("sigma_{k}")).unwrap().actors).collect();
    assert_eq!(rows.len(),names.len());
    rows.sort_by_key(|r|r.person_slot);
    assert!(rows.iter().map(|r|(r.person_slot,&r.id)).eq(names.iter().enumerate()));
    assert!(rows.iter().all(|r|r.actor_key==r.id));
}
