use super::*;
use crate::{game::Action,ledger::{Leg,Source}};

fn session()->Session{
    let day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("013a-{}",std::process::id()))).unwrap();
    s.configure(&json!({"seats":s.data.residents.keys().collect::<Vec<_>>()})).unwrap();
    s
}

// 4e39be0c6/f5f66e094 的最小工料夹具。所有物性沿用 master；
// 这些开局材料仅供本测试，不代表 master 中已有对应作坊或制衣活动。
fn stock(s:&mut Session,id:&str,resource:&str,count:i128){
    let mut lot=s.data.inventory.iter().find(|l|l.loose&&l.instance.is_none()).unwrap().clone();
    lot.owner=id.into();lot.resource=resource.into();lot.qty=count;
    lot.good=Some(s.data.products.id[resource]);
    lot.key=format!("013a_{resource}");lot.holding=None;lot.wear=None;
    lot.place=Some(s.data.residents[id].place.clone());
    s.data.inventory.push(lot);
}

fn restart(s:&mut Session){
    s.game=Game::new(&s.data);
    s.game.resident_start(&s.data,s.data.residents.keys().cloned().collect()).unwrap();
}

// f5f66e094 的过账能力反证。master 没有耐用品制造配方及制衣能力入口，
// 不把本例当作真实 Craft 场景：仅以真实现存衣物验证输入腿与输出腿的原子结算。
#[test]
fn durable_output_capability_numbers_pieces_and_rolls_back_refusal(){
    let mut s=session();
    let c=&s.data;
    let pieces=c.residents.keys().filter_map(|id|{
        if !s.game.actors()[id].able(c){return None;}
        s.game.ledger().held(id).find(|(_,l)|l.qty==1&&l.instance.is_some()&&
            c.usage.rules.get(&l.resource).is_some_and(|r|r.days&&r.into.is_empty()))
            .map(|(key,l)|(id.clone(),key.clone(),l.resource.clone()))
    }).take(3).collect::<Vec<_>>();
    assert_eq!(pieces.len(),3);
    let (maker,_,resource)=&pieces[0];
    assert!(pieces.iter().all(|(_,_,r)|r==resource));
    let totals=s.game.ledger().opening_totals(c).unwrap();
    let mut legs=Vec::new();
    for (id,key,good) in &pieces{
        s.game.set_holding(c,id,id,key,None).unwrap();
        legs.push(Leg{from:Source::Lot(id.clone(),key.clone()),resource:good.clone(),qty:1,to:None});
    }
    legs.push(Leg{from:Source::Craft,resource:resource.clone(),qty:pieces.len() as i128,to:Some((maker.clone(),None))});
    let mut invalid=legs.clone();
    invalid.push(legs[0].clone());
    let before=serde_json::to_vec(&s.game).unwrap();
    assert!(s.game.use_pieces(c,maker,invalid,&[]).is_err());
    assert_eq!(serde_json::to_vec(&s.game).unwrap(),before);
    s.game.use_pieces(c,maker,legs,&[]).unwrap();
    let made=s.game.ledger().carried(maker).filter(|l|l.resource==*resource&&l.wear==Some((c.scale,s.game.minute/c.day)))
        .collect::<Vec<_>>();
    assert_eq!(made.len(),pieces.len());
    assert_eq!(made.iter().map(|l|l.instance.as_ref().unwrap()).collect::<std::collections::BTreeSet<_>>().len(),pieces.len());
    assert!(made.iter().all(|l|!l.loose&&l.qty==1));
    assert_eq!(s.game.ledger().outflow().get(resource),Some(&(pieces.len() as i128)));
    assert_eq!(s.game.ledger().opening_totals(c).unwrap(),totals);
    s.game.verify_invariants(c).unwrap();
    let saved=s.encode(&s.game,0).unwrap();
    let restored=s.restore(&saved).unwrap();
    assert_eq!(s.encode(&restored,0).unwrap(),saved);
}

