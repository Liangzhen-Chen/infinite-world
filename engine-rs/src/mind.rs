mod exchange;
mod work;
mod agreements;
mod vessel;
#[cfg(test)]
mod comparison;
#[cfg(test)]
mod continuity;
#[cfg(test)]
mod property;
#[cfg(test)]
mod sources;

#[cfg(test)]
#[test]
fn missing_mending_stock_is_one_purchase_target(){
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,material,n)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        if !a.able(&c)||a.body.needs.iter().any(|n|n.feel.is_some_and(|f|n.severity>=f)){return None;}
        g.ledger().held(id).find_map(|(_,l)|{
            let rule=c.usage.rules.get(&l.resource)?;
            if l.wear?.0>rule.threshold{return None;}
            let recipe=&c.recipes[rule.mend.as_ref()?];
            let input=recipe.inputs.iter().flatten().find(|i|i.consumed)?;
            let mat=c.products.physical[&input.items[0]];
            let name=c.products.name(mat);
            (g.known_count(&c,id,name)==0&&g.ledger().goods().values().flatten().any(|(_,l)|l.resource==name))
                .then_some((id,mat,input.qty))
        })
    }).unwrap();
    for _ in 0..2{
        g.decide(&c,id).unwrap();
        let a=&g.actors()[id];
        let wants=a.recall.wants.iter().filter(|(k,_)|*k==material).map(|(_,q)|*q).collect::<Vec<_>>();
        assert_eq!(wants,[n]);
        assert!(a.activity().as_ref().is_none_or(|x|x.due>g.minute));
        g.interrupt(&c,id).unwrap();
    }
}
#[cfg(test)]
mod market_day;
#[cfg(test)]
mod market_roads;
use crate::{body::{ratio,Need,Table,UNIT},data::{County,Item,Cell,Parameters},game::{Game,Action},ledger::{Refusal,Source,UNKNOWN},view::{SubjectiveView,Selection}};
use crate::{game::Experience,index::Site};

// 主观决策只接收自己的体验和规则。可走的地点由已知地标及尚记得的经历投影，不转交异地存量。
struct Belief<'a>{
    view:SubjectiveView<'a>,
    agreements:Vec<&'a crate::game::Agreement>,
    products:&'a crate::index::Products,
    usage:&'a crate::wear::Usage,
    nutrition:&'a [(String,Vec<i64>)],
    arrived:Option<usize>,
    payer:bool,
    supply_contract:bool,
    focus:bool,
    trace_focus:bool,
    flow:bool,
    kin:Vec<std::borrow::Cow<'a,crate::memory::Kin>>,
    house_bids:Vec<(crate::index::Good,i128)>,
    // 只在同一份感知里复用每项需要的日用量和储备差。重做感知时全部丢弃。
    daily:Vec<i64>,
    next_need:std::cell::OnceCell<Option<i64>>,
    meal_wait:std::cell::Cell<Option<(usize,i64)>>,
    gastric:Gastric,
    waiting_food:std::cell::Cell<Option<crate::index::Good>>,
    margins:std::cell::OnceCell<Vec<std::cell::OnceCell<i128>>>,
    sale_limit:std::cell::Cell<Option<(crate::index::Good,i128)>>,
    prices:std::cell::OnceCell<exchange::Prices>,
    pantry:Vec<(crate::index::Good,i128)>,
    scale:i64,
    tools:&'a [String],
    recipes:&'a Table<crate::data::Recipe>,
    craft:Vec<(&'a str,&'a crate::data::Recipe,i64)>,
    town:Option<Site>,
    local_town:Option<Site>,
    filled:Vec<(usize,crate::index::Good)>,
    unavailable:Vec<&'a str>,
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
    hours:(i64,Option<i64>),
    market_active:bool,
    order_active:bool,
    itinerary:Option<(Site,i64,Cell)>,
    market_only:Option<Trip<'a>>,
    free:Vec<crate::index::Good>,
    routes_ready:bool,
    can_gather:bool,
    known_liquid:Vec<(Site,crate::index::Good,i128,i64)>,
    harvest:Vec<(Draw<'a>,i64,&'a str,i64)>,
}

// 候选只在本次感知中借用取用点和方法。选中开工或导出对照时才构造自有的动作。
#[derive(Clone,Copy,serde::Serialize)]
#[serde(into="Action")]
struct Draw<'a>{point:&'a str,stock:&'a str,method:&'a str,asked:i64}

impl From<Draw<'_>> for Action{
    fn from(d:Draw<'_>)->Self{
        Action::Work{point:d.point.into(),stock:d.stock.into(),method:d.method.into(),asked:d.asked}
    }
}

