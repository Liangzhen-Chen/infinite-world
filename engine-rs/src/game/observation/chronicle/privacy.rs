//! 见闻只归当事人。旁人即使同处一地、同为外部席位，也看不到别人的私产和私下往来。
use super::*;
use crate::{day0::Day0,ledger::{Leg,Source},view::Selection};
use std::path::Path;

struct Stage{c:County,g:Game,actor:String,peer:String,stranger:String}

// 当事人与家人取自真实开局，家里有一件可卖的散货。第三人与两人不同户也非亲属，自己走到他们身边。
fn stage()->Stage{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let coin=|id:&str|g.ledger.held(id).any(|(k,l)|c.items[&l.resource].medium&&l.qty>0&&g.can_pay(&c,id,k,l));
    let (i,j,leg)=g.actors.ids().find_map(|i|{
        let a=&g.actors[i];
        let j=g.family_here(i).find(|&j|j!=i&&coin(g.actors.name(j)))?;
        let (house,key,l)=a.body.household.iter().flat_map(|h|g.ledger.held(h).map(move |(k,l)|(h,k,l))).find(|(_,_,l)|
            l.place.as_ref()==Some(&a.site)&&l.loose&&l.spendable&&l.qty>1&&!c.items[&l.resource].medium&&c.items[&l.resource].trade
                &&!c.products.needs_vessel(&l.resource)&&c.items[&l.resource].fits.is_empty())?;
        Some((i,j,Leg{from:Source::Lot(house.clone(),key.clone()),resource:l.resource.clone(),qty:1,
            to:Some((g.actors.name(i).to_owned(),None))}))
    }).expect("a household with goods to sell and coin to pay");
    let site=g.actors[i].site().clone();
    let (k,dt,landing)=g.actors.ids().filter(|&k|[i,j].iter().all(|&p|k!=p&&!g.actors[k].shares_household(&g.actors[p])&&
        !g.actors[p].family.contains(&k))).filter_map(|k|{
            let a=&g.actors[k];
            let speed=g.ledger.speed(&c,g.actors.name(k),&a.body);
            c.walk(a.site(),a.pos(),&site,g.minute,speed).ok().map(|(dt,cell)|(k,dt.max(1),cell))
        }).min_by_key(|x|x.1).expect("a stranger who can come over");
    let [actor,peer,stranger]=[i,j,k].map(|p|g.actors.name(p).to_owned());
    let end=g.minute+dt;
    g.begin(&c,&stranger,Action::Walk{place:site.clone(),landing},end).unwrap();
    g.advance(&c,end,Some(&stranger)).unwrap();
    g.post(&c,&[leg]).unwrap();
    for id in [&actor,&peer,&stranger]{assert!(g.actors[id].visible_at(&site),"{id} 在场");}
    Stage{c,g,actor,peer,stranger}
}

#[test]
fn a_bystander_in_the_same_place_learns_nothing_of_a_private_deal(){
    let Stage{c,mut g,actor,peer,stranger}=stage();
    let (key,_)=g.ledger.held(&actor).find(|(k,l)|!c.items[&l.resource].medium&&c.items[&l.resource].trade&&g.can_pay(&c,&actor,k,l)).unwrap();
    let mut s=Selection::default();
    s.lot=Some((actor.clone(),key.clone()));
    let coin=g.ledger.held(&peer).find(|(k,l)|c.items[&l.resource].medium&&l.qty>0&&g.can_pay(&c,&peer,k,l)).unwrap().1.resource.clone();
    s.targets.insert("want".into(),coin);
    s.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    g.trade(&c,&actor,"offer.post",&s).unwrap();
    let offer=g.posted(g.actors.id(&actor)).next().unwrap().id.clone();
    let mut s=Selection::default();
    s.targets.insert("offer".into(),offer);
    g.trade(&c,&peer,"offer.accept",&s).unwrap();
    for id in [&actor,&peer,&stranger]{g.observe(&c,id,true);}
    let events=|id:&str|g.memory_batch(&c,id)["records"].as_array().unwrap().iter()
        .filter(|r|["event","agreement"].contains(&r["kind"].as_str().unwrap())&&r["event"]["type"]!="arrive").cloned().collect::<Vec<_>>();
    for id in [&actor,&peer]{assert!(events(id).iter().any(|r|r["event"]["type"]=="trade"),"{id} 是当事人");}
    // 第三人只有自己走来这一件事，见过两人也不附带他们之间的往来。
    assert!(events(&stranger).iter().all(|r|r["event"]["actor"]==stranger&&r["event"]["counterparty"].is_null()));
    let batch=g.memory_batch(&c,&stranger);
    let met:Vec<_>=batch["records"].as_array().unwrap().iter().filter(|r|[&actor,&peer].iter().any(|id|r.to_string().contains(id.as_str()))).collect();
    assert_eq!(met.len(),2);
    assert!(met.iter().all(|r|r["kind"]=="encounter"&&r.get("interaction").is_none()));
    // 第三人的货物见闻只含自己的批次；不在自己家时没有任何家仓合计。
    let a=&g.actors[&stranger];
    let o=a.observations.iter().find(|o|o.site==a.location).unwrap();
    let mut own=BTreeMap::new();
    for (_,l) in g.ledger.held(&stranger).filter(|(_,l)|l.place.as_ref()==Some(&a.site)&&l.good.is_some()){
        *own.entry((l.resource.clone(),l.purpose.clone())).or_insert(0)+=l.qty;
    }
    assert_eq!(o.stored.iter().map(|s|((s.resource.clone(),s.purpose.clone()),s.balance)).collect::<BTreeMap<_,_>>(),own);
    let mut house=0;
    if a.home.as_ref()==Some(&a.site){
        house=a.body.household.iter().flat_map(|h|g.ledger.held(h)).filter(|(_,l)|l.place.as_ref()==Some(&a.site)&&l.spendable&&l.good.is_some())
            .map(|(_,l)|l.qty).sum();
    }
    assert_eq!(o.household.iter().map(|x|x.1).sum::<i128>(),house);
    g.verify_memory(&c).unwrap();
}

