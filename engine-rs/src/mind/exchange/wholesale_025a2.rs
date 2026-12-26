//! 025a-2：常卖某货的居民向商队整批进货，以及余粮余盐的卖方底价不随钱包涨。
use super::*;
use crate::{day0::Day0,data::County,game::Game,ledger::{Leg,Source}};
use std::{collections::BTreeSet,path::Path};

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}
fn carried(g:&Game,id:&str,good:&str)->i128{
    g.ledger().carried(id).filter(|l|l.resource==good&&l.spendable).map(|l|l.qty).sum()
}
fn accepts(plan:&Option<Plan>,offer:&str)->bool{
    matches!(plan,Some(Plan::Negotiate("offer.accept",s)) if s.targets.get("offer").is_some_and(|o|o==offer))
}
// 计划要接的是哪位行商的哪一张整包卖单。
fn caravan_lot(c:&County,g:&Game,plan:&Option<Plan>,good:&str)->Option<(String,i64)>{
    let Some(Plan::Negotiate("offer.accept",s))=plan else{return None};
    let o=g.offers().get(s.targets.get("offer")?.as_str())?;
    (o.give==good&&c.visitors.contains_key(&o.maker)).then(||(o.id.clone(),o.qty))
}
fn accept(c:&County,g:&mut Game,id:&str,offer:&str){
    let mut s=Selection::default();
    s.targets.insert("offer".into(),offer.into());
    g.trade(c,id,"offer.accept",&s).unwrap();
}
// 有人把一包货拆成两笔零卖、手里已卖空：商队再挂出同一包且比他零卖价便宜，他整包吃下补库；
// 只买过没卖过的人不吃，只零卖了半包时整包超出缺口也不吃，补够近来卖出的量后不再吃。
#[test]
fn wholesale_025a2_reseller_restocks_whole_caravan_lots(){
    let c=county();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let arrival=c.routes[0].arrival(&c,c.at);
    let open=arrival+c.parameters.market.open_minute;
    let close=arrival+c.parameters.market.close_minute;
    g.advance(&c,open,None).unwrap();
    // 在集上找一张商队整包卖单，一位付得起两包、手里没有这货的居民，和另一位付得起的居民。
    let found=loop{
        let found=c.visitors.iter().find_map(|(seller,t)|{
            let r=&c.routes[t.route?];
            let offer=g.posted(g.actors().id(seller)).find(|o|r.supply.contains_key(&o.give)&&o.qty>=2)?.clone();
            let site=g.actors()[seller].site().clone();
            let able=|id:&String,coins:i64|{
                let a=&g.actors()[id];
                a.visible_at(&site)&&!a.busy()&&a.able(&c)&&g.payment(id,&offer.want,coins).is_some_and(|key|
                    g.mobile_exchange(&c,id,&key,coins,&offer.give,offer.qty,false).is_ok())
            };
            let shop=c.residents.keys().filter(|id|able(id,offer.want_qty*3)&&carried(&g,id,&offer.give)==0&&
                g.projected(&c,id.as_str()).is_ok_and(|b|b.recall.market==Some(b.location)&&b.owned(&offer.give)==0&&
                    b.upkeep(&offer.want).is_some_and(|k|b.wallet(&offer.want)-i128::from(offer.want_qty)*3>=k)))
                .max_by_key(|id|carried(&g,id,&offer.want))?.clone();
            let buyer=c.residents.keys().find(|id|**id!=shop&&able(id,offer.want_qty*2))?.clone();
            let coin=offer.want.clone();
            Some((seller.clone(),offer,shop,buyer,coin))
        });
        if let Some(found)=found{break found;}
        assert!(g.minute+1<close,"no caravan lot with two funded residents");
        g.advance(&c,g.minute+1,None).unwrap();
    };
    let (seller,first,shop,buyer,coin)=found;
    let (good,n,price)=(first.give.clone(),first.qty,first.want_qty);
    // 自己买来一包：只是买过，不算转卖。
    accept(&c,&mut g,&shop,&first.id);
    g.caravan_step(&c,&seller,None).unwrap();
    let relisted=|g:&Game|g.posted(g.actors().id(&seller)).find(|o|o.give==good).map(|o|(o.id.clone(),o.qty,o.want_qty));
    let (lot,qty,cost)=relisted(&g).expect("caravan relists the next whole lot");
    assert_eq!((qty,cost),(n,price));
    let plan=g.projected(&c,shop.as_str()).unwrap().buy(&[],false);
    assert!(!accepts(&plan,&lot)&&caravan_lot(&c,&g,&plan,&good).is_none(),"a mere buyer does not stock up");
    // 拆成两笔零卖给另一位居民，每笔都要整包的价钱，单价是商队的两倍上下。
    let mut retail=|g:&mut Game,qty:i64|{
        let mut post=Selection::default();
        post.lot=Some((shop.clone(),g.payment(&shop,&good,qty).unwrap()));
        post.targets.insert("want".into(),coin.clone());
        post.numbers.extend([("qty".into(),qty),("wantQty".into(),price),("minutes".into(),c.parameters.expiry)]);
        g.trade(&c,&shop,"offer.post",&post).unwrap();
        let resale=g.posted(g.actors().id(&shop)).max_by_key(|o|o.seq).unwrap().id.clone();
        accept(&c,g,&buyer,&resale);
    };
    retail(&mut g,n/2);
    let plan=g.projected(&c,shop.as_str()).unwrap().buy(&[],false);
    assert!(caravan_lot(&c,&g,&plan,&good).is_none(),"half a lot sold does not justify a whole lot");
    retail(&mut g,n-n/2);
    assert_eq!(carried(&g,&shop,&good),0);
    let b=g.projected(&c,shop.as_str()).unwrap();
    assert_eq!(b.recall.deals.iter().filter(|d|d.sold&&d.item==good).map(|d|d.pieces).sum::<i64>(),n);
    // 整包比他刚卖的便宜，缺口正是刚卖出的一包：成批吃下，不是只买一天自用。
    let plan=b.buy(&[],false);
    let (lot,size)=caravan_lot(&c,&g,&plan,&good).expect("reseller must take a whole caravan lot");
    assert_eq!(size,n);
    let species=&b.view.body.species;
    for (i,need) in b.view.body.needs.iter().enumerate(){
        let Some(&unit)=c.items[&good].supply[species].get(&need.id) else{continue};
        if unit>0{assert!(i128::from(n)*i128::from(unit)>i128::from(b.daily(i)),"{good} lot is more than one day's own use");}
    }
    drop(b);
    let total=g.ledger().opening_totals(&c).unwrap();
    accept(&c,&mut g,&shop,&lot);
    assert_eq!(carried(&g,&shop,&good),i128::from(n));
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
    // 补够近来卖出的量就停。
    g.caravan_step(&c,&seller,None).unwrap();
    assert!(relisted(&g).is_some());
    let plan=g.projected(&c,shop.as_str()).unwrap().buy(&[],false);
    assert!(caravan_lot(&c,&g,&plan,&good).is_none(),"restock stops at the turnover level");
    g.verify_invariants(&c).unwrap();
}

