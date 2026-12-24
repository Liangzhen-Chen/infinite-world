//! 过境节点与县内使用同一本实物账。铺开九省三十一郡后，用相邻县郡的仓户
//! 代替开局外仓，过界交接、行脚、挂牌、约定与成交仍然走这里的接口。
use super::*;
use crate::{ledger::Source,trade::Listing};
use serde::Deserialize;
#[cfg(test)]
mod baishi_town_013b;

#[derive(Deserialize)]
pub(crate) struct Member{pub(crate) id:String,wage:Option<String>}
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct Route{
    node:String,gate:String,currency:String,pub(crate) journey_days:i64,recruit_share:[i64;2],
    warehouse:Table<i64>,equipment:Table<i64>,pub(crate) party:Vec<Member>,
    loads:Table<i64>,pub(crate) supply:Table<[i64;2]>,demand:Table<[i64;2]>,
    #[serde(default)]
    demand_loads:Option<i64>,
}
impl Route{
    fn loadout(&self)->Option<Table<i64>>{
        let mut wanted=self.equipment.clone();
        // 按货单带整份货，未指定份数时只带一笔。与开局验仓、负重校验共用清单。
        let loads=self.demand_loads.unwrap_or(1);
        if loads<1{return None;}
        let cash=self.demand.values().try_fold(0i64,|total,[p,_]|total.checked_add(*p))?.checked_mul(loads)?;
        if cash>0{wanted.insert(self.currency.clone(),cash);}
        for (name,[_,n]) in &self.supply{
            let q=wanted.entry(name.clone()).or_default();
            *q=q.checked_add(n.checked_mul(self.loads.get(name).copied().unwrap_or(1))?)?;
        }
        Some(wanted)
    }
    pub(crate) fn arrival(&self,c:&County,start:i64)->i64{
        // 走完县外路程后赶下一集。集日从子夜入境，余下县内路程按负重实走。
        let day=start/c.day+i64::from(start%c.day!=0)+self.journey_days;
        let period=c.parameters.market.period_days;
        (day+period-1)/period*period*c.day
    }
}
impl County{
    pub(crate) fn validate_routes(&self)->Result<(),Box<dyn std::error::Error>>{
        let mut nodes=BTreeSet::new();
        for (i,r) in self.routes.iter().enumerate(){
            let [part,total]=r.recruit_share;
            if part<=0||part>=total||!nodes.insert(&r.node)||self.visitors.contains_key(&r.node)||self.residents.contains_key(&r.node)
                ||!self.places.contains_key(&r.gate)||r.journey_days<=0||r.equipment.contains_key(&r.currency)
                ||!self.items.get(&r.currency).is_some_and(|it|it.medium)||r.party.is_empty()
                ||r.party.iter().any(|p|self.visitors.get(&p.id).and_then(|v|v.route)!=Some(i))
                ||r.supply.iter().chain(&r.demand).any(|(n,[p,q])|*p<=0||*q<=0||self.items.get(n).is_none_or(|it|!it.trade||it.medium))
                ||r.equipment.iter().any(|(n,q)|*q<=0||!r.warehouse.contains_key(n))
                ||r.loads.iter().any(|(k,n)|*n<1||!r.supply.contains_key(k))
                ||r.supply.keys().any(|n|r.demand.contains_key(n)||!r.warehouse.contains_key(n)){
                return Err("invalid external market".into());
            }
            let load=r.loadout().ok_or("invalid cargo quantity")?;
            let mut mass=0i128;
            for (k,n) in &load{
                if i128::from(*n)*r.party.len() as i128>i128::from(*r.warehouse.get(k).ok_or("missing cargo")?){
                    return Err("insufficient opening cargo".into());
                }
                mass=mass.checked_add(i128::from(self.items[k].mass)*i128::from(*n)).ok_or("invalid cargo mass")?;
            }
            for p in &r.party{
                if p.wage.as_ref().is_some_and(|k|!r.supply.contains_key(k)){
                    return Err("porter wage must be carried freight".into());
                }
                let t=&self.visitors[&p.id];
                let body=t.body.starting_body();
                let motion=body.motion(self,None);
                let speed=motion.speed(&self.parameters.speed,self.scale,mass);
                let dest=t.market.as_deref().ok_or("missing market")?;
                if mass>i128::from(motion.capacity)||self.walk(&r.gate,&t.pos,dest,r.arrival(self,self.at),speed).is_err(){
                    return Err("unreachable external market".into());
                }
            }
        }
        Ok(())
    }
    pub(crate) fn expected_visitors(&self,now:i64)->usize{
        self.routes.iter().filter(|r|now>=r.arrival(self,self.at)).map(|r|r.party.len()).sum()
    }
}
#[derive(Clone,Serialize,Deserialize)]
pub(super) struct Visit{
    first:i64,entered:i64,departed:Option<i64>,
    hired:bool,trips:i64,imports:Table<i64>,exports:Table<i64>,
}
impl Actor{
    pub(crate) fn departure(&self,c:&County)->Option<i64>{self.visit.as_ref().map(|v|v.entered+c.parameters.market.close_minute)}
    pub(crate) fn first_arrival(&self)->Option<i64>{self.visit.as_ref().map(|v|v.first)}
    pub(crate) fn outside(&self)->bool{self.visit.as_ref().is_some_and(|v|v.departed.is_some())}
}

