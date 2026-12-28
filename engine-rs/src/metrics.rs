//! 只统计真实开工和成功过账。既不写进存档也不交给决策器。
#[derive(serde::Serialize)]
pub(crate) struct Storage{
    pub minute:i64,pub actor:String,pub owner:String,pub key:String,pub resource:String,
    pub asked:i64,pub before:i128,pub after:i128,pub carried:i128,pub received:i128,
    pub room:Option<i128>,pub reason:Option<crate::ledger::Refusal>,pub opening:bool,pub next:Option<i64>,
}

#[derive(Default, serde::Serialize)]
pub struct Counts {
    #[cfg(test)]
    #[serde(skip)]
    pub deaths:Option<Vec<serde_json::Value>>,
    #[serde(skip)]
    pub last_completed:Option<(i64,crate::index::Person,&'static str)>,
    pub work:u64,
    pub worn:u64,
    pub broken:u64,
    pub spilled:u64,
    pub take_vessel:u64,
    pub take_solid:u64,
    pub take_posted:u64,
    pub craft_posted:u64,
    #[cfg(test)]
    #[serde(skip)]
    pub combustion:Vec<(i64,String,String,i128)>,
    #[cfg(test)]
    #[serde(skip)]
    pub moves:Vec<(String,String,i128,bool,i64)>,
    #[cfg(test)]
    #[serde(skip)]
    pub at_stall:std::collections::BTreeSet<String>,
    #[cfg(test)]
    #[serde(skip)]
    pub lost_pieces:Vec<(String,String)>,
    #[cfg(test)]
    #[serde(skip)]
    pub transformed:Vec<(String,String,i128)>,
    pub fires:u64,
    pub repairs:u64,
    pub dressed:u64,
    pub used_tools:u64,
    pub craft_interrupted:u64,
    // 每次为做工者重算一遍取料计入一次，供增长阶基准核对。
    pub craft_rechecks:u64,
    pub craft:u64,
    pub post:u64,
    pub counter:u64,
    pub accept:u64,
    #[cfg(test)]
    #[serde(skip)]
    pub market_deals:u64,
    #[cfg(test)]
    #[serde(skip)]
    pub sales:Vec<(String,String,String,i64,bool)>,
    #[cfg(test)]
    #[serde(skip)]
    pub eaten:Vec<(i64,String,String,i64)>,
    #[cfg(test)]
    #[serde(skip)]
    pub losses:crate::body::Table<usize>,
    pub expired:u64,
    pub renew:u64,
    pub away:u64,
    pub cancelled:u64,
    pub decisions:u64,
    pub at_market:u64,
    pub with_orders:u64,
    pub with_job:u64,
    pub woke_early:u64,
    pub alarm:u64,
    pub heard:u64,
    pub due:u64,
    pub idle:u64,
    pub walk:u64,
    pub sleep:u64,
    pub stow:u64,
    pub event_count:u64,
    pub stow_settled:u64,
    pub stow_refused:u64,
    pub pick_declined:u64,
    #[serde(skip)]
    pub(crate) storage:Option<Vec<Storage>>,
    pub ingest:u64,
    pub ingest_stock:u64,
    pub local_rows:u64,
    pub county_rows:u64,
    pub routes:u64,
    pub peak_open:usize,
    // 分层的人日与例行层的成败。按日界在世在场者计，不供决策读取。名册人日与展开户数由名册层启用。
    pub f_actor_days:u64,
    pub d_actor_days:u64,
    pub s_slot_days:u64,
    pub expanded_households:u64,
    // 转回细算的缘由，依次为 T1 至 T8。
    pub trigger_counts:[u64;8],
    pub routine_leg_failures:u64,
    pub standing_auth_execs:u64,
    #[serde(skip)]
    pub trace:Option<Vec<serde_json::Value>>,
    #[serde(skip)]
    pub flow:bool,
    #[serde(skip)]
    pub focus:std::collections::BTreeSet<String>,
}

#[cfg(test)]
impl crate::game::Game{
    // 局部外壳只截取本人随身现金；家仓和集市留待同分钟各片归还后补充。
    pub(crate) fn observe_death(&mut self,c:&crate::data::County,id:&str){
        if self.metrics.deaths.is_none()||!c.residents.contains_key(id){return;}
        let a=&self.actors()[id];
        let body=&a.body;
        let personal_cash=self.ledger().carried(id).filter(|l|l.spendable&&l.qty>0&&c.items[&l.resource].medium)
            .map(|l|(l.resource.clone(),l.qty)).collect::<Vec<_>>();
        let market=a.recall.market.map(|s|c.geo.name(s));
        let skilled=c.recipes.values().any(|r|body.skills.get(&r.skill).is_some_and(|s|s.peak>0));
        let row=serde_json::json!({"minute":self.minute,"id":id,"town":c.residents[id].home.as_ref().and_then(|h|c.places[h].town.as_ref()),
            "household":body.household,"skilled":skilled,"market":market,"species":body.species,
            "relief_needs":body.needs.iter().filter(|n|n.lethal.is_some()||n.overflow.is_some()).map(|n|n.id.as_str()).collect::<Vec<_>>(),
            "personal_cash":personal_cash,"personal_funded":!personal_cash.is_empty(),
            "at_market":market==Some(a.site().as_str()),
            "market_open":c.parameters.market.hours(self.minute,c.day).1.is_some(),
            "cause":body.needs.iter().filter(|n|n.lethal.is_some_and(|m|n.severity>=m)).map(|n|n.status.as_str()).collect::<Vec<_>>()});
        self.metrics.deaths.as_mut().unwrap().push(row);
    }

