//! 真实开局的短程边界。只从表、家庭自报和实际成交前的账户推期望值。
use super::*;
use crate::day0::{Day0,rule};
use serde_json::json;
use std::path::Path;
impl Game{
    // 取真实同户居民与手边有余量的散货。买方须在提货结束后才醒来。
    pub(crate) fn trade_sample(cash:bool)->[String;4]{
        let (c,g,_)=open();
        let coin=|id:&str|g.ledger().carried(id).find(|l|l.loose&&l.spendable&&l.qty>0&&
            c.items.get(&l.resource).is_some_and(|it|it.trade&&it.medium)).map(|l|l.resource.clone());
        let qty=if cash{1}else{2};
        let goods=|id:&str|{
            let b=g.projected(&c,id).unwrap();
            b.view.lots.iter().filter(|(_,l)|l.loose&&l.spendable&&l.place.is_some()&&l.qty>=qty&&
                c.items.get(&l.resource).is_some_and(|it|it.trade&&!it.medium)&&
                !c.products.needs_vessel(&l.resource)&&b.surplus(&l.resource)>=qty)
                .map(|(_,l)|l.resource.clone()).collect::<Vec<_>>()
        };
        for (a,resident) in &c.residents{
            let first=&g.actors()[a];
            if first.busy()||cash&&coin(a).is_none(){continue;}
            let available=goods(a);
            if available.is_empty(){continue;}
            for (b,peer) in &c.residents{
                if a==b||peer.place!=resident.place||g.actors()[b].busy()||
                    !first.shares_household(&g.actors()[b]){continue;}
                if cash{
                    if coin(a)==coin(b)&&g.actors()[b].alarm_time().is_none_or(|t|t>c.at+c.parameters.stow_minutes){
                        return [a.clone(),b.clone(),coin(a).unwrap(),available[0].clone()];
                    }
                }else{
                    let other=goods(b);
                    for x in &available{
                        if let Some(y)=other.iter().find(|y|*y!=x){
                            return [a.clone(),b.clone(),x.clone(),y.clone()];
                        }
                    }
                }
            }
        }
        panic!("no available trading pair, cash={cash}")
    }

