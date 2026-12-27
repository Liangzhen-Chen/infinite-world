//! 从真实开局按日推进，只取实际成交和当事人。未接招约没有第二人，不能给它推定户别。
use super::*;
use crate::{day0::Day0,body::UNIT};
use std::path::Path;

#[derive(Default,Serialize)]
struct Income{
    accepted:usize,fulfilled:usize,breached:usize,active:usize,
    paid:BTreeSet<String>,gross:i64,retained:i64,
}
impl Income{
    fn record(&mut self,r:&Agreement,id:&str){
        self.accepted+=1;
        match r.status.as_str(){
            "fulfilled"=>{
                self.fulfilled+=1;
                self.paid.insert(id.to_owned());
                self.gross+=r.deliver.qty;
                self.retained+=r.reward.qty;
            }
            "breached"=>self.breached+=1,
            "active"=>self.active+=1,
            _=>panic!("unexpected contracted state {}",r.status),
        }
    }
}

// 关闭时会撤销剩余额度，因此只认活动期间确实耗尽的来源约。逐分钟旁观真实调度，
// 不给居民安排动作，也不把仅仅走到供给点当成已喝水。
#[derive(Default)]
struct ReturnTrip{
    segments:usize,
    intake_due:Option<i64>,
    drank:Option<i64>,
    returned:Option<i64>,
    outbound:Option<(String,i64)>,
    empty_return:Option<(String,i64)>,
}

impl ReturnTrip{
    fn watch(&mut self,c:&County,g:&Game,r:&Agreement,worker:&str){
        let a=&g.actors()[worker];
        let now=g.minute;
        if self.intake_due==Some(now)&&a.body.meals.iter().any(|m|m.at==now&&m.liters>0){
            self.drank=Some(now);
        }
        let Some(act)=a.activity().as_ref().filter(|act|act.started==now) else{return};
        if matches!(act.action,Action::Walk{..}){
            self.segments+=1;
            // 采满后返场，允许途中与等候时各往返一次补给点，另留一次改道。
            assert!(self.segments<=6,"{} {worker} {} segments after collection at {now}",r.id,self.segments);
        }
        match &act.action{
            Action::Ingest{from:Source::Field(..),resource,..} if a.site()!=&r.place&&c.products.needs_vessel(resource)=>{
                self.intake_due=Some(act.due);
            }
            Action::Walk{place,..} if place==&r.place=>{
                if self.drank.is_some(){self.returned=Some(now);}
                if self.outbound.take().is_some_and(|(dest,at)|dest==*a.site()&&at==now){
                    self.empty_return=Some((a.site().clone(),act.due));
                }
            }
            Action::Walk{place,..} if a.site()==&r.place=>{
                // 离场后到点立即折返，再一到交割地立刻原路出发，构成无间隔空转。
                assert!(!self.empty_return.take().is_some_and(|(dest,at)|dest==*place&&at==now),
                    "{} {worker} empty round trip to {place} at {now}",r.id);
                self.outbound=Some((place.clone(),act.due));
            }
            _=>{}
        }
    }
}

