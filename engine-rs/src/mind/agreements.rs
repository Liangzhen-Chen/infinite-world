use super::*;
use crate::{index::Whom,memory::Order};

pub(super) enum Step{
    Commit(&'static str,Selection),
    Go(Action,i64),
    Submit(Selection,i64),
    Seek(Action,i64,(Site,usize)),
    Meet(i64),
    Work(Action,i64,String),
}

// 表由一次择约调用持有。包括不可达在内的结果只在此次投影内有效。
fn reuse<K:PartialEq,V>(rows:&mut Vec<(K,V)>,key:K,compute:impl FnOnce()->V)->&V{
    let i=rows.iter().position(|(k,_)|*k==key).unwrap_or_else(||{
        rows.push((key,compute()));
        rows.len()-1
    });
    &rows[i].1
}

impl Belief<'_>{
    // 只从当下实际能吃喝的份量中选。随身交付批次的约定量不能提前吃掉。
    fn meal_before_return(&self,held:Option<(&str,i64)>)->Option<Step>{
        let mut best=None;
        for (i,n) in self.view.body.needs.iter().enumerate(){
            if n.severity>0&&n.severity>=n.feel.unwrap_or(0){
                if let Some(choice)=self.local_relief(i,n,self.left(n),true,held){choice.consider(&mut best);}
            }
        }
        let Plan::Start(action,time)=best?.plan else{return None};
        Some(Step::Go(action,time))
    }

    fn revisit_at(&self,due:i64)->i64{
        let now=self.view.minute;
        self.idle_delay().filter(|&t|t>0).or_else(||self.next_need())
            .map_or(due,|t|due.min(now+t.max(1)))
    }

    // 双方已当面，交割只差对方醒来的一刻。撑不到例行复核时把等候折短，
    // 等完仍须够单程走到最近补给点；连这点余量都没有，仍照原时刻判为等不起。
    fn handoff_at(&self,due:i64)->i64{
        let now=self.view.minute;
        let usual=self.revisit_at(due);
        if self.affords(usual-now){return usual;}
        // affords 按往返两倍计，单程因此折半。
        let road=self.view.body.needs.iter().enumerate().filter(|(_,n)|n.lethal.is_some()&&n.awake>0).filter_map(|(i,_)|
            self.trips.iter().filter(|t|!t.hidden&&self.known_at(t,i).is_some()).map(|t|t.minutes).min()).max().unwrap_or(0);
        std::iter::successors(Some((usual-now)/2),|&dt|Some(dt/2)).take_while(|&dt|dt>0)
            .find(|&dt|self.affords(dt.max((dt+road+1)/2))).map_or(usual,|dt|now+dt)
    }

    // 远道来到补给点，喝饱一肚子却仍觉得渴，就歇到胃里腾得出解渴的量再喝一次。
    // 只在比回场后再跑一趟省时、且来得及返场时才歇，不带着渴意空跑。
    fn refill(&self,c:&County,pos:&Cell,place:&str,due:i64)->Option<Step>{
        let v=&self.view;
        let now=v.minute;
        let wait=v.body.needs.iter().filter(|n|n.lethal.is_some()&&n.feel.is_some_and(|f|n.severity>=f)).filter_map(|n|{
            let item=v.here.iter().filter(|s|s.row.facility&&s.available>0).map(|s|&self.items[&s.row.product])
                .find(|it|it.supply[&v.body.species].get(&n.id).is_some_and(|&q|q>0))?;
            let piece=ratio(item.supply[&v.body.species][&n.id],UNIT,n.reserve);
            if piece<=0{return None;}
            let qty=ceiling(i128::from(n.severity-n.feel?+1),piece);
            let room=(qty*item.volumes.values().sum::<i64>()).min(v.body.stomach);
            let back=self.return_time(c,v.site,pos,place,0,0)?;
            let drink=ceiling(i128::from(qty)*i128::from(item.mass),self.parameters.pace[item.volumes.keys().next()?]);
            let last=(2*back).min(due-now-back-drink);
            (1..last).find(|&t|v.body.room(now+t,&self.parameters.emptying)>=room)
        }).min()?;
        self.affords(wait).then_some(Step::Meet(now+wait))
    }