// 通常一个取用点只有一种产物。多种时才单独分配，仍按地点表原序比较。
#[derive(serde::Serialize)]
#[serde(untagged)]
enum Supplies<'a>{Single([&'a str;1]),List(Vec<&'a str>)}
impl<'a> std::ops::Deref for Supplies<'a>{
    type Target=[&'a str];
    fn deref(&self)->&Self::Target{match self{Self::Single(s)=>s,Self::List(v)=>v}}
}
struct Trip<'a>{
    place:&'a str,
    site:Site,
    minutes:i64,
    landing:Cell,
    products:Supplies<'a>,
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
// 议价时当面卖成一笔后，原版沿用这轮已经排好的行动与采购需要。
// 只重读已变动的手边账和挂单，不再次开谈。
struct AfterSale{
    choice:Option<Choice>,
    shopping:Vec<(usize,i64)>,
    felt:bool,
    broke:bool,
}
impl Choice{
    // 候选按原顺序比较，严格胜出时才复制动作所需的账户名、批号或目的地。
    fn select(best:&mut Option<Self>,benefit:i128,cost:i128,make:impl FnOnce()->(Option<(Site,usize)>,Plan)){
        if best.as_ref().is_none_or(|b|benefit*b.cost>b.benefit*cost){
            let (goal,plan)=make();
            *best=Some(Self{goal,plan,benefit,cost});
        }
    }
    fn consider(self,best:&mut Option<Self>){
        Self::select(best,self.benefit,self.cost,||(self.goal,self.plan));
    }
    fn local(best:&mut Option<Self>,minutes:i64,relief:i64,left:i64,action:impl FnOnce()->Action){
        Self::select(best,relief.into(),minutes as i128*left as i128,||(None,Plan::Start(action(),minutes)));
    }
}

fn ceiling(x:i128,d:i64)->i64{((x+d as i128-1)/d as i128) as i64}

// 一次投影的身体、时刻和排空曲线固定。只复用下一折点和最近一次相同体积的物理等待，
// 即使共用同一份食物，各项需要仍分别算份量、警戒和能否安全等待。
#[derive(Default)]
struct Gastric{
    knot:std::cell::OnceCell<Option<i64>>,
    ready:std::cell::Cell<Option<(i128,i64)>>,
}

impl Gastric{
    fn next(&self,b:&crate::body::Body,now:i64,curve:&crate::body::Emptying)->Option<i64>{
        *self.knot.get_or_init(||curve.next(&b.meals,now))
    }

    fn usable(&self,b:&crate::body::Body,i:usize,piece:i64,day:i64,now:i64,curve:&crate::body::Emptying)->Option<i64>{
        if piece<=b.takes(i){self.next(b,now,curve)}else{b.usable_in(i,piece,day,now,curve)}
    }

    fn delay(&self,b:&crate::body::Body,now:i64,curve:&crate::body::Emptying,needed:i128)->Option<i64>{
        if let Some((_,dt))=self.ready.get().filter(|(n,_)|*n==needed){return Some(dt);}
        let mut hi=self.next(b,now,curve)?;
        let fits=|dt|i128::from(b.room(now+dt,curve))>=needed;
        while !fits(hi){hi+=curve.next(&b.meals,now+hi)?;}
        let mut lo=1;
        while lo<hi{
            let mid=lo+(hi-lo)/2;
            if fits(mid){hi=mid;}else{lo=mid+1;}
        }
        self.ready.set(Some((needed,hi)));
        Some(hi)
    }
}

impl Belief<'_>{
    fn carried_mass(&self)->i128{
        self.view.lots.iter().filter(|(_,l)|l.place.is_none())
            .filter_map(|(_,l)|Some(l.qty*i128::from(self.products.mass[l.good?.0]))).sum()
    }

    // 只读物品和物种表。摄入收益仍用本人当前的储备、胃容量及曲线计算。
    fn nutrition_at(&self,idx:usize,name:&str)->i64{
        let b=&self.view.body;
        let need=&b.needs[idx].id;
        if let Some((_,units))=self.nutrition.get(idx).filter(|(id,_)|id==need){
            return self.products.id.get(name).map_or(0,|g|units[g.0]);
        }
        self.items.get(name).and_then(|it|it.supply[&b.species].get(need)).copied().unwrap_or(0)
    }

    fn portion(&self,idx:usize,item:&Item,have:i128)->Option<(i64,i64,i64)>{
        let v=&self.view;
        let (qty,benefit)=v.body.serving(idx,item,have,self.room)?;
        let pace=self.parameters.pace[item.volumes.keys().next()?];
        Some((qty,ceiling(item.mass as i128*qty as i128,pace),benefit))
    }

    // 旅程适用原往返判据。已越警时仅核同地这一小段，用原代谢顺序计算到进食完成。
    // 将该项先按已满计入，保守地把整段增长都传给后继储备，临界相等一律不等。
    fn can_wait_for_room(&self,idx:usize,dt:i64)->bool{
        if self.affords(dt){return true;}
        let body=&self.view.body;
        if !self.parameters.motion[&body.species].always_conscious(){return false;}
        if !body.needs.iter().any(|n|n.lethal.is_some_and(|end|
            n.marks.iter().any(|&m|m<end&&m<=n.severity)&&
            !n.marks.iter().any(|&m|m<end&&m>n.severity))){return false;}
        struct Level<'a>(&'a Need,i64);
        impl crate::body::Course for Level<'_>{
            fn row(&self)->&Need{self.0}
            fn levels(&self)->(i64,i64,i64,i64){(self.1,self.0.reserve,self.0.awake,self.0.asleep)}
            fn set(&mut self,s:i64){self.1=s;}
        }
        let mut levels:Vec<_>=body.needs.iter().map(|n|Level(n,n.severity)).collect();
        if levels[idx].0.overflow.is_some(){levels[idx].1=UNIT;}
        crate::body::settle_needs(&mut levels,dt+1,self.day,false);
        levels.iter().enumerate().all(|(i,Level(n,s))|{
            if n.lethal.is_some_and(|end|*s>=end){return false;}
            if i==idx{return true;}
            !n.marks.iter().any(|&m|m>n.severity&&m<=*s)
        })
    }

    fn full_portion(&self,item:&Item)->Option<i64>{
        let matter=item.volumes.keys().next()?;
        (item.mass>0).then(||self.parameters.pace[matter]/item.mass).filter(|&q|q>1)
    }

    // 只影响居民眼前有存量的选择。质量和每分钟摄入质量同标度，按整件向下取整。
    // 手中不够、缺口不足一分钟、立即有生命危险时保留原份量。
    fn local_portion(&self,idx:usize,item:&Item,have:i128)->Option<(i64,i64,i64)>{
        let v=&self.view;
        let n=&v.body.needs[idx];
        let portion=self.portion(idx,item,have);
        if have<=0||item.mass<=0||n.lethal.is_some(){return portion;}
        let Some(target)=self.full_portion(item)else{return portion;};
        if have<i128::from(target)||portion.is_some_and(|(q,_,_)|q>=target){return portion;}
        let Some(&supply)=item.supply[&v.body.species].get(&n.id) else{return portion};
        let piece=ratio(supply,UNIT,n.reserve);
        if piece<=0||v.body.takes(idx)/piece<target{return portion;}
        let needed=item.portion_volumes(target).map(|(_,v)|v).sum::<i128>()
            .max(i128::from(target)*i128::from(item.volumes.values().sum::<i64>()));
        if needed<=self.room.into()||needed>v.body.stomach.into(){return portion;}
        let curve=&self.parameters.emptying;
        let Some(hi)=self.gastric.delay(&v.body,v.minute,curve,needed)else{return portion;};
        if hi<=0||self.left(n)<=hi||!self.can_wait_for_room(idx,hi){return portion;}
        let delay=self.meal_wait.get().map_or(hi,|(_,prior)|hi.min(prior));
        // 多种需要或食物共用等待时刻时，不据其中一项推断另一项可以继续等。
        let good=self.products.physical.get(&item.item).copied();
        let certain=self.meal_wait.get().is_none_or(|old|old==(idx,hi)&&self.waiting_food.get()==good);
        self.waiting_food.set(if certain{good}else{None});
        self.meal_wait.set(Some((idx,delay)));
        None
    }

    fn awaiting_meal(&self,idx:usize)->bool{
        self.meal_wait.get().is_some_and(|(i,_)|i==idx)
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

    fn redundant_draw(&self,name:&str,amount:i64)->bool{
        !self.products.needs_vessel(name)&&self.full_portion(&self.items[name]).is_some_and(|target|
            amount<target&&self.view.lots.iter().any(|(_,l)|l.place.is_none()&&l.resource==name&&l.qty>=i128::from(target)))
    }

    fn relief(&self,idx:usize,n:&Need,left:i64)->Option<Choice>{
        self.local_relief(idx,n,left,false,None)
    }

    fn local_relief(&self,idx:usize,n:&Need,left:i64,intake_only:bool,held:Option<(&str,i64)>)->Option<Choice>{
        let v=&self.view;
        let mut best=None;
        let supply=self.nutrition.get(idx).filter(|(id,_)|*id==n.id);
        for (k,l) in &v.lots{
            if supply.zip(l.good).is_some_and(|((_,units),g)|units[g.0]<=0){continue;}
            let reserved=held.filter(|(key,_)|l.owner==v.id&&l.place.is_none()&&*key==k.as_str()).map_or(0,|(_,q)|i128::from(q));
            if let Some((qty,time,benefit))=self.items.get(&l.resource).and_then(|it|self.local_portion(idx,it,l.qty-reserved)){
                Choice::local(&mut best,time,benefit,left,||Action::Ingest{
                    from:Source::Lot(l.owner.clone(),(*k).clone()),resource:l.resource.clone(),qty});
            }
        }
        if !intake_only&&n.asleep<0{
            if let Some(time)=v.body.sleep(self.day){Choice::local(&mut best,time,n.severity,left,||Action::Sleep);}
        }
        for s in v.here.iter().filter(|s|s.row.facility){if let Some((qty,time,benefit))=self.portion(idx,&self.items[&s.row.product],s.available){
            Choice::local(&mut best,time,benefit,left,||Action::Ingest{
                from:Source::Field(s.row.unit.clone(),s.row.stock.clone()),resource:s.row.product.clone(),qty});
        }}
        if intake_only||self.awaiting_meal(idx){return best;}
        for (action,time,product,qty) in &self.harvest{
            let unit=self.nutrition_at(idx,product);
            if unit>0{
                if self.redundant_draw(product,*qty){continue;}
                Choice::local(&mut best,*time,ratio(unit,UNIT,n.reserve)*qty,left,||(*action).into());
            }
        }
        best
    }

    fn next_need(&self)->Option<i64>{
        *self.next_need.get_or_init(||self.view.body.alarm(self.day,false,true))
    }

    // 只延后自己随身、独占且够一整份的食物。家中共仓可能在折点前被家人取尽。
    fn carried_wait(&self)->Option<(usize,&str,i64)>{
        let (i,dt)=self.meal_wait.get()?;
        let g=self.waiting_food.get()?;
        let name=self.products.name(g);
        let target=self.full_portion(&self.items[name])?;
        let mut enough=false;
        for (_,l) in &self.view.lots{
            if l.resource!=name{continue;}
            if l.owner!=self.view.id||l.place.is_some(){return None;}
            enough|=l.spendable&&l.qty>=i128::from(target);
        }
        enough.then_some((i,name,dt))
    }

    fn idle_delay(&self)->Option<i64>{
        let v=&self.view;
        let market=self.recall.market.map(|_|self.hours.0-v.minute);
        let held=self.carried_wait();
        let mut next=self.next_need().into_iter().chain(market).chain(self.meal_wait.get().map(|(_,dt)|dt)).min();
        for (i,n) in v.body.needs.iter().enumerate().filter(|(_,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)){
            let mut check=|name:&str|{
                let supply=self.nutrition_at(i,name);
                if supply<=0{return;}
                let piece=ratio(supply,UNIT,n.reserve);
                if let Some(dt)=self.gastric.usable(&v.body,i,piece,self.day,v.minute,&self.parameters.emptying){
                    // usable_in 在缺口已足时只给下一折点。身体、约定和外部事件的唤醒仍独立保留。
                    if held.is_some_and(|(idx,food,ready)|idx==i&&food==name&&dt<ready)
                        &&piece<=v.body.takes(i)&&self.next_need()!=Some(dt){return;}
                    next=Some(next.map_or(dt,|old|old.min(dt)));
                }
            };
            let supply=self.nutrition.get(i).filter(|(id,_)|*id==n.id);
            for (_,l) in &v.lots{
                if supply.zip(l.good).is_some_and(|((_,units),g)|units[g.0]<=0){continue;}
                check(&l.resource);
            }
            for stock in &v.here{if stock.available>0{check(&stock.row.product);}}
            let weight=v.body.gravity(i);
            for m in self.memories.iter().filter(|m|m.need==i&&m.seen.fresh(self.parameters,v.minute)){
                if m.stuck.is_none_or(|w|weight>w){check(&m.resource);}
            }
            for t in &self.trips{
                if let Some(name)=self.known_at(t,i){check(name);}
            }
        }
        next
    }

    fn requires_route(&self)->bool{
        let v=&self.view;
        (self.recall.job.is_some()||self.order_active||self.market_active||
            self.recall.wants.iter().any(|&(g,_)|self.products.fuel[g.0]))
            && !v.offers.iter().any(|o|o.mine&&o.reply)
            && !v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0))
            && (v.site!=self.home||!v.lots.iter().any(|(_,l)|l.for_home(v.id,&v.body,self.items,self.products)))
    }

    fn evaluate(&self,intent:&mut work::Intent)->Option<Plan>{self.evaluate_with_load(intent,0)}
    fn evaluate_with_load(&self,intent:&mut work::Intent,extra:i128)->Option<Plan>{
        let v=&self.view;
        let resume=intent.resume.take();
        let mut choice=None;
        let mut unmet=Vec::new();
        if resume.is_none()&&!v.offers.is_empty(){
            if let Some(until)=v.offers.iter().filter(|o|o.mine&&o.reply).map(|o|o.expires-v.minute).min(){
                return Some(Plan::Idle(Some(until)));
            }
            if let Some(plan)=self.sell(None){return Some(plan);}
        }
        // 只在同一份感知内从首次缺少本地方案的需要接着选。前面各项均有
        // 本地方案，按原有优先级不会再试异地。仍按需要原序逐一比较。
        let mut here=None;
        let current=resume.map(|(idx,left,prior,meal)|{choice=prior;here=meal;(idx,left)});
        for (idx,n) in v.body.needs.iter().enumerate().skip(current.map_or(0,|p|p.0)).filter(|(_,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)){
            let left=if let Some((_,left))=current.filter(|p|p.0==idx){left}else{
                let left=self.left(n);
                if let Some(step)=self.relief(idx,n,left){
                    if self.arrived==Some(idx){
                        if let Plan::Start(a@Action::Ingest{..},dt)=&step.plan{here=Some((a.clone(),*dt));}
                    }
                    step.consider(&mut choice);
                    continue;
                }
                if self.awaiting_meal(idx){continue;}
                if !self.routes_ready{
                    intent.resume=Some((idx,left,choice,here));
                    return None;
                }
                left
            };
            if let Some(step)=self.journey(idx,n,left,extra){step.consider(&mut choice);}
            else{
                // 眼前能补但暂时吃不下、仍愿去试、或记得能白取时，不为此项求购。
                let helps=|name:&str|self.nutrition_at(idx,name)>0;
                let supply=self.nutrition.get(idx).filter(|(id,_)|*id==n.id);
                if v.lots.iter().any(|(_,l)|supply.zip(l.good).map_or_else(||helps(&l.resource),|((_,units),g)|units[g.0]>0))||
                    v.here.iter().any(|s|s.available>0&&helps(&s.row.product))||
                    self.trips.iter().any(|t|!t.hidden&&self.known_at(t,idx).is_some()){continue;}
                unmet.push((idx,n.severity));
            }
        }
        // 抵达之刻只保留真实可入口的一份。别处的记忆不能挤掉它，除非那项需要已急或途中会越线。
        if let (Some((a,dt)),Some(Choice{goal:Some((_,other)),plan:Plan::Start(Action::Walk{..},walk),..}))=(here,choice.as_ref()){
            if self.arrived!=Some(*other)&&self.safe_first_meal(*other,dt,*walk){
                let winner=choice.as_mut().unwrap();
                winner.goal=None;
                winner.plan=Plan::Start(a,dt);
            }
        }
        // 已到可采食物的地点且手中尚有饮水，趁手收下一批再喝。
        // 只推迟随身饮用，不能错过任何身体警戒线或放下现成食物去重复收取。
        if matches!(choice.as_ref().map(|x|&x.plan),Some(Plan::Start(Action::Ingest{from:Source::Lot(owner,_),resource,..},_))
            if owner==v.id&&self.products.vessel[self.products.id[resource].0]){
            for (draw,time,product,_) in &self.harvest{
                if self.products.vessel[self.products.id[*product].0]||!self.affords(*time){continue;}
                if v.body.needs.iter().enumerate().any(|(i,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&self.nutrition_at(i,product)>0
                    &&!v.lots.iter().any(|(_,l)|self.nutrition_at(i,&l.resource)>0))
                    &&v.body.needs.iter().all(|n|n.awake<=0||self.left(n)>*time){
                    return Some(Plan::Start((*draw).into(),*time));
                }
            }
        }
        let felt=v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0));
        let at_market=self.recall.market==Some(self.location);
        let broke=!unmet.is_empty()&&!self.has_money();
        let may_earn=!felt||broke;
        let pressure=if broke{unmet.iter().map(|x|x.1).max().unwrap_or(0)}else{0};
        let shopping=self.shopping(unmet);
        if !shopping.is_empty()&&!self.routes_ready{return None;}
        if !v.offers.is_empty(){
            let heard=v.offers.iter().any(|o|!o.mine&&o.reply);
            if let Some(plan)=self.buy(&shopping,heard){return Some(plan);}
            if heard||at_market&&may_earn{
                if let Some(plan)=self.sell(Some((heard,pressure))){
                    if matches!(plan,Plan::Negotiate("offer.accept",_)){
                        intent.sold=Some(AfterSale{choice,shopping,felt,broke});
                    }
                    return Some(plan);
                }
            }
        }
        self.after_talk(intent,AfterSale{choice,shopping,felt,broke})
    }

    fn safe_first_meal(&self,other:usize,meal:i64,walk:i64)->bool{
        let body=&self.view.body;
        let Some(span)=meal.checked_add(walk)else{return false};
        body.gravity(other)==0&&self.affords(span)&&self.left(&body.needs[other])>span&&
            body.needs.iter().enumerate().all(|(i,n)|Some(i)==self.arrived||n.awake<=0||
                self.left(n)>meal&&!(n.asleep<0&&n.feel.is_some_and(|f|n.severity>=f)))&&
            body.crisis(self.day,false).is_none_or(|t|t>meal)
    }

    fn recheck_trip(&self,intent:&mut work::Intent,pick:Plan,mass:i128)->Option<Plan>{
        let mut loaded=work::Intent::default();
        let choice=self.evaluate_with_load(&mut loaded,mass)?;
        if loaded.goal==intent.goal{return Some(pick);}
        *intent=loaded;
        Some(choice)
    }

    fn trace_choice(&self,step:&Plan,source:&str){
        if self.trace_focus{
            if let Plan::Start(Action::Walk{place,..},dt)=step{
                eprintln!("CHOICE-SOURCE {}",serde_json::json!([self.view.minute,self.view.id,source,place,dt]));
            }
        }
    }

    fn after_talk(&self,intent:&mut work::Intent,state:AfterSale)->Option<Plan>{
        let AfterSale{choice,shopping,felt,broke}=state;
        let v=&self.view;
        let at_market=self.recall.market==Some(self.location);
        let may_earn=!felt||broke;
        let materials=if at_market&&!felt{self.materials()}else{vec![]};
        self.bids(&shopping,intent,&materials);
        if at_market{
            self.missing_goods(intent,&materials);
            if may_earn{self.ask_listings(intent,&materials);}
        }
        // 在家先归户；在外已有更优先的去处时，不必清点要带回家的货。
        if v.site==self.home{
            if let Some(delivery)=self.deliver(){return Some(delivery);}
        }
        if let Some(step)=choice{
            if matches!(step.plan,Plan::Start(Action::Sleep,_)){
                if let Some(tidy)=self.unload(intent){return Some(tidy);}
            }
            self.trace_choice(&step.plan,"need");
            intent.goal=step.goal;
            return Some(step.plan);
        }
        if at_market&&self.recall.job.is_none()&&self.family_delivery(){
            if !self.routes_ready{return None;}
            if let Some(t)=self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)){
                return Some(Plan::Start(Action::Walk{place:self.home.into(),landing:t.landing.clone()},t.minutes));
            }
        }
        if !felt&&self.recall.job.is_none(){
            if v.site!=self.home&&v.lots.iter().any(|(_,l)|l.place.is_none()&&l.good.is_some_and(|g|self.fuel_for_home(g))){
                if !self.routes_ready{return None;}
                if let Some(t)=self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)){
                    return Some(Plan::Start(Action::Walk{place:self.home.into(),landing:t.landing.clone()},t.minutes));
                }
            }
            if let Some(step)=self.replenish(){self.trace_choice(&step,"replenish");return Some(step);}
        }
        let (_,close)=self.hours;
        if self.recall.job.is_some()||v.offers.iter().any(|o|!o.mine&&!o.reply)||self.market_active||self.order_active{
            if !self.routes_ready{return None;}
            if may_earn{
                let safe=|step:&Plan|!broke||!matches!(step,Plan::Start(Action::Walk{..},dt) if !self.affords(*dt));
                if let Some((step,job))=self.work_order().filter(|(step,_)|safe(step)){
                    self.trace_choice(&step,"work_order");
                    intent.job=Some(job);
                    return Some(step);
                }
                intent.drop_job=true;
                let waiting=close.is_some()&&self.has_money()&&materials.iter().any(|(g,_)|
                    intent.listings.iter().any(|(_,s)|s.want==self.products.name(*g)));
                // 眼前有人收手里的货，不为备别的货中途离场。
                let serving=at_market&&close.is_some()&&self.order_active&&v.offers.iter().any(|o|
                    !o.mine&&!o.reply&&!o.busy&&!o.goods.wants_money&&
                    v.lots.iter().any(|(k,l)|self.sale_lot(k,l)&&l.good==Some(o.goods.want)&&l.qty>=o.want_qty.into())
                    &&self.ready_to_sell(o.goods.want)>=o.want_qty.into());
                if !waiting&&!serving{
                    if let Some((step,gathering))=self.supply().filter(|(step,_)|safe(step)){
                        intent.gathering=gathering;
                        self.trace_choice(&step,"supply");
                        return Some(step);
                    }
                }
            }
            if let Some(step)=self.market_trip(intent,felt,broke,&shopping,close){self.trace_choice(&step,"market_trip");return Some(step);}
        }
        if v.site!=self.home&&self.deliver().is_some(){
            if !self.routes_ready{return None;}
            if let Some(t)=self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)){
                return Some(Plan::Start(Action::Walk{place:self.home.into(),landing:t.landing.clone()},t.minutes));
            }
        }
        if let Some(tidy)=self.unload(intent){return Some(tidy);}
        Some(Plan::Idle(self.idle_delay()))
    }
}

