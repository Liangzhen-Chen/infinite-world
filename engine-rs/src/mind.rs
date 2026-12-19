use crate::{body::{ratio,Need,Table,UNIT},data::{County,Item,Cell,Parameters},game::{Game,Action},ledger::{Refusal,Source,DENIED,UNKNOWN},view::{SubjectiveView,Selection}};
use crate::{game::Experience,index::Site};

// 主观决策只接收自己的体验和规则。可走的地点由已知地标及尚记得的经历投影，不转交异地存量。
struct Belief<'a>{
    view:SubjectiveView<'a>,
    memories:&'a [Experience],
    items:&'a Table<Item>,
    parameters:&'a Parameters,
    day:i64,
    home:&'a str,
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
}

enum Plan{
    Start(Action,i64),
    Negotiate(&'static str,Selection),
    Idle(Option<i64>)
}

struct Choice{plan:Plan, benefit:i128,cost:i128}
impl Choice{
    fn new(action:Action,minutes:i64,relief:i64,left:i64)->Self{
        Self{plan:Plan::Start(action,minutes),benefit:relief.into(),cost:minutes as i128*left as i128}
    }
    fn consider(self,best:&mut Option<Self>){
        if best.as_ref().is_none_or(|b|self.benefit*b.cost>b.benefit*self.cost){*best=Some(self);}
    }
}

fn ceiling(x:i128,d:i64)->i64{((x+d as i128-1)/d as i128) as i64}

impl Belief<'_>{
    fn portion(&self,n:&Need,item:&Item,have:i128)->Option<(i64,i64,i64)>{
        let v=&self.view;
        let unit=*item.supply[&v.body.species].get(&n.id)?;
        let volume=item.volumes.values().sum::<i64>();
        if unit<=0 || volume<=0{return None;}
        let deficit=ratio(n.reserve,n.severity,UNIT);
        let needed=ceiling(deficit.into(),unit);
        let room=v.body.room(v.minute,&self.parameters.emptying)/volume;
        let qty=have.min(needed.min(room) as i128) as i64;
        if qty<=0{return None;}
        let pace=self.parameters.pace[item.volumes.keys().next()?];
        Some((qty,ceiling(item.mass as i128*qty as i128,pace),ratio(unit*qty,UNIT,n.reserve).min(n.severity)))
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
        if n.asleep<0{
            if let Some(time)=v.body.sleep(self.day){Choice::new(Action::Sleep,time,n.severity,left).consider(&mut best);}
        }
        let mut direct=|from:&str,key:&str,field:bool,name:&str,qty:i128|{
            if let Some((qty,time,benefit))=self.items.get(name).and_then(|it|self.portion(n,it,qty)){
                let from=if field{Source::Field(from.into(),key.into())}else{Source::Lot(from.into(),key.into())};
                Choice::new(Action::Ingest{from,resource:name.into(),qty},time,benefit,left).consider(&mut best);
            }
        };
        for (k,l) in &v.lots{direct(&l.owner,k,false,&l.resource,l.qty);}
        for s in &v.here{direct(&s.row.unit,&s.row.stock,true,&s.row.product,s.available);}
        for (action,time,product,qty) in &self.harvest{
            if let Some(unit)=self.items[product].supply[&v.body.species].get(&n.id).filter(|&&u|u>0){
                Choice::new(action.clone(),*time,ratio(*unit*qty,UNIT,n.reserve),left).consider(&mut best);
            }
        }
        if best.is_some(){return best;}
        for trip in &self.trips{
            let seen=self.memories.iter().find(|e|e.site==trip.site&&e.need==idx);
            let won=seen.map_or(0,|e|e.won);
            let trials=won+seen.map_or(0,|e|e.lost);
            let mut consider=|item:&Item|{
                if let Some((_,meal,benefit))=self.portion(n,item,i128::MAX){
                    let action=Action::Walk{place:trip.place.into(),landing:trip.landing.clone()};
                    let mut choice=Choice::new(action,trip.minutes,benefit,left);
                    choice.benefit*=(won+1) as i128;
                    choice.cost=(trip.minutes+meal) as i128*(trials+2) as i128*left as i128;
                    choice.consider(&mut best);
                }
            };
            for &name in &trip.products{consider(&self.items[name]);}
            if let Some(it)=seen.and_then(|e|self.items.get(&e.resource)){
                consider(it);
            }
            if let Some((_,obs))=v.recalled.iter().find(|(_,o)|o.site==trip.site){
                for lot in &obs.stored{
                    if let Some(item)=self.items.get(&lot.resource){consider(item);}
                }
            }
        }
        best
    }

