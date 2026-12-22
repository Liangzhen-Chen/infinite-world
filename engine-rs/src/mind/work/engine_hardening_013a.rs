use super::*;

#[test]
fn liquid_batch_requires_real_room_and_a_known_draw(){
    use crate::{day0::Day0,data::Direction,ledger::Ledger};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,house,key,point,row)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        let house=a.body.household.first()?;
        if !a.able(&c)||a.home.as_ref()!=Some(a.site()){return None;}
        for (point,rows) in &c.sources{
            if point==a.site()||c.places[point].town!=c.places[a.site()].town||!c.places[point].points.contains(point){continue;}
            if c.walk(a.site(),a.pos(),point,g.minute,g.ledger().speed(&c,id,&a.body)).is_err(){continue;}
            for row in rows.iter().filter(|s|s.vessel&&s.facility){
                if g.ledger().room(&c,id,&row.product,None)!=Ok(0){continue;}
                let Some((key,_))=g.ledger().held(house).find(|(_,l)|l.place.as_ref()==Some(a.site())&&l.spendable&&
                    l.instance.is_some()&&Ledger::capacity(&c,l,&row.product).is_ok_and(|n|n>0))else{continue;};
                return Some((id,house.clone(),key.clone(),point,row));
            }
        }
        None
    }).unwrap();
    let run=|g:&mut Game,action,dt|{
        let end=g.minute+dt;
        g.begin(&c,id,action,end).unwrap();
        g.minute=end;
        g.settle(&c,id).unwrap();
    };
    let source=|g:&Game|g.ledger().reserves()[&row.unit][&row.stock];
    let start=source(&g);
    let name=&row.product;
    let good=c.products.id[name];
    let instance=g.ledger().held(&house).find(|(k,_)|**k==key).unwrap().1.instance.clone();
    assert_eq!(g.ledger().room(&c,id,name,None).unwrap(),0);
    run(&mut g,Action::Stow{direction:Direction::Pick,owner:house,key,qty:1,to:None},c.parameters.stow_minutes);
    assert!(g.ledger().carried(id).any(|l|l.instance==instance));
    let space=g.ledger().room(&c,id,name,None).unwrap();
    assert!(space>0);
    let a=&g.actors()[id];
    let speed=a.motion(&c,&a.body).speed(&c.parameters.speed,c.scale,g.ledger().mass(&c,id));
    let (dt,landing)=c.walk(a.site(),a.pos(),point,g.minute,speed).unwrap();
    run(&mut g,Action::Walk{place:point.clone(),landing},dt.max(1));
    let mut b=g.projected(&c,id).unwrap();
    assert_eq!(b.spare(name),space);
    assert!(b.liquid_trip(good,space+1).is_none());
    let (Plan::Start(draw@Action::Work{asked,..},dt),_)=b.liquid_trip(good,1).unwrap()else{panic!()};
    assert_eq!(asked,1);
    assert!(dt>0);
    b.harvest.clear();
    b.known_liquid.clear();
    assert!(b.liquid_trip(good,1).is_none());
    assert_eq!(source(&g),start);
    run(&mut g,draw,dt);
    assert_eq!(source(&g),start-1);
    assert_eq!(g.ledger().room(&c,id,name,None).unwrap(),space-1);
    assert!(g.ledger().carried(id).any(|l|l.resource==*name&&l.qty==1));
}
