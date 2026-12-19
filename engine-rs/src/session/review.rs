//! 退修的真实世界回归。接单样本由冻结 JS workStep 从开局候选中选出。
use super::*;
use crate::{game::Action,data::Direction,view::Selection};
use std::path::Path;

fn session()->Session {
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("county-review-{}",std::process::id()))).unwrap()
}
fn order()->Value {
    serde_json::from_slice(&fs::read("target/day0/order.json").expect("run offline/order.mjs")).unwrap()
}
fn start(s:&mut Session,ids:&[&str]){
    s.configure(&json!({"seats":ids})).unwrap();
}
fn view(s:&mut Session,id:&str)->Value{
    s.dispatch("snapshot",json!({"seat":id,"route":"menu","body":{"payload":"ui","command":"view"}})).unwrap()
}
fn op(c:&County,name:&str)->String{
    c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]==name)).unwrap().clone()
}
fn go(s:&mut Session,id:&str,place:&str){
    let a=&s.game.actors[id];
    let (dt,landing)=s.data.walk(&a.site,&a.pos,place,s.game.minute,s.game.ledger.speed(&s.data,id,&a.body)).unwrap();
    let end=s.game.minute+dt.max(1);
    s.game.begin(&s.data,id,Action::Walk{place:place.into(),landing},end).unwrap();
    s.game.advance(&s.data,end,Some(id)).unwrap();
    assert_eq!(s.game.actors[id].site,place);
}
fn stow(s:&mut Session,id:&str,direction:Direction,owner:&str,key:&str,qty:i64){
    let action=Action::Stow{direction,owner:owner.into(),key:key.into(),qty,to:None};
    let end=s.game.minute+s.data.parameters.stow_minutes;
    s.game.begin(&s.data,id,action,end).unwrap();
    s.game.advance(&s.data,end,Some(id)).unwrap();
}

#[test]
fn ordinary_seats_and_bounded_direct_resume(){
    let mut s=session();
    let sample=order();
    let a=sample["buyer"].as_str().unwrap();
    let b=sample["seller"].as_str().unwrap();
    assert!(s.configure(&json!({"seats":[a,a]})).is_err());
    assert!(s.configure(&json!({"seats":[""]})).is_err());
    start(&mut s,&[a,b]);
    let unseated=s.data.residents.keys().find(|k|k.as_str()!=a&&k.as_str()!=b).unwrap().clone();
    assert_eq!(view(&mut s,&unseated)["code"],"E-DISPLAY-SUBJECT");
    assert_eq!(s.game.actors.ids().count(),s.data.residents.len());
    let sleep=op(&s.data,"sleep");
    let wait=op(&s.data,"time");
    let call=|id:&str,body:Value|json!({"seat":id,"route":"menu","body":body});
    for id in [a,b]{
        assert_eq!(view(&mut s,id)["self"]["subject"],id);
        let reply=s.dispatch("act",call(id,json!({"payload":"act","act":wait,"numbers":{"minutes":1}}))).unwrap();
        assert_eq!(reply["result"],"ok","{reply}");
        assert!(s.game.actors[id].autonomous.is_none()&&s.game.actors[id].wake.is_none());
    }
    // 窗口滚动后，旧输入已不在场。拿走开局菜单也不影响读档。
    for _ in 0..=s.data.day {
        let reply=s.game.step(&s.data,1);
        assert_eq!(reply["result"],"ok");
    }
    assert!(s.game.offset>0);
    assert_eq!(s.game.inputs.len(),s.data.day as usize+1);
    let seq=s.game.seq();
    let packed=s.encode(&s.game,0).unwrap();
    let previous=s.game.step(&s.data,1);
    let next=s.encode(&s.game,0).unwrap();
    s.d.initial.opening.clear();
    s.game=s.restore(&packed).unwrap();
    assert_eq!(s.game.seq(),seq);
    assert_eq!(s.game.step(&s.data,1),previous);
    assert_eq!(s.encode(&s.game,0).unwrap(),next);
    let stale=s.dispatch("act",call(a,json!({"payload":"act","act":sleep,"stateSeq":seq}))).unwrap();
    assert_eq!(stale["code"],"E-ACT-STALE");
    s.game.seats.remove(b);
    assert!(matches!(s.restore(&s.encode(&s.game,0).unwrap()),Err(CORRUPT)));
    println!("SEATS {a} {b}, no replay seq={seq} bytes={} verified",packed.len());
}

