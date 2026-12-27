use super::*;
use crate::day0::Day0;
use std::path::Path;

fn world()->(County,Vec<Value>,i64){
    let root=Path::new("../world");
    let mut d=Day0::load(root,Path::new("target/day0")).unwrap();
    let units:Value=serde_json::from_slice(&std::fs::read(root.join("ontology/dimensions/_units.json")).unwrap()).unwrap();
    let seconds=|id:&str|units["units"].as_array().unwrap().iter().find(|r|r["id"]==id).unwrap()["si"].as_i64().unwrap();
    let c=County::take(&mut d).unwrap();
    assert_eq!(c.day*seconds("minute"),seconds("day"));
    (c,d.initial.opening,seconds("hour")/seconds("minute"))
}

fn automatic(row:&Value)->Selection{
    let mut s=Selection::default();
    for k in ["species","origin"]{s.targets.insert(k.into(),row["slots"][k][0].as_str().unwrap().into());}
    s
}

// 从地形和开局住所名册逐格反查。每对街、住所保留最近的实际落点。
fn landings(c:&County)->Table<Table<(i128,i64,i64)>>{
    let mut streets:Table<Table<(i128,i64,i64)>>=Table::new();
    for tile in &c.terrain{
        let Some(p)=c.places.get(&tile.owner) else{continue};
        if tile.wet||tile.class.is_none()||p.structure.is_some(){continue;}
        let Some(homes)=p.town.as_ref().and_then(|town|c.homes.get(town)) else{continue};
        for (q,_) in &p.targets{
            if q.w!=tile.w||!(tile.x..tile.x+c.side()).contains(&q.x)||!(tile.y..tile.y+c.side()).contains(&q.y)
                ||c.outdoors.footprints.contains_key(&[q.w,q.x,q.y]){continue;}
            for home in homes{
                let door=c.places[home].landing.as_ref().unwrap();
                if q.w!=door.w||!c.outdoors.connected(c.side(),q.w,[door.x,door.y],[q.x,q.y],Some(c.geo.by_name[home]),None){continue;}
                let distance=(i128::from(q.x)-i128::from(door.x)).abs()+(i128::from(q.y)-i128::from(door.y)).abs();
                let rank=(distance,q.y,q.x);
                streets.entry(tile.owner.clone()).or_default().entry(home.clone())
                    .and_modify(|r|*r=(*r).min(rank)).or_insert(rank);
            }
        }
    }
    streets
}

fn check_walk_home(c:&County,g:&Game,id:&str){
    let actor=&g.actors[id];
    let home=actor.home.as_ref().unwrap();
    assert_ne!(actor.site(),home);
    assert!(c.places[actor.site()].structure.is_none());
    let goal=c.places[home].landing.as_ref().unwrap();
    let view=g.perceive(c,id);
    assert!(view.known.contains(&c.geo.by_name[home]));
    let (end,path,done)=c.footpath(&view,actor.pos(),&json!(goal),usize::MAX).unwrap();
    assert!(done&&!path.is_empty());
    assert_eq!(&end,home);
    assert_eq!(json!(path.last().unwrap()),json!(goal));
    assert_eq!(g.created[id]["props"]["pos"],json!(actor.pos()));
    for (_,lot) in g.ledger.held(id){
        if let Some(place)=&lot.place{assert_eq!(place,home);}
    }
}

