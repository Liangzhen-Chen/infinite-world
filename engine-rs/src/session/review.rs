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
    assert_eq!(fault,json!({"result":"error","code":"E-ENGINE-FAULT","stateSeq":v["stateSeq"]}));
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
    // 同一现场交给网页单席位复验。另一位恢复原本的自主资格，保留他已经开始的进食。
    let mut web=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    web.seats.remove(peer);
    let actor=web.actors.get_mut(peer).unwrap();
    actor.autonomous=Some(s.data.residents[peer].since);
    actor.body.holdings.retain(|h|h["kind"]!=s.data.parameters.seat);
    fs::write("target/craft-before.json",s.encode(&web,0).unwrap()).unwrap();
    fs::write("target/craft-zero.json",s.encode(&web,1).unwrap()).unwrap();
    fs::write("target/craft-case.json",json!({"maker":maker,"dt":dt,"duration":duration,
        "recipe":recipe,"act":act,"start":s.game.minute}).to_string()).unwrap();
    // 同样的原料变动对居民也生效，读档重建依赖，无需等到原定完工时刻。
    let mut resident=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    resident.seats.remove(maker);
    let actor=resident.actors.get_mut(maker).unwrap();
    actor.autonomous=Some(s.data.residents[maker].since);
    actor.body.holdings.retain(|h|h["kind"]!=s.data.parameters.seat);
    let skill=resident.craft_plan(&s.data,maker,recipe,1,resident.minute,None).unwrap().skill;
    resident.begin(&s.data,maker,Action::Craft{recipe:recipe.into(),batches:1,skill},resident.minute+duration).unwrap();
    let mut resident=s.checked_state(serde_json::from_str(&serde_json::to_string(&resident).unwrap()).unwrap()).unwrap();
    let end=resident.minute+dt;
    resident.advance(&s.data,end,None).unwrap();
    assert!(resident.actors[maker].activity.is_none());
    assert_eq!(resident.actors[maker].wake,Some(end+1));
    assert_eq!(resident.metrics.craft_interrupted,1);
    assert!(resident.events.iter().any(|e|e["actor"]==maker&&e["code"]=="E-ACT-PRECONDITION"&&e["reason"]=="why_missing_input"));
    assert_eq!(resident.ledger.opening_totals(&s.data).unwrap(),before);
    let reply=s.dispatch("act",json!({"seat":maker,"route":"menu","body":{"payload":"act","act":act,
        "targets":{"recipe":recipe},"numbers":{"batches":1}}})).unwrap();
    assert_eq!(reply["result"],"rejected","{reply}");
    assert_eq!(reply["code"],"E-ACT-CRAFT-INPUT");
    assert_eq!(reply["facts"],json!({"batches":0,"asked":1,"failed":0,"reason":"why_missing_input"}));
    assert_eq!(reply["facts"]["reason"],"why_missing_input");
    assert_eq!(reply["advancedMinutes"],dt);
    assert_eq!(s.game.minute,end);
    assert_eq!(s.game.metrics.craft_interrupted,1);
    assert!(s.game.actors[maker].activity.is_none() && s.game.actors[peer].activity.is_none());
    let left=s.game.ledger.ground_at(&place).filter(|(_,l)|l.owner==maker&&l.resource==resource).map(|(_,l)|l.qty).sum::<i128>();
    assert_eq!(left,qty as i128-1);
    assert_eq!(s.game.ledger.opening_totals(&s.data).unwrap(),before);
    println!("CRAFT-LOSS {maker} {peer} remaining={left} {reply}, MENU-FAULT {fault}");
}

