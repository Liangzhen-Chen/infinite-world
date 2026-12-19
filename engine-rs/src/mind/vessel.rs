//! 共用出行和拿容器的行程估计。只用随身和在手财物、同地家人正在拿的量及本人记得的取用点。
use super::*;
use crate::{data::{Direction,Fit},index::Products,memory::Recall};

fn holds(it:&Item,product:&str)->i128{
    match it.fits.get(product){Some(Fit::Count(n))=>*n as i128,_=>0}
}

// 记得求购某种器具，且另有同种逐件物时，未用过的散货留空。
pub(super) fn free(v:&SubjectiveView<'_>,items:&Table<Item>,r:&Recall,goods:&Products,p:&Parameters,product:&str)->i128{
    let mut room=0;
    for (_,l) in v.lots.iter().filter(|(_,l)|l.place.is_none()){
        if l.resource==product{room-=l.qty;}
        let Some(it)=items.get(&l.resource) else{continue};
        let per=holds(it,product);
        if per<=0{continue;}
        if l.loose&&r.orders.iter().any(|&(g,_,t)|goods.name(g)==l.resource&&t.fresh(p,v.minute))&&
            v.lots.iter().any(|(_,k)|k.place.is_none()&&!k.loose&&k.resource==l.resource){continue;}
        room+=per*l.qty;
    }
    room.max(0)
}

