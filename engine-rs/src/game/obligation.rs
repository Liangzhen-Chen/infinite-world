use super::*;
#[cfg(test)]
mod evidence;
#[cfg(test)]
mod quotes;
use crate::ledger::{Lot,Source};
use serde::Deserialize;

const REFUSED:Refusal="why_obligation";

#[derive(Default,Serialize,Deserialize)]
pub(super) struct Book {
    next:u64,
    live:Table<Agreement>,
    history:std::collections::VecDeque<Agreement>,
    #[serde(skip)]
    expiry:Option<i64>,
    #[serde(skip)]
    lookup:AgreementIndex,
}

// 只存活约的键。两组都按 live 的字符串键排序，当事人读到自己的公开单也只取一次。
#[derive(Default,PartialEq,Eq)]
struct AgreementIndex{
    parties:Table<BTreeSet<String>>,
    public:Table<BTreeSet<String>>,
}
impl AgreementIndex{
    fn update(&mut self,r:&Agreement,add:bool){
        let change=|table:&mut Table<BTreeSet<String>>,key:&str|{
            if add{
                table.entry(key.to_owned()).or_default().insert(r.id.clone());
            }else if let Some(ids)=table.get_mut(key){
                ids.remove(&r.id);
                if ids.is_empty(){table.remove(key);}
            }
        };
        change(&mut self.parties,&r.issuer);
        if let Some(id)=&r.counterparty{change(&mut self.parties,id);}
        if r.status=="open"{change(&mut self.public,&r.place);}
    }

    fn from_live(live:&Table<Agreement>)->Self{
        let mut index=Self::default();
        for r in live.values(){index.update(r,true);}
        index
    }
}
impl Book {
    fn restore(&mut self){
        self.lookup=AgreementIndex::from_live(&self.live);
        self.expiry=self.live.values().map(Agreement::due).min();
    }

    fn verify_index(&self)->Result<(),String>{
        if self.lookup!=AgreementIndex::from_live(&self.live){return Err("agreement index".into());}
        Ok(())
    }

    fn record(&mut self,row:Agreement,live:bool){
        if let Some(previous)=self.live.get(&row.id){self.lookup.update(previous,false);}
        if live{
            self.lookup.update(&row,true);
            self.live.insert(row.id.clone(),row);
        }else{
            self.live.remove(&row.id);
            self.history.push_back(row);
        }
        self.expiry=self.live.values().map(Agreement::due).min();
    }