    // 去交割地途中或等人期间，只绕行本人已知、能直接摄入且来得及回场的补给点。
    fn meeting_break(&self,c:&County,place:&str,due:i64)->Option<Step>{
        let v=&self.view;
        let mut best=None;
        let mut wait_until=due;
        for (i,n) in v.body.needs.iter().enumerate(){
            if n.severity<=0||n.severity<n.feel.unwrap_or(0){continue;}
            for t in &self.trips{
                if t.place==place||t.hidden||!self.affords(t.minutes){continue;}
                let Some(name)=self.known_at(t,i) else{continue};
                if !t.products.contains(&name)||!c.geo.direct[t.site.0].iter().any(|&tap|{
                    let row=c.geo.source(tap).1;
                    row.facility&&row.product==name
                }){continue;}
                let Some((_,time,gain))=self.portion(i,&self.items[name],i128::MAX) else{continue};
                let Ok((back,_))=c.walk_in(self.cap.travel(),t.place,&t.landing,place,v.minute+t.minutes+time,v.speed) else{continue};
                let cost=t.minutes+time+back.max(1);
                if cost>=due-v.minute{continue;}
                // 已返场且未到第一档，先候场，到档再去补给。远处的补给点刚用过也赶不及在档前再往返，
                // 不能一有感觉就走，否则双方总在路上错过。急需、途中及到井后优先补给。
                if v.site==place&&n.marks.first().is_some_and(|&m|n.severity<m)&&self.affords(self.left(n)+cost){
                    wait_until=wait_until.min(v.minute+self.left(n));
                    continue;
                }
                Choice::select(&mut best,gain.into(),i128::from(cost)*i128::from(self.left(n)),||{
                    let walk=Action::Walk{place:t.place.into(),landing:t.landing.clone()};
                    (Some((t.site,i)),Plan::Start(walk,t.minutes))
                });
            }
        }
        if best.is_none()&&wait_until<due{
            let wake=wait_until.min(self.revisit_at(due));
            return self.affords(wake-v.minute).then_some(Step::Meet(wake));
        }
        let choice=best?;
        let Plan::Start(action,time)=choice.plan else{return None};
        Some(Step::Seek(action,time,choice.goal?))
    }

    // 在住处逐批放下可卸的持货，每次重新核算收货后的负重。
    fn make_room(&self)->Option<Step>{
        let v=&self.view;
        let &(key,lot)=v.lots.iter().filter(|(k,l)|l.can_put(v.id,self.parameters,self.products)
            &&self.sale_lot(k,l)&&l.good.is_some_and(|g|!self.job_uses(g)&&!self.products.medium[g.0]))
            .max_by_key(|(_,l)|l.qty*i128::from(self.items[&l.resource].mass))?;
        let put=Action::Stow{direction:crate::data::Direction::Put,owner:v.id.into(),key:key.clone(),
            qty:lot.qty.try_into().ok()?,to:v.body.household.first().cloned()};
        Some(Step::Go(put,self.parameters.stow_minutes))
    }
}

