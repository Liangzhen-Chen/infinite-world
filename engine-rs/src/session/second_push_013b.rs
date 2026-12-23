use super::*;
use crate::{data::Direction,game::Action,ledger::DENIED};
use std::{collections::BTreeSet,path::Path};

fn open(tag:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    Session::open(day,std::env::temp_dir().join(format!("county-013b-second-{}-{tag}",std::process::id()))).unwrap()
}

fn birth(s:&mut Session,without_tools:bool){
    let row=&s.d.initial.opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let home=s.data.homes[town].iter().find(|p|!without_tools||s.data.places[*p].tools.is_empty()).unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==home).unwrap();
    let r=s.dispatch("act",json!({"route":"menu","body":{"payload":"act","act":row["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}}})).unwrap();
    assert_eq!(r["result"],"ok","{r}");
}

fn warehouse(s:&Session)->String{
    rule(&s.d.rules,"economyLedger","externalMarkets").unwrap()[0]["node"].as_str().unwrap().to_owned()
}

fn pots(s:&mut Session,stock:&[crate::ledger::Lot],qty:i128){
    let owner=warehouse(s);
    let mut routes=rule(&s.d.rules,"economyLedger","externalMarkets").unwrap().clone();
    routes[0]["warehouse"]["res_clay_pot"]=json!(qty);
    s.data.routes=serde_json::from_value(routes).unwrap();
    let mut remaining=qty;
    s.data.inventory=stock.iter().filter(|l|{
        if l.owner!=owner||l.resource!="res_clay_pot"{return true;}
        assert_eq!(l.qty,1);
        assert!(l.instance.is_some()&&!l.loose);
        if remaining==0{return false;}
        remaining-=1;
        true
    }).cloned().collect();
    assert_eq!(remaining,0);
    s.game=Game::new(&s.data);
    birth(s,false);
}

fn save_roundtrip(s:&mut Session){
    let before=s.encode(&s.game,0).unwrap();
    for op in ["save","load"]{
        let r=s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}})).unwrap();
        assert_eq!(r["result"],"ok","{r}");
    }
    assert_eq!(s.encode(&s.game,0).unwrap(),before);
}

#[test]
fn baishi_013b_opening_warehouse_capacity_positive_and_negative(){
    let mut s=open("capacity");
    let stock=s.data.inventory.clone();
    let owner=warehouse(&s);
    let nodes=rule(&s.d.rules,"economyLedger","externalMarkets").unwrap().as_array().unwrap().iter()
        .map(|r|r["node"].as_str().unwrap()).collect::<BTreeSet<_>>();
    assert_eq!(s.data.inventory.iter().filter(|l|nodes.contains(l.owner.as_str())&&l.resource=="res_clay_pot").map(|l|l.qty).sum::<i128>(),400);
    let full=stock.iter().filter(|l|l.owner==owner&&l.resource=="res_clay_pot").map(|l|l.qty).sum::<i128>();
    let expected_water=stock.iter().filter(|l|l.owner==owner&&l.resource=="res_water").map(|l|l.qty).sum::<i128>();
    assert_eq!(stock.iter().filter(|l|nodes.contains(l.owner.as_str())&&l.resource=="res_water").map(|l|l.qty).sum::<i128>(),550000);
    for count in [full/2,full]{
        pots(&mut s,&stock,count);
        let water=s.game.ledger().held(&owner).filter(|(_,l)|l.resource=="res_water").map(|(_,l)|l.qty).sum::<i128>();
        assert_eq!(water,expected_water);
        let room=s.game.ledger().room(&s.data,&owner,"res_water",None).unwrap();
        assert_eq!(room,count*1500-water);
        assert_eq!(room>=0,count==full);
        // 开局整本账检查原样执行；容量不足不会通过删掉这项检查来掩盖。
        s.game.verify_invariants(&s.data).unwrap();
        if count==full{save_roundtrip(&mut s);}
    }
}

