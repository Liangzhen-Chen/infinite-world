//! 分成约的当面交割与候场。口渴数值取自 140 日长局里失约的那一刻，其余需要归零，便于从身体分档直接推出期望。
use super::*;
use crate::day0::Day0;
use std::path::Path;

struct Case{c:County,g:Game,maker:String,worker:String,key:String,place:String,good:String,share:i128,due:i64}

impl Case{
    fn held(&self)->[i128;2]{
        [&self.maker,&self.worker].map(|id|self.g.ledger().carried(id).filter(|l|l.resource==self.good).map(|l|l.qty).sum())
    }
    fn status(&self)->&str{&terms(&self.g,&self.worker,&self.key).status}
    fn see<T>(&self,id:&str,read:impl FnOnce(&Belief<'_>)->T)->T{
        let mut b=self.g.projected(&self.c,id).unwrap();
        self.g.routes(&self.c,id,&mut b);
        read(&b)
    }
    fn step(&self,id:&str)->Option<Step>{self.see(id,|b|self.g.agreement_step(&self.c,id,b))}
    // 撑得住眼前一刻，却撑不到例行复核。
    fn pressed(&self,id:&str)->bool{self.see(id,|b|b.affords(1)&&!b.affords(b.revisit_at(self.due)-self.g.minute))}
    // 按登记的缺水分档与日耗直接算，不问决策。
    fn water(&self,id:&str)->Need{
        self.g.actors()[id].body_at(&self.c,self.g.minute).needs.iter().find(|n|n.id=="bneed_water").unwrap().clone()
    }
    fn until(&self,n:&Need,level:i64)->i64{ceiling(i128::from(level-n.severity)*i128::from(self.c.day),n.awake)}
    fn delivered(&self,before:[i128;2]){
        assert_eq!(self.status(),"fulfilled");
        assert_eq!(self.held(),[before[0]+self.share,before[1]-self.share]);
        self.g.verify_invariants(&self.c).unwrap();
    }
}

fn terms<'a>(g:&'a Game,id:&'a str,key:&str)->&'a crate::game::Agreement{
    g.personal_agreements(id).find(|r|r.id==key).unwrap()
}

// 两户外村人在集市立约，雇工已在公共田里采满并带货回到集市。away 表示雇主此刻还在田边。
fn collected(maker_water:i64,worker_water:i64,away:bool)->Case{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    for r in c.residents.values_mut(){for n in &mut r.body.needs{n.severity=0;}}
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let outlying=|id:&str|{
        let r=&c.residents[id];
        let market=r.market.as_ref()?;
        (g.actors()[id].able(&c)&&c.places[r.home.as_ref()?].town!=c.places[market].town).then_some(market)
    };
    let (maker,worker,place,point,good)=c.residents.keys().find_map(|maker|{
        let place=outlying(maker)?;
        let (point,goods)=g.commission_sources(&c,&g.perceive(&c,maker)).into_iter().next()?;
        let worker=c.residents.keys().find(|id|outlying(id)==Some(place)&&!g.actors()[id.as_str()].shares_household(&g.actors()[maker.as_str()]))?;
        Some((maker.clone(),worker.clone(),place.clone(),point,goods[0].clone()))
    }).expect("two outlying households sharing a market");
    for (id,level) in [(&maker,maker_water),(&worker,worker_water)]{
        c.residents.get_mut(id).unwrap().body.needs.iter_mut().find(|n|n.id=="bneed_water").unwrap().severity=level;
    }
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let speed=c.residents[&maker].body.speed;
    let (site,pos)=(g.actors()[&maker].site().clone(),g.actors()[&maker].pos().clone());
    let (_,market)=c.walk(&site,&pos,&place,g.minute,speed).unwrap();
    let (_,field)=c.walk(&place,&market,&point,g.minute,speed).unwrap();
    for id in [&maker,&worker]{g.land(&c,id,place.clone(),market.clone(),None);}
    let mut s=Selection::default();
    s.targets.extend([("source".into(),point.clone()),("want".into(),good.clone())]);
    s.numbers.extend([("qty".into(),4),("reward".into(),1),("minutes".into(),c.day),("duration".into(),2*c.day)]);
    let key=g.mutate_obligation(&c,&maker,"obligation.post",&s).unwrap()["id"].as_str().unwrap().to_owned();
    let mut accept=Selection::default();
    accept.targets.insert("id".into(),key.clone());
    g.mutate_obligation(&c,&worker,"obligation.accept",&accept).unwrap();
    g.land(&c,&worker,point.clone(),field.clone(),None);
    if away{g.land(&c,&maker,point,field,None);}
    while terms(&g,&worker,&key).remaining>0{
        let b=g.projected(&c,&worker).unwrap();
        let Some(Step::Work(work,dt,_))=g.agreement_step(&c,&worker,&b) else{panic!("no harvest")};
        drop(b);
        let end=g.minute+dt;
        g.begin_commission(&c,&worker,work,end,&key).unwrap();
        g.minute=end;
        g.settle(&c,&worker).unwrap();
    }
    g.land(&c,&worker,place.clone(),market,None);
    let due=terms(&g,&worker,&key).deadline_minute.unwrap();
    Case{c,g,maker,worker,key,place,good,share:3,due}
}

#[test]
fn a_parched_worker_hands_over_to_the_waiting_issuer_at_once(){
    let mut case=collected(0,45_000_000,false);
    assert!(case.pressed(&case.worker));
    let before=case.held();
    assert!(matches!(case.step(&case.worker),Some(Step::Submit(..))),"held the goods in front of the issuer");
    case.g.decide(&case.c,case.worker.as_str()).unwrap();
    case.delivered(before);
}

#[test]
fn a_parched_issuer_stays_the_moment_the_waiting_worker_needs(){
    let mut case=collected(45_000_000,0,true);
    let (place,now)=(case.place.clone(),case.g.minute);
    let pos=case.g.actors()[&case.worker].pos().clone();
    let before=case.held();
    case.g.land(&case.c,&case.maker,place,pos,None);
    assert!(case.pressed(&case.maker));
    let Some(Step::Meet(until))=case.step(&case.maker) else{panic!("left the waiting worker")};
    assert!(until>now);
    case.g.decide(&case.c,case.maker.as_str()).unwrap();
    case.g.decide(&case.c,case.worker.as_str()).unwrap();
    case.delivered(before);
}

#[test]
fn waiting_for_the_other_party_lasts_until_thirst_reaches_its_first_stage(){
    // 刚有感觉。补给点往返赶不及在第一档前回来，提前动身也免不了到档，只会白白错过对方。
    let case=collected(0,5_200_000,true);
    let n=case.water(&case.worker);
    let (feel,first)=(n.feel.unwrap(),n.marks[0]);
    assert!(n.severity>=feel&&n.severity<first,"{} {feel} {first}",n.severity);
    let nearest=case.see(&case.worker,|b|b.trips.iter().filter(|t|!t.hidden&&t.place!=case.place&&b.known_at(t,b.view.body.needs.iter().position(|x|x.id==n.id).unwrap()).is_some())
        .map(|t|t.minutes).min().unwrap());
    let left=case.until(&n,first);
    println!("WAIT nearest={nearest} left={left}");
    let Some(Step::Meet(until))=case.step(&case.worker) else{panic!("walked off on the first hint of thirst")};
    assert!(until>case.g.minute&&until<=case.g.minute+left);

    // 已到第一档，对方仍不在，先去补给。
    let late=collected(0,first,true);
    assert!(matches!(late.step(&late.worker),Some(Step::Seek(Action::Walk{..},..))));
}

#[test]
fn a_far_well_is_left_only_once_thirst_is_quenched(){
    // 已过第一档，一肚子水压不回感觉线以下。带着渴意走回去，到场又得折返。
    let mut case=collected(0,30_000_000,true);
    let id=case.worker.clone();
    // 集上就近认得公井。远井取本人村里熟悉的那口：人在本村时认不到集上的公井。
    let (well,landing,back)=case.see(&id,|b|{
        let Some(Step::Seek(Action::Walk{..},..))=case.g.agreement_step(&case.c,id.as_str(),b) else{panic!("no known well")};
        let need=b.view.body.needs.iter().position(|n|n.id=="bneed_water").unwrap();
        let far=b.trips.iter().filter(|t|!t.hidden&&t.common&&t.town==b.town&&t.town!=case.c.geo.town[b.location.0]
            &&b.known_at(t,need).is_some()).max_by_key(|t|t.minutes).expect("a familiar well at home");
        let (place,landing)=(far.place.to_owned(),far.landing.clone());
        let back=case.c.walk(&place,&landing,&case.place,case.g.minute,b.view.speed).unwrap().0;
        (place,landing,back)
    });
    assert!(back>=30,"far well {back}");
    case.g.land(&case.c,&id,well,landing,None);
    let (began,mut drinks)=(case.g.minute,0);
    loop{
        assert!(case.g.minute-began<case.c.day);
        let until=match case.step(&id){
            Some(Step::Meet(until))=>until,
            Some(Step::Go(action@Action::Ingest{..},dt))=>{
                drinks+=1;
                let end=case.g.minute+dt;
                case.g.begin(&case.c,&id,action,end).unwrap();
                end
            }
            Some(Step::Go(Action::Walk{place,..},_))=>{assert_eq!(place,case.place);break;}
            _=>panic!("neither drank, rested nor returned"),
        };
        assert!(until>case.g.minute);
        case.g.advance(&case.c,until,None).unwrap();
    }
    let n=case.water(&id);
    println!("QUENCH drinks={drinks} minutes={} back={back} severity={} feel={:?}",case.g.minute-began,n.severity,n.feel);
    assert!(drinks>1&&n.severity<n.feel.unwrap());
    // 一趟歇完，比再跑一个来回省时。
    assert!(case.g.minute-began<2*back);
}
