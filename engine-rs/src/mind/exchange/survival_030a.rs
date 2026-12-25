//! 030A 五项通用求生与定价机制的反证。人物、地点、货物都从开局数据按性质筛出，不认名字。
use super::*;
use crate::{day0::Day0,data::County,game::{Action,Game},index::Good,ledger::{Leg,Source},memory::Trace,mind::work::Intent};
use std::{collections::BTreeSet,path::Path};

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}
fn seat(c:&County,id:&str)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,BTreeSet::from([id.to_owned()])).unwrap();
    g
}
// 照真实推进到头一个开市日，再由各例安排当事人的处境。
fn market_day(c:&County,id:&str)->Game{
    let mut g=seat(c,id);
    g.advance(c,c.parameters.market.hours(g.minute,c.day).0,None).unwrap();
    assert!(c.parameters.market.hours(g.minute,c.day).1.is_some());
    g
}
fn town(c:&County,place:&str)->String{c.places[place].town.clone().unwrap()}
fn put(c:&County,g:&mut Game,id:&str,place:&str){
    if g.actors()[id].busy(){g.interrupt(c,id).unwrap();}
    let a=&g.actors()[id];
    if a.site()==place{return;}
    let (_,landing)=c.walk(a.site(),a.pos(),place,g.minute,a.body.speed).unwrap();
    g.land(c,id,place.into(),landing,None);
}
// 只改当事人身上各项亏空，其余存档内容原样读回。
fn levels(c:&County,g:&Game,id:&str,set:&[(usize,i64)],blind:Option<usize>)->Game{
    let mut v=serde_json::to_value(g).unwrap();
    let a=&mut v["actors"][id];
    a["anchor"]=serde_json::Value::Null;
    a["settled"]=g.minute.into();
    for (i,n) in a["body"]["needs"].as_array_mut().unwrap().iter_mut().enumerate(){
        n["severity"]=set.iter().find(|p|p.0==i).map_or(0,|p|p.1).into();
    }
    // 已在家里扑过空，不再指望那里。
    if let Some(k)=blind{for t in a["trials"].as_array_mut().unwrap(){if t["need"]==k{t["stuck"]=99.into();}}}
    let mut out:Game=serde_json::from_value(v).unwrap();
    out.restore_indexes(c).unwrap();
    out
}
fn live(c:&County,g:&mut Game,id:&str,minutes:i64){
    let end=g.minute+minutes;
    while g.minute<end&&!g.actors()[id].lost{
        if !g.actors()[id].busy(){g.decide(c,id).unwrap();}
        let a=&g.actors()[id];
        let next=a.activity().as_ref().map(|x|x.due).or(a.alarm_time()).unwrap_or(end).clamp(g.minute+1,end);
        g.advance(c,next,Some(id)).unwrap();
    }
}
// 把县里真有的货整件过到某人手上，够数为止。
fn give(c:&County,g:&mut Game,to:&str,good:&str,mut qty:i128){
    let rows:Vec<_>=c.residents.iter().flat_map(|(id,r)|r.body.household.iter().chain([id])).collect::<BTreeSet<_>>().into_iter()
        .filter(|h|h.as_str()!=to).flat_map(|h|g.ledger().held(h).filter(|(_,l)|l.resource==good&&l.loose&&l.spendable)
            .map(move |(k,l)|(h.clone(),k.clone(),l.qty))).collect();
    for (owner,key,have) in rows{
        if qty<=0{break;}
        let n=have.min(qty);
        g.post(c,&[Leg{from:Source::Lot(owner,key),resource:good.into(),qty:n,to:Some((to.into(),None))}]).unwrap();
        qty-=n;
    }
    assert!(qty<=0,"not enough {good} in the county");
}
// 某户存货只留这么多，其余过给另一户，再让当事人回家看过一眼。
fn pantry(c:&County,g:&mut Game,id:&str,good:&str,keep:i128){
    let house=c.residents[id].body.household[0].clone();
    let away=c.residents.values().filter_map(|r|r.body.household.first()).find(|h|**h!=house).unwrap().clone();
    let place=c.residents[id].home.clone().unwrap();
    let mut left=keep;
    let rows:Vec<_>=g.ledger().held(&house).filter(|(_,l)|l.resource==good).map(|(k,l)|(k.clone(),l.qty)).collect();
    for (key,have) in rows{
        let n=have-left.min(have);
        left-=have-n;
        if n>0{g.post(c,&[Leg{from:Source::Lot(house.clone(),key),resource:good.into(),qty:n,to:Some((away.clone(),Some(place.clone())))}]).unwrap();}
    }
    put(c,g,id,&place);
    g.observe(c,id,true);
}
fn post(c:&County,g:&mut Game,id:&str,give:&str,qty:i64,want:&str,want_qty:i64){
    let key=g.ledger().held(id).find(|(k,l)|l.place.is_none()&&l.resource==give&&l.qty>=qty.into()&&g.can_pay(c,id,k,l)).unwrap().0.clone();
    let mut s=Selection::default();
    s.lot=Some((id.into(),key));
    s.targets.insert("want".into(),want.into());
    s.numbers.extend([("qty".into(),qty),("wantQty".into(),want_qty),("minutes".into(),c.parameters.expiry)]);
    g.trade(c,id,"offer.post",&s).unwrap();
}
fn carried(g:&Game,id:&str,good:&str)->i128{
    g.ledger().held(id).filter(|(_,l)|l.place.is_none()&&l.resource==good).map(|(_,l)|l.qty).sum()
}
struct Cast{town:String,village:String,market:String,coin:String,food:String,hunger:usize}
// 住在集市所在聚落的一家和外来的一家，各取一位成人；口粮取镇上那家存得最多的吃食。
fn cast(c:&County)->Cast{
    let g=seat(c,c.residents.keys().next().unwrap());
    let adult=|id:&str|c.residents[id].home.is_some()&&!c.residents[id].body.household.is_empty()&&g.actors()[id].able(c)
        &&g.ledger().held(id).any(|(_,l)|c.items[&l.resource].medium);
    let near=|id:&str|c.residents[id].market.as_ref().is_some_and(|m|town(c,m)==town(c,c.residents[id].home.as_ref().unwrap()));
    let id=c.residents.keys().find(|id|adult(id)&&near(id)).unwrap();
    let r=&c.residents[id];
    let hunger=r.body.needs.iter().position(|n|n.overflow.is_some()).unwrap();
    let food=g.ledger().held(&r.body.household[0]).filter(|(_,l)|c.items[&l.resource].trade&&
        c.items[&l.resource].supply[&r.body.species].get(&r.body.needs[hunger].id).is_some_and(|&q|q>0))
        .max_by_key(|(_,l)|l.qty).unwrap().1.resource.clone();
    let coin=g.ledger().held(id).find(|(_,l)|c.items[&l.resource].medium).unwrap().1.resource.clone();
    let village=c.residents.keys().find(|v|adult(v)&&!near(v)&&c.residents[*v].market==r.market&&
        g.ledger().held(&c.residents[*v].body.household[0]).any(|(_,l)|l.resource==food)).unwrap().clone();
    Cast{town:id.clone(),village,market:r.market.clone().unwrap(),coin,food,hunger}
}
// 集市所在聚落里能当场喝的水，以及它解的那种需要。
fn well(c:&County,p:&Cast)->(String,String,usize){
    let body=&c.residents[&p.village].body;
    c.sources.iter().filter(|(place,_)|c.places[*place].town==c.places[&p.market].town).find_map(|(place,rows)|{
        let row=rows.iter().find(|s|s.facility&&c.products.needs_vessel(&s.product))?;
        let need=body.needs.iter().position(|n|c.items[&row.product].supply[&body.species].get(&n.id).is_some_and(|&q|q>0))?;
        Some((place.clone(),row.product.clone(),need))
    }).unwrap()
}

