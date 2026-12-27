//! 从同一个真实制作和取水过程取得新旧两件。按实例验收，不能只数同名物品。
use super::*;
use serde_json::json;

struct Pair{
    seller:String,buyer:String,good:String,money:String,purse:String,keys:[String;2],
}
fn pair()->(County,Game,Pair){
    let (c,g,seller,buyer,good,_)=pots(1,false);
    let money=coin(&c,&g,&buyer);
    let purse=g.payment(&buyer,&money,1).unwrap();
    let mut keys=g.ledger().in_hand(&seller).filter(|(_,l)|l.resource==good)
        .map(|(k,l)|{
            assert!(l.instance.is_some()&&g.can_pay(&c,&seller,k,l));
            k.clone()
        }).collect::<Vec<_>>();
    keys.sort();
    let keys:[String;2]=keys.try_into().unwrap();
    let [a,b]=keys.each_ref().map(|k|g.ledger().lot(&seller,k).unwrap());
    assert_ne!(a.instance,b.instance);
    assert_ne!(a.wear.is_some(),b.wear.is_some());
    assert!(g.ledger().in_hand(&buyer).any(|(_,l)|l.resource==good&&l.instance.is_some()));
    (c,g,Pair{seller,buyer,good,money,purse,keys})
}

fn copy_game(c:&County,g:&Game)->Game{
    let bytes=serde_json::to_vec(g).unwrap();
    let mut copy:Game=serde_json::from_slice(&bytes).unwrap();
    copy.restore_indexes(c).unwrap();
    copy.verify_invariants(c).unwrap();
    assert_eq!(serde_json::to_vec(&copy).unwrap(),bytes);
    copy
}
fn quote(id:&str,lot:&str,prior:&str)->Selection{
    let mut s=accept(prior);
    s.lot=Some((id.into(),lot.into()));
    s.numbers.extend([("qty".into(),1),("wantQty".into(),1)]);
    s
}
fn issue(c:&County,g:&mut Game,p:&Pair,index:usize,minutes:i64)->String{
    let mut s=Selection::default();
    s.lot=Some((p.seller.clone(),p.keys[index].clone()));
    s.targets.insert("want".into(),p.money.clone());
    s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),minutes)]);
    g.trade(c,&p.seller,"offer.post",&s).unwrap();
    let o=g.posted(g.actors().id(&p.seller)).find(|o|o.from==p.keys[index]).unwrap();
    assert!(o.party.is_none()&&o.thread.is_none());
    o.id.clone()
}
fn say(c:&County,g:&mut Game,id:&str,lot:&str,prior:&str,root:&str)->String{
    let peer=g.offers()[prior].maker.clone();
    g.trade(c,id,"offer.counter",&quote(id,lot,prior)).unwrap();
    let o=g.talks(id).find(|o|o.maker==id&&o.thread.as_deref()==Some(root)).unwrap();
    assert_eq!(o.party.as_ref(),Some(&peer));
    assert_eq!(o.from,lot);
    assert_eq!(o.thread.as_deref(),Some(root));
    if prior!=root{assert!(!g.offers().contains_key(prior));}
    o.id.clone()
}
fn hear(c:&County,g:&mut Game,key:&str){
    let at=g.offers()[key].hear;
    g.advance(c,at,None).unwrap();
    assert_eq!(g.minute,at);
    assert!(g.offers()[key].expires>at);
}
fn chain(c:&County,g:&mut Game,p:&Pair,index:usize,root:&str,depth:usize)->String{
    let mut key=root.to_owned();
    for i in 0..depth{
        let (who,lot)=if i%2==0{(&p.buyer,&p.purse)}else{(&p.seller,&p.keys[index])};
        key=say(c,g,who,lot,&key,root);
        if i+1<depth{hear(c,g,&key);}
    }
    key
}
fn deliver_piece(c:&County,g:&mut Game,p:&Pair,key:&str,index:usize){
    let piece=|g:&Game,id:&str,k:&str|{
        let l=g.ledger().lot(id,k).unwrap();
        (l.instance.clone().unwrap(),l.wear,l.qty)
    };
    let before=p.keys.each_ref().map(|k|piece(g,&p.seller,k));
    let id=if g.offers()[key].maker==p.seller{&p.buyer}else{&p.seller};
    let money=|g:&Game|[balance(g,&p.seller,&p.money),balance(g,&p.buyer,&p.money)];
    let [a,b]=money(g);
    settle(c,g,id,key);
    assert_eq!(money(g),[a+1,b-1]);
    assert_eq!(piece(g,&p.buyer,&p.keys[index]),before[index]);
    assert_eq!(piece(g,&p.seller,&p.keys[1-index]),before[1-index]);
    assert!(g.ledger().lot(&p.seller,&p.keys[index]).is_none());
    assert!(g.ledger().lot(&p.buyer,&p.keys[1-index]).is_none());
    println!("DELIVER {}",json!({"at":g.minute,"offer":key,"keys":p.keys,"pieces":before,
        "delivered":index,"moneyBefore":[a,b],"moneyAfter":money(g)}));
}
fn put(c:&County,g:&mut Game,p:&Pair,index:usize){
    g.begin(c,&p.seller,Action::Stow{direction:Direction::Put,owner:p.seller.clone(),
        key:p.keys[index].clone(),qty:1,to:None},g.minute+c.parameters.stow_minutes).unwrap();
}
fn no_write(c:&County,g:&mut Game,id:&str,key:&str,lot:&str,why:Refusal){
    let before=serde_json::to_vec(&g).unwrap();
    refused(c,g,id,key,why);
    assert_eq!(g.trade(c,id,"offer.counter",&quote(id,lot,key)),Err(why));
    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
    println!("REFUSED {}",json!([g.minute,id,key,why,"accept+counter","unchanged"]));
}
fn cancel(c:&County,g:&mut Game,p:&Pair,root:&str){
    g.trade(c,&p.seller,"offer.cancel",&accept(root)).unwrap();
    assert!(!g.offers().contains_key(root));
}
fn bulk(c:&County,g:&mut Game,p:&Pair){
    let root=post(c,g,&p.buyer,&p.money,1,&p.good,1);
    assert!(g.ledger().lot(&p.buyer,&g.offers()[&root].from).unwrap().loose);
    let reply=say(c,g,&p.seller,&p.keys[1],&root,&root);
    hear(c,g,&reply);
    deliver_piece(c,g,p,&reply,1);

    let source=c.sources.values().flatten().find(|r|!r.vessel&&c.items[&r.product].trade
        &&!c.items[&r.product].medium&&!c.products.needs_vessel(&r.product)
        &&g.ledger().reserves()[&r.unit][&r.stock]>=3).unwrap();
    let good=&source.product;
    g.post(c,&[Leg{from:Source::Field(source.unit.clone(),source.stock.clone()),resource:good.clone(),
        qty:3,to:Some((p.seller.clone(),None))}]).unwrap();
    let key=post(c,g,&p.seller,good,3,&p.money,2);
    assert!(g.ledger().lot(&p.seller,&g.offers()[&key].from).unwrap().loose);
    let balances=|g:&Game|[&p.seller,&p.buyer].map(|id|[balance(g,id,good),balance(g,id,&p.money)]);
    let before=balances(g);
    settle(c,g,&p.buyer,&key);
    let [[a,b],[x,y]]=before;
    assert_eq!(balances(g),[[a-3,b+2],[x+3,y-2]]);
    println!("BULK {}",json!({"at":g.minute,"offer":key,"owners":[p.seller,p.buyer],"goods":[good,p.money],
        "qty":3,"price":2,"before":before,"after":balances(g)}));
}

