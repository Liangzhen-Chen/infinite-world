//! 双方各有可替换的同名货。成交核实例、持有人和磨损，拒绝核整局未写。
use super::*;

fn listing(c:&County,g:&mut Game,id:&str,key:&str,want:&str,life:i64)->String{
    let mut s=Selection::default();
    s.lot=Some((id.into(),key.into()));
    s.targets.insert("want".into(),want.into());
    s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),life)]);
    g.trade(c,id,"offer.post",&s).unwrap();
    g.posted(g.actors().id(id)).find(|o|o.from==key&&o.want==want&&o.thread.is_none()).unwrap().id.clone()
}

fn owner(g:&Game,id:&str,key:&str)->(String,Option<(i64,i64)>){
    let lot=g.ledger().lot(id,key).unwrap();
    assert_eq!(lot.owner,id);
    assert_eq!(lot.qty,1);
    (lot.instance.clone().unwrap(),lot.wear)
}

// 从开局落地工具中取出一对，用真实磨损写者让耐久不同。
fn acquire_tools(c:&County,g:&mut Game,p:&Pair)->[String;2]{
    let mut choices=BTreeMap::<String,Vec<(String,String,String)>>::new();
    for l in c.inventory.iter().filter(|l|l.instance.is_some()&&l.place.is_some()&&c.items[&l.resource].trade
        &&c.items[&l.resource].fits.is_empty()&&c.usage.rules.get(&l.resource).is_some_and(|r|!r.days&&r.into.is_empty())){
        let key=format!("{}/{}/{}",l.purpose,l.resource,l.key);
        let Some(id)=c.residents.keys().find(|id|g.actors()[*id].able(c)&&g.may_take(id,&l.owner)
            &&Some(g.actors()[*id].site())==l.place.as_ref()&&g.prepare_stow(c,*id,&Action::Stow{
                direction:Direction::Pick,owner:l.owner.clone(),key:key.clone(),qty:1,to:None}).is_ok()) else{continue};
        let live=g.ledger().lot(&l.owner,&key).unwrap();
        if live.wear.map_or(c.scale,|w|w.0)>c.usage.rules[&l.resource].per{
            choices.entry(l.resource.clone()).or_default().push((id.clone(),l.owner.clone(),key));
        }
    }
    let (good,two)=choices.into_iter().find_map(|(good,rows)|{
        let pair=rows.iter().enumerate().find_map(|(i,a)|rows[i+1..].iter()
            .find(|b|a.0!=b.0).map(|b|[a.clone(),b.clone()]))?;
        Some((good,pair))
    }).unwrap();
    for (id,holder,key) in &two{stow(c,g,id,holder,key,Direction::Pick);}
    for (id,_,key) in &two{
        if id!=&p.buyer{
            together(c,g,id,&p.buyer);
            g.hand_over(c,&[Leg{from:Source::Lot(id.clone(),key.clone()),resource:good.clone(),
                qty:1,to:Some((p.buyer.clone(),None))}]).unwrap();
        }
    }
    together(c,g,&p.seller,&p.buyer);
    let keys=two.map(|(_,_,k)|k);
    let durability=|g:&Game|keys.each_ref().map(|k|owner(g,&p.buyer,k).1.map_or(c.scale,|w|w.0));
    let [a,b]=durability(g);
    if a==b{g.use_pieces(c,&p.buyer,vec![],&[(p.buyer.clone(),keys[0].clone(),1)]).unwrap();}
    let [a,b]=durability(g);
    assert_ne!(a,b);
    g.verify_invariants(c).unwrap();
    keys
}

fn denied_legacy(c:&County,g:&mut Game,id:&str,key:&str,lot:&str){
    let why="why_original_offer_gone";
    let v=g.perceive(c,id);
    for terms in [g.visible_terms(c,id,v.site,&v.lots),g.ledger_terms(c,id,v.site,&v.lots)]{
        let q=terms.iter().find(|q|q.id==key).unwrap();
        assert!(!q.answerable&&q.reason.is_none());
        assert_eq!(q.cannot(),Some(why));
        let row=q.shown(g.minute);
        assert!(row["makerCannot"].is_null());
        assert_eq!(row["cannot"]["facts"]["reason"],why);
    }
    no_write(c,g,id,key,lot,why);
}

