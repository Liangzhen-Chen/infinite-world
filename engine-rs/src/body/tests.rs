//! 动态身体状态的规则核验。期望值由数据表与逐分钟定义独立推出，局面都从真实开局取。
use super::{afflict::*,status::{CauseId,PartIdx,StatusDefId},*};
use crate::{data::County,game::{Action,Game},index::Person,ledger::DENIED};
use serde_json::json;

const CUT:&str="status_cut";
const BLEEDING:&str="status_bleeding";
const BLOOD:&str="status_bloodloss";
const ROT:&str="status_wound_rot";
const AROUSAL:&str="status_arousal";
const LEG:&str="bpart_leg_l";

fn open()->(County,Game,Person){
    let mut day=crate::day0::Day0::load("../world".as_ref(),"target/day0".as_ref()).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
    let i=g.actors().ids().find(|&i|!g.actors()[i].lost&&!g.actors()[i].outside()&&g.actors()[i].able(&c)
        &&g.actors()[i].autonomous.is_some()&&g.actors()[i].activity().is_none()).unwrap();
    (c,g,i)
}
fn copy(c:&County,g:&Game)->Game{
    let mut out:Game=serde_json::from_value(json!(g)).unwrap();
    out.restore_indexes(c).unwrap();
    out
}
fn at(c:&County,b:&Body,part:&str)->Option<PartIdx>{
    Some(PartIdx(c.statuses.plan(&b.species).iter().position(|p|p.id==part).unwrap() as u16))
}
fn def(id:&str)->StatusDefId{StatusDefId(id.into())}
fn gain(id:&str,part:Option<PartIdx>,percent:i64)->StatusDelta{
    StatusDelta::Open{def:def(id),part,severity:percent*(UNIT/100),cause:CauseId("test".into())}
}
fn hurt(c:&County,g:&mut Game,i:Person,deltas:&[StatusDelta])->AfflictOutcome{
    let now=g.minute;
    let out=afflict(c,g,i,now,deltas,false).unwrap();
    g.actors()[i].body.verify_statuses(&c.statuses,g.minute).unwrap();
    out
}
fn severity(b:&Body,id:&str)->i64{b.statuses.iter().filter(|r|r.def.0==id).map(|r|r.severity).sum()}

#[test]
fn atls_class3_never_incapacitates_class4_does(){
    let (c,g,i)=open();
    let limit=UNIT/10*4;
    let lose=|n:i64|{
        let mut g=copy(&c,&g);
        let now=g.minute;
        let _outcome=afflict(&c,&mut g,i,now,&[StatusDelta::Open{def:def(BLOOD),part:None,severity:n,cause:CauseId("test".into())}],false).unwrap();
        let a=&g.actors()[i];
        (a.incapacity(&c),a.body.fatal(),a.motion(&c,&a.body).stride)
    };
    let sound=lose(1);
    assert_eq!((sound.0,sound.1),(None,false));
    // 三级从头到四成整都清醒，只是走不快。
    for n in [UNIT/10*3+UNIT/1000,UNIT/100*35,limit]{
        let (down,dead,stride)=lose(n);
        assert_eq!((down,dead),(None,false),"{n}");
        assert!(stride<sound.2);
    }
    for n in [limit+UNIT/1000,UNIT/100*45]{assert_eq!(lose(n).0,Some("why_unconscious"),"{n}");}
    assert!(!lose(UNIT/2-1).1&&lose(UNIT/2).1);
}

// 逐分钟照定义走：每分钟按当刻所在的档取速率，失血再加各处出血。与引擎的一次跨越互不相借。
fn by_minute(c:&County,b:&Body,minutes:i64)->Vec<(String,i64)>{
    let plan=c.statuses.plan(&b.species);
    let mut rows:Vec<_>=b.statuses.iter().map(|r|(r.def.0.clone(),r.part,r.severity)).collect();
    for _ in 0..minutes{
        let stage=|id:&str,s:i64|c.statuses.defs[id].stages.iter().filter(|x|x.floor<=s).last().unwrap();
        let flow:i64=rows.iter().filter_map(|(id,p,s)|Some(ratio(stage(id,*s).bleed,plan[usize::from((*p)?.0)].perfusion,UNIT))).sum();
        for (id,_,s) in &mut rows{
            let extra=if c.statuses.defs[id.as_str()].blood_volume{flow}else{0};
            *s=(*s+stage(id,*s).rate+extra).max(0);
        }
        rows.retain(|r|r.2>0);
    }
    rows.into_iter().map(|(id,_,s)|(id,s)).collect()
}