#[test]
fn exact_piece_in_both_orders_and_at_every_turn(){
    let (c,base,p)=pair();
    for index in 0..2{
        for depth in 0..=4{
            let mut g=copy_game(&c,&base);
            let root=issue(&c,&mut g,&p,index,c.parameters.expiry);
            let key=chain(&c,&mut g,&p,index,&root,depth);
            if depth>0{hear(&c,&mut g,&key);}
            let mut g=copy_game(&c,&g);
            let recipient=if depth%2==1{&p.seller}else{&p.buyer};
            if depth%2==1{
                let wrong=quote(recipient,&p.keys[1-index],&key);
                let before=serde_json::to_vec(&g).unwrap();
                assert_eq!(g.trade(&c,recipient,"offer.counter",&wrong),Err(DENIED));
                assert_eq!(serde_json::to_vec(&g).unwrap(),before);
                let menu=g.menu(&c,&[],Some(recipient));
                let r=menu.rows.iter().find(|r|r["op"]=="offer.counter").unwrap();
                let i=r["slots"]["offer"].as_array().unwrap().iter().position(|k|k==&key).unwrap();
                let allow=r["cascade"]["goods"]["allow"][i].as_array().unwrap();
                let lots=&menu.keys[r["act"].as_str().unwrap()];
                assert_eq!(allow.len(),1);
                assert_eq!(lots[allow[0].as_u64().unwrap() as usize].1,p.keys[index]);
            }
            println!("LISTED index={index} depth={depth} root={root} key={key}");
            deliver_piece(&c,&mut g,&p,&key,index);
            no_write(&c,&mut g,recipient,&key,&p.keys[1-index],DENIED);
        }
    }
    let mut g=copy_game(&c,&base);
    bulk(&c,&mut g,&p);
}