    fn known<'a>(&'a self,id:&'a str,site:&'a str,away:bool,now:i64)->impl Iterator<Item=&'a Agreement>{
        static EMPTY:BTreeSet<String>=BTreeSet::new();
        let personal=self.lookup.parties.get(id).unwrap_or(&EMPTY);
        let public=if away{&EMPTY}else{self.lookup.public.get(site).unwrap_or(&EMPTY)};
        personal.union(public).filter_map(|k|self.live.get(k)).filter(move |r|r.check_time(now).is_ok()&&
            (r.party(id)||r.status=="open"&&!away&&r.place==site))
    }

    pub(super) fn has_assignment(&self,id:&str)->bool{self.live.values().any(|row|row.counterparty.as_deref()==Some(id))}
    pub(super) fn receiving<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        self.live.values().filter(move |row|row.issuer==id&&row.status=="active")
    }
}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct Agreement {
    pub id:String, pub issuer:String, pub counterparty:Option<String>, pub place:String,
    pub deliver:Delivery, pub reward:Reward, pub remaining:i64,
    pub created_at_minute:i64,pub expires_at_minute:i64,pub duration:i64,pub deadline_minute:Option<i64>,
    pub status:String,closed_at_minute:Option<i64>,
    #[serde(default,skip_serializing_if="std::ops::Not::not")]
    expired:bool,
}
#[derive(Clone,Serialize,Deserialize)]
pub(crate) struct Delivery {
    pub resource:String,pub qty:i64,pub source:Option<String>,receiver:String,
}
#[derive(Clone,Serialize,Deserialize)]
pub(crate) struct Reward {
    pub resource:String,pub qty:i64,account:Option<String>,purpose:Option<String>,
}
impl Agreement {
    pub(super) fn freight(&self,c:&County)->i128{
        c.exchange_mass(&self.reward.resource,self.reward.qty,&self.deliver.resource,self.deliver.qty)
    }
    pub(crate) fn share_due(&self)->Option<i64>{
        self.reward.account.is_none().then(||self.deliver.qty-self.reward.qty)
    }
    // remaining 只记指定来源尚未完成的采集。交割时只扣给对方的净额。
    pub(crate) fn transfer_qty(&self)->i64{self.share_due().unwrap_or(self.deliver.qty)}
    fn due(&self)->i64{self.deadline_minute.unwrap_or(self.expires_at_minute)}
    fn remaining_time(&self,now:i64)->i64{(self.due()-now).max(0)}
    pub(crate) fn check_time(&self,now:i64)->Result<(),Refusal>{
        let expired=if self.closed_at_minute.is_some(){self.expired||self.status=="breached"}else{self.remaining_time(now)==0};
        if expired{Err("why_delivery_expired")}else{Ok(())}
    }
    pub fn shown(&self)->Value{
        let mut v=json!(self);
        v["reward"]=json!({"resource":self.reward.resource,"qty":self.reward.qty,"locked":self.reward.account.is_some()});
        v.as_object_mut().unwrap().remove("closedAtMinute");
        v
    }
    fn party(&self,id:&str)->bool{self.issuer==id||self.counterparty.as_deref()==Some(id)}
    pub(super) fn memory(&self,now:i64)->Value{
        json!({"id":self.id,"issuer":self.issuer,"counterparty":self.counterparty,"place":self.place,
            "status":if self.expired{"expired"}else{self.status.as_str()},
            "expiresIn":self.closed_at_minute.is_none().then(||self.remaining_time(now)),
            "deliver":{"resource":self.deliver.resource,"qty":self.deliver.qty.to_string(),"unit":self.deliver.resource},
            "reward":{"resource":self.reward.resource,"qty":self.reward.qty.to_string(),"unit":self.reward.resource,
                "locked":self.reward.account.is_some()}})
    }
}

// 分区凭据不序列化，只能由本文件在核约后建立。它只作用于指定来源的一腿。
pub(crate) struct Partition { owner:String, key:String, purpose:String, lock:Option<String> }
impl Partition {
    pub(crate) fn unlocks(&self,owner:&str,key:&str)->bool{self.lock.is_none()&&self.owner==owner&&self.key==key}
    pub(crate) fn apply(&self,c:&County,leg:&Leg,piece:&mut Lot)->bool{
        if !matches!(&leg.from,Source::Lot(owner,key) if *owner==self.owner&&*key==self.key){return false;}
        if let Some(k)=&self.lock{
            piece.purpose=c.parameters.escrow.clone();
            if piece.loose {piece.key.clone_from(k);}
        }else{piece.purpose.clone_from(&self.purpose);}
        piece.spendable=self.lock.is_none();
        self.lock.is_some()
    }
}