// 对照从居民名册直接开账，无玩家、无接管、无假等待。核所有分片，包括在途消息和发号状态。
#[test]
fn same_world_and_ordered_decisions_before_entry(){
    let (c,opening,hour)=world();
    let mut control=Game::new(&c);
    let mut candidate=Game::new(&c);
    let config=ExecConfig{threads:2,diag_determinism:true};
    for g in [&mut control,&mut candidate]{
        g.set_exec_config(config);
        g.metrics.trace=Some(Vec::new());
    }
    control.install(&c,Game::residents(&c).unwrap(),Ledger::open(&c).unwrap(),BTreeSet::new(),Value::Null).unwrap();
    control.advance(&c,7*hour,None).unwrap();
    let dawn=candidate.prepare_dawn(&c,hour).unwrap();
    let before=&dawn.game;
    assert_eq!(before.minute,7*hour);
    assert_eq!(before.exec_config(),config);
    assert!(before.seats.is_empty()&&before.birth.is_none()&&before.created.is_null());
    assert_eq!(before.seq(),0);
    assert_eq!(before.names(),control.names());
    let subjects:BTreeSet<_>=c.births.values().flat_map(|homes|homes.values()).flat_map(|species|species.values())
        .flat_map(|origins|origins.values()).map(|t|&t.subject).collect();
    assert!(!subjects.is_empty());
    for id in subjects{
        assert!(!before.actors.contains(id)&&!before.ledger.has_account(id));
    }
    crate::save::assert_f0_state_and_behavior_equivalent(before,&control,&c);
    let trace=control.metrics.trace.as_ref().unwrap();
    assert!(!trace.is_empty());
    assert_eq!(before.metrics.trace.as_ref().unwrap(),trace);
    assert_eq!(before.occupants(),control.occupants());
    assert_eq!(before.due(),control.due());
    before.verify_invariants(&c).unwrap();
    assert!(before.blocks(&c).unwrap()==control.blocks(&c).unwrap());

    // 独立遍历地形和全名册，不用在场索引算期望。到期动作由上述正常调度先结算。
    let reachable=landings(&c);
    let mut expected:Table<_>=reachable.keys().map(|site|(site.clone(),BTreeSet::new())).collect();
    for id in control.names().iter(){
        let a=&control.actors[id];
        if a.lost||a.outside()||!a.able(&c)||a.body_at(&c,control.minute).fatal()
            ||matches!(a.activity().as_ref().map(|x|&x.action),Some(Action::Walk{..}|Action::Sleep)){continue;}
        if let Some(here)=expected.get_mut(a.site()){here.insert(id.clone());}
    }
    let most=expected.values().map(BTreeSet::len).max().unwrap();
    let (site,awake)=expected.iter().find(|(_,people)|people.len()==most).unwrap();
    let selected=automatic(&opening[0]);
    for (name,people) in &expected{
        let town=c.places[name].town.as_ref().unwrap();
        let mut choice=selected.targets.clone();
        choice.insert("place".into(),town.clone());
        choice.insert("lodge".into(),reachable[name].keys().next().unwrap().clone());
        let candidate=before.street(&c,name,&[choice]).unwrap();
        assert_eq!(candidate.awake,people.len(),"{name}");
    }
    let street=before.arrival(&c,&selected.targets).unwrap();
    assert_eq!((street.site,street.awake),(site.as_str(),most));
    let (home,&(_,y,x))=reachable[site].iter().min_by_key(|&(home,rank)|(*rank,home)).unwrap();
    assert_eq!(&street.choice["lodge"],home);
    assert_eq!((street.pos.x,street.pos.y),(x,y));
    let (g,empty)=dawn.enter(&selected,0).unwrap();
    assert_eq!(empty,most==0);
    let id=g.subject(None).unwrap().unwrap();
    let player=&g.actors[id];
    assert_eq!((player.site(),player.settled,g.minute),(site,7*hour,7*hour));
    assert_eq!(g.names().len(),control.names().len()+1);
    assert_eq!(&g.names()[..control.names().len()],control.names().as_slice());
    assert_eq!(g.metrics.trace.as_ref().unwrap(),trace);
    assert_eq!(json!(player.pos()),json!(street.pos));
    assert!(player.activity().is_none()&&player.able(&c));
    let choice=g.birth.as_ref().unwrap();
    assert_eq!(Some(&choice["place"]),c.places[site].town.as_ref());
    assert_eq!(Some(&choice["lodge"]),player.home.as_ref());
    check_walk_home(&c,&g,id);
    for (key,value) in &selected.targets{assert_eq!(&choice[key],value);}
    g.ledger.verify(&c,c.birth(choice)).unwrap();
    assert_eq!(g.ledger.opening_totals(&c),control.ledger.opening_totals(&c));
    let view=g.snapshot(&c,&opening,&json!({"payload":"ui","command":"view"}));
    assert_eq!(view["now"]["day"],0);
    assert_eq!(view["now"]["minuteOfDay"],7*hour);
    assert_eq!(view["here"]["place"],*site);
    let people=view["scene"]["people"].as_array().unwrap();
    assert_eq!(people.len(),street.visible);
    let seen:BTreeSet<_>=people.iter().filter_map(|row|{
        let name=row["id"].as_str().unwrap();
        assert_ne!(name,id);
        let a=&g.actors[name];
        assert!(a.visible_at(site));
        (row["activity"]!="sleeping"&&a.able(&c)&&!a.body_at(&c,g.minute).fatal()).then(||name.to_owned())
    }).collect();
    assert_eq!(&seen,awake);
    println!("DAWN seed={} minute={} visible={} awake={}",c.seed,g.minute,people.len(),seen.len());
    assert!(g.prepare_dawn(&c,hour).is_err());
}