#[test]
fn autonomous_order_runs_to_manufacturing(){
    let mut s=session();
    let ex=order();
    let buyer=ex["buyer"].as_str().unwrap();
    let seller=ex["seller"].as_str().unwrap();
    let want=ex["want"].as_str().unwrap();
    let recipe=ex["recipe"].as_str().unwrap();
    start(&mut s,&[buyer]);
    let post=op(&s.data,"offer.post");
    let menu=view(&mut s,buyer);
    let row=menu["menu"].as_array().unwrap().iter().find(|r|r["act"]==post).unwrap();
    let index=|slot:&str,val:&Value|row["slots"][slot].as_array().unwrap().iter().position(|x|x==val).unwrap();
    let result=s.dispatch("act",json!({"seat":buyer,"route":"menu","body":{"payload":"act","act":post,
        "slots":{"goods":index("goods",&ex["coin"]),"want":index("want",&ex["want"])},
        "numbers":{"qty":ex["qty"],"wantQty":1,"minutes":s.data.day}}})).unwrap();
    assert_eq!(result["result"],"ok","{result}");
    let before=s.game.ledger.opening_totals(&s.data).unwrap();
    let until=s.game.minute+s.data.day;
    let mut picked=false;
    let mut made=false;
    while s.game.minute<until{
        let actor=&s.game.actors[seller];
        let at=actor.activity.as_ref().map(|x|x.due).or(actor.wake).unwrap_or(until);
        let r=s.game.step(&s.data,(at.min(until)-s.game.minute).max(1));
        assert_eq!(r["result"],"ok","{r}");
        let actor=&s.game.actors[seller];
        if let Some(job)=actor.recall.job{
            assert_eq!(s.data.products.name(job.want),want);
            if let Some(x)=&actor.activity{
                println!("ORDER {seller} at {} {} due {}",s.game.minute,json!(x.action),x.due);
                match &x.action{
                    Action::Stow{direction:Direction::Pick,qty,..}=>{
                        assert_eq!(ex["pick"],*qty);
                        picked=true;
                    }
                    Action::Craft{recipe:key,..}=>{
                        assert_eq!(key,recipe);
                        let end=x.due;
                        let r=s.game.step(&s.data,end-s.game.minute);
                        assert_eq!(r["result"],"ok","{r}");
                        made=true;
                        break;
                    }
                    _=>{}
                }
            }
        }
    }
    assert!(picked&&made,"sample {ex}");
    assert!(s.game.ledger.production.get(want).is_some_and(|v|*v>0));
    assert_eq!(s.game.ledger.opening_totals(&s.data).unwrap(),before);
    println!("ORDER made {} {} for {} (settlement at {})",want,s.game.ledger.production[want],buyer,s.game.minute);
}

#[test]
fn craft_input_eaten_while_working_and_menu_fault_recovery(){
    let mut s=session();
    let sample=order();
    let maker=sample["seller"].as_str().unwrap();
    let peer=sample["buyer"].as_str().unwrap();
    let recipe=sample["recipe"].as_str().unwrap();
    start(&mut s,&[maker,peer]);
    let before=s.game.ledger.opening_totals(&s.data).unwrap();
    let home=&s.game.actors[maker].site;
    let r=&s.data.recipes[recipe];
    let place=s.data.places.iter().find(|(_,p)|p.town==s.data.places[home].town&&p.anchor.is_some()&&p.landmark&&
        r.inputs.iter().filter(|g|g.iter().all(|o|!o.consumed)).all(|g|g.iter().any(|o|o.items.iter().any(|x|p.tools.contains(x))))).unwrap().0.clone();
    let ingredient=r.inputs.iter().flatten().find(|x|x.consumed).unwrap();
    let (key,lot)=s.game.ledger.reachable(maker,&s.game.actors[maker].body,home,Some(home)).into_iter()
        .find(|(_,l)|l.place.is_some()&&s.data.items.get(&l.resource).is_some_and(|it|ingredient.items.contains(&it.item))).unwrap();
    let (owner,key,resource,qty)=(lot.owner.clone(),key.clone(),lot.resource.clone(),ingredient.qty);
    stow(&mut s,maker,Direction::Pick,&owner,&key,qty);
    go(&mut s,maker,&place);
    go(&mut s,peer,&place);
    let key=s.game.payment(maker,&resource,qty).unwrap();
    stow(&mut s,maker,Direction::Put,maker,&key,qty);
    let v=view(&mut s,maker);
    assert_eq!(v["result"],"ok");
    let bands=std::mem::take(&mut s.data.learning.bands);
    let fault=view(&mut s,maker);
    assert_eq!(fault,json!({"result":"error","code":"E-EFF-RX"}));
    s.data.learning.bands=bands;
    assert_eq!(view(&mut s,maker),v);
    let ingest=op(&s.data,"ingest");
    let menu=s.game.menu(&s.data,&[],Some(peer));
    let slot=menu.keys[&ingest].iter().position(|(owner,key)|owner==maker&&s.game.ledger.goods[owner][key].resource==resource).unwrap();
    let choice=menu.choose(&ingest,&json!({"slots":{"goods":slot},"numbers":{"qty":1}})).unwrap();
    let (eat,dt)=s.game.prepare(&s.data,peer,s.data.primitive(&ingest).unwrap(),&choice).unwrap();
    let duration=s.game.craft_plan(&s.data,maker,recipe,1,s.game.minute,None).unwrap().minutes;
    assert!(dt<duration);
    s.game.begin(&s.data,peer,eat,s.game.minute+dt).unwrap();
    let act=op(&s.data,"craft");
    let reply=s.dispatch("act",json!({"seat":maker,"route":"menu","body":{"payload":"act","act":act,
        "targets":{"recipe":recipe},"numbers":{"batches":1}}})).unwrap();
    assert_eq!(reply["result"],"rejected","{reply}");
    assert_eq!(reply["code"],"E-ACT-PRECONDITION");
    assert_eq!(reply["facts"]["reason"],"why_missing_input");
    assert_eq!(reply["advancedMinutes"],duration);
    let left=s.game.ledger.ground_at(&place).filter(|(_,l)|l.owner==maker&&l.resource==resource).map(|(_,l)|l.qty).sum::<i128>();
    assert_eq!(left,qty as i128-1);
    assert_eq!(s.game.ledger.opening_totals(&s.data).unwrap(),before);
    println!("CRAFT-LOSS {maker} {peer} remaining={left} {reply}, MENU-FAULT {fault}");
}