impl Game{
    fn available_crafts<'a>(&self,c:&'a County,id:&str)->Vec<(&'a str,&'a crate::data::Recipe,i64)>{
        let a=&self.actors()[id];
        c.recipes.iter().filter(|(_,r)|!r.outputs.is_empty()).filter_map(|(name,r)|{
            let skill=a.score(c,&r.skill,self.minute).1?;
            c.parameters.craft_minutes(c.scale,r,skill,1).ok()?;
            r.outputs.iter().any(|o|work::yield_per_batch(&c.parameters,c.scale,r,skill,o.qty)>0)
                .then_some((name.as_str(),r,skill))
        }).collect()
    }

    // 只与本人眼前同户共享器物比对，不重算其他人的配方或读取其随身物。
    fn repairing_here(&self,v:&crate::view::SubjectiveView<'_>,plan:&crate::action::Craft)->bool{
        let Some((owner,instance))=plan.repair_target(self) else{return false};
        v.body.household.iter().any(|h|h==owner)
            &&v.lots.iter().any(|(_,l)|l.owner==owner&&l.instance.as_deref()==Some(instance))
            &&self.family_here(self.actors().id(v.id)).any(|p|{
                self.actors()[p].activity().as_ref().and_then(|a|a.mend_instance.as_ref())
                    .is_some_and(|(h,i)|h==owner&&i==instance)
            })
    }

    fn projected<'a>(&'a self,c:&'a County,id:&'a str)->Result<Belief<'a>,Refusal>{
        use crate::phases::Phase;
        let a=&self.actors()[id];
        let mut v={let _span=Phase::Perception.start();self.local_goods(c,id)};
        v.offers={let _span=Phase::Quotes.start();self.visible_terms(c,id,v.site,&v.lots)};
        let pantry_span=Phase::Household.start();
        let mut harvest=vec![];
        let hours=c.parameters.market.hours(self.minute,c.day);
        let open=hours.1.is_some();
        let visit=open||a.recall.remembers_market(&c.parameters,self.minute);
        // 同一份感知只筛一次本人可见的条款。交易或签约后与报价一起重新投影。
        let agreements:Vec<_>=self.known_agreements(id).collect();
        let supply=agreements.iter().any(|r|r.issuer!=id&&r.deliver.source.is_none());
        let order_active=a.recall.orders.iter().any(|&(g,n,t)|t.fresh(&c.parameters,self.minute)
            &&work::current(&c.products,&v,c.day,hours.1,g,t)&&a.recall.remaining_orders(g,n,&c.parameters,self.minute)>0);
        let orders=supply||a.recall.job.is_some()||order_active;
        let commerce=visit||orders||!v.offers.is_empty()||a.recall.market==Some(a.location());
        let mut pantry:Vec<(crate::index::Good,i128)>=Vec::new();
        // 第一次求购也要看家人的报告，不能等自己挂过单才计全户日需。
        let payer=v.lots.iter().any(|(_,l)|l.place.is_none()&&l.spendable&&l.good.is_some_and(|g|c.products.medium[g.0]));
        let kin=if commerce||payer||v.lots.iter().any(|(_,l)|l.for_home(id,&v.body,&c.items,&c.products)){
            let kin=self.household(c,id);
            pantry.reserve(v.lots.len()+kin.iter().map(|k|k.carried.len()).sum::<usize>()+
                v.recalled.iter().map(|(_,o)|o.stored.len()+o.household.len()).sum::<usize>());
            v.inventory(c,&kin,|g,q|pantry.push((g,q)));
            pantry.sort_unstable_by_key(|(g,_)|*g);
            pantry.dedup_by(|b,a|{
                if b.0!=a.0{return false;}
                a.1+=b.1;
                true
            });
            kin
        }else{vec![]};
        // 离家后只补眼前同户公开单超出旧报的部分。私议、未听见的单及别户需求不入账。
        let mut house_bids=vec![];
        if !v.offers.is_empty(){
            let me=self.actors().id(id);
            for peer in self.family_here(me).filter(|&p|p!=me){
                let mut seen=Vec::<(crate::index::Good,i128)>::new();
                for o in self.posted(peer).filter(|o|o.party.is_none()&&o.visible(id,v.site,self.minute)){
                    let g=o.goods().want;
                    let repair=a.recall.wants.iter().chain(kin.iter().flat_map(|k|&k.wants)).any(|&(k,_)|k==g);
                    let food=hours.1.is_some()&&a.recall.market==Some(a.location())&&
                        c.products.nourishing.get(&v.body.species).is_some_and(|row|row[g.0]);
                    if !food&&!c.recipes.values().any(|r|(repair&&r.mend.is_some()||order_active&&!r.outputs.is_empty())&&r.inputs.iter().flatten()
                        .any(|i|i.consumed&&i.items.contains(&c.products.item[g.0]))){continue;}
                    if let Some((_,n))=seen.iter_mut().find(|(k,_)|*k==g){*n+=i128::from(o.want_qty);}
                    else{seen.push((g,i128::from(o.want_qty)));}
                }
                for (g,n) in seen{
                    let reported=kin.iter().filter(|k|k.id==peer).flat_map(|k|&k.bids)
                        .filter(|(k,_)|*k==g).map(|&(_,q)|i128::from(q)).sum::<i128>();
                    if n>reported{house_bids.push((g,n-reported));}
                }
            }
        }
        let daily=v.body.needs.iter().enumerate().map(|(i,n)|{
            if n.reserve==0{return n.awake;}
            n.awake+kin.iter().map(|k|{
                let peer=k.courses[i];
                ratio(ratio(peer.awake,peer.reserve,UNIT),UNIT,n.reserve)
            }).sum::<i64>()
        }).collect();
        drop(pantry_span);
        let equipment=Phase::Equipment.start();
        let mut picking=vec![];
        let mut filled=vec![];
        let itinerary=Phase::Itinerary.start();
        let carried=std::cell::OnceCell::new();
        let mass=||*carried.get_or_init(||self.ledger().mass(c,id));
        // 备货与途中补给共用脚下器具装载投影。补给可取盛物器具，待售不可。
        let route=a.recall.market.filter(|&m|visit&&m!=a.location()&&v.lots.iter().any(|(_,l)|l.place.is_some())).and_then(|market|{
            v.speed=v.motion.speed(&c.parameters.speed,c.scale,mass());
            c.journey(a.location(),a.pos(),market,v.minute,v.speed).ok().map(|(dt,cell)|(market,dt.max(1),cell))
        });
        drop(itinerary);
        let packing=Phase::Packing.start();
        if commerce||route.as_ref().is_some_and(|(_,dt,_)|v.body.needs.iter().any(|n|Belief::pack_for(n,*dt,c.day).is_some())){
            filled=self.ledger().project_vessels(c,&v.lots)?;
        }
        drop(packing);
        let skills=Phase::Skills.start();
        let mut craft=vec![];
        let job_offer=v.offers.iter().any(|o|!o.mine&&!o.busy&&!o.reply&&c.products.made[o.goods.want.0]);
        if job_offer&&a.recall.market==Some(a.location())||
            (orders||open||job_offer)&&(!payer||!v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0))){
            craft=self.available_crafts(c,id);
        }
        drop(skills);
        if v.lots.iter().any(|(_,l)|l.place.is_some()){
            for other in self.family_here(self.actors().id(id)){
                let b=&self.actors()[other];
                if let Some(crate::game::Activity{action:Action::Stow{
                    direction:crate::data::Direction::Pick,owner,key,qty,..},..})=b.activity(){
                    picking.push((owner.as_str(),key.as_str(),*qty as i128));
                }
            }
        }
        drop(equipment);
        let _draws=Phase::Draws.start();
        let food=c.products.nourishing.get(&v.body.species);
        let assigned=agreements.iter().any(|r|r.counterparty.as_deref()==Some(id));
        for s in &v.here{
            let row=s.row;
            let g=c.products.tap_good[s.tap.0];
            // 只有记着求购才会从堆中备料。新见求购会重建本人的投影，再核取量。
            if s.available<=0 || !orders&&food.is_some_and(|v|!v[g.0])&&
                !(c.products.fuel[g.0]&&(a.recall.wants.iter().any(|&(k,_)|g==k)||
                     v.lots.iter().any(|(_,l)|l.good.is_some_and(|k|c.products.made[k.0])&&l.place.is_none())))
                &&!assigned{continue;}
            // 在手清单已包含全部可支用的随身器具。没有盛器时取液余量必为零。
            if row.vessel&&!v.lots.iter().any(|(_,l)|l.place.is_none()&&l.good.is_some_and(|k|c.products.container[k.0])){continue;}
            let mut qty=match self.limit_at(c,id,row,s.available,||(v.motion,mass())){Ok(n)=>n,Err(e) if crate::ledger::precondition(e)=>continue,Err(e)=>return Err(e)};
            if row.vessel&&order_active{
                qty=qty.min(vessel::free(&v,&c.items,&a.recall,&c.products,&c.parameters,&row.product));
                if qty<=0{continue;}
            }
            for (method,m) in &c.parameters.methods{
                if !m.kinds.contains(&row.kind){continue;}
                let mass=c.products.mass[g.0];
                let qty=qty.min(c.parameters.work_limit as i128*m.rate as i128/mass as i128);
                if qty<=0{continue;}
                let time=ceiling(qty*mass as i128,m.rate);
                let action=Draw{point:s.point,stock:&row.stock,method,asked:qty as i64};
                harvest.push((action,time,row.product.as_str(),qty as i64));
                break;
            }
        }
        let room=v.body.room(self.minute,&c.parameters.emptying);
        let town=c.geo.town[a.home.as_ref().and_then(|s|c.geo.by_name.get(s)).copied().unwrap_or(a.location()).0];
        let local_town=c.geo.town[a.location().0];
        let nutrition=c.products.supply.get(&v.body.species).map_or(&[][..],Vec::as_slice);
        let unavailable=v.lots.iter().filter(|(k,l)|l.owner==id&&l.place.is_none()&&
            (!l.loose||l.good.is_some_and(|g|c.products.container[g.0]))&&
            (!l.loose&&l.holding.as_deref()!=c.parameters.stow["carryKind"].as_str()||!self.can_pay(c,id,k,l))).map(|(k,_)|k.as_str()).collect();
        let focus=self.metrics.focus.contains(id);
        Ok(Belief{arrived:None,unavailable,agreements,view:v,supply_contract:supply,daily,next_need:Default::default(),meal_wait:Default::default(),gastric:Default::default(),waiting_food:Default::default(),margins:Default::default(),prices:Default::default(),filled,local_town,kin,house_bids,pantry,products:&c.products,usage:&c.usage,nutrition,payer,
            sale_limit:Default::default(),
            focus,trace_focus:focus&&self.metrics.trace.is_some(),
            flow:self.metrics.flow,
            scale:c.scale,recipes:&c.recipes,craft,tools:&c.geo.tools[a.location().0],town,picking,recall:&a.recall,
            location:a.location(),room,memories:&a.trials,items:&c.items,parameters:&c.parameters,day:c.day,
            home:a.work_at(c),residence:a.home.as_deref(),trips:vec![],hours,market_active:visit,order_active,itinerary:route,market_only:None,free:vec![],
            routes_ready:false,can_gather:false,known_liquid:vec![],harvest})
    }

    // 本地已能满足的需要不会使用异地方案。只在缺少本地选项时投影旅程。
    fn routes<'a>(&'a self,c:&'a County,id:&str,belief:&mut Belief<'a>){
        if belief.routes_ready{return;}
        let a=&self.actors()[id];
        self.bearings(c,&mut belief.view);
        let v=&belief.view;
        let delivery=belief.agreements.iter().find(|r|r.deliver.source.is_none()&&r.counterparty.as_deref()==Some(id))
            .map(|r|r.place.as_str());
        let commerce=delivery.is_some()||belief.supply_contract||
            belief.market_active||!belief.craft.is_empty()||!v.offers.is_empty()||belief.recall.job.is_some()||belief.order_active;
        // 备粮已用此刻的出发格、负重和步速算过赶集路程，只在这次感知内使用。
        let journey=|site|{
            if let Some((_,time,cell))=belief.itinerary.as_ref().filter(|p|p.0==site){
                return Ok((*time,cell.clone()));
            }
            c.journey(a.location(),a.pos(),site,v.minute,v.speed)
        };
        let felt=|i:usize|{
            let n=&v.body.needs[i];
            n.severity>0&&n.severity>=n.feel.unwrap_or(0)
        };
        let any_felt=(0..v.body.needs.len()).any(felt);
        let home=a.home.as_ref().and_then(|h|c.geo.by_name.get(h)).copied();
        let mut familiar=a.familiar.iter().copied().peekable();
        let mut recalled=v.recalled.iter().map(|(_,o)|*o).peekable();
        let edible=c.products.nourishing.get(&v.body.species);
        belief.trips.reserve(v.known.len());
        for &site in &v.known{
            let taps=&c.geo.direct[site.0];
            let shop_site=delivery==Some(c.geo.name(site))||commerce&&(Some(site)==belief.recall.market||
                belief.recall.job.is_some_and(|j|j.site==site)||!belief.craft.is_empty()&&c.geo.equipped[site.0]);
            if taps.is_empty()&&!shop_site&&!any_felt&&Some(site)!=home{continue;}
            // 两侧均是升序的地点编号。每个地点只认一次，供它的全部取用点和路线共用。
            while familiar.peek().is_some_and(|p|*p<site){familiar.next();}
            let common=familiar.peek()==Some(&site);
            while recalled.peek().is_some_and(|o|o.site<site){recalled.next();}
            let memory=recalled.peek().copied().filter(|o|o.site==site);
            // freeFor 取本人知道的所有地点。为家人代买时，本人可能没觉得渴，
            // 这时不会为自己算去井的路，但仍然知道能免费取水。
            let mut products=Supplies::List(Vec::new());
            let mut feeds=false;
            let remembered=common||!taps.is_empty()&&(memory.is_some()||
                a.trials.iter().any(|t|t.site==site&&t.seen.fresh(&c.parameters,v.minute)));
            for &tap in taps{
                let here=v.here.iter().find(|x|x.tap==tap);
                let row=c.geo.source(tap).1;
                let seen=if here.is_some(){None}else{belief.recall.draw(tap,&c.parameters,v.minute)};
                let known=here.is_some()||remembered||seen.is_some();
                if row.vessel&&!belief.recall.cash_orders.is_empty(){
                    if let Some(amount)=seen.filter(|&q|q>0){
                        if let Some(method)=c.parameters.methods.values().find(|m|m.kinds.contains(&row.kind)){
                            belief.known_liquid.push((site,c.products.tap_good[tap.0],amount,method.rate));
                        }
                    }
                }
                // canGather 只问本聚落有没有本人知道的散装取用点，不要求记得有货或已算通路线。
                if known&&!row.vessel&&belief.town.is_some()&&c.geo.town[site.0]==belief.town{
                    belief.can_gather=true;
                }
                if here.map_or_else(||seen!=Some(0),|x|x.available>0){
                    let name=row.product.as_str();
                    feeds|=edible.is_none_or(|row|row[c.products.tap_good[tap.0].0]);
                    if taps.len()==1{products=Supplies::Single([name]);}
                    else if let Supplies::List(v)=&mut products{v.push(name);}
                    if known{
                        let good=c.products.tap_good[tap.0];
                        if !belief.free.contains(&good){belief.free.push(good);}
                    }
                }
            }
            if site==a.location(){continue;}
            let place=c.geo.name(site);
            // 对账和市集只需可能供货、落脚、交货或提供工具的地点。纯地标不生成路线。
            // 外地的非食用原料不能在本地备货。只影响此处择路，已知取用点仍按原逻辑计入。
            if !feeds&&!shop_site&&Some(site)!=home&&c.geo.town[site.0]!=belief.town&&memory.is_none()
                &&!a.trials.iter().any(|t|t.site==site){continue;}
            // 非集日的补柴只在本聚落取用，衣物等候下一集，不为每笔缺件枚举全县路线。
            let local_supply=!commerce&&c.geo.town[site.0]==belief.town&&products.iter().any(|name|
                c.usage.home.fuels.contains_key(*name)&&belief.recall.wants.iter().any(|&(g,_)|c.products.name(g)==*name));
            if !shop_site&&!local_supply&&!(commerce&&!products.is_empty())&&Some(site)!=home{
                if !any_felt{continue;}
                let useful=|resource:&str|v.body.needs.iter().enumerate().any(|(i,_)|felt(i)&&belief.nutrition_at(i,resource)>0);
                if !products.iter().any(|r|useful(r))&&
                   !a.trials.iter().any(|t|t.site==site&&felt(t.need)&&t.seen.fresh(&c.parameters,v.minute))&&
                   !memory.is_some_and(|o|o.stored.iter().any(|l|useful(&l.resource))){continue;}
            }
            if let Ok((time,landing))=journey(site){
                let town=c.geo.town[site.0];
                let hidden=!taps.is_empty()&&products.is_empty();
                belief.trips.push(Trip{site,place,minutes:time.max(1),landing,products,common,hidden,town,tools:&c.geo.tools[site.0]});
            }
        }
        // marketOf 沿组织归属找到的上级集市可以不在本村公共地标内。
        // 只让赶集使用这条路线，不能据此看见陌生地点的货物、取用点或工具。
        if let Some(site)=a.recall.market.filter(|&m|m!=a.location()&&v.known.binary_search(&m).is_err()){
            if belief.market_active{
                if let Ok((time,landing))=journey(site){
                    belief.market_only=Some(Trip{site,place:c.geo.name(site),minutes:time.max(1),landing,
                        products:Supplies::List(vec![]),common:false,hidden:false,town:c.geo.town[site.0],tools:&[]});
                }
            }
        }
        belief.routes_ready=true;
    }

    pub fn decide(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        if self.actors()[id].lost{return Ok(());}
        if !self.actors()[id].able(c){
            let a=&self.actors()[id];
            if crate::motion::Phase::Start(&Action::Sleep).refusal(a.incapacity(c)).is_none(){
                if let Some(dt)=a.body_at(c,self.minute).sleep(c.day){
                    return self.begin(c,id,Action::Sleep,self.minute+dt);
                }
            }
            if let Some(dt)=self.actors()[id].body.alarm(c.day,false,true){self.wake(id,self.minute+dt);}
            return Ok(());
        }
        if !c.places.contains_key(self.actors()[id].site()){return Err(UNKNOWN);}
        let memory=crate::phases::Phase::Memory.start();
        let arrival=self.actors()[id].recall.goal;
        self.check_goal(c,id);
        self.report_empty(c,id);
        let now=self.minute;
        if self.actors()[id].recall.cash_orders.iter().any(|(o,t)|o.expires<=now||!t.fresh(&c.parameters,now)){
            self.recall_mut(id).prune_orders(&c.parameters,now);
        }
        drop(memory);
        let mut remember=true;
        let mut sold=None;
        loop{
            use crate::phases::Phase;
            let project=Phase::Projection.start();
            let mut intent=work::Intent::default();
            let mut belief=self.projected(c,id)?;
            drop(project);
            // 记单与选择共用此人此刻的一份投影。订单变化会影响留用容器、手艺和路线，
            // 成交则改变账本，两种情况都从实况重建，不跨人或跨决定复用。
            if remember{
                remember=false;
                let _memory=Phase::Memory.start();
                if let Some((job,orders,cash))=self.order_update(c,id,&mut belief){
                    if belief.trace_focus{
                        eprintln!("CASH-UPDATE {}",serde_json::json!([now,id,&cash]));
                    }
                    let r=self.recall_mut(id);
                    r.job=job;
                    r.orders=orders;
                    r.cash_orders=cash;
                    continue;
                }
            }
            if belief.supply_contract||belief.agreements.iter().any(|r|r.status=="active"){
                self.routes(c,id,&mut belief);
            }
            if let Some(step)=self.agreement_step(c,id,&belief){
                if self.metrics.trace.is_some()&&belief.focus{
                    let v=&belief.view;
                    let until=match &step{
                        agreements::Step::Meet(t)|agreements::Step::Submit(_,t)=>Some(*t),
                        _=>None
                    };
                    eprintln!("MEETING {}",serde_json::json!([self.minute,id,v.site,until,
                        belief.next_need(),belief.meal_wait.get(),c.parameters.emptying.next(&v.body.meals,self.minute),
                        belief.agreements.iter().map(|r|(&r.id,r.remaining,r.deadline_minute)).collect::<Vec<_>>(),
                        v.body.needs.iter().map(|n|(&n.id,n.severity,n.feel,belief.left(n))).collect::<Vec<_>>()]));
                }
                match step{
                    agreements::Step::Commit(op,selection)=>{
                        if self.mutate_obligation(c,id,op,&selection).is_ok(){continue;}
                    }
                    agreements::Step::Submit(selection,retry)=>{
                        if self.mutate_obligation(c,id,"obligation.fulfill",&selection).is_ok(){continue;}
                        // 对方接不动等拒因只在写口获知。仍在约定地点等下次会面或身体提醒。
                        self.wake(id,retry);
                        return Ok(());
                    }
                    agreements::Step::Seek(action,time,goal)=>{
                        if self.begin(c,id,action,self.minute+time).is_ok(){
                            self.recall_mut(id).goal=Some(goal);
                            return Ok(());
                        }
                    }
                    agreements::Step::Work(action,time,key)=>{
                        if self.begin_commission(c,id,action,self.minute+time,&key).is_ok(){return Ok(());}
                    }
                    agreements::Step::Meet(until)=>{
                        self.wake(id,until);
                        return Ok(());
                    }
                    agreements::Step::Go(action,time)=>{
                        if let Action::Walk{place,..}=&action{
                            if let Some((Plan::Start(pick,dt),_))=belief.pack_tool(c,place){
                                if self.metrics.trace.is_some(){
                                    eprintln!("PACK-TOOL {}",serde_json::json!([self.minute,id,place,pick,belief.carried_mass(),belief.view.motion.capacity]));
                                }
                                if self.begin(c,id,pick,self.minute+dt).is_ok(){return Ok(());}
                            }
                        }
                        if self.begin(c,id,action,self.minute+time).is_ok(){return Ok(());}
                    }
                }
                belief=self.projected(c,id)?;
            }
            if let Some(close)=self.actors()[id].departure(c){
                let mut best=None;
                for (i,n) in belief.view.body.needs.iter().enumerate(){
                    if n.severity>0&&n.severity>=n.feel.unwrap_or(0){
                        if let Some(step)=belief.relief(i,n,belief.left(n)){step.consider(&mut best);}
                    }
                }
                if let Some(Choice{plan:Plan::Start(action,dt),..})=best{
                    // 途中可歇脚，散集要起身返程。随身干粮和饮水仍按正常用时消耗。
                    if !matches!(action,Action::Sleep){return self.begin(c,id,action,self.minute+dt);}
                    if self.minute<close{return self.begin(c,id,action,close.min(self.minute+dt));}
                }
                return self.caravan_step(c,id,belief.idle_delay());
            }
            // 只考虑眼前磨薄的原件。缺料时与玩家共用开工拒因，目标量由采购再扣掉主观库存与家人挂单。
            if sold.is_none()&&belief.view.site==belief.home&&belief.agreements.is_empty()
                &&belief.view.body.needs.iter().all(|n|n.feel.is_none_or(|line|n.severity<line))
                &&belief.view.lots.iter().any(|(_,l)|l.wear.is_some_and(|(left,_)|c.usage.rules.get(&l.resource).is_some_and(|r|left<=r.threshold))){
                let mut missing=Vec::new();
                for (key,r) in c.recipes.iter().filter(|(_,r)|r.mend.is_some()){
                    match self.craft_plan(c,id,key,1,self.minute,None){
                        Ok(plan) if belief.affords(plan.minutes)&&!self.repairing_here(&belief.view,&plan)=>{
                            return self.begin(c,id,Action::Craft{recipe:key.clone(),batches:1,skill:plan.skill},self.minute+plan.minutes);
                        }
                        Err(reason)=>if let Some((material,n))=r.repair_shortage(c,reason){
                            let target=i128::from(n);
                            if belief.wants(c.products.id[material])<target&&self.known_count(c,id,material)<target{
                                missing.push((material,target));
                            }
                        },
                        _=>{}
                    }
                }
                if !missing.is_empty(){
                    for (material,target) in missing{self.replacement(c,id,material,target);}
                    // 有严格增加的采购目标，沿用订单更新的重投影入口。
                    continue;
                }
            }
            let spoke=sold.is_some();
            // 没有本地急需、本人待答还价或到家交货时，赶集分支必定要求路线。
            // 在第一遍估价前准备它，避免先生成一份随即丢弃的挂单计划。
            if !belief.routes_ready&&(spoke||belief.view.offers.iter().any(|o|!o.mine)||belief.requires_route()){
                let _span=Phase::Travel.start();
                self.routes(c,id,&mut belief);
            }
            belief.arrived=arrival.filter(|&(site,_)|site==belief.location).map(|(_,i)|i);
            let local=Phase::LocalChoice.start();
            let choice=match sold.take(){
                Some(state)=>belief.after_talk(&mut intent,state),
                None=>belief.evaluate(&mut intent),
            };
            drop(local);
            let plan=match choice{
                Some(plan)=>plan,
                None=>{
                    intent=work::Intent{resume:intent.resume.take(),..Default::default()};
                    let travel=Phase::Travel.start();
                    self.routes(c,id,&mut belief);
                    drop(travel);
                    let _span=Phase::FullChoice.start();
                    belief.evaluate(&mut intent).ok_or(UNKNOWN)?
                }
            };
            // 出门前只拿目的地确能用的作业工具，取件仍需逐笔过账。
            let plan=if let Plan::Start(Action::Walk{place,..},_)=&plan{
                let pick=belief.supply_tool(c,place,intent.gathering);
                if self.metrics.trace.is_some()&&pick.is_some(){
                    eprintln!("PACK-TOOL {}",serde_json::json!([self.minute,id,place,intent.goal,belief.carried_mass(),belief.view.motion.capacity]));
                }
                match pick{
                    // 只有按需求择路才有对应的采收收益。取件不降步速，但减少能带回的量。
                    Some((pick,mass)) if intent.goal.is_some()=>{
                        belief.recheck_trip(&mut intent,pick,mass).unwrap_or(plan)
                    }
                    Some((pick,_))=>pick,
                    None=>plan,
                }
            }else{plan};
            // errand 开工被拒时，原版接着安顿器具或等下一个需要、集日等唤醒点。
            // 不把未通过的尝试挂成活动，也不在本刻重试。
            let mut declined=None;
            let plan=if let Plan::Start(action@Action::Stow{..},_)=&plan{
                match self.prepare_stow(c,id,action){
                    Ok(())=>plan,
                    Err(reason) if crate::ledger::precondition(reason)=>{
                        declined=Some((self.pickup_snapshot(c,id,action),reason));
                        belief.unload(&mut intent).unwrap_or_else(||Plan::Idle(belief.idle_delay()))
                    }
                    Err(e)=>return Err(e)
                }
            }else{plan};
            if self.metrics.trace.is_some() && belief.routes_ready && !belief.craft.is_empty(){
                for o in belief.view.offers.iter().filter(|o|!o.mine&&!o.reply&&c.products.made[o.goods.want.0]){
                    let order=crate::memory::Order::seen(&belief,o);
                    let estimate=belief.work_step(order).map(|(_,dt)|dt);
                    eprintln!("PROPOSAL {}",serde_json::json!([self.minute,id,belief.view.site,o.seq,o.want,o.want_qty,
                        o.give,o.qty,o.expires,o.busy,estimate,intent.job.map(|j|j.seq)]));
                }
            }
            #[cfg(test)]
            if !intent.listings.is_empty()&&std::thread::current().name()==Some("accounting::county_day_accounting"){
                for (_,listing) in &intent.listings{
                    let want=&listing.want;
                    let numbers=std::collections::BTreeMap::from([("qty",listing.qty),("wantQty",listing.want_qty)]);
                    eprintln!("LISTING {} {id} want={want} terms={:?} free={} owned={} kin={}",
                        self.minute,numbers,belief.free_at_source(want),belief.owned(want),belief.kin.len());
                }
            }
            if belief.focus{
                self.trace_balances(id);
                let b=&belief;
                let v=&b.view;
                let body=&v.body;
                let lots:Vec<_>=v.lots.iter().map(|(_,l)|(&l.resource,l.qty,l.place.is_none(),l.loose)).collect();
                let bids:Vec<_>=intent.listings.iter().map(|(_,s)|(&s.want,s.qty,s.want_qty)).collect();
                let courses:Vec<_>=body.needs.iter().enumerate().map(|(i,n)|(&n.id,n.severity,n.feel,body.takes(i),n.reserve,b.daily(i))).collect();
                let pantry:Vec<_>=b.pantry.iter().map(|&(g,n)|(b.products.name(g),n,b.surplus(b.products.name(g)))).collect();
                let next=body.alarm(c.day,false,true).map(|dt|self.minute+dt);
                let gastric=c.parameters.emptying.next(&body.meals,self.minute).map(|dt|self.minute+dt);
                let action=match &plan{Plan::Start(a,_)=>Some(a),_=>None};
                let tried:Vec<_>=b.memories.iter().map(|t|(c.geo.name(t.site),t.need,&t.resource,t.won,t.lost,t.stuck,t.seen)).collect();
                let own:Vec<_>=b.recall.wants.iter().map(|&(g,n)|(b.products.name(g),n)).collect();
                let mut pieces=Vec::new();
                let mut stock=Vec::new();
                if self.metrics.trace.is_some(){
                    for &(key,l) in &v.lots{
                        if l.owner!=id||!c.items.get(&l.resource).is_some_and(|it|!it.fits.is_empty()){continue;}
                        let load=self.ledger().contents(c,id,key,1).ok().map(|legs|legs.into_iter().map(|a|(a.resource,a.qty)).collect::<Vec<_>>());
                        pieces.push((&l.resource,key,l.qty,load,b.sale_lot(key,l)));
                        let g=b.products.id[&l.resource];
                        stock.push((&l.resource,b.owned(&l.resource),b.wants(g),b.reserve_goods(g),b.surplus(&l.resource),b.ready_to_sell(g)));
                    }
                }
                let home_trip=b.trips.iter().find(|t|t.place==b.home).map(|t|(t.common,&t.products));
                let home_seen=v.recalled.iter().find(|(site,_)|*site==b.home).map(|(_,o)|(o.goods_seen,&o.household));
                if b.trace_focus&&!b.recall.cash_orders.is_empty(){
                    eprintln!("CASH-HELD {}",serde_json::json!([self.minute,id,&b.recall.cash_orders]));
                }
                eprintln!("FOCUS {}",serde_json::json!({"at":self.minute,"id":id,"site":v.site,"action":action,
                    "home":b.home,"homeTrip":home_trip,"homeSeen":home_seen,"own":own,"pieces":pieces,"stock":stock,"stall":b.recall.stall,
                    "tried":tried,"goal":intent.goal,"job":intent.job,"orders":b.recall.orders,
                    "marks":next,"gastric":gastric,"mealWait":b.meal_wait.get(),
                    "idle":match &plan{Plan::Idle(dt)=>*dt,_=>None},"room":b.room,"pending":self.waiting(id),"lots":lots,"pantry":pantry,
                    "courses":courses,"days":b.recall.buffer,"bids":bids,"observed":b.recall.market_evidence(&c.parameters,self.minute),
                    "market":b.recall.market.map(|m|c.geo.name(m)),
                    "offers":v.offers.iter().map(|o|(o.id,o.give,o.qty,o.want,o.want_qty,o.busy,o.answerable,o.reason,o.cannot)).collect::<Vec<_>>() }));
            }
            if self.metrics.flow{
                // 记实际看单时的两腿拒因，不把“没成交”推断为拒单。
                let quotes:Vec<_>=belief.view.offers.iter().filter(|o|!o.mine&&!o.reply).map(|o|
                    (o.id,o.reason,o.cannot)).collect();
                if !belief.view.offers.is_empty(){
                    let private=belief.view.offers.iter().filter(|o|o.reply).count();
                    let own=belief.view.offers.len()-private-quotes.len();
                    eprintln!("TERMS {}",serde_json::json!([self.minute,id,quotes,own,private]));
                }
            }
            if self.metrics.trace.is_some(){
                // 仅记录本次感知和自述。离家后不能从真实家户账倒填此前记忆。
                if !belief.focus&&!belief.has_money()&&belief.recall.market==Some(belief.location){
                    let b=&belief;
                    let mut missing:Vec<_>=b.recall.wants.iter().chain(b.kin.iter().flat_map(|k|&k.wants)).map(|&(g,_)|g).collect();
                    missing.sort_unstable();
                    missing.dedup();
                    if !missing.is_empty(){
                        let needs:Vec<_>=missing.iter().map(|&g|(b.products.name(g),b.wants(g),b.stock(g),b.sought(g))).collect();
                        let funds:Vec<_>=b.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.loose)
                            .map(|(_,l)|(&l.resource,l.qty,b.surplus(&l.resource),b.feeling(&l.resource))).collect();
                        let bids:Vec<_>=intent.listings.iter().map(|(_,s)|(&s.want,s.qty,s.want_qty)).collect();
                        eprintln!("BARTER-BASIS {}",serde_json::json!({"at":self.minute,"id":id,"needs":needs,"funds":funds,"bids":bids}));
                    }
                }
                if let Plan::Start(Action::Sleep,_)=&plan{
                    let v=&belief.view;
                    let asks:Vec<_>=v.offers.iter().filter(|o|!o.mine&&o.goods.wants_money&&!o.goods.gives_money)
                        .map(|o|(o.seq,o.give,o.qty,o.want_qty,o.reason,o.cannot,o.answerable)).collect();
                    if !asks.is_empty()&&belief.has_money(){
                        let stock:Vec<_>=belief.pantry.iter().map(|&(g,n)|(belief.products.name(g),n)).collect();
                        let levels:Vec<_>=v.body.needs.iter().enumerate().map(|(i,n)|
                            (&n.id,n.severity,n.feel,belief.known_item(i))).collect();
                        let kin:Vec<_>=belief.kin.iter().map(|k|(self.actors().name(k.id),k.seen,k.medium,&k.courses)).collect();
                        let home:Vec<_>=v.recalled.iter().filter(|(site,_)|Some(*site)==belief.residence)
                            .map(|(_,o)|(o.minute,&o.household)).collect();
                        eprintln!("REST {}",serde_json::json!([self.minute,id,asks,stock,levels,kin,home,
                            belief.shopping(Vec::new()),belief.recall.haggle]));
                    }
                }
                if let Plan::Start(Action::Walk{place,..},duration)=&plan{
                    let a=&self.actors()[id];
                    let v=&belief.view;
                    if c.geo.town[a.location().0]!=c.geo.town[c.geo.by_name[place].0]{
                        let held:Vec<_>=self.ledger().carried(id).map(|l|(&l.purpose,&l.resource,&l.key,l.qty)).collect();
                        let levels:Vec<_>=a.body.needs.iter().enumerate().map(|(i,n)|
                            (&n.status,a.anchor.as_ref().map_or(n.severity,|(_,s)|s[i]),v.body.needs[i].severity)).collect();
                        let mass=self.ledger().mass(c,id);
                        let speed=a.motion(c,&a.body).speed(&c.parameters.speed,c.scale,mass);
                        eprintln!("DEPART {}",serde_json::json!({"at":self.minute,"id":id,"from":a.site(),"pos":a.pos(),
                            "to":place,"minutes":duration,"settled":a.anchor.as_ref().map_or(a.settled,|(t,_)|*t),
                            "held":held,"levels":levels,"mass":mass,"capacity":v.motion.capacity,"stride":v.motion.stride,
                            "expectedSpeed":v.speed,"departureSpeed":speed,"base":[v.body.capacity,v.body.speed]}));
                    }
                }
                if belief.residence==Some(belief.view.site)&&belief.view.lots.iter().any(|(_,l)|
                    l.for_home(id,&belief.view.body,&c.items,&c.products)){
                    let b=&belief;
                    let stock:Vec<_>=b.pantry.iter().map(|&(g,n)|(b.products.name(g),n,b.surplus(b.products.name(g)))).collect();
                    let reports:Vec<_>=b.kin.iter().map(|r|(self.actors().name(r.id),r.seen.minute,&r.carried)).collect();
                    let here:Vec<_>=b.view.lots.iter().map(|(_,l)|(&l.resource,l.qty,l.place.is_none())).collect();
                    eprintln!("HOME {}",serde_json::json!([self.minute,id,stock,here,reports,b.daily,b.recall.buffer]));
                }
                if let Plan::Start(action@Action::Stow{..},_)=&plan{
                    eprintln!("STOW {}",serde_json::json!([self.minute,id,action,belief.recall.stall,
                        belief.kin.iter().map(|r|&r.stall).collect::<Vec<_>>()]));
                }
            }
            let local_rows=belief.view.offers.len();
            let trips=belief.trips.len();
            self.metrics.local_rows+=local_rows as u64;
            // 假设遍查全县时的规模，len 不遍历。local_rows 才是本次最终投影可见的条目数。
            self.metrics.county_rows+=self.offers().len() as u64;
            self.metrics.routes+=trips as u64;
            #[cfg(test)]
            comparison::record(self,c,id,&plan);
            let _span=Phase::Start.start();
            let r=self.recall_mut(id);
            if intent.drop_job||intent.job.is_some(){r.job=intent.job;}
            for (g,q) in intent.stall{
                if let Some((_,n))=r.stall.iter_mut().find(|(k,_)|*k==g){*n=q;}else{r.stall.push((g,q));}
            }
            match plan{
                Plan::Start(action,dt)=>{
                    let staying=!matches!(action,Action::Walk{..}|Action::Sleep);
                    self.begin_with(c,id,action,self.minute+dt,intent.extra)?;
                    self.recall_mut(id).goal=intent.goal;
                    if staying{self.reconcile_after(c,id,intent.listings,Some(self.minute+dt),spoke)?;}
                }
                Plan::Negotiate(op,s)=>{
                    // 主动卖出后翻篇，挂单被动成交保留扑空记录。
                    let selling=op=="offer.accept"&&!self.offers()[&s.targets["offer"]].goods().wants_money;
                    match self.trade(c,id,op,&s){
                        Ok(_) if op=="offer.accept"=>{
                            if selling{
                                self.recall_mut(id).stall.clear();
                                sold=intent.sold;
                            }else{
                                // 买到后 decideOnce 从头重新察看订单。
                                remember=true;
                            }
                            continue;
                        }
                        Ok(_)=>{},
                        Err(e) if crate::ledger::precondition(e)=>{},
                        Err(e)=>return Err(e)
                    }
                    if let Some(by)=self.waiting(id){self.hold_listings(c,id,by)?;}
                    let wake=self.waiting(id)
                        .or_else(||self.actors()[id].body.alarm(c.day,false,true).map(|t|self.minute+t));
                    if let Some(at)=wake{self.wake(id,at);}
                }
                Plan::Idle(delay)=>{
                    let next=delay.map(|dt|self.minute+dt);
                    if let Some(at)=next{self.wake(id,at);}
                    if let Some(by)=self.waiting(id){self.hold_listings(c,id,by)?;}
                    else{self.reconcile_after(c,id,intent.listings,next,spoke)?;}
                }
            }
            if let Some((row,reason))=declined{
                self.metrics.pick_declined+=1;
                if let Some(mut row)=row{
                    let a=&self.actors()[id];
                    row.opening=true;
                    row.next=a.activity().as_ref().map(|act|act.due).or(a.alarm_time());
                    self.record_pickup(row,Some(reason));
                }
            }
            return Ok(());
        }
    }
}