#[test]
fn witnessed_empty_sources_survive_reload_and_reject_false_tags(){
    let mut s=session();
    let c=&s.data;
    let id=c.residents.keys().find(|id|s.game.actors()[*id].able(c)).unwrap();
    let (site,rows)=c.sources.iter().find(|(_,rows)|rows.iter().any(|r|
        s.game.ledger().reserves()[&r.unit][&r.stock]>0)).unwrap();
    let row=rows.iter().find(|r|s.game.ledger().reserves()[&r.unit][&r.stock]>0).unwrap();
    s.game.land(c,id,site.clone(),c.arrive(id,site,s.game.minute).unwrap(),None);
    let n=s.game.ledger().reserves()[&row.unit][&row.stock];
    s.game.post(c,&[Leg{from:Source::Field(row.unit.clone(),row.stock.clone()),resource:row.product.clone(),qty:n,to:None}]).unwrap();
    let location=s.game.actors()[id].location();
    let who=s.game.actors().id(id);
    s.game.remember_stock(c,who,location,true);
    let tap=*c.geo.nearby[location.0].iter().find(|&&tap|{
        let r=c.geo.source(tap).1;r.unit==row.unit&&r.stock==row.stock
    }).unwrap();
    assert!(s.game.actors()[id].recall.seen_empty.contains(&tap));
    let saved=s.encode(&s.game,0).unwrap();
    let restored=s.restore(&saved).unwrap();
    assert_eq!(s.encode(&restored,0).unwrap(),saved);
    assert_eq!(restored.actors()[id].recall.draw(tap,&c.parameters,restored.minute),Some(0));
    let stock=&s.game.actors()[id].recall.stock;
    let other=(0..c.geo.sources.len()).map(crate::index::Tap).find(|key|
        stock.binary_search_by_key(key,|f|f.key).map_or(true,|k|stock[k].value!=0)).unwrap();
    s.game.recall_mut(id).seen_empty.insert(other);
    assert!(s.game.verify_invariants(c).is_err());
    assert_eq!(s.restore(&s.encode(&s.game,0).unwrap()).err(),Some(CORRUPT));
}

