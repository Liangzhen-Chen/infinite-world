//! 跨簇消息的验收。人、货、约都在真实县里动，期望值由规则另算，不取现有输出。
use super::*;
use crate::{day0::Day0,save::Blocks};
use std::panic::{catch_unwind,AssertUnwindSafe};

fn county()->County{County::take(&mut Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap()).unwrap()}
fn started(c:&County,seats:BTreeSet<String>)->Game{
    let mut g=Game::new(c);
    g.resident_start(c,seats).unwrap();
    g
}
fn everyone(c:&County)->BTreeSet<String>{c.residents.keys().cloned().collect()}
fn cluster(c:&County,place:&str)->crate::cluster::ClusterId{c.clusters.of(c.geo.by_name[place])}
fn load(c:&County,blocks:&Blocks)->Result<Game,String>{
    let mut g=Game::from_blocks(c,blocks).ok_or("decode")?;
    g.restore_indexes(c).map_err(str::to_owned)?;
    g.verify_invariants(c)?;
    if g.blocks(c).unwrap()!=*blocks{return Err("not canonical".into());}
    Ok(g)
}
// 整盘自洽，两种存法读回都不丢东西。返回读回的一份。
fn saved(c:&County,g:&Game)->Game{
    g.verify_invariants(c).unwrap();
    let text=serde_json::to_vec(g).unwrap();
    let mut plain:Game=serde_json::from_slice(&text).unwrap();
    plain.restore_indexes(c).unwrap();
    plain.verify_invariants(c).unwrap();
    assert!(serde_json::to_vec(&plain).unwrap()==text,"json");
    let blocks=g.blocks(c).unwrap();
    assert!(plain.blocks(c).unwrap()==blocks,"json against blocks");
    assert_eq!(blocks["mailbox"].is_empty(),g.mail.is_empty());
    assert!(["encounter","writings"].iter().all(|name|blocks[*name].is_empty()));
    load(c,&blocks).unwrap()
}
// 从此刻起，一份一直走，另一份头三分钟每分钟都存读一回，走到同一刻仍逐字节相同。
fn resumes(c:&County,g:&Game,to:i64){
    let (mut a,mut b)=(saved(c,g),saved(c,g));
    a.advance(c,to,None).unwrap();
    for at in (g.minute+1..to).take(3).chain([to]){
        b.advance(c,at,None).unwrap();
        b=load(c,&b.blocks(c).unwrap()).unwrap();
    }
    assert!(a.blocks(c).unwrap()==b.blocks(c).unwrap(),"resumed run differs");
}
fn letters(g:&Game)->Vec<&'static str>{
    g.mail.iter().map(|(_,m)|match m{
        Msg::Arrival{..}=>"arrival",Msg::EscrowUnlock{..}=>"unlock",Msg::CommissionDraw{..}=>"draw",Msg::PartyLost{..}=>"lost",
        Msg::EstateReassign{..}=>"estate",Msg::AgreementWake{..}=>"wake",Msg::RecallTermsNotify{..}=>"terms",Msg::AgreementCancel{..}=>"cancel",
    }).collect()
}
fn bag(g:&Game,id:&str)->Vec<(String,i128)>{g.ledger.in_hand(id).map(|(k,l)|(k.clone(),l.qty)).collect()}
fn walk_action(c:&County)->String{c.actions.keys().find(|k|c.primitive(k).is_some_and(|p|p["op"]=="walk")).unwrap().clone()}
// 有人动身后至少走 least 分钟才到的别簇地点。
fn trip(c:&County,g:&Game,least:i64,fit:impl Fn(&str,&str,i64,&Cell)->bool)->(String,String,i64,Cell){
    c.residents.keys().filter(|id|!bag(g,id).is_empty()).find_map(|id|{
        let (a,speed)=(&g.actors[id],g.perceive(c,id).speed);
        c.places.keys().filter(|p|cluster(c,p)!=cluster(c,a.site())).find_map(|p|{
            let (dt,landing)=c.walk(a.site(),a.pos(),p,g.minute,speed).ok()?;
            (dt>=least&&fit(id,p,dt,&landing)).then(||(id.clone(),p.clone(),dt,landing))
        })
    }).expect("a trip between clusters")
}