    // 只由各片归还后的父世界调用。供给为死亡所在分钟的归并后状态，不能冒充逐事件先后。
    pub(crate) fn complete_death_diagnostics(&mut self,c:&crate::data::County){
        let Some(mut rows)=self.metrics.deaths.take() else{return;};
        for row in rows.iter_mut().filter(|row|row.get("food_asks").is_none()){
            let personal:Vec<(String,i128)>=serde_json::from_value(row["personal_cash"].clone()).unwrap();
            let mut cash=personal.clone();
            for owner in row["household"].as_array().unwrap().iter().filter_map(|v|v.as_str()){
                cash.extend(self.ledger().held(owner).filter(|(_,l)|l.spendable&&l.qty>0&&c.items[&l.resource].medium)
                    .map(|(_,l)|(l.resource.clone(),l.qty)));
            }
            let market=row["market"].as_str();
            let species=row["species"].as_str().unwrap();
            let needs=row["relief_needs"].as_array().unwrap();
            let asks=self.offers().values().filter(|o|Some(o.place.as_str())==market&&o.party.is_none()&&o.hear<=self.minute&&o.expires>self.minute
                &&c.items[&o.want].medium&&self.actors()[&o.maker].visible_at(&o.place)&&!self.actors()[&o.maker].busy()
                &&self.actors()[&o.maker].able(c)&&self.handover(c,&o.maker,&o.from,o.qty).is_ok()
                &&needs.iter().any(|n|c.items[&o.give].supply[species].get(n.as_str().unwrap()).is_some_and(|&q|q>0)))
                .map(|o|serde_json::json!({"good":o.give,"qty":o.qty,"coin":o.want,"price":o.want_qty,
                    "affordable":personal.iter().filter(|(coin,_)|coin==&o.want).map(|(_,n)|*n).sum::<i128>()>=i128::from(o.want_qty),
                    "household_affordable":cash.iter().filter(|(coin,_)|coin==&o.want).map(|(_,n)|*n).sum::<i128>()>=i128::from(o.want_qty)})).collect::<Vec<_>>();
            row["funded"]=serde_json::json!(!cash.is_empty());row["cash"]=serde_json::json!(cash);
            row["food_asks"]=serde_json::json!(asks);row["market_snapshot_minute"]=self.minute.into();
        }
        self.metrics.deaths=Some(rows);
    }
}

impl crate::game::Game {
    // 在遗留财产转账前逐批核验交出一件的实际准入。家人名下的批次由各自持有人核验。
    pub(crate) fn trace_estate(&self,c:&crate::data::County,id:&str){
        let a=&self.actors()[id];
        let mut rows=Vec::new();
        for owner in a.body.household.iter().map(String::as_str).chain(a.family.iter().map(|&i|self.actors().name(i))){
            for (key,l) in self.ledger().within(owner,a.site()).filter(|(_,l)|l.spendable&&l.qty>0){
                let mut last=i64::try_from(l.qty).unwrap_or(i64::MAX);
                let mut ready=0;
                while ready<last{
                    let n=last-(last-ready)/2;
                    if self.handover(c,owner,key,n).is_ok(){ready=n;}else{last=n-1;}
                }
                rows.push((owner,&l.place,&l.resource,l.qty,self.handover(c,owner,key,1).err(),ready,l.loose));
            }
        }
        eprintln!("ESTATE {}",serde_json::json!([self.minute,id,rows]));
    }

