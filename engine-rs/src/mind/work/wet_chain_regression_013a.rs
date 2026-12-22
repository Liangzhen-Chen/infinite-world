use super::*;

fn observed_shortage(c:&County,game:&Game,id:&str,good:Good,count:i128,point:&str){
    use crate::ledger::{Leg,Source};
    let origin=game.actors()[id].site().clone();
    let walk=|game:&mut Game,place:&str|{
        let actor=&game.actors()[id];
        let speed=game.ledger().speed(c,id,&actor.body);
        let (dt,landing)=c.walk(actor.site(),actor.pos(),place,game.minute,speed).unwrap();
        let due=game.minute+dt.max(1);
        game.begin(c,id,Action::Walk{place:place.into(),landing},due).unwrap();
        game.advance(c,due,Some(id)).unwrap();
    };
    for remaining in [count-1,0]{
        let mut branch:Game=serde_json::from_slice(&serde_json::to_vec(game).unwrap()).unwrap();
        branch.restore_indexes(c).unwrap();
        let total=branch.ledger().opening_totals(c).unwrap();
        walk(&mut branch,point);
        let site=branch.actors()[id].location();
        let row=c.geo.direct[site.0].iter().map(|&tap|c.geo.source(tap).1)
            .find(|r|r.product==c.products.name(good)).unwrap();
        let have=branch.ledger().reserves()[&row.unit][&row.stock];
        assert!(have>remaining);
        branch.post(c,&[Leg{from:Source::Field(row.unit.clone(),row.stock.clone()),
            resource:row.product.clone(),qty:have-remaining,to:None}]).unwrap();
        branch.remember_stock(c,branch.actors().id(id),site,true);
        walk(&mut branch,&origin);
        let mut b=branch.projected(c,id).unwrap();
        b.craft=branch.available_crafts(c,id);
        branch.routes(c,id,&mut b);
        assert!(b.known_liquid.iter().any(|&(s,g,n,_)|s==site&&g==good&&n==Some(remaining)));
        // 单独核验这处亲见不足的来源，其他地点仍按各自见闻处理。
        b.trips.retain(|t|t.site==site);
        assert!(b.liquid_trip(good,count).is_none());
        assert!(b.inspect_liquid(good,count).is_none());
        branch.verify_invariants(c).unwrap();
        assert_eq!(branch.ledger().opening_totals(c).unwrap(),total);
    }
}

#[test]
fn real_wet_preparation_keeps_a_next_step(){
    use crate::day0::Day0;
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (name,recipe)=c.recipes.iter().find(|(_,r)|{
        let goods:Vec<_>=r.inputs.iter().flatten().filter(|o|o.consumed).flat_map(|o|&o.items)
            .filter_map(|it|c.products.physical.get(it)).collect();
        goods.iter().any(|g|c.products.made[g.0]&&!c.products.vessel[g.0])&&
            goods.iter().any(|g|c.products.vessel[g.0])
    }).unwrap();
    let project=|game:&Game,id:&str|{
        let mut belief=game.projected(&c,id).unwrap();
        belief.craft=game.available_crafts(&c,id);
        game.routes(&c,id,&mut belief);
        let skill=belief.craft.iter().find(|(k,_,_)|*k==name.as_str())?.2;
        belief.produce(name,recipe,skill,&recipe.outputs[0].resource,None)
    };
    let id=c.residents.keys().filter(|id|game.actors()[*id].able(&c)&&project(&game,id).is_some())
        .max_by_key(|id|game.actors()[*id].body.capacity).unwrap();
    let initial=game.ledger().opening_totals(&c).unwrap();
    let mut previous=String::new();
    let mut inspected=false;
    for step in 0..20{
        let next=project(&game,id);
        if next.is_none(){
            let mut b=game.projected(&c,id).unwrap();
            b.craft=game.available_crafts(&c,id);
            game.routes(&c,id,&mut b);
            let inputs:Vec<_>=recipe.inputs.iter().flatten().filter(|o|o.consumed).flat_map(|o|
                o.items.iter().filter_map(|it|c.products.physical.get(it).map(|&g|{
                    let key=c.products.name(g);
                    (key,o.qty,b.carried(key),b.spare(key),b.unslowed(key,o.qty.into()),b.source_path(g,&mut Vec::new()))
                }))).collect();
            let trips:Vec<_>=b.trips.iter().filter(|t|t.products.iter().any(|k|c.products.needs_vessel(k)))
                .map(|t|(t.place,t.minutes,t.common,t.hidden)).collect();
            panic!("step={step}, previous={previous}, inputs={inputs:?}, liquid={:?}, trips={trips:?}",b.known_liquid);
        }
        let (Plan::Start(mut action,dt),estimated)=next.unwrap()else{panic!("preparation must start an activity")};
        if !inspected{
            let mut b=game.projected(&c,id).unwrap();
            b.craft=game.available_crafts(&c,id);
            game.routes(&c,id,&mut b);
            let probe=recipe.inputs.iter().flatten().filter(|o|o.consumed).flat_map(|o|o.items.iter().map(move|it|(it,o.qty)))
                .filter_map(|(it,qty)|c.products.physical.get(it).map(|&g|(g,i128::from(qty)-b.carried(c.products.name(g)))))
                .find_map(|(g,n)|b.inspect_liquid(g,n).map(|p|(g,n,p)))
                .filter(|(_,_,(plan,_))|matches!((plan,&action),
                    (Plan::Start(Action::Walk{place:p,..},_),Action::Walk{place:q,..}) if p==q));
            if let Some((good,count,(Plan::Start(Action::Walk{place,..},travel),cost)))=probe{
                assert!(matches!(&action,Action::Walk{place:p,..} if p==&place));
                assert!(b.liquid_trip(good,count).is_none());
                assert_eq!((estimated,cost),(travel,travel));
                assert!(b.inspect_liquid(good,b.spare(c.products.name(good))+1).is_none());
                observed_shortage(&c,&game,id,good,count,&place);
                inspected=true;
            }
        }
        let done=matches!(&action,Action::Craft{recipe,..} if recipe==name);
        if done{
            assert!(inspected);
            let act=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="craft")).unwrap();
            let selection=game.menu(&c,&[],Some(id)).choose(act,&serde_json::json!({
                "targets":{"recipe":name},"numbers":{"batches":1}})).unwrap();
            let (prepared,minutes)=game.prepare(&c,id,c.primitive(act).unwrap(),&selection).unwrap();
            assert_eq!(minutes,dt);
            assert_eq!(serde_json::to_value(&prepared).unwrap(),serde_json::to_value(&action).unwrap());
            action=prepared;
        }
        previous=serde_json::to_string(&action).unwrap();
        let due=game.minute+dt;
        game.begin(&c,id,action,due).unwrap();
        game.advance(&c,due,Some(id)).unwrap();
        game.verify_invariants(&c).unwrap();
        assert_eq!(game.ledger().opening_totals(&c).unwrap(),initial);
        if done{return;}
    }
    panic!("preparation failed to finish");
}