#[test]
fn cross_cluster_walk_arrival_conservation_and_midflight_save(){
    let c=county();
    let mut g=started(&c,everyone(&c));
    let totals=g.ledger.opening_totals(&c).unwrap();
    let (id,dest,dt,landing)=trip(&c,&g,4,|_,_,_,_|true);
    let (i,home,load)=(g.actors.id(&id),g.actors[&id].site().clone(),bag(&g,&id));
    let due=g.minute+dt;
    g.begin(&c,&id,Action::Walk{place:dest.clone(),landing:landing.clone()},due).unwrap();
    g.advance(&c,due-2,None).unwrap();
    assert!(g.mail.is_empty()&&!g.actors.is_afloat(i));
    resumes(&c,&g,due+1);
    // 提前一分钟出件，生效时刻即原定到达时刻。
    g.advance(&c,due-1,None).unwrap();
    let key=*g.mail.iter().next().unwrap().0;
    assert_eq!((letters(&g),key.effective_minute,key.origin_site),(vec!["arrival"],due,c.geo.by_name[&home]));
    assert!(g.actors.is_afloat(i)&&g.actors[i].site()==&home&&g.people_at(&home).chain(g.people_at(&dest)).all(|who|*who!=id));
    assert_eq!((bag(&g,&id),g.ledger.opening_totals(&c).unwrap()),(load.clone(),totals.clone()));
    resumes(&c,&g,due+c.parameters.tick);
    // 最后一分钟收不回来。要求停下的玩家走完这一分钟，到的仍是原定的地方。
    let mut halted=saved(&c,&g);
    assert!(halted.interrupt(&c,&id).unwrap().is_null()&&halted.actors.is_afloat(i));
    let stop=json!({"payload":"act","act":walk_action(&c),"targets":{"place":dest},"stop":true});
    let r=halted.act_as(&c,&[],&stop,Some(&id));
    assert_eq!((&r["result"],&r["advancedMinutes"]),(&json!("ok"),&json!(1)));
    assert_eq!((halted.actors[i].site(),halted.actors[i].on_road()),(&dest,None));
    g.advance(&c,due,None).unwrap();
    let a=&g.actors[i];
    let cell=c.arrive(&id,&dest,due).unwrap();
    assert_eq!((a.site(),a.on_road(),json!(a.pos())),(&dest,None,json!(cell)));
    assert!(g.mail.is_empty()&&!g.actors.is_afloat(i)&&g.people_at(&dest).any(|who|*who==id));
    assert_eq!((bag(&g,&id),g.ledger.opening_totals(&c).unwrap()),(load,totals.clone()));
    saved(&c,&g);

    // 中途停脚，停下的地方已在别的簇：再走一分钟才站定，不是原定的去处。
    let mut g=started(&c,everyone(&c));
    let at=std::cell::Cell::new(0);
    let halfway=|g:&Game,id:&str,p:&str,dt:i64,t:i64|c.interrupted_walk(id,g.actors[id].site(),g.actors[id].pos(),p,g.minute,g.minute+t,g.minute+dt).ok().flatten();
    let (id,dest,dt,landing)=trip(&c,&g,4,|id,p,dt,_|(1..dt-1).any(|t|{
        at.set(t);
        halfway(&g,id,p,dt,t).is_some_and(|(q,_)|cluster(&c,&q)!=cluster(&c,g.actors[id].site())&&cluster(&c,&q)!=cluster(&c,p))
    }));
    let (i,start,t,home)=(g.actors.id(&id),g.minute,at.get(),g.actors[&id].site().clone());
    let (stop_place,stop_cell)=halfway(&g,&id,&dest,dt,t).unwrap();
    g.begin(&c,&id,Action::Walk{place:dest.clone(),landing},start+dt).unwrap();
    g.advance(&c,start+t,None).unwrap();
    let mut midway=saved(&c,&g);
    midway.interrupt(&c,&id).unwrap();
    assert_eq!(midway.actors[i].site(),&home);
    midway.post_mail(&c);
    assert_eq!((letters(&midway),midway.actors.is_afloat(i)),(vec!["arrival"],true));
    resumes(&c,&midway,start+t+2);
    let stop=json!({"payload":"act","act":walk_action(&c),"targets":{"place":dest},"stop":true});
    let r=g.act_as(&c,&[],&stop,Some(&id));
    assert_eq!((&r["result"],&r["advancedMinutes"]),(&json!("ok"),&json!(1)),"{r}");
    midway.advance(&c,start+t+1,None).unwrap();
    for g in [&g,&midway]{
        assert_eq!((g.minute,g.actors[i].site(),json!(g.actors[i].pos()),g.actors[i].on_road()),(start+t+1,&stop_place,json!(stop_cell),None));
        assert_eq!(g.ledger.opening_totals(&c).unwrap(),totals);
        saved(&c,g);
    }

    // 一步就跨簇的细格步，不足一分钟也按一分钟走，途中存档不丢零头。
    let g=started(&c,everyone(&c));
    let (id,cell,far)=c.residents.keys().find_map(|id|{
        let v=g.perceive(&c,id);
        let pos=g.actors[id].pos();
        (0..24).flat_map(|n|[(n/4+1,0),(-n/4-1,0),(0,n/4+1),(0,-n/4-1)]).find_map(|(dx,dy)|{
            let cell=json!({"x":pos.x+dx,"y":pos.y+dy});
            let stride=WalkFraction::at_rate(None,v.speed).ok()?.cells_until_tick(c.parameters.metre);
            let (place,trail,_)=c.footpath(&v,pos,&cell,stride).ok()?;
            (cluster(&c,&place)!=cluster(&c,g.actors[id].site())&&(trail.len() as i64)*c.parameters.metre<v.speed).then(||(id.clone(),cell,place))
        })
    }).expect("a doorway between clusters");
    let mut g=g;
    let i=g.actors.id(&id);
    let r=g.act_as(&c,&[],&json!({"payload":"act","act":walk_action(&c),"cell":cell}),Some(&id));
    assert_eq!((&r["result"],&r["advancedMinutes"],&r["pathDone"]),(&json!("ok"),&json!(1),&json!(true)),"{r}");
    assert_eq!((g.actors[i].site(),json!(g.actors[i].pos())["x"].clone()),(&far,cell["x"].clone()));
    saved(&c,&g);
    let mut g=started(&c,everyone(&c));
    let part=WalkFraction{distance:c.parameters.metre,rate:2*c.parameters.metre};
    let land=g.actors[i].pos().clone();
    let now=g.minute;
    g.begin_route(&c,&id,Action::Walk{place:far.clone(),landing:land},now+1,vec![],Some(part)).unwrap();
    g.post_mail(&c);
    let mut back=saved(&c,&g);
    for g in [&mut g,&mut back]{
        g.advance(&c,now+1,None).unwrap();
        assert_eq!((g.actors[i].site(),json!(g.actors[i].walk_fraction)),(&far,json!(part)));
    }
    assert!(g.blocks(&c).unwrap()==back.blocks(&c).unwrap());
}

