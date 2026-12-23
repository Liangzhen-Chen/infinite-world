//! 按实际条款逐日入账，在记忆过期前收齐结案记录。商队雇工与居民自发报价分列。
use super::*;
use crate::day0::Day0;
use std::path::Path;

#[test]
fn residents_vary_payment_and_deadlines(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let kind:BTreeMap<_,_>=day.initial.county["residents"].as_object().unwrap().iter()
        .map(|(id,row)|(id.clone(),row["settlement"].as_str().unwrap().to_owned())).collect();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    assert_eq!(g.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    let mut records=BTreeMap::new();
    let mut priced=BTreeSet::new();
    let mut walks=BTreeMap::<String,Vec<_>>::new();
    let mut meetings=BTreeMap::<String,Vec<_>>::new();
    for day in 1..=140{
        for _ in 0..c.day{
            g.advance(&c,g.minute+1,None).unwrap();
            for post in std::mem::take(&mut g.obligations.cash_posts){
                let r=g.obligations.live.get(&post.id).or_else(||g.obligations.history.iter().find(|r|r.id==post.id))
                    .expect("observed cash escrow missing from agreement book");
                assert_eq!(post.minute,r.created_at_minute,"cash escrow observation time {}",r.id);
                assert_eq!(post.minute,g.minute,"cash escrow observation delayed {}",r.id);
                let end_visible=g.local(&c,&r.issuer).offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.give==r.deliver.resource&&o.want==r.reward.resource);
                // 每笔均留现场记录，包含无差异的约；同分钟结案也须逐笔核对。
                println!("CASH POST {} at {} recent={} visible={} post_site={} end_visible={} end_site={}",
                    r.id,g.minute,post.recent,post.visible,post.site,end_visible,g.actors()[&r.issuer].site());
                assert!(post.recent||post.visible,"cash escrow without known price {} at {}",r.id,g.minute);
                assert!(priced.insert(r.id.clone()),"duplicate cash escrow observation {}",r.id);
            }
            for r in g.obligations.live.values(){
                let accepted=r.deadline_minute==Some(g.minute+r.duration);
                for who in std::iter::once(r.issuer.as_str()).chain(r.counterparty.as_deref()){
                    let actor=&g.actors()[who];
                    let activity=actor.activity().as_ref();
                    if accepted||g.minute==r.created_at_minute||activity.is_some_and(|a|a.started==g.minute)||g.minute+1==r.due(){
                        let body=actor.body_at(&c,g.minute);
                        let needs:Vec<_>=body.needs.iter().filter(|n|n.severity>0&&n.feel.is_some_and(|f|n.severity>=f))
                            .map(|n|(&n.id,n.severity)).collect();
                        meetings.entry(r.id.clone()).or_default().push(json!([g.minute,who,actor.site(),activity.map(|a|(&a.action,a.due)),actor.incapacity(&c),needs,actor.alarm_time()]));
                    }
                }
                let Some(worker)=r.counterparty.as_deref() else{continue};
                if r.remaining!=0{continue;}
                let a=&g.actors()[worker];
                if let Some(act)=a.activity().as_ref().filter(|act|act.started==g.minute){
                    if let Action::Walk{place,..}=&act.action{
                        let maker=&g.actors()[&r.issuer];
                        walks.entry(r.id.clone()).or_default().push(json!([g.minute,a.site(),place,maker.site(),maker.busy(),r.deadline_minute]));
                    }
                }
            }
        }
        for r in g.obligations.live.values().chain(&g.obligations.history){records.insert(r.id.clone(),r.clone());}
        if day==45||day==140{
            g.verify_invariants(&c).unwrap();
            println!("INVARIANTS day={day} verified");
        }
    }
    assert_eq!(records.len() as u64,g.obligations.next);
    assert_eq!(priced.len(),records.values().filter(|r|r.reward.account.is_some()&&
        c.items[&r.reward.resource].medium&&c.residents.contains_key(&r.issuer)).count(),"cash escrow observation coverage");
    let mut split=false;
    let mut cash=false;
    let mut deadlines=BTreeSet::new();
    let mut summary=BTreeMap::<String,[i64;4]>::new();
    let mut rows:Vec<_>=records.values().collect();
    rows.sort_by_key(|r|r.created_at_minute);
    let mut prior=BTreeMap::<_,&Agreement>::new();
    let mut duplicate=None;
    for r in rows{
        if r.status=="breached"{
            println!("BREACH {} {}",json!(r),json!(walks.get(&r.id)));
            for row in &meetings[&r.id]{println!("MEETING {} {}",r.id,row);}
        }
        let mode=if r.reward.account.is_none(){"split"}else if c.items[&r.reward.resource].medium{"cash"}else{"goods"};
        let group=kind.get(&r.issuer).map_or("visitor",String::as_str);
        let reason=if r.status=="cancelled"{
            if r.closed_at_minute==Some(r.expires_at_minute){"expired"}else{"early"}
        }else{r.status.as_str()};
        let totals=summary.entry(format!("{group}/{mode}/{reason}")).or_default();
        totals[0]+=1;
        if r.reward.account.is_some()&&matches!(r.status.as_str(),"cancelled"|"breached"){totals[1]+=r.reward.qty;}
        if !c.residents.contains_key(&r.issuer){continue;}
        deadlines.insert((r.expires_at_minute-r.created_at_minute,r.duration));
        split|=mode=="split"&&r.reward.qty*2!=r.deliver.qty;
        if mode=="cash"{assert!(priced.contains(&r.id),"unobserved cash escrow {}",r.id);}
        cash|=mode=="cash";
        let key=(&r.issuer,&r.place,&r.deliver.source,&r.deliver.resource);
        if let Some(old)=prior.insert(key,r){
            if old.status=="cancelled"&&old.closed_at_minute==Some(r.created_at_minute){
                totals[2]+=1;
                if old.deliver.qty==r.deliver.qty&&old.reward.resource==r.reward.resource&&old.reward.qty==r.reward.qty&&
                    old.reward.account.is_some()==r.reward.account.is_some()&&old.duration==r.duration{
                    totals[3]+=1;
                    duplicate.get_or_insert((&old.id,&r.id));
                }
            }
        }
    }
    println!("RESIDENT CASH observed={}",priced.len());
    println!("COMMISSIONS count/refundedUnits/immediate/identical {}",json!(summary));
    if let Some((key,path))=walks.iter().max_by_key(|(_,p)|p.len()){
        println!("RETURN {} {}",json!(records[key]),json!(path));
    }
    for (id,path) in &walks{
        let place=&records[id].place;
        // 连续三次从交接点冲向同一补给地，再折返时对方都已换位。
        assert!(!path.windows(6).any(|legs|[0,2,4].into_iter().all(|i|
            legs[i][1]==*place&&legs[i][2]==legs[0][2]&&legs[i+1][2]==*place&&
            legs[i][3]!=*place&&legs[i+1][3]==*place)),"missed rendezvous {id} {path:?}");
    }
    assert!(split&&cash&&deadlines.len()>1,"split={split} cash={cash} deadlines={deadlines:?}");
    assert!(records.values().all(|r|r.status!="breached"||r.share_due().is_none()||!walks.contains_key(&r.id)),
        "collected share missed its meeting");
    assert_eq!(duplicate,None,"unchanged contract reposted at its own expiry");
}

