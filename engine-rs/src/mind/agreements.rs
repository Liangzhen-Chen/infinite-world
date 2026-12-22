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
                if v.site==place&&n.feel.is_some()&&n.marks.iter().all(|&m|n.severity<m){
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
                if let Some((_,dt))=&back{
                    let extra=c.exchange_mass(&d.resource,d.qty,&r.reward.resource,r.reward.qty).max(0);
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
        for r in b.agreements.iter().copied().filter(|r|r.status=="open"){
            // 同一份家粮在户内分账不会补上家户缺口。只约束居民主动求酬，
            // 不改变公开招约的可见性或当事人自愿订立约定的资格。
            if self.actors()[id].shares_household(&self.actors()[&r.issuer]){continue;}
            let Some(point)=&r.deliver.source else{continue};
            if b.known_short(c,point,&r.deliver.resource,r.deliver.qty){continue;}
            let reward=c.products.id[&r.reward.resource];
            if point==v.site{continue;}
            let ordinary=b.needed_share(reward)>0||c.products.medium[reward.0]&&!b.payer;
            if !ordinary&&(c.products.medium[reward.0]||r.share_due().is_some()){continue;}
            let Some((_,dt))=trip(point) else{continue};
            if dt*2>=r.duration||b.unslowed(&r.deliver.resource,r.deliver.qty.into())<i128::from(r.deliver.qty){continue;}
            if !ordinary{
                let good=c.products.id[&r.deliver.resource];
                let mass=i128::from(r.deliver.qty)*i128::from(c.products.mass[good.0]);
                let Some(work)=c.sources[point].iter().filter(|s|s.product==r.deliver.resource)
                    .filter_map(|s|c.parameters.methods.values().find(|m|m.kinds.contains(&s.kind)))
                    .map(|m|ceiling(mass,m.rate)).min()else{continue;};
                let minutes=dt*2+work;
                if minutes>=r.duration||!b.takes_goods_wage(reward,r.reward.qty,good,r.deliver.qty,minutes){continue;}
            }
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
            if reward<1||fact.value<=cap||b.known_short(c,point,&row.product,reward*2){continue;}
            let mut s=Selection::default();
            s.targets.extend([("source".into(),point.into()),("want".into(),row.product.clone())]);
            s.numbers.extend([("qty".into(),reward*2),("reward".into(),reward),("minutes".into(),c.day),("duration".into(),c.day)]);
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
