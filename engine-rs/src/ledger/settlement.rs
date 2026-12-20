//! 索引只反映已经成功的整笔过账。用真实开局同户物资对照全量重建。
use super::*;
use crate::{day0::Day0,memory::{Deal,Recall}};
use std::path::Path;

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

#[test]
fn estate_disappears_only_after_the_last_piece(){
    let c=county();
    for consume in [false,true]{
        let mut b=Ledger::open(&c,&[]).unwrap();
        let (id,r)=c.residents.iter().find(|(id,_)|b.held(id).any(|(_,l)|l.spendable&&l.loose&&l.qty>1&&c.items.get(&l.resource).is_some_and(|it|it.medium))
            &&b.held(id).filter(|(_,l)|c.items.contains_key(&l.resource)).count()==1).unwrap();
        let corpse=format!("{id}@{}",c.at);
        b.leave_estate(&c,id,&corpse,&r.place).unwrap();
        let (k,l)=b.held(&corpse).next().unwrap();
        let (key,resource,n)=(k.clone(),l.resource.clone(),l.qty);
        let leg=|qty|Leg{from:Source::Lot(corpse.clone(),key.clone()),resource:resource.clone(),qty,
            to:(!consume).then(||(id.clone(),None))};
        b.post(&c,&[leg(n-1)]).unwrap();
        assert_eq!(b.goods[&corpse][&key].qty,1);
        assert!(b.post(&c,&[leg(2)]).is_err());
        assert_eq!(b.goods[&corpse][&key].qty,1);
        b.post(&c,&[leg(1)]).unwrap();
        assert!(b.goods.get(&corpse).is_none());
        b.verify(&c,&[]).unwrap();
        verify(&b);
    }
}

fn verify(book:&Ledger){
    let mut built:Ledger=serde_json::from_slice(&serde_json::to_vec(book).unwrap()).unwrap();
    built.reindex();
    for site in book.ground.keys().chain(built.ground.keys()){
        assert!(book.ground.get(site).into_iter().flatten().eq(built.ground.get(site).into_iter().flatten()));
    }
}

#[test]
fn ground_tracks_partial_merged_failed_and_complete_moves(){
    let c=county();
    let mut book=Ledger::open(&c,&[]).unwrap();
    let (id,site,key,l)=c.residents.iter().find_map(|(id,r)|{
        let (key,l)=book.ground_at(&r.place).find(|(_,l)|l.spendable&&l.loose&&l.qty>1&&
            r.body.household.contains(&l.owner)&&!c.products.needs_vessel(&l.resource))?;
        Some((id.clone(),r.place.clone(),key.clone(),l.clone()))
    }).expect("同户可取多件散货");
    let ground=|qty|Leg{from:Source::Lot(l.owner.clone(),key.clone()),resource:l.resource.clone(),qty,to:Some((id.clone(),None))};
    let put=|b:&Ledger,qty|{
        let held=b.held(&id).find(|(_,m)|m.place.is_none()&&m.loose&&m.resource==l.resource&&m.purpose==l.purpose).unwrap();
        Leg{from:Source::Lot(id.clone(),held.0.clone()),resource:l.resource.clone(),qty,to:Some((l.owner.clone(),Some(site.clone())))}
    };
    let before=serde_json::to_vec(&book).unwrap();
    assert_eq!(book.post(&c,&[ground(l.qty),ground(1)]),Err(DENIED));
    assert_eq!(before,serde_json::to_vec(&book).unwrap());
    verify(&book);
    book.post(&c,&[ground(1)]).unwrap();
    assert_eq!(book.goods[&l.owner][&key].qty,l.qty-1);
    verify(&book);
    book.post(&c,&[put(&book,1)]).unwrap();
    assert_eq!(book.goods[&l.owner][&key].qty,l.qty);
    verify(&book);
    book.post(&c,&[ground(l.qty)]).unwrap();
    assert!(!book.goods[&l.owner].contains_key(&key));
    verify(&book);
    book.post(&c,&[put(&book,l.qty)]).unwrap();
    verify(&book);
}

#[test]
fn market_trade_memory_ends_at_first_excluded_minute(){
    let c=county();
    let p=&c.parameters;
    let market=c.residents.values().find_map(|r|r.market.as_ref()).unwrap();
    let site=c.geo.by_name[market];
    let item=|medium|c.items.iter().find(|(_,it)|it.trade&&it.medium==medium).unwrap().0.clone();
    let deal=Deal{site,minute:c.at,sold:true,item:item(false),pieces:1,currency:item(true),amount:1};
    let r=Recall{market:Some(site),deals:vec![deal],..Default::default()};
    let end=c.at+p.history.min(p.stability+1);
    assert!(end>c.at);
    assert_eq!(r.market_evidence(p,end-1),(true,true));
    assert_eq!(r.market_evidence(p,end),(false,false));
    assert_eq!(r.market_evidence(p,end+1),(false,false));
}
