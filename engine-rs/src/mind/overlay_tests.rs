//! 只编译进测试。短局在云端执行；本机只选 overlay_guard / overlay_vessel。
use super::*;
use crate::{day0::Day0,index::Good,memory::{Recall,Trace},view::LocalStock};
use serde_json::{Value,json};
use std::{cell::Cell,fs,path::Path};

#[derive(Clone,Copy,Default)]
struct Counts{core:usize,reuses:usize,equal:usize,flushes:usize,exits:usize}
thread_local!{
    static COUNTS:Cell<Option<Counts>>=const{Cell::new(None)};
    static REFERENCE:Cell<bool>=const{Cell::new(false)};
}
fn count(f:impl FnOnce(&mut Counts)){
    COUNTS.with(|c|if let Some(mut n)=c.get(){f(&mut n);c.set(Some(n));});
}
pub(super) fn core(){if !REFERENCE.get(){count(|n|n.core+=1);}}
pub(super) fn flushed(){count(|n|n.flushes+=1);}
pub(super) fn exited(){count(|n|n.exits+=1);}

fn core_copy<'a>(v:&SubjectiveView<'a>)->SubjectiveView<'a>{
    SubjectiveView{id:v.id,site:v.site,body:v.body.clone(),motion:v.motion,lots:v.lots.clone(),
        here:v.here.iter().map(|s|LocalStock{point:s.point,tap:s.tap,row:s.row,available:s.available}).collect(),
        known:vec![],recalled:v.recalled.clone(),speed:0,minute:v.minute,
        offers:v.offers.clone()}
}
fn plan(p:&Plan)->Value{
    match p{
        Plan::Start(a,t)=>json!(["start",a,t]),
        Plan::Negotiate(op,s)=>json!(["trade",op,s.targets,s.numbers,s.lot]),
        Plan::Idle(t)=>json!(["idle",t]),
    }
}
fn choice(c:&Choice)->Value{json!([c.goal,plan(&c.plan),c.benefit.to_string(),c.cost.to_string()])}
fn intent(i:&work::Intent)->Value{
    json!({"resume":i.resume.as_ref().map(|(n,t,c)|json!([n,t,c.as_ref().map(choice)])),
        "sold":i.sold.as_ref().map(|s|json!([s.choice.as_ref().map(choice),s.shopping,s.felt,s.broke])),
        "goal":i.goal,"job":i.job,"drop_job":i.drop_job,"extra":i.extra,"stall":i.stall,
        "listings":i.listings.iter().map(|(d,l)|json!([d,l.from,l.want,l.qty,l.want_qty])).collect::<Vec<_>>()})
}
fn step(s:agreements::Step)->Value{
    use agreements::Step::*;
    match s{
        Commit(op,s)=>json!(["commit",op,s.targets,s.numbers,s.lot]),
        Submit(s,t)=>json!(["submit",s.targets,s.numbers,s.lot,t]),
        Go(a,t)=>json!(["go",a,t]),Seek(a,t,g)=>json!(["seek",a,t,g]),
        Meet(t)=>json!(["meet",t]),Work(a,t,k)=>json!(["work",a,t,k]),
    }
}
fn decision<'a>(game:&'a Game,c:&'a County,id:&str,mut b:Belief<'a>)->Value{
    if b.supply_contract||b.agreements.iter().any(|r|r.status=="active"){game.routes(c,id,&mut b);}
    if let Some(s)=game.agreement_step(c,id,&b){
        if let agreements::Step::Go(Action::Walk{place,..},_)=&s{
            match game.agreement_tool(c,id,&b,place){
                Ok(Some(Plan::Start(a,t)))=>return json!(["go",a,t]),
                Err(e)=>return json!(["error",e]),_=>{}
            }
        }
        return step(s);
    }
    if let Some(close)=game.actors()[id].departure(c){
        let mut best=None;
        for (i,n) in b.view.body.needs.iter().enumerate(){
            if n.severity>0&&n.severity>=n.feel.unwrap_or(0){
                if let Some(s)=b.relief(i,n,b.left(n)){s.consider(&mut best);}
            }
        }
        return json!(["departure",close,best.as_ref().map(choice),b.idle_delay()]);
    }
    if b.view.site==b.home&&b.agreements.is_empty()
        &&b.view.body.needs.iter().all(|n|n.feel.is_none_or(|line|n.severity<line))
        &&b.view.lots.iter().any(|(_,l)|l.wear.is_some_and(|(left,_)|c.usage.rules.get(&l.resource).is_some_and(|r|left<=r.threshold))){
        for (key,_) in c.recipes.iter().filter(|(_,r)|r.mend.is_some()){
            if let Ok(p)=game.craft_plan(c,id,key,1,game.minute,None){
                if b.affords(p.minutes){return json!(["mend",key,p.minutes,p.skill]);}
            }
        }
    }
    if !b.routes_ready&&(b.view.offers.iter().any(|o|!o.mine)||b.requires_route()){game.routes(c,id,&mut b);}
    let mut i=work::Intent::default();
    let first=b.evaluate(&mut i);
    let mut selected=match first{
        Some(p)=>p,
        None=>{
            i=work::Intent{resume:i.resume.take(),..Default::default()};
            game.routes(c,id,&mut b);
            match b.evaluate(&mut i){Some(p)=>p,None=>return json!(["error",UNKNOWN])}
        }
    };
    if let Plan::Start(Action::Walk{place,..},_)=&selected{
        match game.walk_tool(c,id,&b,place,None){Ok(pack)=>selected=pack.unwrap_or(selected),Err(e)=>return json!(["error",e])}
    }
    let mut refused=None;
    if let Plan::Start(a@Action::Stow{..},_)=&selected{
        if let Err(e)=game.prepare_stow(c,id,a){
            if !crate::ledger::precondition(e){return json!(["error",e]);}
            refused=Some(e);
            selected=b.unload(&mut i).unwrap_or_else(||Plan::Idle(b.idle_delay()));
        }
    }
    json!([plan(&selected),intent(&i),refused,b.view.known,b.view.speed,
        b.trips.iter().map(|t|json!([t.site,t.minutes,t.landing,t.products])).collect::<Vec<_>>()])
}
fn projection(b:&Belief<'_>)->Value{
    json!([b.daily_values(),b.pantry(),b.payer,b.supply_contract,b.filled().unwrap(),b.kin(),b.craft().iter().map(|(k,_,s)|(*k,*s)).collect::<Vec<_>>(),
        b.harvest().unwrap(),b.unavailable(),b.itinerary,b.market_active,b.order_active,b.room,
        b.recall.orders(),b.recall.job(),b.view.known,b.view.speed,
        b.view.offers.iter().map(|o|o.shown(b.view.minute)).collect::<Vec<_>>()])
}