#[test]
fn baishi_013b_first_border_capacity_conservation_and_save(){
    let mut s=open("border");
    let stock=s.data.inventory.clone();
    let owner=warehouse(&s);
    let full=stock.iter().filter(|l|l.owner==owner&&l.resource=="res_clay_pot").map(|l|l.qty).sum::<i128>();
    let span=s.data.routes.iter().map(|r|r.journey_days).max().unwrap()+s.data.parameters.market.period_days;
    let arrival=(1..=span).map(|d|s.data.at+d*s.data.day).find(|&t|s.data.expected_visitors(t)>0).unwrap();
    for count in [full/2,full]{
        pots(&mut s,&stock,count);
        let total=s.game.ledger().opening_totals(&s.data).unwrap();
        let result=s.game.advance(&s.data,arrival,None);
        assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),total);
        if count==full/2{
            assert_eq!(result.err(),Some("E-WIRE-REPLY"));
            assert_eq!(s.game.halt.as_ref().unwrap()["cause"],DENIED);
            assert!(s.game.ledger().room(&s.data,&owner,"res_water",None).unwrap()<0);
        }else{
            result.unwrap();
            assert_eq!(s.game.minute,arrival);
            assert_eq!(s.data.visitors.keys().filter(|id|s.game.actors().find(id).is_some()).count(),s.data.expected_visitors(arrival));
            for id in s.data.visitors.keys(){
                let a=&s.game.actors()[id];
                assert_eq!(a.first_arrival(),Some(arrival));
                assert!(s.game.ledger().held(id).any(|(_,l)|l.resource=="res_water"&&l.qty>0));
                assert!(s.game.ledger().room(&s.data,id,"res_water",None).unwrap()>=0);
                assert!(s.game.ledger().mass(&s.data,id)<=i128::from(a.body.motion(&s.data,None).capacity));
            }
            assert!(s.game.ledger().room(&s.data,&owner,"res_water",None).unwrap()>=0);
            s.game.verify_invariants(&s.data).unwrap();
            save_roundtrip(&mut s);
        }
    }
}