#[cfg(test)]
#[test]
fn shared_mending_tracks_the_original_piece_across_save_cancel_and_transfer(){
    use crate::ledger::{Leg,Source};
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (good,rule)=c.usage.rules.iter().find(|(_,r)|r.mend.is_some()&&!r.days).unwrap();
    let recipe=rule.mend.as_ref().unwrap();
    let input=c.recipes[recipe].inputs.iter().flatten().find(|i|i.consumed).unwrap();
    let material=c.products.name(c.products.physical[&input.items[0]]);
    let mut pieces=vec![];
    for (owner,rows) in g.ledger().goods(){
        for (key,l) in rows{
            if l.resource==*good&&l.place.is_some()&&l.wear.is_some_and(|w|w.0<=rule.threshold){
                pieces.push((key.clone(),owner.clone(),l.place.clone().unwrap(),l.instance.clone().unwrap()));
            }
        }
    }
    pieces.sort();
    let [a,b,..]=pieces.as_slice() else{panic!("two worn household implements")};
    let (first,second,home,house)=c.residents.iter().find_map(|(id,r)|{
        let h=r.body.household.first()?;
        if !g.actors()[id].able(&c)||g.ledger().held(h).any(|(_,l)|l.resource==*good&&l.wear.is_some_and(|w|w.0<=rule.threshold))
            ||g.known_count(&c,id,material)<i128::from(input.qty)*2{return None;}
        let me=g.actors().id(id);
        let other=g.family_here(me).find(|&i|i!=me&&g.actors()[i].able(&c))?;
        Some((id,g.actors().name(other).to_owned(),r.place.clone(),h.clone()))
    }).unwrap();
    let transfer=|key:&str,from:&str,to:&str,place:&str|Leg{from:Source::Lot(from.into(),key.into()),
        resource:good.clone(),qty:1,to:Some((to.into(),Some(place.into())))};
    g.post(&c,&[transfer(&b.0,&b.1,&house,&home)]).unwrap();
    let start=|g:&mut Game,id:&str|{
        let plan=g.craft_plan(&c,id,recipe,1,g.minute,None).unwrap();
        g.begin(&c,id,Action::Craft{recipe:recipe.clone(),skill:plan.skill,batches:1},g.minute+plan.minutes).unwrap();
    };
    let busy=|g:&Game|{
        let plan=g.craft_plan(&c,&second,recipe,1,g.minute,None).unwrap();
        g.repairing_here(&g.perceive(&c,&second),&plan)
    };
    start(&mut g,first);
    assert!(busy(&g));
    g.interrupt(&c,first).unwrap();
    assert!(!busy(&g));
    start(&mut g,first);
    let saved=serde_json::to_vec(&g).unwrap();
    let mut restored:Game=serde_json::from_slice(&saved).unwrap();
    restored.restore_indexes(&c).unwrap();
    restored.verify_invariants(&c).unwrap();
    assert!(busy(&restored));
    let target=|g:&Game,id:&str|g.actors()[id].activity().as_ref().unwrap().mend_instance.clone().unwrap();
    assert_eq!(target(&restored,first),(house.clone(),b.3.clone()));
    let earlier=transfer(&a.0,&a.1,&house,&home);
    g.post(&c,std::slice::from_ref(&earlier)).unwrap();
    assert!(!busy(&g));
    start(&mut g,&second);
    assert_eq!(target(&g,&second),(house.clone(),a.3.clone()));
    assert_eq!(target(&g,first),(house.clone(),b.3.clone()));
    let due=g.actors()[first].activity().as_ref().unwrap().due;
    let before=g.ledger().goods()[&house][&a.0].wear;
    let old=g.ledger().goods()[&house][&b.0].wear.unwrap().0;
    g.minute=due;
    let result=g.settle(&c,first).unwrap();
    assert_eq!(g.ledger().goods()[&house][&a.0].wear,before);
    let restored_amount=if result["failed"]==0{c.recipes[recipe].mend.unwrap()}else{0};
    assert_eq!(g.ledger().goods()[&house][&b.0].wear.unwrap().0,old+restored_amount);
    restored.post(&c,&[earlier,transfer(&b.0,&house,&b.1,&b.2)]).unwrap();
    let balance=serde_json::to_vec(restored.ledger()).unwrap();
    assert_eq!(restored.craft_inputs(&c,first,&c.recipes[recipe],1).err(),Some("why_durable"));
    restored.minute=due;
    assert_eq!(restored.settle(&c,first),Err("why_durable"));
    assert_eq!(serde_json::to_vec(restored.ledger()).unwrap(),balance);
}