    fn bid(&self,n:&Need)->Option<Plan>{
        let v=&self.view;
        for o in v.offers.iter().filter(|o|o.maker!=v.id){
            let item=self.items.get(&o.give)?;
            let Some((qty,_,_))=self.portion(n,item,o.qty.into()) else{continue};
            let Some((key,lot))=v.lots.iter().filter(|(_,l)|l.owner==v.id && l.place.is_none() && l.loose && l.resource==o.want && self.items[&l.resource].medium)
                .max_by_key(|(_,l)|l.qty) else{continue;};
            let w=lot.qty;
            let q=qty as i128;
            let piece=item.supply[&v.body.species][&n.id];
            let count=ceiling(ratio(n.reserve,n.severity,UNIT).into(),piece).max(qty) as i128;
            let cap=w.min((w*q+count-1)/count);
            let reference=(q*o.want_qty as i128+o.qty as i128-1)/o.qty as i128;
            let lo=cap.min(reference).max(1);
            let hi=cap.max(w.min(reference));
            let price=lo+((hi-lo)*n.severity as i128+UNIT as i128-1)/UNIT as i128;
            let mut selection=Selection::default();
            selection.targets.insert("offer".into(),o.id.clone());
            if price>=o.want_qty.into() && qty==o.qty{return Some(Plan::Negotiate("offer.accept",selection));}
            if !v.offers.iter().any(|x|x.maker==v.id&&x.thread.as_ref()==Some(&o.id)){
                selection.lot=Some((v.id.into(),(*key).clone()));
                selection.numbers.insert("qty".into(),price as i64);
                selection.numbers.insert("wantQty".into(),qty);
                return Some(Plan::Negotiate("offer.counter",selection));
            }
        }
        None
    }

    fn plan(&self)->Option<Plan>{
        let v=&self.view;
        let mut choice=None;
        for (idx,n) in v.body.needs.iter().enumerate().filter(|(_,n)|n.severity>0&&n.feel.is_some_and(|s|s<=n.severity)){
            if let Some(step)=self.relief(idx,n){step.consider(&mut choice);}
            else if !self.routes_ready{return None;}
            else if let Some(bid)=self.bid(n){return Some(bid);}
        }
        if let Some(step)=choice{return Some(step.plan);}
        if v.site!=self.home && v.lots.iter().any(|(_,l)|l.place.is_none()&&self.items.get(&l.resource).is_some_and(|x|!x.supply[&v.body.species].is_empty())){
            if !self.routes_ready{return None;}
            if let Some(t)=self.trips.iter().find(|t|t.place==self.home){
                return Some(Plan::Start(Action::Walk{place:self.home.into(),landing:t.landing.clone()},t.minutes));
            }
        }
        Some(Plan::Idle(v.body.alarm(self.day,false,true)))
    }
}

impl Game{
    fn projected<'a>(&'a self,c:&'a County,id:&'a str)->Result<Belief<'a>,Refusal>{
        let a=&self.actors[id];
        let v=self.perceive(c,id);
        let mut harvest=vec![];
        for s in &v.here{
            let row=s.row;
            if s.available<=0 || c.items[&row.product].supply[&v.body.species].is_empty(){continue;}
            let qty=match self.limit(c,id,row){Ok(n)=>n,Err(DENIED)=>continue,Err(e)=>return Err(e)};
            for (method,m) in &c.parameters.methods{
                if !m.kinds.contains(&row.kind){continue;}
                let time=ceiling(qty*c.items[&row.product].mass as i128,m.rate);
                let action=Action::Work{point:s.point.into(),stock:row.stock.clone(),method:method.clone()};
                harvest.push((action,time,row.product.clone(),qty as i64));
            }
        }
        Ok(Belief{view:v,memories:&a.trials,items:&c.items,parameters:&c.parameters,day:c.day,home:a.work_at(c),trips:vec![],routes_ready:false,harvest})
    }

    // 本地已能满足的需要不会使用异地方案。只在缺少本地选项时投影旅程。
    fn routes<'a>(&'a self,c:&'a County,id:&str,belief:&mut Belief<'a>){
        let a=&self.actors[id];
        let v=&belief.view;
        for &site in &v.known{
            if site==a.location{continue;}
            let place=c.geo.name(site);
            let mut products=vec![];
            for &tap in &c.geo.direct[site.0]{
                if !v.recalled.iter().any(|(_,obs)|obs.stocks.iter().any(|&(which,qty)|which==tap&&qty==0)){
                    products.push(c.geo.source(tap).1.product.as_str());
                }
            }
            if products.is_empty() && !a.trials.iter().any(|t|t.site==site) && a.home.as_deref()!=Some(place)
                && !v.recalled.iter().any(|(_,o)|o.site==site&&!o.stored.is_empty()){continue;}
            if let Ok((time,landing))=c.walk(v.site,&a.pos,place,v.minute,v.speed){
                belief.trips.push(Trip{site,place,minutes:time.max(1),landing,products});
            }
        }
        belief.routes_ready=true;
    }

    pub fn decide(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        if self.actors[id].lost{return Ok(());}
        if !c.places.contains_key(&self.actors[id].site){return Err(UNKNOWN);}
        loop{
            let mut belief=self.projected(c,id)?;
            let plan=match belief.plan(){
                Some(plan)=>plan,
                None=>{
                    self.routes(c,id,&mut belief);
                    belief.plan().ok_or(UNKNOWN)?
                }
            };
            match plan{
                Plan::Start(action,dt)=>return self.begin(c,id,action,self.minute+dt),
                Plan::Negotiate(op,s)=>{
                    match self.trade(c,id,op,&s){
                        Ok(_) if op=="offer.accept"=>continue,
                        Ok(_)|Err(DENIED)=>{},
                        Err(e)=>return Err(e)
                    }
                    if let Some(delay)=self.actors[id].body.alarm(c.day,false,true){self.wake(id,self.minute+delay);}
                }
                Plan::Idle(delay)=>if let Some(dt)=delay{self.wake(id,self.minute+dt);}
            }
            return Ok(());
        }
    }
}
