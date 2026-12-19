use super::{Action,Belief,Game,County,Plan,Selection,Trip,UNIT,ratio,ceiling,exchange::bid_total};
use crate::{body::curve,data::{Direction,Recipe},index::{Good,Site},memory::{Order,Trace},trade::Quote};

#[derive(Default)]
pub(super) struct Intent{
    pub goal:Option<(Site,usize)>,
    pub job:Option<Order>,
    pub drop_job:bool,
    pub stall:Vec<(Good,i64)>,
}

impl Order{
    fn seen(b:&Belief<'_>,o:&Quote<'_>)->Self{
        Self{site:b.location,seq:o.seq,expires:o.expires,give:b.products.id[o.give],qty:o.qty,
            want:b.products.id[o.want],count:o.want_qty}
    }
}

impl Game{
    // 离开挂单处以后不查该单是否还在，只按亲见的截止时间办事。
    pub(super) fn note_orders(&mut self,c:&County,id:&str){
        let a=&self.actors[id];
        let location=a.location;
        let now=self.minute;
        let market=a.recall.market==Some(location);
        let mut job=a.recall.job;
        if !market&&job.is_none(){return;}
        let mut heard=vec![];
        if !self.offers.is_empty()||job.is_some_and(|j|j.site==location){
            let quotes=self.visible_terms(c,id,&a.site);
            if let Some(j)=job.as_mut().filter(|j|j.site==location){
                if let Some(o)=quotes.iter().find(|o|o.seq==j.seq&&!o.mine&&!o.reply){
                    j.expires=o.expires;
                }else{job=None;}
            }
            if market{
                for o in quotes.iter().filter(|o|!o.mine&&!o.reply&&!o.busy&&!c.items[o.want].medium){
                    let good=c.products.id[o.want];
                    if c.products.drawn[good.0]||c.recipes.values().any(|r|r.outputs.iter().any(|out|out.resource==o.want)){
                        heard.push((good,o.want_qty));
                    }
                }
            }
        }
        let r=&mut self.actors.get_mut(id).unwrap().recall;
        r.job=job.filter(|j|j.expires>now);
        if heard.is_empty(){return;}
        heard.sort_unstable();
        for (key,qty) in heard{
            match r.orders.binary_search_by_key(&key,|e|e.0){
                Ok(k)=>{
                    let (_,q,t)=&mut r.orders[k];
                    if t.minute==now{*q+=qty;}else{*q=qty;t.revisit(&c.parameters,now);}
                }
                Err(k)=>r.orders.insert(k,(key,qty,Trace{minute:now,repeats:0})),
            }
        }
    }
}