#[test]
fn direct_cash_post_records_unknown_price(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    assert_eq!(g.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    let (issuer,payment,want)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        if !a.able(&c)||a.away()||a.busy(){return None;}
        let view=g.local(&c,id);
        g.ledger.held(id).filter(|(k,l)|l.place.is_none()&&c.items[&l.resource].medium&&g.handover(&c,id,k,1).is_ok()).find_map(|(k,l)|{
            c.items.iter().find(|(good,item)|item.trade&&**good!=l.resource&&
                !a.recall.deals.iter().any(|d|d.item==**good&&d.currency==l.resource&&
                    g.minute-d.minute<c.parameters.history&&g.minute-d.minute<=c.parameters.stability)&&
                !view.offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.give==**good&&o.want==l.resource))
                .map(|(good,_)|(id.clone(),k.clone(),good.clone()))
        })
    }).expect("real resident with cash and no known price");
    let mut s=Selection::default();
    s.lot=Some((issuer.clone(),payment));
    s.targets.insert("want".into(),want);
    for (key,n) in [("qty",2),("reward",1),("minutes",1),("duration",1)]{s.numbers.insert(key.into(),n);}
    let facts=g.mutate_obligation(&c,&issuer,"obligation.post",&s).unwrap();
    let id=facts["id"].as_str().unwrap();
    let row=&g.obligations.live[id];
    assert!(row.reward.account.is_some()&&c.items[&row.reward.resource].medium);
    assert_eq!(g.obligations.cash_posts.len(),1);
    let post=&g.obligations.cash_posts[0];
    assert_eq!((&post.id,post.minute,&post.site),(&row.id,g.minute,g.actors()[&issuer].site()));
    assert_eq!((post.recent,post.visible),(false,false));
    println!("DIRECT CASH POST {} at {} recent={} visible={} post_site={}",post.id,post.minute,post.recent,post.visible,post.site);
    let other=Game::new(&c);
    assert!(other.obligations.cash_posts.is_empty(),"cash observations crossed games");
    let mut cancel=Selection::default();
    cancel.targets.insert("id".into(),id.into());
    g.mutate_obligation(&c,&issuer,"obligation.cancel",&cancel).unwrap();
    assert_eq!(g.obligations.history.back().unwrap().closed_at_minute,Some(g.minute));
    assert_eq!(g.obligations.cash_posts.len(),1,"same-minute close lost post observation");
    g.verify_invariants(&c).unwrap();
}