#[test]
fn wound_clotting_piecewise_constant_matches_minute_step(){
    let (c,mut g,i)=open();
    let leg=at(&c,&g.actors()[i].body,LEG);
    let head=at(&c,&g.actors()[i].body,"bpart_head");
    let _outcome=hurt(&c,&mut g,i,&[gain(CUT,leg,45),gain(BLEEDING,leg,38),gain(BLEEDING,head,31),gain(ROT,leg,19),gain(AROUSAL,None,90)]);
    let start=g.actors()[i].body.clone();
    assert_eq!(start.statuses.iter().filter(|r|r.def.0==BLOOD).count(),1,"bleeding opens a blood loss row");
    let mut at_once=start.clone();
    at_once.settle_statuses(&c.statuses,120);
    for steps in [vec![1;120],vec![7,53,1,59],vec![119,1]]{
        let mut b=start.clone();
        for n in steps{b.settle_statuses(&c.statuses,n);b.verify_statuses(&c.statuses,g.minute).unwrap();}
        assert_eq!(b.statuses,at_once.statuses);
        assert!(b.marks==at_once.marks);
    }
    let expected=by_minute(&c,&start,120);
    assert_eq!(at_once.statuses.iter().map(|r|(r.def.0.clone(),r.severity)).collect::<Vec<_>>(),expected);
    assert!(severity(&at_once,BLOOD)>0&&!at_once.fatal());
    // 途中确实换过档：腿上的出血从中档凝到了渗血，应激已经退尽。
    let ooze=|b:&Body|b.statuses.iter().find(|r|r.def.0==BLEEDING&&r.part==leg).unwrap().stage;
    assert_eq!((ooze(&start),ooze(&at_once),severity(&at_once,AROUSAL)),(1,0,0));
    // 血会自己补回来，行随之消失。
    let mut later=at_once.clone();
    later.settle_statuses(&c.statuses,30*c.day);
    assert_eq!(severity(&later,BLOOD)+severity(&later,BLEEDING),0);
    // 大出血致死的时刻，预判与逐分钟推进一致，此后不再变。
    let _outcome=hurt(&c,&mut g,i,&[gain(BLEEDING,leg,99)]);
    let b=g.actors()[i].body.clone();
    let due=b.marks.as_ref().unwrap().lethal.unwrap();
    let mut step=b.clone();
    for n in 1..=due{step.settle_statuses(&c.statuses,1);assert_eq!(step.fatal(),n==due,"{n}");}
    let mut jump=b.clone();
    jump.settle_statuses(&c.statuses,due+10*c.day);
    assert_eq!(jump.statuses,step.statuses);
}

fn busy(c:&County,g:&mut Game)->Person{
    loop{
        assert!(g.minute<c.at+2*c.day,"nobody set out");
        assert_eq!(g.step(c,1)["result"],"ok");
        let found=g.actors().ids().find(|&i|g.actors()[i].activity().as_ref().is_some_and(|x|
            matches!(x.action,Action::Work{..})&&x.started<g.minute&&x.due>g.minute+5));
        if let Some(i)=found{return i;}
    }
}