    // 只用碎罐后存档的副本。收起随身的钱，从原料堆取一件，分别核实留用与可支付两条路径。
    pub(crate) fn check_replacement_offer(mut self,c:&County,id:&str){
        use crate::ledger::Leg;
        let a=&self.actors()[id];
        let (good,_)=a.recall.wants[0];
        let product=c.products.name(good);
        let market=c.geo.name(a.recall.market.unwrap()).to_owned();
        let raw=c.sources.values().flatten().find(|x|!x.vessel&&c.items[&x.product].trade&&
            c.items[&x.product].supply[&a.body.species].is_empty()&&self.ledger().reserves()[&x.unit][&x.stock]>0).unwrap();
        let pay=c.products.id[&raw.product];
        let mut moves:Vec<_>=self.ledger().held(id).filter(|(_,l)|l.place.is_none()&&l.good.is_some_and(|g|c.products.medium[g.0]))
            .map(|(k,l)|Leg{from:Source::Lot(id.into(),k.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((id.into(),Some(a.site().clone())))}).collect();
        moves.push(Leg{from:Source::Field(raw.unit.clone(),raw.stock.clone()),resource:raw.product.clone(),qty:1,to:Some((id.into(),None))});
        self.post(c,&moves).unwrap();
        let a=&self.actors()[id];
        let (dt,landing)=c.walk(a.site(),a.pos(),&market,self.minute,self.ledger().speed(c,id,&a.body)).unwrap();
        let end=self.minute+dt.max(1);
        self.begin(c,id,Action::Walk{place:market,landing},end).unwrap();
        self.advance(c,end,Some(id)).unwrap();
        let b=self.projected(c,id).unwrap();
        assert_eq!(b.lacks(good),1);
        let mut protected=work::Intent::default();
        b.missing_goods(&mut protected,&[(pay,1)]);
        assert!(!protected.listings.iter().any(|(_,s)|s.want==product));
        let mut intent=work::Intent::default();
        b.missing_goods(&mut intent,&[]);
        self.reconcile_after(c,id,intent.listings,None,false).unwrap();
        let offer=self.offers().values().find(|o|o.maker==id&&o.want==product).unwrap();
        assert_eq!((&offer.give,offer.qty,offer.want_qty),(&raw.product,1,1));
        let (key,until)=(offer.id.clone(),offer.expires);
        let extra=i128::from((self.actors()[id].recall.buffer.unwrap()-1)/UNIT+1);
        self.post(c,&[Leg{from:Source::Field(raw.unit.clone(),raw.stock.clone()),resource:raw.product.clone(),qty:extra,to:Some((id.into(),None))}]).unwrap();
        let mut more=work::Intent::default();
        self.projected(c,id).unwrap().missing_goods(&mut more,&[]);
        assert!(more.listings.iter().any(|(_,s)|s.want==product&&s.qty>1));
        self.reconcile_after(c,id,more.listings,Some(until),false).unwrap();
        let renewed=&self.offers()[&key];
        assert_eq!((renewed.qty,renewed.want_qty,renewed.expires),(1,1,until+1));
        self.reconcile_after(c,id,protected.listings,None,false).unwrap();
        assert!(self.offers().values().all(|o|o.maker!=id||o.want!=product));
        let mut pending=work::Intent::default();
        self.projected(c,id).unwrap().missing_goods(&mut pending,&[]);
        let key=pending.listings.iter().find(|(_,s)|s.want==product).unwrap().1.from.clone();
        let due=self.minute+c.parameters.stow_minutes;
        self.begin(c,id,Action::Stow{direction:crate::data::Direction::Put,owner:id.into(),key,qty:1,to:None},due).unwrap();
        self.reconcile_after(c,id,pending.listings,Some(due),false).unwrap();
        assert!(!self.offers().values().any(|o|o.maker==id&&o.want==product));
        self.advance(c,due,Some(id)).unwrap();
        let mut free=work::Intent::default();
        self.projected(c,id).unwrap().missing_goods(&mut free,&[]);
        self.reconcile_after(c,id,free.listings,None,false).unwrap();
        assert!(self.offers().values().any(|o|o.maker==id&&o.want==product));
        self.verify_invariants(c).unwrap();
        println!("RUST-BARTER {id} {} {product}",raw.product);
    }
}

fn open()->(County,Game,Day0){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let created=game.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(created["result"],"ok");
    (c,game,day)
}

#[test]
fn first_market_cash_history_has_both_sides_and_no_barter_prices(){
    use std::collections::BTreeMap;
    let (c,mut g,_)=open();
    let start=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(start,c.day).1.unwrap();
    g.advance(&c,start,None).unwrap();
    let mut seen=std::collections::BTreeSet::new();
    while g.minute<close{
        // 各地自编序号，不能拿一个序号当全县的游标。
        let mut offers:Vec<_>=g.offers().values().filter(|o|!seen.contains(&o.id)).collect();
        offers.sort_by_key(|o|o.seq);
        for o in offers{
            seen.insert(o.id.clone());
            assert_ne!(o.give,o.want);
            assert!(o.qty>0&&o.want_qty>0);
            println!("MARKET-OFFER {}",json!([g.minute,o.seq,o.maker,o.party,o.give,o.qty,o.want,o.want_qty,o.expires]));
        }
        let at=g.next_hearing().unwrap_or(close).min(*g.due().keys().next().unwrap()).min(close).max(g.minute+1);
        g.advance(&c,at,None).unwrap();
    }
    let mut sides=BTreeMap::new();
    let incoming=expected_traders(&c,start);
    for id in c.residents.keys().chain(&incoming){
        for d in g.actors()[id].recall.deals.iter().filter(|d|d.minute>=start){
            assert!(c.items[&d.currency].medium&&!c.items[&d.item].medium);
            let key=(d.minute,c.geo.name(d.site),&d.item,d.pieces,&d.currency,d.amount);
            println!("MARKET-DEAL {}",json!([key,id,d.sold]));
            *sides.entry(key).or_insert(0)+=if d.sold{1}else{-1};
        }
    }
    assert!(!sides.is_empty());
    assert!(sides.values().all(|n|*n==0));
    g.verify_invariants(&c).unwrap();
}

#[test]
fn unused_material_returns_home_with_no_weight_drift(){
    use crate::ledger::Leg;
    let (c,mut g,_)=open();
    let id=c.residents.keys().find(|id|{
        let a=&g.actors()[*id];
        a.home.as_ref()==Some(a.site())&&!a.body.household.is_empty()&&a.activity().is_none()&&
            g.ledger().carried(id).any(|l|c.items.get(&l.resource).is_some_and(|it|it.medium))
    }).unwrap();
    let house=g.actors()[id].body.household[0].clone();
    let site=g.actors()[id].site().clone();
    let species=&g.actors()[id].body.species;
    let raw=c.sources.values().flatten().find(|r|!r.vessel&&c.items[&r.product].fits.is_empty()&&
        c.items[&r.product].supply[species].is_empty()&&g.ledger().reserves()[&r.unit][&r.stock]>=3).unwrap();
    let stock=|g:&Game|g.ledger().held(&house).filter(|(_,l)|l.resource==raw.product&&l.place.as_ref()==Some(&site))
        .map(|(_,l)|l.qty).sum::<i128>();
    let start=stock(&g);
    let mass=g.ledger().mass(&c,id);
    let coin=|g:&Game|g.ledger().carried(id).filter(|l|c.items.get(&l.resource).is_some_and(|it|it.medium)).map(|l|l.qty).sum::<i128>();
    let money=coin(&g);
    let total=g.ledger().opening_totals(&c).unwrap();
    for n in 1..=3{
        g.post(&c,&[Leg{from:Source::Field(raw.unit.clone(),raw.stock.clone()),resource:raw.product.clone(),qty:1,to:Some((id.clone(),None))}]).unwrap();
        let loaded=g.ledger().mass(&c,id);
        assert!(loaded>mass);
        for stop in [true,false]{
            let mut intent=work::Intent::default();
            let Some(Plan::Start(action,dt))=g.projected(&c,id).unwrap().unload(&mut intent) else{panic!("no unload")};
            let end=g.minute+dt;
            g.begin_with(&c,id,action,end,intent.extra).unwrap();
            assert_eq!(g.ledger().mass(&c,id),loaded);
            if stop{
                g.interrupt(&c,id).unwrap();
                assert_eq!(g.ledger().mass(&c,id),loaded);
            }else{
                g.minute=end;
                g.settle(&c,id).unwrap();
            }
        }
        assert_eq!(stock(&g),start+n);
        assert_eq!(coin(&g),money);
        assert_eq!(g.ledger().mass(&c,id),mass);
        assert_eq!(g.ledger().opening_totals(&c).unwrap(),total);
        g.verify_invariants(&c).unwrap();
    }
}

#[test]
fn awake_controlled_actor_forgets_expired_observations_at_day_boundary(){
    let (c,mut g,_)=open();
    let id=&c.avatar;
    let seen=g.actors()[id].observations.iter().find(|x|x.encounters==0).unwrap();
    let site=seen.site;
    let expiry=seen.minute+c.parameters.stability;
    let end=(expiry/c.day+1)*c.day;
    let remembers=|g:&Game|g.actors()[id].observations.iter().any(|o|o.site==site);
    // 单独给日界钩子送入时刻，不让角色在这段时间里因缺水身亡或因睡眠刷新见闻。
    g.minute=end-c.day;
    g.daily_memory(&c);
    assert!(remembers(&g));
    g.minute=end;
    g.daily_memory(&c);
    assert!(!remembers(&g));
    assert!(g.actors()[id].activity().is_none()&&!g.actors()[id].lost);
}

#[test]
fn real_meals_wait_for_room_or_one_piece(){
    let (c,mut game,day)=open();
    let table=&rule(&day.rules,"body","stomach").unwrap()["emptying"];
    let mut seen=std::collections::BTreeSet::new();
    let mut checks=0;
    while game.minute<c.day&&seen.len()<table.as_object().unwrap().len(){
        let due=*game.due().keys().next().unwrap();
        let who:Vec<_>=game.due()[&due].iter().copied().filter(|&i|game.actors()[i].activity().as_ref()
            .is_some_and(|a|matches!(a.action,Action::Ingest{..})&&a.due==due)).collect();
        game.advance(&c,due,None).unwrap();
        for i in who{
            let b=&game.actors()[i].body;
            let Some(meal)=b.meals.iter().find(|m|m.at==due) else{continue};
            if !seen.insert(meal.matter.clone()){continue;}
            let mut times=Vec::new();
            for m in &b.meals{
                for p in table[&m.matter].as_array().unwrap(){times.push(m.at+p[0].as_i64().unwrap());}
            }
            times.sort_unstable();
            let idx=b.needs.iter().enumerate().find(|(i,n)|n.awake>0&&b.takes(*i)>0).unwrap().0;
            let takes=b.takes(idx);
            for &now in times.iter().filter(|&&t|t>=due){
                let expected=times.iter().find(|&&t|t>now).map(|t|*t-now);
                assert_eq!(b.usable_in(idx,takes,c.day,now,&c.parameters.emptying),expected);
                let rate=b.needs[idx].awake;
                assert_eq!(b.usable_in(idx,takes+rate,c.day,now,&c.parameters.emptying),Some(c.day));
                checks+=1;
            }
        }
    }
    assert_eq!(seen.len(),table.as_object().unwrap().len());
    assert!(checks>seen.len());
    println!("USABLE all observed matter curves {seen:?} boundaries={checks}");
}

#[test]
fn household_basis_survives_first_post_and_renewal(){
    let (c,mut game,_)=open();
    let (id,lot,good)=c.residents.keys().find_map(|id|{
        let b=game.projected(&c,id).unwrap();
        let (key,_)=b.view.lots.iter().find(|(_,l)|l.place.is_none()&&l.loose&&c.items[&l.resource].medium)?;
        let good=b.memories.iter().find(|m|c.items[&m.resource].trade&&!c.items[&m.resource].medium)?;
        (game.actors()[id].body.household.len()>0&&game.occupants()[game.actors()[id].site()].iter().any(|other|
            other!=id&&game.actors()[other].shares_household(&game.actors()[id])))
            .then(||(id.clone(),(*key).clone(),good.resource.clone()))
    }).expect("同户有本人用钱求购的真实样本");
    let basis=|g:&Game|{
        let b=g.projected(&c,&id).unwrap();
        let mut daily:Vec<_>=b.view.body.needs.iter().map(|n|n.awake).collect();
        let mut stock=Vec::new();
        for (_,l) in &b.view.lots{stock.push((c.products.id[&l.resource],l.qty));}
        for other in &g.occupants()[b.view.site]{
            let peer=&g.actors()[other];
            if other==&id||!peer.shares_household(&g.actors()[&id]){continue;}
            let body=peer.body_at(&c,g.minute);
            for (i,n) in b.view.body.needs.iter().enumerate(){
                if let Some(m)=body.needs.iter().find(|m|m.id==n.id&&n.reserve>0){
                    daily[i]+=(((m.awake as i128*m.reserve as i128/UNIT as i128)*UNIT as i128)/n.reserve as i128) as i64;
                }
            }
            for (_,l) in g.ledger().held(other).filter(|(_,l)|l.spendable&&l.place.as_ref().is_none_or(|p|p==peer.site())){
                stock.push((c.products.id[&l.resource],l.qty));
            }
        }
        assert_eq!(daily,*b.daily_values());
        for &(item,_) in &stock{
            assert_eq!(b.owned(c.products.name(item)),stock.iter().filter(|(k,_)|*k==item).map(|(_,q)|*q).sum::<i128>());
        }
        (daily,b.pantry().to_vec())
    };
    let before=basis(&game);
    let bid=||{
        let mut s=Selection::default();
        s.lot=Some((id.clone(),lot.clone()));
        s.targets.insert("want".into(),good.clone());
        s.numbers.insert("qty".into(),1);
        s.numbers.insert("wantQty".into(),1);
        vec![(false,s)]
    };
    let turn=c.parameters.turn;
    game.reconcile(&c,&id,bid(),Some(game.minute+turn)).unwrap();
    assert_eq!(before,basis(&game));
    let seq=game.offer_seq();
    game.reconcile(&c,&id,bid(),Some(game.minute+2*turn)).unwrap();
    assert_eq!(before,basis(&game));
    assert_eq!((game.offer_seq(),game.metrics.post,game.metrics.renew),(seq,1,1));
    println!("FAMILY {id} stock and daily consistent before post and renewal");
}

#[test]
fn counter_hearing_interrupts_idle_without_replacing_the_clock(){
    let (c,mut g,_)=open();
    let [buyer,peer,good,other]:[String;4]=crate::game::Game::trade_sample(false);
    let pick=c.actions.keys().find_map(|k|c.primitive(k).filter(|p|c.direction(p)==Some(crate::data::Direction::Pick))).unwrap();
    for (id,r) in [(&buyer,&good),(&peer,&other)]{
        let v=g.local_goods(&c,id);
        let (key,l)=v.lots.iter().find(|(_,l)|l.place.is_some()&&l.resource==*r&&l.loose&&l.qty>=2).unwrap();
        let mut s=Selection::default();
        s.lot=Some((l.owner.clone(),(*key).clone()));
        s.numbers.insert("qty".into(),2);
        let (action,time)=g.prepare(&c,id,pick,&s).unwrap();
        let at=g.minute+time;
        g.begin(&c,id,action,at).unwrap();
        g.advance(&c,at,Some(id)).unwrap();
    }
    let mut post=Selection::default();
    post.lot=Some((buyer.clone(),g.payment(&buyer,&good,1).unwrap()));
    post.targets.insert("want".into(),other.clone());
    post.numbers.insert("qty".into(),1);
    post.numbers.insert("wantQty".into(),2);
    post.numbers.insert("minutes".into(),c.parameters.expiry);
    g.trade(&c,&buyer,"offer.post",&post).unwrap();
    let root=g.posted(g.actors().id(&buyer)).next().unwrap().id.clone();
    let wake=g.actors()[&buyer].alarm_time().unwrap();
    let began=g.minute;
    let at=began+c.parameters.turn;
    assert!(at<wake);
    let mut counter=Selection::default();
    counter.lot=Some((peer.clone(),g.payment(&peer,&other,1).unwrap()));
    counter.targets.insert("offer".into(),root.clone());
    counter.numbers.insert("qty".into(),1);
    counter.numbers.insert("wantQty".into(),2);
    g.trade(&c,&peer,"offer.counter",&counter).unwrap();
    assert_eq!(g.next_hearing(),Some(at));
    assert!(g.audible().is_empty());
    assert_eq!(g.actors()[&buyer].alarm_time(),Some(wake));
    let word=g.talks(&peer).next().unwrap().id.clone();
    let mut cancel=Selection::default();
    cancel.targets.insert("offer".into(),word);
    g.trade(&c,&peer,"offer.cancel",&cancel).unwrap();
    assert!(g.audible().is_empty());
    assert_eq!(g.next_hearing(),None);
    let q=g.quotes(&peer,g.actors()[&peer].site());
    let known=q.iter().find(|o|o.id==root).unwrap();
    assert_eq!((known.paused,known.start,known.replied),(true,began,Some((1,2))));
    assert!(g.quotes(&buyer,g.actors()[&buyer].site()).iter().all(|o|!o.paused&&o.replied.is_none()));
    g.trade(&c,&peer,"offer.counter",&counter).unwrap();
    let before=g.metrics.heard;
    g.advance(&c,at,None).unwrap();
    assert_eq!(g.metrics.heard,before+1);
    assert_eq!(g.actors()[&buyer].alarm_time(),Some(wake));
    println!("EARLY {buyer} heard={at} clock={wake} no public wake");
}

#[test]
fn opening_a_payment_account_survives_withdrawal_without_a_zero_lot(){
    let (c,g,_)=open();
    let coin=c.items.iter().find(|(_,it)|it.trade&&it.medium).unwrap().0;
    let currency=c.products.id[coin];
    let (id,owner,key,item)=c.residents.keys().find_map(|id|{
        let b=g.projected(&c,id).unwrap();
        if b.recall.currencies.contains(&currency){return None;}
        let (key,l)=b.view.lots.iter().find(|(_,l)|l.loose&&l.place.is_some()&&
            c.items.get(&l.resource).is_some_and(|it|it.trade&&!it.medium&&it.fits.is_empty())&&
            !c.products.needs_vessel(&l.resource)&&b.spare(&l.resource)>0)?;
        Some((id.clone(),l.owner.clone(),(*key).clone(),l.resource.clone()))
    }).expect("未开收款户、能取出散货的居民");
    let mut g=Game::new(&c);
    g.resident_start(&c,std::collections::BTreeSet::from([id.clone()])).unwrap();
    let end=g.minute+c.parameters.stow_minutes;
    g.begin(&c,&id,Action::Stow{direction:crate::data::Direction::Pick,owner,key,qty:1,to:None},end).unwrap();
    g.advance(&c,end,Some(&id)).unwrap();
    assert!(g.projected(&c,&id).unwrap().ask(&item,coin,1).is_none());
    let mut order=Selection::default();
    order.lot=Some((id.clone(),g.payment(&id,&item,1).unwrap()));
    order.targets.insert("want".into(),coin.clone());
    order.numbers.insert("qty".into(),1);
    order.numbers.insert("wantQty".into(),1);
    order.numbers.insert("minutes".into(),c.parameters.expiry);
    let before=serde_json::to_vec(g.ledger()).unwrap();
    g.trade(&c,&id,"offer.post",&order).unwrap();
    g.withdraw(&id);
    assert_eq!(before,serde_json::to_vec(g.ledger()).unwrap());
    assert!(g.actors()[&id].recall.currencies.contains(&currency));
    assert!(g.posted(g.actors().id(&id)).next().is_none());
    assert_eq!(g.projected(&c,&id).unwrap().ask(&item,coin,1),Some(1));
}

#[test]
fn local_stock_without_carry_capacity_is_not_a_remote_trip(){
    let (c,mut g,_)=open();
    let at=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(at,c.day).1.unwrap();
    g.advance(&c,close-1,None).unwrap();
    let mut covered=0;
    for id in c.residents.keys(){
        let mut b=g.projected(&c,id).unwrap();
        if b.town.is_none()||b.local_town!=b.town{continue;}
        g.routes(&c,id,&mut b);
        for x in &b.view.here{
            if x.available<=0||x.row.vessel||!b.trips.iter().any(|t|t.place==x.point&&t.products.contains(&x.row.product.as_str())){continue;}
            if g.limit(&c,id,x.row)!=Err("why_too_heavy"){continue;}
            assert!(b.gather(&x.row.product,1).is_none());
            covered+=1;
        }
    }
    assert!(covered>0);
    println!("LOCAL refused loads={covered} no duplicate journey");
}

#[test]
fn local_quotes_are_visible_before_the_departure_memory_is_written(){
    let (c,initial,_)=open();
    let (maker,id,coin,to,dt,landing)=c.residents.keys().find_map(|maker|{
        let owner=&initial.actors()[maker];
        let coin=initial.ledger().carried(maker).find(|l|l.spendable&&l.loose&&c.items[&l.resource].medium)?;
        let id=c.residents.keys().find(|&p|p!=maker&&initial.actors()[p].site()==owner.site())?;
        let a=&initial.actors()[id];
        let speed=initial.ledger().speed(&c,id,&a.body);
        let (to,(dt,landing))=a.known.iter().find_map(|to|c.walk(a.site(),a.pos(),to,initial.minute,speed).ok()
            .filter(|(dt,_)|*dt>0).map(|trip|(to.clone(),trip)))?;
        Some((maker.clone(),id.clone(),coin.resource.clone(),to,dt,landing))
    }).expect("同地的出价人和能动身的听者");
    let mut g=Game::new(&c);
    g.resident_start(&c,[maker.clone(),id.clone()].into_iter().collect()).unwrap();
    let want=c.items.iter().find(|(name,it)|it.trade&&!it.medium&&!c.products.needs_vessel(name)).unwrap().0;
    let mut offer=Selection::default();
    offer.lot=Some((maker.clone(),g.payment(&maker,&coin,1).unwrap()));
    offer.targets.insert("want".into(),want.clone());
    for name in ["qty","wantQty"]{offer.numbers.insert(name.into(),1);}
    offer.numbers.insert("minutes".into(),c.parameters.expiry);
    g.trade(&c,&maker,"offer.post",&offer).unwrap();
    let end=g.minute+1;
    g.begin(&c,&id,Action::Wait,end).unwrap();
    g.advance(&c,end,Some(&id)).unwrap();
    let here=g.actors()[&id].location();
    assert!(g.local(&c,&id).offers.iter().any(|o|!o.mine&&!o.busy&&o.want==want));
    assert!(g.actors()[&id].recall.markets.iter().all(|m|m.key!=here));
    g.begin(&c,&id,Action::Walk{place:to,landing},end+dt).unwrap();
    let fact=g.actors()[&id].recall.markets.iter().find(|m|m.key==here).unwrap();
    assert_eq!(fact.time.minute,end);
    assert_eq!(fact.value.bids,[(c.products.id[want],1)]);
}

#[test]
fn homecoming_reports_the_changed_house_stock_only(){
    use crate::ledger::Leg;
    let (c,mut g,_)=open();
    let (listener,speaker,house,key,resource,good)=g.actors().ids().find_map(|i|{
        let a=&g.actors()[i];
        let house=a.body.household.first()?;
        if a.home.as_ref()!=Some(a.site()){return None;}
        let j=g.family_here(i).find(|&j|j!=i&&g.actors()[j].home==a.home&&g.actors()[j].body.household==a.body.household)?;
        let (key,l)=g.ledger().held(house).find(|(_,l)|l.place.as_ref()==Some(a.site())&&l.loose&&l.spendable&&
            l.qty>0&&!c.products.needs_vessel(&l.resource)&&c.items[&l.resource].fits.is_empty())?;
        Some((i,j,house.clone(),key.clone(),l.resource.clone(),l.good?))
    }).unwrap();
    let id=g.actors().name(listener).to_owned();
    let other=g.actors().name(speaker).to_owned();
    let home=g.actors()[listener].location();
    let remembered=|g:&Game|{
        let o=g.actors()[listener].observations.iter().find(|o|o.site==home).unwrap();
        (o.household.iter().filter(|(k,_)|*k==good).map(|(_,n)|*n).sum::<i128>(),
            o.minute,o.encounters,o.goods_seen,o.stored.clone())
    };
    g.observe(&c,&id,true);
    let mut expected=remembered(&g);
    g.minute+=1;
    g.post(&c,&[Leg{from:Source::Lot(house,key),resource,qty:1,to:Some((other.clone(),None))}]).unwrap();
    g.observe(&c,&other,true);
    g.exchange_news(&c,&other,&id);
    assert!(remembered(&g)==expected,"成交不转述家货");
    g.welcome(&c,&other);
    expected.0-=1;
    assert!(remembered(&g)==expected,"到家只更正家户货量，不改听者经历");
    g.welcome(&c,&other);
    assert!(remembered(&g)==expected);
    g.verify_invariants(&c).unwrap();
}

#[test]
fn home_stock_replaces_the_common_draw_entry_as_a_whole(){
    let (c,mut g,_)=open();
    let start=c.parameters.market.hours(g.minute,c.day).0;
    let dawn=(start/c.day+1)*c.day;
    g.advance(&c,dawn,None).unwrap();
    let mut masked=0;
    let mut supplied=0;
    // 用真实食物和公共补给构造知情快照，明确覆盖家中缺某项而公共来源可补的前提。
    let fixture=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        let home=a.home.as_deref().filter(|h|*h!=a.site()&&!a.lost)?;
        let mut b=g.projected(&c,id).ok()?;
        g.routes(&c,id,&mut b);
        if !b.trips.iter().any(|t|t.place==home){return None;}
        for (i,n) in a.body.needs.iter().enumerate(){
            let helps=|good:&str|c.items.get(good).and_then(|it|it.supply.get(&a.body.species)).and_then(|s|s.get(&n.id)).is_some_and(|q|*q>0);
            let Some(common)=c.sources.iter().filter(|(point,_)|c.places[*point].town==c.places[home].town)
                .flat_map(|(_,rows)|rows).find(|s|s.facility&&helps(&s.product)).map(|s|s.product.as_str()) else{continue;};
            let other=c.inventory.iter().find(|l|l.qty>0&&c.products.id.contains_key(&l.resource)&&c.items.get(&l.resource).and_then(|it|it.supply.get(&a.body.species)).is_some_and(|s|s.values().any(|q|*q>0))&&!helps(&l.resource));
            if let Some(l)=other{return Some((id.clone(),home.to_owned(),i,common.to_owned(),l.resource.clone(),l.qty));}
        }
        None
    }).expect("公共补给与家中另一种食物");
    let (id,home,need,common,other,qty)=fixture;
    for (good,expected) in [(&other,None),(&common,Some(common.as_str()))]{
        let report=crate::game::Observation{merged_household:Vec::new(),goods_rev:None,minute:g.minute,encounters:0,sequence:None,opening:None,
            site:c.geo.by_name[&home],goods_seen:crate::memory::Trace{minute:g.minute,repeats:0},stored:vec![],
            household:vec![(c.products.id[good],qty)]};
        let mut b=g.projected(&c,&id).unwrap();
        g.routes(&c,&id,&mut b);
        b.view.lots.clear();
        b.view.recalled=vec![(home.as_str(),&report)];
        b.memories=&[];
        let selected=b.trips.iter().position(|t|t.place==home).unwrap();
        let rows=b.trips.iter().enumerate().map(|(i,t)|Trip{
            place:t.place,site:t.site,minutes:t.minutes,landing:t.landing.clone(),
            products:if i==selected{Supplies::List(vec![common.as_str()])}else{match &t.products{
                Supplies::Single(s)=>Supplies::Single(*s),Supplies::List(s)=>Supplies::List(s.clone()),
            }},
            common:if i==selected{true}else{t.common},hidden:t.hidden,town:t.town,tools:t.tools,
        }).collect();
        b.trips.set(rows);
        let t=b.trips.iter().find(|t|t.place==home&&t.common&&!t.products.is_empty()).unwrap();
        assert_eq!(b.view.home_supply(&c.items,&c.products,&c.parameters,t.site,need),(true,expected));
        assert_eq!(b.known_at(t,need),expected);
        if expected.is_none(){masked+=1;}else{supplied+=1;}
        b.view.recalled.clear();
        let t=b.trips.iter().find(|t|t.place==home).unwrap();
        assert_eq!(b.view.home_supply(&c.items,&c.products,&c.parameters,t.site,need),(false,None));
        assert_eq!(b.known_at(t,need),Some(common.as_str()));
    }
    for id in c.residents.keys(){
        let a=&g.actors()[id];
        let Some(home)=a.home.as_deref().filter(|&h|h!=a.site()&&!a.lost) else{continue;};
        let mut b=g.projected(&c,id).unwrap();
        g.routes(&c,id,&mut b);
        let Some(t)=b.trips.iter().find(|t|t.place==home&&t.common&&!t.products.is_empty()) else{continue;};
        let v=&b.view;
        let mut goods:Vec<_>=v.lots.iter().map(|(_,l)|l.resource.as_str()).collect();
        for &(place,o) in &v.recalled{
            if o.goods_seen.fresh(&c.parameters,v.minute){
                goods.extend(o.stored.iter().filter(|l|l.spendable).map(|l|l.resource.as_str()));
            }
            if place==home{goods.extend(o.household.iter().map(|&(g,_)|c.products.name(g)));}
        }
        let supplies=|r:&str|&c.items[r].supply[&v.body.species];
        if !goods.iter().any(|r|supplies(r).values().any(|&n|n>0)){continue;}
        for (i,n) in v.body.needs.iter().enumerate(){
            let helps=|r:&str|supplies(r).get(&n.id).is_some_and(|&q|q>0);
            let found=goods.iter().copied().filter(|r|helps(r)).min();
            assert_eq!(v.home_supply(&c.items,&c.products,&c.parameters,t.site,i),(true,found));
            if found.is_some(){supplied+=1;}
            if a.trials.iter().any(|e|e.need==i&&e.site==t.site&&e.seen.fresh(&c.parameters,v.minute)){continue;}
            assert_eq!(b.known_at(t,i),found,"{id} {home} {}",n.id);
            if found.is_none()&&t.products.iter().any(|r|helps(r)){masked+=1;}
        }
    }
    assert!(masked>0&&supplied>0,"common draws masked={masked} supplies retained={supplied}");
}