#[test]
fn explicit_birth_and_retries_preserve_the_lodge_and_every_lot(){
    let (c,opening,hour)=world();
    let row=&opening[0];
    let town=row["slots"]["place"].as_array().unwrap().len()-1;
    let lodge=row["cascade"]["lodge"]["allow"][town].as_array().unwrap().last().unwrap();
    let origin=row["slots"]["origin"].as_array().unwrap().len()-1;
    let request=json!({"payload":"act","act":row["act"],"slots":{"place":town,"lodge":lodge,"species":0,"origin":origin}});
    let start=Game::new(&c);
    let choice=start.menu(&c,&opening,None).choose(row["act"].as_str().unwrap(),&request).unwrap();
    let t=c.birth(&choice.targets).unwrap();
    let mut g=start;
    assert_eq!(g.act(&c,&opening,&request)["result"],"ok");
    assert_eq!(g.birth.as_ref(),Some(&choice.targets));
    let a=&g.actors[&t.subject];
    assert_eq!(a.home.as_ref(),Some(&choice.targets["lodge"]));
    let reachable=landings(&c);
    let (site,&(_,y,x))=reachable.iter().filter_map(|(site,homes)|Some((site,homes.get(&choice.targets["lodge"])?)))
        .min_by_key(|&(_,rank)|rank.0).unwrap();
    assert_eq!(a.site(),site);
    assert_eq!((a.pos().x,a.pos().y),(x,y));
    assert_eq!(a.settled,7*hour);
    check_walk_home(&c,&g,&t.subject);
    let mut original=Ledger::open(&c).unwrap();
    original.admit_template(&c,t).unwrap();
    let expected=|book:&Ledger|book.held(&t.subject).map(|(_,l)|(&l.resource,l.qty)).fold(Table::new(),|mut totals,(resource,qty)|{
        *totals.entry(resource.clone()).or_insert(0i128)+=qty;
        totals
    });
    let mut template=Table::new();
    for lot in t.lots.iter().filter(|l|l.owner==t.subject){
        *template.entry(lot.resource.clone()).or_insert(0i128)+=lot.qty;
    }
    assert_eq!(expected(&g.ledger),template);
    let carried=|book:&Ledger|serde_json::to_vec(&book.held(&t.subject).collect::<Vec<_>>()).unwrap();
    assert_eq!(carried(&g.ledger),carried(&original));
    let before=g.blocks(&c).unwrap();
    assert!(g.ledger.admit_template(&c,t).is_err());
    assert!(g.blocks(&c).unwrap()==before);
    let retry=g.act(&c,&opening,&request);
    assert_eq!(retry["result"],"rejected");
    assert_eq!(g.minute,7*hour);
    assert_eq!(carried(&g.ledger),carried(&original));
    g.ledger.verify(&c,Some(t)).unwrap();
    let mut stale=request;
    stale["stateSeq"]=json!(g.seq()-1);
    let boundary=g.blocks(&c).unwrap();
    assert_eq!(g.act(&c,&opening,&stale)["code"],"E-ACT-STALE");
    assert!(g.blocks(&c).unwrap()==boundary);
    assert!(valid_birth(&c,g.birth.as_ref().unwrap(),&g.created,g.minute));
    for (field,value) in [("source",json!("default")),("at",json!(g.minute-1)),("site",json!(choice.targets["lodge"]))]{
        let mut forged=(*g.created).clone();
        forged[&t.subject]["arrival"][field]=value;
        assert!(!valid_birth(&c,g.birth.as_ref().unwrap(),&forged,g.minute));
    }
}