#[test]
fn bid_sale_and_barter_survive_loss_of_root_in_both_directions(){
    let (c,mut base,p)=pair();
    let tools=acquire_tools(&c,&mut base,&p);
    let tool=base.ledger().lot(&p.buyer,&tools[0]).unwrap().resource.clone();
    let pots=p.keys.each_ref().map(|k|owner(&base,&p.seller,k));
    let other=tools.each_ref().map(|k|owner(&base,&p.buyer,k));
    for mode in ["buy","sell","barter"]{
        for expire in [false,true]{
            let i=usize::from(expire);
            let barter=mode=="barter";
            let buyer_first=mode=="buy";
            let (seller,buyer)=(&p.seller,&p.buyer);
            let payment=if barter{&tools[i]}else{&p.purse};
            let mut g=copy_game(&c,&base);
            let life=if expire{2*c.parameters.turn}else{c.parameters.expiry};
            let first=if buyer_first{buyer}else{seller};
            let root=if buyer_first{listing(&c,&mut g,buyer,payment,&p.good,life)}
                else{listing(&c,&mut g,seller,&p.keys[i],if barter{&tool}else{&p.money},life)};
            assert_eq!(serde_json::to_value(&g.offers()[&root]).unwrap()["want_from"],"Any");
            let mut prev=root.clone();
            for depth in 1..=4{
                let seller_speaks=(depth%2==1)==buyer_first;
                let (speaker,key,listener,next)=if seller_speaks{(seller,&p.keys[i],buyer,payment)}
                    else{(buyer,payment,seller,&p.keys[i])};
                let reply=say(&c,&mut g,speaker,key,&prev,&root);
                hear(&c,&mut g,&reply);
                if depth==2{
                    if !expire{g.trade(&c,first,"offer.cancel",&accept(&root)).unwrap();}
                    g=copy_game(&c,&g);
                }
                if depth>=2{assert!(!g.offers().contains_key(&root));}
                let row=serde_json::to_value(&g.offers()[&reply]).unwrap();
                let binding=if !seller_speaks{json!({"Piece":{"instance":pots[i].0}})}
                    else if barter{json!({"Piece":{"instance":other[i].0}})}else{json!("Any")};
                assert_eq!(row["want_from"],binding);
                assert_eq!(row["instance"],json!(g.ledger().lot(speaker,key).unwrap().instance));
                if depth>1{no_write(&c,&mut g,speaker,&prev,key,DENIED);}
                if !seller_speaks||barter{
                    let wrong=if seller_speaks{&tools[1-i]}else{&p.keys[1-i]};
                    let before=serde_json::to_vec(&g).unwrap();
                    assert_eq!(g.trade(&c,listener,"offer.counter",&quote(listener,wrong,&reply)),Err(DENIED));
                    assert_eq!(serde_json::to_vec(&g).unwrap(),before);
                }
                let mut deal=copy_game(&c,&g);
                settle(&c,&mut deal,listener,&reply);
                assert_eq!(owner(&deal,buyer,&p.keys[i]),pots[i]);
                assert_eq!(owner(&deal,seller,&p.keys[1-i]),pots[1-i]);
                assert_eq!(owner(&deal,buyer,&tools[1-i]),other[1-i]);
                assert_eq!(owner(&deal,if barter{seller}else{buyer},&tools[i]),other[i]);
                no_write(&c,&mut deal,listener,&reply,next,DENIED);
                println!("ROUND {}",json!([mode,expire,depth,root,reply,speaker,listener,row["instance"],binding]));
                prev=reply;
            }
        }
    }
}