impl Game{
    fn caravan_return(c:&County,memo:&crate::travel::TravelMemo,r:&Route,site:&str,pos:&Cell,motion:crate::motion::Motion,close:i64,until:i64,mass:i128)->Result<(),Refusal>{
        if mass>i128::from(motion.capacity){return Err("why_too_heavy");}
        let speed=motion.speed(&c.parameters.speed,c.scale,mass);
        let (dt,_)=c.walk_in(memo,site,pos,&r.gate,close,speed).map_err(|why|if why==DENIED{"why_too_heavy"}else{why})?;
        if close.checked_add(dt).is_none_or(|due|due>=until){return Err("why_too_heavy");}
        Ok(())
    }

    // 行商按交割后的实际携重和当前体能核算散集回程，居民沿用原来的准入。
    pub(crate) fn caravan_exchange(&self,c:&County,id:&str,mass:i128)->Result<(),Refusal>{
        self.caravan_exchange_motion(c,id,mass,self.actors[id].effective_motion(c,self.minute))
    }
    pub(crate) fn caravan_exchange_motion(&self,c:&County,id:&str,mass:i128,motion:crate::motion::Motion)->Result<(),Refusal>{
        let a=&self.actors[id];
        let Some(close)=a.departure(c) else{return Ok(());};
        let r=&c.routes[c.visitors[id].route.ok_or(UNKNOWN)?];
        Self::caravan_return(c,&self.travel,r,a.site(),a.pos(),motion,close,a.visit.as_ref().unwrap().entered+c.day,mass)
    }

    pub(crate) fn caravan_continuation(&self,c:&County,id:&str)->bool{
        let Some(t)=c.visitors.get(id) else{return false;};
        let Some(r)=t.route.and_then(|i|c.routes.get(i)) else{return false;};
        !self.caravan_offers(c,id,r).is_empty()
    }

    fn caravan_offers(&self,c:&County,id:&str,r:&Route)->Vec<(bool,Listing)>{
        let mut offers=vec![];
        let mut free=std::collections::BTreeMap::new();
        for l in self.ledger.carried(id).filter(|l|l.spendable){
            *free.entry(l.resource.as_str()).or_insert(0i128)+=l.qty;
        }
        let mut listed=BTreeSet::new();
        for (k,l) in self.ledger.held(id){
            if !l.spendable||!self.can_pay(c,id,k,l){continue;}
            if let Some(&[price,n])=r.supply.get(&l.resource){
                if !listed.contains(&l.resource)&&l.qty>=i128::from(n)&&
                    free[l.resource.as_str()]>=i128::from(n)+i128::from(r.equipment.get(&l.resource).copied().unwrap_or(0))&&
                    self.mobile_exchange(c,id,k,n,&r.currency,price+1,true).is_ok(){
                    listed.insert(l.resource.clone());
                    offers.push((false,Listing::new(k,&r.currency,n,price+1)));
                }
            }else if l.resource==r.currency{
                for (good,&[price,n]) in &r.demand{
                    if price>1&&l.qty>=i128::from(price-1)&&self.mobile_exchange(c,id,k,price-1,good,n,false).is_ok(){
                        offers.push((true,Listing::new(k,good,price-1,n)));
                    }
                }
            }
        }
        offers
    }

