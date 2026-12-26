//! 共用出行和拿容器的行程估计。只用随身和在手财物、同地家人正在拿的量及本人记得的取用点。
use super::*;
use crate::{data::{Direction,Fit},index::Products};

pub(super) fn holds(it:&Item,product:&str)->i128{
    match it.fits.get(product){Some(Fit::Count(n))=>*n as i128,_=>0}
}

// 记得求购某种器具，且另有同种逐件物时，未用过的散货留空。
pub(super) fn free(v:&SubjectiveView<'_>,items:&crate::index::Roster<Item>,r:&RecallView<'_>,goods:&Products,p:&Parameters,product:&str)->i128{
    let mut room=0;
    for (_,l) in v.lots.iter().filter(|(_,l)|l.place.is_none()){
        if l.resource==product{room-=l.qty;}
        if l.good.is_some_and(|g|!goods.container[g.0]){continue;}
        let Some(it)=items.get(&l.resource) else{continue};
        let per=holds(it,product);
        if per<=0{continue;}
        if l.loose&&r.orders().iter().any(|&(g,_,t)|goods.name(g)==l.resource&&t.fresh(p,v.minute))&&
            v.lots.iter().any(|(_,k)|k.place.is_none()&&!k.loose&&k.resource==l.resource){continue;}
        room+=per*l.qty;
    }
    room.max(0)
}

impl<'a> Belief<'a>{
    // 眼前能取的一份按背得走的量收小。工时随件数减少。
    pub(super) fn draws<'b>(&'b self)->Result<impl Iterator<Item=(Draw<'a>,i64,&'a str,i64)>+use<'a,'b>,Refusal>{
        Ok(self.harvest()?.iter().filter_map(|&(mut draw,time,product,qty)|{
            if !self.products.vessel[self.products.id[product].0]{return Some((draw,time,product,qty));}
            let kept=self.haul(product,0,qty.into()) as i64;
            if kept<=0{return None;}
            draw.asked=kept;
            let mass=i128::from(self.items[product].mass);
            Some((draw,ceiling(i128::from(kept)*mass,self.parameters.methods[draw.method].rate),product,kept))
        }))
    }
}