    // 只读云端对账。真实分户余额不参与居民感知、记忆或计划。
    pub(crate) fn trace_balances(&self,id:&str){
        let a=&self.actors()[id];
        let owners=a.body.household.iter().map(String::as_str).chain(a.family.iter().map(|&i|self.actors().name(i)));
        let mut rows=Vec::new();
        for owner in owners{
            for (_,l) in self.ledger().held(owner).filter(|(_,l)|l.spendable&&l.qty>0){
                rows.push((owner,&l.place,&l.resource,l.qty));
            }
        }
        eprintln!("BALANCE {}",serde_json::json!([self.minute,id,rows]));
    }

    pub(crate) fn pickup_snapshot(&self,c:&crate::data::County,id:&str,act:&crate::game::Action)->Option<Storage>{
        self.metrics.storage.as_ref()?;
        let crate::game::Action::Stow{direction:crate::data::Direction::Pick,owner,key,qty,..}=act else{return None};
        let l=self.ledger().lot(owner,key)?;
        if !c.products.needs_vessel(&l.resource){return None;}
        Some(Storage{minute:self.minute,actor:id.into(),owner:owner.clone(),key:key.clone(),resource:l.resource.clone(),
            asked:*qty,before:l.qty,after:0,carried:self.ledger().carried(id).filter(|x|x.resource==l.resource).map(|x|x.qty).sum(),
            received:0,room:self.ledger().room(c,id,&l.resource,None).ok(),reason:None,opening:false,next:None})
    }

    pub(crate) fn record_pickup(&mut self,mut row:Storage,reason:Option<crate::ledger::Refusal>){
        row.reason=reason;
        row.after=self.ledger().lot(&row.owner,&row.key).map_or(0,|l|l.qty);
        row.received=self.ledger().carried(&row.actor).filter(|x|x.resource==row.resource).map(|x|x.qty).sum::<i128>()-row.carried;
        self.metrics.storage.as_mut().unwrap().push(row);
    }