#[test]
fn shared_input_loss_pays_finished_batches_for_both_controls(){
    let mut s=session();
    let sample=order();
    let maker=sample["seller"].as_str().unwrap();
    let peer=sample["buyer"].as_str().unwrap();
    let recipe=sample["recipe"].as_str().unwrap();
    start(&mut s,&[maker,peer]);
    let c=&s.data;
    let r=&c.recipes[recipe];
    let home=&s.game.actors[maker].site;
    let place=c.places.iter().find(|(_,p)|p.town==c.places[home].town&&p.anchor.is_some()&&p.landmark&&
        r.inputs.iter().filter(|g|g.iter().all(|o|!o.consumed)).all(|g|g.iter().any(|o|o.items.iter().any(|x|p.tools.contains(x))))).unwrap().0.clone();
    let input=r.inputs.iter().flatten().find(|o|o.consumed).unwrap();
    let each=input.qty;
    let asked=3;
    let total=each*asked;
    let (key,lot)=s.game.ledger.reachable(maker,&s.game.actors[maker].body,home,Some(home)).into_iter()
        .find(|(_,l)|l.place.is_some()&&l.loose&&l.qty>=i128::from(total)&&
            c.items.get(&l.resource).is_some_and(|it|input.items.contains(&it.item))).expect("同户须有三批料");
    let (owner,key,resource)=(lot.owner.clone(),key.clone(),lot.resource.clone());
    stow(&mut s,maker,Direction::Pick,&owner,&key,total);
    go(&mut s,maker,&place);
    go(&mut s,peer,&place);
    let key=s.game.payment(maker,&resource,total).unwrap();
    stow(&mut s,maker,Direction::Put,maker,&key,total);
    let c=&s.data;
    let key=s.game.ledger.ground_at(&place).find(|(_,l)|l.owner==maker&&l.resource==resource&&l.qty==i128::from(total)).unwrap().0.clone();
    // 开局新手一次做三批超过工时上限。仅为前置技能逐批应用正式练习曲线。
    let at=s.game.minute;
    for _ in 0..1024{
        match s.game.craft_plan(c,maker,recipe,asked,at,None){
            Ok(_)=>break,
            Err("why_too_long")=>{
                let actor=s.game.actors.get_mut(maker).unwrap();
                let (skill,record)=actor.body.practice(c,recipe,1,at).unwrap();
                actor.body.skills.insert(skill,record);
                *actor.skill_day.get_mut()=None;
            }
            Err(reason)=>panic!("练习前置失败 {reason}"),
        }
    }
    let rule=&c.recipes[recipe];
    let act=op(c,"craft");
    let plan=s.game.craft_plan(c,maker,recipe,asked,at,None).expect("逐批练习后必须有合法三批计划");
    let duration=plan.minutes;
    assert!(duration<=c.parameters.max[c.actions[&act]["class"].as_str().unwrap()]);
    assert_eq!(plan.failure,0);
    let dt=duration*3/4;
    assert_eq!(dt*asked/duration,2);
    let take=c.parameters.stow_minutes;
    assert!(dt>take);
    let saved=s.encode(&s.game,0).unwrap();
    for resident in [false,true]{
        let mut g=s.restore(&saved).unwrap();
        let selection=g.menu(c,&[],Some(maker)).choose(&act,&json!({"targets":{"recipe":recipe},"numbers":{"batches":asked}})).unwrap();
        let (action,time)=g.prepare(c,maker,c.primitive(&act).unwrap(),&selection).unwrap();
        assert_eq!(time,duration);
        if resident{
            g.seats.remove(maker);
            let actor=g.actors.get_mut(maker).unwrap();
            actor.autonomous=Some(c.residents[maker].since);
            actor.body.holdings.retain(|h|h["kind"]!=c.parameters.seat);
        }
        let before=g.ledger.opening_totals(c).unwrap();
        let held=|g:&Game,id:&str,res:&str|g.ledger.held(id).filter(|(_,l)|l.resource==res).map(|(_,l)|l.qty).sum::<i128>();
        let outputs:Vec<_>=rule.outputs.iter().map(|o|(&o.resource,held(&g,maker,&o.resource)+2*i128::from(o.qty))).collect();
        let stock=held(&g,peer,&resource);
        assert_eq!(held(&g,maker,&resource),i128::from(total));
        let body=&g.actors[maker].body;
        let base=body.skills[&rule.skill].stored;
        let (_,expected)=body.practice(c,recipe,2,at+dt).unwrap();
        assert!(expected.stored>base);
        let watch=(!resident).then_some(maker);
        g.begin(c,maker,action,at+duration).unwrap();
        g.advance(c,at+dt-take,watch).unwrap();
        assert_eq!(g.actors[maker].activity.as_ref().unwrap().due,at+duration);
        g.begin(c,peer,Action::Stow{direction:Direction::Pick,owner:maker.into(),key:key.clone(),qty:each,to:None},at+dt).unwrap();
        let out=g.advance_outcome(c,if resident{at+dt}else{at+duration},watch);
        let event=g.events.iter().find(|x|x["actor"]==maker&&x["reason"]=="why_missing_input").unwrap();
        assert_eq!(event["facts"],json!({"asked":3,"batches":2,"failed":0,"reason":"why_missing_input"}));
        if resident{
            assert!(out.is_ok());
            assert_eq!(g.actors[maker].wake,Some(at+dt+1));
        }else{
            let crate::scheduler::Rejection(reason,facts)=out.unwrap_err();
            assert_eq!(reason,"why_missing_input");
            assert_eq!(facts,event["facts"]);
        }
        assert_eq!(g.minute,at+dt);
        assert!(g.actors[maker].activity.is_none()&&g.actors[peer].activity.is_none());
        assert!(!g.dependent.contains(&g.actors.id(maker)));
        let verify=|g:&Game|{
            assert_eq!(held(g,peer,&resource),stock+i128::from(each));
            assert_eq!(held(g,maker,&resource),0);
            for &(name,qty) in &outputs{assert_eq!(held(g,maker,name),qty);}
            assert_eq!(g.actors[maker].body.skills[&rule.skill].stored,expected.stored);
            assert_eq!(g.ledger.opening_totals(c).unwrap(),before);
            assert_eq!(g.metrics.craft_interrupted,1);
        };
        verify(&g);
        println!("CRAFT-PARTIAL {maker} autonomous={resident} duration={duration} dt={dt} skill={base}->{} {event}",expected.stored);
        // 原到期记录仍在调度桶内。等过旧到期点，不能再结一次或提前结束新活动。
        g.begin(c,maker,Action::Wait,at+duration+1).unwrap();
        g.advance(c,at+duration,None).unwrap();
        assert_eq!(g.actors[maker].activity.as_ref().unwrap().due,at+duration+1);
        verify(&g);
    }
    tool_loss(&mut s,&sample,&place,&resource,each,duration);
}

