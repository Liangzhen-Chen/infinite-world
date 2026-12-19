//! 独立按分钟交叉核对整日推进。只读活动、下一次唤醒和库存，完全走正常 act、step。
use crate::{body::{Table,ratio,UNIT},data::County,day0::Day0,game::{Action,Actor,Game},ledger::{Ledger,Source}};
use serde_json::json;
use std::path::Path;

fn sum(c:&County,ledger:&Ledger)->Table<i128>{
    let mut totals=Table::new();
    for lot in ledger.goods().values().flat_map(|row|row.values()){
        assert!(lot.qty>0);
        *totals.entry(lot.resource.clone()).or_default()+=lot.qty;
    }
    for (owner,rows) in ledger.reserves(){
        for (stock,qty) in rows{
            assert!(*qty>=0);
            let source=c.sources.values().flatten().find(|s|s.unit==*owner&&s.stock==*stock).unwrap();
            *totals.entry(source.product.clone()).or_default()+=qty;
        }
    }
    for (k,n) in ledger.production(){*totals.entry(k.clone()).or_default()-=n;}
    for (k,n) in ledger.outflow(){*totals.entry(k.clone()).or_default()+=n;}
    totals.retain(|_,n|*n!=0);
    totals
}

fn tag(action:&Action)->&'static str{
    match action{
        Action::Ingest{..}=>"ingest",Action::Sleep=>"sleep",Action::Work{..}=>"harvest",Action::Walk{..}=>"walk",
        Action::Wait=>"wait",Action::Stow{..}=>"stow",Action::Craft{..}=>"craft",Action::Await=>"reshape"
    }
}

#[derive(Default,Debug)]
struct Portions{
    chosen:i64, matched:i64, ambiguous:i64, capped:i64, less:i64, more:i64,
    round_down:i64, unit_precision:i64, reserve:i64,
}

// 同一真实开工切面，逐项隔离每件定点化、向下取整、下级储备三步。结果不反馈给角色。
fn compare(a:&Actor,g:&Game,c:&County,stats:&mut Table<Portions>){
    let Action::Ingest{from,resource,qty}=&a.activity().as_ref().unwrap().action else{return;};
    let it=&c.items[resource];
    let stock=match from{
        Source::Lot(holder,k)=>g.ledger().goods()[holder][k].qty,
        Source::Field(holder,k)=>g.ledger().reserves()[holder][k],
        Source::Craft=>unreachable!(),
    };
    let room=a.body.room(g.minute,&c.parameters.emptying)/it.volumes.values().sum::<i64>();
    let cap=stock.min(room as i128) as i64;
    let stat=stats.entry(resource.clone()).or_default();
    stat.chosen+=1;
    let mut alternatives=vec![];
    for (i,n) in a.body.needs.iter().enumerate(){
        if n.severity==0||n.feel.is_none_or(|m|n.severity<m){continue;}
        let Some(&supply)=it.supply[&a.body.species].get(&n.id).filter(|&&s|s>0) else{continue};
        let each=ratio(supply,UNIT,n.reserve);
        if each==0{continue;}
        let actual=(a.body.takes(i)/each).min(cap);
        if actual!=*qty{continue;}
        let deficit=ratio(n.reserve,n.severity,UNIT);
        let previous=((deficit+supply-1)/supply).min(cap);
        let per_piece=((n.severity+each-1)/each).min(cap);
        let down=(n.severity/each).min(cap);
        alternatives.push((previous,per_piece,down,actual));
    }
    alternatives.sort_unstable();
    alternatives.dedup();
    if alternatives.len()>1{stat.ambiguous+=1;return;}
    let &(old,per,down,new)=alternatives.first().expect("ingested quantity must be justified by a perceived need");
    stat.matched+=1;
    stat.capped+=i64::from(new==cap);
    stat.less+=i64::from(new<old);
    stat.more+=i64::from(new>old);
    stat.unit_precision+=per-old;
    stat.round_down+=down-per;
    stat.reserve+=new-down;
}

// 用动作前后的实际存量独立验证消耗账。只在本单测线程上采集，不改变调度或写者。
thread_local!{
    static DEBITS:std::cell::RefCell<Vec<serde_json::Value>>=const{std::cell::RefCell::new(Vec::new())};
}

fn balance(g:&Game,from:&Source)->i128{
    match from{
        Source::Lot(h,k)=>g.ledger().goods().get(h).and_then(|r|r.get(k)).map_or(0,|l|l.qty),
        Source::Field(u,k)=>g.ledger().reserves()[u][k],
        Source::Craft=>unreachable!()
    }
}

fn intake_row(id:&str,a:&crate::game::Activity)->serde_json::Value{
    let Action::Ingest{from,resource,qty}=&a.action else{unreachable!()};
    let op=if matches!(from,Source::Lot(..)){"ingest"}else{"ingest.stock"};
    json!({"id":id,"op":op,"start":a.started,"due":a.due,"resource":resource,"asked":qty,"actual":null,"code":null})
}