// 带着自留之外余粮的卖家，钱包翻十倍，面对同一张公开求购单的卖粮底价不变，仍低于该求购价，市面不会因他变富而冻住。
#[test]
fn surplus_025a2_seller_floor_ignores_a_tenfold_wallet(){
    let c=county();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let coin=c.items.iter().find(|(_,it)|it.trade&&it.medium).unwrap().0.clone();
    // 卖家：身上有钱、手头有能补身体某项需要的余货；买家：同处、有钱。
    let pick=c.residents.keys().find_map(|seller|{
        let b=g.projected(&c,seller.as_str()).ok()?;
        if b.wallet(&coin)<=0{return None;}
        let species=&b.view.body.species;
        let (good,qty)=c.items.iter().find_map(|(name,it)|{
            let feeds=it.trade&&!it.medium&&it.supply.get(species).is_some_and(|s|b.view.body.needs.iter().any(|n|s.get(&n.id).is_some_and(|&u|u>0)));
            if !feeds||!b.products.id.contains_key(name.as_str()){return None;}
            let qty=b.surplus(name)/2;
            (qty>0).then(||(name.clone(),qty))
        })?;
        let site=g.actors()[seller].site().clone();
        let buyer=c.residents.keys().find(|id|*id!=seller&&g.actors()[*id].visible_at(&site)&&g.payment(id,&coin,1).is_some())?.clone();
        Some((seller.clone(),buyer,good,qty))
    }).expect("a seller with surplus food and a co-located buyer");
    let (seller,buyer,good,qty)=pick;
    let q=i64::try_from(qty).unwrap();
    let mut bid=Selection::default();
    bid.lot=Some((buyer.clone(),g.payment(&buyer,&coin,1).unwrap()));
    bid.targets.insert("want".into(),good.clone());
    bid.numbers.extend([("qty".into(),1),("wantQty".into(),q),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer,"offer.post",&bid).unwrap();
    let before=g.projected(&c,seller.as_str()).unwrap();
    assert!(before.surplus(&good)>=qty);
    let wallet=before.wallet(&coin);
    let floor=before.ask(&good,&coin,qty).unwrap();
    let old=before.rebuy(&good,&coin,qty).unwrap();
    drop(before);
    // 别的居民把钱实打实转给他，直到他的钱包是原来的十倍以上。
    let mut legs=vec![];
    let mut need=wallet*9;
    for donor in c.residents.keys().filter(|id|**id!=seller&&**id!=buyer){
        if need<=0{break;}
        for (key,l) in g.ledger().held(donor).filter(|(_,l)|l.resource==coin&&l.spendable&&l.place.is_none()){
            let qty=l.qty.min(need);
            need-=qty;
            legs.push(Leg{from:Source::Lot(donor.clone(),key.clone()),resource:coin.clone(),qty,to:Some((seller.clone(),None))});
            if need<=0{break;}
        }
    }
    assert!(need<=0,"not enough coin in the county");
    let total=g.ledger().opening_totals(&c).unwrap();
    g.post(&c,&legs).unwrap();
    assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
    let after=g.projected(&c,seller.as_str()).unwrap();
    assert!(after.wallet(&coin)>=wallet*10);
    assert!(after.surplus(&good)>=qty);
    // 余货底价只看公开求购价与余量，钱包翻十倍分文不涨，且不高于买方的一枚出价。
    assert_eq!(after.ask(&good,&coin,qty),Some(floor));
    // 对照：旧的回购口径随钱包线性上涨。
    let rich=after.rebuy(&good,&coin,qty).unwrap();
    assert!(rich>old&&floor<rich,"wallet-based buy-back should have risen past the floor: {old} -> {rich}, floor {floor}");
}

#[test]
fn surplus_030c_reprices_a_real_old_sale_and_keeps_rations_protected(){
    let c=county();
    let mut g=Game::new(&c);
    g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
    let coin=c.items.iter().find(|(_,it)|it.trade&&it.medium).unwrap().0.clone();
    let (seller,buyer,good,qty)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id.as_str()).ok()?;
        let (good,qty)=c.items.iter().find_map(|(name,it)|{
            if !c.products.id.contains_key(name.as_str())||c.products.made[c.products.id[name].0]{return None;}
            let qty=b.surplus(name)/8;
            (it.trade&&!it.medium&&qty>1&&b.owned(name)>b.surplus(name)&&b.glut(name,&coin,qty,None).is_none()
                &&b.view.body.needs.iter().any(|n|it.supply[&b.view.body.species].get(&n.id).is_some_and(|&q|q>0)))
                .then(||(name.clone(),qty))
        })?;
        let buyer=c.residents.keys().find(|other|*other!=id&&g.actors()[*other].visible_at(g.actors()[id].site())
            &&g.payment(other,&coin,4).is_some())?.clone();
        Some((id.clone(),buyer,good,qty))
    }).expect("funded neighbours with surplus provisions");
    // 将真实家仓货物拿到手，完成一笔高价成交，不能直接伪造价格记忆。
    let owners:Vec<_>=g.actors()[&seller].body.household.iter().cloned().chain(std::iter::once(seller.clone())).collect();
    let mut short=qty*3;
    let legs:Vec<_>=owners.iter().flat_map(|owner|g.ledger().held(owner).map(move |(key,l)|(owner,key,l)))
        .filter(|(_,_,l)|l.resource==good&&l.spendable&&l.place.is_some()).filter_map(|(owner,key,l)|{
            let n=short.min(l.qty);short-=n;
            (n>0).then(||Leg{from:Source::Lot(owner.clone(),key.clone()),resource:good.clone(),qty:n,to:Some((seller.clone(),None))})
        }).collect();
    assert_eq!(short,0);
    g.post(&c,&legs).unwrap();
    let grain_key=g.payment(&seller,&good,1).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(seller.clone(),grain_key),resource:good.clone(),qty:1,to:Some((buyer.clone(),None))}]).unwrap();
    let b=g.projected(&c,seller.as_str()).unwrap();
    let keep=b.owned(&good)-b.surplus(&good);
    let quote=i64::try_from(ceil(2*b.owned(&good),qty*keep).max(1)).unwrap();drop(b);
    let mut public=Selection::default();public.lot=Some((buyer.clone(),g.payment(&buyer,&good,1).unwrap()));
    public.targets.insert("want".into(),coin.clone());
    public.numbers.extend([("qty".into(),1),("wantQty".into(),quote),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer,"offer.post",&public).unwrap();
    let public_ask=g.posted(g.actors().id(&buyer)).find(|o|o.give==good).unwrap().id.clone();
    let anchored=g.projected(&c,seller.as_str()).unwrap().reserve(&good,&coin,qty).unwrap();
    assert!(anchored.0>1,"the real public seller reference has a nontrivial reservation price");
    let mut bid=Selection::default();
    bid.lot=Some((buyer.clone(),g.payment(&buyer,&coin,1).unwrap()));bid.targets.insert("want".into(),good.clone());
    bid.numbers.extend([("qty".into(),1),("wantQty".into(),qty as i64),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer,"offer.post",&bid).unwrap();
    assert_eq!(g.projected(&c,seller.as_str()).unwrap().reserve(&good,&coin,qty),Some(anchored),
        "a one-coin bid cannot overwrite the existing seller reference");
    let mut cancel_public=Selection::default();cancel_public.targets.insert("offer".into(),public_ask);
    g.trade(&c,&buyer,"offer.cancel",&cancel_public).unwrap();
    let grain_key=g.payment(&buyer,&good,1).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(buyer.clone(),grain_key),resource:good.clone(),qty:1,to:Some((seller.clone(),None))}]).unwrap();
    let b=g.projected(&c,seller.as_str()).unwrap();
    assert!(b.recall.deals.is_empty());
    let mut cold=super::super::work::Intent::default();b.ask_listings(&mut cold,&[]);
    assert!(cold.listings.iter().any(|(_,l)|l.want==coin&&l.want_qty==1&&g.ledger().lot(&seller,&l.from).is_some_and(|lot|lot.resource==good)),
        "visible public demand starts a first ask for the surplus good");drop(b);
    let mut cancel=Selection::default();cancel.targets.insert("offer".into(),g.posted(g.actors().id(&buyer)).next().unwrap().id.clone());
    g.trade(&c,&buyer,"offer.cancel",&cancel).unwrap();
    let mut s=Selection::default();
    s.lot=Some((seller.clone(),g.payment(&seller,&good,qty as i64).unwrap()));
    s.targets.insert("want".into(),coin.clone());
    s.numbers.extend([("qty".into(),qty as i64),("wantQty".into(),4),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&seller,"offer.post",&s).unwrap();
    let offer=g.posted(g.actors().id(&seller)).next().unwrap().id.clone();
    accept(&c,&mut g,&buyer,&offer);
    let b=g.projected(&c,seller.as_str()).unwrap();
    let (price,open,floor)=b.reserve(&good,&coin,qty).unwrap();
    assert!(b.surplus(&good)>=qty&&b.glut(&good,&coin,qty,b.prior(&good,&coin,qty,true)).is_some());
    assert!(price<4&&floor<open&&floor>=b.material_cost(&good,&coin,qty).max(1));
    let mut intent=super::super::work::Intent::default();
    b.ask_listings(&mut intent,&[]);
    let listing=intent.listings.iter().find(|(_,l)|l.want==coin&&l.qty==qty as i64).expect("repriced ask");
    assert_eq!(listing.1.want_qty,i64::try_from(price).unwrap());
    let price=listing.1.want_qty;
    // 超过余量就涉及自留，余货折扣不再适用。
    let ration=b.surplus(&good)+1;
    assert!(b.glut(&good,&coin,ration,None).is_none());
    assert_eq!(b.buy_back(&good,&coin,ration),b.rebuy(&good,&coin,ration));
    drop(b);
    s.lot=Some((seller.clone(),g.payment(&seller,&good,qty as i64).unwrap()));s.numbers.insert("wantQty".into(),price);
    g.trade(&c,&seller,"offer.post",&s).unwrap();
    let offer=g.posted(g.actors().id(&seller)).next().unwrap().id.clone();
    accept(&c,&mut g,&buyer,&offer);
    let mut remove=carried(&g,&seller,&good)-(qty-1);
    let house=g.actors()[&seller].body.household[0].clone();
    let home=g.actors()[&seller].home.clone().unwrap();
    let legs:Vec<_>=g.ledger().held(&seller).filter(|(_,l)|l.place.is_none()&&l.spendable&&l.resource==good).filter_map(|(key,l)|{
        let n=remove.min(l.qty);remove-=n;
        (n>0).then(||Leg{from:Source::Lot(seller.clone(),key.clone()),resource:good.clone(),qty:n,to:Some((house.clone(),Some(home.clone())))})
    }).collect();
    assert_eq!(remove,0);g.post(&c,&legs).unwrap();
    let b=g.projected(&c,seller.as_str()).unwrap();let mut fragment=super::super::work::Intent::default();
    b.ask_listings(&mut fragment,&[]);
    assert!(!fragment.listings.iter().any(|(_,l)|g.ledger().lot(&seller,&l.from).is_some_and(|lot|lot.resource==good)),
        "an incomplete historical packet must not generate minute-by-minute smaller asks");drop(b);
    g.verify_invariants(&c).unwrap();
}