#[test]
fn rejected_affliction_preserves_projection_and_all_side_effects(){
    let (c,mut g,i)=open();
    let id=g.actors().name(i).to_owned();
    let start=g.minute;
    let leg=at(&c,&g.actors()[i].body,LEG);
    assert_eq!(hurt(&c,&mut g,i,&[gain(BLEEDING,leg,38)]),AfflictOutcome::Settled);
    g.begin(&c,&id,Action::Wait,start+c.parameters.tick).unwrap();
    let anchored=(start+1..start+4).find(|&t|t%c.parameters.tick!=0&&(t+1)%c.parameters.tick!=0).unwrap();
    g.advance(&c,anchored,None).unwrap();
    g.metabolic(&c,i).unwrap();
    assert!(g.actors()[i].anchor.is_some());
    let minute=anchored+1;
    g.advance(&c,minute,None).unwrap();
    assert!(g.actors()[i].settled<minute&&g.actors()[i].anchor.is_some());

    let before=json!(g);
    let metrics=json!(g.metrics);
    let marks=g.actors()[i].body.marks.clone();
    let rev=g.actors()[i].body.ability_rev;
    let good=gain(CUT,leg,10);
    let bad=StatusDelta::Need{index:g.actors()[i].body.needs.len(),by:1};
    for deltas in [[bad.clone(),good.clone()],[good.clone(),bad]]{
        assert_eq!(afflict(&c,&mut g,i,minute,&deltas,true),Err(DENIED));
        assert_eq!(json!(g),before);
        assert_eq!(json!(g.metrics),metrics);
        assert_eq!(g.actors()[i].body.marks,marks);
        assert_eq!(g.actors()[i].body.ability_rev,rev);
    }

    let projected=g.actors()[i].body_at(&c,minute);
    assert_eq!(afflict(&c,&mut g,i,minute,&[good],true),Ok(AfflictOutcome::Settled));
    let a=&g.actors()[i];
    assert_eq!(a.settled,minute);
    assert!(a.anchor.is_none()&&a.activity().is_some());
    assert_eq!(a.body.needs,projected.needs);
    assert!(a.body.ability_rev>rev&&severity(&a.body,CUT)>0);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn afflict_commits_anchor_and_interrupts_once(){
    let (c,mut g,_)=open();
    let i=busy(&c,&mut g);
    let minute=g.minute;
    let whole=g.actors()[i].body_at(&c,minute);
    // 一条不成立，整批不写。
    let before=json!(g);
    let leg=at(&c,&whole,LEG);
    for bad in [gain("status_nobody_knows",None,10),gain(CUT,None,10),gain(BLOOD,leg,10),gain(CUT,Some(PartIdx(99)),10),gain(CUT,leg,0),
        StatusDelta::Shift{def:def(CUT),part:leg,by:1},StatusDelta::Need{index:99,by:1}]{
        let mut copy=copy(&c,&g);
        assert_eq!(afflict(&c,&mut copy,i,minute,&[bad],true),Err(DENIED));
        let (now,was)=(&copy.actors()[i],&g.actors()[i]);
        assert!(now.body.is_plain()&&now.activity().is_some()&&json!(now.body_at(&c,minute))==json!(was.body_at(&c,minute)));
    }
    assert_eq!(json!(g),before);
    assert_eq!(afflict(&c,&mut g,i,minute-1,&[],true),Err(DENIED));

    // 小伤不停手，身体结到此刻，需求与只读投影逐位相同。
    assert_eq!(hurt(&c,&mut g,i,&[gain(CUT,leg,10)]),AfflictOutcome::Settled);
    let a=&g.actors()[i];
    assert!(a.activity().is_some()&&a.settled==minute);
    assert_eq!(a.body.needs,whole.needs);
    let rev=a.body.ability_rev;
    // 失血四级当场停下，成果与平常中断一样，只结算一次。
    let mut stopped=copy(&c,&g);
    let usual=stopped.interrupt(&c,&g.names()[i.0]).unwrap();
    let AfflictOutcome::Halted(facts)=hurt(&c,&mut g,i,&[gain(BLOOD,None,42)]) else{panic!("still working")};
    assert!(g.actors()[i].activity().is_none()&&g.actors()[i].body.ability_rev>rev);
    assert_eq!(facts,usual);
    let mass=stopped.ledger().mass(&c,&g.names()[i.0]);
    assert_eq!(g.ledger().mass(&c,&g.names()[i.0]),mass);
    assert_eq!(hurt(&c,&mut g,i,&[StatusDelta::Shift{def:def(BLOOD),part:None,by:1}]),AfflictOutcome::Settled);
    assert_eq!(g.ledger().mass(&c,&g.names()[i.0]),mass);
    // 致死只报给调用者，本人不在此处了结。
    assert_eq!(hurt(&c,&mut g,i,&[gain(BLOOD,None,42)]),AfflictOutcome::NeedTerminate);
    assert!(g.actors()[i].body.fatal()&&!g.actors()[i].lost);
}

#[test]
fn part_damage_reaches_ability_and_treatment_reverses_it(){
    let (c,mut g,i)=open();
    let sound=g.actors()[i].body.clone();
    let leg=at(&c,&sound,LEG);
    let stride=|g:&Game|g.actors()[i].motion(&c,&g.actors()[i].body).stride;
    let whole=stride(&g);
    let mut fresh=copy(&c,&g);
    let _outcome=hurt(&c,&mut g,i,&[gain(CUT,leg,50)]);
    // 一条腿折一半，两腿各占一半，步速剩四分之三。
    let half=c.statuses.defs[CUT].stages[1].loss;
    assert_eq!(part_integrity(&c,&g.actors()[i].body,leg.unwrap()),UNIT-half);
    let slowed=stride(&g);
    assert!((slowed-whole*3/4).abs()<=whole/1000,"{slowed} {whole}");
    assert!(derived_pain(&c,&g.actors()[i].body)>0&&!external_signs(&c,&g.actors()[i].body).is_empty());
    assert_eq!(felt_symptoms(&c,&g.actors()[i].body),g.actors()[i].body.symptoms());
    // 上臂没了，手也就没了。
    let (arm,hand)=(at(&c,&sound,"bpart_arm_l"),at(&c,&sound,"bpart_hand_l").unwrap());
    let mut maimed=copy(&c,&g);
    let _outcome=hurt(&c,&mut maimed,i,&[gain(CUT,arm,100),gain(CUT,arm,100)]);
    assert_eq!(part_integrity(&c,&maimed.actors()[i].body,hand),0);
    // 清创降档，改速率到下次换档为止。血流不会因此越流越凶。
    let _outcome=hurt(&c,&mut g,i,&[StatusDelta::Shift{def:def(CUT),part:leg,by:-UNIT/100*20},StatusDelta::Pace{def:def(CUT),part:leg,by:-10}]);
    assert_eq!(part_integrity(&c,&g.actors()[i].body,leg.unwrap()),UNIT-c.statuses.defs[CUT].stages[0].loss);
    assert_eq!(g.actors()[i].body.statuses[0].rate,c.statuses.defs[CUT].stages[0].rate-10);
    let _outcome=hurt(&c,&mut g,i,&[gain(BLEEDING,leg,50)]);
    for (id,part) in [(BLEEDING,leg),(BLOOD,None)]{
        assert_eq!(afflict(&c,&mut g,i,c.at,&[StatusDelta::Pace{def:def(id),part,by:UNIT}],false),Err(DENIED));
    }
    // 重塑清掉所有伤病，与没受过伤的人重塑后一样。
    for g in [&mut g,&mut fresh]{let _outcome=hurt(&c,g,i,&[StatusDelta::Rebuild]);}
    assert!(g.actors()[i].body.is_plain());
    assert_eq!(json!(g.actors()[i].body),json!(fresh.actors()[i].body));
}

#[test]
fn arousal_excluded_from_choice_and_view(){
    let (c,mut g,_)=open();
    // 正在干活的居民停下来重新打算。同一局面各自打算一次，选出的活动须相同。
    let i=busy(&c,&mut g);
    g.interrupt(&c,&g.names().clone()[i.0]).unwrap();
    let choice=|g:&Game|{let mut g=copy(&c,g);g.decide(&c,&g.names().clone()[i.0]).unwrap();json!(g.actors()[i].activity())};
    let leg=at(&c,&g.actors()[i].body,LEG);
    let id=g.names()[i.0].clone();
    let seen=|g:&Game|{
        let v=g.local_goods(&c,&id);
        let a=&g.actors()[i];
        let skills:Vec<_>=v.body.skills.keys().map(|k|a.score(&c,k,g.minute)).collect();
        (json!(&*v.body),v.motion,v.symptoms().to_vec(),skills,a.incapacity(&c),a.body.alarm(c.day,false,true),choice(g))
    };
    // 先空写一次，把身体结到此刻，两边只差应激这一行。
    let _outcome=hurt(&c,&mut g,i,&[]);
    let calm=seen(&g);
    assert!(!calm.6.is_null(),"nothing chosen");
    let _outcome=hurt(&c,&mut g,i,&[gain(AROUSAL,None,90)]);
    assert_eq!(seen(&g),calm);
    let m=crate::motion::arousal(&c,&g.actors()[i].body);
    assert!(m.view_cone>0&&m.radius>0&&m.fine_manipulation>0&&m.analgesia>0);
    // 镇痛只压住疼的感觉，伤没有变轻。
    let pain=|on:bool|{
        let mut g=copy(&c,&g);
        let calmer=[StatusDelta::Shift{def:def(AROUSAL),part:None,by:-UNIT}];
        if !on{let _outcome=hurt(&c,&mut g,i,&calmer);}
        let _outcome=hurt(&c,&mut g,i,&[gain(CUT,leg,50)]);
        let b=&g.actors()[i].body;
        (derived_pain(&c,b),part_integrity(&c,b,leg.unwrap()))
    };
    let (numb,plain)=(pain(true),pain(false));
    assert!(numb.0<plain.0&&numb.1==plain.1);
}

#[test]
fn latent_infection_not_visible_to_self(){
    let (c,mut g,i)=open();
    let leg=at(&c,&g.actors()[i].body,LEG);
    let id=g.names()[i.0].clone();
    let view=|g:&Game|{let v=g.local_goods(&c,&id);(json!(&*v.body),v.motion,v.symptoms().to_vec(),v.body.is_plain())};
    let (healthy,alarm)=(view(&g),g.actors()[i].body.alarm(c.day,false,true));
    let _outcome=hurt(&c,&mut g,i,&[gain(ROT,leg,5)]);
    assert_eq!(view(&g),healthy);
    // 潜伏期也不能借提醒时刻透露出去。发热之后才有提醒。
    let b=&g.actors()[i].body;
    assert_eq!(b.symptoms(),[]);
    let onset=b.marks.as_ref().unwrap().next.unwrap();
    assert_eq!(b.marks.as_ref().unwrap().alarm,Some(onset),"fever is the first thing felt");
    assert!(alarm.is_none_or(|n|b.alarm(c.day,false,true).unwrap()<=n));
    let mut later=b.clone();
    later.settle_statuses(&c.statuses,onset-1);
    assert_eq!(later.symptoms(),[]);
    later.settle_statuses(&c.statuses,1);
    assert!(later.symptoms().iter().any(|s|s.id=="symptom_fever"));
    // 看得见的身体里没有病名、严重度与将来的时刻。
    let shown=later.subjective().unwrap();
    assert!(shown.is_plain()&&!shown.fatal()&&shown.marks.as_ref().is_some_and(|m|m.next.is_none()&&m.alarm.is_none()&&m.lethal.is_none()));
    assert_eq!(shown.symptoms(),later.symptoms());
}

#[test]
fn statuses_empty_save_bytes_identical(){
    let (c,mut g,i)=open();
    let body=json!(g.actors()[i].body);
    for key in ["statuses","constitution","ability_rev","marks"]{assert!(body.get(key).is_none(),"{key}");}
    let saved=g.blocks(&c).unwrap();
    let leg=at(&c,&g.actors()[i].body,LEG);
    let _outcome=hurt(&c,&mut g,i,&[gain(CUT,leg,50),gain(AROUSAL,None,50)]);
    assert!(g.blocks(&c).unwrap()!=saved);
    let _outcome=hurt(&c,&mut g,i,&[StatusDelta::Shift{def:def(CUT),part:leg,by:-UNIT},StatusDelta::Shift{def:def(AROUSAL),part:None,by:-UNIT}]);
    assert!(g.actors()[i].body.is_plain());
    assert!(g.blocks(&c).unwrap()==saved,"healed body must leave no trace in the save");
}

#[test]
fn body_dynamic_statuses_roundtrip(){
    let (c,mut g,i)=open();
    let leg=at(&c,&g.actors()[i].body,LEG);
    let _outcome=hurt(&c,&mut g,i,&[gain(CUT,leg,50),gain(CUT,leg,20),gain(BLEEDING,leg,70),gain(ROT,leg,10),gain(BLOOD,None,20),gain(AROUSAL,None,50)]);
    g.patient(i).body.constitution=Some(ConstitutionKey(c.statuses.constitutions.keys().next().unwrap().clone()));
    let blocks=g.blocks(&c).unwrap();
    let mut read=Game::from_blocks(&c,&blocks).unwrap();
    read.restore_indexes(&c).unwrap();
    read.verify_invariants(&c).unwrap();
    assert!(read.blocks(&c).unwrap()==blocks);
    let (a,b)=(&g.actors()[i].body,&read.actors()[i].body);
    assert_eq!((&a.statuses,&a.constitution),(&b.statuses,&b.constitution));
    // 读档后的提醒、危急与致死时刻照旧，往后走也一致。
    assert!(a.marks==b.marks&&a.marks.as_ref().unwrap().lethal.is_some());
    let (mut a,mut b)=(a.clone(),b.clone());
    while !a.fatal(){
        for asleep in [false,true]{
            assert_eq!(a.alarm(c.day,asleep,true),b.alarm(c.day,asleep,true));
            assert_eq!(a.crisis(c.day,asleep),b.crisis(c.day,asleep));
        }
        a.settle_statuses(&c.statuses,1);b.settle_statuses(&c.statuses,1);
        assert_eq!((a.fatal(),&a.statuses),(b.fatal(),&b.statuses));
    }
    // 坏档一律报出。
    let refuse=|change:&dyn Fn(&mut Body)|{
        let mut bad=Game::from_blocks(&c,&blocks).unwrap();
        change(&mut bad.patient(i).body);
        bad.restore_indexes(&c).is_err()||bad.verify_invariants(&c).is_err()
    };
    assert!(!refuse(&|_|{}));
    assert!(refuse(&|b|b.statuses.swap(0,1)));
    assert!(refuse(&|b|b.statuses[0].onset=c.at+1));
    assert!(refuse(&|b|b.statuses[0].severity=-1));
    assert!(refuse(&|b|b.statuses[0].seq=b.statuses[1].seq));
    assert!(refuse(&|b|b.constitution=Some(ConstitutionKey("constitution_none".into()))));
    let stale=|change:&dyn Fn(&mut Body)|{let mut b=read.actors()[i].body.clone();change(&mut b);b.verify_statuses(&c.statuses,c.at).is_err()};
    assert!(!stale(&|_|{}));
    assert!(stale(&|b|b.marks=None));
    assert!(stale(&|b|b.statuses[0].part=Some(PartIdx(99)))&&stale(&|b|b.statuses[0].def.0="status_none".into()));
    assert!(stale(&|b|{let mut twin=b.statuses.iter().find(|r|r.def.0==BLOOD).unwrap().clone();twin.seq=99;
        let k=b.statuses.iter().position(|r|r.def.0==BLOOD).unwrap();b.statuses.insert(k+1,twin);b.restore_marks(&c.statuses);}));
}

#[test]
fn constitution_trades_one_ability_for_another(){
    let (c,mut g,i)=open();
    let plain=g.actors()[i].body.clone();
    let values=|b:&Body|crate::motion::AbilityEvaluator::evaluate(&c,b,None).into_owned();
    for key in c.statuses.constitutions.keys(){
        g.patient(i).body.constitution=Some(ConstitutionKey(key.clone()));
        let gifted=values(&g.actors()[i].body);
        assert!(gifted.iter().zip(values(&plain)).any(|(a,b)|*a<b),"{key} has no cost");
    }
}

// 字段对外私有，跨模块写不进来；身体模块内再逐文件核对。
#[test]
fn only_whitelisted_writers_touch_statuses(){
    fn walk(dir:&std::path::Path,out:&mut Vec<std::path::PathBuf>){
        for e in std::fs::read_dir(dir).unwrap(){
            let p=e.unwrap().path();
            if p.is_dir(){walk(&p,out);}else if p.extension().is_some_and(|x|x=="rs"){out.push(p);}
        }
    }
    let mut files=vec![];
    walk("src".as_ref(),&mut files);
    let body=std::fs::read_to_string("src/body.rs").unwrap();
    assert!(body.contains("\n    statuses: Vec<StatusRow>,"),"the field must stay private");
    let writes=|text:&str|{
        let dense:String=text.lines().filter(|l|!l.trim_start().starts_with("//")).flat_map(str::chars).filter(|x|!x.is_whitespace()).collect();
        dense.match_indices(".statuses").filter(|&(at,m)|{
            let (head,tail)=(&dense[..at],&dense[at+m.len()..]);
            head.ends_with("&mutself")||head.ends_with("&mutbody")||head.ends_with("&mutb")||tail.starts_with('=')&&!tail.starts_with("==")
                ||[".push",".insert",".retain",".clear",".sort",".remove",".iter_mut",".swap",".extend",".drain",".truncate",".last_mut",".get_mut"].iter().any(|w|tail.starts_with(w))
        }).count()
    };
    let mut writers:Vec<_>=files.iter().filter(|p|!p.ends_with("body/tests.rs"))
        .filter(|p|writes(&std::fs::read_to_string(p).unwrap())>0).map(|p|p.to_str().unwrap().replace('\\',"/")).collect();
    writers.sort();
    assert_eq!(writers,["src/body.rs","src/body/afflict.rs"]);
    // 正文里只有结算、回写与主观副本三处动它。
    let start=body.find("    pub(crate) fn settle_statuses").unwrap();
    let end=start+body[start..].find("\n    pub(crate) fn symptoms").unwrap();
    assert_eq!(writes(&body),writes(&body[start..end]));
}