impl Game{
    pub(super) fn restore_agreements(&mut self){
        self.obligations.restore();
    }
    // 只看本人刚过期的委托。下一次开集、现场新见闻或重新走完一趟的时间才可能改变供求。
    pub(crate) fn previously_unfilled(&self,id:&str,place:&str,point:&str,good:&str,since:i64)->bool{
        self.obligations.history.iter().rev().take_while(|r|r.closed_at_minute.is_some_and(|m|m>since))
            .any(|r|r.issuer==id&&r.place==place&&r.expired&&
                r.deliver.source.as_deref()==Some(point)&&r.deliver.resource==good)
    }
    pub(crate) fn next_agreement(&self)->Option<i64>{self.obligations.expiry}
    pub(crate) fn personal_agreements<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        self.obligations.live.values().chain(&self.obligations.history).filter(move |r|r.party(id))
    }
    pub(crate) fn known_agreements<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        let actor=&self.actors[id];
        self.obligations.known(id,&actor.site,actor.away(),self.minute)
    }
    // 公共场约定只追踪交付份额，不产生排他权。私田须先有可核验的地块使用权、
    // 转授范围及失效回收机制，才能以该依据取代无主条件。约号不能解锁私人库存。
    pub(crate) fn grantable(&self,c:&County,id:&str,point:&str,resource:&str)->bool{
        self.actors.find(id).is_some()&&!self.actors[id].lost&&c.sources.get(point).is_some_and(|sources|sources.iter().any(|r|
            !r.facility&&!r.vessel&&r.unit==point&&r.product==resource&&r.owners.is_empty()
            &&c.parameters.methods.values().any(|m|m.kinds.contains(&r.kind))))
    }

    // 在条款披露的行路地点加入前，单独从本人所知、可直接作业的地点推导。
    pub(crate) fn commission_sources(&self,c:&County,v:&crate::view::SubjectiveView<'_>)->Table<Vec<String>>{
        let mut out=Table::new();
        for &site in &v.known{
            let point=c.geo.name(site);
            let Some(rows)=c.sources.get(point) else{continue;};
            let goods=rows.iter().filter(|r|{
                if !self.grantable(c,v.id,point,&r.product)||!c.items[&r.product].trade{return false;}
                if let Some(here)=v.here.iter().find(|s|s.point==point&&s.row.stock==r.stock){return here.available>0;}
                !self.actors[v.id].recall.stock.iter().any(|f|{
                    let (place,row)=c.geo.source(f.key);
                    place==point&&row.stock==r.stock&&f.time.fresh(&c.parameters,v.minute)&&f.value<=0
                })
            }).map(|r|r.product.clone()).collect::<Vec<_>>();
            if !goods.is_empty(){out.insert(point.to_owned(),goods);}
        }
        out
    }
    fn post_terms(&mut self,c:&County,id:&str,s:&Selection)->Result<Agreement,Refusal>{
        let pos=|key:&str|s.numbers.get(key).copied().filter(|&n|n>0).ok_or(REFUSED);
        let (qty,reward,minutes,duration)=(pos("qty")?,pos("reward")?,pos("minutes")?,pos("duration")?);
        let expires=self.minute.checked_add(minutes).ok_or(REFUSED)?;
        expires.checked_add(duration).ok_or(REFUSED)?;
        let good=s.targets.get("want").filter(|name|c.items.get(*name).is_some_and(|it|it.trade)).ok_or(REFUSED)?;
        let source=s.targets.get("source").cloned();
        if let Some(point)=&source{
            if !self.commission_sources(c,&self.perceive(c,id)).get(point).is_some_and(|goods|goods.contains(good)){return Err(REFUSED);}
        }
        let seq=self.obligations.next.checked_add(1).ok_or(REFUSED)?;
        let mut pay=Reward{resource:good.clone(),qty:reward,purpose:None,account:None};
        if let Some((owner,key))=&s.lot{
            if owner!=id{return Err(REFUSED);}
            self.handover(c,id,key,reward)?;
            let lot=&self.ledger.goods()[id][key];
            if self.actors[id].visit.is_some(){
                self.mobile_exchange(c,id,&lot.resource,reward,good,qty,false,None)?;
            }
            pay.resource=lot.resource.clone();
            pay.purpose=Some(lot.purpose.clone());
            let lot_key=if lot.loose{format!("obligation_{seq}")}else{lot.key.clone()};
            pay.account=Some(format!("{}/{}/{}",c.parameters.escrow,lot.resource,lot_key));
            let lock=Partition{owner:id.into(),key:key.clone(),purpose:lot.purpose.clone(),lock:Some(lot_key)};
            let leg=Leg{from:Source::Lot(id.into(),key.clone()),resource:pay.resource.clone(),qty:reward.into(),to:Some((id.into(),None))};
            self.ledger.post_partition(c,&[leg],Some(lock))?;
        }else if reward>=qty{return Err(REFUSED);}
        else if self.actors[id].visit.is_some(){
            self.mobile_exchange(c,id,good,reward,good,qty,false,None)?;
        }
        self.obligations.next=seq;
        Ok(Agreement{id:format!("obligation_{seq}"),issuer:id.into(),counterparty:None,place:self.actors[id].site.clone(),
            remaining:if source.is_some(){qty}else{0},deliver:Delivery{resource:good.clone(),qty,source,receiver:id.into()},reward:pay,
            created_at_minute:self.minute,expires_at_minute:expires,duration,deadline_minute:None,status:"open".into(),closed_at_minute:None,expired:false})
    }
    fn release_reward(&self,r:&Agreement,to:&str)->Option<(Leg,Partition)>{
        let key=r.reward.account.clone()?;
        let change=Partition{owner:r.issuer.clone(),key:key.clone(),lock:None,purpose:r.reward.purpose.clone()?};
        let leg=Leg{from:Source::Lot(r.issuer.clone(),key),resource:r.reward.resource.clone(),qty:r.reward.qty.into(),to:Some((to.into(),None))};
        Some((leg,change))
    }
    pub(crate) fn has_assignment(&self,id:&str)->bool{self.obligations.has_assignment(id)}

    pub(crate) fn delivery_ready(&self,c:&County,id:&str,r:&Agreement)->Result<(),Refusal>{
        if r.status!="active"||r.counterparty.as_deref()!=Some(id){return Err(REFUSED);}
        r.check_time(self.minute)?;
        if r.remaining!=0{return Err("why_delivery_collect");}
        let worker=&self.actors[id];
        if worker.away()||worker.busy()||!worker.able(c){return Err(REFUSED);}
        if worker.site()!=&r.place{return Err("why_delivery_return");}
        let maker=&self.actors[&r.issuer];
        // 缺席只说明现场看不到人。不得透露异地活动、去向、病情或预计醒来的时刻。
        if !maker.visible_at(&r.place){return Err("why_delivery_absent");}
        if maker.activity().as_ref().is_some_and(|a|matches!(a.action,Action::Sleep)){return Err("why_delivery_asleep");}
        if maker.away()||maker.busy(){return Err("why_delivery_busy");}
        if !maker.able(c){return Err("why_delivery_unavailable");}
        Ok(())
    }
    pub(crate) fn delivery_lot(&self,c:&County,id:&str,key:&str,r:&Agreement)->Result<(),Refusal>{
        self.handover(c,id,key,r.transfer_qty())?;
        if self.ledger.goods()[id][key].resource!=r.deliver.resource{return Err(REFUSED);}
        Ok(())
    }

    // 收货人回到现场、睡醒或做完手头的事，已经等在当地的承约人才能看见。
    pub(super) fn notify_delivery(&mut self,c:&County,id:&str){
        if self.obligations.live.is_empty(){return;}
        let waiting:Vec<_>=self.obligations.receiving(id).filter_map(|r|{
            let who=r.counterparty.as_deref()?;
            self.delivery_ready(c,who,r).is_ok().then(||who.to_owned())
        }).collect();
        for peer in waiting{self.wake(&peer,self.minute+1);}
    }

    pub(crate) fn can_receive_share(&self,c:&County,id:&str,good:&str,qty:i64)->bool{
        let extra=i128::from(c.items[good].mass)*i128::from(qty);
        let a=&self.actors[id];
        a.motion(c,&a.body_at(c,self.minute)).load(&c.parameters.speed,c.scale,self.ledger.mass(c,id)+extra).1>0
    }

    fn fulfill(&mut self,c:&County,id:&str,s:&Selection,r:&Agreement)->Result<(),Refusal>{
        let maker=&r.issuer;
        let (owner,key)=s.lot.as_ref().ok_or(REFUSED)?;
        if owner!=id{return Err(REFUSED);}
        self.delivery_ready(c,id,r)?;
        self.delivery_lot(c,id,key,r)?;
        let good=&r.deliver.resource;
        let n=r.transfer_qty();
        let mut legs=Vec::new();
        let mut partition=None;
        if let Some((payment,change))=self.release_reward(r,id){
            self.mobile_exchange(c,id,good,n,&r.reward.resource,r.reward.qty,false,None)?;
            self.mobile_exchange(c,maker,&r.reward.resource,r.reward.qty,good,n,true,Some(&r.id))?;
            legs.push(payment);
            partition=Some(change);
        }else{
            if !self.can_receive_share(c,maker,good,n){return Err("why_maker_too_heavy");}
            if !self.accepts_load(c,maker,r.freight(c),Some(&r.id)){return Err("why_maker_too_heavy");}
        }
        legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:good.clone(),qty:n.into(),to:Some((maker.clone(),None))});
        let balances=|g:&Game|{
            let hand=|who:&str|g.ledger.carried(who).filter(|l|l.resource==*good).map(|l|l.qty).sum::<i128>();
            (hand(id),hand(maker))
        };
        let before=(self.metrics.flow&&partition.is_none()).then(||balances(self));
        self.deliver(c,&legs,partition)?;
        if let Some(start)=before{
            eprintln!("SHARE-PAID {}",json!([self.minute,r.id,id,maker,good,start,balances(self),n,r.reward.qty]));
        }
        Ok(())
    }
    fn store_agreement(&mut self,c:&County,mut row:Agreement,change:Option<Change>){
        self.remember_terms(c,&row,change);
        let book=&mut self.obligations;
        let live=matches!(row.status.as_str(),"open"|"active");
        if !live{
            row.remaining=0;
            row.closed_at_minute=Some(self.minute);
        }
        if self.metrics.flow{eprintln!("OBLIGATION {}",json!([self.minute,&row]));}
        book.record(row,live);
        while self.obligations.history.front().is_some_and(|r|r.closed_at_minute.is_some_and(|m|m<self.minute-c.parameters.history)){
            let old=self.obligations.history.pop_front().unwrap();
            self.forget_terms(&old.id);
        }
    }
    pub(crate) fn mutate_obligation(&mut self,c:&County,id:&str,op:&str,s:&Selection)->Result<Value,Refusal>{
        if !self.actors[id].able(c){return Err("E-ACT-CAPACITY");}
        if self.actors[id].away()||self.actors[id].busy(){return Err("E-ACT-BUSY");}
        let (row,change)=if op=="obligation.post"{(self.post_terms(c,id,s)?,Change::PostAgreement)}else{
            let key=s.targets.get("id").ok_or(REFUSED)?;
            let record=self.obligations.live.get(key).or_else(||self.obligations.history.iter().rev()
                .find(|r|r.id==*key&&r.party(id))).ok_or(REFUSED)?;
            record.check_time(self.minute)?;
            if record.closed_at_minute.is_some(){return Err(REFUSED);}
            let mut r=record.clone();
            let change=match op{
                "obligation.accept" if r.status=="open"&&r.issuer!=id&&self.actors[id].site==r.place=>{
                    if r.deliver.source.as_ref().is_some_and(|p|!self.grantable(c,&r.issuer,p,&r.deliver.resource)){return Err(REFUSED);}
                    if self.actors[&r.issuer].visit.is_some()&&!self.accepts_load(c,&r.issuer,r.freight(c),Some(&r.id)){
                        return Err("why_maker_too_heavy");
                    }
                    r.counterparty=Some(id.into());
                    r.deadline_minute=Some(self.minute.checked_add(r.duration).ok_or(REFUSED)?);
                    r.status="active".into();
                    self.wake(&r.issuer,self.minute+1);
                    Change::AcceptAgreement
                }
                "obligation.fulfill" if r.status=="active"=>{
                    self.fulfill(c,id,s,&r)?;
                    self.wake(&r.issuer,self.minute+1);
                    r.status="fulfilled".into();
                    Change::FulfillAgreement
                }
                "obligation.cancel" if r.status=="open"&&r.issuer==id=>{self.refund(c,&r)?;r.status="cancelled".into();Change::CancelAgreement}
                _=>return Err(REFUSED),
            };
            (r,change)
        };
        let facts=json!({"id":row.id,"status":row.status});
        self.store_agreement(c,row,Some(change));
        Ok(facts)
    }
    fn refund(&mut self,c:&County,r:&Agreement)->Result<(),Refusal>{
        if let Some((leg,change))=self.release_reward(r,&r.issuer){self.ledger.post_partition(c,&[leg],Some(change))?;}
        Ok(())
    }
    fn close_agreements(&mut self,c:&County,party:Option<&str>)->Result<(),Refusal>{
        let rows:Vec<_>=self.obligations.live.values().filter(|r|party.map_or_else(||r.check_time(self.minute).is_err(),|id|r.party(id))).cloned().collect();
        for mut r in rows{
            self.refund(c,&r)?;
            r.expired=party.is_none()&&r.status=="open";
            r.status=if party.is_none()&&r.status=="active"{"breached"}else{"cancelled"}.into();
            let change=party.is_none().then_some(if r.expired{Change::ExpireAgreement}else{Change::BreachAgreement});
            self.store_agreement(c,r,change);
        }
        Ok(())
    }
    pub(crate) fn expire_agreements(&mut self,c:&County)->Result<(),Refusal>{
        if self.next_agreement().is_some_and(|t|t<=self.minute){self.close_agreements(c,None)?;}
        Ok(())
    }
    pub(super) fn terminate_agreements(&mut self,c:&County,id:&str)->Result<(),Refusal>{self.close_agreements(c,Some(id))}

    pub(crate) fn check_commission(&self,c:&County,key:&str,id:&str,point:&str,stock:&str,n:i128)->Result<(),Refusal>{
        let r=self.obligations.live.get(key).ok_or(REFUSED)?;
        let resource=&r.deliver.resource;
        if r.status!="active"||r.counterparty.as_deref()!=Some(id)||r.issuer==id||r.check_time(self.minute).is_err()||
            r.deliver.source.as_deref()!=Some(point)||n<=0||n>i128::from(r.remaining)||
            !self.grantable(c,&r.issuer,point,resource)||!c.sources[point].iter().any(|p|p.stock==stock&&p.product==*resource){
            return Err(REFUSED);
        }
        Ok(())
    }
    pub(crate) fn begin_commission(&mut self,c:&County,id:&str,action:Action,end:i64,key:&str)->Result<(),Refusal>{
        let Action::Work{point,stock,asked,..}=&action else{return Err(REFUSED)};
        self.check_commission(c,key,id,point,stock,i128::from(*asked))?;
        self.begin(c,id,action,end)?;
        self.actors.get_mut(id).unwrap().activity.as_mut().unwrap().obligation=Some(key.to_owned());
        Ok(())
    }
    pub(crate) fn record_draw(&mut self,key:String,n:i64){
        let row=self.obligations.live.get_mut(&key).expect("checked commission");
        row.remaining-=n;
        if self.metrics.flow{eprintln!("DRAW {}",json!([self.minute,key,n,row.remaining]));}
    }
    pub(super) fn verify_agreements(&self,c:&County)->Result<(),String>{
        let mut locks=BTreeMap::new();
        if self.next_agreement()!=self.obligations.live.values().map(Agreement::due).min(){return Err("agreement clock".into());}
        self.obligations.verify_index()?;
        for (id,r) in &self.obligations.live{
            let valid=|who:&str|self.actors.find(who).is_some()&&!self.actors[who].lost;
            if id!=&r.id||!valid(&r.issuer)||r.deliver.receiver!=r.issuer||r.check_time(self.minute).is_err()||r.expired||!c.places.contains_key(&r.place)||
                r.counterparty.as_ref().is_some_and(|p|!valid(p)||p==&r.issuer)||
                r.status!=if r.counterparty.is_some(){"active"}else{"open"}||
                r.deadline_minute.is_some()!=r.counterparty.is_some()||r.reward.qty<=0||r.deliver.qty<=0||
                !(0..=r.deliver.qty).contains(&r.remaining)||r.deliver.source.is_none()&&r.remaining!=0||r.deliver.source.as_ref().is_some_and(|p|!self.grantable(c,&r.issuer,p,&r.deliver.resource)){
                return Err(format!("invalid obligation {id}"));
            }
            if let Some(key)=&r.reward.account{
                if r.reward.purpose.is_none()||locks.insert((&r.issuer,key),(&r.reward.resource,i128::from(r.reward.qty))).is_some(){return Err("duplicate escrow".into());}
            }else if r.reward.qty>=r.deliver.qty||r.reward.resource!=r.deliver.resource{return Err("invalid share".into());}
        }
        for (holder,rows) in self.ledger.goods(){
            for (key,lot) in rows{
                if lot.purpose==c.parameters.escrow&&(lot.spendable||locks.remove(&(holder,key))!=Some((&lot.resource,lot.qty))){return Err("orphan escrow".into());}
            }
        }
        if !locks.is_empty()||self.obligations.history.iter().any(|r|r.remaining!=0||
            r.closed_at_minute.is_none_or(|t|t<r.created_at_minute||t>self.minute)||
            !matches!(r.status.as_str(),"fulfilled"|"cancelled"|"breached")||
            r.expired&&(r.status!="cancelled"||r.counterparty.is_some()||r.closed_at_minute.is_none_or(|t|t<r.due()))||
            !c.places.contains_key(&r.place)||!c.items.contains_key(&r.deliver.resource)||!c.items.contains_key(&r.reward.resource)||
            r.deliver.qty<=0||r.reward.qty<=0||self.actors.find(&r.issuer).is_none()||
            r.counterparty.as_ref().is_some_and(|p|p==&r.issuer||self.actors.find(p).is_none())
        ){return Err("invalid closed agreement or missing escrow".into());}
        Ok(())
    }
}

