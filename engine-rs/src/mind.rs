mod exchange;
mod work;
mod vessel;
#[cfg(test)]
mod comparison;
use crate::{body::{ratio,Need,Table,UNIT},data::{County,Item,Cell,Parameters},game::{Game,Action},ledger::{Refusal,Source,UNKNOWN},view::{SubjectiveView,Selection}};
use crate::{game::Experience,index::Site};

// 主观决策只接收自己的体验和规则。可走的地点由已知地标及尚记得的经历投影，不转交异地存量。
struct Belief<'a>{
    view:SubjectiveView<'a>,
    products:&'a crate::index::Products,
    kin:Vec<std::borrow::Cow<'a,crate::memory::Kin>>,
    pantry:Vec<(crate::index::Good,i128)>,
    scale:i64,
    tools:&'a [String],
    recipes:&'a Table<crate::data::Recipe>,
    craft:Vec<(&'a str,&'a crate::data::Recipe,i64)>,
    town:Option<Site>,
    local_town:Option<Site>,
    filled:Vec<(usize,crate::index::Good)>,
    picking:Vec<(&'a str,&'a str,i128)>,
    recall:&'a crate::memory::Recall,
    location:Site,
    room:i64,
    memories:&'a [Experience],
    items:&'a Table<Item>,
    parameters:&'a Parameters,
    day:i64,
    home:&'a str,
    residence:Option<&'a str>,
    trips:Vec<Trip<'a>>,
    routes_ready:bool,
    harvest:Vec<(Action,i64,String,i64)>,
}

struct Trip<'a>{
    place:&'a str,
    site:Site,
    minutes:i64,
    landing:Cell,
    products:Vec<&'a str>,
    common:bool,
    hidden:bool,
    town:Option<Site>,
    tools:&'a [String],
}

enum Plan{
    Start(Action,i64),
    Negotiate(&'static str,Selection),
    Idle(Option<i64>)
}

struct Choice{goal:Option<(Site,usize)>,plan:Plan, benefit:i128,cost:i128}
impl Choice{
    fn new(action:Action,minutes:i64,relief:i64,left:i64)->Self{
        Self{goal:None,plan:Plan::Start(action,minutes),benefit:relief.into(),cost:minutes as i128*left as i128}
    }
    fn consider(self,best:&mut Option<Self>){
        if best.as_ref().is_none_or(|b|self.benefit*b.cost>b.benefit*self.cost){*best=Some(self);}
    }
}

fn ceiling(x:i128,d:i64)->i64{((x+d as i128-1)/d as i128) as i64}

impl Belief<'_>{
    fn portion(&self,n:&Need,item:&Item,have:i128)->Option<(i64,i64,i64)>{
        let v=&self.view;
        let idx=v.body.needs.iter().position(|m|m.id==n.id)?;
        let (qty,benefit)=v.body.serving(idx,item,have,self.room)?;
        let pace=self.parameters.pace[item.volumes.keys().next()?];
        Some((qty,ceiling(item.mass as i128*qty as i128,pace),benefit))
    }

    fn left(&self,n:&Need)->i64{
        let time=|s:i64,r:i64|ceiling(s as i128*self.day as i128,r).max(1);
        if n.awake<=0{return 1;}
        if let Some(m)=n.marks.iter().find(|&&m|m>n.severity){return time(*m-n.severity,n.awake);}
        if let Some(b)=self.view.body.needs.iter().find(|b|Some(&b.id)==n.overflow.as_ref()){
            let rate=ratio(n.awake,n.reserve,b.reserve);
            if let Some(m)=b.marks.iter().find(|&&m|m>b.severity&&rate>0){
                return time(UNIT-n.severity,n.awake)+time(*m-b.severity,rate);
            }
        }
        time(UNIT,n.awake)
    }