pub fn before(g:&Game,a:&crate::game::Activity)->Option<(i128,i128)>{
    if std::thread::current().name()!=Some("accounting::county_day_accounting"){return None;}
    let Action::Ingest{from,resource,..}=&a.action else{return None};
    Some((balance(g,from),g.ledger().outflow().get(resource).copied().unwrap_or_default()))
}

pub fn after(g:&Game,id:&str,a:&crate::game::Activity,(have,out):(i128,i128),error:Option<&str>){
    let Action::Ingest{from,resource,qty}=&a.action else{unreachable!()};
    let actual=have-balance(g,from);
    assert_eq!(actual,g.ledger().outflow().get(resource).copied().unwrap_or_default()-out);
    let mut r=intake_row(id,a);
    if let Some(reason)=error{
        assert_eq!(actual,0);
        assert_eq!(have,0);
        assert_eq!(reason,"why_not_enough");
        r["code"]=json!(crate::ledger::DENIED);
    }else{
        assert!(actual>0);
        assert_eq!(actual,have.min(*qty as i128));
    }
    r["actual"]=json!(actual);
    DEBITS.with(|v|v.borrow_mut().push(r));
}

#[test]
fn county_day_accounting(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let row=&day.initial.opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let mut g=Game::new(&c);
    let action=json!({"payload":"act","act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":lodge}});
    assert_eq!(g.act(&c,&day.initial.opening,&action)["result"],"ok");
    let before=sum(&c,g.ledger());
    let mut starts=Table::<usize>::new();
    let mut completions=Table::<usize>::new();
    let mut pending=Table::<usize>::new();
    let mut servings=Table::new();
    let mut consumed=Table::<i128>::new();
    let mut planned=Table::<i128>::new();
    let mut short=Table::<i128>::new();
    let mut transit=Table::<i128>::new();
    let mut meals=Vec::new();
    let mut errors=Vec::new();
    let mut expected_events=Vec::new();
    let mut opened=Table::<i128>::new();
    let mut checks=0usize;
    let mut decisions=vec![0;c.agent_names.len()];
    let mut departure=0;
    let mut overlap=0;
    let mut settled=0;
    let mut reserve=0;
    let mut market=0;
    let mut idle=0;
    let mut current_due=vec![];
    let mut initial=0;
    let mut waits=0;
    let mut wake_changes=0;
    let mut no_change=0;
    for i in g.actors().ids(){
        initial+=g.actors()[i].observations.len();
    }
    for now in c.at+1..=c.at+c.day{
        current_due.clear();
        for i in g.actors().ids(){
            let a=&g.actors()[i];
            if a.autonomous.is_none() || a.lost{continue;}
            if a.alarm_time().is_some_and(|t|t<=now){waits+=1;}
            let done=a.activity().as_ref().filter(|x|x.due==now);
            if let Some(x)=done{
                *completions.entry(tag(&x.action).into()).or_default()+=1;
                if let Action::Ingest{resource,qty,..}=&x.action{
                    *planned.entry(resource.clone()).or_default()+=*qty as i128;
                }
            }
            if done.is_some()||a.alarm_time().is_some_and(|t|t<=now){current_due.push((i,done.is_some()));}
        }
        let outcome=g.step(&c,1);
        assert_eq!(outcome["result"],"ok","{outcome}");
        assert_eq!(g.minute,now);
        let mut refused=std::collections::BTreeSet::new();
        for r in DEBITS.with(|v|std::mem::take(&mut *v.borrow_mut())){
            assert_eq!(r["due"],now);
            let id=r["id"].as_str().unwrap();
            let key=r["resource"].as_str().unwrap();
            let actual=r["actual"].as_i64().unwrap() as i128;
            *consumed.entry(key.into()).or_default()+=actual;
            *short.entry(key.into()).or_default()+=r["asked"].as_i64().unwrap() as i128-actual;
            if !r["code"].is_null(){
                assert!(refused.insert(g.actors().id(id)));
                errors.push(json!([id,r["start"],now,r["op"],key,r["asked"],r["code"]]));
                expected_events.push(json!({"seq":g.seq(),"kind":"event","ok":false,"actor":id,"code":r["code"],"reason":"why_not_enough"}));
            }
            meals.push(r);
        }
        assert_eq!(g.events,expected_events,"unexpected, missing or repeated event at {now}");
        for &(i,was_active) in &current_due{
            let was_active=was_active&&!refused.contains(&i);
            let a=&g.actors()[i];
            decisions[i.0]+=1;
            if was_active{settled+=1;}
            let Some(x)=a.activity().as_ref() else{
                if let Some(wake)=a.alarm_time(){
                    let alarm=a.body.alarm(c.day,false,true).map(|dt|now+dt);
                    if Some(wake)==alarm{no_change+=1;}else{wake_changes+=1;}
                    if wake==c.parameters.market.hours(now,c.day).0{market+=1;}
                }
                continue;
            };
            assert_eq!(x.started,now);
            *starts.entry(tag(&x.action).into()).or_default()+=1;
            if let Action::Ingest{resource,qty,..}=&x.action{*opened.entry(resource.clone()).or_default()+=*qty as i128;}
            if matches!(x.action,Action::Walk{..}|Action::Sleep){
                if was_active{overlap+=1;}else{departure+=1;}
            }
            if a.body.needs.iter().enumerate().any(|(j,n)|a.body.takes(j)>n.severity){reserve+=1;}
            compare(a,&g,&c,&mut servings);
        }
        for i in g.actors().ids(){
            let a=&g.actors()[i];
            if g.actors().name(i)==c.avatar{continue;}
            checks+=1;
            assert!(a.autonomous.is_some()&&!a.lost,"resident missing at {now}: {}",g.actors().name(i));
            assert!(!(a.activity().is_some()&&a.alarm_time().is_some()));
            let due=a.alarm_time().or_else(||a.activity().as_ref().map(|x|x.due));
            if let Some(t)=due{
                assert!(t>now&&g.due().get(&t).is_some_and(|v|v.contains(&i)),"broken agenda at {now}: {} due {t}",g.actors().name(i));
            }else{
                idle+=1;
                assert_eq!(a.body_at(&c,now).alarm(c.day,false,true),None,"missing wake at {now}: {}",g.actors().name(i));
            }
        }
    }
    let mut observed=0;
    let mut future=0;
    for i in g.actors().ids(){
        let a=&g.actors()[i];
        if let Some(x)=a.activity(){*pending.entry(tag(&x.action).into()).or_default()+=1;}
        if let Some(x)=a.activity(){
            if let Action::Ingest{resource,qty,..}=&x.action{
                assert!(x.due>g.minute);
                *transit.entry(resource.clone()).or_default()+=*qty as i128;
                meals.push(intake_row(g.actors().name(i),x));
            }
        }
        if a.alarm_time().is_some(){future+=1;}
        observed+=a.observations.iter().map(|o|o.encounters as usize+1).sum::<usize>();
    }
    for (kind,begun) in &starts{
        assert_eq!(*begun,completions.get(kind).copied().unwrap_or(0)+pending.get(kind).copied().unwrap_or(0));
    }
    let participating=decisions.iter().filter(|&&n|n>0).count();
    println!("AUDIT starts={starts:?} completed={completions:?} in_progress={pending:?} next_wake={future}");
    println!("AUDIT resident_minutes={checks} decided={participating} due_wakes={waits} no_alarm={idle} body_wakes={no_change} other_wakes={wake_changes} market_wakes={market} offers={} faults={}",g.offer_seq(),g.events.len());
    println!("AUDIT observations={observed} opening={initial} completions={settled} only_depart={departure} coalesced={overlap}");
    println!("AUDIT portions={servings:?} any_extra_reserve={reserve}");
    println!("AUDIT goods={} consumed={consumed:?} ledger={:?}",before.len(),g.ledger().outflow());
    assert_eq!(observed,initial+settled+departure);
    assert_eq!(checks,c.residents.len()*c.day as usize);
    assert_eq!(participating,c.residents.len());
    assert_eq!(meals.len(),starts["ingest"]);
    assert_eq!(meals.iter().filter(|r|!r["actual"].is_null()).count(),completions["ingest"]);
    assert_eq!(settled+errors.len(),completions.values().sum::<usize>());
    for (resource,qty) in opened{
        assert_eq!(qty,planned.get(&resource).unwrap_or(&0)+transit.get(&resource).unwrap_or(&0));
        assert_eq!(planned[&resource],consumed[&resource]+short[&resource]);
    }
    println!("AUDIT planned={planned:?} shortage={short:?} in_transit={transit:?} rejected={errors:?}");
    assert_eq!(sum(&c,g.ledger()),before);
    for (resource,qty) in consumed{assert_eq!(g.ledger().outflow()[&resource],qty);}
    let path=std::env::var_os("COUNTY_JS_AUDIT").unwrap_or_else(||"target/day0/frozen-meals.json".into());
    let reference:serde_json::Value=serde_json::from_slice(&std::fs::read(path).expect("run frozen-cloud with COUNTY_JS_AUDIT first")).unwrap();
    assert_eq!(reference["errors"],json!(errors),"only independently observed JS refusals are permitted");
    let order=|r:&serde_json::Value|(r["start"].as_i64().unwrap(),r["id"].as_str().unwrap().to_owned());
    let mut expected=reference["meals"].as_array().unwrap().clone();
    for rows in [&mut expected,&mut meals]{
        rows.sort_by_cached_key(order);
        assert!(rows.windows(2).all(|w|order(&w[0])!=order(&w[1])));
    }
    for (js,rs) in expected.iter().zip(&meals){assert_eq!(js,rs,"first unequal frozen JS / Rust intake");}
    assert_eq!(expected.len(),meals.len());
    if let Some(path)=std::env::var_os("COUNTY_AUDIT_STATE"){
        std::fs::write(path,serde_json::to_vec(&g).unwrap()).unwrap();
    }
}