pub(super) fn reused<'a>(game:&'a Game,c:&'a County,id:&'a str,b:&mut Belief<'a>,overlay:&Overlay){
    count(|n|n.reuses+=1);
    if COUNTS.get().is_none(){return;}
    // 独立物化原写回的 Recall，再全量投影。参考端不持有 overlay，能抓到漏接 Draws。
    let mut written:Recall=serde_json::from_value(serde_json::to_value(&game.actors()[id].recall).unwrap()).unwrap();
    written.job=overlay.job;
    written.orders=overlay.orders.clone();
    REFERENCE.set(true);
    let fresh=game.believe(c,id,game.perceive_core(c,id),RecallView::new(&written,None)).unwrap();
    REFERENCE.set(false);
    assert_eq!(projection(b),projection(&fresh),"overlay projection {id} at {}",game.minute);
    let reused=game.believe(c,id,core_copy(&b.view),RecallView::new(&game.actors()[id].recall,
        Some(std::sync::Arc::new(Overlay{job:overlay.job,orders:overlay.orders.clone()})))).unwrap();
    assert_eq!(decision(game,c,id,reused),decision(game,c,id,fresh),"full projection decision {id} at {}",game.minute);
    count(|n|n.equal+=1);
}

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

#[test]
fn overlay_guard_rejects_unflushed_write_and_flushes_every_scope_exit(){
    let c=county();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().next().unwrap();
    let g=game.actors()[id].recall.wants.first().map(|r|r.0).unwrap_or(Good(0));
    let order=vec![(g,1,Trace{minute:game.minute,repeats:0})];
    let mut n=0;
    loop{
        let mut d=Decision{game:&mut game,id,pending:PendingOverlay::default()};
        d.pending.set(None,order.clone());
        assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(||d.pending.assert_flushed())).is_err());
        n+=1;
        if n==1{continue;}
        break;
    }
    assert_eq!(serde_json::to_value(&game.actors()[id].recall.orders).unwrap(),serde_json::to_value(&order).unwrap());
    fn error(game:&mut Game,id:&str,order:Vec<(Good,i128,Trace)>)->Result<(),Refusal>{
        let mut d=Decision{game,id,pending:PendingOverlay::default()};
        d.pending.set(None,order);
        Err(UNKNOWN)?
    }
    assert_eq!(error(&mut game,id,vec![]),Err(UNKNOWN));
    assert!(game.actors()[id].recall.orders.is_empty());
    {
        let mut d=Decision{game:&mut game,id,pending:PendingOverlay::default()};
        d.pending.set(None,order.clone());
        d.pending.flush(d.game,id);
        d.pending.assert_flushed();
    }
    assert_eq!(serde_json::to_value(&game.actors()[id].recall.orders).unwrap(),serde_json::to_value(&order).unwrap());
    game.verify_invariants(&c).unwrap();
}

