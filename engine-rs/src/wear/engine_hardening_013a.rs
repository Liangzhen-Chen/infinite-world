use super::*;

#[test]
fn cold_sleep_away_cannot_draw_from_the_home_fire(){
    use crate::{day0::Day0,game::Action};
    use std::path::Path;
    let mut d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut d).unwrap();
    let (id,r)=c.residents.iter().find(|(_,r)|!r.body.household.is_empty()).unwrap();
    let home=&r.place;
    let owner=&r.body.household[0];
    let outdoors=c.places[home].town.as_ref().unwrap();
    let guest=&c.residents.values().find(|other|other.place!=*home&&c.places[&other.place].town.as_ref()==Some(outdoors)
        &&c.places[&other.place].structure.as_ref().is_some_and(|s|s.roofed)).unwrap().place;
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let span=c.usage.home.minutes(&c,&src.product).unwrap();
    let night=|c:&County,site:&str,fuel:bool|{
        let mut g=Game::new(c);
        g.resident_start(c,c.residents.keys().cloned().collect()).unwrap();
        if fuel{
            g.post(c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),
                qty:1,to:Some((owner.clone(),Some(home.clone())))}]).unwrap();
        }
        if site!=home{g.land(c,id,site.into(),c.arrive(id,site,g.minute).unwrap(),None);}
        let end=g.minute+span;
        g.begin(c,id,Action::Sleep,end).unwrap();
        g.advance(c,end,Some(id)).unwrap();
        g.verify_invariants(c).unwrap();
        let debt=g.actors()[id].body.needs.iter().find(|n|n.id==c.usage.home.energy_need).unwrap().severity;
        let burnt=g.ledger().outflow().get(&src.product).copied().unwrap_or(0);
        assert_eq!(g.ledger().held(owner).filter(|(_,l)|l.resource==src.product).map(|(_,l)|l.qty).sum::<i128>()+burnt,i128::from(fuel));
        (debt,burnt)
    };
    c.usage.home.comfort=c.season(outdoors,c.at/c.day).unwrap().1["warmth"].as_f64().unwrap();
    let warm=night(&c,home,true);
    c.usage.home.comfort=1.;
    let unheated=night(&c,home,false);
    assert_eq!(night(&c,outdoors,true),unheated);
    assert_eq!(night(&c,guest,true),unheated);
    assert_eq!((warm.1,unheated.1),(0,0));
    assert!(unheated.0>warm.0);
    assert_eq!(night(&c,home,true),(warm.0,1));
}
