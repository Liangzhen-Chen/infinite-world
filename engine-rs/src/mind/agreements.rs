use super::*;

pub(super) enum Step{
    Commit(&'static str,Selection),
    Go(Action,i64),
    Submit(Selection,i64),
    Seek(Action,i64,(Site,usize)),
    Meet(i64),
    Work(Action,i64,String),
}

impl Belief<'_>{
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

    // 去交割地途中或等人期间，只绕行本人已知、能直接摄入且来得及回场的补给点。
    fn meeting_break(&self,c:&County,place:&str,due:i64)->Option<Step>{
        let v=&self.view;
        let mut best=None;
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
                Choice::select(&mut best,gain.into(),i128::from(cost)*i128::from(self.left(n)),||{
                    let walk=Action::Walk{place:t.place.into(),landing:t.landing.clone()};
                    (Some((t.site,i)),Plan::Start(walk,t.minutes))
                });
            }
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

impl Game{
    pub(super) fn agreement_step(&self,c:&County,id:&str,b:&Belief<'_>)->Option<Step>{
        let v=&b.view;
        let mut terms=b.agreements.iter().copied();
        let trip=|dest:&str|{
            let speed=v.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
            let (duration,landing)=c.walk(v.site,self.actors()[id].pos(),dest,v.minute,speed).ok()?;
            let dt=duration.max(1);
            b.affords(dt).then(||(Action::Walk{place:dest.to_owned(),landing},dt))
        };
        if let Some(r)=terms.find(|r|r.counterparty.as_deref()==Some(id)){
            let d=&r.deliver;
            if r.remaining==0{
                let (key,_)=v.lots.iter().find(|(k,l)|l.resource==d.resource&&l.qty>=i128::from(d.qty)&&b.sale_lot(k,l))?;
                let due=r.deadline_minute?;
                if v.site==r.place{
                    let maker=&self.actors()[&r.issuer];
                    if maker.site()==&r.place&&!maker.away()&&!maker.busy()&&maker.able(c){
                        let mut s=Selection::default();
                        s.targets.insert("id".into(),r.id.clone());
                        s.lot=Some((id.to_owned(),(*key).clone()));
                        let retry=b.revisit_at(due);
                        return b.affords(retry-v.minute).then_some(Step::Submit(s,retry));
                    }
                }
                let back=(v.site!=r.place).then(||trip(&r.place)).flatten().filter(|(_,t)|v.minute+t<due);
                if let Some(meal)=b.meal_before_return(Some((key,d.qty)),back.as_ref().map(|(_,t)|*t)){return Some(meal);}
                if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                if v.site!=r.place{return back.map(|(a,t)|Step::Go(a,t));}
                let retry=b.revisit_at(due);
                return b.affords(retry-v.minute).then_some(Step::Meet(retry));
            }
            let point=d.source.as_deref()?;
            if !v.here.iter().any(|x|x.point==point){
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
        for r in b.agreements.iter().copied().filter(|r|r.status=="open"){
            // 同一份家粮在户内分账不会补上家户缺口。只约束居民主动求酬，
            // 不改变公开招约的可见性或当事人自愿订立约定的资格。
            if self.actors()[id].shares_household(&self.actors()[&r.issuer]){continue;}
            let Some(point)=&r.deliver.source else{continue};
            let reward=c.products.id[&r.reward.resource];
            if point==v.site||!(b.needed_share(reward)>0||c.products.medium[reward.0]&&!b.payer){continue;}
            let Some((_,dt))=trip(point) else{continue};
            if dt*2>=r.duration||b.unslowed(&r.deliver.resource,r.deliver.qty.into())<i128::from(r.deliver.qty){continue;}
            let mut s=Selection::default();
            s.targets.insert("id".into(),r.id.clone());
            return Some(Step::Commit("obligation.accept",s));
        }
        if b.recall.market!=Some(b.location)&&b.residence!=Some(v.site){return None;}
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
            let daily=b.needed_share(g);
            if daily<=0{continue;}
            let cap=b.unslowed(&row.product,fact.value);
            let reward=i128::from(daily).min(cap/2) as i64;
            if reward<1||fact.value<=cap{continue;}
            let mut s=Selection::default();
            s.targets.extend([("source".into(),point.into()),("want".into(),row.product.clone())]);
            s.numbers.extend([("qty".into(),reward*2),("reward".into(),reward),("minutes".into(),c.day),("duration".into(),c.day)]);
            return Some(Step::Commit("obligation.post",s));
        }
        None
    }
}