#[test]
fn repair_binds_one_real_piece_and_roundtrips_until_cancelled(){
    let mut s=session();
    let (id,owner,key,recipe,uses)=s.data.residents.keys().rev().find_map(|id|{
        let a=&s.game.actors()[id];
        if !a.able(&s.data){return None;}
        s.game.ledger().reachable(id,&a.body,a.site(),a.home.as_deref()).iter().find_map(|(key,l)|{
            let r=s.data.usage.rules.get(&l.resource)?;
            if r.days||l.instance.is_none()||l.place.as_ref()!=Some(a.site()){return None;}
            let recipe=r.mend.as_ref()?;
            let uses=(l.wear?.0-r.threshold+r.per-1)/r.per;
            Some((id.clone(),l.owner.clone(),(*key).clone(),recipe.clone(),uses.max(0)))
        })
    }).unwrap();
    let input=s.data.recipes[&recipe].inputs.iter().flatten().find(|i|i.consumed).unwrap();
    let material=s.data.products.name(s.data.products.physical[&input.items[0]]).to_owned();
    // #167 4e39be0c6 已有补片实物；这里只加入主线修补配方实际要的一包。
    let count=input.qty;
    stock(&mut s,&id,&material,count.into());
    restart(&mut s);
    let c=&s.data;
    if uses>0{s.game.use_pieces(c,&id,vec![],&[(owner.clone(),key.clone(),uses)]).unwrap();}
    let plan=s.game.craft_plan(c,&id,&recipe,1,s.game.minute,None).unwrap();
    let target=plan.repair_target(&s.game).unwrap();
    let target=(target.0.to_owned(),target.1.to_owned());
    let before=serde_json::to_vec(s.game.ledger()).unwrap();
    s.game.begin(c,&id,Action::Craft{recipe:recipe.clone(),batches:1,skill:plan.skill},s.game.minute+plan.minutes).unwrap();
    assert_eq!(s.game.actors()[&id].activity().as_ref().unwrap().mend_instance.as_ref(),Some(&target));
    let saved=s.encode(&s.game,0).unwrap();
    let mut restored=s.restore(&saved).unwrap();
    assert_eq!(s.encode(&restored,0).unwrap(),saved);
    restored.interrupt(c,&id).unwrap();
    assert_eq!(serde_json::to_vec(restored.ledger()).unwrap(),before);
    let mut broken:Game=serde_json::from_slice(&serde_json::to_vec(&s.game).unwrap()).unwrap();
    broken.restore_indexes(c).unwrap();
    let mut state=serde_json::to_value(&broken).unwrap();
    // 缺失绑定不能使恢复退回隐式选件。
    state["actors"][&id]["activity"].as_object_mut().unwrap().remove("mend_instance");
    let mut bad:Game=serde_json::from_value(state).unwrap();
    bad.restore_indexes(c).unwrap();
    assert!(bad.verify_invariants(c).is_err());
    // 开工后才出现排序更靠前的同类原件，结算仍须修原先绑定的一件。
    let original=&s.game.ledger().goods()[&owner][&key];
    let resource=original.resource.clone();
    let rule=&c.usage.rules[&resource];
    let earlier=s.game.ledger().goods().into_iter().find_map(|(holder,rows)|{
        if holder==&owner{return None;}
        rows.iter().find(|(k,l)|*k<&key&&l.resource==resource&&l.instance.is_some()&&l.place.is_some())
            .map(|(k,l)|(holder.clone(),k.clone(),l.wear.unwrap().0))
    }).unwrap();
    let home=s.game.actors()[&id].site().clone();
    s.game.post(c,&[Leg{from:Source::Lot(earlier.0.clone(),earlier.1.clone()),resource:resource.clone(),qty:1,
        to:Some((owner.clone(),Some(home.clone())))}]).unwrap();
    let uses=((earlier.2-rule.threshold+rule.per-1)/rule.per).max(0);
    if uses>0{s.game.use_pieces(c,&id,vec![],&[(owner.clone(),earlier.1.clone(),uses)]).unwrap();}
    let earlier_wear=s.game.ledger().goods()[&owner][&earlier.1].wear;
    let original_wear=s.game.ledger().goods()[&owner][&key].wear.unwrap().0;
    assert_ne!(s.game.craft_plan(c,&id,&recipe,1,s.game.minute,None).unwrap().repair_target(&s.game).unwrap().1,target.1);
    let mut moved=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    moved.post(c,&[Leg{from:Source::Lot(owner.clone(),key.clone()),resource:resource.clone(),qty:1,
        to:Some((earlier.0,Some(home)))}]).unwrap();
    assert_eq!(moved.craft_inputs(c,&id,&c.recipes[&recipe],1).err(),Some("why_durable"));
    let spent=moved.ledger().outflow().get(&material).copied().unwrap_or_default();
    let due=s.game.actors()[&id].activity().as_ref().unwrap().due;
    assert_eq!(moved.advance(c,due,Some(&id)),Err("why_durable"));
    assert_eq!(moved.ledger().outflow().get(&material).copied().unwrap_or_default(),spent);
    assert_eq!(moved.ledger().goods()[&owner][&earlier.1].wear,earlier_wear);
    s.game.advance(c,due,Some(&id)).unwrap();
    assert_eq!(s.game.ledger().goods()[&owner][&earlier.1].wear,earlier_wear);
    assert_eq!(s.game.ledger().goods()[&owner][&key].wear.unwrap().0,original_wear+c.recipes[&recipe].mend.unwrap());
    assert_eq!(s.game.ledger().outflow().get(&material),Some(&i128::from(count)));
    s.game.verify_invariants(c).unwrap();
}