impl Belief<'_>{
    pub(super) fn spare(&self,name:&str)->i128{
        let v=&self.view;
        if self.products.needs_vessel(name){return free(v,self.items,self.recall,self.products,self.parameters,name);}
        let mass=self.items[name].mass;
        if mass<=0{return 0;}
        let carried=v.lots.iter().filter(|(_,l)|l.place.is_none()).filter_map(|(_,l)|self.items.get(&l.resource).map(|it|it.mass as i128*l.qty)).sum::<i128>();
        let speed=|n:i128|crate::body::curve(&self.parameters.speed,((carried+n*mass as i128)*self.scale as i128/v.body.capacity as i128).min(i64::MAX as i128) as i64);
        let (mut lo,mut hi)=(0,ceiling(v.body.capacity as i128,mass) as i128+1);
        let base=speed(0);
        while lo<hi{
            let mid=(lo+hi+1)/2;
            if speed(mid)>=base{lo=mid;}else{hi=mid-1;}
        }
        lo
    }

    fn memory_at(&self,site:Site,index:usize)->Option<&Experience>{
        self.memories.iter().find(|m|m.site==site&&m.need==index&&m.seen.fresh(self.parameters,self.view.minute))
    }
    pub(super) fn known_at<'b>(&'b self,t:&'b Trip<'_>,index:usize)->Option<&'b str>{
        let v=&self.view;
        if let Some(m)=self.memory_at(t.site,index){
            return m.stuck.is_none_or(|w|v.body.gravity(index)>w).then_some(m.resource.as_str());
        }
        let helps=|name:&str|self.items.get(name).is_some_and(|it|
            it.supply[&v.body.species].get(&v.body.needs[index].id).is_some_and(|&n|n>0));
        if self.residence==Some(t.place){
            let own=v.lots.iter().filter(|(_,l)|l.owner==v.id).map(|(_,l)|l.resource.as_str());
            let stored=v.recalled.iter().flat_map(|(_,o)|o.stored.iter().filter(|l|l.spendable).map(|l|l.resource.as_str()));
            let house=v.recalled.iter().filter(|(_,o)|o.site==t.site).flat_map(|(_,o)|o.household.iter().map(|&(g,_)|self.products.name(g)));
            if let Some(name)=own.chain(stored).chain(house).filter(|r|helps(r)).min(){return Some(name);}
        }
        t.products.iter().copied().find(|name|t.common&&helps(name))
    }

    pub(super) fn journey(&self,idx:usize,n:&Need,left:i64)->Option<Choice>{
        let v=&self.view;
        let mut options=Vec::new();
        for t in &self.trips{
            let Some(name)=self.known_at(t,idx) else{continue;};
            let seen=self.memory_at(t.site,idx);
            let won=seen.map_or(0,|e|e.won);
            let trials=won+seen.map_or(0,|e|e.lost);
            if t.hidden{continue;}
            {
                let Some(item)=self.items.get(name) else{continue};
                let Some((_,meal,benefit))=self.portion(n,item,i128::MAX) else{continue};
                let draw=t.products.contains(&name);
                let room=if draw{self.spare(name)}else{0};
                let piece=ratio(item.supply[&v.body.species][&n.id],UNIT,n.reserve);
                options.push((t,name,won,trials,meal,benefit,piece,draw,room));
            }
        }
        if options.is_empty(){return None;}
        let mut best=None;
        let mut compare=|vessel:Option<(&String,&crate::ledger::Lot,&Item)>|{
            for &(t,name,won,trials,meal,benefit,piece,draw,room) in &options{
                let (action,minutes,goal,extra,spare)=if let Some((key,lot,it))=vessel{
                    let more=holds(it,name);
                    // 盛不了的带法比直接走多花一步，又不计随身余量，必输。
                    if !draw||more<=0{continue;}
                    let pick=Action::Stow{direction:Direction::Pick,owner:lot.owner.clone(),key:key.clone(),qty:1,to:None};
                    let dt=self.parameters.stow_minutes;
                    (pick,dt,None,dt,room+more)
                }else{
                    let go=Action::Walk{place:t.place.into(),landing:t.landing.clone()};
                    (go,t.minutes,Some((t.site,idx)),0,room)
                };
                let cost=extra+t.minutes+meal+i64::from(spare>0);
                Choice{goal,plan:Plan::Start(action,minutes),benefit:(benefit as i128+piece as i128*spare)*(won+1) as i128,
                    cost:cost as i128*(trials+2) as i128*left as i128}.consider(&mut best);
            }
        };
        compare(None);
        for &(key,l) in &v.lots{
            if l.place.is_none(){continue;}
            let Some(it)=self.items.get(&l.resource).filter(|it|!it.fits.is_empty()) else{continue};
            let taken=self.picking.iter().filter(|(owner,k,_)|*owner==l.owner&&*k==key.as_str()).map(|(_,_,q)|q).sum::<i128>();
            if taken<l.qty{compare(Some((key,l,it)));}
        }
        best
    }

    pub(super) fn affords(&self,minutes:i64)->bool{self.round_trip(minutes,&[])}
    fn round_trip(&self,minutes:i64,shopping:&[(usize,i64)])->bool{
        self.view.body.needs.iter().all(|n|{
            let Some(end)=n.lethal else{return true};
            for &(i,_) in shopping{
                let Some(name)=self.known_item(i) else{continue};
                let mut x=&self.view.body.needs[i];
                if !self.items[name].trade||!self.items[name].supply[&self.view.body.species].get(&x.id).is_some_and(|&q|ratio(q,UNIT,x.reserve)>0){continue;}
                loop{
                    if n.id==x.id{return true;}
                    let Some(next)=self.view.body.needs.iter().find(|t|Some(&t.id)==x.overflow.as_ref()) else{break};
                    x=next;
                }
            }
            let worst=n.marks.iter().copied().filter(|&m|m<end).next_back().unwrap_or(end);
            n.severity<worst&&(n.awake<=0||ceiling((worst-n.severity) as i128*self.day as i128,n.awake)>2*minutes)
        })
    }

    fn available_vessel(&self,i:usize)->bool{
        let (key,l)=self.view.lots[i];
        l.place.is_some()&&self.items.get(&l.resource).is_some_and(|it|!it.fits.is_empty())&&
            self.picking.iter().filter(|(owner,k,_)|*owner==l.owner&&*k==key.as_str()).map(|(_,_,q)|q).sum::<i128>()<l.qty
    }

    pub(super) fn pack_for(n:&Need,trip:i64,day:i64)->Option<i64>{
        n.lethal?;
        let feel=n.feel?;
        let until=if n.severity>=feel{0}else if n.awake>0{
            ceiling((feel-n.severity) as i128*day as i128,n.awake)
        }else{return None;};
        (until<=2*trip).then_some(until)
    }

    // 与 fillFirst 相同，只在往返途中会感到缺乏、且行囊撑不到回来时准备。
    pub(super) fn depart(&self,market:&Trip<'_>,shopping:&[(usize,i64)])->Option<Plan>{
        let trip=market.minutes;
        if !self.round_trip(trip,shopping){return None;}
        let v=&self.view;
        let go=|t:&Trip<'_>|Plan::Start(Action::Walk{place:t.place.into(),landing:t.landing.clone()},t.minutes);
        let pick=|i:usize|{
            let (key,l)=v.lots[i];
            Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),key:key.clone(),qty:1,to:None},self.parameters.stow_minutes)
        };
        for n in &v.body.needs{
            let Some(until)=Self::pack_for(n,trip,self.day) else{continue;};
            let piece=|name:&str|self.items.get(name).and_then(|it|it.supply[&v.body.species].get(&n.id))
                .map_or(0,|&s|ratio(s,UNIT,n.reserve).max(0));
            let have=v.lots.iter().filter(|(_,l)|l.place.is_none()).map(|(_,l)|piece(&l.resource) as i128*l.qty).sum::<i128>();
            if n.awake>0&&have>0&&ceiling(have*self.day as i128,n.awake)>=2*trip-until{continue;}
            if let Some(&(i,_))=self.filled.iter().find(|&&(i,g)|self.available_vessel(i)&&piece(self.products.name(g))>0){
                return Some(pick(i));
            }
            if let Some((a,time,_,_))=self.harvest.iter().find(|(_,_,r,_)|piece(r)>0){
                return Some(Plan::Start(a.clone(),*time));
            }
            let near=|t:&Trip<'_>|(t.minutes<trip||self.local_town.is_some()&&t.town==self.local_town)&&
                (t.common||self.memories.iter().any(|m|m.site==t.site&&v.body.needs[m.need].id==n.id&&m.seen.fresh(self.parameters,v.minute)));
            if let Some(t)=self.trips.iter().find(|t|near(t)&&t.products.iter().any(|&name|piece(name)>0&&self.spare(name)>0)){
                return Some(go(t));
            }
            if v.lots.iter().any(|(_,l)|l.place.is_none()&&self.items.get(&l.resource).is_some_and(|it|!it.fits.is_empty())){continue;}
            for (i,(_,l)) in v.lots.iter().enumerate(){
                if !self.available_vessel(i){continue;}
                let fits=|r:&str|piece(r)>0&&holds(&self.items[&l.resource],r)>0;
                if v.here.iter().any(|s|s.available>0&&fits(&s.row.product))||
                    self.trips.iter().any(|t|near(t)&&t.products.iter().any(|name|fits(name))){return Some(pick(i));}
            }
        }
        Some(go(market))
    }

    // 整批放下占一次活动，共同到期。安顿器具不会像归户散货那样提前叫醒家人。
    pub(super) fn unload(&self,intent:&mut work::Intent)->Option<Plan>{
        let v=&self.view;
        if self.residence!=Some(v.site){return None;}
        let mut lots=v.lots.iter().filter_map(|&(key,l)|{
            if l.place.is_some()||l.owner!=v.id||self.items.get(&l.resource)?.fits.is_empty(){return None;}
            if !l.loose&&l.holding.as_deref()!=self.parameters.stow["carryKind"].as_str(){return None;}
            if l.loose{
                let g=self.products.id[&l.resource];
                if self.recall.orders.iter().any(|&(k,_,t)|k==g&&t.fresh(self.parameters,v.minute))||
                    !intent.drop_job&&self.recall.job.is_some_and(|o|o.want==g){return None;}
            }
            Some((key.clone(),l.qty as i64))
        });
        let (key,qty)=lots.next()?;
        intent.extra.extend(lots);
        intent.tidying=true;
        let put=Action::Stow{direction:Direction::Put,owner:v.id.into(),key,qty,to:v.body.household.first().cloned()};
        Some(Plan::Start(put,self.parameters.stow_minutes*(1+intent.extra.len() as i64)))
    }
}