#[cfg(test)]
#[test]
fn visible_repair_bids_cover_only_the_same_household_gap(){
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let mat=c.recipes.values().filter(|r|r.mend.is_some()).flat_map(|r|r.inputs.iter().flatten())
        .find(|i|i.consumed).map(|i|c.products.physical[&i.items[0]]).unwrap();
    let name=c.products.name(mat);
    let coin=c.items.iter().find(|(_,it)|it.medium&&it.trade).unwrap().0;
    let (me,peer,other,market)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        let market=c.geo.name(a.recall.market?);
        if a.home.as_ref()!=Some(a.site())||a.site()==market||g.known_count(&c,id,name)!=0{return None;}
        let peer=g.family_here(g.actors().id(id)).map(|i|g.actors().name(i)).find(|p|
            *p!=id&&g.actors()[*p].able(&c)&&g.payment(p,coin,1).is_some())?;
        let other=c.residents.keys().find(|p|g.actors()[*p].site()!=market&&g.actors()[*p].recall.market==a.recall.market&&!a.shares_household(&g.actors()[*p])&&
            g.actors()[*p].able(&c)&&g.payment(p,coin,1).is_some())?;
        Some((id,peer.to_owned(),other,market))
    }).unwrap();
    g.replacement(&c,me,name,1);
    let travel=|g:&mut Game,id:&str|{
        let a=&g.actors()[id];
        let (_,cell)=c.walk(a.site(),a.pos(),market,g.minute,g.ledger().speed(&c,id,&a.body)).unwrap();
        g.land(&c,id,market.into(),cell,None);
    };
    let bid=|g:&mut Game,id:&str|{
        let mut s=Selection::default();
        s.lot=Some((id.into(),g.payment(id,coin,1).unwrap()));
        s.targets.insert("want".into(),name.into());
        s.numbers.insert("qty".into(),1);
        s.numbers.insert("wantQty".into(),1);
        s.numbers.insert("minutes".into(),c.parameters.expiry);
        g.trade(&c,id,"offer.post",&s).unwrap();
        s.targets.insert("offer".into(),g.posted(g.actors().id(id)).next().unwrap().id.clone());
        s
    };
    let gap=|g:&Game|g.projected(&c,me).unwrap().lacks(mat);
    assert_eq!(gap(&g),1);
    travel(&mut g,me);
    travel(&mut g,other);
    bid(&mut g,other);
    assert_eq!(gap(&g),1,"别户的求购不抵扣");
    travel(&mut g,&peer);
    let order=bid(&mut g,&peer);
    assert_eq!(gap(&g),0,"离家后同户公开单仍可见");
    assert_eq!(g.projected(&c,me).unwrap().procurement_gap(mat,2),1,"不抵扣另一份加工用料");
    g.trade(&c,&peer,"offer.cancel",&order).unwrap();
    assert_eq!(gap(&g),1);
    bid(&mut g,&peer);
    g.withdraw(&peer);
    assert_eq!(gap(&g),1,"离场撤单后可以再询价");
    // 当面报告已经包含这一单。本人能看到的公开原单不能再扣第二遍。
    for id in [me.as_str(),peer.as_str()]{
        let home=g.actors()[id].home.clone().unwrap();
        let a=&g.actors()[id];
        let (_,cell)=c.walk(a.site(),a.pos(),&home,g.minute,g.ledger().speed(&c,id,&a.body)).unwrap();
        g.land(&c,id,home,cell,None);
    }
    g.replacement(&c,me,name,2);
    bid(&mut g,&peer);
    g.meet(&c,me);
    let b=g.projected(&c,me).unwrap();
    assert_eq!((b.sought(mat),b.lacks(mat)),(1,1));
}