#[test]
fn invalid_backing_cannot_be_answered_or_requoted(){
    let (c,base,p)=pair();
    for index in 0..2{
        for depth in 1..=2{
            let (id,lot)=if depth==1{(&p.seller,&p.keys[1-index])}else{(&p.buyer,&p.purse)};
            for cause in ["withdraw","expiry","ground","transfer"]{
                let mut g=copy_game(&c,&base);
                let life=if cause=="expiry"{depth as i64*c.parameters.turn}else{c.parameters.expiry};
                let root=issue(&c,&mut g,&p,index,life);
                let reply=chain(&c,&mut g,&p,index,&root,depth);
                if cause=="ground"{put(&c,&mut g,&p,index);}
                if cause=="transfer"{
                    g.hand_over(&c,&[Leg{from:Source::Lot(p.seller.clone(),p.keys[index].clone()),
                        resource:p.good.clone(),qty:1,to:Some((p.buyer.clone(),None))}]).unwrap();
                }
                hear(&c,&mut g,&reply);
                if cause=="withdraw"{cancel(&c,&mut g,&p,&root);}
                let missing=matches!(cause,"withdraw"|"expiry");
                assert_eq!(g.offers().contains_key(&root),!missing);
                assert!(g.offers().contains_key(&reply));
                assert!(g.ledger().lot(&p.seller,&p.keys[1-index]).unwrap().place.is_none());
                if missing{
                    let mut named=copy_game(&c,&g);
                    deliver_piece(&c,&mut named,&p,&reply,index);
                    no_write(&c,&mut named,id,&reply,lot,DENIED);
                    no_write(&c,&mut named,&p.buyer,&root,&p.purse,DENIED);
                    if depth==2{
                        // 缺字段，但本人只交散钱。对方在当前私单已经写明交什么。
                        let mut old=legacy(&c,&g,&reply,|_|{});
                        deliver_piece(&c,&mut old,&p,&reply,index);
                        continue;
                    }
                    g=legacy(&c,&g,&reply,|_|{});
                }
                let why=if missing{"why_original_offer_gone"}else if depth==1{"why_not_enough"}
                    else if cause=="ground"{"why_maker_put_down"}else{"why_maker_not_enough"};
                let mut g=copy_game(&c,&g);
                let ui=g.snapshot_as(&c,&[],&json!({"payload":"ui","command":"view","bindings":true}),Some(id));
                let o=ui["offers"].as_array().unwrap().iter().find(|o|o["id"]==reply).unwrap();
                let refusal=if depth==1{"cannot"}else{"makerCannot"};
                assert_eq!(o[refusal]["facts"]["reason"],why);
                if depth==1{assert!(o["makerCannot"].is_null());}
                if cause=="ground"&&depth==1{assert_eq!(o[refusal]["facts"]["ownerReason"],"why_already_put_down");}
                for op in ["offer.accept","offer.counter"]{
                    assert!(!ui["menu"].as_array().unwrap().iter().any(|row|row["op"]==op&&
                        row["slots"]["offer"].as_array().unwrap().contains(&json!(reply))));
                }
                if missing{
                    let mut attempt=copy_game(&c,&g);
                    let assets=|g:&Game|serde_json::to_vec(&(g.minute,g.ledger(),g.offers())).unwrap();
                    let before=assets(&attempt);
                    for op in ["offer.accept","offer.counter"]{
                        let act=c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]==op)).unwrap();
                        let body=json!({"payload":"act","act":act,"targets":{"offer":reply},"stateSeq":attempt.seq()});
                        let result=attempt.act_as(&c,&[],&body,Some(id));
                        assert_eq!(result["result"],"rejected");
                        assert_eq!(result["facts"]["reason"],why);
                        assert_eq!(assets(&attempt),before);
                    }
                }
                println!("UNAVAILABLE cause={cause} depth={depth} index={index} root={root}");
                for _ in 0..2{no_write(&c,&mut g,id,&reply,lot,why);}
                if missing{no_write(&c,&mut g,&p.buyer,&root,&p.purse,DENIED);}
            }
        }
    }
}

fn read_save(c:&County,save:&Value)->Game{
    let mut g:Game=serde_json::from_slice(&serde_json::to_vec(save).unwrap()).unwrap();
    g.restore_indexes(c).unwrap();
    g.verify_invariants(c).unwrap();
    g
}
fn legacy(c:&County,g:&Game,key:&str,change:impl FnOnce(&mut Value))->Game{
    let mut save=serde_json::to_value(g).unwrap();
    let offers=&mut save["offers"];
    assert!(offers[key].as_object_mut().unwrap().remove("want_from").is_some());
    change(offers);
    let old=read_save(c,&save);
    assert!(matches!(old.offers()[key].want_from,WantBound::Legacy));
    old
}

mod rounds;