#[test]
fn baishi_013b_shared_piece_is_repaired_once_and_other_work_stops_without_spending(){
    let mut s=open("shared-repair");
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    let initial=s.game.ledger().opening_totals(&s.data).unwrap();
    let (owner,key,piece,resource,recipe,first,second)=s.game.ledger().goods().into_iter().find_map(|(owner,lots)|{
        lots.iter().find_map(|(key,l)|{
            let rule=s.data.usage.rules.get(&l.resource)?;
            if l.place.is_none()||l.wear?.0>rule.threshold{return None;}
            let recipe=rule.mend.as_ref()?;
            let mut people=s.data.residents.keys().filter(|id|{
                let a=&s.game.actors()[*id];
                a.home.as_deref()==l.place.as_deref()&&a.site()==l.place.as_ref().unwrap()&&a.body.household.contains(owner)
                    &&a.score(&s.data,&s.data.recipes[recipe].skill,s.game.minute).1.is_some_and(|skill|
                        s.data.parameters.craft_minutes(s.data.scale,&s.data.recipes[recipe],skill,1).is_ok_and(|dt|dt>1))
            }).take(2).cloned().collect::<Vec<_>>();
            people.sort_by_key(|id|s.data.parameters.craft_minutes(s.data.scale,&s.data.recipes[recipe],
                s.game.actors()[id].score(&s.data,&s.data.recipes[recipe].skill,s.game.minute).1.unwrap(),1).unwrap());
            (people.len()==2).then(||(owner.clone(),key.clone(),l.instance.clone().unwrap(),l.resource.clone(),recipe.clone(),people[0].clone(),people[1].clone()))
        })
    }).expect("two real household members can repair one shared worn piece");
    // 无菜田的镇户不配农具。村户的真实磨损件缺补片，先买一包带回共享，不改开局账。
    let home=s.game.actors()[&first].home.clone().unwrap();
    let ingredient=s.data.recipes[&recipe].inputs.iter().flatten().find(|o|o.consumed).unwrap();
    assert_eq!(ingredient.qty,1);
    let patch=s.data.products.name(s.data.products.physical[&ingredient.items[0]]).to_owned();
    let courier=&s.game.actors()[&first];
    let (seller,stock_owner,stock_key,shop)=s.data.residents.keys().filter_map(|id|{
        let a=&s.game.actors()[id];
        let (key,l)=s.game.ledger().reachable(id,&a.body,a.site(),a.home.as_deref()).into_iter()
            .find(|(_,l)|l.spendable&&l.loose&&l.resource==patch&&l.qty>=1)?;
        let (dt,_)=s.data.walk(courier.site(),courier.pos(),a.site(),s.game.minute,
            s.game.ledger().speed(&s.data,&first,&courier.body)).ok()?;
        Some((dt,id.clone(),l.owner.clone(),key.clone(),a.site().clone(),l.place.is_some()))
    }).min().map(|(_,id,owner,key,site,ground)|{
        assert!(ground,"the real supplier keeps the patch stock at home");
        (id,owner,key,site)
    }).expect("reachable real patch supplier");
    go(&mut s,&first,&shop);
    let stow=s.data.parameters.stow_minutes;
    run(&mut s,&seller,Action::Stow{direction:Direction::Pick,owner:stock_owner,key:stock_key,qty:1,to:None},stow);
    let currency=s.game.ledger().carried(&first).find(|l|l.spendable&&l.qty>=1&&s.data.items[&l.resource].medium)
        .expect("courier can pay from real opening money").resource.clone();
    let mut sale=crate::view::Selection::default();
    sale.lot=Some((seller.clone(),s.game.payment(&seller,&patch,1).unwrap()));
    sale.targets.insert("want".into(),currency);
    sale.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),s.data.parameters.expiry)]);
    s.game.trade(&s.data,&seller,"offer.post",&sale).unwrap();
    let offer=s.game.posted(s.game.actors().id(&seller)).find(|o|o.give==patch).unwrap().id.clone();
    let mut buy=crate::view::Selection::default();
    buy.targets.insert("offer".into(),offer);
    s.game.trade(&s.data,&first,"offer.accept",&buy).unwrap();
    go(&mut s,&first,&home);
    let patch_key=s.game.payment(&first,&patch,1).unwrap();
    run(&mut s,&first,Action::Stow{direction:Direction::Put,owner:first.clone(),key:patch_key,qty:1,to:Some(owner.clone())},stow);
    assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),initial);
    s.game.verify_invariants(&s.data).unwrap();
    for id in [&first,&second]{
        let plan=s.game.craft_plan(&s.data,id,&recipe,1,s.game.minute,None).unwrap();
        assert_eq!(plan.facts["failed"],0);
        assert!(plan.minutes>1);
        let a=&s.game.actors()[id];
        let targets=s.game.ledger().reachable(id,&a.body,a.site(),a.home.as_deref()).into_iter()
            .filter(|(_,l)|l.resource==resource&&l.wear.is_some_and(|w|w.0<=s.data.usage.rules[&resource].threshold))
            .map(|(_,l)|l.instance.as_deref()).collect::<Vec<_>>();
        assert_eq!(targets,[Some(piece.as_str())]);
    }
    let before=s.game.ledger().goods()[&owner][&key].wear.unwrap().0;
    let total=s.game.ledger().opening_totals(&s.data).unwrap();
    let inputs=s.data.recipes[&recipe].inputs.iter().flatten().filter(|o|o.consumed).flat_map(|o|o.items.iter())
        .map(|item|s.data.products.name(s.data.products.physical[item]).to_owned()).collect::<BTreeSet<_>>();
    let spent=inputs.iter().map(|r|(r.clone(),s.game.ledger().outflow().get(r).copied().unwrap_or_default())).collect::<crate::body::Table<_>>();
    let p=s.game.craft_plan(&s.data,&first,&recipe,1,s.game.minute,None).unwrap();
    let due=s.game.minute+p.minutes;
    s.game.begin(&s.data,&first,Action::Craft{recipe:recipe.clone(),batches:1,skill:p.skill},due).unwrap();
    s.game.advance(&s.data,s.game.minute+1,None).unwrap();
    let p=s.game.craft_plan(&s.data,&second,&recipe,1,s.game.minute,None).unwrap();
    assert!(s.game.minute+p.minutes>due);
    s.game.begin(&s.data,&second,Action::Craft{recipe:recipe.clone(),batches:1,skill:p.skill},s.game.minute+p.minutes).unwrap();
    s.game.metrics.trace=Some(vec![]);
    s.game.metrics.flow=true;
    s.game.advance(&s.data,due,None).unwrap();
    let repaired=&s.game.ledger().goods()[&owner][&key];
    assert_eq!(repaired.instance.as_ref(),Some(&piece));
    assert_eq!(repaired.wear.unwrap().0,before+s.data.recipes[&recipe].mend.unwrap());
    assert!(repaired.wear.unwrap().0>s.data.usage.rules[&resource].threshold);
    assert_eq!(s.game.metrics.repairs,1);
    assert_eq!(s.game.metrics.craft_posted,1);
    assert_eq!(s.game.metrics.craft_interrupted,1);
    assert!(s.game.actors()[&second].activity().is_none());
    let event=s.game.events.iter().find(|e|e["actor"]==second&&e["ok"]==false).unwrap();
    assert_eq!(*event,json!({"seq":s.game.seq(),"kind":"event","ok":false,"actor":second,"code":DENIED,"reason":"why_durable", "facts":{"asked":1,"batches":0,"failed":0,"reason":"why_durable"}}));
    for r in inputs{
        let expected=s.data.recipes[&recipe].inputs.iter().flatten().find(|o|o.consumed&&o.items.contains(&s.data.items[&r].item)).unwrap().qty;
        assert_eq!(s.game.ledger().outflow()[&r]-spent[&r],i128::from(expected));
    }
    assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),total);
    s.game.verify_invariants(&s.data).unwrap();
}

fn run(s:&mut Session,id:&str,action:Action,dt:i64){
    let end=s.game.minute+dt;
    s.game.begin(&s.data,id,action,end).unwrap();
    s.game.advance(&s.data,end,Some(id)).unwrap();
}