#[cfg(test)]
#[test]
fn cramped_stomach_waits_for_a_minute_of_food_without_blocking_a_drink_or_a_last_bite(){
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().find(|id|g.actors()[*id].able(&c)&&g.actors()[*id].body.needs.iter()
        .any(|n|n.overflow.is_some()&&n.feel.is_some_and(|f|n.marks.iter().any(|&m|m-f>n.awake/24)))).unwrap();
    let mut b=g.projected(&c,id).unwrap();
    let now=b.view.minute;
    let body=b.view.body.to_mut();
    let i=body.needs.iter().position(|n|n.overflow.is_some()&&n.feel.is_some()).unwrap();
    let n=&body.needs[i];
    let (name,item)=c.sources.values().flatten().filter(|s|!s.vessel).filter_map(|r|{
        let item=&c.items[&r.product];
        let unit=*item.supply[&body.species].get(&n.id)?;
        (unit>0&&item.mass>0).then_some((&r.product,item))
    }).min_by_key(|(_,it)|it.supply[&body.species][&n.id]/it.mass).unwrap();
    let matter=item.volumes.keys().next().unwrap();
    let target=c.parameters.pace[matter]/item.mass;
    let liters=|qty|item.portion_volumes(qty).map(|(_,v)|v).sum::<i128>() as i64;
    let curve=&c.parameters.emptying;
    let eat=body.stomach/liters(1)-target/4;
    body.meals.clear();
    body.consume(now,eat,&item.supply[&body.species],item,curve);
    for n in &mut body.needs{n.severity=0;}
    body.needs[i].severity=body.needs[i].feel.unwrap();
    b.room=body.room(now,curve);
    let before=serde_json::to_vec(&b.view.body).unwrap();
    let have=i128::from(target);
    let small=b.portion(i,item,have).unwrap();
    assert!(small.0<target);
    assert!(b.local_portion(i,item,have).is_none());
    let (_,dt)=b.meal_wait.get().unwrap();
    let serving=|t|b.view.body.serving(i,item,have,b.view.body.room(now+t,curve)).map_or(0,|p|p.0);
    assert!(dt>0&&serving(dt-1)<target&&serving(dt)==target);
    assert_eq!(b.local_portion(i,item,1).unwrap().0,1);
    assert_eq!(b.view.portion(&c,name,small.0),Ok(1),"玩家仍可立即吃小份");
    assert_eq!(before,serde_json::to_vec(&b.view.body).unwrap(),"选择不改代谢");
    let (j,water)=c.sources.values().flatten().filter(|s|s.vessel&&s.facility).find_map(|s|{
        let drink=&c.items[&s.product];
        let j=b.view.body.needs.iter().position(|n|n.lethal.is_some()&&drink.supply[&b.view.body.species].contains_key(&n.id))?;
        Some((j,drink))
    }).unwrap();
    let thirst=&mut b.view.body.to_mut().needs[j];
    thirst.severity=thirst.feel.unwrap();
    assert!(b.local_portion(j,water,i128::MAX).is_some(),"其他急需不等食物排空");
    let overflow=b.view.body.needs[i].overflow.clone().unwrap();
    let body=b.view.body.to_mut();
    let reserve=body.needs.iter_mut().find(|n|n.id==overflow).unwrap();
    reserve.severity=reserve.lethal.unwrap()-1;
    assert!(b.local_portion(i,item,have).is_some(),"临危立即进食");
    let body=b.view.body.to_mut();
    for n in &mut body.needs{n.severity=0;}
    let per=item.supply[&body.species][&body.needs[i].id];
    body.needs[i].severity=ratio(per,UNIT,body.needs[i].reserve);
    assert_eq!(b.local_portion(i,item,have).unwrap().0,1,"缺口只够一件");
}