// 权限表逐类核验：该记得的人名单合法，多写进任何一位无关者，整盘核验必须拒绝。
#[test]
fn every_kind_of_event_rejects_a_witness_without_standing(){
    let Stage{c,mut g,actor,peer,stranger}=stage();
    let (item,coin)=(c.products.name(Good(0)).to_owned(),c.products.name(Good(1)).to_owned());
    let recipe=c.recipes.keys().next().unwrap().clone();
    let deal=|peer:Option<&String>,deal|json!(Event::Exchange{peer:peer.cloned(),give:item.clone(),qty:1,want:coin.clone(),count:1,deal});
    let agreed=|action,issuer:&String|json!(Event::Agreement{action,item:item.clone(),issuer:issuer.clone(),witnessed:true,refund:None});
    let (a,p)=(actor.as_str(),peer.as_str());
    let fact=|v:Value|json!({"fact":v});
    let coded=|code:&str|json!({"code":code,"resource":item,"qty":1});
    let mut heating=coded("notice_heating");
    heating["heat"]=json!([g.minute-1,1]);
    let rows=[
        ("本人取放",fact(json!(Event::Goods(Use::Pick,item.clone(),1))),vec![a]),
        ("本人进食",fact(json!(Event::Goods(Use::Ingest,item.clone(),1))),vec![a]),
        ("本人试做失败",fact(json!(Event::Failed(recipe))),vec![a]),
        ("本人行走",fact(json!(Event::Move)),vec![a]),
        ("本人挂单",fact(deal(None,false)),vec![a]),
        ("私下还价",fact(deal(Some(&peer),false)),vec![a]),
        ("听到还价",fact(json!(Event::Heard{give:item.clone(),qty:1,want:coin.clone(),count:1})),vec![p]),
        ("成交两方",fact(deal(Some(&peer),true)),vec![a,p]),
        ("发布约定",fact(agreed(Change::PostAgreement,&actor)),vec![a]),
        ("承接约定",fact(agreed(Change::AcceptAgreement,&peer)),vec![a,p]),
        ("家中生火",coded("notice_firing"),vec![a,p]),
        ("家中取暖",heating,vec![a,p]),
        ("其他损耗",coded("notice_spoiled"),vec![a]),
    ];
    let everyone=[a,p,stranger.as_str()];
    let mut refused=0;
    for (label,body,allowed) in rows{
        let log=|g:&mut Game,who:&[&str]|{
            let now=g.minute;
            let audience:BTreeMap<_,_>=who.iter().map(|id|(id.to_string(),g.recall_mut(id).serial.stamp(now).sequence)).collect();
            let mut row=json!({"seq":0,"kind":"event","ok":true,"actor":a,"minute":now,"place":g.actors[a].site(),"audience":audience});
            row.as_object_mut().unwrap().extend(body.as_object().unwrap().clone());
            g.events.push(row);
            let checked=g.verify_memory(&c);
            g.events.pop();
            checked
        };
        assert_eq!(log(&mut g,&allowed),Ok(()),"{label}");
        for extra in everyone.iter().filter(|id|!allowed.contains(id)){
            let mut who=allowed.clone();
            who.push(extra);
            assert_eq!(log(&mut g,&who),Err("private event".to_owned()),"{label} 混入 {extra}");
            refused+=1;
        }
    }
    assert!(refused>=13);
}
