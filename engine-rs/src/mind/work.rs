use super::{Action,Belief,Game,County,Plan,Selection,Trip,UNIT,ratio,ceiling,SubjectiveView,Table,Item};
use crate::{body::curve,data::{Direction,Recipe},index::{Good,Site},memory::{Order,Trace},trade::Quote};

pub(super) fn yield_per_batch(p:&crate::data::Parameters,scale:i64,r:&Recipe,skill:i64,qty:i64)->i64{
    let fail=curve(&p.failure,skill-r.minimum);
    let spill=curve(&p.spill,skill);
    let kept=qty-ratio(qty,spill,scale);
    ratio(kept,scale-fail,scale)
}

#[derive(Default)]
pub(super) struct Intent{
    pub sold:Option<super::AfterSale>,
    pub goal:Option<(Site,usize)>,
    pub job:Option<Order>,
    pub drop_job:bool,
    pub tidying:bool,
    pub extra:Vec<(String,i64)>,
    pub stall:Vec<(Good,i64)>,
    pub listings:Vec<(bool,Selection)>,
}

impl Intent{
    pub(super) fn list(&mut self,s:Selection,deadly:bool){
        if let Some((was,old))=self.listings.iter_mut().find(|(_,r)|r.targets["want"]==s.targets["want"]){
            if (deadly,s.numbers["qty"])>(*was,old.numbers["qty"]){*was=deadly;*old=s;}
        }else{self.listings.push((deadly,s));}
    }
}

// forHome 排除的是 takePairs 中需要容器的取用产物。散装固体即使也能直接采集，
// 仍要按家中余量决定归户。候选来自本人手边的可支配批次。
pub(super) fn for_home(v:&SubjectiveView<'_>,lot:&crate::ledger::Lot,items:&Table<Item>,products:&crate::index::Products)->bool{
    lot.loose&&lot.owner==v.id&&lot.place.is_none()&&!products.needs_vessel(&lot.resource)&&
        items.get(&lot.resource).is_some_and(|it|!it.medium&&it.supply[&v.body.species].values().any(|&n|n>0))
}

impl Order{
    pub(super) fn seen(b:&Belief<'_>,o:&Quote<'_>)->Self{
        Self{site:b.location,seq:o.seq,expires:o.expires,give:o.goods.give,qty:o.qty,
            want:o.goods.want,count:o.want_qty}
    }
}

impl Game{
    // 只读本次亲眼所见。与 standing 一样排除自己的单、私下还价、忙碌和不能交货的挂单。
    // 是否付得起是听者的事，不能拿 cannot 当作挂单失效。
    pub(super) fn order_update<'a>(&'a self,c:&'a County,id:&str,b:&mut Belief<'a>)
        ->Option<(Option<Order>,Vec<(Good,i64,Trace)>)>{
        let location=b.location;
        let now=b.view.minute;
        let market=b.recall.market==Some(location);
        let mut job=b.recall.job;
        if !market&&job.is_none(){return None;}
        let mut heard=Vec::<(Good,i64)>::new();
        // jobSeen 查本人能看见的原单。挂单人暂时忙碌会阻止新接单，未撤的旧约仍在。
        if let Some(j)=job.as_mut().filter(|j|j.site==location){
            if let Some(o)=b.view.offers.iter().find(|o|!o.mine&&o.seq==j.seq){j.expires=o.expires;}
            else{job=None;}
        }
        for o in b.view.offers.iter().filter(|o|market&&!o.mine&&!o.reply&&!o.busy){
            if !o.goods.gives_money||o.goods.wants_money{continue;}
            let g=o.goods.want;
            if !c.products.solid[g.0]&&!c.products.made[g.0]{continue;}
            match heard.binary_search_by_key(&g,|e|e.0){
                Ok(k)=>heard[k].1+=o.want_qty,
                Err(k)=>heard.insert(k,(g,o.want_qty)),
            }
        }
        job=job.filter(|j|j.expires>now);
        let mut orders=b.recall.orders.clone();
        if market{
            let open=c.parameters.market.hours(now,c.day).1.is_some();
            orders.retain(|(g,_,t)|t.fresh(&c.parameters,now)&&
                (!open||heard.binary_search_by_key(g,|e|e.0).is_ok()||b.goods_spare(*g)<=0));
            if !heard.is_empty(){
                for (g,qty) in heard{
                    let position=orders.binary_search_by_key(&g,|e|e.0);
                    if position.is_ok_and(|k|orders[k].1==qty){continue;}
                    if !c.products.solid[g.0]&&!b.craft.iter().any(|(_,r,s)|b.expected(r,*s,g)){continue;}
                    if !b.routes_ready{self.routes(c,id,b);}
                    if !b.can_supply(g){continue;}
                    let entry=(g,qty,Trace{minute:now,repeats:0});
                    match position{
                        Ok(k)=>orders[k]=entry,
                        Err(k)=>orders.insert(k,entry),
                    }
                }
            }
            // noteOrders 以市集为主体写一份求购表。内容变了才更新整份记忆的日期。
            if orders!=b.recall.orders{
                for (_,_,seen) in &mut orders{*seen=Trace{minute:now,repeats:0};}
            }
        }
        (job!=b.recall.job||orders!=b.recall.orders).then_some((job,orders))
    }
}