#[test]
fn overlay_vessel_reads_new_orders_before_recall_flush(){
    let c=county();
    let mut original=Game::new(&c);
    original.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    original.verify_invariants(&c).unwrap();
    let qty=2_i128;
    // msg_9fb311425374：从真实库存等量扣除，在隔离副本账本构造两批后重新投影。
    // 先核对工法和源存量；不要求构造前居民已有随身容量。
    let (id,point,stock,product,name,per,method_limit,donors)=c.residents.keys().find_map(|id|{
        let v=original.perceive_core(&c,id);
        v.here.iter().find_map(|s|{
            let row=s.row;
            let g=c.products.tap_good[s.tap.0];
            if !row.vessel||!c.products.nourishing.get(&v.body.species).is_some_and(|n|n[g.0]){return None;}
            let (_,method)=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&row.kind))?;
            let method_limit=c.parameters.work_limit as i128*method.rate as i128/c.products.mass[g.0] as i128;
            c.items.iter().filter(|(name,_)|c.products.container[c.products.id[*name].0])
                .filter_map(|(name,it)|{
                    let per=vessel::holds(it,&row.product);
                    if per<=0||per>=s.available.min(method_limit){return None;}
                    let donors=original.ledger().goods().into_iter().flat_map(|(owner,lots)|lots.iter()
                        .filter(|(_,l)|l.resource==*name&&l.spendable&&l.qty==1&&l.place.is_some()&&l.holding.is_none()&&l.instance.is_some())
                        .map(move |(key,_)|(owner.clone(),key.clone())))
                        .take((qty+1) as usize).collect::<Vec<_>>();
                    (donors.len()==(qty+1) as usize).then_some((name,per,donors))
                }).min_by_key(|(_,per,_)|*per).map(|(name,per,donors)|
                    (id.clone(),s.point.to_owned(),row.stock.clone(),row.product.clone(),name.clone(),per,method_limit,donors))
        })
    }).expect("real source and method can distinguish a conserved pair of real vessels");
    let good=c.products.id[&name];
    let mut snapshot=serde_json::to_value(&original).unwrap();
    let goods=snapshot["ledger"]["goods"].as_object_mut().unwrap();
    let moved=donors.iter().map(|(owner,key)|goods.get_mut(owner).unwrap().as_object_mut().unwrap()
        .remove(key).unwrap()).collect::<Vec<_>>();
    let mut loose=moved[0].clone();
    loose["owner"]=json!(id);
    loose["key"]=json!("overlay-spare");
    loose["place"]=Value::Null;
    loose["instance"]=Value::Null;
    loose["wear"]=Value::Null;
    loose["loose"]=json!(true);
    loose["qty"]=json!(qty.to_string());
    let mut used=moved[qty as usize].clone();
    used["owner"]=json!(id);
    used["key"]=json!("overlay-used");
    used["place"]=Value::Null;
    used["loose"]=json!(false);
    let target=goods.entry(id.clone()).or_insert_with(||json!({})).as_object_mut().unwrap();
    for lot in [loose,used]{
        let key=format!("{}/{}/{}",lot["purpose"].as_str().unwrap(),name,lot["key"].as_str().unwrap());
        assert!(target.insert(key,lot).is_none());
    }
    let mut game:Game=serde_json::from_value(snapshot).unwrap();
    game.restore_indexes(&c).unwrap();
    assert_eq!(game.ledger().opening_totals(&c),original.ledger().opening_totals(&c));
    game.verify_invariants(&c).unwrap();
    let view=||game.perceive_core(&c,&id);
    assert!(game.actors()[&id].recall.orders.is_empty());
    let old=game.believe(&c,&id,view(),RecallView::new(&game.actors()[&id].recall,None)).unwrap();
    let source=old.view.here.iter().find(|s|s.point==point&&s.row.stock==stock).unwrap();
    assert!(source.available>per&&method_limit>per);
    let physical=game.limit_at(&c,&id,source.row,source.available,
        ||(old.view.motion,game.ledger().mass(&c,&id))).unwrap();
    let before=vessel::free(&old.view,&c.items,&old.recall,&c.products,&c.parameters,&product);
    let orders=vec![(good,1,Trace{minute:game.minute,repeats:0})];
    let updated=game.believe(&c,&id,view(),RecallView::new(&game.actors()[&id].recall,
        Some(std::sync::Arc::new(Overlay{job:None,orders})))).unwrap();
    let after=vessel::free(&updated.view,&c.items,&updated.recall,&c.products,&c.parameters,&product);
    assert_eq!(before,per*(qty+1));
    assert_eq!(after,per);
    assert_eq!(before-after,per*qty);
    assert!(!old.order_active&&updated.order_active);
    let harvest=|b:&Belief<'_>|{
        let rows=b.harvest().unwrap().iter().filter(|(a,_,p,_)|a.point==point&&a.stock==stock&&*p==product).collect::<Vec<_>>();
        assert_eq!(rows.len(),1);
        let (draw,_,_,n)=rows[0];
        assert_eq!(draw.asked,*n);
        i128::from(*n)
    };
    let drawn_before=harvest(&old);
    let drawn_after=harvest(&updated);
    assert_eq!(drawn_before,physical.min(method_limit));
    assert_eq!(drawn_after,physical.min(method_limit).min(after));
    assert_eq!(drawn_after,per);
    assert!(drawn_before>drawn_after,"Draws must apply the overlay vessel reservation");
    assert!(game.actors()[&id].recall.orders.is_empty());
    assert!(updated.recall.orders().iter().any(|r|r.0==good));
    game.verify_invariants(&c).unwrap();
    original.verify_invariants(&c).unwrap();
    println!("OVERLAY-VESSEL {id} good={good:?} before={before} after={after} excluded={} harvest={drawn_before}->{drawn_after}",per*qty);
}