// 一份托管现钱的采集委托。采集点在发约地以外的簇，两位当事人此刻都在发约地。
struct Deal{c:County,g:Game,issuer:String,worker:String,home:String,point:String,cell:Cell,stock:String,method:String,good:String,coin:String,
    minutes:i64,key:String,money:i128,totals:Table<i128>}
impl Deal{
    // autonomous 为真时发约人是自己过日子的居民，否则在座的人全都听人安排。
    fn posted(autonomous:bool,open:i64)->Self{
        let c=county();
        let coin=crate::samples::order()["coin"].as_str().unwrap().to_owned();
        let probe=started(&c,everyone(&c));
        let (issuer,point,src)=c.residents.keys().find_map(|id|{
            probe.payment(id,&coin,1)?;
            probe.commission_sources(&c,&probe.perceive(&c,id)).into_iter().filter(|(point,_)|cluster(&c,point)!=cluster(&c,probe.actors[id].site())).find_map(|(point,goods)|{
                let src=c.sources[&point].iter().find(|s|s.unit==point&&!s.vessel&&!s.facility&&goods.contains(&s.product)&&s.qty.parse::<i128>().unwrap()>8)?.clone();
                Some((id.clone(),point,src))
            })
        }).unwrap();
        let mut g=started(&c,c.residents.keys().filter(|id|!autonomous||**id!=issuer).cloned().collect());
        let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&src.kind)).unwrap().0.clone();
        let (home,spot)=(g.actors[&issuer].site().clone(),g.actors[&issuer].pos().clone());
        let (worker,cell,minutes)=c.residents.iter().filter(|(id,_)|**id!=issuer).find_map(|(id,r)|{
            let (_,cell)=c.walk(&home,&spot,&point,g.minute,r.body.speed).ok()?;
            g.land(&c,id,point.clone(),cell.clone(),None);
            let minutes=(4..=c.parameters.work_limit).find(|&t|g.harvest(&c,id,&point,&src.stock,&method,t).is_ok_and(|l|l.qty>=2));
            g.land(&c,id,home.clone(),spot.clone(),None);
            Some((id.clone(),cell,minutes?))
        }).unwrap();
        let totals=g.ledger.opening_totals(&c).unwrap();
        let mut deal=Self{c,g,issuer,worker,home,point,cell,stock:src.stock,method,good:src.product,coin,minutes,key:String::new(),money:0,totals};
        deal.money=deal.money();
        let mut terms=Selection::default();
        terms.targets.extend([("source".into(),deal.point.clone()),("want".into(),deal.good.clone())]);
        terms.numbers.extend([("qty".into(),5),("reward".into(),1),("minutes".into(),open),("duration".into(),deal.c.day/2)]);
        terms.lot=Some((deal.issuer.clone(),deal.g.payment(&deal.issuer,&deal.coin,1).unwrap()));
        let who=deal.issuer.clone();
        deal.key=deal.act(&who,"obligation.post",terms)["id"].as_str().unwrap().to_owned();
        deal.check(false);
        deal
    }
    // 同一局面另走一条路。
    fn fork(&self)->Self{
        Self{c:county(),g:saved(&self.c,&self.g),issuer:self.issuer.clone(),worker:self.worker.clone(),home:self.home.clone(),point:self.point.clone(),cell:self.cell.clone(),
            stock:self.stock.clone(),method:self.method.clone(),good:self.good.clone(),coin:self.coin.clone(),minutes:self.minutes,key:self.key.clone(),money:self.money,totals:self.totals.clone()}
    }
    fn act(&mut self,who:&str,op:&str,s:Selection)->Value{
        let r=self.g.mutate_obligation(&self.c,who,op,&s).unwrap();
        self.g.post_mail(&self.c);
        r
    }
    fn on_deal(&self)->Selection{let mut s=Selection::default();s.targets.insert("id".into(),self.key.clone());s}
    fn accept(&mut self){let who=self.worker.clone();let s=self.on_deal();self.act(&who,"obligation.accept",s);}
    // 从容走过去，与任何人出门同一条路。
    fn go(&mut self,who:&str,place:&str){
        let a=&self.g.actors[who];
        let (dt,landing)=self.c.walk(a.site(),a.pos(),place,self.g.minute,self.g.perceive(&self.c,who).speed).unwrap();
        let end=self.g.minute+dt.max(1);
        self.g.begin(&self.c,who,Action::Walk{place:place.into(),landing},end).unwrap();
        self.g.advance(&self.c,end,None).unwrap();
        assert_eq!(self.g.actors[who].site(),place);
    }
    fn next(&mut self){let at=self.g.minute+1;self.g.advance(&self.c,at,None).unwrap();}
    fn money(&self)->i128{self.g.ledger.carried(&self.issuer).filter(|l|l.resource==self.coin&&l.spendable).map(|l|l.qty).sum()}
    fn row(&self)->&Agreement{self.g.obligations.any(&self.key).unwrap()}
    fn copy(&self,who:&str)->Option<&Agreement>{self.g.actors[who].recall.contracts.get(&self.key)}
    // 货币与各物总账不变，押着的钱不算可花。
    fn check(&self,released:bool)->Game{
        assert_eq!(self.money(),self.money-i128::from(!released));
        assert_eq!(self.g.ledger.opening_totals(&self.c).unwrap(),self.totals);
        saved(&self.c,&self.g)
    }
}