#[test]
fn legacy_requires_the_right_author_even_when_goods_match(){
    let (c,mut g,p)=pair();
    let tools=acquire_tools(&c,&mut g,&p);
    let tool=g.ledger().lot(&p.buyer,&tools[1]).unwrap().resource.clone();
    let (seller,buyer)=(&p.seller,&p.buyer);
    let life=c.parameters.expiry;
    let root=listing(&c,&mut g,seller,&p.keys[1],&tool,life);
    let one=say(&c,&mut g,buyer,&tools[1],&root,&root);
    hear(&c,&mut g,&one);
    let mut valid=legacy(&c,&g,&one,|_|{});
    let piece=owner(&valid,seller,&p.keys[1]);
    settle(&c,&mut valid,seller,&one);
    assert_eq!(owner(&valid,buyer,&p.keys[1]),piece);
    let mut missing=legacy(&c,&g,&one,|offers|{
        offers[&root].as_object_mut().unwrap().remove("instance").unwrap();
    });
    denied_legacy(&c,&mut missing,seller,&one,&p.keys[0]);
    let mut old=legacy(&c,&g,&one,|_|{});
    let two=say(&c,&mut old,seller,&p.keys[1],&one,&root);
    hear(&c,&mut old,&two);
    // P2 → M2 → P2。M2 所在的单已移除，旧档不能拿 P2 的原单证明 M2。
    let mut lost=legacy(&c,&old,&two,|_|{});
    denied_legacy(&c,&mut lost,buyer,&two,&tools[0]);
    // 同种错误引用。对方另有同种货的公开单也不能当本人的凭据。
    let spare=tools[0].clone();
    let mut branch=copy_game(&c,&old);
    branch.hand_over(&c,&[Leg{from:Source::Lot(buyer.clone(),spare.clone()),resource:tool.clone(),
        qty:1,to:Some((seller.clone(),None))}]).unwrap();
    let wrong=listing(&c,&mut branch,seller,&spare,&p.good,life);
    let mut misdirected=legacy(&c,&branch,&two,|offers|offers[&two]["thread"]=json!(wrong));
    denied_legacy(&c,&mut misdirected,buyer,&two,&tools[1]);
    // 同一私单若明写 Any 就不需要追溯。两种存档的字节和结果都有差别。
    let mut save=serde_json::to_value(&old).unwrap();
    save["offers"][&two]["want_from"]=json!("Any");
    let mut any=read_save(&c,&save);
    assert_eq!(serde_json::to_value(&any.offers()[&two]).unwrap()["want_from"],"Any");
    settle(&c,&mut any,buyer,&two);
    for (instance,qty) in [("",1),("nonempty",2)]{
        save["offers"][&two]["want_from"]=json!({"Piece":{"instance":instance}});
        save["offers"][&two]["want_qty"]=json!(qty);
        let mut bad:Game=serde_json::from_slice(&serde_json::to_vec(&save).unwrap()).unwrap();
        assert_eq!(bad.restore_indexes(&c),Err("invalid offer"));
    }
    let mut bad_qty=quote(buyer,&tools[1],&two);
    bad_qty.numbers.insert("wantQty".into(),2);
    let before=serde_json::to_vec(&old).unwrap();
    assert_eq!(old.trade(&c,buyer,"offer.counter",&bad_qty),Err(DENIED));
    assert_eq!(serde_json::to_vec(&old).unwrap(),before);
}

fn screen(c:&County,g:&Game,id:&str,key:&str)->Value{
    let ui=g.snapshot_as(c,&[],&json!({"payload":"ui","command":"view","bindings":true}),Some(id));
    ui["offers"].as_array().unwrap().iter().find(|o|o["id"]==key).unwrap().clone()
}

