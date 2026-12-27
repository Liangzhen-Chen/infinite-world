use super::*;
use crate::day0::Day0;
use std::path::Path;

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

#[test]
fn repeated_reports_do_not_reinforce_or_disclose_other_recollections(){
    let c=county();
    let mut g=Game::new(&c);
    g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
    // 选同处的四人，只有第一人亲自去过一个家里看不到的取用点。
    let (people,tap,point,landing)=g.actors().ids().find_map(|i|{
        let a=&g.actors()[i];
        let people:Vec<_>=g.actors().ids().filter(|&j|!g.actors()[j].away()&&g.actors()[j].site()==a.site()
            &&g.actors()[j].recall.stock.is_empty()&&g.actors()[j].recall.markets.is_empty())
            .take(4).collect();
        if people.len()!=4||people[0]!=i{return None;}
        for (k,near) in c.geo.nearby.iter().enumerate(){
            let Some(&tap)=near.iter().find(|t|!c.geo.nearby[a.location().0].contains(t)) else{continue};
            let point=c.geo.name(Site(k));
            if let Ok((_,landing))=c.walk(a.site(),a.pos(),point,g.minute,a.body.speed){
                return Some((people,tap,point,landing));
            }
        }
        None
    }).expect("four people within sight and a reachable resource");
    let [a,b,d,outside]:[Person;4]=people.try_into().unwrap();
    let names=[a,b,d].map(|i|g.actors().name(i).to_owned());
    let site=g.actors()[a].site().clone();
    let home=g.actors()[a].pos().clone();
    let minute=g.minute;
    g.land(&c,&names[0],point.to_owned(),landing.clone(),None);
    g.public_facts(&c,&names[0],true);
    let src=c.geo.source(tap).1;
    let n=g.ledger().reserves()[&src.unit][&src.stock];
    g.land(&c,&names[0],site,home,None);
    let bystander=serde_json::to_vec(&g.actors()[outside].recall).unwrap();
    let private=|g:&Game|{
        let r=&g.actors()[d].recall;
        serde_json::to_vec(&(&r.kin,&r.prices,&r.people,&r.terms,&r.deals,&r.contracts)).unwrap()
    };
    let before=private(&g);
    g.tell(&c,a,b);
    g.tell(&c,b,d);
    let r=&g.actors()[d].recall;
    assert_eq!(r.draw(tap,&c.parameters,minute),Some(n));
    assert_eq!(&*r.origins.stock[&tap],&[Hop{speaker:Some(a),received:minute},Hop{speaker:Some(b),received:minute}]);
    let blocks=g.blocks(&c).unwrap();
    let mut saved=Game::from_blocks(&c,&blocks).unwrap();
    saved.restore_indexes(&c).unwrap();
    assert!(saved.blocks(&c).unwrap()==blocks);
    for world in [&mut g,&mut saved]{
        world.tell(&c,b,d);
        world.tell(&c,d,a);
        assert!(world.blocks(&c).unwrap()==blocks);
        world.tell(&c,a,d);
        let r=&world.actors()[d].recall;
        assert_eq!(&*r.origins.stock[&tap],&[Hop{speaker:Some(a),received:minute}]);
        assert_eq!(r.draw(tap,&c.parameters,minute+c.parameters.stability),Some(n));
        assert_eq!(r.draw(tap,&c.parameters,minute+c.parameters.stability+1),None);
        assert_eq!(private(world),before);
        assert_eq!(serde_json::to_vec(&world.actors()[outside].recall).unwrap(),bystander);
        let mut swept=world.actors()[d].clone();
        swept.forget_lapsed(&c.parameters,minute+c.parameters.stability+1);
        assert!(!swept.recall.origins.stock.contains_key(&tap));
        world.land(&c,&names[2],point.to_owned(),landing.clone(),None);
        world.public_facts(&c,&names[2],true);
        world.tell(&c,b,d);
        let r=&world.actors()[d].recall;
        assert!(!r.origins.stock.contains_key(&tap));
        assert_eq!(r.stock.iter().find(|f|f.key==tap).unwrap().time.repeats,0);
    }
    assert!(g.blocks(&c).unwrap()==saved.blocks(&c).unwrap());
}

#[test]
fn a_reinforced_observation_cannot_lend_its_lifetime_to_a_report(){
    let c=county();
    let p=&c.parameters;
    let mut t=Trace{minute:c.at,repeats:0};
    t.revisit(p,c.at+1);
    let last=t.minute+p.stability;
    assert!(t.fresh(p,last+1));
    assert_eq!(t.relayed(p,last).unwrap().repeats,0);
    assert!(t.relayed(p,last+1).is_none());
    assert!(t.relayed(p,c.at).is_none());
    assert!(!t.fresh(p,i64::MIN));
    let mut old=Trace{minute:0,repeats:u32::MAX};
    old.revisit(p,i64::MAX);
    assert_eq!(old.minute,i64::MAX);
    assert_eq!(old.repeats,u32::MAX);
}
