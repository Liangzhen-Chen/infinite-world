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
        let mut world=crate::game::Game::new(&c);
        world.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let money=|l:&Lot|l.spendable&&l.loose&&l.qty>1&&c.items[&l.resource].medium;
        let garment=|l:&Lot|l.spendable&&l.instance.is_some()&&l.qty==1&&l.place.is_none()&&
            c.usage.rules.get(&l.resource).is_some_and(|rule|rule.days);
        let (id,r,recipient)=c.residents.iter().find_map(|(id,r)|{
            if b.held(id).filter(|(_,l)|money(l)).count()!=1||!b.held(id).any(|(_,l)|garment(l))||
                b.held(id).any(|(_,l)|!money(l)&&!garment(l)){return None;}
            let peer=c.residents.iter().find(|(p,a)|*p!=id&&a.place==r.place&&world.actors()[*p].shares_household(&world.actors()[id]))?;
            Some((id,r,peer.0))
        }).expect("co-resident with only cash and worn clothes");
        let (batch,coin)=b.held(id).find(|(_,l)|money(l)).unwrap();
        let (batch,balance)=(batch.clone(),serde_json::to_value(coin).unwrap());
        let garments:Vec<_>=b.held(id).filter(|(_,l)|garment(l))
            .map(|(k,l)|(k.clone(),l.instance.clone().unwrap(),l.resource.clone())).collect();
        for (key,piece,resource) in garments{
            b.set_holding(&c,id,&key,None).unwrap();
            let leg=Leg{from:Source::Lot(id.clone(),key.clone()),resource,qty:1,to:Some((recipient.clone(),Some(r.place.clone())))};
            b.post(&c,std::slice::from_ref(&leg)).unwrap();
            assert!(b.post(&c,&[leg]).is_err());
            let received=&b.goods()[recipient][&key];
            assert_eq!((&received.owner,received.instance.as_ref(),received.qty),(recipient,Some(&piece),1));
            assert_eq!(received.place.as_ref(),Some(&r.place));
            assert!(b.held(id).all(|(_,l)|l.instance.as_ref()!=Some(&piece)));
        }
        assert_eq!(b.held(id).count(),1);
        assert_eq!(serde_json::to_value(&b.goods()[id][&batch]).unwrap(),balance);
        let corpse=format!("{id}@{}",c.at);
        b.leave_estate(&c,id,&corpse,&r.place).unwrap();
        let (k,l)=b.held(&corpse).next().unwrap();
        let (key,resource,n)=(k.clone(),l.resource.clone(),l.qty);
        let leg=|qty|Leg{from:Source::Lot(corpse.clone(),key.clone()),resource:resource.clone(),qty,
            to:(!consume).then(||(id.clone(),None))};
        b.post(&c,&[leg(n-1)]).unwrap();
        assert_eq!(b.goods()[&corpse][&key].qty,1);
        assert!(b.post(&c,&[leg(2)]).is_err());
        assert_eq!(b.goods()[&corpse][&key].qty,1);
        b.post(&c,&[leg(1)]).unwrap();
        assert!(b.goods().get(&corpse).is_none());
        b.verify(&c,&[]).unwrap();
        verify(&b);
    }
}

fn verify(book:&Ledger){
    let mut built:Ledger=serde_json::from_slice(&serde_json::to_vec(book).unwrap()).unwrap();
    built.reindex();
    for site in book.ground().keys().chain(built.ground().keys()){
        assert!(book.ground().get(site).into_iter().flatten().eq(built.ground().get(site).into_iter().flatten()));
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
    assert_eq!(book.goods()[&l.owner][&key].qty,l.qty-1);
    verify(&book);
    book.post(&c,&[put(&book,1)]).unwrap();
    assert_eq!(book.goods()[&l.owner][&key].qty,l.qty);
    verify(&book);
    book.post(&c,&[ground(l.qty)]).unwrap();
    assert!(!book.goods()[&l.owner].contains_key(&key));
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