#[test]
fn full_vessels_refuse_before_start_and_drinking_restores_pickup(){
    use crate::{data::Direction,ledger::Ledger};
    let (c,initial,_)=open();
    // 真实同户二人各取一件器具，走到本镇取用点装满，回来放下一件连同所盛物。
    let (members,house,home,point,stock,method,product,keys)=c.residents.keys().find_map(|id|{
        let a=&initial.actors()[id];
        let house=a.body.household.first()?;
        let members:Vec<_>=c.residents.keys().filter(|other|initial.actors()[*other].body.household.contains(house)).cloned().collect();
        if members.len()<2||!members.iter().all(|p|initial.actors()[p].site()==a.site()&&initial.actors()[p].home.as_ref()==Some(a.site())){return None;}
        for (p,rows) in &c.sources{
            if c.places[p].town!=c.places[a.site()].town||!c.places[p].points.contains(p)||p==a.site(){continue;}
            if c.walk(a.site(),a.pos(),p,initial.minute,a.body.speed).is_err(){continue;}
            for r in rows.iter().filter(|r|r.vessel){
                let Some((method,_))=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&r.kind)) else{continue;};
                if members.iter().take(2).any(|name|initial.ledger().room(&c,name,&r.product,None)!=Ok(0)||
                    initial.local_goods(&c,name).portion(&c,&r.product,2).is_err()){continue;}
                let keys:Vec<_>=initial.ledger().held(house).filter(|(_,l)|l.place.as_ref()==Some(a.site())
                    &&l.spendable&&l.instance.is_some()&&Ledger::capacity(&c,l,&r.product).is_ok_and(|n|n>3))
                    .map(|(k,_)|k.clone()).take(2).collect();
                let needed=keys.iter().map(|k|Ledger::capacity(&c,&initial.ledger().goods()[house][k],&r.product).unwrap()).sum::<i128>();
                if keys.len()==2&&initial.ledger().reserves()[&r.unit][&r.stock]>=needed{
                    return Some((members,house.clone(),a.site().clone(),p.clone(),r.stock.clone(),method.clone(),r.product.clone(),keys));
                }
            }
        }
        None
    }).expect("两名同户成员、两件器具与本地可达取用点");
    let mut g=Game::new(&c);
    g.resident_start(&c,members.iter().cloned().collect()).unwrap();
    let run=|g:&mut Game,id:&str,act:Action,dt:i64|{
        let end=g.minute+dt;
        g.begin(&c,id,act,end).unwrap();
        g.advance(&c,end,Some(id)).unwrap();
    };
    let walk=|g:&mut Game,id:&str,to:&str|{
        let a=&g.actors()[id];
        let (dt,landing)=c.walk(a.site(),a.pos(),to,g.minute,g.ledger().speed(&c,id,&a.body)).unwrap();
        run(g,id,Action::Walk{place:to.into(),landing},dt.max(1));
    };
    let dt=c.parameters.stow_minutes;
    for (id,key) in members.iter().zip(&keys){
        run(&mut g,id,Action::Stow{direction:Direction::Pick,owner:house.clone(),key:key.clone(),qty:1,to:None},dt);
        walk(&mut g,id,&point);
        let space=g.ledger().room(&c,id,&product,None).unwrap();
        if space>0{
            let duration=ceiling(space*c.items[&product].mass as i128,c.parameters.methods[&method].rate);
            run(&mut g,id,Action::Work{point:point.clone(),stock:stock.clone(),method:method.clone(),asked:space as i64},duration);
        }
        assert_eq!(g.ledger().room(&c,id,&product,None),Ok(0));
        walk(&mut g,id,&home);
    }
    let (id,peer)=(&members[0],&members[1]);
    run(&mut g,peer,Action::Stow{direction:Direction::Put,owner:peer.clone(),key:keys[1].clone(),qty:1,to:Some(house.clone())},dt);
    let key=g.ledger().held(&house).find(|(_,l)|l.resource==product&&l.qty>3).unwrap().0.clone();
    let primitive=c.actions.keys().find_map(|k|c.primitive(k).filter(|p|c.direction(p)==Some(Direction::Pick))).unwrap();
    let mut selection=Selection::default();
    selection.lot=Some((house.clone(),key.clone()));
    selection.numbers.insert("qty".into(),2);
    let request=Action::Stow{direction:Direction::Pick,owner:house.clone(),key:key.clone(),qty:2,to:None};
    let before=serde_json::to_vec(g.ledger()).unwrap();
    for _ in 0..2{
        assert_eq!(g.prepare(&c,id,primitive,&selection).err(),Some("why_no_container"));
        assert_eq!(g.begin(&c,id,request.clone(),g.minute+dt),Err("why_no_container"));
        assert!(g.actors()[id].activity().is_none());
    }
    assert_eq!(before,serde_json::to_vec(g.ledger()).unwrap());
    let water=g.payment(id,&product,2).unwrap();
    let sip=g.local_goods(&c,id).portion(&c,&product,2).unwrap();
    run(&mut g,id,Action::Ingest{from:Source::Lot(id.clone(),water),resource:product.clone(),qty:2},sip);
    assert_eq!(g.ledger().room(&c,id,&product,None),Ok(2));
    let (act,minutes)=g.prepare(&c,id,primitive,&selection).unwrap();
    let balance=g.ledger().goods()[&house][&key].qty;
    // 在途收到另一笔实物，原单到期时只剩一个空位，不能重复领取。
    let end=g.minute+minutes;
    g.begin(&c,id,act.clone(),end).unwrap();
    g.post(&c,&[crate::ledger::Leg{from:Source::Lot(house.clone(),key.clone()),resource:product.clone(),
        qty:1,to:Some((id.clone(),None))}]).unwrap();
    assert_eq!(g.ledger().room(&c,id,&product,None),Ok(1));
    assert_eq!(g.advance(&c,end,Some(id)),Err("why_no_container"));
    assert_eq!(g.minute,end);
    assert!(g.actors()[id].activity().is_none());
    assert_eq!(g.ledger().goods()[&house][&key].qty,balance-1);
    assert_eq!(g.ledger().room(&c,id,&product,None),Ok(1));
    let water=g.payment(id,&product,1).unwrap();
    let sip=g.local_goods(&c,id).portion(&c,&product,1).unwrap();
    run(&mut g,id,Action::Ingest{from:Source::Lot(id.clone(),water),resource:product.clone(),qty:1},sip);
    run(&mut g,id,act,minutes);
    assert_eq!(g.ledger().goods()[&house][&key].qty,balance-3);
    assert_eq!(g.ledger().room(&c,id,&product,None),Ok(0));
}

