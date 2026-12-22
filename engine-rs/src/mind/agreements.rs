use super::*;
use crate::memory::Order;

pub(super) enum Step{
    Commit(&'static str,Selection),
    Go(Action,i64),
    Submit(Selection,i64),
    Seek(Action,i64,(Site,usize)),
    Meet(i64),
    Work(Action,i64,String),
}

impl Belief<'_>{
    // 同一地点可有多个取用点。眼前以实见为准，不把没见过或过期等同于空。
    fn known_short(&self,c:&County,point:&str,good:&str,required:i64)->bool{
        let Some(site)=c.geo.by_name.get(point)else{return false;};
        let mut found=false;
        let mut total=0i128;
        for &tap in &c.geo.direct[site.0]{
            if c.geo.source(tap).1.product!=good{continue;}
            let Some(n)=self.view.here.iter().find(|s|s.tap==tap).map(|s|s.available)
                .or_else(||self.recall.draw(tap,self.parameters,self.view.minute))else{return false;};
            found=true;
            total=total.saturating_add(n);
        }
        found&&total<i128::from(required)
    }

    // 只从当下实际能吃喝的份量中选。随身交付批次的约定量不能提前吃掉。
    fn meal_before_return(&self,held:Option<(&str,i64)>,return_time:Option<i64>)->Option<Step>{
        let mut best=None;
        for (i,n) in self.view.body.needs.iter().enumerate(){
            if n.severity>0&&n.severity>=n.feel.unwrap_or(0){
                let left=self.left(n);
                if let Some(choice)=self.local_relief(i,n,left,true,held){
                    // 到井先饮。只有随身小份且能在身体警戒前到场时，才把这口留到交接后。
                    if return_time.is_some_and(|t|t<left)&&n.lethal.is_none()&&matches!(&choice.plan,
                        Plan::Start(Action::Ingest{from:Source::Lot(owner,_),..},1) if owner==self.view.id){continue;}
                    choice.consider(&mut best);
                }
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

    // 交割本身同步完成，另为对方到场后的通知留出一分钟。这里只排下次复核，不预扣水。
    fn drink_pause(&self,c:&County,pos:&Cell,place:&str,due:i64)->Option<Step>{
        let v=&self.view;
        if v.site==place||!v.body.meals.iter().any(|m|m.at==v.minute&&m.liters>0){return None;}
        let now=v.minute;
        let curve=&c.parameters.emptying;
        let wait=curve.next(&v.body.meals,now)?;
        let at=now.checked_add(wait)?;
        if wait<=0||at>=due||!c.parameters.motion[&v.body.species].always_conscious(){return None;}
        for tap in v.here.iter().filter(|s|s.row.facility&&s.row.vessel&&s.available>0){
            let item=&self.items[&tap.row.product];
            if !v.body.meals.iter().any(|m|m.at==now&&m.liters>0&&item.volumes.contains_key(&m.matter)){continue;}
            for (i,n) in v.body.needs.iter().enumerate(){
                if n.lethal.is_none()||n.awake<=0||n.feel.is_none_or(|feel|n.severity<feel)||self.nutrition_at(i,&tap.row.product)<=0{continue;}
                if v.body.serving(i,item,tap.available,self.room).is_some()
                    ||v.body.serving(i,item,tap.available,v.body.stomach).is_none(){continue;}
                let mut later=v.body.clone().into_owned();
                later.settle(wait,self.day,false);
                let (qty,_)=later.serving(i,item,tap.available,later.room(at,curve))?;
                let drink=ceiling(i128::from(qty)*i128::from(item.mass),self.parameters.pace[item.volumes.keys().next()?]);
                let out=wait.checked_add(drink)?;
                let back=self.return_time(c,v.site,pos,place,out,0)?;
                let span=out.checked_add(back)?.checked_add(1)?;
                if now.checked_add(span)?>=due||!self.affords(span)||self.next_need().is_some_and(|dt|dt<=span)
                    ||v.body.crisis(self.day,false).is_some_and(|dt|dt<=span){return None;}
                // 保守按全程没有喝到这口水推进，检查溢出、步速与返程安全。
                later.settle(span-wait,self.day,false);
                if later.fatal()||later.motion(c,None).speed(&c.parameters.speed,c.scale,self.carried_mass())<v.speed{return None;}
                return Some(Step::Meet(at.min(self.revisit_at(due))));
            }
        }
        None
    }

    // 有约者在可取用点已经解渴后才装随行份。只装本人到约期的缺额，不占用预留的交货空间。
    fn carry_for_meeting(&self,due:i64,back:i64,reserved:i128)->Option<Step>{
        let v=&self.view;
        let span=due-v.minute;
        if back<=0||span<=back||!self.affords(back){return None;}
        for &(mut draw,_,name,limit) in &self.harvest{
            if !self.products.needs_vessel(name){continue;}
            let item=&self.items[name];
            let count=v.body.needs.iter().enumerate().filter_map(|(i,n)|{
                if n.lethal.is_none()||n.awake<=0{return None;}
                let unit=self.nutrition_at(i,name);
                if unit<=0||n.reserve<=0{return None;}
                let piece=ratio(unit,UNIT,n.reserve);
                if piece<=0{return None;}
                let required=i128::from(n.severity)+i128::from(n.awake)*i128::from(span)/i128::from(self.day);
                let held=v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.spendable)
                    .map(|(_,l)|i128::from(ratio(self.nutrition_at(i,&l.resource),UNIT,n.reserve))*l.qty).sum::<i128>();
                (required>held).then(||ceiling(required-held,piece))
            }).max().unwrap_or(0);
            if count<=0||limit<count||self.spare(name)<i128::from(count){continue;}
            let mass=i128::from(count)*i128::from(item.mass);
            let after=self.carried_mass()+mass;
            if after+reserved>i128::from(v.motion.capacity)||self.unslowed(name,count.into())<count.into(){continue;}
            let dt=ceiling(mass,self.parameters.methods[draw.method].rate);
            if dt+back>=span||!self.affords(dt+back)||v.body.needs.iter().any(|n|n.awake>0&&self.left(n)<=dt){continue;}
            draw.asked=count;
            return Some(Step::Go(draw.into(),dt));
        }
        None
    }

    // 去交割地途中或等人期间，只绕行本人已知、能直接摄入且来得及回场的补给点。
    fn meeting_break(&self,c:&County,place:&str,due:i64)->Option<Step>{
        let v=&self.view;
        let mut best=None;
        let mut wait=None;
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
                let Ok((back,_))=c.walk(t.place,&t.landing,place,v.minute+t.minutes+time,v.speed) else{continue};
                let cost=t.minutes+time+back.max(1);
                if cost>=due-v.minute{continue;}
                // 仅在现场、轻度感知、还能完整往返时短候。身体闹钟和交付通知均可提早唤醒。
                if v.site==place&&n.feel.is_some()&&n.marks.first().is_some_and(|&m|n.severity<m){
                    let slack=(due-v.minute).min(self.left(n))-cost-1;
                    let dt=slack.min(self.revisit_at(due)-v.minute);
                    if dt>0&&self.affords(dt+cost)&&v.body.needs.iter().all(|m|m.awake<=0||self.left(m)>dt){
                        wait=Some(wait.map_or(dt,|prior:i64|prior.min(dt)));
                        continue;
                    }
                }
                Choice::select(&mut best,gain.into(),i128::from(cost)*i128::from(self.left(n)),||{
                    let walk=Action::Walk{place:t.place.into(),landing:t.landing.clone()};
                    (Some((t.site,i)),Plan::Start(walk,t.minutes))
                });
            }
        }
        let Some(choice)=best else{return wait.map(|dt|Step::Meet(v.minute+dt));};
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
        let (time,_)=c.walk(from,cell,place,self.view.minute.checked_add(after)?,speed).ok()?;
        Some(time.max(1))
    }

