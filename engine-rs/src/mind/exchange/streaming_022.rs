//! Full-scan counterexamples run at every call in test builds, including the 140-day test.
use super::*;
use crate::index::Good;
use std::{cell::{Cell,RefCell},collections::BTreeSet};
#[derive(Clone,Copy,Default,Debug)]
pub(crate) struct Counts{
    pub old:usize,pub new:usize,pub calls:[usize;4],
    pub buy_old:usize,pub buy_new:usize,pub buy_rows:usize,
}
thread_local!{
    static REFERENCE:Cell<bool>=const{Cell::new(false)};
    static COUNTS:Cell<Option<Counts>>=const{Cell::new(None)};
    static ACTUAL_COIN:Cell<Option<Good>>=const{Cell::new(None)};
    static BUY_PENDING:RefCell<BTreeSet<String>>=const{RefCell::new(BTreeSet::new())};
    static BUY_VISITED:RefCell<BTreeSet<String>>=const{RefCell::new(BTreeSet::new())};
}
pub(crate) fn start(){COUNTS.set(Some(Counts::default()));}
pub(crate) fn finish()->Counts{COUNTS.replace(None).unwrap()}
fn count(f:impl FnOnce(&mut Counts)){if let Some(mut n)=COUNTS.get(){f(&mut n);COUNTS.set(Some(n));}}
pub(in crate::mind) fn old_comparison(){count(|n|n.old+=1);}
pub(in crate::mind) fn new_comparison(){if !REFERENCE.get(){count(|n|n.new+=1);}}
fn reference<T>(f:impl FnOnce()->T)->T{
    let previous=REFERENCE.replace(true);let result=f();REFERENCE.set(previous);result
}
pub(in crate::mind) fn begin_coin(){ACTUAL_COIN.set(None);}
pub(in crate::mind) fn actual_coin(coin:Option<Good>){ACTUAL_COIN.set(coin);}
pub(in crate::mind) fn reference_coin(coin:Option<Good>){assert_eq!(ACTUAL_COIN.get(),coin,"full candidate coin");}
fn describe(p:&Option<Plan>)->serde_json::Value{
    match p{
        None=>serde_json::Value::Null,
        Some(Plan::Negotiate(op,s))=>serde_json::json!([op,s.targets,s.numbers,s.lot]),
        Some(Plan::Start(a,t))=>serde_json::json!([a,t]),
        Some(Plan::Idle(t))=>serde_json::json!([t]),
    }
}
pub(in crate::mind) fn sell(b:&Belief<'_>,talk:Option<(bool,i64)>,actual:&Option<Plan>){
    let expected=reference(||b.reference_sell(talk));
    assert_eq!(describe(actual),describe(&expected),"sell {} at {}",b.view.id,b.view.minute);
    count(|n|n.calls[0]+=1);
}
pub(in crate::mind) fn begin_buy(b:&Belief<'_>)->usize{
    if COUNTS.get().is_none(){return 0;}
    BUY_PENDING.with(|p|*p.borrow_mut()=b.view.offers.iter().filter(|o|o.payment_pending()).map(|o|o.id.to_owned()).collect());
    BUY_VISITED.with(|p|p.borrow_mut().clear());
    b.view.offers.iter().filter(|o|o.payment_pending()).count()
}
pub(in crate::mind) fn reference_payment(o:&Quote<'_>)->Option<crate::ledger::Refusal>{
    BUY_PENDING.with(|p|{if p.borrow().contains(o.id){BUY_VISITED.with(|v|{v.borrow_mut().insert(o.id.to_owned());});}});
    o.reference_cannot()
}
pub(in crate::mind) fn buy(b:&Belief<'_>,needs:&[(usize,i64)],heard:bool,actual:&Option<Plan>,before:usize){
    let evaluated=if COUNTS.get().is_some(){before-b.view.offers.iter().filter(|o|o.payment_pending()).count()}else{0};
    let expected=reference(||b.reference_buy(needs,heard));
    assert_eq!(describe(actual),describe(&expected),"buy {} at {}",b.view.id,b.view.minute);
    let old=BUY_VISITED.with(|v|v.borrow().len());
    count(|n|{n.calls[1]+=1;n.buy_rows+=before;n.buy_new+=evaluated;n.buy_old+=old;});
}
pub(in crate::mind) fn work(b:&Belief<'_>,actual:&Option<(Plan,Order)>){
    let expected=reference(||b.reference_work_order());
    let order=|o:Order|(o.seq,o.site,o.expires,o.give,o.qty,o.want,o.count);
    assert_eq!(actual.as_ref().map(|(_,o)|order(*o)),expected.as_ref().map(|(_,o)|order(*o)),"work_order");
    let actual=actual.as_ref().map(|(p,_)|describe_plan(p));
    let expected=expected.as_ref().map(|(p,_)|describe_plan(p));
    assert_eq!(actual,expected,"work plan");count(|n|n.calls[2]+=1);
}
fn describe_plan(p:&Plan)->serde_json::Value{
    match p{
        Plan::Negotiate(op,s)=>serde_json::json!([op,s.targets,s.numbers,s.lot]),
        Plan::Start(a,t)=>serde_json::json!([a,t]),Plan::Idle(t)=>serde_json::json!([t]),
    }
}
pub(in crate::mind) fn price(b:&Belief<'_>,pair:(Good,Good),actual:Option<(i128,i128)>,measured:bool){
    let mut expected=None;
    for o in b.view.offers.iter().filter(|o|!o.mine&&!o.reply&&!o.busy&&(o.goods.give,o.goods.want)==pair){
        let (p,q)=(i128::from(o.want_qty),i128::from(o.qty));
        if let Some((n,d))=expected{
            if measured&&!REFERENCE.get(){old_comparison();}
            if p*d<n*q{expected=Some((p,q));}
        }else{expected=Some((p,q));}
    }
    assert_eq!(actual,expected,"public price unreduced visible-order fraction");
    if !REFERENCE.get(){count(|n|n.calls[3]+=1);}
}