fn go(s:&mut Session,id:&str,place:&str){
    let a=&s.game.actors()[id];
    let (dt,landing)=s.data.walk(a.site(),a.pos(),place,s.game.minute,s.game.ledger().speed(&s.data,id,&a.body)).unwrap();
    run(s,id,Action::Walk{place:place.into(),landing},dt.max(1));
}

#[test]
fn baishi_013b_menu_material_refusal_requires_all_real_tools(){
    let mut s=open("menu-tools");
    birth(&mut s,true);
    let id=s.data.avatar.clone();
    let home=s.game.actors()[&id].site().clone();
    // 开局随身铁锅可供烙饼，单凭住处无固定工具不能构成缺工具负例。
    // 将真实铁锅搬到别处放下，再走回住处；不增删库存或修改持有字段。
    let pot=s.game.ledger().held(&id).find(|(_,l)|l.resource=="res_cooking_pot"&&l.place.is_none()).unwrap().0.clone();
    let a=&s.game.actors()[&id];
    let storage=s.data.places.iter().filter(|(name,p)|*name!=&home&&p.tools.is_empty())
        .filter_map(|(name,_)|s.data.walk(a.site(),a.pos(),name,s.game.minute,s.game.ledger().speed(&s.data,&id,&a.body)).ok().map(|trip|(trip.0,name.clone())))
        .min().unwrap().1;
    let total=s.game.ledger().opening_totals(&s.data).unwrap();
    go(&mut s,&id,&storage);
    let dt=s.data.parameters.stow_minutes;
    run(&mut s,&id,Action::Stow{direction:Direction::Put,owner:id.clone(),key:pot.clone(),qty:1,to:None},dt);
    go(&mut s,&id,&home);
    assert_eq!(s.game.ledger().goods()[&id][&pot].place.as_deref(),Some(storage.as_str()));
    assert_eq!(s.game.ledger().opening_totals(&s.data).unwrap(),total);
    let a=&s.game.actors()[&id];
    assert!(!s.game.ledger().reachable(&id,&a.body,a.site(),a.home.as_deref()).iter().any(|(_,l)|l.resource=="res_cooking_pot"));
    let recipe="recipe_pound_oat_meal";
    let ingredient=s.data.recipes[recipe].inputs.iter().flatten().find(|o|o.consumed).unwrap();
    let qty=ingredient.qty;
    let resource=s.data.products.name(s.data.products.physical[&ingredient.items[0]]).to_owned();
    let a=&s.game.actors()[&id];
    let (owner,key)=s.game.ledger().reachable(&id,&a.body,a.site(),a.home.as_deref()).into_iter()
        .find(|(_,l)|l.resource==resource&&l.place.is_some()&&l.qty>=i128::from(qty)).map(|(k,l)|(l.owner.clone(),k.clone())).unwrap();
    let act=s.data.actions.keys().find(|k|s.data.primitive(k).is_some_and(|p|p["op"]=="craft")).unwrap().clone();
    assert_eq!(s.game.menu(&s.data,&[],Some(&id)).causes[&act],"why_missing_tool");
    run(&mut s,&id,Action::Stow{direction:Direction::Pick,owner,key,qty,to:None},dt);
    let a=&s.game.actors()[&id];
    let kitchen=s.data.places.iter().filter(|(_,p)|p.tools.contains(&"item_stone_mortar".to_owned())&&!p.tools.contains(&"item_drawknife".to_owned()))
        .filter_map(|(name,_)|s.data.walk(a.site(),a.pos(),name,s.game.minute,s.game.ledger().speed(&s.data,&id,&a.body)).ok().map(|trip|(trip.0,name.clone())))
        .min().unwrap().1;
    go(&mut s,&id,&kitchen);
    let p=s.game.craft_plan(&s.data,&id,recipe,1,s.game.minute,None).unwrap();
    run(&mut s,&id,Action::Craft{recipe:recipe.into(),batches:1,skill:p.skill},p.minutes);
    // 字典序更早的削勺缺刀，不能覆盖此处石臼已就位而原料用尽的原因。
    assert_eq!(s.game.craft_plan(&s.data,&id,"recipe_carve_spoons",1,s.game.minute,None).err(),Some("why_missing_tool"));
    assert_eq!(s.game.menu(&s.data,&[],Some(&id)).causes[&act],"why_missing_input");
    go(&mut s,&id,&home);
    // 离开工位后仍缺料，但也缺石臼；不能把这个配方提升成可在当地开工的缺料。
    assert_eq!(s.game.menu(&s.data,&[],Some(&id)).causes[&act],"why_missing_tool");
    s.game.verify_invariants(&s.data).unwrap();
}