    fn relief(&self,idx:usize,n:&Need)->Option<Choice>{
        let v=&self.view;
        let left=self.left(n);
        let mut best=None;
        for (k,l) in &v.lots{
            if let Some((qty,time,benefit))=self.items.get(&l.resource).and_then(|it|self.portion(n,it,l.qty)){
                let from=Source::Lot(l.owner.clone(),(*k).clone());
                Choice::new(Action::Ingest{from,resource:l.resource.clone(),qty},time,benefit,left).consider(&mut best);
            }
        }
        if n.asleep<0{
            if let Some(time)=v.body.sleep(self.day){Choice::new(Action::Sleep,time,n.severity,left).consider(&mut best);}
        }
        for s in &v.here{if let Some((qty,time,benefit))=self.portion(n,&self.items[&s.row.product],s.available){
            let from=Source::Field(s.row.unit.clone(),s.row.stock.clone());
            Choice::new(Action::Ingest{from,resource:s.row.product.clone(),qty},time,benefit,left).consider(&mut best);
        }}
        for (action,time,product,qty) in &self.harvest{
            if let Some(unit)=self.items[product].supply[&v.body.species].get(&n.id).filter(|&&u|u>0){
                Choice::new(action.clone(),*time,ratio(*unit,UNIT,n.reserve)*qty,left).consider(&mut best);
            }
        }
        if best.is_some(){return best;}
        self.journey(idx,n,left)
    }

    fn evaluate(&self,intent:&mut work::Intent)->Option<Plan>{
        let v=&self.view;
        let mut choice=None;
        let mut unmet=false;
        if !v.offers.is_empty(){
            if let Some(until)=v.offers.iter().filter(|o|o.mine&&o.reply).map(|o|o.expires-v.minute).min(){
                return Some(Plan::Idle(Some(until)));
            }
            if let Some(plan)=self.sell(){return Some(plan);}
        }
        for (idx,n) in v.body.needs.iter().enumerate().filter(|(_,n)|n.severity>0&&n.feel.is_some_and(|s|s<=n.severity)){
            if let Some(step)=self.relief(idx,n){step.consider(&mut choice);}
            else if !self.routes_ready{return None;}
            else{
                // 眼前能补但暂时吃不下、仍愿去试、或记得能白取时，不为此项求购。
                let helps=|name:&str|self.items.get(name).is_some_and(|it|
                    it.supply[&v.body.species].get(&n.id).is_some_and(|&q|q>0));
                if v.lots.iter().any(|(_,l)|helps(&l.resource))||
                    v.here.iter().any(|s|s.available>0&&helps(&s.row.product))||
                    self.trips.iter().any(|t|!t.hidden&&(t.common&&t.products.iter().any(|r|helps(r))||
                        self.memories.iter().any(|m|m.site==t.site&&m.need==idx&&m.seen.fresh(self.parameters,v.minute)&&
                            m.stuck.is_none_or(|weight|v.body.gravity(idx)>weight)))){continue;}
                let known=self.memories.iter().filter(|m|m.need==idx&&m.seen.fresh(self.parameters,v.minute)).min_by_key(|m|m.site);
                if known.is_some_and(|m|self.trips.iter().any(|t|t.products.contains(&m.resource.as_str()))){continue;}
                unmet=true;
                let Some(bid)=self.bid(idx,n) else{continue;};
                match bid{
                    Plan::Negotiate("offer.post",s)=>intent.list(s,self.deadly(n)),
                    other=>return Some(other),
                }
            }
        }
        let at_market=self.recall.market==Some(self.location);
        if at_market{self.missing_goods(intent);}
        let felt=v.body.needs.iter().any(|n|n.severity>0&&n.feel.is_some_and(|s|s<=n.severity));
        if at_market&&(!felt||!self.has_money()){self.ask_listings(intent);}
        let delivery=self.deliver();
        if v.site==self.home&&delivery.is_some(){return delivery;}
        if let Some(step)=choice{
            if matches!(step.plan,Plan::Start(Action::Sleep,_)){
                if let Some(tidy)=self.unload(intent){return Some(tidy);}
            }
            intent.goal=step.goal;
            return Some(step.plan);
        }
        let (_,close)=self.parameters.market.hours(v.minute,self.day);
        if self.recall.job.is_some()||v.offers.iter().any(|o|!o.mine&&!o.reply)||close.is_some()||!self.recall.orders.is_empty()||self.recall.remembers_market(self.parameters,v.minute){
            if !self.routes_ready{return None;}
            if !felt{
                if let Some((step,job))=self.work_order(){
                    intent.job=Some(job);
                    return Some(step);
                }
                intent.drop_job=true;
                if let Some(step)=self.supply(){return Some(step);}
            }
            if let Some(step)=self.market_trip(intent,felt,unmet,close){return Some(step);}
        }
        if delivery.is_some(){
            if !self.routes_ready{return None;}
            if let Some(t)=self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)){
                return Some(Plan::Start(Action::Walk{place:self.home.into(),landing:t.landing.clone()},t.minutes));
            }
        }
        if let Some(tidy)=self.unload(intent){return Some(tidy);}
        let (market,_)=self.parameters.market.hours(v.minute,self.day);
        let next=v.body.alarm(self.day,false,true).into_iter().chain(self.recall.market.map(|_|market-v.minute)).min();
        Some(Plan::Idle(next))
    }
}