    // 每一腿都有来源和收方。节点不是资源生成器，县内流出统计只包括真实消耗。
    fn border(&mut self,c:&County,id:&str,r:&Route,enter:bool,entry:Option<Actor>)->Result<bool,Refusal>{
        let (from,to)=if enter{(r.node.as_str(),id)}else{(id,r.node.as_str())};
        let mut wanted=if enter{r.loadout().ok_or(UNKNOWN)?}else{Table::new()};
        let mut legs=vec![];
        let mut pieces=vec![];
        let a=entry.as_ref().unwrap_or_else(||&self.actors[id]);
        let mut room=i128::from(a.motion(c,&a.body).capacity);
        if enter{
            if r.equipment.iter().any(|(good,n)|self.ledger.held(from)
                .filter(|(_,l)|l.resource==*good).map(|(_,l)|l.qty).sum::<i128>()<i128::from(*n)){
                return Ok(false);
            }
            // 装备先留全；体能下降时只减少商业货量，不能把装水器具和随队饮食挤掉。
            let gear=r.equipment.iter().map(|(good,n)|i128::from(*n)*i128::from(c.items[good].mass)).sum::<i128>();
            if gear>room{return Ok(false);}
            let motion=a.motion(c,&a.body);
            let market=c.visitors[id].market.as_deref().ok_or(UNKNOWN)?;
            let close=self.minute+c.parameters.market.close_minute;
            let fits=|mass|{
                let speed=motion.speed(&c.parameters.speed,c.scale,mass);
                let (dt,landing)=c.walk_in(&self.travel,a.site(),a.pos(),market,self.minute,speed)
                    .map_err(|why|if why==DENIED{"why_too_heavy"}else{why})?;
                if self.minute+dt>=close{return Err("why_too_heavy");}
                Self::caravan_return(c,&self.travel,r,market,&landing,motion,close,self.minute+c.day,mass)
            };
            match fits(gear){Ok(())=>{},Err("why_too_heavy")=>return Ok(false),Err(why)=>return Err(why)}
            // 搜索始终保留已实走核验通过的下界，货量向下取整后仍重新核验。
            let (mut low,mut high)=(gear,room);
            while low<high{
                let middle=low+(high-low+1)/2;
                match fits(middle){Ok(())=>low=middle,Err("why_too_heavy")=>high=middle-1,Err(why)=>return Err(why)}
            }
            room=low;
            room-=gear;
            for (good,n) in &mut wanted{
                let equipment=r.equipment.get(good).copied().unwrap_or(0);
                let mass=i128::from(c.items[good].mass);
                let extra=i128::from(*n-equipment);
                let take=if mass>0{extra.min(room/mass)}else{extra};
                *n=equipment+i64::try_from(take).map_err(|_|UNKNOWN)?;
                room-=take*mass;
            }
            room=i128::from(a.motion(c,&a.body).capacity);
            let actual=wanted.iter().map(|(good,n)|i128::from(*n)*i128::from(c.items[good].mass)).sum::<i128>();
            match fits(actual){Ok(())=>{},Err("why_too_heavy")=>wanted=r.equipment.clone(),Err(why)=>return Err(why)}
        }
        for (key,l) in self.ledger.held(from){
            let qty=if enter{
                let Some(n)=wanted.get_mut(&l.resource) else{continue};
                let take=l.qty.min(i128::from(*n));
                *n-=take as i64;
                take
            }else{l.qty};
            if qty<=0{continue;}
            room-=i128::from(c.items[&l.resource].mass)*qty;
            if enter&&room<0{return Err(DENIED);}
            if l.instance.is_some(){pieces.push((key.clone(),l.resource.clone()));}
            legs.push(Leg{from:Source::Lot(from.into(),key.clone()),resource:l.resource.clone(),qty,to:Some((to.into(),None))});
        }
        let carry=c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?;
        self.ledger.check_post(c,&legs)?;
        if let Some(a)=entry{
            if let Some(old)=self.actors.get_mut(id){*old=a;}
            else{
                self.actors.append(id.to_owned(),a);
                self.names=self.actors.ids().map(|i|self.actors.name(i).to_owned()).collect();
            }
        }
        self.post(c,&legs)?;
        // 衣物与货物均取自外仓。按真实件号穿上随队装备，货样保留在手，离境统一卸回。
        let mut equipment=r.equipment.clone();
        for (key,name) in pieces{
            let held=if enter{
                let lot=&self.ledger.goods()[to][&key];
                let slot=c.wearable(lot).filter(|_|c.usage.rules.get(&name).is_some_and(|v|v.days));
                let worn=slot.filter(|_|equipment.get_mut(&name).is_some_and(|n|{
                    if *n<=0{return false;}*n-=1;true
                }));
                Some(worn.unwrap_or(carry).to_owned())
            }else{None};
            self.set_holding(c,id,to,&key,held)?;
        }
        let visit=self.actors.get_mut(id).unwrap().visit.as_mut().unwrap();
        let register=if enter{&mut visit.imports}else{&mut visit.exports};
        for leg in &legs{
            *register.entry(leg.resource.clone()).or_default()+=leg.qty as i64;
        }
        if self.metrics.flow{eprintln!("BORDER {}",json!([self.minute,from,to,legs]));}
        Ok(true)
    }