#[test]
fn remote_issuer_agreement_expiry_unlocks_escrow_via_m_plus_1(){
    let open=county().day/2;
    let mut d=Deal::posted(false,open);
    let (issuer,point)=(d.issuer.clone(),d.point.clone());
    let end=d.row().expires_at_minute;
    d.go(&issuer,&point);
    assert!(d.g.minute<end-1&&d.copy(&issuer)==Some(d.row()));
    let seen=|g:&Game|g.personal_agreements(&issuer).map(|r|r.status.clone()).collect::<Vec<_>>();
    d.g.advance(&d.c,end-1,None).unwrap();
    d.check(false);
    d.next();
    // 约在当地到期了结，人还没得到消息，钱也还押着。
    assert_eq!((d.g.minute,d.row().status.as_str(),d.row().expired_refund().is_some(),letters(&d.g)),(end,"cancelled",true,vec!["unlock","terms"]));
    assert_eq!(seen(&d.g),["open"]);
    d.check(false);
    resumes(&d.c,&d.g,end+d.c.parameters.tick);
    // 少了开锁的信，盘面就对不上。
    let mut lost=saved(&d.c,&d.g);
    lost.mail.take_due(end+1).for_each(drop);
    assert!(lost.verify_invariants(&d.c).is_err());
    d.next();
    assert!(d.g.mail.is_empty()&&d.copy(&issuer).is_none());
    assert_eq!(seen(&d.g),["cancelled"]);
    d.check(true);
    let told=d.g.events.iter().rev().find(|e|e["fact"]["Agreement"]["action"]=="expireAgreement").unwrap();
    assert_eq!((&told["minute"],&told["fact"]["Agreement"]["refund"]),(&json!(end+1),&json!([d.coin,1])));
    // 发约人就在当地时，到期当刻便退回。
    let mut near=Deal::posted(false,open);
    near.g.advance(&near.c,end,None).unwrap();
    assert!(near.g.mail.is_empty()&&near.row().expired_refund().is_some());
    near.check(true);
}