#[test]
fn actual_recalled_sources_and_completed_deliveries(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let kind:BTreeMap<_,_>=day.initial.county["residents"].as_object().unwrap().iter()
        .map(|(id,row)|(id.clone(),row["settlement"].as_str().unwrap().to_owned()))
        .chain(day.initial.county["visitors"].as_object().unwrap().keys().map(|id|(id.clone(),"external".to_owned()))).collect();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    assert_eq!(g.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    // 与开局生长表和 45 日缺盐观测共用成熟条件，年龄只用于事后分组。
    let children:BTreeSet<_>=c.residents.iter().filter_map(|(id,r)|{
        let grown=c.growth.rates(r.body.profile,c.at,None,c.scale,|_,_,_,_,_|{}).unwrap().2;
        grown.is_none().then(||id.clone())
    }).collect();
    let mut days=[[0usize;2];3];
    let mut rows=BTreeMap::new();
    let mut heard=0;
    let mut returns=BTreeMap::<String,ReturnTrip>::new();
    let mut journeys=BTreeMap::<String,usize>::new();
    // 仅在原断言失败时列出实际路段，不给决策输入加字段。
    let mut routes=BTreeMap::<String,Vec<Value>>::new();
    for d in 1..=140{
        for _ in 0..c.day{
            g.advance(&c,g.minute+1,None).unwrap();
            for r in g.obligations.live(){
                if let Some(worker)=r.counterparty.as_deref(){
                    if g.actors()[worker].activity().as_ref().is_some_and(|a|a.started==g.minute&&matches!(a.action,Action::Walk{..})){
                        // 取货及交割两段，另容许途中往返三次取得给养。
                        let steps=journeys.entry(r.id.clone()).or_default();
                        *steps+=1;
                        let actor=&g.actors()[worker];
                        let route=routes.entry(r.id.clone()).or_default();
                        if let Some(activity)=actor.activity(){
                            if let Action::Walk{place,..}=&activity.action{
                                let body=actor.body_at(&c,g.minute);
                                let needs=body.needs.iter().map(|n|(&n.id,n.severity)).collect::<Vec<_>>();
                                let lots=g.ledger().in_hand(worker).map(|(key,l)|
                                    (key,l.qty.to_string(),l.spendable)).collect::<Vec<_>>();
                                let listings=g.posted(g.actors().id(worker)).map(|o|(&o.id,&o.from)).collect::<Vec<_>>();
                                route.push(json!({"minute":g.minute,"from":actor.site(),"to":place,"due":activity.due,
                                    "lots":lots,"listings":listings,"item":r.deliver.resource,
                                    "remaining":r.remaining,"deliver":r.place,"deadline":r.deadline_minute,
                                    "mass":g.ledger().mass(&c,worker).to_string(),"needs":needs}));
                            }
                        }
                        if *steps>8{eprintln!("FULFILL-ROUTE {} {worker} {}",r.id,json!(route));}
                        assert!(*steps<=8,"{} {worker} {steps} walk segments",r.id);
                    }
                }
                if r.remaining!=0||r.deliver.source.is_none(){continue;}
                if let Some(worker)=r.counterparty.as_deref(){
                    returns.entry(r.id.clone()).or_default().watch(&c,&g,r,worker);
                }
            }
        }
        for r in g.obligations.live().chain(&g.obligations.history){rows.insert(r.id.clone(),r.clone());}
        if d<=45{
            let cash=|owner:&str|g.ledger().held(owner).any(|(_,l)|l.qty>0&&c.items.get(&l.resource).is_some_and(|i|i.medium));
            for id in c.residents.keys(){
                let a=&g.actors()[id];
                let child=children.contains(id);
                let lacking=!a.lost&&a.body_at(&c,g.minute).needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity>=UNIT/2;
                days[usize::from(child)][usize::from(lacking)]+=1;
                if child&&!a.lost&&(cash(id)||a.body.household.iter().any(|h|cash(h))||a.family.iter().any(|&i|{
                    let other=&g.actors()[i];
                    !other.lost&&a.shares_household(other)&&cash(g.actors().name(i))
                })){
                    days[2][usize::from(lacking)]+=1;
                }
            }
        }
        for id in c.residents.keys(){
            let a=&g.actors()[id];
            if a.lost{continue;}
            for f in &a.recall.stock{
                let (place,src)=c.geo.source(f.key);
                let site=c.geo.by_name[place];
                if !f.time.fresh(&c.parameters,g.minute)||a.known.contains(place)||a.location()==site||
                    a.observations.iter().any(|o|o.site==site){continue;}
                let v=g.perceive(&c,id);
                if !g.grantable(&c,id,place,&src.product)||f.value<=0||!c.items[&src.product].trade{continue;}
                if heard==0{println!("RECALLED {}",json!([g.minute,id,place,f.value,f.time,v.known.contains(&site)]));}
                assert!(v.known.contains(&site),"{id} remembers {place} at {}",g.minute);
                assert!(g.commission_sources(&c,&v).get(place).is_some_and(|goods|goods.contains(&src.product)));
                heard+=1;
            }
        }
    }
    g.verify_invariants(&c).unwrap();
    let alive=c.residents.keys().filter(|id|!g.actors()[id.as_str()].lost).count();
    println!("NUTRITION {}",json!({"alive":alive,"adults":days[0],"children":days[1],"funded":days[2],"recalled":heard}));
    assert!(heard>0);
    let mut groups=BTreeMap::<String,Income>::new();
    let mut status=BTreeMap::new();
    let mut issuers=BTreeSet::new();
    let mut places=BTreeMap::new();
    let mut outside=Income::default();
    let (mut closed,mut overdue,mut drank)=(0,0,0);
    for r in rows.values(){
        *status.entry(&r.status).or_insert(0)+=1;
        issuers.insert(&r.issuer);
        *places.entry(&r.place).or_insert(0)+=1;

        let Some(id)=r.counterparty.as_deref() else{continue};
        let same=g.actors()[&r.issuer].shares_household(&g.actors()[id]);
        let key=format!("{}/{}/{}",if same{"same"}else{"outside"},kind[&r.issuer],kind[id]);
        groups.entry(key).or_default().record(r,id);
        assert!(!same,"resident accepted own household contract {}",r.id);
        outside.record(r,id);
        if let Some(trip)=returns.get(&r.id){
            if matches!(r.status.as_str(),"fulfilled"|"breached"){closed+=1;}
            if r.status=="breached"{overdue+=1;}
            if r.status=="fulfilled"&&trip.returned.is_some(){
                if drank==0{println!("DRANK-RETURNED {}",json!([r.id,id,trip.drank,trip.returned,r.closed_at_minute]));}
                drank+=1;
            }
        }
    }
    let hired=rows.values().filter(|r|c.visitors.contains_key(&r.issuer)&&r.status=="fulfilled").count();
    let freight=rows.values().filter(|r|c.visitors.contains_key(&r.issuer)&&r.status=="fulfilled"&&!c.items[&r.reward.resource].medium).count();
    println!("CARAVAN-HIRE fulfilled={hired} inKind={freight} peakWalks={}",journeys.values().max().unwrap());
    assert!(freight>0&&freight<hired);
    assert!(hired>0);
    assert_eq!(rows.len() as u64,g.obligation_next());
    assert!(outside.fulfilled>0);
    println!("COLLECTED {}",json!({"closed":closed,"overdue":overdue,"drankReturnedFulfilled":drank}));
    // 分母只含采满且已履约或逾期的跨户约。未到期的在途货不能稀释逾期率。
    assert!(closed>0&&20*overdue<closed,"fully harvested overdue {overdue}/{closed}");
    assert!(drank>0,"no actual drink followed by return and handover");
    println!("DELIVERIES {}",json!({"posts":rows.len(),"issuers":issuers.len(),"status":status,"groups":groups,"outside":outside,"places":places}));
}