    pub(crate) fn crossings(&mut self,c:&County)->Result<(),Refusal>{
        let mut deferred=0;
        for (id,t) in &c.visitors{
            let r=&c.routes[t.route.ok_or(UNKNOWN)?];
            if let Some(a)=self.actors.find(id){
                if a.lost{continue;}
                let Some(out)=a.visit.as_ref().and_then(|v|v.departed) else{continue};
                if self.minute<r.arrival(c,out){continue;}
            }else{
                if self.minute<r.arrival(c,c.at){continue;}
            }
            // 缺装或体能不足的趟次只在下一集日重试，与首达和返程的到达序列一致。
            if self.minute%(c.parameters.market.period_days*c.day)!=0{
                if self.actors.find(id).is_none(){deferred+=1;}
                continue;
            }
            // 只暂存这一人的状态。账本装载核验通过后才安装人物、visit 和占位。
            let existing=self.actors.find(id).is_some();
            let mut a=if existing{
                let mut a=serde_json::from_value::<Actor>(serde_json::to_value(&self.actors[id]).map_err(|_|UNKNOWN)?).map_err(|_|UNKNOWN)?;
                a.family=self.actors[id].family.clone();
                a
            }else{
                let mut a=Self::from_entry(c,t);
                a.compile(c)?;
                a.visit=Some(Visit{first:self.minute,entered:self.minute,departed:None,hired:false,trips:0,imports:Table::new(),exports:Table::new()});
                a
            };
            c.growth.apply(&mut a.body,self.minute,Some(a.settled),c.scale);
            a.settled=self.minute;
            let v=a.visit.as_mut().unwrap();
            v.entered=self.minute;
            v.trips+=1;
            v.hired=false;
            v.departed=None;
            if !self.border(c,id,r,true,Some(a))?{
                if !existing{deferred+=1;}
                continue;
            }
            self.occupants.entry(r.gate.clone()).or_default().insert(id.clone());
            self.wake(id,self.minute);
        }
        // 只有实际调度过境才要求到齐，独立推进作物不触发过境。读档另核完整名册。
        if c.visitors.keys().filter(|id|self.actors.find(id).is_some()).count()+deferred!=c.expected_visitors(self.minute){return Err(UNKNOWN);}
        Ok(())
    }