impl Belief<'_>{
    fn draw_time(&self,c:&County,point:&str,name:&str,n:i64)->Option<i64>{
        let row=c.sources.get(point)?.iter().find(|s|s.product==name&&!s.vessel&&!s.facility)?;
        let rate=c.parameters.methods.values().find(|m|m.kinds.contains(&row.kind))?.rate;
        Some(ceiling(i128::from(n)*i128::from(self.items[name].mass),rate))
    }

    // 回程时间按交割地、出发时刻和携货速度核算，不假定两程等长。
    fn return_time(&self,c:&County,from:&str,cell:&Cell,place:&str,after:i64,extra:i128)->Option<i64>{
        if from==place{return Some(0);}
        let speed=self.view.motion.speed(&c.parameters.speed,c.scale,self.carried_mass()+extra);
        let (time,_)=c.walk_in(self.cap.travel(),from,cell,place,self.view.minute.checked_add(after)?,speed).ok()?;
        Some(time.max(1))
    }

    fn outward(&self,c:&County,pos:&Cell,point:&str)->Option<(i64,Cell)>{
        let v=&self.view;
        let speed=v.motion.speed(&c.parameters.speed,c.scale,self.carried_mass());
        c.walk_in(self.cap.travel(),v.site,pos,point,v.minute,speed).ok()
    }

    fn assignment_from(&self,c:&County,point:&str,name:&str,n:i64,outward:&(i64,Cell))->Option<i64>{
        let (out,landing)=outward;
        let dt=(*out).max(1).checked_add(self.draw_time(c,point,name,n)?)?;
        dt.checked_add(self.return_time(c,point,landing,self.view.site,dt,i128::from(n)*i128::from(self.items[name].mass))?)
    }

    fn assignment_time(&self,c:&County,pos:&Cell,point:&str,name:&str,n:i64)->Option<i64>{
        self.assignment_from(c,point,name,n,&self.outward(c,pos,point)?)
    }

    // 未指定来源的委托和市场求购共用库存底线、加工耗料和保留价。
    // 返回第一步及预计交付总时间。到下一地点时只用重新观察到的批次。
    fn provision(&self,c:&County,pos:&Cell,o:Order)->Option<(Option<Step>,i64)>{
        let v=&self.view;
        let place=c.geo.name(o.site);
        let name=self.products.name(o.want);
        let qty=i128::from(o.count);
        let mass=qty*i128::from(c.items[name].mass);
        let fits=|time:i64|time<o.expires-v.minute&&self.affords(time);
        let sale=|dt|fits(dt)&&self.may_sell(o,&[(o.want,-qty)],dt);
        if v.lots.iter().any(|(k,l)|l.resource==name&&l.qty>=qty&&self.sale_lot(k,l))&&sale(0){
            return Some((None,0));
        }
        if self.unslowed(name,qty)<qty{return None;}
        let pick=c.parameters.stow_minutes;
        for (i,(key,l)) in v.lots.iter().enumerate(){
            if l.place.is_none()||l.resource!=name||l.qty<qty||!self.sale_stock(i){continue;}
            let dt=pick.checked_add(self.return_time(c,v.site,pos,place,pick,mass)?)?;
            if sale(dt){
                let action=Action::Stow{direction:crate::data::Direction::Pick,owner:l.owner.clone(),key:(*key).clone(),qty:o.count,to:None};
                return Some((Some(Step::Go(action,pick)),dt));
            }
        }
        for &(home,obs) in &v.recalled{
            if Some(home)!=self.residence||!obs.goods_seen.fresh(self.parameters,v.minute){continue;}
            if !obs.stored.iter().any(|l|l.spendable&&l.resource==name&&l.balance>=qty)&&
                !obs.household.iter().any(|&(g,n)|g==o.want&&n>=qty){continue;}
            let Some(t)=self.trips.iter().find(|t|t.place==home) else{continue};
            let out=t.minutes+pick;
            let Some(back)=self.return_time(c,home,&t.landing,place,out,mass) else{continue};
            if sale(out+back){
                let action=Action::Walk{place:home.into(),landing:t.landing.clone()};
                return Some((Some(Step::Go(action,t.minutes)),out+back));
            }
        }
        if let Some((Plan::Start(step,dt),total))=self.work_step(o){
            if fits(total){return Some((Some(Step::Go(step,dt)),total));}
        }
        let Plan::Start(step,dt)=self.gather(name,qty)? else{return None};
        let total=match &step{
            Action::Walk{place:point,landing}=>{
                let out=dt.checked_add(self.draw_time(c,point,name,o.count)?)?;
                out.checked_add(self.return_time(c,point,landing,place,out,mass)?)?
            }
            Action::Work{asked,..} if *asked>=o.count=>dt.checked_add(self.return_time(c,v.site,pos,place,dt,mass)?)?,
            _=>return None,
        };
        (fits(total)&&self.may_sell(o,&[],total)).then_some((Some(Step::Go(step,dt)),total))
    }

    fn terms(&self,c:&County,r:&crate::game::Agreement,seq:usize)->Option<Order>{
        let expires=match r.deadline_minute{Some(t)=>t,None=>self.view.minute.checked_add(r.duration)?};
        Some(Order{seq:seq as u64,site:c.geo.by_name[&r.place],expires,
            want:self.products.id[&r.deliver.resource],count:r.transfer_qty(),
            give:self.products.id[&r.reward.resource],qty:r.reward.qty})
    }

    // 工时折算为按当前保留价补回同样备货所需的日用成本。
    fn pays_for_time(&self,o:Order,dt:i64)->bool{
        if !self.products.medium[o.give.0]{return true;}
        let Some(cost)=self.ask(self.products.name(o.want),self.products.name(o.give),o.count.into()) else{return false};
        let budget=i128::from(o.qty)*i128::from(self.day);
        cost.checked_mul(i128::from(self.day)+i128::from(dt)).is_some_and(|price|price<=budget)
    }
}