impl Game{
    fn projected<'a>(&'a self,c:&'a County,id:&'a str)->Result<Belief<'a>,Refusal>{
        let a=&self.actors[id];
        let v=self.local(c,id);
        let mut harvest=vec![];
        let commerce=a.recall.remembers_market(&c.parameters,self.minute)||a.recall.job.is_some()||!a.recall.orders.is_empty()||!v.offers.is_empty()||
            c.parameters.market.hours(self.minute,c.day).1.is_some();
        let mut pantry:Vec<(crate::index::Good,i128)>=Vec::new();
        let kin=if commerce||v.lots.iter().any(|(_,l)|l.place.is_none()&&l.loose&&
            c.items.get(&l.resource).is_some_and(|it|!it.medium&&!it.supply[&v.body.species].is_empty()&&!c.products.drawn[c.products.id[&l.resource].0])){
            let kin=self.household(c,id);
            let mut add=|g,q|pantry.push((g,q));
            for (_,l) in &v.lots{
                if let Some(&g)=c.products.id.get(&l.resource){add(g,l.qty);}
            }
            for (_,o) in &v.recalled{
                for l in o.stored.iter().filter(|l|l.spendable){
                    if let Some(&g)=c.products.id.get(&l.resource){add(g,l.balance);}
                }
                for &(g,q) in &o.household{add(g,q);}
            }
            for k in &kin{for &(g,q) in &k.carried{add(g,q);}}
            pantry.sort_unstable_by_key(|(g,_)|*g);
            pantry.dedup_by(|b,a|{
                if b.0!=a.0{return false;}
                a.1+=b.1;
                true
            });
            kin
        }else{vec![]};
        let mut picking=vec![];
        let mut filled=vec![];
        if commerce&&(c.parameters.market.hours(self.minute,c.day).1.is_some()||a.recall.remembers_market(&c.parameters,self.minute)){
            for (index,&(key,lot)) in v.lots.iter().enumerate(){
                if lot.place.is_none()||!c.items.get(&lot.resource).is_some_and(|it|!it.fits.is_empty()){continue;}
                for leg in self.ledger.contents(c,&lot.owner,key,1)?{
                    filled.push((index,c.products.id[&leg.resource]));
                }
            }
        }
        let mut craft=vec![];
        if commerce&&(a.recall.market==Some(a.location)||!v.body.needs.iter().any(|n|n.severity>0&&n.feel.is_some_and(|s|s<=n.severity))){
            for (name,recipe) in &c.recipes{
                if let Some(skill)=a.body.score(c,&recipe.skill,self.minute).1{craft.push((name.as_str(),recipe,skill));}
            }
        }
        if v.lots.iter().any(|(_,l)|l.place.is_some()){
            for other in &self.occupants[&a.site]{
                let b=&self.actors[other];
                if !b.body.household.iter().any(|h|a.body.household.contains(h)){continue;}
                if let Some(crate::game::Activity{action:Action::Stow{
                    direction:crate::data::Direction::Pick,owner,key,qty,..},..})=&b.activity{
                    picking.push((owner.as_str(),key.as_str(),*qty as i128));
                }
            }
        }
        for s in &v.here{
            let row=s.row;
            if s.available<=0 || !commerce&&c.items[&row.product].supply[&v.body.species].is_empty(){continue;}
            let mut qty=match self.limit(c,id,row){Ok(n)=>n,Err(e) if crate::ledger::precondition(e)=>continue,Err(e)=>return Err(e)};
            if row.vessel&&!a.recall.orders.is_empty(){
                qty=qty.min(vessel::free(&v,&c.items,&a.recall,&c.products,&c.parameters,&row.product));
                if qty<=0{continue;}
            }
            for (method,m) in &c.parameters.methods{
                if !m.kinds.contains(&row.kind){continue;}
                let time=ceiling(qty*c.items[&row.product].mass as i128,m.rate);
                let action=Action::Work{point:s.point.into(),stock:row.stock.clone(),method:method.clone(),asked:qty as i64};
                harvest.push((action,time,row.product.clone(),qty as i64));
                break;
            }
        }
        let room=v.body.room(self.minute,&c.parameters.emptying);
        let town=c.places[a.work_at(c)].town.as_ref().and_then(|n|c.geo.by_name.get(n)).copied();
        let local_town=c.places[&a.site].town.as_ref().and_then(|n|c.geo.by_name.get(n)).copied();
        Ok(Belief{view:v,filled,local_town,kin,pantry,products:&c.products,scale:c.scale,recipes:&c.recipes,craft,tools:&c.places[&a.site].tools,town,picking,recall:&a.recall,location:a.location,room,memories:&a.trials,items:&c.items,parameters:&c.parameters,day:c.day,home:a.work_at(c),residence:a.home.as_deref(),trips:vec![],routes_ready:false,harvest})
    }

    // 本地已能满足的需要不会使用异地方案。只在缺少本地选项时投影旅程。
    fn routes<'a>(&'a self,c:&'a County,id:&str,belief:&mut Belief<'a>){
        let a=&self.actors[id];
        self.bearings(c,&mut belief.view);
        let v=&belief.view;
        let commerce=belief.recall.remembers_market(&c.parameters,self.minute)||!belief.craft.is_empty()||!v.offers.is_empty()||belief.recall.job.is_some()||
            !belief.recall.orders.is_empty()||belief.parameters.market.hours(v.minute,belief.day).1.is_some();
        let felt=|i:usize|{
            let n=&v.body.needs[i];
            n.severity>0&&n.feel.is_some_and(|s|s<=n.severity)
        };
        for &site in &v.known{
            if site==a.location{continue;}
            let place=c.geo.name(site);
            let mut products=vec![];
            for &tap in &c.geo.direct[site.0]{
                if belief.recall.draw(tap,&c.parameters,v.minute)!=Some(0){
                    products.push(c.geo.source(tap).1.product.as_str());
                }
            }
            // 对账和市集只需可能供货、落脚、交货或提供工具的地点。纯地标不生成路线。
            let shop=commerce&&(
                !products.is_empty()||Some(site)==belief.recall.market||
                belief.recall.job.is_some_and(|j|j.site==site)||
                !belief.craft.is_empty()&&!c.places[place].tools.is_empty());
            if !shop&&a.home.as_deref()!=Some(place){
                let useful=|resource:&str|c.items.get(resource).is_some_and(|it|{
                    let supply=&it.supply[&v.body.species];
                    v.body.needs.iter().enumerate().any(|(i,n)|felt(i)&&supply.get(&n.id).is_some_and(|&q|q>0))
                });
                if !products.iter().any(|r|useful(r))&&
                   !a.trials.iter().any(|t|t.site==site&&felt(t.need)&&t.seen.fresh(&c.parameters,v.minute))&&
                   !v.recalled.iter().any(|(_,o)|o.site==site&&o.stored.iter().any(|l|useful(&l.resource))){continue;}
            }
            if let Ok((time,landing))=c.walk(v.site,&a.pos,place,v.minute,v.speed){
                let town=c.places[place].town.as_ref().and_then(|n|c.geo.by_name.get(n)).copied();
                let common=a.familiar.binary_search(&site).is_ok();
                let hidden=!c.geo.direct[site.0].is_empty()&&products.is_empty();
                belief.trips.push(Trip{site,place,minutes:time.max(1),landing,products,common,hidden,town,tools:&c.places[place].tools});
            }
        }
        belief.routes_ready=true;
    }

    pub fn decide(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        if self.actors[id].lost{return Ok(());}
        if !c.places.contains_key(&self.actors[id].site){return Err(UNKNOWN);}
        let memory=crate::phases::Phase::Memory.start();
        self.check_goal(c,id);
        self.note_orders(c,id)?;
        drop(memory);
        loop{
            use crate::phases::Phase;
            let project=Phase::Projection.start();
            let mut intent=work::Intent::default();
            let mut belief=self.projected(c,id)?;
            drop(project);
            if belief.view.offers.iter().any(|o|!o.mine){
                let _span=Phase::Travel.start();
                self.routes(c,id,&mut belief);
            }
            let local=Phase::LocalChoice.start();
            let choice=belief.evaluate(&mut intent);
            drop(local);
            let plan=match choice{
                Some(plan)=>plan,
                None=>{
                    intent=work::Intent::default();
                    let travel=Phase::Travel.start();
                    self.routes(c,id,&mut belief);
                    drop(travel);
                    let _span=Phase::FullChoice.start();
                    belief.evaluate(&mut intent).ok_or(UNKNOWN)?
                }
            };
            let local_rows=belief.view.offers.len();
            let trips=belief.trips.len();
            self.metrics.local_rows+=local_rows as u64;
            self.metrics.county_rows+=self.offers.len() as u64;
            self.metrics.routes+=trips as u64;
            #[cfg(test)]
            comparison::record(self,c,id,&plan);
            let _span=Phase::Start.start();
            let r=&mut self.actors.get_mut(id).unwrap().recall;
            if intent.drop_job||intent.job.is_some(){r.job=intent.job;}
            if !intent.stall.is_empty(){r.stall=intent.stall;}
            match plan{
                Plan::Start(action,dt)=>{
                    let staying=!matches!(action,Action::Walk{..}|Action::Sleep);
                    let household=!intent.tidying&&matches!(&action,Action::Stow{to:Some(_),..});
                    self.begin(c,id,action,self.minute+dt)?;
                    if !intent.extra.is_empty(){
                        self.actors.get_mut(id).unwrap().activity.as_mut().unwrap().extra=intent.extra;
                    }
                    if household{
                        let a=&self.actors[id];
                        let kin:Vec<_>=self.occupants[&a.site].iter().filter(|other|other.as_str()!=id&&
                            self.actors[*other].body.household.iter().any(|h|a.body.household.contains(h))).cloned().collect();
                        for other in kin{self.wake(&other,self.minute+dt);}
                    }
                    self.actors.get_mut(id).unwrap().recall.goal=intent.goal;
                    if staying{self.reconcile(c,id,intent.listings,Some(self.minute+dt))?;}
                    return Ok(());
                }
                Plan::Negotiate(op,s)=>{
                    match self.trade(c,id,op,&s){
                        Ok(_) if op=="offer.accept"=>continue,
                        Ok(_)=>{},
                        Err(e) if crate::ledger::precondition(e)=>{},
                        Err(e)=>return Err(e)
                    }
                    if let Some(by)=self.waiting(id){self.hold_listings(c,id,by)?;}
                    let wake=self.waiting(id)
                        .or_else(||self.actors[id].body.alarm(c.day,false,true).map(|t|self.minute+t));
                    if let Some(at)=wake{self.wake(id,at);}
                }
                Plan::Idle(delay)=>{
                    let next=delay.map(|dt|self.minute+dt);
                    if let Some(at)=next{self.wake(id,at);}
                    if let Some(by)=self.waiting(id){self.hold_listings(c,id,by)?;}
                    else{self.reconcile(c,id,intent.listings,next)?;}
                }
            }
            return Ok(());
        }
    }
}
