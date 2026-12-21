use super::*;

pub(super) enum Step{
    Commit(&'static str,Selection),
    Go(Action,i64),
    Meet(i64),
    Work(Action,i64,String),
}

impl Game{
    pub(super) fn agreement_step(&self,c:&County,id:&str,b:&Belief<'_>)->Option<Step>{
        let v=&b.view;
        let mut terms=self.known_agreements(id);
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
                if v.site!=r.place{
                    let (a,t)=trip(&r.place)?;
                    return Some(Step::Go(a,t));
                }
                let mut s=Selection::default();
                s.targets.insert("id".into(),r.id.clone());
                s.lot=Some((id.to_owned(),(*key).clone()));
                return Some(Step::Commit("obligation.fulfill",s));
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
        if let Some(r)=self.known_agreements(id).find(|r|r.issuer==id){
            let due=r.deadline_minute.unwrap_or(r.expires_at_minute);
            let dt=b.next_need().unwrap_or(due-v.minute).min(due-v.minute);
            return (v.site==r.place&&dt>0&&b.affords(dt)).then(||Step::Meet(v.minute+dt));
        }
        if b.recall.job.is_some(){return None;}
        if b.recall.market!=Some(b.location)&&v.body.needs.iter().enumerate().any(|(i,n)|
            n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&b.relief(i,n,b.left(n)).is_some()){return None;}
        for r in self.known_agreements(id).filter(|r|r.status=="open"){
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
        for fact in &b.recall.stock{
            if fact.value<=0||!fact.time.fresh(&c.parameters,v.minute){continue;}
            let (point,row)=c.geo.source(fact.key);
            if v.here.iter().any(|x|x.point==point)||!c.items.get(&row.product).is_some_and(|it|it.trade)||
                !self.grantable(c,id,point,&row.product){continue;}
            let daily=b.needed_share(c.products.id[&row.product]);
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