#[test]
fn a_visitor_uses_the_public_well_only_where_they_stand(){
    let c=county();
    let p=cast(&c);
    let (place,water,thirst)=well(&c,&p);
    let site=c.geo.by_name[&place];
    let id=&p.village;
    assert!(!c.residents[id].known.contains(&place),"an outsider must not start out knowing the well");
    let feel=c.residents[id].body.needs[thirst].feel.unwrap();
    let mut g=levels(&c,&seat(&c,id),id,&[(thirst,feel)],None);
    let common=|g:&Game|{
        let mut b=g.projected(&c,id).unwrap();
        g.routes(&c,id,&mut b);
        let foreign=b.trips.iter().filter(|t|t.common&&t.town.is_some()&&t.town!=b.local_town&&t.town!=b.town).count();
        (b.trips.iter().any(|t|t.site==site&&t.common&&t.products.contains(&water.as_str())),foreign)
    };
    assert_eq!(common(&g),(false,0),"nothing abroad is known before the trip");
    put(&c,&mut g,id,&p.market);
    assert_eq!(common(&g),(true,0));
    g.decide(&c,id).unwrap();
    assert!(matches!(&g.actors()[id].activity().as_ref().unwrap().action,Action::Walk{place:to,..} if town(&c,to)==town(&c,&p.market)));
    live(&c,&mut g,id,c.day/12);
    let a=&g.actors()[id];
    assert!(a.body_at(&c,g.minute).needs[thirst].severity<feel,"still thirsty in town");
    assert!(a.trials.iter().any(|t|t.site==site&&t.need==thirst&&t.won>0),"having drunk there is remembered");
    // 回到本村，只剩亲身喝过的记忆，镇上的地标不会变成常识。
    put(&c,&mut g,id,c.residents[id].home.as_ref().unwrap());
    assert_eq!(common(&g).1,0);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn someone_pinned_by_their_load_puts_it_down_to_reach_water(){
    let c=county();
    let p=cast(&c);
    let (_,water,thirst)=well(&c,&p);
    let id=&p.village;
    let need=&c.residents[id].body.needs[thirst];
    let worst=need.marks.iter().copied().filter(|&m|m<need.lethal.unwrap()).next_back().unwrap();
    let base=levels(&c,&seat(&c,id),id,&[(thirst,worst)],None);
    // 自家的一只空器皿，整件带上路。
    let house=&c.residents[id].body.household[0];
    let (jar,pot)=base.ledger().held(house).find(|(k,l)|l.spendable&&super::super::vessel::holds(&c.items[&l.resource],&water)>0&&
        base.ledger().contents(&c,house,k,1).unwrap().is_empty()).map(|(k,l)|(k.clone(),l.resource.clone())).unwrap();
    // 散货里挑一样与活命无关的重货。
    let ballast=c.items.iter().filter(|(name,it)|it.trade&&!it.medium&&it.fits.is_empty()&&it.supply[&c.residents[id].body.species].is_empty()&&
        c.residents.values().flat_map(|r|&r.body.household).collect::<BTreeSet<_>>().into_iter()
            .flat_map(|h|base.ledger().held(h)).filter(|(_,l)|l.resource==**name&&l.loose).map(|(_,l)|l.qty*i128::from(it.mass)).sum::<i128>()>
            3*i128::from(c.residents[id].body.capacity)).min_by_key(|(_,it)|it.mass).map(|(name,_)|name.clone());
    for heavy in [Some(p.food.clone()),ballast].into_iter().flatten(){
        let mut g=levels(&c,&base,id,&[(thirst,worst)],None);
        g.post(&c,&[Leg{from:Source::Lot(house.clone(),jar.clone()),resource:pot.clone(),qty:1,to:Some((id.clone(),None))}]).unwrap();
        put(&c,&mut g,id,&p.market);
        let (limit,load)={let b=g.projected(&c,id).unwrap();(i128::from(b.view.motion.capacity),b.carried_mass())};
        let ration=limit/4/i128::from(c.items[&p.food].mass);
        if heavy!=p.food{give(&c,&mut g,id,&p.food,ration);}
        give(&c,&mut g,id,&heavy,(2*limit-load)/i128::from(c.items[&heavy].mass)+1);
        {
            let mut b=g.projected(&c,id).unwrap();
            g.routes(&c,id,&mut b);
            assert!(b.view.speed==0&&b.trips.is_empty(),"the load must pin them down");
        }
        g.decide(&c,id).unwrap();
        let end=g.actors()[id].activity().as_ref().unwrap().due;
        g.advance(&c,end,Some(id)).unwrap();
        let mass=g.ledger().mass(&c,id);
        assert!(mass<=limit&&mass>limit-i128::from(c.items[&heavy].mass),"put down just enough: {mass}/{limit}");
        assert_eq!(carried(&g,id,&pot),1,"the water pot stays");
        if heavy!=p.food{assert_eq!(carried(&g,id,&p.food),ration,"rations stay while other goods can go");}
        live(&c,&mut g,id,c.day/4);
        let a=&g.actors()[id];
        assert!(!a.lost&&a.body_at(&c,g.minute).needs[thirst].severity<worst,"{heavy}: still parched beside the well");
        g.verify_invariants(&c).unwrap();
    }
}

#[test]
fn hunger_with_a_coin_left_still_earns_but_buys_first(){
    let c=county();
    let p=cast(&c);
    let mut g=market_day(&c,&p.town);
    // 履约先于自家打算，挑一位同镇、没有契约在身的人。
    let id=&c.residents.keys().find(|id|g.actors()[*id].able(&c)&&carried(&g,id,&p.coin)>0&&c.residents[*id].home.as_ref()
        .is_some_and(|h|town(&c,h)==town(&c,&p.market))&&g.known_agreements(id).next().is_none()).unwrap().clone();
    pantry(&c,&mut g,id,&p.food,0);
    // 家里别的吃食也一并挪走，手里只剩一枚钱。
    let body=&c.residents[id].body;
    let edible:BTreeSet<_>=g.ledger().held(&body.household[0]).filter(|(_,l)|c.items[&l.resource].supply[&body.species]
        .contains_key(&body.needs[p.hunger].id)).map(|(_,l)|l.resource.clone()).collect();
    for food in edible{pantry(&c,&mut g,id,&food,0);}
    let purse=carried(&g,id,&p.coin);
    let key=g.payment(id,&p.coin,purse as i64).unwrap();
    g.post(&c,&[Leg{from:Source::Lot(id.clone(),key),resource:p.coin.clone(),qty:purse-1,to:Some((p.village.clone(),None))}]).unwrap();
    put(&c,&mut g,id,&p.market);
    let mut g=levels(&c,&g,id,&[(p.hunger,UNIT)],Some(p.hunger));
    // 听过有人收本地能白取的一样干货。
    let fuel=c.products.fuel.iter().position(|&x|x).map(Good).unwrap();
    let now=g.minute;
    g.recall_mut(id).orders=vec![(fuel,20,Trace{minute:now,repeats:0})];
    let plan=|g:&Game,open:bool|{
        let mut b=g.projected(&c,id).unwrap();
        b.household_enabled=true;
        if !open{b.hours.1=None;}
        let mut intent=Intent::default();
        let plan=b.choose_plan(&mut intent,None).unwrap().unwrap();
        (plan,intent.listings.iter().any(|(_,s)|s.want==p.food))
    };
    assert!(g.projected(&c,id).unwrap().has_money());
    // 散集以后没处买，拿着一枚钱也去备货。
    assert!(matches!(plan(&g,false).0,Plan::Start(Action::Walk{..}|Action::Work{..}|Action::Stow{..},_)),"idle with one coin");
    // 正开市而钱够买一天的，守着集等货，并把求购挂出去。
    let (stay,bid)=plan(&g,true);
    assert!(matches!(stay,Plan::Idle(_))&&bid,"left the open market with money for food");
    // 眼前有买得起的口粮，先买。
    let seller=&p.village;
    put(&c,&mut g,seller,&p.market);
    g=levels(&c,&g,seller,&[],None);
    g=levels(&c,&g,id,&[(p.hunger,UNIT)],Some(p.hunger));
    let ration={let b=g.projected(&c,id).unwrap();
        ceil(UNIT.into(),ratio(b.nutrition_at(p.hunger,&p.food),UNIT,b.view.body.needs[p.hunger].reserve).into())} as i64;
    give(&c,&mut g,seller,&p.food,i128::from(ration)*4);
    let dear=levels(&c,&g,id,&[(p.hunger,UNIT)],Some(p.hunger));
    post(&c,&mut g,seller,&p.food,ration*2,&p.coin,1);
    let Plan::Negotiate(op@"offer.accept",pick)=plan(&g,true).0 else{panic!("walked past affordable food")};
    g.trade(&c,id,op,&pick).unwrap();
    assert!(carried(&g,id,&p.food)>0&&carried(&g,id,&p.coin)==0);
    // 有卖的却差得远，就去挣钱，不抱着一枚钱干等。
    let mut dear=dear;
    post(&c,&mut dear,seller,&p.food,ration,&p.coin,9);
    assert!(!matches!(plan(&dear,true).0,Plan::Idle(_)),"waits by food that a coin cannot buy");
    g.verify_invariants(&c).unwrap();
}

#[test]
fn a_mildly_hungry_craftsman_still_buys_materials(){
    let c=county();
    let p=cast(&c);
    let base=market_day(&c,&p.town);
    let maker=&p.village;
    let mut seen=0;
    for id in c.residents.keys().filter(|id|*id!=maker&&base.actors()[*id].able(&c)&&!base.actors()[*id].busy()&&
        c.residents[*id].market.as_ref()==Some(&p.market)&&carried(&base,id,&p.coin)>0){
        let crafts=base.available_crafts(&c,id);
        let Some(good)=crafts.iter().flat_map(|(_,r,_)|&r.outputs).map(|o|c.products.id[&o.resource])
            .find(|&k|c.products.made[k.0]&&c.items.at(k.0).trade&&c.items.at(k.0).supply[&c.residents[id].body.species].is_empty()) else{continue};
        let name=c.products.name(good);
        let mut g=levels(&c,&base,maker,&[],None);
        put(&c,&mut g,maker,&p.market);
        put(&c,&mut g,id,&p.market);
        give(&c,&mut g,maker,&p.coin,40);
        post(&c,&mut g,maker,&p.coin,40,name,1);
        let now=g.minute;
        g.recall_mut(id).orders=vec![(good,1,Trace{minute:now,repeats:0})];
        let materials=|g:&Game,set:&[(usize,i64)]|{
            let g=levels(&c,g,id,set,None);
            let mut b=g.projected(&c,id).unwrap();
            g.routes(&c,id,&mut b);
            b.materials()
        };
        let calm=materials(&g,&[]);
        if calm.is_empty(){continue;}
        let body=&c.residents[id].body;
        let hungry=[(p.hunger,body.needs[p.hunger].feel.unwrap())];
        assert_eq!(materials(&g,&hungry),calm,"{id} stops buying materials when merely hungry");
        let (i,n)=body.needs.iter().enumerate().find(|(_,n)|n.lethal.is_some()).unwrap();
        let worst=n.marks.iter().copied().filter(|&m|m<n.lethal.unwrap()).next_back().unwrap();
        assert!(materials(&g,&[(i,worst)]).is_empty(),"{id} spends on materials while dying");
        give(&c,&mut g,maker,&p.food,1000);
        post(&c,&mut g,maker,&p.food,1000,&p.coin,1);
        assert!(materials(&g,&hungry).is_empty(),"{id} spends on materials beside food for sale");
        seen+=1;
        if seen==2{break;}
    }
    assert!(seen>0,"no craftsman had an order worth buying for");
}

#[test]
fn spare_goods_are_priced_by_demand_not_by_the_sellers_purse(){
    let c=county();
    let p=cast(&c);
    let id=&p.village;
    let mut g=market_day(&c,id);
    g=levels(&c,&g,id,&[],None);
    g=levels(&c,&g,&p.town,&[],None);
    put(&c,&mut g,id,&p.market);
    put(&c,&mut g,&p.town,&p.market);
    let good=c.products.id[&p.food];
    let spare=|g:&Game|{let b=g.projected(&c,id).unwrap();b.ready_to_sell(good)};
    // 从自家仓里带上街，家里仍留得足。
    give(&c,&mut g,id,&p.food,2000);
    assert!(spare(&g)>0);
    let day={let b=g.projected(&c,id).unwrap();
        ceil(b.daily(p.hunger).into(),ratio(b.nutrition_at(p.hunger,&p.food),UNIT,b.view.body.needs[p.hunger].reserve).into())};
    // 头一回上街就挂得出卖单，不卖家用，也不必先有成交。
    let listing=|g:&Game|{
        let b=g.projected(&c,id).unwrap();
        assert!(b.recall.deals.iter().all(|d|d.item!=p.food));
        let mut intent=Intent::default();
        b.ask_listings(&mut intent,&[]);
        let s=intent.listings.iter().find(|(_,s)|s.want==p.coin&&g.ledger().lot(id,&s.from).unwrap().resource==p.food).map(|(_,s)|(s.qty,s.want_qty));
        s.expect("spare food never reaches the stall")
    };
    let (qty,price)=listing(&g);
    assert!(i128::from(qty)<=day.min(spare(&g)));
    assert_eq!(price,1,"with nobody asking, a day's food starts at the smallest coin");
    // 同一批余货，口袋里多出两百枚钱也不抬价。
    let quote=|g:&Game,qty:i128|g.projected(&c,id).unwrap().buy_back(&p.food,&p.coin,qty).unwrap();
    let mut rich=levels(&c,&g,id,&[],None);
    give(&c,&mut rich,id,&p.coin,200);
    for qty in [500,1000,2000]{assert_eq!(quote(&rich,qty),quote(&g,qty),"wealth moved the price of {qty}");}
    // 有人出高价时跟着求购走。余货越多越肯让，始终不低于一枚、不高过那张买单。
    give(&c,&mut g,&p.town,&p.coin,30);
    post(&c,&mut g,&p.town,&p.coin,30,&p.food,1000);
    let mut last=i128::MAX;
    for more in [0,4000,40000]{
        if more>0{give(&c,&mut g,id,&p.food,more);}
        let now=g.minute;
        g.recall_mut(id).orders=vec![(good,1000,Trace{minute:now,repeats:0})];
        let ask=quote(&g,1000);
        assert!((1..=30).contains(&ask)&&ask<last,"{ask} after {last}");
        last=ask;
    }
    assert!(last<=2,"a glut must fall close to the smallest coin: {last}");
    g.verify_invariants(&c).unwrap();
}

#[test]
fn a_household_restocks_on_market_day_before_anyone_is_hungry(){
    let c=county();
    let p=cast(&c);
    let id=&p.town;
    let base=market_day(&c,id);
    let good=c.products.id[&p.food];
    let look=|days:Option<i128>|{
        let mut g=levels(&c,&base,id,&[],None);
        let day={let mut b=g.projected(&c,id).unwrap();b.household_enabled=true;
            ceil(b.daily(p.hunger).into(),ratio(b.nutrition_at(p.hunger,&p.food),UNIT,b.view.body.needs[p.hunger].reserve).into())};
        if let Some(days)=days{pantry(&c,&mut g,id,&p.food,day*days);}
        else{
            let house=c.residents[id].body.household[0].clone();
            let place=c.residents[id].home.clone().unwrap();
            give(&c,&mut g,id,&p.food,day*60);
            let key=g.ledger().held(id).filter(|(_,l)|l.resource==p.food).max_by_key(|(_,l)|l.qty).unwrap().0.clone();
            let qty=g.ledger().lot(id,&key).unwrap().qty;
            g.post(&c,&[Leg{from:Source::Lot(id.clone(),key),resource:p.food.clone(),qty,to:Some((house,Some(place.clone())))}]).unwrap();
            put(&c,&mut g,id,&place);
            g.observe(&c,id,true);
        }
        put(&c,&mut g,id,&p.market);
        let mut b=g.projected(&c,id).unwrap();
        assert!(!b.feeling(&p.food),"nobody is hungry yet");
        g.routes(&c,id,&mut b);
        let level=b.restock().iter().find(|r|r.0==p.hunger).map(|r|r.1);
        let mut intent=Intent::default();
        b.choose_plan(&mut intent,None).unwrap();
        let bid=intent.listings.iter().any(|(_,s)|s.want==p.food);
        b.hours.1=None;
        assert!(b.restock().is_empty(),"no buying outside market hours");
        assert!(b.shortage(good).is_some()==level.is_some());
        (level,bid)
    };
    assert_eq!(look(None),(None,false),"a full pantry needs nothing");
    let few=c.residents[id].buffer/UNIT/2;
    let (some,bid)=look(Some(few.into()));
    assert!(bid);
    let (more,bid)=look(Some(1));
    assert!(bid&&more>some&&some>Some(0),"urgency must follow the shortage: {some:?} {more:?}");
}