fn copy_world(from:&Path,to:&Path){
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap(){
        let entry=entry.unwrap();
        let path=to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir(){copy_world(&entry.path(),&path);}
        else{fs::copy(entry.path(),path).unwrap();}
    }
}

fn short_market(seed:i64){
    let temporary=std::env::temp_dir().join(format!("county-overlay-{seed}-{}-{}",std::process::id(),
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    let mut day=if seed==0{Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()}else{
        for dir in ["ontology","actions","rules","schema","geo","bake"]{
            copy_world(&Path::new("../world").join(dir),&temporary.join(dir));
        }
        let path=temporary.join("rules/tables/worldgen.json");
        let mut doc:Value=serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        doc["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]=="worldSeed").unwrap()["value"]=seed.into();
        fs::write(path,serde_json::to_vec(&doc).unwrap()).unwrap();
        Day0::grid(&temporary,Path::new("--write")).unwrap();
        Day0::load(&temporary,&temporary.join("absent-snapshot")).unwrap()
    };
    assert_eq!(day.manifest.seed,seed);
    assert_eq!(day.initial.state["genesis"]["worldSeed"],seed);
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    COUNTS.set(Some(Counts::default()));
    let result=game.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(result["result"],"ok");
    let open=c.parameters.market.hours(game.minute,c.day).0;
    game.advance(&c,game.minute+c.day,None).unwrap();
    game.verify_invariants(&c).unwrap();
    game.advance(&c,open,None).unwrap();
    game.verify_invariants(&c).unwrap();
    let close=c.parameters.market.hours(game.minute,c.day).1.unwrap();
    let prior=COUNTS.get().unwrap().reuses;
    game.advance(&c,close,None).unwrap();
    game.verify_invariants(&c).unwrap();
    let n=COUNTS.replace(None).unwrap();
    assert!(n.reuses>prior,"seed={seed} must reuse core inside first market [{open},{close})");
    assert_eq!(n.reuses,n.equal);
    assert_eq!(n.reuses,n.flushes,"each overlay must flush before exit");
    assert!(n.exits>0&&n.core>0&&n.core<n.core+n.reuses);
    println!("OVERLAY-MARKET seed={seed} open={open} close={close} core={} full_without_reuse={} overlay_reuses={} equivalent={} flushed={} exits={}",
        n.core,n.core+n.reuses,n.reuses,n.equal,n.flushes,n.exits);
    if temporary.exists(){fs::remove_dir_all(temporary).unwrap();}
}
#[test]
fn overlay_seed0_first_market_matches_every_full_projection(){short_market(0);}
#[test]
fn overlay_seed7_first_market_matches_every_full_projection(){short_market(7);}