#[test]
fn no_home_local_work_and_full_load_refusal(){
    let mut s=session();
    let sample=order();
    let id=sample["seller"].as_str().unwrap();
    let visitor=sample["buyer"].as_str().unwrap();
    start(&mut s,&[visitor]);
    let actor=s.game.actors.get_mut(id).unwrap();
    actor.home=None;
    let here=actor.site.clone();
    let legal=s.data.places[&here].town.clone().unwrap();
    assert_eq!(s.data.places[actor.work_at(&s.data)].town.as_ref(),Some(&legal));
    s.game.wake(id,s.game.minute+1);
    let result=s.game.step(&s.data,1);
    assert_eq!(result["result"],"ok","{result}");
    assert!(s.game.actors[id].home.is_none());
    assert!(s.game.actors[id].wake.is_some()||s.game.actors[id].activity.is_some());
    let c=&s.data;
    let a=&s.game.actors[visitor];
    let (point,source)=c.sources.iter().find_map(|(point,rows)|{
        let p=&c.places[point];
        if p.targets.is_empty()||c.geo.nearby[c.geo.by_name[point].0].len()!=1||!p.points.contains(point)||rows.len()!=1||
            c.walk(&a.site,&a.pos,point,s.game.minute,a.body.speed).is_err(){return None;}
        let row=&rows[0];
        if row.vessel||row.qty.parse::<i128>().ok()?<=s.game.limit(c,visitor,row).ok()?{return None;}
        Some((point.clone(),row.clone()))
    }).expect("reachable stocked solid source");
    go(&mut s,visitor,&point);
    let c=&s.data;
    let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&source.kind)).unwrap().0;
    let mut selection=Selection::default();
    selection.targets.insert("point".into(),point.clone());
    selection.targets.insert("stock".into(),source.stock.clone());
    selection.targets.insert("method".into(),method.clone());
    let take=op(c,"take");
    let cap=c.parameters.max[c.actions[&take]["class"].as_str().unwrap()];
    selection.numbers.insert("minutes".into(),cap);
    let (work,dt)=s.game.prepare(c,visitor,c.primitive(&take).unwrap(),&selection).unwrap();
    let end=s.game.minute+dt;
    s.game.begin(c,visitor,work,end).unwrap();
    s.game.advance(c,end,Some(visitor)).unwrap();
    assert!(s.game.ledger.reserves[&source.unit][&source.stock]>0);
    assert_eq!(s.game.limit(c,visitor,&source),Err("why_too_heavy"));
    let menu=s.game.menu(c,&[],Some(visitor));
    assert_eq!(menu.causes[&take],"why_too_heavy");
    let reply=s.game.act(c,&[],&json!({"payload":"act","act":take}));
    assert_eq!(reply["code"],"E-ACT-PRECONDITION");
    assert_eq!(reply["facts"]["reason"],"why_too_heavy");
    println!("HOMELESS {id} {here} {legal}, FULL-LOAD {point} {reply}");
}