    // 仅在 profile 计时结束后遍历。区分已失效但尚未睡眠清理的记忆、活跃批次和派生索引。
    pub(crate) fn footprint(&self,c:&crate::data::County)->serde_json::Value{
        let mut size=std::collections::BTreeMap::<&'static str,usize>::new();
        let mut add=|key:&'static str,n:usize|*size.entry(key).or_default()+=n;
        for owner in self.ledger().accounts(){
            let mut groups=std::collections::BTreeSet::new();
            add("lots",self.ledger().held(owner).count());
            add("emptyOwners",usize::from(self.ledger().held(owner).next().is_none()));
            for (_,l) in self.ledger().held(owner){
                add("staleGoods",usize::from(l.good!=c.products.id.get(&l.resource).copied()));
                add("containers",usize::from(l.good.is_some_and(|g|c.products.container[g.0])));
                add("zero",usize::from(l.qty==0));
                add("groundLots",usize::from(l.place.is_some()));
                add("loose",usize::from(l.loose));
                add("looseDuplicates",usize::from(l.loose&&!groups.insert((&l.purpose,&l.resource,&l.place))));
            }
        }
        let (sites,empty,entries)=self.ledger().ground_counts();
        add("packedIndex",self.ledger().packed_count());
        add("stalePacked",self.ledger().stale_packing(c));
        add("segments",self.travel.segment_count());
        add("groundSites",sites);add("emptyGround",empty);add("groundIndex",entries);
        add("offers",self.offers().len());
        for (key,n) in ["byPlace","byMaker","talk","hearing","until"].into_iter().zip(self.book().sizes()){add(key,n);}
        add("due",self.agenda().map(|(_,batch)|batch.len()).sum());
        add("eventWindow",self.events.len());
        add("dependencies",self.dependent().len());
        for i in self.actors().ids(){
            let a=&self.actors()[i];
            let r=&a.recall;
            add("trials",a.trials.len());add("observations",a.observations.len());
            add("stored",a.observations.iter().map(|o|o.stored.len()+o.household.len()).sum());
            add("meals",a.body.meals.len());add("kin",r.kin.len());add("stock",r.stock.len());
            add("markets",r.markets.len());add("orders",r.orders.len());add("deals",r.deals.len());
            add("stall",r.stall.len());add("haggle",r.haggle.len());add("lost",usize::from(a.lost));
            add("expired",a.trials.iter().map(|t|t.seen).chain(r.kin.iter().map(|k|k.seen))
                .chain(r.stock.iter().map(|s|s.time)).chain(r.markets.iter().map(|m|m.time))
                .chain(r.orders.iter().map(|o|o.2)).filter(|t|!t.fresh(&c.parameters,self.minute)).count());
        }
        serde_json::json!(size)
    }

    pub fn count_choice(&mut self,c:&crate::data::County,id:impl crate::index::Whom,site:crate::index::Site,seq:u64){
        let id=id.whom(self.actors());
        use crate::game::Action;
        let minute=self.minute;
        let posted=self.site_offer_seq(site)-seq;
        let (a,m)=self.choice_metrics(id);
        m.decisions+=1;
        m.at_market+=u64::from(a.recall.market==Some(a.location()));
        m.with_orders+=u64::from(a.recall.orders.iter().any(|(_,_,t)|t.fresh(&c.parameters,minute)));
        m.with_job+=u64::from(a.recall.job.is_some());
        let op=match a.activity().as_ref().map(|act|&act.action){
            Some(Action::Work{..})=>"take",
            Some(Action::Craft{..})=>"craft",
            Some(Action::Walk{..})=>{m.walk+=1;"walk"}
            Some(Action::Sleep)=>{m.sleep+=1;"sleep"}
            Some(Action::Ingest{from:crate::ledger::Source::Field(..),..})=>{m.ingest_stock+=1;"ingest.stock"}
            Some(Action::Ingest{..})=>{m.ingest+=1;"ingest"}
            Some(Action::Stow{..})=>{m.stow+=1;"stow"}
            Some(_)=>"other",
            None=>{m.idle+=1;"idle"}
        };
        if m.trace.is_some()||m.flow{
            if let Some(job)=a.recall.job{
                eprintln!("JOB {}",serde_json::json!([minute,id,a.site(),op,job.seq,c.products.name(job.want),job.expires]));
            }
        }
        if let Some(log)=&mut m.trace{
            let orders:Vec<_>=a.recall.orders.iter().filter(|(_,_,t)|t.fresh(&c.parameters,minute))
                .map(|(g,_,_)|c.products.name(*g)).collect();
            log.push(serde_json::json!([minute,id,a.site(),op,a.activity().as_ref().map(|x|x.due).or(a.alarm_time()),posted,orders]));
        }
    }
}