#[test]
fn every_offered_lodge_keeps_its_town_and_selects_the_nearest_reachable_street(){
    let (c,opening,_)=world();
    let g=Game::new(&c);
    let row=&opening[0];
    let menu=g.menu(&c,&opening,None);
    let reachable=landings(&c);
    let mut offered=BTreeSet::new();
    for (town,indices) in row["cascade"]["lodge"]["allow"].as_array().unwrap().iter().enumerate(){
        for index in indices.as_array().unwrap(){
            let request=json!({"payload":"act","act":row["act"],"slots":{"place":town,"lodge":index,"species":0,"origin":0}});
            let mut choice=menu.choose(row["act"].as_str().unwrap(),&request).unwrap().targets;
            let home=&choice["lodge"];
            offered.insert(home.clone());
            let pick=g.arrival(&c,&choice).unwrap_or_else(|e|panic!("{home}: {e}"));
            assert_eq!(pick.choice,choice);
            assert_eq!(c.places[pick.site].town.as_ref(),Some(&choice["place"]));
            let (site,&(_,y,x))=reachable.iter().filter_map(|(site,homes)|Some((site,homes.get(home)?)))
                .min_by_key(|&(_,rank)|rank.0).unwrap();
            assert_eq!((pick.site,pick.pos.x,pick.pos.y),(site.as_str(),x,y));
            if let Some(other)=c.homes.keys().find(|&name|name!=&choice["place"]){
                choice.insert("place".into(),other.clone());
                assert!(matches!(g.arrival(&c,&choice),Err("E-ACT-SLOT")));
            }
            choice.remove("place");
            assert!(matches!(g.arrival(&c,&choice),Err("E-ACT-SLOT")));
        }
    }
    assert!(!offered.is_empty());
    assert_eq!(offered,c.homes.values().flatten().cloned().collect::<BTreeSet<_>>());
    assert!(g.actors.is_empty()&&g.ledger.is_pristine());
    let totals=|lots:&[Lot]|{
        let mut by_resource=Table::<i128>::new();
        for lot in lots{*by_resource.entry(lot.resource.clone()).or_default()+=lot.qty;}
        by_resource
    };
    let reserved=totals(&c.opening_stock);
    for (town,homes) in &c.births{
        for (home,species) in homes{
            for (kind,origins) in species{
                for (origin,template) in origins{
                    assert_eq!(totals(&template.lots),reserved,"{town}/{home}/{kind}/{origin}");
                }
            }
        }
    }
}

#[test]
fn empty_streets_tie_by_place_key_without_creating_people(){
    let (c,opening,hour)=world();
    let g=Game::new(&c);
    let selected=automatic(&opening[0]);
    // 单独核空名册的地点查询。无候选街和有街无人是两个结果。
    let pick=g.arrival(&c,&selected.targets).unwrap();
    assert_eq!((pick.visible,pick.awake),(0,0));
    let streets:Vec<_>=c.places.iter().rev().filter_map(|(site,p)|{
        let town=p.town.as_ref()?;
        let choices:Vec<_>=c.homes.get(town)?.iter().rev().map(|home|{
            let mut choice=selected.targets.clone();
            choice.insert("place".into(),town.clone());
            choice.insert("lodge".into(),home.clone());
            choice
        }).collect();
        g.street(&c,site,&choices)
    }).collect();
    assert!(streets.len()>1);
    let reverse=Game::busiest(streets.into_iter()).unwrap();
    assert_eq!((reverse.site,reverse.choice),(pick.site,pick.choice.clone()));
    assert!(Game::busiest(std::iter::empty()).is_err());
    assert!(g.street(&c,&pick.choice["lodge"],std::slice::from_ref(&pick.choice)).is_none());
    assert!(g.actors.is_empty()&&g.ledger.is_pristine());
    assert!(g.prepare_dawn(&c,0).is_err());
    let mut incomplete=selected;
    incomplete.targets.insert("place".into(),pick.choice["place"].clone());
    assert!(Game::new(&c).prepare_dawn(&c,hour).unwrap().enter(&incomplete,0).is_err());
}

#[test]
fn established_world_is_never_reopened_for_dawn(){
    let (c,_,hour)=world();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    assert_eq!(g.minute,c.at);
    assert!(g.birth.is_none());
    assert!(g.prepare_dawn(&c,hour).is_err());
}