    fn assignment_time(&self,c:&County,pos:&Cell,point:&str,name:&str,n:i64)->Option<i64>{
        let v=&self.view;
        let speed=v.motion.speed(&c.parameters.speed,c.scale,self.carried_mass());
        let (out,landing)=c.walk(v.site,pos,point,v.minute,speed).ok()?;
        let dt=out.max(1).checked_add(self.draw_time(c,point,name,n)?)?;
        dt.checked_add(self.return_time(c,point,&landing,v.site,dt,i128::from(n)*i128::from(self.items[name].mass))?)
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

    // 不授予异地采收权。只为本人尚未买到的登记用料发约，酬劳从同地实售过的随身余物中托管。
    fn goods_commission(&self)->Option<Step>{
        let v=&self.view;
        if self.recall.market!=Some(self.location)||self.recall.wants.is_empty()||self.recall.deals.is_empty()
            ||v.body.needs.iter().any(|n|n.feel.is_some_and(|f|n.severity>=f)){return None;}
        let left=(self.hours.1?-v.minute).min(self.next_need().unwrap_or(i64::MAX));
        if left<=0||!self.affords(left){return None;}
        for &(g,_) in &self.recall.wants{
            let good=self.products.name(g);
            let missing=self.lacks(g);
            if missing<=0||!self.items[good].trade||self.products.needs_vessel(good)||
                self.free_at_source(good)||self.agreements.iter().any(|r|r.deliver.resource==good)||
                v.offers.iter().any(|o|o.mine&&o.goods.want==g||!o.mine&&!o.busy&&!o.reply&&
                    o.goods.give==g&&o.cannot.is_none()&&o.expires>v.minute){continue;}
            let Some(buy)=self.recall.deals.iter().rev().find(|d|d.site==self.location&&!d.sold&&d.item==good&&self.recent(d))else{continue;};
            let qty=missing.min(i128::from(buy.pieces));
            if self.unslowed(good,qty)<qty{continue;}
            let effort=self.recipes.values().filter_map(|r|r.outputs.iter().find(|o|o.resource==good)
                .and_then(|o|r.minutes.checked_mul(ceiling(qty,o.qty)))).min().unwrap_or(self.parameters.stow_minutes);
            let duration=effort.checked_add(self.parameters.stow_minutes)?;
            let minutes=self.parameters.expiry.min(left-duration);
            if minutes<=0{continue;}
            for (key,l) in &v.lots{
                let Some(pay)=l.good else{continue;};
                if pay==g||!l.loose||!self.sale_lot(key,l)||!self.items[&l.resource].trade||self.products.medium[pay.0]
                    ||self.products.needs_vessel(&l.resource)||self.job_uses(pay)||self.needed_share(pay)>0{continue;}
                let Some(sale)=self.recall.deals.iter().rev().find(|d|d.sold&&d.site==self.location&&d.item==l.resource&&
                    d.currency==buy.currency&&self.recent(d))else{continue;};
                let Some(reward)=goods_fee(qty,buy,sale,effort,self.day,l.qty)else{continue;};
                if !self.can_sell_amount(pay,reward.into()){continue;}
                let mut s=Selection::default();
                s.lot=Some((v.id.into(),(*key).clone()));
                s.targets.insert("want".into(),good.into());
                s.numbers.extend([("qty".into(),i64::try_from(qty).ok()?),("reward".into(),reward),
                    ("minutes".into(),minutes),("duration".into(),duration)]);
                return Some(Step::Commit("obligation.post",s));
            }
        }
        None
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
    pub(super) fn agreement_step(&self,c:&County,id:&str,b:&Belief<'_>)->Option<Step>{
        let v=&b.view;
        let _span=crate::phases::Phase::Agreements.start();
        let terms=b.agreements.iter().copied();
        let trip=|dest:&str|{
            let speed=v.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
            let (duration,landing)=c.walk(v.site,self.actors()[id].pos(),dest,v.minute,speed).ok()?;
            let dt=duration.max(1);
            b.affords(dt).then(||(Action::Walk{place:dest.to_owned(),landing},dt))
        };
        if let Some((seq,r))=terms.enumerate().find(|(_,r)|r.counterparty.as_deref()==Some(id)){
            let d=&r.deliver;
            if r.remaining==0{
                let Some((key,_))=v.lots.iter().find(|(k,l)|b.sale_lot(k,l)&&self.delivery_lot(c,id,k,r).is_ok()) else{
                    if d.source.is_some(){return None;}
                    let order=b.terms(c,r,seq)?;
                    return b.provision(c,self.actors()[id].pos(),order)?.0;
                };
                let due=r.deadline_minute?;
                if v.site==r.place{
                    if self.delivery_ready(c,id,r).is_ok(){
                        let mut s=Selection::default();
                        s.targets.insert("id".into(),r.id.clone());
                        s.lot=Some((id.to_owned(),(*key).clone()));
                        let retry=b.revisit_at(due);
                        return b.affords(retry-v.minute).then_some(Step::Submit(s,retry));
                    }
                }
                let back=(v.site!=r.place).then(||trip(&r.place)).flatten().filter(|(_,t)|v.minute+t<due);
                if let Some(meal)=b.meal_before_return(Some((key,r.transfer_qty())),back.as_ref().map(|(_,t)|*t)){return Some(meal);}
                if let Some((_,dt))=&back{
                    let extra=if r.share_due().is_some(){0}else{c.exchange_mass(&d.resource,d.qty,&r.reward.resource,r.reward.qty).max(0)};
                    if let Some(step)=b.drink_pause(c,self.actors()[id].pos(),&r.place,due){return Some(step);}
                    if let Some(step)=b.carry_for_meeting(due,*dt,extra){return Some(step);}
                }
                if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                if v.site!=r.place{return back.map(|(a,t)|Step::Go(a,t));}
                let retry=b.revisit_at(due);
                return b.affords(retry-v.minute).then_some(Step::Meet(retry));
            }
            let point=d.source.as_deref()?;
            if b.known_short(c,point,&d.resource,r.remaining){return None;}
            if !v.here.iter().any(|x|x.point==point){
                // 已到补给点先取用，再回尚未采足的约定地点。预留在手的约货。
                let held=v.lots.iter().find(|(_,l)|l.place.is_none()&&l.resource==d.resource)
                    .map(|(k,_)|(k.as_str(),d.qty-r.remaining));
                if let Some(step@Step::Go(Action::Ingest{from:Source::Field(..),..},_))=b.meal_before_return(held,None){
                    return Some(step);
                }
                let (a,t)=trip(point)?;
                return Some(Step::Go(a,t));
            }
            let &(mut draw,_,_,max)=b.harvest.iter().find(|(a,_,name,_)|a.point==point&&*name==d.resource)?;
            draw.asked=r.remaining.min(max);
            let rate=c.parameters.methods[draw.method].rate;
            let dt=ceiling(i128::from(draw.asked)*i128::from(c.items[&d.resource].mass),rate);
            return (v.minute+dt<r.deadline_minute?).then(||Step::Work(draw.into(),dt,r.id.clone()));
        }
        if let Some(r)=b.agreements.iter().copied().find(|r|r.issuer==id){
            if let Some(due)=r.deadline_minute{
                let full=r.share_due().is_some_and(|q|!self.can_receive_share(c,id,&r.deliver.resource,q));
                let back=(!full&&v.site!=r.place).then(||trip(&r.place)).flatten().filter(|(_,t)|v.minute+t<due);
                let worker=&self.actors()[r.counterparty.as_deref()?];
                if !full&&v.site==r.place&&worker.site()==&r.place&&!worker.away()&&!worker.busy()&&worker.able(c)&&r.remaining==0{
                    let retry=b.revisit_at(due);
                    if b.affords(retry-v.minute){return Some(Step::Meet(retry));}
                }
                if let Some(meal)=b.meal_before_return(None,back.as_ref().map(|(_,t)|*t)){return Some(meal);}
                if full{
                    let home=b.residence?;
                    if home==v.site{return b.make_room();}
                    let (a,t)=trip(home)?;
                    let Action::Walk{landing,..}=&a else{return None};
                    let ready=v.minute+t+c.parameters.stow_minutes;
                    let back=c.walk(home,landing,&r.place,ready,v.speed).ok()?.0;
                    return (ready+back.max(1)<due).then_some(Step::Go(a,t));
                }
                if let Some((_,dt))=&back{
                    let incoming=i128::from(r.share_due().unwrap_or(r.deliver.qty))*i128::from(c.items[&r.deliver.resource].mass);
                    if let Some(step)=b.drink_pause(c,self.actors()[id].pos(),&r.place,due){return Some(step);}
                    if let Some(step)=b.carry_for_meeting(due,*dt,incoming){return Some(step);}
                }
                if v.site!=r.place{return back.map(|(a,t)|Step::Go(a,t));}
                if worker.site()!=&r.place||worker.away(){
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                }
                let retry=b.revisit_at(due);
                return b.affords(retry-v.minute).then_some(Step::Meet(retry));
            }
            let due=r.expires_at_minute;
            let dt=b.next_need().unwrap_or(due-v.minute).min(due-v.minute);
            return (v.site==r.place&&dt>0&&b.affords(dt)).then(||Step::Meet(v.minute+dt));
        }
        if b.recall.job.is_some()||c.visitors.contains_key(id){return None;}
        if b.recall.market!=Some(b.location)&&b.residence!=Some(v.site)&&b.agreements.is_empty(){return None;}
        if b.recall.market!=Some(b.location)&&v.body.needs.iter().enumerate().any(|(i,n)|
            n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&b.relief(i,n,b.left(n)).is_some()){return None;}
        let pos=self.actors()[id].pos();
        let mut candidates=Vec::new();
        let mut coin=None;
        for (seq,r) in b.agreements.iter().copied().filter(|r|r.status=="open"&&r.issuer!=id).enumerate(){
            // 户内划拨酬金不能补家户缺口。只约束居民择单，不改变公开约定的可见范围。
            if self.actors()[id].shares_household(&self.actors()[&r.issuer]){continue;}
            let Some(o)=b.terms(c,r,seq) else{continue};
            let dt=if let Some(point)=&r.deliver.source{
                // 分成没有托管，出工前要在现场见到接货人。公开告示仍按原规则展示和受理。
                if r.share_due().is_some()&&!self.people_here(v).any(|who|who==&r.issuer){continue;}
                if b.known_short(c,point,&r.deliver.resource,r.deliver.qty){continue;}
                if point==v.site||b.unslowed(&r.deliver.resource,r.deliver.qty.into())<i128::from(r.deliver.qty){continue;}
                let Some(dt)=b.assignment_time(c,pos,point,&r.deliver.resource,r.deliver.qty) else{continue};
                if dt>=r.duration||!b.affords(dt){continue;}
                // 指定取用点提供原料，承约人出工，不从自家库里卖货。仍按本人缺粮或缺周转金择工。
                if b.needed_share(o.give)<=0&&(!c.products.medium[o.give.0]||b.payer)
                    &&(r.share_due().is_some()||!b.takes_goods_wage(o.give,o.qty,o.want,o.count,dt)){continue;}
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
        if let Some(step)=b.goods_commission(){return Some(step);}
        // 分成只用于填补生理缺口。先从物种补给表排除无法摄入的货种，
        // 可食用时仍按原始时间、本人库存及真实转授权复核。
        let food=c.products.nourishing.get(&v.body.species);
        for fact in &b.recall.stock{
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
            if qty<=1||b.known_short(c,point,&row.product,qty){continue;}
            let Some(dt)=b.assignment_time(c,pos,point,&row.product,qty) else{continue};
            let cycle=c.parameters.market.period_days.checked_mul(c.day)?;
            // 急单至少给一次招募和往返的时间，缺口较小可以等下一集。
            let span=dt+c.parameters.expiry;
            let interval=span+ratio((cycle-span).max(0),UNIT-urgency,UNIT);
            let last_open=b.hours.0-cycle;
            let since=(v.minute-interval).max(last_open).max(fact.time.minute).min(v.minute-1);
            if self.previously_unfilled(id,v.site,point,&row.product,since){continue;}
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
                s.lot=Some((id.into(),key));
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

#[test]
fn meeting_draw_is_real_and_cannot_take_reserved_space(){
    use crate::{day0::Day0,data::Direction,ledger::Ledger};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,house,key,point,landing,row)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        let house=a.body.household.first()?;
        if !a.able(&c)||a.home.as_ref()!=Some(a.site()){return None;}
        for (point,rows) in &c.sources{
            if point==a.site()||c.places[point].town!=c.places[a.site()].town||!c.places[point].points.contains(point){continue;}
            let Ok((_,landing))=c.walk(a.site(),a.pos(),point,g.minute,a.body.speed)else{continue;};
            for row in rows.iter().filter(|s|s.vessel&&s.facility){
                if g.ledger().room(&c,id,&row.product,None)!=Ok(0){continue;}
                let Some((key,_))=g.ledger().held(house).find(|(_,l)|l.place.as_ref()==Some(a.site())&&l.spendable&&
                    l.instance.is_some()&&Ledger::capacity(&c,l,&row.product).is_ok_and(|n|n>0))else{continue;};
                return Some((id,house.clone(),key.clone(),point,landing,row));
            }
        }
        None
    }).unwrap();
    let run=|g:&mut Game,action,dt|{
        let end=g.minute+dt;
        g.begin(&c,id,action,end).unwrap();
        g.minute=end;
        g.settle(&c,id).unwrap();
    };
    let source=|g:&Game|g.ledger().reserves()[&row.unit][&row.stock];
    let start=source(&g);
    let home=g.actors()[id].site().clone();
    let pos=g.actors()[id].pos().clone();
    g.land(&c,id,point.clone(),landing.clone(),None);
    let span=c.day/4;
    assert!(g.projected(&c,id).unwrap().carry_for_meeting(g.minute+span,1,0).is_none());
    g.land(&c,id,home,pos,None);
    run(&mut g,Action::Stow{direction:Direction::Pick,owner:house,key,qty:1,to:None},c.parameters.stow_minutes);
    g.land(&c,id,point.clone(),landing,None);
    let mut b=g.projected(&c,id).unwrap();
    let due=g.minute+span;
    assert!(b.carry_for_meeting(due,1,b.view.motion.capacity.into()).is_none());
    assert_eq!(source(&g),start);
    let Step::Go(draw@Action::Work{asked,..},dt)=b.carry_for_meeting(due,1,0).expect("可带走的随行份")else{panic!()};
    let thirst=b.view.body.to_mut().needs.iter_mut().find(|n|n.lethal.is_some()&&
        c.items[&row.product].supply[&g.actors()[id].body.species].contains_key(&n.id)).unwrap();
    thirst.severity=thirst.lethal.unwrap()-1;
    assert!(b.carry_for_meeting(due,1,0).is_none());
    assert!(matches!(b.meal_before_return(None,Some(1)),Some(Step::Go(Action::Ingest{..},_))));
    run(&mut g,draw,dt);
    assert_eq!(source(&g),start-i128::from(asked));
    assert!(g.ledger().carried(id).any(|l|l.resource==row.product&&l.qty>=asked.into()));
    assert!(g.projected(&c,id).unwrap().carry_for_meeting(due,1,0).is_none());
}

#[test]
fn short_source_is_local_to_the_witness_and_expires_or_recovers(){
    use crate::{day0::Day0,memory::witness};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().next().unwrap();
    let b=g.projected(&c,id).unwrap();
    let (tap,place,good)=c.geo.direct.iter().flatten().find_map(|&tap|{
        let (point,s)=c.geo.source(tap);
        (!b.view.here.iter().any(|v|v.point==point)&&c.geo.direct[c.geo.by_name[point].0].len()==1)
            .then_some((tap,point,&s.product))
    }).unwrap();
    let now=g.minute;
    let short=|g:&Game,n|g.projected(&c,id).unwrap().known_short(&c,place,good,n);
    witness(&mut g.recall_mut(id).stock,tap,0,now,&c.parameters,false);
    assert!(short(&g,1)&&short(&g,5));
    g.minute+=c.parameters.stability+1;
    assert!(!short(&g,1));
    let now=g.minute;
    witness(&mut g.recall_mut(id).stock,tap,3,now,&c.parameters,true);
    assert!(!short(&g,3)&&short(&g,4));
}


#[cfg(test)]
#[test]
fn drink_pause_needs_an_actual_drink_and_time_before_delivery(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,point,landing,row)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        if !a.able(&c)||!c.parameters.motion[&a.body.species].always_conscious(){return None;}
        c.sources.iter().find_map(|(point,rows)|{
            if a.site()==point||c.places[point].town!=c.places[a.site()].town||!c.places[point].points.contains(point){return None;}
            let row=rows.iter().find(|s|s.vessel&&s.facility&&a.body.needs.iter().any(|n|n.lethal.is_some()&&
                c.items[&s.product].supply[&a.body.species].contains_key(&n.id)))?;
            let (time,landing)=c.walk(a.site(),a.pos(),point,g.minute,a.body.speed).ok()?;
            (time<c.day/48).then_some((id,point,landing,row))
        })
    }).unwrap();
    let home=g.actors()[id].site().clone();
    g.land(&c,id,point.clone(),landing.clone(),None);
    let mut b=g.projected(&c,id).unwrap();
    let item=&c.items[&row.product];
    let body=b.view.body.to_mut();
    let supply=&item.supply[&body.species];
    let i=body.needs.iter().position(|n|n.lethal.is_some()&&supply.contains_key(&n.id)).unwrap();
    for n in &mut body.needs{n.severity=0;}
    body.needs[i].severity=body.needs[i].lethal.unwrap()/3;
    body.meals.clear();
    b.room=body.stomach;
    let now=b.view.minute;
    assert!(b.drink_pause(&c,&landing,&home,now+c.day).is_none());
    let body=b.view.body.to_mut();
    let (qty,_)=body.serving(i,item,i128::MAX,b.room).unwrap();
    let curve=&c.parameters.emptying;
    body.consume(now,qty,supply,item,curve);
    b.room=body.room(now,curve);
    b.view.speed=body.motion(&c,None).speed(&c.parameters.speed,c.scale,0);
    let wait=curve.next(&body.meals,now).unwrap();
    let (second,_)=body.serving(i,item,i128::MAX,body.room(now+wait,curve)).unwrap();
    let drink=ceiling(i128::from(second)*i128::from(item.mass),c.parameters.pace[item.volumes.keys().next().unwrap()]);
    let back=b.return_time(&c,point,&landing,&home,wait+drink,0).unwrap();
    let edge=now+wait+drink+back+1;
    assert!(matches!(b.drink_pause(&c,&landing,&home,edge+1),Some(Step::Meet(t)) if t==now+wait));
    assert!(b.drink_pause(&c,&landing,&home,edge).is_none());
    assert!(b.drink_pause(&c,&landing,&home,edge-1).is_none());
    b.next_need=std::cell::OnceCell::from(Some(1));
    assert!(b.drink_pause(&c,&landing,&home,now+c.day).is_none());
}

fn goods_fee(n:i128,buy:&crate::memory::Deal,sale:&crate::memory::Deal,effort:i64,day:i64,hand:i128)->Option<i64>{
    if n<=0||effort<=0||buy.currency!=sale.currency||!sale.sold||buy.sold||buy.amount<=0||sale.amount<=0{return None;}
    let cost=n.checked_mul(buy.amount.into())?.checked_mul(sale.pieces.into())?
        .checked_mul(day.checked_add(effort)?.into())?;
    let rate=i128::from(buy.pieces).checked_mul(sale.amount.into())?.checked_mul(day.into())?;
    if rate<=0{return None;}
    let amount=cost.checked_sub(1)?.checked_div(rate)?.checked_add(1)?;
    i64::try_from(amount).ok().filter(|&q|q>0&&amount<=hand)
}

#[test]
fn noncash_commission_requires_matching_trades_and_a_payable_lot(){
    let deal=|sold,amount,pieces|crate::memory::Deal{site:crate::index::Site(0),minute:0,sold,item:String::new(),
        pieces,currency:String::new(),amount};
    let ask=deal(false,2,1);
    let sale=deal(true,1,100);
    assert_eq!(goods_fee(1,&ask,&sale,30,120,250),Some(250));
    assert_eq!(goods_fee(1,&ask,&sale,30,120,249),None);
    assert_eq!(goods_fee(0,&ask,&sale,30,120,250),None);
    assert_eq!(goods_fee(1,&ask,&deal(true,0,1),30,120,250),None);
    assert_eq!(goods_fee(1,&ask,&deal(false,1,1),30,120,250),None);
    assert_eq!(goods_fee(1,&ask,&sale,0,120,250),None);
}

#[test]
fn meeting_detour_requires_room_and_a_return_strictly_before_due(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    for id in c.residents.keys(){
        if !g.actors()[id].able(&c){continue;}
        let mut b=g.projected(&c,id).unwrap();
        let body=b.view.body.to_mut();
        for n in &mut body.needs{n.severity=0;}
        body.meals.clear();
        b.room=body.stomach;
        g.routes(&c,id,&mut b);
        let place=b.view.site;
        let now=b.view.minute;
        for i in 0..b.view.body.needs.len(){
            let n=&b.view.body.needs[i];
            let Some(level)=n.feel.filter(|_|n.lethal.is_some())else{continue;};
            b.view.body.to_mut().needs[i].severity=level.max(1);
            if let Some(step)=b.meeting_break(&c,place,now+c.day){
                assert!(matches!(step,Step::Meet(_)|Step::Seek(..)));
                b.room=0;
                assert!(b.meeting_break(&c,place,now+c.day).is_none());
                b.room=b.view.body.stomach;
                let cost=b.trips.iter().filter_map(|t|{
                    if t.hidden||t.place==place||!b.affords(t.minutes){return None;}
                    let item=b.known_at(t,i)?;
                    if !t.products.contains(&item)||!c.geo.direct[t.site.0].iter().any(|&tap|{
                        let row=c.geo.source(tap).1;
                        row.facility&&row.product==item
                    }){return None;}
                    let (_,dt,_)=b.portion(i,&c.items[item],i128::MAX)?;
                    let (back,_)=c.walk(t.place,&t.landing,place,now+t.minutes+dt,b.view.speed).ok()?;
                    Some(t.minutes+dt+back.max(1))
                }).min().unwrap();
                assert!(b.meeting_break(&c,place,now+cost).is_none());
                assert!(b.meeting_break(&c,place,now+cost+1).is_some());
                return;
            }
            b.view.body.to_mut().needs[i].severity=0;
        }
    }
    panic!("未找到能往返补给的约定现场");
}
