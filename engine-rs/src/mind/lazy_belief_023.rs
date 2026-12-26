//! K5 反证：生产端只记实际求值；旧公式仅在对拍样本运行。
use super::*;
use crate::{day0::Day0,data::{Fit,Unmeasured}};
use serde_json::{Value,json};
use std::{cell::Cell,path::Path};

const NAMES:[&str;6]=["household","daily","filled","craft","harvest","unavailable"];
#[derive(Clone,Copy,Default)]
struct Counts{projections:usize,evaluated:[usize;6]}
thread_local!{static COUNTS:Cell<Option<Counts>>=const{Cell::new(None)};}
pub(super) struct Builds{values:[Cell<usize>;6],counted:bool}
impl Builds{
    pub(super) fn new()->Self{
        let counted=COUNTS.get().is_some();
        if counted{let mut n=COUNTS.get().unwrap();n.projections+=1;COUNTS.set(Some(n));}
        Self{values:Default::default(),counted}
    }
    pub(super) fn built(&self,index:usize){
        let n=self.values[index].get()+1;
        self.values[index].set(n);
        assert_eq!(n,1,"recomputed {} in one Belief",NAMES[index]);
        if self.counted{let mut n=COUNTS.get().unwrap();n.evaluated[index]+=1;COUNTS.set(Some(n));}
    }
    fn values(&self)->[usize;6]{std::array::from_fn(|i|self.values[i].get())}
}

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    County::take(&mut day).unwrap()
}
fn source_fixture(c:&County)->(Game,String){
    let mut g=Game::new(c);
    g.resident_start(c,c.residents.keys().cloned().collect()).unwrap();
    let (id,owner,key,ground,point)=c.residents.keys().filter(|id|g.actors()[*id].able(c)).find_map(|id|{
        let v=g.local_goods(c,id);
        v.lots.iter().find_map(|(key,l)|{
            if l.qty<=0{return None;}
            let (point,_)=c.sources.iter().find(|(_,rows)|rows.iter().any(|s|s.vessel&&s.qty.parse::<i128>().unwrap()>0&&
                vessel::holds(&c.items[&l.resource],&s.product)>0&&
                c.products.nourishing[&v.body.species][c.products.id[&s.product].0]))?;
            Some((id.clone(),l.owner.clone(),(*key).clone(),l.place.is_some(),point.clone()))
        })
    }).expect("real accessible vessel and nourishing source");
    if ground{
        let end=g.minute+c.parameters.stow_minutes;
        g.begin(c,&id,Action::Stow{direction:crate::data::Direction::Pick,owner,key,qty:1,to:None},end).unwrap();
        g.advance(c,end,Some(&id)).unwrap();
    }
    let landing=c.places[&point].landing.clone().unwrap_or_else(||g.actors()[&id].pos().clone());
    g.land(c,&id,point,landing,None);
    (g,id)
}
fn snapshot(b:&Belief<'_>)->Result<Value,Refusal>{
    Ok(json!([b.kin(),b.pantry(),b.daily_values(),b.filled()?,
        b.craft().iter().map(|(k,_,s)|(*k,*s)).collect::<Vec<_>>(),b.harvest()?,b.unavailable()]))
}
fn equivalent(g:&Game,c:&County,seed:i64,phase:&str)->usize{
    let mut projections=0;
    let mut business=0;
    for id in c.residents.keys().filter(|id|!g.actors()[*id].lost){
        let b=g.projected(c,id).unwrap();
        assert_eq!(b.builds.values(),[0;6],"eager component in constructor");
        assert_eq!(b.carried_mass(),g.ledger().mass(c,id),"subjective carried mass differs from actual carried goods");
        let eager=g.eager_023(c,id,g.perceive_core(c,id),RecallView::new(&g.actors()[id].recall,None)).unwrap();
        assert_eq!(snapshot(&b).unwrap(),eager,"seed={seed} phase={phase} id={id}");
        assert_eq!(snapshot(&b).unwrap(),eager,"repeat seed={seed} phase={phase} id={id}");
        assert_eq!(b.builds.values(),[1;6],"each component exactly once");
        projections+=1;
        business+=usize::from(!b.view.offers.is_empty());
    }
    assert!(projections>0);
    println!("LAZY-EQUAL seed={seed} phase={phase} at={} projections={projections} business={business} perBelief=[1,1,1,1,1,1]",g.minute);
    business
}