#[test]
fn cross_cluster_commission_draw_reconciles_without_direct_write(){
    let day=county().day;
    let mut d=Deal::posted(false,day);
    d.accept();
    let (issuer,worker,point,home)=(d.issuer.clone(),d.worker.clone(),d.point.clone(),d.home.clone());
    d.go(&worker,&point);
    assert!(d.copy(&worker)==Some(d.row())&&d.copy(&issuer).is_none());
    let field=|d:&Deal|d.g.ledger.reserves()[&d.point][&d.stock];
    let goods=|d:&Deal|d.g.ledger.held(&worker).filter(|(_,l)|l.resource==d.good).map(|(_,l)|l.qty).sum::<i128>();
    let (had,held)=(field(&d),goods(&d));
    let dig=|d:&mut Deal|{
        let end=d.g.minute+d.minutes;
        let work=Action::Work{point:d.point.clone(),stock:d.stock.clone(),method:d.method.clone(),asked:2};
        d.g.begin_commission(&d.c,&worker,work,end,&d.key).unwrap();
        d.g.advance(&d.c,end,None).unwrap();
    };
    dig(&mut d);
    // 交工只记在手里的副本上，当地的约下一分钟才扣。
    assert_eq!((d.copy(&worker).unwrap().remaining,d.row().remaining,letters(&d.g)),(3,5,vec!["draw"]));
    d.check(false);
    resumes(&d.c,&d.g,d.g.minute+3);
    let mut lost=saved(&d.c,&d.g);
    lost.mail.take_due(i64::MAX-1).for_each(drop);
    assert!(lost.verify_invariants(&d.c).unwrap_err().contains("agreement copy"));
    d.next();
    assert_eq!((d.copy(&worker).unwrap().remaining,d.row().remaining,d.g.mail.is_empty()),(3,3,true));
    d.check(false);
    // 剩三件时一次要采四件，手里的副本就拒了，不必问当地。
    assert!(d.g.check_commission(&d.c,&d.key,&worker,&point,&d.stock,4).is_err());
    assert!(d.g.check_commission(&d.c,&d.key,&worker,&point,&d.stock,3).is_ok());
    // 发约人也出了门。当地扣下一份，再捎信给他，又过一分钟才知道。
    d.go(&issuer,&point);
    dig(&mut d);
    d.next();
    assert_eq!((d.row().remaining,d.copy(&issuer).unwrap().remaining,letters(&d.g)),(1,3,vec!["terms"]));
    d.check(false);
    d.next();
    assert_eq!((d.copy(&issuer).unwrap().remaining,d.g.mail.is_empty()),(1,true));
    assert_eq!((had-field(&d),goods(&d)-held),(4,4));
    // 回到当地就以当地的约为准，不留副本。
    d.go(&worker,&home);
    assert!(d.copy(&worker).is_none()&&d.g.personal_agreements(&worker).any(|r|r.id==d.key&&r.remaining==1));
    d.check(false);
}