// 隔离副本把现场一件固定设施改成同一实物的可搬批次。网页也使用这份副本，
// 不让读档时的固定设施重新出现。原始 Day-0、世界表和宿主均不改动。
fn mobile_fixture(s:&mut Session,place:&str,tool:&str){
    let k=s.data.geo.by_name[place].0;
    let tools=&mut s.data.places.get_mut(place).unwrap().tools;
    let index=tools.iter().position(|x|x==tool).unwrap();
    tools.remove(index);
    s.data.geo.tools[k]=tools.clone();
    s.data.geo.equipped[k]=!tools.is_empty();
    let mut opening:Value=serde_json::from_slice(&fs::read("target/day0/state.json").unwrap()).unwrap();
    let fixed=opening["county"]["places"][place]["tools"].as_array_mut().unwrap();
    assert_eq!(fixed.remove(index),tool);
    assert_eq!(json!(fixed),json!(tools));
    let bytes=serde_json::to_vec(&opening).unwrap();
    let mut manifest:Value=serde_json::from_slice(&fs::read("target/day0/manifest.json").unwrap()).unwrap();
    s.d.manifest.state_digest=digest(&bytes);
    manifest["stateDigest"]=json!(s.d.manifest.state_digest);
    fs::create_dir_all("target/craft-site").unwrap();
    fs::write("target/craft-site/state.json",bytes).unwrap();
    fs::write("target/craft-site/manifest.json",manifest.to_string()).unwrap();
}

fn web_case(s:&Session,g:&Game,peer:&str,tag:&str,dt:i64){
    let mut web=s.restore(&s.encode(g,1).unwrap()).unwrap();
    web.seats.remove(peer);
    let actor=web.actors.get_mut(peer).unwrap();
    actor.autonomous=Some(s.data.residents[peer].since);
    actor.body.holdings.retain(|h|h["kind"]!=s.data.parameters.seat);
    assert_eq!(actor.activity.as_ref().unwrap().due,web.minute+dt);
    fs::write(format!("target/craft-{tag}.json"),s.encode(&web,1).unwrap()).unwrap();
    fs::write(format!("target/craft-{tag}-time.json"),json!({"at":web.minute,"dt":dt}).to_string()).unwrap();
}