#[test]
fn moved_locked_and_released_piece_is_identified_on_either_leg(){
    let (c,mut g,p)=pair();
    let (seller,buyer)=(&p.seller,&p.buyer);
    let key=&p.keys[1];
    let expected=owner(&g,seller,key);
    let root=issue(&c,&mut g,&p,1,c.parameters.expiry);
    let first=say(&c,&mut g,buyer,&p.purse,&root,&root);
    hear(&c,&mut g,&first);
    let mut s=Selection::default();
    s.lot=Some((seller.clone(),key.clone()));
    s.targets.insert("want".into(),p.money.clone());
    s.numbers.extend([("qty".into(),1),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let contract=g.mutate_obligation(&c,seller,"obligation.post",&s).unwrap()["id"].as_str().unwrap().to_owned();
    let escrow=g.ledger().held(seller).find(|(_,l)|l.instance.as_ref()==Some(&expected.0)).unwrap().0.clone();
    assert_ne!(&escrow,key);
    assert_eq!(screen(&c,&g,seller,&first)["cannot"]["facts"]["ownerReason"],"why_set_aside");
    assert_eq!(screen(&c,&g,seller,&root)["makerCannot"]["facts"]["ownerReason"],"why_set_aside");
    assert!(screen(&c,&g,buyer,&root)["makerCannot"]["facts"]["ownerReason"].is_null());
    no_write(&c,&mut g,seller,&first,&p.keys[0],"why_not_enough");
    no_write(&c,&mut g,buyer,&root,&p.purse,"why_maker_not_enough");
    let mut release=Selection::default();
    release.targets.insert("id".into(),contract);
    g.mutate_obligation(&c,seller,"obligation.cancel",&release).unwrap();
    let second=say(&c,&mut g,seller,key,&first,&root);
    hear(&c,&mut g,&second);
    // 保留历史批号提示，含提示已经指向另一件和已经消失两种。
    for hint in [&escrow,&p.keys[0]]{
        let mut save=serde_json::to_value(&g).unwrap();
        for tag in [&root,&second]{save["offers"][tag]["from"]=json!(hint);}
        let mut restored=read_save(&c,&save);
        for tag in [&root,&second]{
            let mut deal=copy_game(&c,&restored);
            settle(&c,&mut deal,buyer,tag);
            assert_eq!(owner(&deal,buyer,key),expected);
        }
        let next=say(&c,&mut restored,buyer,&p.purse,&second,&root);
        hear(&c,&mut restored,&next);
        settle(&c,&mut restored,seller,&next);
        assert_eq!(owner(&restored,buyer,key),expected);
    }
    stow(&c,&mut g,seller,seller,key,Direction::Put);
    no_write(&c,&mut g,buyer,&root,&p.purse,"why_maker_put_down");
    stow(&c,&mut g,seller,seller,key,Direction::Pick);
    settle(&c,&mut g,buyer,&root);
    assert_eq!(owner(&g,buyer,key),expected);
}

#[test]
fn personal_reasons_while_worn_or_in_a_container(){
    let (c,mut g,p)=pair();
    let buyer=&p.buyer;
    let seller=c.residents.keys().find(|id|*id!=buyer&&g.actors()[*id].able(&c)&&g.ledger().in_hand(id)
        .any(|(_,l)|l.instance.is_some()&&c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l)&&c.items[&l.resource].trade)).unwrap();
    together(&c,&mut g,seller,buyer);
    let (cloth,_)=clothing(&c,&mut g,seller);
    let contained=c.parameters.outfit["placement"].as_array().unwrap().iter()
        .find(|row|row["holder"]=="worn_container").unwrap()["holdingKind"].as_str().unwrap();
    for (seller,key,worn) in [(seller,&cloth,true),(&p.seller,&p.keys[0],false)]{
        let expected=owner(&g,seller,key);
        let root=listing(&c,&mut g,seller,key,&p.money,c.parameters.expiry);
        let reply=say(&c,&mut g,buyer,&p.purse,&root,&root);
        if worn{
            g.begin(&c,seller,Action::Stow{direction:Direction::Wear,owner:seller.clone(),
                key:key.clone(),qty:1,to:None},g.minute+c.parameters.stow_minutes).unwrap();
        }else{
            g.set_holding(&c,seller,seller,key,Some(contained.to_owned())).unwrap();
        }
        hear(&c,&mut g,&reply);
        let row=screen(&c,&g,seller,&reply);
        assert_eq!(row["cannot"]["facts"]["ownerReason"],"why_held_piece");
        assert_eq!(row["cannot"]["facts"]["worn"]==true,worn);
        assert!(row["makerCannot"].is_null());
        no_write(&c,&mut g,seller,&reply,key,"why_held_piece");
        no_write(&c,&mut g,buyer,&root,&p.purse,"why_maker_held_piece");
        stow(&c,&mut g,seller,seller,key,if worn{Direction::Doff}else{Direction::Takeout});
        settle(&c,&mut g,buyer,&root);
        assert_eq!(owner(&g,buyer,key),expected);
    }
}