#[test]
fn cross_cluster_recall_terms_notify_cancel_and_remote_wake_m_plus_1(){
    let day=county().day;
    // 听人安排的与自己过日子的，走的是同一条路。
    for autonomous in [false,true]{
        let mut d=Deal::posted(autonomous,day);
        // 发约人正在出门的最后一分钟，约被人接下：手里带走的还是旧条款，存读之后仍是，下一分钟才知道。
        let mut leaving=d.fork();
        let (who,speed)=(leaving.g.actors.id(&d.issuer),leaving.g.perceive(&d.c,&d.issuer).speed);
        leaving.g.cancel_wake(who);
        let (dt,landing)=d.c.walk(&d.home,leaving.g.actors[who].pos(),&d.point,leaving.g.minute,speed).unwrap();
        let (walk,end)=(Action::Walk{place:d.point.clone(),landing},leaving.g.minute+dt);
        leaving.g.begin(&d.c,&d.issuer,walk,end).unwrap();
        leaving.g.advance(&d.c,end-1,None).unwrap();
        leaving.accept();
        assert_eq!((leaving.g.actors.is_afloat(who),leaving.copy(&d.issuer).unwrap().status.as_str(),leaving.row().status.as_str()),(true,"open","active"));
        leaving.check(false);
        leaving.g.minute+=1;
        leaving.g.deliver_mail(&d.c,None,&mut None).unwrap();
        assert!(leaving.copy(&d.issuer)==Some(leaving.row())&&!leaving.g.actors.is_afloat(who));
        let (issuer,worker)=(d.issuer.clone(),d.worker.clone());
        let i=d.g.actors.id(&issuer);
        if autonomous{d.g.cancel_wake(i);}
        let (point,cell)=(d.point.clone(),d.cell.clone());
        d.g.land(&d.c,&issuer,point,cell,None);
        assert!(d.copy(&issuer)==Some(d.row()));
        let start=d.g.minute;

        // 远端撤约。话还在路上时约仍开着，回执照实说。
        let mut withdrawn=d.fork();
        let s=withdrawn.on_deal();
        assert_eq!(withdrawn.act(&issuer,"obligation.cancel",s)["status"],"open");
        assert_eq!((withdrawn.row().status.as_str(),letters(&withdrawn.g)),("open",vec!["cancel"]));
        // 撤约赶在前面被人接下，便落了空。发约人从接约的知会得知。
        let mut beaten=saved(&d.c,&withdrawn.g);
        beaten.mutate_obligation(&d.c,&worker,"obligation.accept",&d.on_deal()).unwrap();
        beaten.post_mail(&d.c);
        assert_eq!(beaten.mail.iter().filter(|(_,m)|matches!(m,Msg::AgreementCancel{..})).count(),1);
        beaten.minute+=1;
        beaten.deliver_mail(&d.c,None,&mut None).unwrap();
        assert!(beaten.mail.is_empty());
        let row=beaten.obligations.any(&d.key).unwrap();
        assert_eq!((row.status.as_str(),row.counterparty.as_deref()),("active",Some(worker.as_str())));
        assert!(beaten.actors[i].recall.contracts.get(&d.key)==Some(row));
        assert!(beaten.ledger.held(&issuer).any(|(_,l)|l.purpose==d.c.parameters.escrow&&!l.spendable));
        beaten.verify_invariants(&d.c).unwrap();
        // 没人接下：一分钟后当地了结，再一分钟开锁并知会。
        withdrawn.check(false);
        withdrawn.g.minute+=1;
        withdrawn.g.deliver_mail(&d.c,None,&mut None).unwrap();
        assert_eq!((withdrawn.row().status.as_str(),letters(&withdrawn.g)),("cancelled",vec!["unlock","terms"]));
        assert_eq!(withdrawn.copy(&issuer).unwrap().status,"open");
        withdrawn.check(false);
        withdrawn.g.minute+=1;
        withdrawn.g.deliver_mail(&d.c,None,&mut None).unwrap();
        assert!(withdrawn.g.mail.is_empty()&&withdrawn.copy(&issuer).is_none());
        withdrawn.check(true);

        // 接约当刻，远端的发约人既没醒也不知情。
        d.accept();
        assert_eq!(letters(&d.g),["wake","terms"]);
        assert_eq!((d.copy(&issuer).unwrap().status.as_str(),d.g.actors[i].wake),("open",None));
        d.check(false);
        d.g.minute+=1;
        d.g.deliver_mail(&d.c,None,&mut None).unwrap();
        assert!(d.copy(&issuer)==Some(d.row())&&d.row().status=="active"&&d.g.mail.is_empty());
        assert_eq!(d.g.actors[i].wake,autonomous.then_some(start+1));
        let stamps=d.g.events.iter().filter(|e|e["fact"]["Agreement"]["action"]=="acceptAgreement")
            .map(|e|(e["minute"].as_i64().unwrap(),e["audience"].as_object().unwrap().keys().cloned().collect::<Vec<_>>())).collect::<Vec<_>>();
        let mut want=vec![(start,vec![worker.clone()])];
        if !autonomous{want.push((start+1,vec![issuer.clone()]));}
        assert_eq!(stamps,want);
        d.check(false);
    }
}