#[cfg(test)]
#[test]
fn same_site_wait_stays_below_fatal_overflow_and_never_displaces_sleep(){
    let mut d=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().find(|id|g.actors()[*id].able(&c)&&g.actors()[*id].body.needs.iter().any(|n|n.overflow.is_some())).unwrap();
    let mut b=g.projected(&c,id).unwrap();
    let body=b.view.body.to_mut();
    for n in &mut body.needs{n.severity=0;}
    let i=body.needs.iter().position(|n|n.overflow.is_some()).unwrap();
    let target=body.needs[i].overflow.clone().unwrap();
    let j=body.needs.iter().position(|n|n.id==target).unwrap();
    let end=body.needs[j].lethal.unwrap();
    body.needs[i].severity=UNIT;
    body.needs[j].severity=*body.needs[j].marks.iter().filter(|m|**m<end).max().unwrap();
    assert!(!b.affords(1)&&b.can_wait_for_room(i,1));
    b.view.body.to_mut().needs[j].severity=end-1;
    assert!(!b.can_wait_for_room(i,1));
    let body=b.view.body.to_mut();
    body.needs[j].severity=0;
    let sleep=body.needs.iter().position(|n|n.asleep<0).unwrap();
    body.needs[sleep].severity=body.needs[sleep].feel.unwrap_or(UNIT/2);
    b.meal_wait.set(Some((i,1)));
    let need=&b.view.body.needs[sleep];
    assert!(matches!(b.relief(sleep,need,b.left(need)).unwrap().plan,Plan::Start(Action::Sleep,_)));
    let (key,lot)=b.view.lots.iter().find(|(_,l)|l.place.is_some()&&b.full_portion(&c.items[&l.resource]).is_some_and(|q|l.qty>=q.into())).unwrap();
    let name=&lot.resource;
    let mut food=(*lot).clone();
    food.place=None;
    let q=b.full_portion(&c.items[name]).unwrap();
    food.qty=i128::from(q);
    let mut tail=food.clone();
    tail.qty-=1;
    let key=*key;
    b.view.lots=vec![(key,&food)];
    assert!(b.redundant_draw(name,q-1)&&!b.redundant_draw(name,q));
    b.view.lots=vec![(key,&tail)];
    assert!(!b.redundant_draw(name,q-1));
}