    // 同一趟货只招一次工。报酬用一包在售实物或回售价扣最小币单位的现钱，全额托管，
    // 按商路表分配剩余集时，最迟散集退场前结清。
    fn hire_porter(&mut self,c:&County,id:&str,r:&Route,close:i64)->Result<(),Refusal>{
        let [part,total]=r.recruit_share;
        let span=(i128::from(close-self.minute)*i128::from(part)/i128::from(total)) as i64;
        let duration=close-self.minute-span;
        if span<=0||duration<=0||self.actors[id].visit.as_ref().unwrap().hired{return Ok(());}
        let sources=self.commission_sources(c,&self.perceive(c,id));
        for (point,items) in sources{
            if &point==self.actors[id].site(){continue;}
            for item in items{
                let Some(&[price,qty])=r.demand.get(&item) else{continue};
                if price<=1||!self.can_receive_share(c,id,&item,qty){continue;}
                let wage=r.party.iter().find(|p|p.id==id).ok_or(UNKNOWN)?.wage.as_deref();
                let (pay,n)=if let Some(cargo)=wage{
                    let [cost,n]=r.supply[cargo];
                    if cost>=price||self.ledger.carried(id).filter(|l|l.spendable&&l.resource==cargo).map(|l|l.qty).sum::<i128>()
                        <i128::from(n)+i128::from(r.equipment.get(cargo).copied().unwrap_or(0)){continue;}
                    (cargo,n)
                }else{(r.currency.as_str(),price-1)};
                let Some(key)=self.payment(id,pay,n) else{continue};
                let mut s=Selection::default();
                s.targets.extend([("source".into(),point.clone()),("want".into(),item)]);
                s.numbers.extend([("qty".into(),qty),("reward".into(),n),("minutes".into(),span),("duration".into(),duration)]);
                s.lot=Some((id.into(),key));
                self.mutate_obligation(c,id,"obligation.post",&s)?;
                self.actors.get_mut(id).unwrap().visit.as_mut().unwrap().hired=true;
                return Ok(());
            }
        }
        Ok(())
    }

    pub(crate) fn caravan_step(&mut self,c:&County,id:&str,alarm:Option<i64>)->Result<(),Refusal>{
        let t=&c.visitors[id];
        let r=&c.routes[t.route.ok_or(UNKNOWN)?];
        let a=&self.actors[id];
        let now=self.minute;
        let date=a.visit.as_ref().unwrap().entered;
        let open=date+c.parameters.market.open_minute;
        let close=date+c.parameters.market.close_minute;
        let returning=now>=close;
        let dest=if returning{&r.gate}else{t.market.as_ref().ok_or(UNKNOWN)?};
        if a.site()!=dest{
            let speed=a.motion(c,&a.body).speed(&c.parameters.speed,c.scale,self.ledger.mass(c,id));
            if let Ok((dt,landing))=c.walk_in(&self.travel,a.site(),a.pos(),dest,now,speed){
                return self.begin(c,id,Action::Walk{place:dest.clone(),landing},now+dt.max(1));
            }
            self.wake(id,now+alarm.unwrap_or(c.day));
            return Ok(());
        }
        if returning{
            self.withdraw(id);
            self.border(c,id,r,false,None)?;
            let i=self.actors.id(id);
            self.cancel_wake(i);
            let a=&mut self.actors[i];
            a.visit.as_mut().unwrap().departed=Some(now);
            a.anchor=None;
            let occupants=self.occupants.get_mut(dest).unwrap();
            occupants.remove(id);
            if occupants.is_empty(){self.occupants.remove(dest);}
            return Ok(());
        }
        if now>=open{
            #[cfg(test)]
            {self.metrics.at_stall.insert(id.into());}
            // 只吃当面可兑现、扣除外埠成本仍有盈余的单。成交复查双方实物和负重。
            let bids:Vec<_>=self.perceive(c,id).offers.iter().filter(|o|!o.mine&&!o.busy&&o.cannot().is_none()&&(
                o.give==r.currency&&r.supply.get(o.want).is_some_and(|[p,q]|
                    o.qty as i128*(*q as i128)>o.want_qty as i128*(*p as i128)&&
                    self.ledger.carried(id).filter(|l|l.spendable&&l.resource==o.want).map(|l|l.qty).sum::<i128>()>=
                        i128::from(o.want_qty+r.equipment.get(o.want).copied().unwrap_or(0)))||
                o.want==r.currency&&r.demand.get(o.give).is_some_and(|[p,q]|
                    o.qty as i128*(*p as i128)>o.want_qty as i128*(*q as i128))
            )&&self.payment(id,o.want,o.want_qty).is_some_and(|key|
                self.mobile_exchange(c,id,&key,o.want_qty,o.give,o.qty,false).is_ok()))
                .map(|o|o.id.to_owned()).collect();
            for key in bids{
                let mut s=Selection::default();
                s.targets.insert("offer".into(),key);
                let _=self.trade(c,id,"offer.accept",&s);
            }
            self.hire_porter(c,id,r,close)?;
            self.reconcile_after(c,id,self.caravan_offers(c,id,r),Some(close),false)?;
        }
        let next=if now<open{open}else{close};
        self.wake(id,alarm.map_or(next,|dt|next.min(now+dt.max(1))));
        Ok(())
    }