#[test]
fn accepting_a_buyers_counter_finishes_this_turn_of_talk(){
    let (c,mut g,_)=open();
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(open,c.day).1.unwrap();
    g.advance(&c,open,None).unwrap();
    // 先以真实余货和买家的现钱发布一份可交割的小额低价买单，数量不依赖自然挂牌。
    let setup=loop{
      let found=g.offers().values().filter(|o|o.party.is_none()&&c.residents.contains_key(&o.maker)&&
          c.items[&o.want].medium&&!c.items[&o.give].medium&&!c.products.needs_vessel(&o.give))
        .find_map(|o|{
            let a=&g.actors()[&o.maker];
            if a.busy()||a.site()!=&o.place||g.talks(&o.maker).next().is_some(){return None;}
            let b=g.projected(&c,&o.maker).ok()?;
            if b.recall.market!=Some(b.location){return None;}
            let one=i64::try_from(b.ask(&o.give,&o.want,1)?).ok()?;
            if one<1||!b.can_sell_amount(c.products.id[&o.give],1){return None;}
            let lot=g.ledger().goods().get(&o.maker)?.get(&o.from)?;
            if !lot.loose{return None;}
            let buyer=c.residents.keys().find(|id|*id!=&o.maker&&g.actors()[*id].visible_at(&o.place)&&
                !g.actors()[*id].busy()&&g.talks(id).next().is_none()&&g.payment(id,&o.want,one).is_some())?;
            let donor=g.ledger().goods().into_iter().filter(|(owner,_)|*owner!=&o.maker).find_map(|(owner,lots)|
                lots.iter().find(|(_,l)|l.resource==o.give&&l.purpose==lot.purpose&&l.loose&&l.spendable&&l.qty>=4)
                    .map(|(key,_)|(owner.clone(),key.clone())))?;
            Some((o.maker.clone(),buyer.clone(),o.want.clone(),o.give.clone(),donor))
        });
      if let Some(found)=found{break found;}
      assert!(g.minute+c.parameters.turn+1<close,"首集必须找到可构造还价前置条件的买卖双方");
      g.advance(&c,g.minute+1,None).unwrap();
    };
    let (seller,buyer,coin,good,(owner,key))=setup;
    // 从真实账上转入四份同种散货，保留原拆批行为和下文的严格余量条件。
    g.post(&c,&[crate::ledger::Leg{from:Source::Lot(owner,key),resource:good.clone(),qty:4,to:Some((seller.clone(),None))}]).unwrap();
    let b=g.projected(&c,&seller).unwrap();
    let one=i64::try_from(b.ask(&good,&coin,1).unwrap()).unwrap();
    let (pay,wanted)=if one>1{(one-1,1)}else{(1,2)};
    assert!(b.can_sell_amount(c.products.id[&good],2+i128::from(wanted)));
    assert!(g.payment(&buyer,&coin,one.max(pay)).is_some());
    let mut bid=Selection::default();
    bid.lot=Some((buyer.clone(),g.payment(&buyer,&coin,pay).unwrap()));
    bid.targets.insert("want".into(),good);
    bid.numbers.extend([("qty".into(),pay),("wantQty".into(),wanted),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&buyer,"offer.post",&bid).unwrap();
    // 从首集已在卖货的人中取有余货、面前仍有低价求购的一位。
    // 单卖一件，买家按卖家的保留价还价。听到、接单与之后的动作全部由原调度执行。
    let mut arranged=std::collections::BTreeSet::new();
    let mut exercised=0;
    let mut covered=0;
    while g.minute<close{
        if exercised==0&&g.minute+c.parameters.turn<close{
            let mut listings=g.offers().values().filter(|o|o.party.is_none()&&c.items[&o.want].medium&&
                !c.items[&o.give].medium&&o.expires>g.minute+c.parameters.turn).collect::<Vec<_>>();
            listings.sort_by_key(|o|o.seq);
            let pair=listings.into_iter().find_map(|o|{
                let seller=&o.maker;
                let a=&g.actors()[seller];
                if a.busy()||a.site()!=&o.place||g.talks(seller).next().is_some(){return None;}
                let b=g.projected(&c,seller).unwrap();
                if b.recall.market!=Some(b.location){return None;}
                let one=i64::try_from(b.ask(&o.give,&o.want,1)?).ok()?;
                let good=c.products.id[&o.give];
                let lot=g.ledger().goods().get(seller)?.get(&o.from)?;
                let bid=g.standing(&c,seller,&o.place).filter(|q|q.give==o.want&&q.want==o.give
                    &&q.expires>g.minute+c.parameters.turn&&g.talks(&q.maker).next().is_none()
                    &&g.payment(&q.maker,&o.want,one).is_some()
                    &&i128::from(q.qty)<i128::from(one)*i128::from(q.want_qty)
                    &&lot.qty>i128::from(q.want_qty)&&b.can_sell_amount(good,2+i128::from(q.want_qty)))
                    .min_by_key(|q|q.seq)?;
                Some((seller.clone(),o.from.clone(),o.want.clone(),bid.maker.clone(),one,bid.id.clone()))
            });
            if let Some((seller,key,coin,buyer,price,other))=pair{
                let mut post=Selection::default();
                post.lot=Some((seller.clone(),key));
                post.targets.insert("want".into(),coin.clone());
                post.numbers.extend([("qty".into(),1),("wantQty".into(),price+1),("minutes".into(),c.parameters.expiry)]);
                g.trade(&c,&seller,"offer.post",&post).unwrap();
                let root=g.posted(g.actors().id(&seller)).max_by_key(|o|o.seq).unwrap().id.clone();
                let mut counter=Selection::default();
                counter.lot=Some((buyer.clone(),g.payment(&buyer,&coin,price).unwrap()));
                counter.targets.insert("offer".into(),root.clone());
                counter.numbers.extend([("qty".into(),price),("wantQty".into(),1)]);
                g.trade(&c,&buyer,"offer.counter",&counter).unwrap();
                let word=g.talks(&buyer).find(|o|o.thread.as_ref()==Some(&root)).unwrap();
                eprintln!("BUYER-COUNTER {} {seller} {buyer} {root} {} {} {price} other={other}",g.minute,word.id,word.want);
                arranged.insert(word.id.clone());
            }
        }
        let at=g.next_hearing().unwrap_or(close).min(*g.due().keys().next().unwrap()).min(close).max(g.minute+1);
        let incoming:Vec<_>=g.offers().values().filter(|o|o.hear==at&&o.party.is_some()
            &&c.items[&o.give].medium&&!c.items[&o.want].medium).cloned().collect();
        g.advance(&c,at,None).unwrap();
        for o in incoming{
            let seller=o.party.as_ref().unwrap();
            let paid=|id:&str,sold:bool|g.actors()[id].recall.deals.iter().any(|d|
                d.minute==at&&d.sold==sold&&d.item==o.want&&d.pieces==o.want_qty&&d.currency==o.give&&d.amount==o.qty);
            if g.offers().contains_key(&o.id)||!paid(seller,true)||!paid(&o.maker,false){continue;}
            assert!(!g.posted(g.actors().id(seller)).any(|q|q.party.is_some()&&q.hear==at+c.parameters.turn),
                "{seller} sold at {at} and immediately countered again");
            if arranged.contains(&o.id){
                eprintln!("COUNTER-PAID {at} {seller} {} {}",o.maker,o.id);
                exercised+=1;
            }
            covered+=1;
        }
    }
    assert!(exercised>0,"实物开价后构造的买家还价必须实际交割");
    assert!(covered>0,"开集后必须找到还价被卖家接下且双方已交割的样本");
}

#[test]
fn returning_with_a_solid_harvest_hands_the_shortfall_to_the_household(){
    use crate::data::Direction;
    let (c,mut g,_)=open();
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let close=c.parameters.market.hours(open,c.day).1.unwrap();
    g.advance(&c,open,None).unwrap();
    let mut partial=0;
    while g.minute<close{
        let at=(*g.due().keys().next().unwrap()).max(g.minute+1).min(close);
        for &i in g.due().get(&at).into_iter().flatten(){
            let Some(activity)=g.actors()[i].activity().as_ref().filter(|x|x.due==at) else{continue;};
            let Action::Stow{direction:Direction::Put,owner,key,qty,to:Some(house)}=&activity.action else{continue;};
            let Some(lot)=g.ledger().goods().get(owner).and_then(|m|m.get(key)) else{continue;};
            if !lot.loose||!c.sources.values().flatten().any(|s|!s.vessel&&s.product==lot.resource){continue;}
            assert!(g.actors()[i].body.household.contains(house));
            assert_eq!(g.actors().name(i),owner);
            assert!(!c.sources.values().flatten().any(|s|s.vessel&&s.product==lot.resource));
            if *qty>0&&i128::from(*qty)<lot.qty{partial+=1;}
        }
        g.advance(&c,at,None).unwrap();
    }
    assert!(partial>0,"集日必须见到可采集的散装粮食部分归户");
}

#[test]
fn cross_town_packing_matches_the_actual_loaded_journey(){
    let (c,mut g,_)=open();
    let open=c.parameters.market.hours(g.minute,c.day).0;
    g.advance(&c,open,None).unwrap();
    let mut full=0;
    for id in c.residents.keys(){
        let a=&g.actors()[id];
        let Some(m)=a.recall.market else{continue;};
        if a.lost||c.geo.town[m.0]==c.geo.town[a.location().0]{continue;}
        let b=g.projected(&c,id).unwrap();
        let speed=g.ledger().speed(&c,id,&b.view.body);
        let Ok((minutes,_))=c.walk(a.site(),a.pos(),c.geo.name(m),open,speed) else{continue;};
        let needs=b.view.body.needs.iter().any(|n|n.lethal.is_some()&&n.feel.is_some_and(|f|
            n.severity>=f||n.awake>0&&(f-n.severity) as i128*c.day as i128<=2*minutes as i128*n.awake as i128));
        if !needs{continue;}
        let mut expected=vec![];
        for (i,&(key,lot)) in b.view.lots.iter().enumerate(){
            if lot.place.is_none(){continue;}
            for leg in g.ledger().contents(&c,&lot.owner,key,1).unwrap(){
                expected.push((i,c.products.id[&leg.resource]));
            }
        }
        full+=expected.len();
        assert_eq!(*b.filled().unwrap(),expected,"{id} at {} loaded speed {speed}",a.site());
    }
    assert!(full>0);
}

#[test]
fn passive_sale_keeps_the_makers_market_report(){
    let (c,_,_)=open();
    let [a,b,x,y]:[String;4]=crate::game::Game::trade_sample(false);
    let mut g=Game::new(&c);
    g.resident_start(&c,std::collections::BTreeSet::from([a.clone(),b.clone()])).unwrap();
    for (id,resource) in [(&a,&x),(&b,&y)]{
        let (owner,key)=g.projected(&c,id).unwrap().view.lots.iter()
            .find(|(_,l)|l.place.is_some()&&l.resource==*resource&&l.spendable&&l.loose&&l.qty>=2)
            .map(|(k,l)|(l.owner.clone(),(*k).clone())).unwrap();
        let end=g.minute+c.parameters.stow_minutes;
        g.begin(&c,id,Action::Stow{direction:crate::data::Direction::Pick,owner,key,qty:2,to:None},end).unwrap();
        g.advance(&c,end,Some(id)).unwrap();
    }
    let mut post=Selection::default();
    post.lot=Some((a.clone(),g.payment(&a,&x,1).unwrap()));
    post.targets.insert("want".into(),y.clone());
    post.numbers.insert("qty".into(),1);
    post.numbers.insert("wantQty".into(),1);
    post.numbers.insert("minutes".into(),c.parameters.expiry);
    g.trade(&c,&a,"offer.post",&post).unwrap();
    let report=(c.products.id[&x],2);
    g.recall_mut(&a).stall.push(report);
    let mut take=Selection::default();
    let offer=g.offers().values().find(|o|o.maker==a&&o.give==x).unwrap().id.clone();
    take.targets.insert("offer".into(),offer.clone());
    g.trade(&c,&b,"offer.accept",&take).unwrap();
    assert!(!g.offers().contains_key(&offer));
    assert_eq!(g.actors()[&a].recall.stall,[report]);
}

#[test]
fn only_family_at_home_relays_a_newer_report(){
    let (c,mut g,_)=open();
    let (listener,peer,subject,good,quantity)=g.actors().ids().find_map(|i|{
        let who=&g.actors()[i];
        let mut kin=g.family_here(i).filter(|&j|j!=i&&g.actors()[j].home==who.home);
        let (peer,subject)=(kin.next()?,kin.next()?);
        g.actors()[peer].recall.kin.iter().find(|k|k.id==subject)?;
        let (_,lot)=g.ledger().reachable(g.actors().name(i),&who.body,who.site(),who.home.as_deref()).into_iter()
            .find(|(_,l)|l.loose&&l.qty>0&&c.items.get(&l.resource).is_some_and(|r|r.trade&&!r.medium))?;
        Some((i,peer,subject,c.products.id[&lot.resource],lot.qty as i64))
    }).expect("在家碰面的三名同户成员");
    let id=g.actors().name(listener).to_owned();
    let other=g.actors().name(peer).to_owned();
    let at=g.minute;
    let ordinal=g.actors()[listener].recall.kin.iter().position(|k|k.id==subject).unwrap();
    let original=g.actors()[listener].recall.kin[ordinal].seen.minute;
    g.minute=at+1;
    let source=g.recall_at_mut(peer).kin.iter_mut().find(|k|k.id==subject).unwrap();
    source.seen.minute=at+1;
    source.stall=vec![(good,quantity)];
    g.exchange_news(&c,&id,&other);
    assert_eq!(g.actors()[listener].recall.kin[ordinal].seen.minute,original);
    assert!(g.actors()[listener].recall.kin[ordinal].stall.is_empty());
    g.minute+=1;
    g.welcome(&c,&id);
    let heard=&g.actors()[listener].recall.kin[ordinal];
    assert_eq!(heard.stall,[(good,quantity)]);
    assert_eq!(heard.seen.minute,at+1);
    assert!(!heard.direct);
    g.minute+=1;
    g.welcome(&c,&id);
    assert_eq!(g.actors()[listener].recall.kin[ordinal].seen.minute,at+1);
}

fn expected_traders(c:&County,at:i64)->Vec<String>{
    let mut expected=Vec::new();
    for route in &c.routes{
        let elapsed=at/c.day-c.at/c.day;
        if elapsed<route.journey_days{continue;}
        for member in &route.party{
            assert!(!c.residents.contains_key(&member.id)&&!expected.contains(&member.id));
            expected.push(member.id.clone());
        }
    }
    expected
}

#[test]
fn foreign_deals_require_both_sides(){
    use std::collections::BTreeMap;
    let (c,mut g,_)=open();
    let (open,_)=c.parameters.market.hours(g.minute,c.day);
    let close=c.parameters.market.hours(open,c.day).1.unwrap();
    g.advance(&c,close,None).unwrap();
    let peers=expected_traders(&c,open);
    let mut sides=BTreeMap::new();
    for id in c.residents.keys().chain(&peers){
        for d in g.actors()[id].recall.deals.iter().filter(|d|d.minute>=open){
            let key=(d.minute,d.site,&d.item,d.pieces,&d.currency,d.amount);
            let n=sides.entry(key).or_insert(0i64);
            *n+=if d.sold{1}else{-1};
        }
    }
    assert!(sides.values().all(|&n|n==0));
    let (who,d)=peers.iter().find_map(|id|g.actors()[id].recall.deals.iter()
        .find(|d|d.minute>=open).map(|d|(id,d))).expect("cash deal at first market");
    let key=(d.minute,d.site,&d.item,d.pieces,&d.currency,d.amount);
    println!("CROSSING-SIDE {who} {key:?} sold={}",d.sold);
    *sides.get_mut(&key).unwrap()-=if d.sold{1}else{-1};
    assert!(!sides.values().all(|&n|n==0));
}