impl Belief<'_>{
    fn wants(&self,g:Good)->i128{
        self.recall.wants.iter().chain(self.recall.kin.iter().filter(|k|k.seen.fresh(self.parameters,self.view.minute))
            .flat_map(|k|&k.wants)).filter(|(id,_)|*id==g).map(|(_,n)|*n as i128).max().unwrap_or(0)
    }
    pub(super) fn feeling(&self,resource:&str)->bool{
        let b=&self.view.body;
        b.needs.iter().any(|n|n.severity>0&&n.feel.is_some_and(|t|n.severity>=t)
            &&self.items[resource].supply[&b.species].get(&n.id).is_some_and(|s|*s>0))
    }
    // 家中需留下的量先按能缓解同一需要的全部货物相加，再扣掉全户耗量。
    pub(super) fn surplus(&self,resource:&str)->i128{
        let v=&self.view;
        let item=&self.items[resource];
        let owned=self.owned(resource);
        let mut spare=owned;
        let mut food=false;
        for (i,n) in v.body.needs.iter().enumerate(){
            let daily=self.daily(i);
            if daily<=0{continue;}
            let relief=|name:&str|self.items.get(name).and_then(|it|it.supply[&v.body.species].get(&n.id))
                .map_or(0,|u|ratio(*u,UNIT,n.reserve)) as i128;
            let piece=relief(resource);
            if piece<=0{continue;}
            food=true;
            let stock=v.lots.iter().map(|(_,l)|relief(&l.resource)*l.qty).sum::<i128>()
                +v.recalled.iter().flat_map(|(_,o)|&o.stored).map(|l|relief(&l.resource)*l.balance).sum::<i128>();
            let over=stock-ratio(daily,self.recall.buffer.unwrap(),UNIT) as i128;
            spare=spare.min(over.max(0)/piece);
        }
        if !food&&!item.medium{spare=(owned-self.wants(self.products.id[resource])).max(0);}
        spare
    }

    fn minutes(&self)->i64{self.parameters.stow["minutes"].as_i64().unwrap()}

    pub(super) fn deliver(&self)->Option<Plan>{
        let v=&self.view;
        if v.site!=self.home{return None;}
        let house=v.body.household.first()?;
        for (key,l) in &v.lots{
            if !l.loose||l.owner!=v.id||l.place.is_some(){continue;}
            let Some(it)=self.items.get(&l.resource) else{continue};
            if it.medium||!it.trade||it.supply[&v.body.species].is_empty()||self.products.drawn[self.products.id[&l.resource].0]{continue;}
            let qty=l.qty-self.surplus(&l.resource);
            #[cfg(test)]
            if qty>0{eprintln!("HOME {} at {} {} carried {} household {} spare {} delivery {}",
                v.id,v.minute,l.resource,l.qty,self.owned(&l.resource),self.surplus(&l.resource),qty);}
            if qty>0{return Some(Plan::Start(Action::Stow{direction:Direction::Put,owner:l.owner.clone(),
                key:(*key).clone(),qty:qty as i64,to:Some(house.clone())},self.minutes()));}
        }
        None
    }

    fn pick(&self,name:&str,qty:i128)->Option<Plan>{
        let v=&self.view;
        let mass=self.items[name].mass;
        if qty<=0||mass<=0{return None;}
        let held=v.lots.iter().filter(|(_,l)|l.place.is_none()).filter_map(|(_,l)|self.items.get(&l.resource).map(|it|it.mass as i128*l.qty)).sum::<i128>();
        let speed=|n:i128|curve(&self.parameters.speed,((held+n*mass as i128)*self.scale as i128/v.body.capacity as i128).min(i64::MAX as i128) as i64);
        for (key,l) in &v.lots{
            if l.place.is_none()||l.resource!=name||!l.loose{continue;}
            let pending=self.picking.iter().filter(|(k,_)|*k==key.as_str()).map(|(_,q)|q).sum::<i128>();
            let mut hi=qty.min(l.qty-pending);
            let mut lo=0;
            while lo<hi{
                let mid=(lo+hi+1)/2;
                if speed(mid)>=speed(0){lo=mid;}else{hi=mid-1;}
            }
            if lo>0{return Some(Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),
                key:(*key).clone(),qty:lo as i64,to:None},self.minutes()));}
        }
        None
    }

    fn go(t:&Trip<'_>)->Plan{
        Plan::Start(Action::Walk{place:t.place.into(),landing:t.landing.clone()},t.minutes)
    }
    fn carried(&self,name:&str)->i128{
        self.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.resource==name).map(|(_,l)|l.qty).sum()
    }

    fn gather(&self,name:&str,wanted:i128)->Option<Plan>{
        if let Some((action,_,_,max))=self.harvest.iter().find(|(_,_,product,_)|product==name){
            let Action::Work{method,..}=action else{return None};
            let minutes=ceiling(wanted.min(*max as i128)*self.items[name].mass as i128,self.parameters.methods[method].rate);
            let mut work=action.clone();
            if let Action::Work{asked,..}=&mut work{
                *asked=(*asked).min(ratio(minutes,self.parameters.methods[method].rate,self.items[name].mass));
            }
            return Some(Plan::Start(work,minutes));
        }
        self.trips.iter().filter(|t|t.town==self.town&&t.products.contains(&name)).min_by_key(|t|t.minutes).map(Self::go)
    }

    fn produce(&self,name:&str,recipe:&Recipe,skill:i64,product:&str,job:Option<Order>)->Option<(Plan,i64)>{
        let output=recipe.outputs.iter().find(|out|out.resource==product)?;
        let p=self.parameters;
        let scale=self.scale;
        let fail=curve(&p.failure,skill-recipe.minimum);
        let spill=curve(&p.spill,skill);
        if fail>=scale||spill>=scale{return None;}
        let factor=curve(&p.mastery,skill);
        let missing=job.map_or(1,|j|j.count as i128-self.carried(product));
        if missing<=0||factor<=0||recipe.minutes<=0{return None;}
        let mut batches=1;
        if job.is_some(){
            let expected=|k:i64|{
                let made=output.qty as i128*k as i128;
                (made-made*spill as i128/scale as i128)*(scale-fail) as i128/scale as i128
            };
            let mut hi=self.day*scale/(factor*recipe.minutes);
            if expected(hi)<missing{return None;}
            while batches<hi{
                let mid=(hi+batches)/2;
                if expected(mid)>=missing{hi=mid;}else{batches=mid+1;}
            }
        }
        let duration=ceiling(batches as i128*factor as i128*recipe.minutes as i128,scale);
        if duration>self.day{return None;}
        let hand=|item:&str,carried:bool|self.view.lots.iter().filter(|(_,l)|(!carried||l.place.is_none())
            &&self.items.get(&l.resource).is_some_and(|it|it.item==item)).map(|(_,l)|l.qty).sum::<i128>();
        let fits=|tools:&[String],away:bool|recipe.inputs.iter().filter(|g|g.iter().all(|o|!o.consumed)).all(|g|
            g.iter().any(|o|o.items.iter().any(|it|o.qty==1&&tools.contains(it)||hand(it,away)>=o.qty.into())));
        let station=if fits(self.tools,false){None}else{
            Some(self.trips.iter().filter(|t|t.town==self.town&&fits(t.tools,true)).min_by_key(|t|t.minutes)?)
        };
        let out=station.map_or(0,|t|t.minutes);
        let back=match job{
            Some(j) if j.site==self.location=>out,
            Some(j)=>self.trips.iter().find(|t|t.site==j.site)?.minutes,
            None=>0,
        };
        let mut first=None;
        for group in recipe.inputs.iter().filter(|g|g.iter().all(|o|o.consumed)){
            let candidates=||group.iter().flat_map(|o|o.items.iter().map(move |it|(it,o.qty as i128*batches as i128)));
            let (it,qty)=candidates().find(|(it,q)|hand(it,false)>=*q).or_else(||candidates().next())?;
            let key=self.items.iter().find(|(_,r)|r.item==*it)?.0;
            if job.is_some()&&(hand(it,false)<qty||self.surplus(key)<qty){return None;}
            let short=qty-hand(it,true);
            if short>0&&(station.is_some()||job.is_none())&&first.is_none(){
                first=self.pick(key,short);
                if first.is_none(){
                    if job.is_some(){return None;}
                    return self.gather(key,short).map(|plan|(plan,duration));
                }
            }
        }
        let time=duration+out+back+if first.is_some(){self.minutes()}else{0};
        let step=first.or_else(||station.map(Self::go)).unwrap_or_else(||Plan::Start(
            Action::Craft{recipe:name.into(),batches,skill},duration));
        Some((step,time))
    }

    fn work_step(&self,o:Order)->Option<(Plan,i64)>{
        let name=self.products.name(o.want);
        let pay=self.products.name(o.give);
        if self.items[name].medium||self.feeling(name){return None;}
        if self.items[pay].medium{
            let reserve=self.ask(name,pay,o.count.into())?;
            if reserve>o.qty as i128{return None;}
        }else if self.owned(pay)>=self.wants(o.give){return None;}
        if self.carried(name)>=o.count.into(){
            if self.recall.job.is_none()||self.surplus(name)<o.count.into(){return None;}
            let t=self.trips.iter().find(|t|t.site==o.site)?;
            return Some((Self::go(t),t.minutes));
        }
        self.craft.iter().find_map(|(key,r,s)|self.produce(key,r,*s,name,Some(o)))
    }

    pub(super) fn work_order(&self)->Option<(Plan,Order)>{
        let v=&self.view;
        let orders=self.recall.job.into_iter().chain(v.offers.iter().filter(|o|
            self.recall.job.is_none()&&!o.mine&&!o.reply&&!o.busy).map(|o|Order::seen(self,o)));
        orders.filter_map(|o|{
            let (step,dt)=self.work_step(o)?;
            (o.expires-v.minute>dt).then_some((step,o,dt))
        }).min_by(|(_,a,x),(_,b,y)|{
            let money=|o:&Order|self.items[self.products.name(o.give)].medium;
            money(b).cmp(&money(a)).then(a.give.cmp(&b.give))
                .then((b.qty as i128* *x as i128).cmp(&(a.qty as i128* *y as i128))).then(a.seq.cmp(&b.seq))
        }).map(|(step,o,_)|(step,o))
    }

    pub(super) fn supply(&self)->Option<Plan>{
        for &(key,qty,t) in &self.recall.orders{
            if !t.fresh(self.parameters,self.view.minute){continue;}
            let name=self.products.name(key);
            let short=qty as i128-self.surplus(name);
            if short<=0{continue;}
            if let Some((step,_))=self.craft.iter().find_map(|(k,r,s)|self.produce(k,r,*s,name,None)){return Some(step);}
            if let Some(step)=self.gather(name,short){return Some(step);}
        }
        None
    }

    fn ask(&self,name:&str,coin:&str,qty:i128)->Option<i128>{
        let wallet=self.owned(coin);
        if let Some(q)=self.prior(name,coin,qty,true){return Some(q);}
        if wallet==0&&!self.recall.deals.iter().any(|d|d.currency==coin)&&!self.view.offers.iter().any(|o|!o.mine&&o.want==coin){return None;}
        let b=&self.view.body;
        let n=b.needs.iter().enumerate().filter_map(|(i,n)|{
            let piece=ratio(*self.items[name].supply[&b.species].get(&n.id)?,UNIT,n.reserve);
            (piece>0).then(||self.buffer(i,piece))
        }).min().unwrap_or_else(||self.owned(name).max(ceiling(self.recall.buffer.unwrap().into(),UNIT) as i128));
        Some(bid_total(wallet.max(1),qty,n.max(qty),None,UNIT))
    }

    pub(super) fn market_trip(&self,intent:&mut Intent,felt:bool,close:Option<i64>)->Option<Plan>{
        let market=self.recall.market?;
        let v=&self.view;
        let until=close?;
        let coin=v.lots.iter().find(|(_,l)|l.place.is_none()&&l.loose&&self.items.get(&l.resource).is_some_and(|i|i.medium));
        let missing=self.recall.wants.iter().find(|(good,n)|self.owned(self.products.name(*good))<*n as i128);
        if self.location!=market{
            let t=self.trips.iter().find(|t|t.site==market)?;
            if t.minutes>=until-v.minute||v.body.alarm(self.day,false,true).is_some_and(|d|d<=t.minutes){return None;}
            if coin.is_some()&&(felt||missing.is_some()){return Some(Self::go(t));}
        }
        if felt&&coin.is_some(){return None;}
        let mut fetch=None;
        for (key,l) in &v.lots{
            let name=l.resource.as_str();
            let Some(it)=self.items.get(name) else{continue};
            if !it.trade||!l.loose||it.medium||self.feeling(name){continue;}
            let good=self.products.id[name];
            if it.supply[&v.body.species].is_empty()&&!self.recall.orders.iter().any(|(k,_,t)|*k==good&&t.fresh(self.parameters,v.minute)){continue;}
            let spare=self.surplus(name);
            if spare<=0||self.recall.stall.iter().any(|(k,n)|*k==good&&*n as i128>=spare){continue;}
            if self.location!=market{
                if l.place.is_none(){return self.trips.iter().find(|t|t.site==market).map(Self::go);}
                if fetch.is_none(){fetch=self.pick(name,spare);}
                continue;
            }
            if l.place.is_some()||l.owner!=v.id{continue;}
            intent.stall.push((good,spare as i64));
            if v.offers.iter().any(|o|o.mine&&o.give==name){continue;}
            let Some(pay)=coin.map(|(_,x)|x.resource.as_str()).or_else(||v.offers.iter().find(|o|self.items[o.want].medium).map(|o|o.want)) else{continue};
            let qty=spare.min(l.qty);
            let Some(price)=self.ask(name,pay,qty) else{continue};
            let mut s=Selection::default();
            s.lot=Some((v.id.into(),(*key).clone()));
            s.targets.insert("want".into(),pay.into());
            s.numbers.insert("qty".into(),qty as i64);
            s.numbers.insert("wantQty".into(),price as i64);
            s.numbers.insert("minutes".into(),until-v.minute);
            return Some(Plan::Negotiate("offer.post",s));
        }
        fetch
    }
}
