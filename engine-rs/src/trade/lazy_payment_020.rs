//! 计数只在本测试显式开启时生效，对照求值直接绕过缓存，不计入实际求值数。
use super::*;
use std::cell::Cell;

#[derive(Clone,Copy,Default,Debug)]
pub(crate) struct Counts{pub rows:usize,pub eager:usize,pub evaluated:usize,pub projections:usize}
thread_local!{static COUNTS:Cell<Option<Counts>>=const{Cell::new(None)};}
pub(crate) fn start(){COUNTS.set(Some(Counts::default()));}
pub(crate) fn finish()->Counts{COUNTS.replace(None).unwrap()}
pub(super) fn projected(rows:&[Quote<'_>],site:&str){
    if let Some(mut n)=COUNTS.get(){
        n.rows+=rows.iter().filter(|o|o.place==site).count();
        n.eager+=rows.iter().filter(|o|o.payment.is_some()).count();
        n.projections+=1;COUNTS.set(Some(n));
    }
}
pub(super) fn evaluated(o:&Quote<'_>,result:Option<Refusal>){
    if let Some(mut n)=COUNTS.get(){
        n.evaluated+=1;COUNTS.set(Some(n));
        assert_eq!(result,o.payment.as_ref().unwrap().evaluate(o).err(),"eager payment {}",o.id);
        assert_eq!(o.evaluations.get(),1);
    }
}

// 原急算路径的对照：一份库存表供全部行复用，面谈和双方拒因仍走权威交易入口。
fn eager<'a>(game:&'a Game,c:&County,id:&str,lots:&[(&'a String,&'a crate::ledger::Lot)],rows:&[Quote<'_>])->Vec<Option<Refusal>>{
    let mut stock=BTreeMap::<Good,PaymentStock<'_>>::new();
    for &(key,lot) in lots{
        if !payment_eligible(id,lot){continue;}
        if let Some(g)=lot.good{stock.entry(g).or_default().add(game,c,id,key,lot);}
    }
    rows.iter().map(|q|{
        if q.mine||q.reason.is_some(){return None;}
        let o=&game.offers()[q.id];
        assert_eq!(game.maker_side(c,o).err(),q.reason);
        game.face_to_face(Some(c),game.actors().id(id),o.publisher.unwrap()).and_then(|_|{
            let pay=stock.get(&q.goods.want).ok_or("why_not_enough")?
                .select(game,c,id,q.want,q.want_qty,lots.iter().copied())?;
            game.side_payment(c,id,pay.pieces(),q.give,q.qty,false)
        }).err()
    }).collect()
}

#[test]
fn lazy_payment_shown_evaluates_every_row_and_matches_eager_refusals(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    // 用真实钱袋发布一组请求；有钱也未必有要交的货，拒因应完整保留。
    let (maker,money,key)=c.residents.keys().filter(|id|game.actors()[*id].able(&c)).find_map(|id|
        game.ledger().held(id).find(|(k,l)|c.items[&l.resource].medium&&game.can_pay(&c,id,k,l))
            .map(|(k,l)|(id.clone(),l.resource.clone(),k.clone()))).unwrap();
    let goods:Vec<_>=c.items.iter().filter(|(name,it)|it.trade&&**name!=money&&!it.medium).map(|(name,_)|name.clone()).collect();
    for good in &goods{
        let mut s=Selection::default();s.lot=Some((maker.clone(),key.clone()));
        s.targets.insert("want".into(),good.clone());
        s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
        game.trade(&c,&maker,"offer.post",&s).unwrap();
    }
    let (site,pos)={let a=&game.actors()[&maker];(a.site().clone(),a.pos().clone())};
    let mut seen=0;let mut denied=0;let mut allowed=0;
    for id in c.residents.keys().filter(|id|**id!=maker).take(12){
        game.land(&c,id,site.clone(),pos.clone(),None);
        let v=game.local(&c,id);
        assert_eq!(v.offers.len(),goods.len());
        assert!(v.offers.iter().all(|q|q.evaluations.get()==0));
        let expected=eager(&game,&c,id,&v.lots,&v.offers);
        let contexts:Vec<_>=v.offers.iter().filter_map(|q|q.payment.as_ref()).collect();
        assert!(!contexts.is_empty());
        assert!(contexts.iter().all(|p|Rc::ptr_eq(p,contexts[0])));
        assert!(contexts[0].stock.get().is_none());
        for (q,cannot) in v.offers.iter().zip(expected){
            let shown=q.shown(game.minute);
            assert_eq!(q.cannot(),cannot);
            assert_eq!(q.cannot(),cannot);
            assert_eq!(q.evaluations.get(),usize::from(q.payment.is_some()));
            let expected=if q.reason.is_some(){None}else{cannot.map(|why|if why=="E-ACT-BUSY"{
                json!({"code":why,"facts":{}})
            }else{json!({"code":DENIED,"facts":{"reason":why}})})};
            assert_eq!(shown.get("cannot"),expected.as_ref());
            assert_eq!(shown.get("makerCannot"),q.reason.map(|why|json!({"code":DENIED,"facts":{"reason":why}})).as_ref());
            assert_eq!(shown["id"],q.id);
            assert_eq!(shown["give"]["qty"],q.qty.to_string());
            assert_eq!(shown["want"]["qty"],q.want_qty.to_string());
            assert_eq!(shown,q.shown(game.minute));
            seen+=1;if cannot.is_some(){denied+=1;}else{allowed+=1;}
        }
        assert!(contexts[0].stock.get().is_some());
    }
    assert!(seen>0&&denied>0&&allowed>0);
    println!("LAZY-SHOWN rows={seen} denied={denied} allowed={allowed} exact=true once=true shared_stock=true");
    game.verify_invariants(&c).unwrap();
}
