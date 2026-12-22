use super::*;
use crate::data::Direction;
use std::path::Path;

#[test]
fn baishi_013b_real_craft_numbers_every_garment_and_save_load_can_wear_it(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join("baishi-013b-durable")).unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let c=&s.data;
    let recipe="recipe_sew_clothes";
    let cloth="res_linen_cloth";
    let maker=c.residents.keys().find(|id|{
        let a=&s.game.actors()[*id];
        a.score(c,&c.recipes[recipe].skill,s.game.minute).1.is_some_and(|n|n>=c.recipes[recipe].minimum)&&
            s.game.ledger().reachable(id,&a.body,a.site(),a.home.as_deref()).iter().any(|(_,l)|l.resource==cloth&&l.qty>=4)
    }).unwrap().clone();
    let a=&s.game.actors()[&maker];
    let (key,lot)=s.game.ledger().reachable(&maker,&a.body,a.site(),a.home.as_deref()).into_iter().find(|(_,l)|l.resource==cloth&&l.qty>=4).unwrap();
    let pick=Action::Stow{direction:Direction::Pick,owner:lot.owner.clone(),key:key.clone(),qty:4,to:None};
    let end=s.game.minute+c.parameters.stow_minutes;
    s.game.begin(c,&maker,pick,end).unwrap();s.game.advance(c,end,Some(&maker)).unwrap();
    let a=&s.game.actors()[&maker];
    let site=c.places.iter().filter(|(_,p)|p.landmark&&p.tools.contains(&"item_sewing_needle".to_owned()))
        .filter_map(|(name,_)|c.walk(a.site(),a.pos(),name,s.game.minute,s.game.ledger().speed(c,&maker,&a.body)).ok().map(|trip|(name.clone(),trip)))
        .min_by_key(|(_,trip)|trip.0).unwrap();
    let end=s.game.minute+site.1.0.max(1);
    s.game.begin(c,&maker,Action::Walk{place:site.0,landing:site.1.1},end).unwrap();s.game.advance(c,end,Some(&maker)).unwrap();
    let plan=s.game.craft_plan(c,&maker,recipe,1,s.game.minute,None).unwrap();
    assert_eq!(plan.facts["failed"],0);
    let end=s.game.minute+plan.minutes;
    s.game.begin(c,&maker,Action::Craft{recipe:recipe.into(),batches:1,skill:plan.skill},end).unwrap();
    s.game.advance(c,end,Some(&maker)).unwrap();
    let pieces:Vec<_>=s.game.ledger().held(&maker).filter(|(_,l)|l.resource=="res_clothes"&&l.wear.is_none()).map(|(k,l)|{
        assert_eq!(l.qty,1);assert!(!l.loose);assert!(l.instance.is_some());(k.clone(),l.instance.clone().unwrap())
    }).collect();
    assert_eq!(pieces.len(),3);
    assert_eq!(pieces.iter().map(|p|&p.1).collect::<std::collections::BTreeSet<_>>().len(),3);
    s.game.verify_invariants(c).unwrap();
    let save=s.encode(&s.game,0).unwrap();s.game=s.restore(&save).unwrap();
    assert_eq!(s.encode(&s.game,0).unwrap(),save);
    let old=s.game.ledger().held(&maker).find(|(_,l)|l.resource=="res_clothes"&&l.holding.as_deref()==c.wearable(l)).map(|(k,_)|k.clone());
    let mut changes=Vec::new();
    if let Some(key)=old{changes.push((Direction::Doff,key));}
    changes.push((Direction::Wear,pieces[0].0.clone()));
    for (direction,key) in changes{
        let end=s.game.minute+c.parameters.stow_minutes;
        s.game.begin(c,&maker,Action::Stow{direction,owner:maker.clone(),key,qty:1,to:None},end).unwrap();
        s.game.advance(c,end,Some(&maker)).unwrap();
    }
    let worn=&s.game.ledger().goods()[&maker][&pieces[0].0];
    assert_eq!(worn.instance.as_ref(),Some(&pieces[0].1));assert_eq!(worn.holding.as_deref(),c.wearable(worn));
    let save=s.encode(&s.game,0).unwrap();let restored=s.restore(&save).unwrap();
    assert_eq!(s.encode(&restored,0).unwrap(),save);restored.verify_invariants(c).unwrap();
}