#[test]
fn agreement_index_matches_scan_across_changes_and_reload(){
    let open=|key:&str,issuer:&str,site:&str|Agreement{
        id:key.into(),issuer:issuer.into(),counterparty:None,place:site.into(),
        deliver:Delivery{resource:"cargo".into(),qty:4,source:Some("source".into()),receiver:issuer.into()},
        reward:Reward{resource:"cargo".into(),qty:1,account:None,purpose:None},
        remaining:4,created_at_minute:0,expires_at_minute:20,duration:30,deadline_minute:None,
        status:"open".into(),closed_at_minute:None,expired:false,
    };
    let compare=|book:&Book|{
        book.verify_index().unwrap();
        assert_eq!(book.expiry,book.live.values().map(Agreement::due).min());
        for id in ["a","b","c","d"]{
            for site in ["near","far","elsewhere"]{
                for away in [false,true]{
                    for now in [10,19,20,21,39,40]{
                        let actual:Vec<_>=book.known(id,site,away,now).map(|r|&r.id).collect();
                        let scan:Vec<_>=book.live.values().filter(|r|r.check_time(now).is_ok()&&
                            (r.party(id)||r.status=="open"&&!away&&r.place==site)).map(|r|&r.id).collect();
                        assert_eq!(actual,scan);
                    }
                }
            }
        }
    };
    let mut book=Book::default();
    compare(&book);
    for row in [open("2","a","near"),open("10","b","near"),open("3","c","far")]{
        book.record(row,true);
        compare(&book);
    }
    let keys:Vec<_>=book.known("a","near",false,10).map(|r|r.id.as_str()).collect();
    assert_eq!(keys,["10","2"]);
    let accept=|book:&mut Book,key:&str|{
        let mut r=book.live[key].clone();
        r.counterparty=Some("d".into());
        r.deadline_minute=Some(40);
        r.status="active".into();
        book.record(r,true);
        compare(book);
    };
    accept(&mut book,"2");
    book.live.get_mut("2").unwrap().remaining=0;
    compare(&book);
    let saved=serde_json::to_value(&book).unwrap();
    assert!(saved.get("lookup").is_none());
    let mut book:Book=serde_json::from_value(saved).unwrap();
    assert!(book.lookup.public.is_empty()&&book.lookup.parties.is_empty());
    book.restore();
    compare(&book);
    book.lookup.parties.get_mut("d").unwrap().remove("2");
    assert!(book.verify_index().is_err());
    book.restore();
    book.lookup.public.get_mut("near").unwrap().insert("2".into());
    assert!(book.verify_index().is_err());
    book.restore();
    compare(&book);
    accept(&mut book,"3");
    book.record(open("1","a","near"),true);
    for (key,status,expired) in [("2","fulfilled",false),("10","cancelled",false),
            ("1","cancelled",true),("3","breached",false)]{
        let mut r=book.live[key].clone();
        r.closed_at_minute=Some(if expired||status=="breached"{r.due()}else{15});
        r.status=status.into();
        r.expired=expired;
        r.remaining=0;
        book.record(r,false);
        compare(&book);
    }
    assert_eq!(book.history.len(),4);
    assert!(book.lookup.public.is_empty()&&book.lookup.parties.is_empty());
}