    #[cfg(test)]
    pub(crate) fn caravan_audit(&self,c:&County)->(i64,i64){
        let mut entries=0;
        let mut exits=0;
        for (id,t) in &c.visitors{
            let r=&c.routes[t.route.unwrap()];
            let first=r.arrival(c,c.at);
            if self.minute<first{assert!(self.actors.find(id).is_none());continue;}
            // 缺装或体能不足的首达顺延到下一集日，此前名下不得有任何实物。
            let Some(a)=self.actors.find(id) else{
                assert!(self.ledger.held(id).next().is_none(),"deferred {id} owns goods");
                continue;
            };
            let v=a.visit.as_ref().unwrap();
            assert!(!a.lost,"traveller died {id}");
            entries+=v.trips;
            exits+=v.trips-i64::from(v.departed.is_none());
            if let Some(out)=v.departed{
                assert!(out-v.entered<c.day&&self.minute<r.arrival(c,out),"delayed {id}");
                if out>=self.minute-c.day{assert!(self.metrics.at_stall.contains(id),"missed market {id}");}
            }else{
                assert!(self.minute-v.entered<c.day,"stranded {id} at {} {} {} {:?} {}",a.site(),v.entered,self.minute,a.wake,json!(a.activity));
                assert!(a.activity.is_some()||a.wake.is_some());
            }
        }
        (entries,exits)
    }

    #[cfg(test)]
    pub(crate) fn external_price(&self,c:&County,id:&str,good:&str,selling:bool,qty:i64,cash:i64){
        let r=&c.routes[c.visitors[id].route.unwrap()];
        let &[p,q]=if selling{&r.supply[good]}else{&r.demand[good]};
        let margin=i128::from(cash)*i128::from(q)-i128::from(p)*i128::from(qty);
        assert!(if selling{margin>0}else{margin<0},"{id} {good} {qty} for {cash}");
    }

    pub(super) fn verify_routes(&self,c:&County)->Result<(),String>{
        if self.actors.is_empty(){return Ok(());}
        for i in self.actors.ids(){
            if self.actors[i].visit.is_some()!=c.visitors.contains_key(self.actors.name(i)){return Err("visitor identity".into());}
        }
        for r in &c.routes{
            let mut remaining:Table<i128>=r.warehouse.iter().map(|(k,n)|(k.clone(),i128::from(*n))).collect();
            let first=r.arrival(c,c.at);
            for m in &r.party{
                let id=&m.id;
                let Some(a)=self.actors.find(id) else{continue};
                let v=a.visit.as_ref().ok_or("missing visit")?;
                let interval=r.arrival(c,first+1)-first;
                if v.first<first||v.first%(c.parameters.market.period_days*c.day)!=0
                    ||v.entered<v.first||v.entered>self.minute||v.trips<1
                    ||v.entered%(c.parameters.market.period_days*c.day)!=0||v.trips>1+(v.entered-v.first)/interval
                    ||(v.trips==1)!=(v.entered==v.first)
                    ||v.departed.is_some_and(|at|at<v.entered||at>self.minute||a.site()!=&r.gate
                        ||a.activity.is_some()||a.wake.is_some()||self.ledger.held(id).next().is_some()
                        ||self.posted(self.actors.id(id)).next().is_some()){return Err(format!("invalid crossing {id}"));}
                for (table,sign) in [(&v.imports,-1),(&v.exports,1)]{
                    for (k,q) in table{
                        if *q<=0||!c.items.contains_key(k){return Err("invalid manifest".into());}
                        *remaining.entry(k.clone()).or_default()+=i128::from(*q)*sign;
                    }
                }
            }
            for l in self.ledger.carried(&r.node){*remaining.entry(l.resource.clone()).or_default()-=l.qty;}
            if remaining.values().any(|n|*n!=0){return Err(format!("unbalanced node {}",r.node));}
        }
        Ok(())
    }
}