#[test]
fn cross_cluster_party_lost_and_estate_reassign_conservation(){
    let day=county().day;
    // 发约人死在外头，承约人在当地；或反过来。
    for issuer_dies in [true,false]{
        let mut d=Deal::posted(false,day);
        d.accept();
        let (dying,other)=if issuer_dies{(d.issuer.clone(),d.worker.clone())}else{(d.worker.clone(),d.issuer.clone())};
        // 临行前在当地放下一件东西。
        let leg=Leg{from:Source::Field(d.point.clone(),d.stock.clone()),resource:d.good.clone(),qty:1,to:Some((dying.clone(),Some(d.home.clone())))};
        d.g.post(&d.c,&[leg]).unwrap();
        let (point,home)=(d.point.clone(),d.home.clone());
        d.go(&dying,&point);
        let (now,i)=(d.g.minute,d.g.actors.id(&dying));
        let left=|g:&Game,owner:&str,place:&str|g.ledger.within(owner,place).filter(|(_,l)|l.place.is_some()).map(|(_,l)|l.qty).sum::<i128>();
        let owned=|g:&Game,owner:&str|g.ledger.held(owner).map(|(_,l)|l.qty).sum::<i128>();
        let all=owned(&d.g,&dying);
        assert_eq!(left(&d.g,&dying,&home),1);
        d.g.terminate(&d.c,&dying).unwrap();
        d.g.post_mail(&d.c);
        let corpse=format!("{dying}@{now}");
        // 身边的当场归入遗产户，当地的一件与当地的约都等报丧。
        assert_eq!((letters(&d.g),d.row().status.as_str()),(vec!["lost","estate"],"active"));
        assert_eq!((left(&d.g,&dying,&home),owned(&d.g,&corpse),owned(&d.g,&dying)),(1,all-1,1));
        assert!(d.g.actors[i].recall.contracts.is_empty());
        assert!(d.g.ledger.held(&corpse).all(|(_,l)|l.spendable));
        assert_eq!(d.g.ledger.opening_totals(&d.c).unwrap(),d.totals);
        saved(&d.c,&d.g);
        resumes(&d.c,&d.g,now+3);
        // 任一封信丢了，盘面都对不上。
        for keep in ["lost","estate"]{
            let mut g=saved(&d.c,&d.g);
            let mail=std::mem::take(&mut g.mail);
            for ((key,_),name) in mail.iter().zip(letters(&d.g)){if name==keep{
                let msg=serde_json::from_value(json!(d.g.mail.iter().find(|r|r.0==key).unwrap().1)).unwrap();
                g.mail.put(*key,msg);
            }}
            assert!(g.verify_invariants(&d.c).is_err(),"kept only {keep}");
        }
        d.next();
        assert!(d.g.mail.is_empty()&&d.row().status=="cancelled");
        assert_eq!((owned(&d.g,&dying),owned(&d.g,&corpse),left(&d.g,&corpse,&home)),(0,all,1));
        assert!(d.g.personal_agreements(&other).any(|r|r.id==d.key&&r.status=="cancelled"));
        // 承约人死了，当地的发约人拿回押金。发约人死了，押金在他身死处开锁，已并入遗物。
        if !issuer_dies{assert_eq!(d.money(),d.money);}
        assert_eq!(d.g.ledger.opening_totals(&d.c).unwrap(),d.totals);
        saved(&d.c,&d.g);
    }
}