fn run(seed:i64){
    let temporary=std::env::temp_dir().join(format!("county-lazy-{seed}-{}-{}",std::process::id(),
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    let mut day=if seed==0{Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()}else{
        for dir in ["ontology","actions","rules","schema","geo","bake"]{
            super::goods_index_tests::copy_world(&Path::new("../world").join(dir),&temporary.join(dir));
        }
        let path=temporary.join("rules/tables/worldgen.json");
        let mut doc:Value=serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        doc["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]=="worldSeed").unwrap()["value"]=seed.into();
        std::fs::write(path,serde_json::to_vec(&doc).unwrap()).unwrap();
        Day0::grid(&temporary,Path::new("--write")).unwrap();
        Day0::load(&temporary,&temporary.join("absent-snapshot")).unwrap()
    };
    assert_eq!(day.manifest.seed,seed);
    assert_eq!(day.initial.state["genesis"]["worldSeed"],seed);
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let opening=&day.initial.opening;
    let row=&opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    assert_eq!(g.act(&c,opening,&json!({"payload":"act","act":row["act"],
        "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}))["result"],"ok");
    let open=c.parameters.market.hours(g.minute,c.day).0;
    let daily=g.minute+c.day;
    assert!(daily<open);
    COUNTS.set(Some(Counts::default()));
    g.advance(&c,daily,None).unwrap();
    let ordinary=COUNTS.replace(None).unwrap();
    equivalent(&g,&c,seed,"daily");
    COUNTS.set(Some(Counts::default()));
    g.advance(&c,open,None).unwrap();
    let close=c.parameters.market.hours(g.minute,c.day).1.expect("first market is open");
    let stride=((close-open-1)/12+1).max(1);
    let mut business=0;
    loop{
        let counts=COUNTS.replace(None);
        business=business.max(equivalent(&g,&c,seed,"first-market"));
        COUNTS.set(counts);
        if business>0||g.minute==close-1{break;}
        g.advance(&c,(g.minute+stride).min(close-1),None).unwrap();
    }
    assert!(business>0,"seed={seed}: no real visible offers in first market");
    g.advance(&c,close-1,None).unwrap();
    let market=COUNTS.replace(None).unwrap();
    for (phase,n) in [("daily",ordinary),("through-first-market",market)]{
        assert!(n.projections>0);
        for (i,name) in NAMES.iter().enumerate(){
            let rate=n.evaluated[i] as f64/n.projections as f64;
            println!("LAZY-RATE seed={seed} phase={phase} component={name} evaluated={} projections={} rate={rate:.6}",n.evaluated[i],n.projections);
            assert!(n.evaluated[i]<=n.projections);
        }
        // 至少四分之一投影不求值三项高成本组件，防止惰性层退回急算。
        for i in [2,3,4]{assert!(n.evaluated[i]*4<n.projections*3,"seed={seed} phase={phase} {} failed to skip 25%",NAMES[i]);}
    }
    g.verify_invariants(&c).unwrap();
    if temporary.exists(){std::fs::remove_dir_all(temporary).unwrap();}
}
#[test]
fn lazy_belief_seed0_daily_and_first_market(){run(0);}
#[test]
fn lazy_belief_seed7_daily_and_first_market(){run(7);}

#[test]
fn escrow_mass_is_counted_before_and_after_harvest_projection(){
    let c=county();
    let (mut g,id)=source_fixture(&c);
    let (key,resource)=g.ledger().held(&id).find(|(_,l)|l.place.is_none()&&l.spendable&&l.loose&&l.qty>0
        &&c.items[&l.resource].trade&&c.items[&l.resource].mass>0)
        .map(|(key,l)|(key.clone(),l.resource.clone())).expect("real carried reward");
    let mut terms=Selection::default();
    terms.targets.insert("want".into(),resource);
    terms.lot=Some((id.clone(),key));
    terms.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    g.mutate_obligation(&c,&id,"obligation.post",&terms).unwrap();
    let actual=g.ledger().mass(&c,&id);
    let visible={let b=g.projected(&c,&id).unwrap();b.view.lots.iter().filter(|(_,l)|l.place.is_none())
        .map(|(_,l)|l.qty*i128::from(c.items[&l.resource].mass)).sum::<i128>()};
    assert!(actual>visible,"escrow remains physically carried while absent from spendable lots");
    let mut draws=None;
    for weight_first in [true,false]{
        let mut b=g.projected(&c,&id).unwrap();
        b.mass.take();
        if weight_first{assert_eq!(b.carried_mass(),actual);}
        let projected=serde_json::to_value(b.harvest().unwrap()).unwrap();
        assert_eq!(b.carried_mass(),actual);
        assert_eq!(b.mass.get().copied(),Some(actual));
        if let Some(previous)=draws{assert_eq!(projected,previous,"query order cannot change a physical harvest limit");}
        draws=Some(projected);
    }
    g.verify_invariants(&c).unwrap();
    println!("ESCROW-MASS actor={id} physical={actual} spendable={visible} query_orders_equal=true");
}

#[test]
fn lazy_belief_dynamic_errors_are_cached_and_propagated(){
    let mut c=county();
    let (mut g,id)=source_fixture(&c);
    let (action,time,product)={
        let b=g.projected(&c,&id).unwrap();
        let &(mut draw,_,product,_)=b.harvest().unwrap().first().expect("source is usable with real carried vessel");
        draw.asked=1;
        let time=ceiling(c.items[product].mass.into(),c.parameters.methods[draw.method].rate).max(1);
        (Action::from(draw),time,product.to_owned())
    };
    let end=g.minute+time;
    g.begin(&c,&id,action,end).unwrap();
    g.advance(&c,end,Some(&id)).unwrap();
    let key=g.ledger().held(&id).find(|(key,l)|l.place.is_none()&&
        g.ledger().contents(&c,&id,key,1).is_ok_and(|v|v.iter().any(|leg|leg.resource==product)))
        .map(|(key,_)|key.clone()).expect("real filled carried vessel");
    let resource=g.ledger().goods()[&id][&key].resource.clone();
    let end=g.minute+c.parameters.stow_minutes;
    g.begin(&c,&id,Action::Stow{direction:crate::data::Direction::Put,owner:id.clone(),key,qty:1,to:None},end).unwrap();
    g.advance(&c,end,Some(&id)).unwrap();
    // 破坏已加载配置，模拟首次读取时的非前置错误，而非把 Err 当空组件。
    c.items.get_mut(&resource).unwrap().fits.insert(product,Fit::Missing(Unmeasured::Unknown));
    let mut b=g.projected(&c,&id).unwrap();
    b.packing_enabled=true;
    // 有对应内容时 production project_vessels 返回 UNKNOWN；无内容的未知组合不触发运行错误。
    let result=b.filled();
    if result.is_err(){
        assert_eq!(result.unwrap_err(),UNKNOWN);
        assert_eq!(b.filled().unwrap_err(),UNKNOWN);
        assert_eq!(b.check(),Err(UNKNOWN));
        assert_eq!(b.builds.values()[2],1);
    }else{panic!("real ground vessel has no matching contents for dynamic error");}
}

#[test]
fn lazy_belief_dynamic_harvest_error_is_cached_and_propagated(){
    let mut c=county();
    let (g,id)=source_fixture(&c);
    let (product,vessel)={
        let b=g.projected(&c,&id).unwrap();
        let &(draw,_,product,_)=b.harvest().unwrap().first().expect("real source after picking vessel and arriving");
        let source=b.view.here.iter().find(|s|s.point==draw.point&&s.row.stock==draw.stock).unwrap();
        (product.to_owned(),source.row.vessel)
    };
    if vessel{
        // 同时破坏原表和运行索引，使容量读取在生产编译下也会返回 UNKNOWN。
        let good=c.products.id[&product];
        for (name,item) in &mut c.items{
            if matches!(item.fits.get(&product),Some(Fit::Count(n)) if *n>0){
                item.fits.insert(product.clone(),Fit::Missing(Unmeasured::Unknown));
                for (g,capacity) in &mut c.products.fits[c.products.id[name].0]{if *g==good{*capacity=None;}}
            }
        }
    }else{c.items.get_mut(&product).unwrap().mass=0;}
    let b=g.projected(&c,&id).unwrap();
    assert_eq!(b.harvest().err(),Some(UNKNOWN));
    assert_eq!(b.harvest().err(),Some(UNKNOWN));
    assert_eq!(b.check(),Err(UNKNOWN));
    assert_eq!(b.builds.values()[4],1);
}

impl Game{
    fn eager_023<'a>(&'a self,c:&'a County,id:&'a str,mut v:SubjectiveView<'a>,recall:RecallView<'a>)->Result<serde_json::Value,Refusal>{
        use crate::phases::Phase;
        // 完整投影才记分项；覆盖层重建由调用处的 Memory 计时。
        let detail=|_:Phase|None::<crate::phases::Span>;
        let a=&self.actors()[id];
        let pantry_span=detail(Phase::Household);
        let mut harvest=vec![];
        let hours=c.parameters.market.hours(self.minute,c.day);
        let open=hours.1.is_some();
        let visit=open||recall.remembers_market(&c.parameters,self.minute);
        // 同一份感知只筛一次本人可见的条款。交易或签约后与报价一起重新投影。
        let agreements:Vec<_>=self.known_agreements(id).collect();
        let supply=agreements.iter().any(|r|r.issuer!=id&&r.deliver.source.is_none());
        let order_active=recall.orders().iter().any(|&(g,_,t)|t.fresh(&c.parameters,self.minute)&&work::current(&c.products,&v,c.day,hours.1,g,t));
        let orders=supply||recall.job().is_some()||order_active;
        let commerce=visit||orders||!v.offers.is_empty()||recall.market==Some(a.location());
        let mut pantry:Vec<(crate::index::Good,i128)>=Vec::new();
        // 第一次求购也要看家人的报告，不能等自己挂过单才计全户日需。
        let payer=v.lots.iter().any(|(_,l)|l.place.is_none()&&l.spendable&&l.good.is_some_and(|g|c.products.medium[g.0]));
        let kin=if commerce||payer||v.lots.iter().any(|(_,l)|l.for_home(id,&v.body,&c.items,&c.products)){
            let kin=self.household(c,id);
            pantry.reserve(v.lots.len()+kin.iter().map(|k|k.carried.len()).sum::<usize>()+
                v.recalled.iter().map(|(_,o)|o.stored.len()+o.household.len()).sum::<usize>());
            v.inventory(c,&kin,|g,q|pantry.push((g,q)));
            pantry.sort_unstable_by_key(|(g,_)|*g);
            pantry.dedup_by(|b,a|{
                if b.0!=a.0{return false;}
                a.1+=b.1;
                true
            });
            kin
        }else{vec![]};
        let daily:Vec<_>=v.body.needs.iter().enumerate().map(|(i,n)|{
            if n.reserve==0{return n.awake;}
            n.awake+kin.iter().map(|k|{
                let peer=k.courses[i];
                ratio(ratio(peer.awake,peer.reserve,UNIT),UNIT,n.reserve)
            }).sum::<i64>()
        }).collect();
        drop(pantry_span);
        let equipment=detail(Phase::Equipment);
        let mut picking=vec![];
        let mut filled=vec![];
        let itinerary=detail(Phase::Itinerary);
        let carried=std::cell::OnceCell::new();
        let mass=||*carried.get_or_init(||self.ledger().mass(c,id));
        // 备货与途中补给共用脚下器具装载投影。补给可取盛物器具，待售不可。
        let route=recall.market.filter(|&m|visit&&m!=a.location()&&v.lots.iter().any(|(_,l)|l.place.is_some())).and_then(|market|{
            v.speed=v.motion.speed(&c.parameters.speed,c.scale,mass());
            c.journey(a.location(),a.pos(),market,v.minute,v.speed).ok().map(|(dt,cell)|(market,dt.max(1),cell))
        });
        drop(itinerary);
        let packing=detail(Phase::Packing);
        if commerce||route.as_ref().is_some_and(|(_,dt,_)|v.body.needs.iter().any(|n|Belief::pack_for(n,2**dt+hours.1.map_or(0,|close|(close-v.minute-*dt).max(0)),c.day).is_some())){
            filled=self.ledger().project_vessels(c,&v.lots)?;
        }
        drop(packing);
        let skills=detail(Phase::Skills);
        let mut craft=vec![];
        let job_offer=v.offers.iter().any(|o|!o.mine&&!o.busy&&!o.reply&&c.products.made[o.goods.want.0]);
        if job_offer&&recall.market==Some(a.location())||
            (orders||open||job_offer)&&(!payer||!v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0))){
            craft=self.available_crafts(c,id);
        }
        drop(skills);
        if v.lots.iter().any(|(_,l)|l.place.is_some()){
            for other in self.family_here(self.actors().id(id)){
                let b=&self.actors()[other];
                if let Some(crate::game::Activity{action:Action::Stow{
                    direction:crate::data::Direction::Pick,owner,key,qty,..},..})=b.activity(){
                    picking.push((owner.as_str(),key.as_str(),*qty as i128));
                }
            }
        }
        drop(equipment);
        let _draws=detail(Phase::Draws);
        let food=c.products.nourishing.get(&v.body.species);
        let assigned=agreements.iter().any(|r|r.counterparty.as_deref()==Some(id));
        for s in &v.here{
            let row=s.row;
            let g=c.products.tap_good[s.tap.0];
            // 只有记着求购才会从堆中备料。新见求购会重建本人的投影，再核取量。
            if s.available<=0 || !orders&&food.is_some_and(|v|!v[g.0])&&
                !(c.products.fuel[g.0]&&(recall.wants.iter().any(|&(k,_)|g==k)||
                     v.lots.iter().any(|(_,l)|l.good.is_some_and(|k|c.products.made[k.0])&&l.place.is_none())))
                &&!assigned{continue;}
            // 在手清单已包含全部可支用的随身器具。没有盛器时取液余量必为零。
            if row.vessel&&!v.lots.iter().any(|(_,l)|l.place.is_none()&&l.good.is_some_and(|k|c.products.container[k.0])){continue;}
            let mut qty=match self.limit_at(c,id,row,s.available,||(v.motion,mass())){Ok(n)=>n,Err(e) if crate::ledger::precondition(e)=>continue,Err(e)=>return Err(e)};
            if row.vessel&&order_active{
                qty=qty.min(vessel::free(&v,&c.items,&recall,&c.products,&c.parameters,&row.product));
                if qty<=0{continue;}
            }
            for (method,m) in &c.parameters.methods{
                if !m.kinds.contains(&row.kind){continue;}
                let mass=c.products.mass[g.0];
                let qty=qty.min(c.parameters.work_limit as i128*m.rate as i128/mass as i128);
                if qty<=0{continue;}
                let time=ceiling(qty*mass as i128,m.rate);
                let action=Draw{point:s.point,stock:&row.stock,method,asked:qty as i64};
                harvest.push((action,time,row.product.as_str(),qty as i64));
                break;
            }
        }
        let unavailable:Vec<_>=v.lots.iter().filter(|(k,l)|l.owner==id&&l.place.is_none()&&
            (!l.loose||l.good.is_some_and(|g|c.products.container[g.0]))&&
            (!l.loose&&l.holding.as_deref()!=c.parameters.stow["carryKind"].as_str()||!self.can_pay(c,id,k,l))).map(|(k,_)|k.as_str()).collect();
        Ok(serde_json::json!([kin,pantry,daily,filled,
            craft.iter().map(|(k,_,s)|(*k,*s)).collect::<Vec<_>>(),harvest,unavailable]))
    }
}