fn tool_loss(s:&mut Session,sample:&Value,place:&str,resource:&str,each:i64,duration:i64){
    use crate::ledger::{Leg,Source};
    let maker=sample["seller"].as_str().unwrap();
    let peer=sample["buyer"].as_str().unwrap();
    let recipe=sample["recipe"].as_str().unwrap();
    let at=s.game.minute;
    let c=&s.data;
    let plan=s.game.craft_plan(c,maker,recipe,3,at,None).unwrap();
    let craft=Action::Craft{recipe:recipe.into(),batches:3,skill:plan.skill};
    let tool=c.recipes[recipe].inputs.iter().flatten().filter(|o|!o.consumed&&o.qty==1)
        .flat_map(|o|&o.items).find(|x|c.places[place].tools.contains(x)).unwrap().clone();
    let res=c.products.name(c.products.physical[&tool]).to_owned();
    assert_eq!(c.items[&res].item,tool);
    let count=|c:&County,g:&Game|{
        let fixed=c.places.values().flat_map(|p|&p.tools).filter(|x|*x==&tool).count();
        let movable=g.ledger.goods.values().flat_map(|row|row.values()).filter(|l|l.resource==res).map(|l|l.qty).sum::<i128>();
        fixed as i128+movable
    };
    let total=count(c,&s.game);
    // 固定设施正常开工到期，不依赖可拾取批次。
    let mut normal=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    normal.begin(c,maker,craft.clone(),at+duration).unwrap();
    assert_eq!(normal.advance(c,at+duration,Some(maker)).unwrap()["batches"],3);
    assert_eq!(count(c,&normal),total);
    mobile_fixture(s,place,&tool);
    let c=&s.data;
    assert_eq!(count(c,&s.game),total-1);
    assert_eq!(s.game.craft_plan(c,maker,recipe,3,at,None).err(),Some("why_missing_tool"));
    assert_eq!(s.game.begin(c,maker,craft.clone(),at+duration),Err("why_missing_tool"));
    assert!(s.game.actors[maker].activity.is_none()&&!s.game.dependent.contains(&s.game.actors.id(maker)));
    s.game.ledger.post(c,&[Leg{from:Source::Craft,resource:res.clone(),qty:1,to:Some((maker.into(),Some(place.into())))}]).unwrap();
    assert_eq!(count(c,&s.game),total);
    let key=s.game.ledger.ground_at(place).find(|(_,l)|l.owner==maker&&l.resource==res&&l.qty==1).unwrap().0.clone();
    let pick=Action::Stow{direction:Direction::Pick,owner:maker.into(),key:key.clone(),qty:1,to:None};
    let saved=s.encode(&s.game,0).unwrap();
    let mut web=s.restore(&saved).unwrap();
    let take=c.parameters.stow_minutes;
    web.begin(c,peer,pick.clone(),at+take).unwrap();
    web_case(s,&web,peer,"tool",take);
    let rule=&c.recipes[recipe];
    let held=|g:&Game,id:&str,res:&str|g.ledger.held(id).filter(|(_,l)|l.resource==res).map(|(_,l)|l.qty).sum::<i128>();
    for resident in [false,true]{
        for (dt,done) in [(duration/4,0),(duration*3/4,2)]{
            let mut g=s.restore(&saved).unwrap();
            assert_eq!(dt*3/duration,done);
            let plan=g.craft_plan(c,maker,recipe,3,at,None).unwrap();
            assert_eq!(plan.minutes,duration);
            assert_eq!(plan.failure,0);
            if resident{
                g.seats.remove(maker);
                let actor=g.actors.get_mut(maker).unwrap();
                actor.autonomous=Some(c.residents[maker].since);
                actor.body.holdings.retain(|h|h["kind"]!=c.parameters.seat);
            }
            let before=g.ledger.opening_totals(c).unwrap();
            let outputs:Vec<_>=rule.outputs.iter().map(|o|(&o.resource,held(&g,maker,&o.resource)+i128::from(done*o.qty))).collect();
            let body=&g.actors[maker].body;
            let base=body.skills[&rule.skill].stored;
            let expected=if done==0{base}else{body.practice(c,recipe,done,at+dt).unwrap().1.stored};
            assert_eq!(expected>base,done>0);
            assert_eq!(held(&g,maker,resource),i128::from(3*each));
            assert_eq!(held(&g,peer,&res),0);
            let watch=(!resident).then_some(maker);
            g.begin(c,maker,craft.clone(),at+duration).unwrap();
            g.advance(c,at+dt-take,watch).unwrap();
            let mut g=s.checked_state(serde_json::from_str(&serde_json::to_string(&g).unwrap()).unwrap()).unwrap();
            assert_eq!(g.actors[maker].activity.as_ref().unwrap().due,at+duration);
            g.begin(c,peer,pick.clone(),at+dt).unwrap();
            let out=g.advance_outcome(c,if resident{at+dt}else{at+duration},watch);
            assert_eq!(g.minute,at+dt);
            let event=g.events.iter().find(|x|x["actor"]==maker&&x["reason"]=="why_missing_tool").unwrap();
            assert_eq!(event["code"],"E-ACT-PRECONDITION");
            assert_eq!(event["facts"],json!({"asked":3,"batches":done,"failed":0,"reason":"why_missing_tool"}));
            if resident{
                assert!(out.is_ok());
                assert_eq!(g.actors[maker].wake,Some(at+dt+1));
            }else{
                let crate::scheduler::Rejection(reason,facts)=out.unwrap_err();
                assert_eq!(reason,"why_missing_tool");
                assert_eq!(facts,event["facts"]);
            }
            assert!(g.actors[maker].activity.is_none()&&g.actors[peer].activity.is_none());
            assert!(!g.dependent.contains(&g.actors.id(maker)));
            assert_eq!(g.craft_plan(c,maker,recipe,1,g.minute,None).err(),Some("why_missing_tool"));
            let verify=|g:&Game|{
                assert_eq!(held(g,maker,resource),i128::from((3-done)*each));
                assert_eq!(held(g,maker,&res),0);
                assert_eq!(held(g,peer,&res),1);
                assert!(g.ledger.held(peer).any(|(_,l)|l.resource==res&&l.qty==1&&l.place.is_none()));
                assert_eq!(count(c,g),total);
                for &(name,qty) in &outputs{assert_eq!(held(g,maker,name),qty);}
                assert_eq!(g.actors[maker].body.skills[&rule.skill].stored,expected);
                assert_eq!(g.ledger.opening_totals(c).unwrap(),before);
                assert_eq!(g.metrics.craft_interrupted,1);
            };
            verify(&g);
            println!("CRAFT-TOOL {maker} autonomous={resident} duration={duration} dt={dt} skill={base}->{expected} tool={res} {event}");
            g.begin(c,maker,Action::Wait,at+duration+1).unwrap();
            g.advance(c,at+duration,None).unwrap();
            assert_eq!(g.actors[maker].activity.as_ref().unwrap().due,at+duration+1);
            verify(&g);
        }
    }
    competing_batches(s,maker,peer,recipe,resource,each,&key,duration);
}