impl Game{
    // 试算备具后这一步仍要去往何处。只交出地名，不交出整步行动。
    pub(crate) fn agreement_walk(&self,c:&County,id:impl Whom,b:&Belief<'_>)->Option<String>{
        let id=id.whom(self.actors());
        match self.agreement_step(c,id,b)?{Step::Go(Action::Walk{place,..},_)=>Some(place),_=>None}
    }

    pub(super) fn agreement_step(&self,c:&County,id:impl Whom,b:&Belief<'_>)->Option<Step>{
        let id=id.whom(self.actors());
        let v=&b.view;
        let _span=crate::phases::Phase::Agreements.start();
        let terms=b.agreements.iter().copied();
        let trip=|dest:&str|{
            let speed=v.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
            let (duration,landing)=c.walk_in(&self.travel,v.site,self.actors()[id].pos(),dest,v.minute,speed).ok()?;
            let dt=duration.max(1);
            b.affords(dt).then(||(Action::Walk{place:dest.to_owned(),landing},dt))
        };
        if let Some((seq,r))=terms.enumerate().find(|(_,r)|r.counterparty.as_deref()==Some(&id)){
            let d=&r.deliver;
            if r.remaining==0{
                let Some((key,_))=v.lots.iter().find(|(k,l)|b.sale_lot(k,l)&&self.delivery_lot(c,&id,k,r).is_ok()) else{
                    if d.source.is_some(){return None;}
                    let order=b.terms(c,r,seq)?;
                    return b.provision(c,self.actors()[id].pos(),order)?.0;
                };
                let due=r.deadline_minute?;
                if let Some(meal)=b.meal_before_return(Some((key,r.transfer_qty()))){return Some(meal);}
                if v.site!=r.place{
                    if let Some(step)=b.refill(c,self.actors()[id].pos(),&r.place,due){return Some(step);}
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                    let (a,t)=trip(&r.place)?;
                    return (v.minute+t<due).then_some(Step::Go(a,t));
                }
                if self.delivery_ready(c,&id,r).is_err(){
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                    let retry=b.revisit_at(due);
                    return b.affords(retry-v.minute).then_some(Step::Meet(retry));
                }
                let retry=b.handoff_at(due);
                let mut s=Selection::default();
                s.targets.insert("id".into(),r.id.clone());
                s.lot=Some((id.name().to_owned(),(*key).clone()));
                return b.affords(retry-v.minute).then_some(Step::Submit(s,retry));
            }
            let point=d.source.as_deref()?;
            if !v.here.iter().any(|x|x.point==point){
                let (a,t)=trip(point)?;
                return Some(Step::Go(a,t));
            }
            let &(mut draw,_,_,max)=match b.harvest(){Ok(rows)=>rows,Err(_)=>return None}.iter().find(|(a,_,name,_)|a.point==point&&*name==d.resource)?;
            draw.asked=r.remaining.min(max);
            let rate=c.parameters.methods[draw.method].rate;
            let dt=ceiling(i128::from(draw.asked)*i128::from(c.items[&d.resource].mass),rate);
            // 出工期间吃喝不了，撑不到收工就不开工。
            return (v.minute+dt<r.deadline_minute?&&b.affords(dt)).then(||Step::Work(draw.into(),dt,r.id.clone()));
        }
        if let Some(r)=b.agreements.iter().copied().find(|r|r.issuer==id.name()){
            if let Some(due)=r.deadline_minute{
                if let Some(meal)=b.meal_before_return(None){return Some(meal);}
                if r.share_due().is_some_and(|q|!self.can_receive_share(c,&id,&r.deliver.resource,q)){
                    let home=b.residence?;
                    if home==v.site{return b.make_room();}
                    let (a,t)=trip(home)?;
                    let Action::Walk{landing,..}=&a else{return None};
                    let ready=v.minute+t+c.parameters.stow_minutes;
                    let back=c.walk_in(&self.travel,home,landing,&r.place,ready,v.speed).ok()?.0;
                    return (ready+back.max(1)<due).then_some(Step::Go(a,t));
                }
                if v.site!=r.place{
                    if let Some(step)=b.refill(c,self.actors()[id].pos(),&r.place,due){return Some(step);}
                    let (a,t)=trip(&r.place)?;
                    return (v.minute+t<due).then_some(Step::Go(a,t));
                }
                let worker=self.actors().id(r.counterparty.as_deref()?);
                let met=self.actors().nearby(worker).is_some_and(|a|a.site()==&r.place&&!a.away());
                if !met{
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                }
                let retry=if met&&r.remaining==0{b.handoff_at(due)}else{b.revisit_at(due)};
                return b.affords(retry-v.minute).then_some(Step::Meet(retry));
            }
            let due=r.expires_at_minute;
            let dt=b.next_need().unwrap_or(due-v.minute).min(due-v.minute);
            return (v.site==r.place&&dt>0&&b.affords(dt)).then(||Step::Meet(v.minute+dt));
        }
        if b.recall.job().is_some()||self.actors()[id].visiting(){return None;}
        if b.recall.market!=Some(b.location)&&b.residence!=Some(v.site)&&b.agreements.is_empty(){return None;}
        if b.recall.market!=Some(b.location)&&v.body.needs.iter().enumerate().any(|(i,n)|
            n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&b.relief(i,n,b.left(n)).is_some()){return None;}
        let pos=self.actors()[id].pos();
        let mut candidates=Vec::new();
        let mut coin=None;
        let mut needs=Vec::new();
        let mut departures=Vec::new();
        for (seq,r) in b.agreements.iter().copied().filter(|r|r.status=="open"&&r.issuer!=id.name()).enumerate(){
            // 户内划拨酬金不能补家户缺口。只约束居民择单，不改变公开约定的可见范围。
            if self.actors().share_house(id.i(),self.actors().id(&r.issuer)){continue;}
            let Some(o)=b.terms(c,r,seq) else{continue};
            let dt=if let Some(point)=&r.deliver.source{
                // 分成没有托管，出工前要在现场见到接货人。公开告示仍按原规则展示和受理。
                if r.share_due().is_some()&&!self.people_here(v).any(|who|who==&r.issuer){continue;}
                if point==v.site||b.unslowed(&r.deliver.resource,r.deliver.qty.into())<i128::from(r.deliver.qty){continue;}
                let out=reuse(&mut departures,point.as_str(),||b.outward(c,pos,point));
                let Some(dt)=out.as_ref().and_then(|leg|b.assignment_from(c,point,&r.deliver.resource,r.deliver.qty,leg)) else{continue};
                if dt>=r.duration||!b.affords(dt){continue;}
                // 指定取用点提供原料，承约人出工，不从自家库里卖货。仍按本人缺粮或缺周转金择工。
                if *reuse(&mut needs,o.give,||b.needed_share(o.give))<=0&&(!c.products.medium[o.give.0]||b.payer){continue;}
                if r.share_due().is_some()&&b.lasts(o.give,o.qty.into())*i128::from(c.day)<i128::from(dt)*i128::from(UNIT){continue;}
                dt
            }else{
                let Some((_,dt))=b.provision(c,pos,o) else{continue};
                if !b.pays_for_time(o,dt){continue;}
                dt
            };
            if c.products.medium[o.give.0]&&coin.is_none_or(|g|o.give<g){coin=Some(o.give);}
            candidates.push((r,o,dt.max(1)));
        }
        if let Some((r,_,_))=candidates.into_iter().min_by(|(_,a,x),(_,bids,y)|b.worth(coin,*a,*x,*bids,*y)){
            let mut s=Selection::default();
            s.targets.insert("id".into(),r.id.clone());
            return Some(Step::Commit("obligation.accept",s));
        }
        if b.recall.market!=Some(b.location)&&b.residence!=Some(v.site){return None;}
        // 分成只用于填补生理缺口。先从物种补给表排除无法摄入的货种，
        // 可食用时仍按原始时间、本人库存及真实转授权复核。
        let food=c.products.nourishing.get(&v.body.species);
        for fact in b.recall.stock{
            let g=c.products.tap_good[fact.key.0];
            if food.is_some_and(|row|!row[g.0]){continue;}
            if fact.value<=0||!fact.time.fresh(&c.parameters,v.minute){continue;}
            let (point,row)=c.geo.source(fact.key);
            if v.here.iter().any(|x|x.point==point)||!c.items.get(&row.product).is_some_and(|it|it.trade)||
                !self.grantable(c,id,point,&row.product){continue;}
            let daily=i128::from(b.needed_share(g));
            if daily<=0{continue;}
            let Some((missing,urgency))=b.shortage(g) else{continue};
            let cap=b.unslowed(&row.product,fact.value);
            if fact.value<=cap{continue;}
            let target=missing.min(daily);
            let Ok(qty)=i64::try_from(cap.min(target+daily)) else{continue};
            if qty<=1{continue;}
            let Some(dt)=b.assignment_time(c,pos,point,&row.product,qty) else{continue};
            let cycle=c.parameters.market.period_days.checked_mul(c.day)?;
            // 急单至少给一次招募和往返的时间，缺口较小可以等下一集。
            let span=dt+c.parameters.expiry;
            let interval=span+ratio((cycle-span).max(0),UNIT-urgency,UNIT);
            let last_open=b.hours.0-cycle;
            let since=(v.minute-interval).max(last_open).max(fact.time.minute).min(v.minute-1);
            if self.previously_unfilled(&id,v.site,point,&row.product,since){continue;}
            let mut s=Selection::default();
            s.targets.extend([("source".into(),point.into()),("want".into(),row.product.clone())]);
            // 铜钱先扣本人挂单已承诺的份额。按本地行情与缺口紧迫度报价，不动最后的周转金。
            let cash=v.lots.iter().find_map(|(key,l)|{
                if !b.sale_lot(key,l)||!c.products.medium[l.good?.0]{return None;}
                let held=v.offers.iter().filter(|o|o.mine&&o.give==l.resource).map(|o|i128::from(o.qty)).sum::<i128>();
                let wallet=l.qty-held;
                if wallet<=1{return None;}
                let price=b.prior(&row.product,&l.resource,qty.into(),false)?;
                let limit=price+i128::from(ceiling(price*i128::from(dt),c.parameters.expiry));
                let amount=exchange::bid_total(wallet,qty.into(),missing.max(qty.into()),Some(price),urgency).min(limit);
                if amount<price||amount>=wallet{return None;}
                Some(((*key).clone(),i64::try_from(amount).ok()?))
            });
            let reward=if let Some((key,pay))=cash{
                s.lot=Some((id.name().into(),key));
                pay
            }else{
                // 净留份额随缺口增加，劳务份额随搬运耗时、紧迫度和本地价差增加。
                let premium=b.recall.currencies.iter().filter_map(|&currency|{
                    let coin=b.products.name(currency);
                    let bid=b.prior(&row.product,coin,qty.into(),false)?;
                    let ask=b.ask(&row.product,coin,qty.into())?;
                    Some((ask-bid).max(0)*daily/ask.max(1))
                }).max().unwrap_or(0);
                let effort=daily*i128::from(dt)/i128::from(c.day);
                let fee=effort+daily*i128::from(urgency)/i128::from(UNIT)+premium;
                ((i128::from(qty)*fee/(target+fee)) as i64).clamp(1,qty-1)
            };
            let minutes=span+ratio((b.hours.0-v.minute-span).max(0),UNIT-urgency,UNIT);
            let duration=span+ceiling(i128::from(qty)*i128::from(dt),daily as i64);
            s.numbers.extend([("qty".into(),qty),("reward".into(),reward),("minutes".into(),minutes),("duration".into(),duration)]);
            return Some(Step::Commit("obligation.post",s));
        }
        None
    }
}

#[cfg(test)]
mod engine_hardening_013a;
#[cfg(test)]
mod obligation_1791;