impl Belief<'_>{
    pub(super) fn wants(&self,g:Good)->i128{
        self.recall.wants.iter().chain(self.kin.iter()
            .flat_map(|k|&k.wants)).filter(|(id,_)|*id==g).map(|(_,n)|*n as i128).max().unwrap_or(0)
    }
    pub(super) fn feeling(&self,resource:&str)->bool{
        let b=&self.view.body;
        b.needs.iter().any(|n|n.severity>0&&n.feel.is_some_and(|t|n.severity>=t)
            &&self.items[resource].supply[&b.species].get(&n.id).is_some_and(|s|*s>0))
    }
    fn piece(&self,g:Good,i:usize)->i128{
        let b=&self.view.body;
        let need=&b.needs[i];
        if let Some((_,units))=self.nutrition.get(i).filter(|(id,_)|*id==need.id){
            let q=units[g.0];
            return if q>0{ratio(q,UNIT,need.reserve).max(0) as i128}else{0};
        }
        self.items[self.products.name(g)].supply[&b.species].get(&need.id)
            .map_or(0,|q|ratio(*q,UNIT,need.reserve).max(0) as i128)
    }

    fn over(&self,i:usize)->i128{
        let stock=self.pantry.iter().map(|&(g,q)|self.piece(g,i)*q).sum::<i128>();
        stock-ratio(self.daily(i),self.recall.buffer.unwrap(),UNIT) as i128
    }

    fn margin(&self,g:Good)->impl Iterator<Item=(usize,i128)>+'_{
        (0..self.view.body.needs.len()).filter_map(move |i|{
            let piece=self.piece(g,i);
            (piece>0&&self.daily(i)>0).then_some((i,piece))
        })
    }

    pub(super) fn surplus(&self,resource:&str)->i128{
        let g=self.products.id[resource];
        let stock=self.owned(resource);
        self.margin(g).map(|(i,p)|stock.min(self.over(i).max(0)/p)).min()
            .unwrap_or_else(||self.goods_spare(g))
    }

    fn goods_spare(&self,g:Good)->i128{
        let name=self.products.name(g);
        let it=&self.items[name];
        if it.medium||!it.supply[&self.view.body.species].is_empty(){return 0;}
        let hand=self.view.lots.iter().filter(|(_,l)|l.owner==self.view.id&&l.loose&&l.resource==name).map(|(_,l)|l.qty).sum::<i128>();
        hand.min((self.owned(name)-self.wants(g)).max(0))
    }
    fn pledged(&self,g:Good)->i128{
        if self.products.medium[g.0]{return 0;}
        let family=self.kin.iter().flat_map(|r|&r.asks).filter(|(k,_)|*k==g).map(|(_,n)|*n as i128);
        let own=self.view.offers.iter().filter(|o|o.mine&&o.give==self.products.name(g)).map(|o|o.qty as i128);
        family.chain(own).sum()
    }

    // 同一笔交割连同耗料和预计成品合并计算，只有净减少的需要才检查安全边际。
    pub(super) fn keeps(&self,want:Good,delta:&[(Good,i128)])->bool{
        let name=self.products.name(want);
        if self.items[name].medium||self.feeling(name){return false;}
        let net=|g:Good,n:i128|if n<0{n-self.pledged(g)}else{n};
        if self.margin(want).next().is_none(){
            let change=delta.iter().find(|(g,_)|*g==want).map_or(0,|&(_,q)|net(want,q));
            if self.owned(name)+change<self.wants(want){return false;}
        }
        (0..self.view.body.needs.len()).filter(|&i|self.daily(i)>0).all(|i|{
            let change=delta.iter().map(|&(g,q)|self.piece(g,i)*net(g,q)).sum::<i128>();
            change>=0||self.over(i)+change>=0
        })
    }

    fn lasts(&self,g:Good,n:i128)->i128{
        self.margin(g).map(|(i,p)|p*n*UNIT as i128/self.daily(i) as i128).max().unwrap_or(0)
    }

    pub(super) fn sought(&self,g:Good)->i128{
        self.kin.iter().flat_map(|r|&r.bids).filter(|(k,_)|*k==g).map(|(_,n)|*n as i128).sum()
    }
    pub(super) fn lacks(&self,g:Good)->i128{
        (self.wants(g)-self.owned(self.products.name(g))-self.sought(g)).max(0)
    }

    pub(super) fn may_sell(&self,o:Order,delta:&[(Good,i128)],minutes:i64)->bool{
        if !self.keeps(o.want,delta){return false;}
        let pay=self.products.name(o.give);
        if self.items[pay].medium{
            return self.ask(self.products.name(o.want),pay,o.count.into()).is_some_and(|n|n<=o.qty as i128);
        }
        if self.lacks(o.give)>0{return true;}
        if !self.margin(o.give).any(|(i,_)|self.over(i)<0)||self.free_at_source(pay){return false;}
        let work=minutes as i128*UNIT as i128/self.day as i128;
        let spent=delta.iter().filter(|(_,n)|*n<0).map(|&(g,n)|self.lasts(g,-n)).fold(work,i128::max);
        self.lasts(o.give,o.qty.into())>=spent
    }

    fn minutes(&self)->i64{self.parameters.stow_minutes}

    pub(super) fn deliver(&self)->Option<Plan>{
        let v=&self.view;
        self.residence?;
        let house=v.body.household.first()?;
        for (index,(key,l)) in v.lots.iter().enumerate(){
            if !for_home(v,l,self.items,self.products){continue;}
            let kept=v.lots[..index].iter().filter(|(_,p)|p.resource==l.resource&&p.loose&&p.owner==v.id&&p.place.is_none())
                .map(|(_,p)|p.qty).sum::<i128>();
            let qty=l.qty-(self.surplus(&l.resource)-kept).max(0);
            #[cfg(test)]
            if qty>0{eprintln!("HOME {} at {} {} carried {} household {} spare {} delivery {}",
                v.id,v.minute,l.resource,l.qty,self.owned(&l.resource),self.surplus(&l.resource),qty);}
            if qty>0{return Some(Plan::Start(Action::Stow{direction:Direction::Put,owner:l.owner.clone(),
                key:(*key).clone(),qty:qty as i64,to:Some(house.clone())},self.minutes()));}
        }
        None
    }

    // sellTrip 在出发前和到家拿货时都只比较步速。容器余量由实际取用判定。
    fn unslowed(&self,name:&str,limit:i128)->i128{
        let v=&self.view;
        let mass=self.items[name].mass;
        if limit<=0||mass<=0{return 0;}
        let held=v.lots.iter().filter(|(_,l)|l.place.is_none()).filter_map(|(_,l)|self.items.get(&l.resource).map(|it|it.mass as i128*l.qty)).sum::<i128>();
        let speed=|n:i128|curve(&self.parameters.speed,((held+n*mass as i128)*self.scale as i128/v.body.capacity as i128).min(i64::MAX as i128) as i64);
        let base=speed(0);
        let (mut lo,mut hi)=(0,limit);
        while lo<hi{
            let mid=(lo+hi+1)/2;
            if speed(mid)>=base{lo=mid;}else{hi=mid-1;}
        }
        lo
    }

    fn pick(&self,name:&str,qty:i128)->Option<Plan>{
        let v=&self.view;
        for (key,l) in &v.lots{
            if l.place.is_none()||l.resource!=name||!l.loose{continue;}
            let pending=self.picking.iter().filter(|(owner,k,_)|*owner==l.owner&&*k==key.as_str()).map(|(_,_,q)|q).sum::<i128>();
            let lo=self.unslowed(name,qty.min(l.qty-pending));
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

    pub(super) fn gather(&self,name:&str,wanted:i128)->Option<Plan>{
        if !self.products.solid[self.products.id[name].0]{return None;}
        // sourcesOf 先选最近的取用点。脚下能接触的存量单元路程为零，即使
        // 本人背不动一件也不能改走一遍到同一堆的路。
        if self.local_town==self.town&&self.town.is_some()&&self.view.here.iter().any(|x|
            !x.row.vessel&&x.row.product==name&&x.available>0){
            let (action,_,_,max)=self.harvest.iter().find(|(_,_,product,_)|product==name)?;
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
        // stepFor 已排除单批能交割的现货。分成数批的总量够也不能跨批支付，
        // 原版 craftStep 仍从一批起试做，合计数量只参与求最少批数。
        if factor<=0||recipe.minutes<=0{return None;}
        let mut batches=1;
        let expected=|k:i64|{
            let made=output.qty as i128*k as i128;
            (made-made*spill as i128/scale as i128)*(scale-fail) as i128/scale as i128
        };
        if expected(1)<=0{return None;}
        if job.is_some(){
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
        let workplace=match job{
            Some(j) if j.site==self.location=>self.local_town,
            Some(j)=>self.trips.iter().find(|t|t.site==j.site).and_then(|t|t.town),
            None=>self.town,
        };
        let station=if fits(self.tools,false){None}else{
            Some(self.trips.iter().filter(|t|workplace.is_some()&&t.town==workplace&&fits(t.tools,true)).min_by_key(|t|t.minutes)?)
        };
        let out=station.map_or(0,|t|t.minutes);
        let back=match job{
            Some(j) if j.site==self.location=>out,
            Some(j)=>self.trips.iter().find(|t|t.site==j.site)?.minutes,
            None=>0,
        };
        let mut first=None;
        let mut change=Vec::new();
        if let Some(o)=job{change.push((o.want,expected(batches)-o.count as i128));}
        for group in recipe.inputs.iter().filter(|g|g.iter().all(|o|o.consumed)){
            let candidates=||group.iter().flat_map(|o|o.items.iter().map(move |it|(it,o.qty as i128*batches as i128)));
            let (it,qty)=candidates().find(|(it,q)|hand(it,false)>=*q).or_else(||candidates().next())?;
            let &g=self.products.physical.get(it)?;
            let key=self.products.name(g);
            if job.is_some(){
                if hand(it,false)<qty{return None;}
                if let Some((_,n))=change.iter_mut().find(|(k,_)|*k==g){*n-=qty;}
                else{change.push((g,-qty));}
            }
            let short=qty-hand(it,true);
            if short>0&&(station.is_some()||job.is_none())&&first.is_none(){
                first=self.pick(key,short);
                if first.is_none(){
                    if job.is_some(){return None;}
                    return self.gather(key,short).map(|plan|(plan,duration));
                }
            }
        }
        if let Some(o)=job{
            if !recipe.inputs.iter().any(|g|g.iter().all(|i|i.consumed))||!self.may_sell(o,&change,duration){return None;}
        }
        let time=duration+out+back+if first.is_some(){self.minutes()}else{0};
        let step=first.or_else(||station.map(Self::go)).unwrap_or_else(||Plan::Start(
            Action::Craft{recipe:name.into(),batches,skill},duration));
        Some((step,time))
    }

    pub(super) fn work_step(&self,o:Order)->Option<(Plan,i64)>{
        let name=self.products.name(o.want);
        if self.view.lots.iter().any(|(_,l)|l.place.is_none()&&l.resource==name&&l.qty>=o.count.into()){
            if self.recall.job.is_none()||!self.may_sell(o,&[(o.want,-(o.count as i128))],0){return None;}
            let t=self.trips.iter().find(|t|t.site==o.site)?;
            return Some((Self::go(t),t.minutes));
        }
        self.craft.iter().find_map(|(key,r,s)|self.produce(key,r,*s,name,Some(o)))
    }

    pub(super) fn work_order(&self)->Option<(Plan,Order)>{
        if self.recall.job.is_none()&&self.craft.is_empty(){return None;}
        let v=&self.view;
        let orders=self.recall.job.into_iter().chain(v.offers.iter().filter(|o|
            self.recall.job.is_none()&&!o.mine&&!o.reply&&!o.busy&&self.products.made[o.goods.want.0])
            .map(|o|Order::seen(self,o)));
        let jobs:Vec<_>=orders.filter_map(|o|{
            let (step,dt)=self.work_step(o)?;
            (o.expires-v.minute>dt).then_some((step,o,dt))
        }).collect();
        let coin=jobs.iter().map(|(_,o,_)|o.give).filter(|g|self.items[self.products.name(*g)].medium).min();
        jobs.into_iter().min_by(|(_,a,x),(_,b,y)|self.worth(coin,*a,*x,*b,*y)).map(|(step,o,_)|(step,o))
    }

    fn heap(&self,g:Good)->bool{
        if !self.products.solid[g.0]||self.town.is_none(){return false;}
        let name=self.products.name(g);
        self.view.here.iter().any(|s|s.row.product==name&&s.available>0)||
            self.trips.iter().any(|t|t.town==self.town&&t.products.contains(&name))
    }

    fn expected(&self,r:&Recipe,skill:i64,product:Good)->bool{
        let Some(o)=r.outputs.iter().find(|o|self.products.name(product)==o.resource) else{return false;};
        yield_per_batch(self.parameters,self.scale,r,skill,o.qty)>0
    }

    // 冻结版 recipeFor。只从已知的本聚落原料堆和工具中判断能否供货。
    fn possible_recipe(&self,r:&Recipe,skill:i64,product:Option<Good>)->bool{
        if !product.map_or_else(||r.outputs.iter().any(|o|self.expected(r,skill,self.products.id[&o.resource])),
            |g|self.expected(r,skill,g)){return false;}
        let mut used=false;
        for group in r.inputs.iter().filter(|g|g.iter().all(|x|x.consumed)){
            used=true;
            if !group.iter().flat_map(|o|&o.items).any(|k|self.products.physical.get(k).is_some_and(|&g|self.heap(g))){return false;}
        }
        let fits=|tools:&[String],away:bool|r.inputs.iter().filter(|g|g.iter().all(|o|!o.consumed)).all(|g|
            g.iter().any(|o|o.items.iter().any(|it|o.qty==1&&tools.contains(it)||
                self.view.lots.iter().filter(|(_,l)|(!away||l.place.is_none())&&self.items.get(&l.resource).is_some_and(|x|x.item==*it))
                    .map(|(_,l)|l.qty).sum::<i128>()>=o.qty as i128)));
        used&&(fits(self.tools,false)||self.trips.iter().any(|t|t.town==self.town&&fits(t.tools,true)))
    }

    fn can_supply(&self,g:Good)->bool{
        self.heap(g)||self.products.made[g.0]&&self.craft.iter().any(|(_,r,s)|self.possible_recipe(r,*s,Some(g)))
    }

    pub(super) fn visit(&self)->bool{
        let at=self.view.minute;
        self.recall.orders.iter().any(|(_,_,t)|t.fresh(self.parameters,at))||
            !self.has_money()&&self.can_gather||
            self.recall.markets.iter().any(|m|Some(m.key)==self.recall.market&&m.time.fresh(self.parameters,at)&&
                m.value.bids.iter().any(|&(g,n)|n>0&&self.can_supply(g)))||
            self.craft.iter().any(|(_,r,s)|self.possible_recipe(r,*s,None))
    }

    pub(super) fn supply(&self)->Option<Plan>{
        for &(key,qty,t) in &self.recall.orders{
            if !t.fresh(self.parameters,self.view.minute){continue;}
            let name=self.products.name(key);
            let bulk=self.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.loose&&l.resource==name).map(|(_,l)|l.qty).sum::<i128>();
            let short=qty as i128-bulk.min(self.owned(name)-self.wants(key));
            if short<=0||self.unslowed(name,1)<1{continue;}
            if let Some((k,r,s))=self.craft.iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(key))){
                if let Some((step,_))=self.produce(k,r,*s,name,None){return Some(step);}
            }else if let Some(step)=self.gather(name,short){return Some(step);}
        }
        None
    }

    pub(super) fn market_trip(&self,intent:&mut Intent,felt:bool,broke:bool,shopping:&[(usize,i64)],close:Option<i64>)->Option<Plan>{
        let market=self.recall.market?;
        let v=&self.view;
        let (demand,supply)=self.recall.market_evidence(self.parameters,v.minute);
        let open=close.is_some();
        if !open&&!demand&&!supply{return None;}
        let journey=self.market_only.as_ref().or_else(||self.trips.iter().find(|t|t.site==market));
        let buy=||{
            if !self.has_money(){return None;}
            let missing=!felt&&open&&self.recall.wants.iter().chain(self.kin.iter().flat_map(|k|&k.wants)).any(|(g,_)|self.lacks(*g)>0);
            if !missing&&(shopping.is_empty()||!open&&!supply){return None;}
            self.depart(journey?,shopping)
        };
        if felt&&!broke||!open&&!demand{return buy();}
        let mut fetch=None;
        let mut home=false;
        if self.location==market||journey.is_some_and(|t|self.affords(t.minutes)){
            for &(g,_) in &self.pantry{
                let name=self.products.name(g);
                let it=&self.items[name];
                if !it.trade||it.medium{continue;}
                let food=!it.supply[&v.body.species].is_empty();
                if !food&&(!open||!self.recall.orders.iter().any(|&(k,_,t)|k==g&&t.fresh(self.parameters,v.minute))){continue;}
                let spare=self.surplus(name);
                if spare<=0||self.recall.stall.iter().chain(self.kin.iter().flat_map(|r|&r.stall)).any(|(k,n)|*k==g&&*n as i128>=spare){continue;}
                let carried=v.lots.iter().any(|(_,l)|l.place.is_none()&&l.loose&&l.resource==name);
                if carried{
                    if self.location==market{intent.stall.push((g,spare as i64));}
                    else{return self.depart(journey?,&[]);}
                }else if v.site==self.home{
                    if fetch.is_none(){fetch=self.pick(name,spare);}
                }else if !home&&self.unslowed(name,1)>0{
                    home=v.recalled.iter().any(|(place,o)|Some(*place)==self.residence&&
                        (o.stored.iter().any(|l|l.spendable&&l.resource==name)||o.household.iter().any(|(k,q)|*k==g&&*q>0)));
                }
            }
        }
        if !intent.stall.is_empty(){return None;}
        if home{return self.trips.iter().find(|t|t.place==self.home).map(Self::go);}
        if fetch.is_some(){return fetch;}
        if felt{return None;}
        if let Some(step)=buy(){return Some(step);}
        let trip=journey?;
        if open&&self.visit(){return self.depart(trip,&[]);}
        None
    }
}