// 浏览器逐次提交，一个请求会同步走到停手。让同户另一人先开工两批，
// 两人用同一份户存，先做完的两批消耗原料，另一人此时只做完了三批中的两批。
fn competing_batches(s:&mut Session,maker:&str,peer:&str,recipe:&str,resource:&str,each:i64,key:&str,duration:i64){
    let home=s.game.actors[maker].home.clone().unwrap();
    let kitchen=s.game.actors[peer].site.clone();
    assert_ne!(home,kitchen);
    assert_eq!(s.game.actors[peer].home.as_ref(),Some(&home));
    let house=s.game.actors[maker].body.household.iter().find(|h|s.game.actors[peer].body.household.contains(h)).unwrap().clone();
    let tool=s.game.ledger.goods[maker][key].resource.clone();
    let raw=s.game.ledger.held(maker).find(|(_,l)|l.resource==resource&&l.place.is_some()).unwrap().0.clone();
    stow(s,maker,Direction::Pick,maker,key,1);
    stow(s,maker,Direction::Pick,maker,&raw,each*3);
    go(s,maker,&home);
    go(s,peer,&home);
    for (res,n) in [(tool.as_str(),1),(resource,each*3)]{
        let key=s.game.payment(maker,res,n).unwrap();
        let action=Action::Stow{direction:Direction::Put,owner:maker.into(),key,qty:n,to:Some(house.clone())};
        let end=s.game.minute+s.data.parameters.stow_minutes;
        s.game.begin(&s.data,maker,action,end).unwrap();
        s.game.advance(&s.data,end,Some(maker)).unwrap();
    }
    // 私货也会被选作原料。按当次负重分趟运回原厨房，回家时只剩两人共用的户存。
    let before=s.game.ledger.opening_totals(&s.data).unwrap();
    let stock=|g:&Game,owner:&str,place:&str|g.ledger.held(owner)
        .filter(|(_,l)|l.resource==resource&&l.place.as_deref()==Some(place)).map(|(_,l)|l.qty).sum::<i128>();
    let origin=stock(&s.game,peer,&kitchen);
    let keep=i128::from(each*4+each/2);
    let mut moved=0;
    while stock(&s.game,&house,&home)>keep{
        let extra=stock(&s.game,&house,&home)-keep;
        let (key,lot)=s.game.ledger.held(&house).find(|(_,l)|l.resource==resource&&l.place.as_ref()==Some(&home)).unwrap();
        let key=key.clone();
        let c=&s.data;
        let a=&s.game.actors[peer];
        let n=a.motion(c,&a.body).unslowed(&c.parameters.speed,c.scale,s.game.ledger.mass(c,peer),
            c.items[resource].mass,extra.min(lot.qty));
        assert!(n>0);
        let qty=i64::try_from(n).unwrap();
        stow(s,peer,Direction::Pick,&house,&key,qty);
        go(s,peer,&kitchen);
        let key=s.game.payment(peer,resource,qty).unwrap();
        stow(s,peer,Direction::Put,peer,&key,qty);
        moved+=n;
        go(s,peer,&home);
        assert_eq!(stock(&s.game,peer,&kitchen),origin+moved);
        assert!(!s.game.ledger.carried(peer).any(|l|l.resource==resource));
    }
    let c=&s.data;
    assert!(moved>0);
    assert_eq!(s.game.ledger.opening_totals(c).unwrap(),before);
    let remaining=stock(&s.game,&house,&home);
    assert!(remaining>=i128::from(each*4)&&remaining<=keep);
    for id in [peer,maker]{
        let a=&s.game.actors[id];
        assert_eq!(a.site,home);
        let accessible=s.game.ledger.reachable(id,&a.body,&a.site,a.home.as_deref());
        assert_eq!(accessible.iter().filter(|(_,l)|l.resource==resource).map(|(_,l)|l.qty).sum::<i128>(),remaining);
    }
    let at=s.game.minute;
    let first=s.game.craft_plan(c,peer,recipe,2,at,None).unwrap();
    let used=first.legs.iter().filter(|l|matches!(&l.from,crate::ledger::Source::Lot(o,_) if o==&house)).map(|l|l.qty).sum::<i128>();
    assert_eq!(used,i128::from(each*2));
    let dt=duration*3/4;
    assert!(first.minutes>=dt);
    let end=at+first.minutes;
    s.game.begin(c,peer,Action::Craft{recipe:recipe.into(),batches:2,skill:first.skill},end).unwrap();
    s.game.advance(c,end-dt,None).unwrap();
    assert_eq!(s.game.craft_plan(c,maker,recipe,3,s.game.minute,None).unwrap().minutes,duration);
    web_case(s,&s.game,peer,"partial",dt);
    let rule=&c.recipes[recipe];
    let body=&s.game.actors[maker].body;
    let base=body.skills[&rule.skill].stored;
    let expected=body.practice(c,recipe,2,end).unwrap().1.stored;
    assert!(expected>base);
    let made=|g:&Game,res:&str|g.ledger.held(maker).filter(|(_,l)|l.resource==res).map(|(_,l)|l.qty).sum::<i128>();
    let outputs:Vec<_>=rule.outputs.iter().map(|o|(o.resource.clone(),made(&s.game,&o.resource)+2*i128::from(o.qty))).collect();
    fs::write("target/craft-expected.json",json!({"skill":rule.skill,"base":base,"expected":expected,"outputs":outputs}).to_string()).unwrap();
    let result=s.dispatch("act",json!({"seat":maker,"route":"menu","body":{"payload":"act","act":op(c,"craft"),
        "targets":{"recipe":recipe},"numbers":{"batches":3}}})).unwrap();
    assert_eq!(result["code"],"E-ACT-CRAFT-INPUT","{result}");
    assert_eq!(result["advancedMinutes"],dt);
    assert_eq!(result["facts"],json!({"reason":"why_missing_input","batches":2,"asked":3,"failed":0}));
    assert_eq!(s.game.actors[maker].body.skills[&s.data.recipes[recipe].skill].stored,expected);
    for (res,qty) in &outputs{assert_eq!(made(&s.game,res),*qty);}
    assert_eq!(stock(&s.game,peer,&kitchen),origin+moved);
    assert_eq!(s.game.ledger.opening_totals(&s.data).unwrap(),before);
    println!("CRAFT-COMPETE {maker} {peer} moved={moved} shared={remaining} skill={base}->{expected} {outputs:?} {result}");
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
    // 同一地点可以有多堆。沿可走的落脚处查实际取用点，留出至少一件余货。
    let site=c.places.iter().find_map(|(site,p)|{
        if p.targets.is_empty()||c.walk(&a.site,&a.pos,site,s.game.minute,a.body.speed).is_err(){return None;}
        let taps=&c.geo.nearby[c.geo.by_name[site].0];
        if taps.is_empty()||!taps.iter().all(|&tap|{
            let (_,row)=c.geo.source(tap);
            !row.vessel&&s.game.limit(c,visitor,row).is_ok_and(|qty|s.game.ledger.reserves[&row.unit][&row.stock]>qty)
        }){return None;}
        Some(site.clone())
    }).expect("reachable stocked solid source");
    go(&mut s,visitor,&site);
    let c=&s.data;
    let sources=&c.geo.nearby[s.game.actors[visitor].location.0];
    let (point,source)=sources.iter().map(|&tap|c.geo.source(tap))
        .min_by_key(|(_,r)|c.items[&r.product].mass).expect("solid stock at arrival");
    let method_for=|source:&crate::data::Source|c.parameters.methods.iter()
        .find(|(_,m)|m.kinds.contains(&source.kind)).unwrap().0;
    let mut selection=Selection::default();
    selection.targets.insert("point".into(),point.to_owned());
    selection.targets.insert("stock".into(),source.stock.clone());
    selection.targets.insert("method".into(),method_for(source).clone());
    let take=op(c,"take");
    let cap=c.parameters.max[c.actions[&take]["class"].as_str().unwrap()];
    selection.numbers.insert("minutes".into(),cap);
    let before=s.game.ledger.reserves[&source.unit][&source.stock];
    let fill=s.game.limit(c,visitor,source).unwrap();
    let (work,dt)=s.game.prepare(c,visitor,c.primitive(&take).unwrap(),&selection).unwrap();
    let end=s.game.minute+dt;
    s.game.begin(c,visitor,work,end).unwrap();
    s.game.advance(c,end,Some(visitor)).unwrap();
    assert_eq!(before-s.game.ledger.reserves[&source.unit][&source.stock],fill);
    for &tap in sources{
        let (point,source)=c.geo.source(tap);
        let left=s.game.ledger.reserves[&source.unit][&source.stock];
        assert!(left>0);
        assert!(!source.vessel);
        assert_eq!(s.game.limit(c,visitor,source),Err("why_too_heavy"));
        let menu=s.game.menu(c,&[],Some(visitor));
        assert_eq!(menu.causes[&take],"why_too_heavy");
        assert!(menu.unavailable.iter().any(|r|r["act"]==take&&r["facts"]["reason"]=="why_too_heavy"));
        let method=method_for(source);
        assert_eq!(s.game.harvest(c,visitor,point,&source.stock,method,cap).err(),Some("why_too_heavy"));
        let reply=s.game.act(c,&[],&json!({"payload":"act","act":take,
            "targets":{"point":point,"stock":source.stock,"method":method},"numbers":{"minutes":cap}}));
        assert_eq!(reply["code"],"E-ACT-PRECONDITION");
        assert_eq!(reply["facts"]["reason"],"why_too_heavy");
        assert_eq!(s.game.ledger.reserves[&source.unit][&source.stock],left);
        println!("HOMELESS {id} {here} {legal}, FULL-LOAD {point} {} left={left} {reply}",source.product);
    }
}