#[test]
fn visible_streams_preserve_replies_busy_own_and_equal_price_fraction(){
    use crate::{data::{County,Direction},day0::Day0,game::{Game,Action}};
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (maker,money,purse)=c.residents.keys().filter(|id|g.actors()[*id].able(&c)).find_map(|id|
        g.ledger().held(id).find(|(k,l)|l.qty>=3&&c.items[&l.resource].medium&&g.can_pay(&c,id,k,l))
            .map(|(k,l)|(id.clone(),l.resource.clone(),k.clone()))).unwrap();
    let (peer,clothing)=c.residents.keys().filter(|id|**id!=maker&&g.actors()[*id].able(&c))
        .find_map(|id|g.ledger().held(id).find(|(_,l)|l.instance.is_some()&&c.items[&l.resource].trade&&
            c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l))
            .map(|(k,_)|(id.clone(),k.clone()))).unwrap();
    let (site,pos)={let a=&g.actors()[&maker];(a.site().clone(),a.pos().clone())};
    g.land(&c,&peer,site.clone(),pos.clone(),None);
    let end=g.minute+c.parameters.stow_minutes;
    g.begin(&c,&peer,Action::Stow{direction:Direction::Doff,owner:peer.clone(),key:clothing.clone(),qty:1,to:None},end).unwrap();
    g.advance(&c,end,Some(&peer)).unwrap();
    let good=g.ledger().goods()[&peer][&clothing].resource.clone();
    let post=|g:&mut Game,id:&str,key:&str,want:&str,qty,want_qty,root:Option<&str>|{
        let mut s=Selection::default();s.lot=Some((id.into(),key.into()));s.targets.insert("want".into(),want.into());
        s.numbers.extend([("qty".into(),qty),("wantQty".into(),want_qty),("minutes".into(),c.parameters.expiry)]);
        if let Some(root)=root{s.targets.insert("offer".into(),root.into());}
        g.trade(&c,id,if root.is_some(){"offer.counter"}else{"offer.post"},&s).unwrap();
        let site=g.actors()[id].location();
        crate::shard::numbered("offer",site,g.site_offer_seq(site))
    };
    for i in 1..=10{
        let (q,w)=if i==2{(1,1)}else if i==10{(2,2)}else{(1,2)};
        post(&mut g,&maker,&purse,&good,q,w,None);
    }
    let check=|b:&Belief<'_>|{
        let accept=|o:&Quote<'_>|!o.mine&&!o.busy;
        let related=|_,_|true;
        let cmp=|a:&Quote<'_>,b:&Quote<'_>|b.reply.cmp(&a.reply)
            .then((i128::from(a.want_qty)*i128::from(b.qty)).cmp(&(i128::from(b.want_qty)*i128::from(a.qty))))
            .then(a.seq.cmp(&b.seq));
        let actual:Vec<_>=ordered_022::Ordered::new(b,&related,&accept,&cmp).map(|o|o.id).collect();
        let mut expected:Vec<_>=b.view.offers.iter().filter(|o|accept(o)).collect();
        expected.sort_unstable_by(|a,b|cmp(a,b));
        assert_eq!(actual,expected.iter().map(|o|o.id).collect::<Vec<_>>());
        actual.first().map(|s|s.to_string())
    };
    {
        let b=g.projected(&c,&peer).unwrap();check(&b);
        assert_eq!(b.public_price(&money,&good),Some((2,2)),"offer_10 precedes offer_2 in visible order");
    }
    let root=post(&mut g,&peer,&clothing,&money,1,1,None);
    let reply=post(&mut g,&maker,&purse,&good,1,1,Some(&root));
    let hearing=g.offers()[reply.as_str()].hear;
    assert!(g.projected(&c,&peer).unwrap().view.offers.iter().all(|o|o.id!=reply));
    g.advance(&c,hearing,Some(&peer)).unwrap();
    {
        let b=g.projected(&c,&peer).unwrap();
        assert_eq!(check(&b),Some(reply.clone()));
        assert!(b.sell(Some((true,0))).is_some());
    }
    check(&g.projected(&c,&maker).unwrap());
    g.begin(&c,&maker,Action::Sleep,g.minute+1).unwrap();
    {
        let b=g.projected(&c,&peer).unwrap();
        assert!(b.view.offers.iter().filter(|o|!o.mine).all(|o|o.busy));
        assert!(check(&b).is_none());assert!(b.public_price(&money,&good).is_none());
        assert!(b.sell(None).is_none());assert!(b.sell(Some((true,0))).is_none());
    }
    let elsewhere=c.places.keys().find(|p|**p!=site).unwrap().clone();
    g.land(&c,&peer,elsewhere,pos,None);
    let b=g.projected(&c,&peer).unwrap();
    assert!(b.view.offers.iter().all(|o|o.mine));
    assert!(check(&b).is_none());assert!(b.public_price(&money,&good).is_none());
    g.verify_invariants(&c).unwrap();
}