impl Belief<'_>{
    pub(super) fn spare(&self,name:&str)->i128{
        let v=&self.view;
        if self.products.needs_vessel(name){return free(v,self.items,&self.recall,self.products,self.parameters,name);}
        let mass=self.items[name].mass;
        if mass<=0{return 0;}
        let max=ceiling(v.motion.capacity as i128,mass) as i128+1;
        v.motion.unslowed(&self.parameters.speed,self.scale,self.carried_mass(),mass,max)
    }

    // 装得下不等于背得走。越重越慢，多装的到某一点就补不回慢下来的工夫。
    // 在还装得下的 room 件里，取走同一段路时单位时间送到最多的件数，背不动就是零。
    // 步速随负重逐段线性，最优点只会落在各段两端或段内顶点。
    pub(super) fn haul(&self,name:&str,tare:i64,room:i128)->i128{
        let piece=i128::from(self.items[name].mass);
        if room<=0||piece<=0{return room.max(0);}
        let v=&self.view;
        let held=v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.resource==name).map(|(_,l)|l.qty).sum::<i128>();
        let base=self.carried_mass()+i128::from(tare);
        let points=&self.parameters.speed;
        let heavy=|load:i64|i128::from(load)*i128::from(v.motion.capacity)/i128::from(self.scale);
        let mut tries=vec![0,room];
        for w in points.windows(2){
            let (from,to)=(heavy(w[0][0]),heavy(w[1][0]));
            let (fast,drop)=(i128::from(w[0][1]),i128::from(w[0][1]-w[1][1]));
            tries.push((from-base)/piece);
            if drop>0{
                let top=(fast*(to-from)+drop*(from-base-piece*held))/(2*drop*piece);
                tries.push(top.clamp((from-base)/piece,(to-base)/piece));
            }
        }
        tries.into_iter().filter(|q|(0..=room).contains(q))
            .max_by_key(|&q|((held+q)*i128::from(v.motion.speed(points,self.scale,base+q*piece)),q))
            .filter(|&q|v.motion.speed(points,self.scale,base+q*piece)>0).unwrap_or(0)
    }

    fn memory_at(&self,site:Site,index:usize)->Option<&Experience>{
        self.memories.iter().find(|m|m.site==site&&m.need==index&&m.seen.fresh(self.parameters,self.view.minute))
    }
    pub(super) fn known_at<'b>(&'b self,t:&'b Trip<'_>,index:usize)->Option<&'b str>{
        self.supply_at(t,index,self.memory_at(t.site,index))
    }
    fn supply_at<'b>(&'b self,t:&'b Trip<'_>,index:usize,seen:Option<&'b Experience>)->Option<&'b str>{
        let v=&self.view;
        if let Some(m)=seen{
            return m.stuck.is_none_or(|w|v.body.gravity(index)>w).then_some(m.resource.as_str());
        }
        let helps=|name:&str|self.nutrition_at(index,name)>0;
        if self.residence==Some(t.place){
            let (stocked,hit)=v.home_supply(self.items,self.products,self.parameters,t.site,index);
            if stocked{return hit;}
        }
        t.products.iter().copied().find(|name|t.common&&helps(name))
    }

    pub(super) fn journey(&self,idx:usize,n:&Need,left:i64)->Option<Choice>{
        let v=&self.view;
        let mut options=Vec::new();
        // 同一次择路中，同种供给的摄入份量与本人空余容量不随取用点改变。
        let mut previous=None;
        for t in &self.trips{
            if t.hidden{continue;}
            let seen=self.memory_at(t.site,idx);
            let Some(name)=self.supply_at(t,idx,seen) else{continue;};
            let won=seen.map_or(0,|e|e.won);
            let trials=won+seen.map_or(0,|e|e.lost);
            {
                let draw=t.products.contains(&name);
                let (meal,benefit,piece,room)=if let Some((_,_,value))=previous.filter(|&(old,d,_)|old==name&&d==draw){
                    value
                }else{
                    let Some(item)=self.items.get(name) else{continue};
                    let Some((_,meal,benefit))=self.portion(idx,item,i128::MAX) else{continue};
                    let room=if draw{self.spare(name)}else{0};
                    let piece=ratio(item.supply[&v.body.species][&n.id],UNIT,n.reserve);
                    let value=(meal,benefit,piece,room);
                    previous=Some((name,draw,value));
                    value
                };
                options.push((t,name,won,trials,meal,benefit,piece,draw,room));
            }
        }
        if options.is_empty(){return None;}
        let mut best=None;
        let mut compare=|vessel:Option<(&String,&crate::ledger::Lot,&Item)>|{
            for &(t,name,won,trials,meal,benefit,piece,draw,room) in &options{
                let (extra,tare,spare)=if let Some((_,_,it))=vessel{
                    let more=holds(it,name);
                    // 盛不了的带法比直接走多花一步，又不计随身余量，必输。
                    if !draw||more<=0{continue;}
                    (self.parameters.stow_minutes,it.mass,room+more)
                }else{(0,0,room)};
                // 多带一只罐，只有连罐带水仍背得走的那部分才算多得。
                let spare=if self.products.needs_vessel(name){self.haul(name,tare,spare)}else{spare};
                let cost=extra+t.minutes+meal+i64::from(spare>0);
                Choice::select(&mut best,(benefit as i128+piece as i128*spare)*(won+1) as i128,
                    cost as i128*(trials+2) as i128*left as i128,||{
                        if let Some((key,lot,_))=vessel{
                            let pick=Action::Stow{direction:Direction::Pick,owner:lot.owner.clone(),key:key.clone(),qty:1,to:None};
                            (None,Plan::Start(pick,extra))
                        }else{
                            let go=Action::Walk{place:t.place.into(),landing:t.landing.clone()};
                            (Some((t.site,idx)),Plan::Start(go,t.minutes))
                        }
                    });
            }
        };
        compare(None);
        if !options.iter().any(|&(..,draw,_)|draw){return best.map(|b|b.urgent(critical(n)));}
        for &(key,l) in &v.lots{
            if l.place.is_none(){continue;}
            if !l.good.is_some_and(|g|self.products.container[g.0]){continue;}
            let Some(it)=self.items.get(&l.resource).filter(|it|!it.fits.is_empty()) else{continue};
            let taken=self.picking.iter().filter(|(owner,k,_)|*owner==l.owner&&*k==key.as_str()).map(|(_,_,q)|q).sum::<i128>();
            if taken<l.qty{compare(Some((key,l,it)));}
        }
        best.map(|b|b.urgent(critical(n)))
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
        l.place.is_some()&&l.good.is_some_and(|g|self.products.container[g.0])&&
            self.picking.iter().filter(|(owner,k,_)|*owner==l.owner&&*k==key.as_str()).map(|(_,_,q)|q).sum::<i128>()<l.qty
    }

    // span 是离开补给处的全程：往返路上，加上在集上停留的工夫。
    pub(super) fn pack_for(n:&Need,span:i64,day:i64)->Option<i64>{
        n.lethal?;
        let feel=n.feel?;
        let until=if n.severity>=feel{0}else if n.awake>0{
            ceiling((feel-n.severity) as i128*day as i128,n.awake)
        }else{return None;};
        (until<=span).then_some(until)
    }

    // 与 fillFirst 相同，只在往返途中会感到缺乏、且行囊撑不到回来时准备。
    pub(super) fn depart(&self,market:&Trip<'_>,shopping:&[(usize,i64)])->Option<Plan>{
        let trip=market.minutes;
        if !self.round_trip(trip,shopping){return None;}
        // 开着市时，到了集上还要待到收市。
        let stay=self.hours.1.map_or(0,|close|(close-self.view.minute-trip).max(0));
        let span=2*trip+stay;
        let v=&self.view;
        let go=|t:&Trip<'_>|Plan::Start(Action::Walk{place:t.place.into(),landing:t.landing.clone()},t.minutes);
        let pick=|i:usize|{
            let (key,l)=v.lots[i];
            Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),key:key.clone(),qty:1,to:None},self.parameters.stow_minutes)
        };
        for (idx,n) in v.body.needs.iter().enumerate(){
            let Some(until)=Self::pack_for(n,span,self.day) else{continue;};
            let piece=|name:&str|{
                let s=self.nutrition_at(idx,name);
                if s>0{ratio(s,UNIT,n.reserve)}else{0}
            };
            let have=v.lots.iter().filter(|(_,l)|l.place.is_none()).map(|(_,l)|piece(&l.resource) as i128*l.qty).sum::<i128>();
            if n.awake>0&&have>0&&ceiling(have*self.day as i128,n.awake)>=span-until{continue;}
            if let Some(&(i,_))=match self.filled(){Ok(rows)=>rows,Err(_)=>return None}.iter().find(|&&(i,g)|self.available_vessel(i)&&piece(self.products.name(g))>0){
                return Some(pick(i));
            }
            if let Some((a,time,_,_))=match self.draws(){Ok(rows)=>rows,Err(_)=>return None}.find(|(_,_,r,_)|piece(r)>0){
                return Some(Plan::Start(a.into(),time));
            }
            let near=|t:&Trip<'_>|(t.minutes<trip||self.local_town.is_some()&&t.town==self.local_town)&&
                (t.common||self.memories.iter().any(|m|m.site==t.site&&v.body.needs[m.need].id==n.id&&m.seen.fresh(self.parameters,v.minute)));
            if let Some(t)=self.trips.iter().find(|t|near(t)&&t.products.iter().any(|&name|piece(name)>0&&self.spare(name)>0)){
                return Some(go(t));
            }
            if v.lots.iter().any(|(_,l)|l.place.is_none()&&l.good.is_some_and(|g|self.products.container[g.0])){continue;}
            for (i,(_,l)) in v.lots.iter().enumerate(){
                if !self.available_vessel(i){continue;}
                let fits=|r:&str|piece(r)>0&&holds(&self.items[&l.resource],r)>0;
                if v.here.iter().any(|s|s.available>0&&fits(&s.row.product))||
                    self.trips.iter().any(|t|near(t)&&t.products.iter().any(|name|fits(name))){return Some(pick(i));}
            }
        }
        Some(go(market))
    }

    // 整批放下占一次活动，共同到期。
    pub(super) fn unload(&self,intent:&mut work::Intent)->Option<Plan>{
        let v=&self.view;
        if self.residence!=Some(v.site){return None;}
        let mut left=std::collections::BTreeMap::new();
        let mut lots=v.lots.iter().filter_map(|&(key,l)|{
            let g=l.good?;
            if self.products.medium[g.0]||!l.can_put(v.id,self.parameters,self.products)
                ||!intent.drop_job&&self.job_uses(g){return None;}
            // 已经在手的耗材和盛器留作当批加工。过期后照常卸货，
            // 不改变为约定交割腾重的入口。
            if self.preparing(g){return None;}
            let mut keep=0;
            if self.items[&l.resource].trade{
                let spare=self.surplus(&l.resource);
                if spare>0&&l.for_home(v.id,&v.body,self.items,self.products)&&self.storing(g).is_none_or(|short|short<=0){return None;}
                let order=self.order_qty(g).max(self.storage_sale(g));
                if order>0&&spare>0&&!self.stalled(g,spare)&&self.sale_lot(key,l){
                    let remaining=left.entry(g).or_insert(order.min(spare));
                    keep=l.qty.min(*remaining);
                    *remaining-=keep;
                }
            }
            (l.qty>keep).then(||(key.clone(),(l.qty-keep) as i64))
        });
        let (key,qty)=lots.next()?;
        intent.extra.extend(lots);
        let put=Action::Stow{direction:Direction::Put,owner:v.id.into(),key,qty,to:v.body.household.first().cloned()};
        Some(Plan::Start(put,self.parameters.stow_minutes*(1+intent.extra.len() as i64)))
    }

    // 致死的缺口无处可补、背的货又压慢了脚步时，就地放下最重的一批不救命的货。
    // 盛器和能补这些缺口的东西留着；放完其余仍走不动，才放下钱。放下的仍归本人。
    pub(super) fn shed(&self,needs:&[usize])->Option<Plan>{
        let v=&self.view;
        let (p,points)=(self.parameters,&self.parameters.speed);
        let load=self.carried_mass();
        let speed=v.motion.speed(points,self.scale,load);
        if speed>=v.motion.speed(points,self.scale,0){return None;}
        // 体内储备可经饱腹等上游需要补回。保护食物和找补给都沿同一条 overflow 链，
        // 不能因致死的末端本身没有摄入表，就把能救命的上游补给当作杂货卸掉。
        let relief:Vec<_>=v.body.needs.iter().enumerate().filter_map(|(i,first)|{
            let mut n=first;
            loop{
                if needs.iter().any(|&j|v.body.needs[j].id==n.id){return Some(i);}
                n=v.body.needs.iter().find(|next|Some(&next.id)==n.overflow.as_ref())?;
            }
        }).collect();
        let helps=|name:&str|relief.iter().any(|&i|self.nutrition_at(i,name)>0);
        let mut money=Vec::new();
        let mut candidates=Vec::new();
        for &(key,l) in &v.lots{
            let Some(g)=l.good else{continue};
            if !l.can_put(v.id,p,self.products)||self.products.container[g.0]||helps(&l.resource){continue;}
            let mass=l.qty*i128::from(self.products.mass[g.0]);
            if mass<=0{continue;}
            let slot=if self.products.medium[g.0]{&mut money}else{&mut candidates};
            slot.push((key,l.qty,mass));
        }
        candidates.sort_by_key(|&(key,_,mass)|(std::cmp::Reverse(mass),key));
        money.sort_by_key(|&(key,_,mass)|(std::cmp::Reverse(mass),key));
        let non_money_mass=candidates.iter().map(|r|r.2).sum::<i128>();
        if v.motion.speed(points,self.scale,(load-non_money_mass).max(0))<=0{candidates.extend(money);}
        let &(key,qty,_)=candidates.first()?;
        let reaches=|count:usize,dropped:i128,unload_cost:i64|{
            let speed=v.motion.speed(points,self.scale,(load-dropped).max(0));
            if speed<=0{return false;}
            let lots:Vec<_>=v.lots.iter().copied().filter(|(k,l)|l.owner!=v.id||!candidates[..count].iter().any(|r|r.0==*k)).collect();
            let core=SubjectiveView{id:v.id,site:v.site,body:v.body.clone(),motion:v.motion,
                here:v.here.iter().map(|s|crate::view::LocalStock{point:s.point,tap:s.tap,row:s.row,available:s.available}).collect(),
                known:vec![],recalled:v.recalled.clone(),offers:self.cap.visible_terms(self.county,&lots),lots,speed,minute:v.minute};
            let Ok(mut probe)=self.cap.rebuild_belief(self.county,core,self,(load-dropped).max(0)) else{return false;};
            self.cap.fill_routes(self.county,&mut probe);
            relief.iter().any(|&i|{
                let n=&probe.view.body.needs[i];
                probe.journey(i,n,probe.left(n)).is_some_and(|choice|matches!(choice.plan,
                    Plan::Start(Action::Walk{..},dt) if dt.saturating_add(unload_cost)<self.left(&v.body.needs[i])))
            })
        };
        // 最快速度配最短一次卸货耗时仍不可达，则任何较小前缀也无路可走。
        // 用乐观耗时筛除，避免满卸耗时过长时错过较短前缀的生路。
        let all_mass=candidates.iter().map(|r|r.2).sum::<i128>();
        if !reaches(candidates.len(),all_mass,p.stow_minutes){return None;}
        let mut dropped=0;
        let mut prev_speed=speed;
        for (index,&(_,_,mass)) in candidates.iter().enumerate(){
            dropped+=mass;
            let speed=v.motion.speed(points,self.scale,(load-dropped).max(0));
            if speed<=prev_speed{continue;}
            prev_speed=speed;
            if !reaches(index+1,dropped,(index as i64+1).saturating_mul(p.stow_minutes)){continue;}
            let put=Action::Stow{direction:Direction::Put,owner:v.id.into(),key:key.clone(),qty:i64::try_from(qty).ok()?,to:None};
            return Some(Plan::Start(put,p.stow_minutes));
        }
        None
    }
}