#[cfg(test)]
#[test]
fn only_personal_food_can_skip_an_early_emptying_knot(){
    use crate::{body::Meal,day0::Day0};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().find(|k|game.actors()[*k].able(&c)&&game.actors()[*k].home.is_some()).unwrap();
    let mut b=game.projected(&c,id).unwrap();
    let v=&mut b.view;
    let body=v.body.to_mut();
    let i=body.needs.iter().position(|n|n.overflow.is_some()&&n.feel.is_some()).unwrap();
    let (site,src)=c.sources.iter().flat_map(|(k,rows)|rows.iter().map(move|row|(k,row)))
        .filter(|(k,row)|*k!=v.site&&!row.vessel&&c.items[&row.product].supply[&body.species]
            .get(&body.needs[i].id).is_some_and(|x|*x>0))
        .min_by_key(|(_,row)|c.items[&row.product].supply[&body.species][&body.needs[i].id]).unwrap();
    let item=&c.items[&src.product];
    let mut lot=v.lots[0].1.clone();
    lot.place=None;
    lot.owner=id.clone();
    lot.spendable=true;
    lot.good=Some(c.products.id[&src.product]);
    lot.resource=src.product.clone();
    lot.qty=i128::from(c.parameters.pace[item.volumes.keys().next().unwrap()]/item.mass);
    let mut shared=lot.clone();
    shared.place=Some(v.site.into());
    shared.owner=body.household[0].clone();
    v.lots=vec![(&lot.key,&lot)];
    v.here.clear();
    for n in &mut body.needs{n.severity=0;}
    body.needs[i].severity=body.needs[i].feel.unwrap();
    let matter=item.volumes.keys().next().unwrap().clone();
    let curve=&c.parameters.emptying;
    body.meals=vec![Meal{at:v.minute,liters:body.stomach,matter:matter.clone()}];
    let knot=curve.next(&body.meals,v.minute).unwrap();
    body.meals.push(Meal{at:v.minute-knot+1,liters:1,matter});
    b.room=body.room(v.minute,curve);
    b.memories=&[];
    assert!(b.relief(i,&b.view.body.needs[i],1).is_none());
    let (_,dt)=b.meal_wait.get().unwrap();
    assert!(dt>1);
    assert_eq!(b.idle_delay(),Some(dt));
    b.next_need=std::cell::OnceCell::from(Some(1));
    assert_eq!(b.idle_delay(),Some(1),"身体阈值提前唤醒");
    b.next_need=Default::default();
    b.view.lots=vec![(&shared.key,&shared)];
    assert_eq!(b.idle_delay(),Some(1),"共仓保留折点");
    // 同户吃尽后，下一次感知已无原批次。按原可见取用点重新择路。
    b.view.lots.clear();
    b.view.minute+=1;
    b.room=b.view.body.room(b.view.minute,curve);
    b.meal_wait.set(None);
    b.waiting_food.set(None);
    b.trips=vec![Trip{place:site,site:c.geo.by_name[site],minutes:1,landing:game.actors()[id].pos().clone(),
        products:Supplies::Single([&src.product]),common:true,hidden:false,town:b.town,tools:&[]}];
    let need=&b.view.body.needs[i];
    assert!(matches!(b.journey(i,need,b.left(need),0).unwrap().plan,Plan::Start(Action::Walk{..},_)));
}


#[cfg(test)]
#[test]
fn recheck_trip_with_tool_keeps_the_winner_without_a_pick_put_cycle(){
    let mut d=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (mut b,site,product,i)=c.residents.keys().find_map(|id|{
        let b=game.projected(&c,id).ok()?;
        if b.residence!=Some(b.view.site)||!game.actors()[id].able(&c){return None;}
        let i=b.view.body.needs.iter().position(|n|n.overflow.is_some()&&n.feel.is_some())?;
        for (site,rows) in &c.sources{
            if b.pack_tool(&c,site).is_none(){continue;}
            if let Some(row)=rows.iter().find(|s|!s.vessel&&b.nutrition_at(i,&s.product)>0){
                return Some((b,site,&row.product,i));
            }
        }
        None
    }).unwrap();
    b.view.lots.retain(|(_,l)|l.place.is_some()&&l.instance.is_some()&&c.usage.rules.get(&l.resource).is_some_and(|r|!r.methods.is_empty()));
    b.view.here.clear();
    b.harvest.clear();
    b.memories=&[];
    b.routes_ready=true;
    let body=b.view.body.to_mut();
    for n in &mut body.needs{n.severity=if n.asleep<0{n.feel.unwrap_or(1)}else{0};}
    body.needs[i].severity=UNIT;
    let goal=(c.geo.by_name[site],i);
    b.trips=vec![Trip{site:goal.0,place:site,minutes:1,landing:game.actors()[b.view.id].pos().clone(),
        products:Supplies::Single([product]),common:true,hidden:false,town:b.town,tools:&[]}];
    let mut picked=false;
    let mut switched=false;
    for minutes in 1..=c.day*4{
        b.trips[0].minutes=minutes;
        let mut intent=work::Intent::default();
        let step=b.evaluate(&mut intent).unwrap();
        if matches!(step,Plan::Start(Action::Sleep,_)){break;}
        assert_eq!(intent.goal,Some(goal));
        let (pick,mass)=b.pack_tool(&c,site).unwrap();
        let plan=b.recheck_trip(&mut intent,pick,mass).unwrap();
        match plan{
            Plan::Start(Action::Stow{direction:crate::data::Direction::Pick,..},_)=>{
                assert_eq!(intent.goal,Some(goal));
                picked=true;
            }
            Plan::Start(Action::Sleep,_)=>{
                assert_eq!(intent.goal,None);
                switched=true;
                break;
            }
            _=>panic!("预取不应制造其他动作"),
        }
    }
    assert!(picked&&switched);
}

#[test]
fn gastric_projection_matches_uncached_knots_and_distinct_volumes(){
    use crate::body::{Body,Meal,Emptying};
    let curve:Emptying=serde_json::from_value(serde_json::json!({
        "first":[[0,UNIT],[3,UNIT],[8,0]],"second":[[0,UNIT],[4,UNIT/2],[11,0]]
    })).unwrap();
    let need=|awake,severity|Need{id:String::new(),status:String::new(),awake,asleep:0,severity,
        reserve:UNIT,marks:vec![],feel:None,lethal:None,revive:None,overflow:None,store:0};
    let b=Body{profile:None,species:String::new(),mass:1,capacity:1,speed:1,stomach:1000,
        needs:vec![need(0,50),need(4,100)],household:vec![],grants:vec![],holdings:vec![],
        skills:Default::default(),opening_factors:Default::default(),
        meals:vec![Meal{at:0,matter:"first".into(),liters:300},Meal{at:1,matter:"second".into(),liters:700}]};
    for at in 1..=13{
        let cache=Gastric::default();
        assert_eq!(cache.next(&b,at,&curve),curve.next(&b.meals,at));
        if at==2{assert_eq!(cache.next(&b,at,&curve),Some(1));}
        if at>=12{assert_eq!(cache.next(&b,at,&curve),None);}
        for i in [0,1,0]{
            for piece in [b.takes(i)-1,b.takes(i),b.takes(i)+1]{
                assert_eq!(cache.usable(&b,i,piece,10,at,&curve),b.usable_in(i,piece,10,at,&curve));
            }
            for n in [360,360,910,980,910,1000]{
                if n<=b.room(at,&curve){continue;}
                let first=(1..=12).find(|dt|b.room(at+dt,&curve)>=n);
                assert_eq!(cache.delay(&b,at,&curve,n.into()),first);
            }
        }
    }
}

#[test]
fn an_arrival_uses_only_an_edible_portion_before_a_safe_detour(){
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,i,j,k)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        if !a.able(&c){return None;}
        let i=a.body.needs.iter().position(|n|n.overflow.is_some())?;
        let j=a.body.needs.iter().position(|n|n.lethal.is_some()&&n.feel.is_some()&&n.awake>0)?;
        let k=a.body.needs.iter().position(|n|n.asleep<0&&n.feel.is_some())?;
        Some((id,i,j,k))
    }).unwrap();
    let mut b=g.projected(&c,id).unwrap();
    b.arrived=Some(i);
    let body=b.view.body.to_mut();
    for n in &mut body.needs{n.severity=0;}
    body.needs[i].severity=UNIT;
    let item=c.items.values().find(|it|it.mass>0&&it.supply[&body.species].get(&body.needs[i].id)
        .is_some_and(|&u|ratio(u,UNIT,body.needs[i].reserve)>0)&&!it.volumes.is_empty()).unwrap();
    b.room=0;
    assert!(b.portion(i,item,1).is_none());
    b.room=b.view.body.stomach;
    let (_,dt,_)=b.portion(i,item,1).unwrap();
    assert!(b.safe_first_meal(j,dt,1));
    let body=b.view.body.to_mut();
    body.needs[j].severity=body.needs[j].lethal.unwrap()-1;
    assert!(!b.safe_first_meal(j,dt,1));
    let body=b.view.body.to_mut();
    body.needs[j].severity=0;
    body.needs[k].severity=body.needs[k].feel.unwrap();
    assert!(!b.safe_first_meal(j,dt,1));
}
