use super::*;
use crate::{data::County,day0::Day0,game::Game,index::Good,trade::lazy_payment_020 as payment};
use std::{cell::Cell,fs,path::Path};

thread_local!{static COIN:Cell<Option<usize>>=const{Cell::new(None)};}
pub(super) fn coin(b:&Belief<'_>,actual:Option<Good>,talk:Option<(bool,i64)>){
    let Some(mut witnesses)=COIN.get() else{return;};
    let candidates:Vec<_>=b.view.offers.iter().filter(|o|!o.mine&&!o.busy&&!o.goods.wants_money&&match talk{
        None=>!o.reply,
        Some((heard,_))=>o.reply==heard&&(o.reply||o.goods.gives_money)&&b.can_reply(o),
    }).collect();
    let expected=candidates.iter().filter(|o|o.goods.gives_money).map(|o|o.goods.give).min();
    assert_eq!(actual,expected,"coin must include every candidate before delivery checks");
    if candidates.iter().any(|o|o.goods.gives_money&&!b.view.lots.iter()
        .any(|(k,l)|l.good==Some(o.goods.want)&&b.sale_lot(k,l))){witnesses+=1;}
    COIN.set(Some(witnesses));
}

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}

#[test]
fn lazy_payment_sell_coin_includes_undeliverable_cash_bid(){
    let c=county();let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    // 初始实物在地上。先经真实取用动作拿起本人可取的一份，令 sell 通过入口条件。
    let (seller,owner,pick)=c.residents.keys().filter(|id|game.actors()[*id].able(&c)).find_map(|id|{
        game.local_goods(&c,id).lots.into_iter().find(|(_,l)|l.place.is_some()&&l.loose&&l.qty>0&&
            game.may_take(id,&l.owner)&&c.items[&l.resource].trade&&!c.items[&l.resource].medium)
            .map(|(key,l)|(id.clone(),l.owner.clone(),key.clone()))
    }).expect("real accessible ground stock");
    let end=game.minute+c.parameters.stow_minutes;
    game.begin(&c,&seller,crate::game::Action::Stow{direction:crate::data::Direction::Pick,
        owner,key:pick,qty:1,to:None},end).unwrap();
    game.advance(&c,end,Some(&seller)).unwrap();
    let want={
        let b=game.projected(&c,&seller).unwrap();
        assert!(b.view.lots.iter().any(|(k,l)|b.sale_lot(k,l)&&l.good.is_some_and(|g|!b.products.medium[g.0])));
        c.items.iter().find(|(name,it)|it.trade&&!it.medium&&!b.view.lots.iter()
            .any(|(k,l)|l.resource==**name&&b.sale_lot(k,l))).unwrap().0.clone()
    };
    let (maker,key)=c.residents.keys().filter(|id|**id!=seller&&game.actors()[*id].able(&c)).find_map(|id|
        game.ledger().held(id).find(|(k,l)|c.items[&l.resource].medium&&game.can_pay(&c,id,k,l))
            .map(|(k,_)|(id.clone(),k.clone()))).unwrap();
    let a=&game.actors()[&seller];game.land(&c,&maker,a.site().clone(),a.pos().clone(),None);
    let mut s=Selection::default();s.lot=Some((maker.clone(),key));s.targets.insert("want".into(),want.clone());
    s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    game.trade(&c,&maker,"offer.post",&s).unwrap();
    let b=game.projected(&c,&seller).unwrap();
    COIN.set(Some(0));
    assert!(b.sell(None).is_none());
    assert_eq!(COIN.replace(None),Some(1));
    println!("LAZY-COIN seller={seller} missing={want} full_candidates=true");
    game.verify_invariants(&c).unwrap();
}

fn copy_world(from:&Path,to:&Path){
    fs::create_dir_all(to).unwrap();
    for row in fs::read_dir(from).unwrap(){
        let row=row.unwrap();let path=to.join(row.file_name());
        if row.file_type().unwrap().is_dir(){copy_world(&row.path(),&path);}
        else{fs::copy(row.path(),path).unwrap();}
    }
}

// 真实首集短局只在 native CI 执行。本机不选择这两条测试。
fn first_market(seed:i64){
    let temporary=std::env::temp_dir().join(format!("county-payment-{seed}-{}-{}",std::process::id(),
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    let mut day=if seed==0{Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()}else{
        for dir in ["ontology","actions","rules","schema","geo","bake"]{
            copy_world(&Path::new("../world").join(dir),&temporary.join(dir));
        }
        let path=temporary.join("rules/tables/worldgen.json");
        let mut doc:serde_json::Value=serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        doc["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]=="worldSeed").unwrap()["value"]=seed.into();
        fs::write(path,serde_json::to_vec(&doc).unwrap()).unwrap();
        Day0::grid(&temporary,Path::new("--write")).unwrap();
        Day0::load(&temporary,&temporary.join("absent-snapshot")).unwrap()
    };
    assert_eq!(day.manifest.seed,seed);assert_eq!(day.initial.state["genesis"]["worldSeed"],seed);
    let c=County::take(&mut day).unwrap();let mut game=Game::new(&c);
    let opening=&day.initial.opening;let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let result=game.act(&c,opening,&serde_json::json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
    assert_eq!(result["result"],"ok");
    let open=c.parameters.market.hours(game.minute,c.day).0;
    game.advance(&c,open,None).unwrap();
    let close=c.parameters.market.hours(game.minute,c.day).1.expect("first market open");
    assert!(open<close);assert!(!game.metrics.flow&&game.metrics.trace.is_none());
    // 只统计实际推进产生的投影和首次缓存求值。K2 对拍计数默认关闭，
    // 本测试没有测试副本；急算参考直接调用 evaluate，不进入统计入口。
    payment::start();COIN.set(Some(0));super::streaming_022::start();
    game.advance(&c,close-1,None).unwrap();
    let n=payment::finish();let coin_witnesses=COIN.replace(None).unwrap();
    let merged=super::streaming_022::finish();
    assert!(coin_witnesses>0);
    assert!(merged.calls.iter().all(|n|*n>0));
    assert!(merged.new*2<merged.old,"stream comparisons must fall by more than half: {merged:?}");
    assert!(merged.buy_new<merged.buy_old,"buy cheap filters must reduce payment evaluations: {merged:?}");
    println!("STREAM-MARKET seed={seed} counts={merged:?} selected_equal=true coin_equal=true price_fraction_equal=true buy_rate={:.6} old_buy_rate={:.6}",merged.buy_new as f64/merged.buy_rows as f64,merged.buy_old as f64/merged.buy_rows as f64);
    assert!(n.rows>0&&n.evaluated>0&&n.projections>0&&n.evaluated<n.eager);
    println!("LAZY-MARKET seed={seed} open={open} close={close} at={} rows={} eager={} evaluated={} ratio={:.6} projections={} coin_witnesses={coin_witnesses} eager_equal=true once=true",
        game.minute,n.rows,n.eager,n.evaluated,n.evaluated as f64/n.rows as f64,n.projections);
    assert!(n.evaluated*100<=n.rows*35,"seed={seed} payment rate must be <= 0.35: {n:?}");
    game.verify_invariants(&c).unwrap();
    if temporary.exists(){fs::remove_dir_all(temporary).unwrap();}
}

#[test]
fn lazy_payment_seed0_first_market_rate(){first_market(0);}
#[test]
fn lazy_payment_seed7_first_market_rate(){first_market(7);}