#[test]
fn outbox_rejects_same_minute_message_and_mailbox_corrupt_rejected(){
    let c=county();
    let mut g=started(&c,everyone(&c));
    let site=g.actors[Person(0)].location;
    for late in [0,1]{
        let now=g.minute;
        let why=catch_unwind(AssertUnwindSafe(||g.send(site,now-late,Msg::AgreementWake{who:Person(0)}))).unwrap_err();
        assert!(why.downcast_ref::<String>().unwrap().contains("within the same minute"));
    }
    let (id,dest,dt,landing)=trip(&c,&g,3,|_,_,_,_|true);
    let i=g.actors.id(&id);
    let due=g.minute+dt;
    g.begin(&c,&id,Action::Walk{place:dest.clone(),landing},due).unwrap();
    g.advance(&c,due-1,None).unwrap();
    let good=g.blocks(&c).unwrap();
    assert!(!good["mailbox"].is_empty());
    load(&c,&good).unwrap();
    // 删一截、多一截、整块换空，都读不进来。改动一个字节不会被当成原样，也不会让读档崩掉，内容真伪另由整档摘要把关。
    let refuse=|why:&str,bytes:Vec<u8>|{
        let mut bad=good.clone();
        bad.insert("mailbox".into(),bytes);
        assert!(load(&c,&bad).is_err(),"{why}");
    };
    refuse("empty",vec![]);
    let mail=&good["mailbox"];
    for k in (0..mail.len()).step_by((mail.len()/40).max(1)){
        let mut bad=good.clone();
        bad.get_mut("mailbox").unwrap()[k]^=1;
        if let Ok(g)=load(&c,&bad){assert!(g.blocks(&c).unwrap()!=good,"byte {k}");}
        refuse(&format!("cut {k}"),mail[..k].to_vec());
    }
    refuse("longer",[mail.as_slice(),&[0]].concat());
    // 写法合规、内容作假的信，由整盘核验拒绝。
    let state=json!(g);
    let forge=|why:&str,edit:&dyn Fn(&mut Value)|{
        let mut bad=state.clone();
        edit(&mut bad["mail"]);
        let read=serde_json::from_value::<Game>(bad).map_err(|e|e.to_string()).and_then(|mut g|{
            g.restore_indexes(&c).map_err(str::to_owned)?;
            g.verify_invariants(&c)
        });
        assert!(read.is_err(),"{why}");
    };
    let seq=state["mail"][0][0]["origin_seq"].as_u64().unwrap();
    let extra=|n:u64,at:i64,msg:Value|json!([{"effective_minute":at,"origin_site":site.0,"origin_seq":n},msg]);
    forge("no letter",&|m|*m=json!([]));
    forge("early",&|m|m[0][0]["effective_minute"]=json!(due-1));
    forge("late",&|m|m[0][0]["effective_minute"]=json!(due+1));
    forge("unissued number",&|m|m[0][0]["origin_seq"]=json!(seq+1));
    forge("another place",&|m|m[0][1]["Arrival"]["site"]=json!(g.actors[i].location.0));
    forge("someone at home",&|m|m[0][1]["Arrival"]["who"]=json!((0..g.actors.len()).find(|&k|k!=i.0).unwrap()));
    forge("nobody",&|m|m[0][1]["Arrival"]["who"]=json!(g.actors.len()));
    forge("twice",&|m|{let row=m[0].clone();m.as_array_mut().unwrap().push(row);});
    // 序号与人都真，信却无中生有。
    let mut spent=saved(&c,&g);
    let n=spent.ledger.ids_mut().msg(site).unwrap();
    let state=json!(spent);
    for (why,msg) in [("unlock",json!({"EscrowUnlock":{"agreement":"a_0_1","issuer":0,"reward":{"resource":"x","qty":1,"account":"k","purpose":"p"}}})),
        ("draw",json!({"CommissionDraw":{"agreement":"a_0_1","n":1}})),("lost",json!({"PartyLost":{"agreement":"a_0_1","who":0}})),
        ("estate",json!({"EstateReassign":{"owner":0,"corpse":"nobody","site":site.0}})),("cancel",json!({"AgreementCancel":{"agreement":"a_0_1"}}))]{
        let mut bad=state.clone();
        let rows=bad["mail"].as_array_mut().unwrap();
        rows.push(extra(n,due,msg));
        rows.sort_by_key(|r|(r[0]["origin_site"].as_u64(),r[0]["origin_seq"].as_u64()));
        let mut forged:Game=serde_json::from_value(bad).unwrap();
        forged.restore_indexes(&c).unwrap();
        assert!(forged.verify_invariants(&c).unwrap_err().contains("message")||why=="unlock","{why}");
    }
}
