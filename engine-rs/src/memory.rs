use crate::{body::{Body,UNIT,ratio},data::{County,Parameters},game::{Game,Actor},index::{Site,Person,Good,Tap}};
use serde::Serialize;

impl crate::view::SubjectiveView<'_>{
    // knownSupplies 先按地点展开 tapsKnown，再用非空 homeKnown 整处覆盖。
    // 有针对某需要的亲身尝试时，调用者仍优先读该条记录。
    pub(crate) fn home_supply<'a>(&'a self,items:&crate::body::Table<crate::data::Item>,
        products:&'a crate::index::Products,p:&Parameters,site:Site,need:usize)->(bool,Option<&'a str>){
        let held=self.lots.iter().map(|(_,l)|(l.resource.as_str(),l.good));
        let stored=self.recalled.iter().filter(|(_,o)|o.goods_seen.fresh(p,self.minute))
            .flat_map(|(_,o)|o.stored.iter().filter(|l|l.spendable).map(|l|(l.resource.as_str(),products.id.get(&l.resource).copied())));
        let house=self.recalled.iter().filter(|(_,o)|o.site==site)
            .flat_map(|(_,o)|o.household.iter().map(|&(g,_)|(products.name(g),Some(g))));
        let mut stocked=false;
        let nutrition=products.supply.get(&self.body.species)
            .and_then(|rows|rows.get(need)).filter(|(id,_)|*id==self.body.needs[need].id)
            .zip(products.nourishing.get(&self.body.species));
        let hit=held.chain(stored).chain(house).filter(|&(name,good)|{
            if let Some((((_,units),any),g))=nutrition.zip(good){
                stocked|=any[g.0];
                return units[g.0]>0;
            }
            let Some(it)=items.get(name) else{return false;};
            let supply=&it.supply[&self.body.species];
            stocked|=supply.values().any(|&q|q>0);
            supply.get(&self.body.needs[need].id).is_some_and(|&q|q>0)
        }).map(|(name,_)|name).min();
        (stocked,hit)
    }
}

#[derive(Serialize,Clone,Copy,Default,serde::Deserialize,PartialEq)]
pub struct Trace{pub minute:i64,pub repeats:u32}
impl Trace{
    pub fn fresh(&self,p:&Parameters,now:i64)->bool{
        let age=now-self.minute;
        let mut span=p.stability;
        for _ in 0..self.repeats{
            if span>=age{return true;}
            span=ratio(span,p.reinforce,UNIT);
        }
        age<=span
    }
    pub fn revisit(&mut self,p:&Parameters,now:i64){
        if now==self.minute{return;}
        self.repeats=if self.fresh(p,now){self.repeats+1}else{0};
        self.minute=now;
    }
}

#[derive(Serialize,serde::Deserialize)]
pub struct Deal{
    pub site:Site,pub minute:i64,pub sold:bool,pub item:String,pub pieces:i64,pub currency:String,pub amount:i64
}
#[derive(Clone,Copy,Default,Serialize,serde::Deserialize,PartialEq)]
pub struct Reported{
    pub severity:i64,pub reserve:i64,pub awake:i64,pub felt:bool,
}

struct Current<'a>{row:&'a crate::body::Need,values:Reported,asleep:i64}
impl crate::body::Course for Current<'_>{
    fn row(&self)->&crate::body::Need{self.row}
    fn levels(&self)->(i64,i64,i64,i64){(self.values.severity,self.values.reserve,self.values.awake,self.asleep)}
    fn set(&mut self,s:i64){self.values.severity=s;}
}
impl Actor{
    fn reported(&self,c:&County,listener:&Body,at:i64)->Vec<Reported>{
        let mut rows:Vec<_>=self.body.needs.iter().enumerate().map(|(i,row)|Current{
            row,asleep:row.asleep,values:Reported{severity:self.anchor.as_ref().map_or(row.severity,|(_,s)|s[i]),
                reserve:row.reserve,awake:row.awake,felt:false}
        }).collect();
        c.growth.rates(self.body.profile,at,Some(self.settled),c.scale,|i,_,reserve,rates|{
            rows[i].values.reserve=reserve;
            if let Some((awake,asleep))=rates{rows[i].values.awake=awake;rows[i].asleep=asleep;}
        });
        let start=self.anchor.as_ref().map_or(self.settled,|(t,_)|*t);
        let asleep=self.activity.as_ref().is_some_and(|a|matches!(a.action,crate::game::Action::Sleep));
        crate::body::settle_needs(&mut rows,at-start,c.day,asleep);
        listener.needs.iter().enumerate().map(|(i,n)|{
            let Some(r)=rows.get(i).filter(|r|r.row.id==n.id).or_else(||rows.iter().find(|r|r.row.id==n.id)) else{return Reported::default()};
            let mut v=r.values;
            v.felt=v.severity>0&&v.severity>=r.row.feel.unwrap_or(0);
            v
        }).collect()
    }
}

#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Kin{
    pub direct:bool,
    pub carried:Vec<(Good,i128)>,
    pub bids:Vec<(Good,i64)>,
    pub asks:Vec<(Good,i64)>,
    pub stall:Vec<(Good,i64)>,
    pub wants:Vec<(Good,i64)>,
    pub id:Person,pub seen:Trace,pub courses:Vec<Reported>,pub medium:bool,pub species:String,
}
#[derive(Serialize,serde::Deserialize)]
pub struct Bargain{
    pub site:Site,pub offered:String,pub wanted:String,pub qty:i64,pub cost:i64,pub minute:i64,
}
#[derive(Serialize,Clone,Copy,serde::Deserialize,PartialEq)]
pub struct Order{
    pub seq:u64,pub site:Site,pub expires:i64,pub give:Good,pub qty:i64,pub want:Good,pub count:i64,
}
// 公共事实按取用点或地点单独记。转述保留原来的发生时刻，不复制私人账户和谈判内容。
#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Fact<K,V>{pub key:K,pub value:V,pub time:Trace}

fn witness<K:Copy+Ord,V:PartialEq>(book:&mut Vec<Fact<K,V>>,key:K,value:V,at:i64,p:&Parameters,arrived:bool){
    let fresh=Trace{minute:at,repeats:0};
    match book.binary_search_by_key(&key,|row|row.key){
        Err(i)=>book.insert(i,Fact{key,value,time:fresh}),
        Ok(i)=>{
            let old=&mut book[i];
            if old.value!=value||!old.time.fresh(p,at){
                old.value=value;
                old.time=fresh;
            }else if arrived{old.time.revisit(p,at);}
        }
    }
}

#[derive(Clone,Default,Serialize,serde::Deserialize,PartialEq)]
pub struct Tally{pub bids:Vec<(Good,i128)>,pub asks:Vec<(Good,i128)>}

#[derive(Serialize,Default,serde::Deserialize)]
pub struct Recall{
    // knowsCoin 只需知道本人名下开过这种账户。零余额仍保留这一事实，不生成空货批。
    pub currencies:std::collections::BTreeSet<Good>,
    pub stock:Vec<Fact<Tap,i128>>,
    pub markets:Vec<Fact<Site,Tally>>,
    pub wants:Vec<(Good,i64)>,
    pub job:Option<Order>,
    pub orders:Vec<(Good,i64,Trace)>,
    pub stall:Vec<(Good,i64)>,
    pub goal:Option<(Site,usize)>,
    pub deals:Vec<Deal>,
    pub kin:Vec<Kin>,
    pub haggle:Vec<Bargain>,
    pub market:Option<Site>,
    pub buffer:Option<i64>,
}

impl Body{
    pub fn gravity(&self,index:usize)->usize{
        let row=&self.needs[index];
        let next=row.overflow.as_ref().and_then(|k|self.needs.iter().position(|m|&m.id==k));
        row.marks.iter().filter(|&&m|m<=row.severity).count()+next.map_or(0,|i|self.gravity(i))
    }

    pub fn takes(&self,n:usize)->i64{
        let row=&self.needs[n];
        let next=row.overflow.as_ref().and_then(|k|self.needs.iter().position(|m|&m.id==k));
        match next{
            Some(i) if row.store>0=>{
                let above=ratio(self.takes(i),self.needs[i].reserve,UNIT);
                row.severity+ratio(ratio(above,UNIT,row.reserve),UNIT,row.store)
            }
            _=>row.severity,
        }
    }
}
impl Actor{
    pub fn sweep(&mut self,p:&Parameters,now:i64){
        self.observations.retain(|o|Trace{minute:o.minute,repeats:o.encounters}.fresh(p,now));
        self.trials.retain(|e|e.seen.fresh(p,now));
        self.recall.stock.retain(|e|e.time.fresh(p,now));
        self.recall.markets.retain(|e|e.time.fresh(p,now));
        self.recall.kin.retain(|e|e.seen.fresh(p,now));
        self.recall.deals.retain(|e|now-e.minute<p.history&&now-e.minute<=p.stability);
        self.recall.haggle.clear();
        self.recall.stall.clear();
        self.recall.orders.retain(|(_,_,t)|t.fresh(p,now));
        for e in &mut self.trials{e.stuck=None;}
        if let Some(book)=self.memory.as_object_mut(){
            book.retain(|_,facts|{
                let Some(rows)=facts.as_object_mut() else{return false;};
                rows.retain(|_,f|{
                    let Some(got)=f["got"].as_i64() else{return false;};
                    let minute=if f["via"]=="told"{f["at"].as_i64().unwrap_or(got)}else{got};
                    Trace{minute,repeats:f["n"].as_u64().unwrap_or(0) as u32}.fresh(p,now)
                });
                !rows.is_empty()
            });
        }
    }
}

impl Game{
    // 与 observer.onHanded 同步。归户真正落账后，在场家人忘掉此处扑空，
    // 不刷新亲历时间、成败次数，也不强行更改已安排的醒点。
    pub fn handed(&mut self,c:&County,giver:&str,house:&str){
        let site=self.actors[giver].location;
        for id in &self.occupants[c.geo.name(site)]{
            if id==giver{continue;}
            let a=self.actors.get_mut(id).unwrap();
            if a.lost||!a.body.household.iter().any(|h|h==house){continue;}
            for t in &mut a.trials{
                if t.site==site&&t.stuck.is_some()&&t.seen.fresh(&c.parameters,self.minute){t.stuck=None;}
            }
        }
    }

    // 只在为特定需要到达目的地时修订亲历。已经忘掉的目的地不凭空重建记录。
    pub fn check_goal(&mut self,c:&County,id:&str){
        let index=self.actors.id(id);
        let a=&mut self.actors[index];
        let felt=|n:&crate::body::Need|n.severity>0&&n.feel.is_some_and(|f|f<=n.severity);
        for t in &mut a.trials{
            if t.stuck.is_some()&&!felt(&a.body.needs[t.need]){t.stuck=None;}
        }
        let Some((site,need))=a.recall.goal.take() else{return};
        if site!=a.location||!felt(&a.body.needs[need]){return;}
        a.trials.retain(|t|t.site!=site||t.seen.fresh(&c.parameters,self.minute));
        let previous=a.trials.iter().position(|t|t.site==site&&t.need==need);
        let view=self.local_goods(c,id);
        let supplies=c.products.supply.get(&view.body.species);
        let units=supplies.and_then(|rows|rows.get(need)).filter(|(key,_)|*key==view.body.needs[need].id);
        let one=|name:&str,good:Option<Good>|{
            if let Some(((_,values),g))=units.zip(good){return values[g.0]>0;}
            c.items.get(name).is_some_and(|it|it.supply[&view.body.species].get(&view.body.needs[need].id).is_some_and(|v|*v>0))
        };
        let success=view.lots.iter().any(|(_,l)|l.qty>0&&one(&l.resource,l.good))||
            view.here.iter().any(|s|s.available>0&&one(&s.row.product,c.products.id.get(&s.row.product).copied()));
        // 冻结版 writeTries 以地点为单位重温。同一份记忆里的其他需要保留原来的成败次数。
        let mut seen=self.actors[index].trials.iter().find(|t|t.site==site).map(|t|t.seen).unwrap_or(Trace{minute:self.minute,repeats:0});
        seen.revisit(&c.parameters,self.minute);
        // writeTries 写入这一地点的整份 knownSupplies。到家时自己带回的水也属于
        // homeKnown；以后即便用光，仍记得它能解渴。只有为之而来的需要增加尝试次数。
        let a=&self.actors[index];
        let mut learned=Vec::new();
        let familiar=a.familiar.binary_search(&site).is_ok();
        for (k,n) in a.body.needs.iter().enumerate(){
            if a.trials.iter().any(|t|t.site==site&&t.need==k){continue;}
            // 物种表里没有任何物品能补这一项时，遍历家中库存和取用点也不会生成记录。
            if supplies.and_then(|rows|rows.get(k)).is_some_and(|(id,values)|*id==n.id&&!values.iter().any(|&q|q>0)){continue;}
            let helps=|r:&str|c.items.get(r).is_some_and(|it|it.supply[&a.body.species].get(&n.id).is_some_and(|&q|q>0));
            let (stocked,home)=if a.home.as_ref()==Some(&a.site){
                view.home_supply(&c.items,&c.products,&c.parameters,site,k)
            }else{(false,None)};
            let tap=||c.geo.direct[site.0].iter().map(|&i|c.geo.source(i).1.product.as_str())
                .find(|r|familiar&&helps(r));
            if let Some(resource)=if stocked{home}else{tap()}{
                learned.push(crate::game::Experience{site,need:k,resource:resource.into(),seen,stuck:None,won:0,lost:0});
            }
        }
        if previous.is_none()&&!learned.iter().any(|t|t.need==need){return;}
        let a=&mut self.actors[index];
        a.trials.extend(learned);
        let trial=a.trials.iter_mut().find(|t|t.site==site&&t.need==need).unwrap();
        if success{trial.won+=1;trial.stuck=None;}
        else{trial.lost+=1;trial.stuck=Some(a.body.gravity(need));}
        for t in a.trials.iter_mut().filter(|t|t.site==site){t.seen=seen;}
    }

    // 当面沟通只投影家人自己知道的存货，不能查询放在别处的货堆。
    fn report(&self,c:&County,listener:Person,speaker:Person)->Kin{
        let b=&self.actors[speaker];
        let name=self.actors.name(speaker);
        let courses=b.reported(c,&self.actors[listener].body,self.minute);
        let mut medium=false;
        let mut carried:Vec<_>=self.ledger.held(name).filter(|(_,l)|l.spendable&&l.place.as_ref().is_none_or(|p|p==&b.site))
            .filter_map(|(_,l)|{
                let g=l.good?;
                medium|=l.place.is_none()&&l.qty>0&&c.products.medium[g.0];
                Some((g,l.qty))
            }).collect();
        for o in &b.observations{
            if o.site==b.location||!o.goods_seen.fresh(&c.parameters,self.minute){continue;}
            carried.extend(o.stored.iter().filter(|l|l.spendable).filter_map(|l|Some((*c.products.id.get(&l.resource)?,l.balance))));
        }
        let mut bids=vec![];
        let mut asks=vec![];
        for o in self.posted(speaker).filter(|o|o.expires>self.minute){
            bids.push((o.goods().want,o.want_qty));
            asks.push((o.goods().give,o.qty));
        }
        Kin{id:speaker,direct:true,seen:Trace{minute:self.minute,repeats:0},courses,medium,species:b.body.species.clone(),wants:b.recall.wants.clone(),
            carried,bids,asks,stall:b.recall.stall.clone()}
    }

    fn housemates(&self,me:Person)->Vec<Person>{
        let a=&self.actors[me];
        if a.home.as_ref()!=Some(&a.site)||a.body.household.is_empty(){return vec![];}
        self.family_here(me).filter(|&other|{
            let b=&self.actors[other];
            other!=me&&!b.lost&&b.home.as_ref()==Some(&a.site)
        }).collect()
    }

    pub fn household<'a>(&'a self,c:&County,id:&str)->Vec<std::borrow::Cow<'a,Kin>>{
        let me=self.actors.id(id);
        let present=self.housemates(me);
        let heard=self.actors[me].recall.kin.iter().filter(|r|!present.contains(&r.id)&&r.seen.fresh(&c.parameters,self.minute)&&
            self.actors[r.id].body.household.iter().any(|h|self.actors[me].body.household.contains(h)));
        let mut reports=Vec::with_capacity(self.actors[me].recall.kin.len()+present.len());
        reports.extend(heard.map(std::borrow::Cow::Borrowed));
        reports.extend(present.into_iter().map(|peer|std::borrow::Cow::Owned(self.report(c,me,peer))));
        reports
    }

    // 离家后只能凭分开时听到的自述。反复听到原话不延长记忆。
    pub fn meet(&mut self,c:&County,id:&str){
        let me=self.actors.id(id);
        for peer in self.housemates(me){
            for (listener,speaker) in [(me,peer),(peer,me)]{
                let next=self.report(c,listener,speaker);
                let reports=&mut self.actors[listener].recall.kin;
                if let Some(entry)=reports.iter_mut().find(|r|r.id==speaker){
                    if !entry.direct||!entry.seen.fresh(&c.parameters,self.minute)||entry.wants!=next.wants||entry.courses!=next.courses||entry.medium!=next.medium||
                        entry.carried!=next.carried||entry.bids!=next.bids||entry.asks!=next.asks||entry.stall!=next.stall{
                        *entry=next;
                    }
                }else{reports.push(next);}
            }
        }
    }
}

impl Recall{
    pub fn market_evidence(&self,p:&Parameters,at:i64)->(bool,bool){
        let Some(market)=self.market else{return (false,false)};
        if self.deals.iter().any(|d|d.site==market&&at-d.minute<p.history&&at-d.minute<=p.stability){return (true,true);}
        self.markets.iter().find(|m|m.key==market&&m.time.fresh(p,at))
            .map_or((false,false),|m|(!m.value.bids.is_empty(),!m.value.asks.is_empty()))
    }

    pub fn remembers_market(&self,p:&Parameters,at:i64)->bool{
        self.market_evidence(p,at)!=(false,false)
    }

    pub fn draw(&self,tap:Tap,p:&Parameters,at:i64)->Option<i128>{
        let k=self.stock.binary_search_by_key(&tap,|row|row.key).ok()?;
        let fact=&self.stock[k];
        fact.time.fresh(p,at).then_some(fact.value)
    }

}

impl Game{
    pub fn public_facts(&mut self,c:&County,id:&str,arrived:bool){
        let i=self.actors.id(id);
        let site=self.actors[i].location;
        let now=self.minute;
        let r=&mut self.actors[i].recall;
        for &tap in &c.geo.nearby[site.0]{
            let row=c.geo.source(tap).1;
            let qty=self.ledger.reserves[&row.unit][&row.stock];
            witness(&mut r.stock,tap,qty,now,&c.parameters,arrived);
        }
        if self.offers.is_empty()&&r.markets.is_empty(){return;}
        let mut tally=Tally::default();
        let sum=|rows:&mut Vec<(Good,i128)>,g:Good,n:i64|{
            match rows.binary_search_by_key(&g,|r|r.0){
                Ok(k)=>rows[k].1+=n as i128,
                Err(k)=>rows.insert(k,(g,n.into())),
            }
        };
        for o in self.standing(c,id,c.geo.name(site)){
            let pair=o.goods();
            if pair.gives_money{sum(&mut tally.bids,pair.want,o.want_qty);}
            if pair.wants_money{sum(&mut tally.asks,pair.give,o.qty);}
        }
        let r=&mut self.actors[i].recall;
        if tally==Tally::default()&&!r.markets.iter().any(|m|m.key==site&&m.value!=tally&&m.time.fresh(&c.parameters,now)){return;}
        witness(&mut r.markets,site,tally,now,&c.parameters,arrived);
    }

    fn tell(&mut self,c:&County,from:Person,to:Person){
        let now=self.minute;
        let a=&self.actors[from].recall;
        let b=&self.actors[to].recall;
        let updates=|key:Tap,time:Trace|now-time.minute<=c.parameters.stability&&
            b.stock.binary_search_by_key(&key,|f|f.key).map_or(true,|k|b.stock[k].time.minute<time.minute);
        let stock:Vec<_>=a.stock.iter().filter(|f|updates(f.key,f.time)).map(|f|(f.key,f.value,f.time.minute)).collect();
        let markets:Vec<_>=a.markets.iter().filter(|f|{
            if now-f.time.minute>c.parameters.stability{return false;}
            match b.markets.binary_search_by_key(&f.key,|r|r.key){
                Ok(k)=>b.markets[k].time.minute<f.time.minute&&(f.value!=Tally::default()||b.markets[k].value!=Tally::default()),
                Err(_)=>f.value!=Tally::default(),
            }
        }).cloned().collect();
        let b=&mut self.actors[to].recall;
        for (key,value,minute) in stock{
            let fact=Fact{key,value,time:Trace{minute,repeats:0}};
            match b.stock.binary_search_by_key(&key,|r|r.key){
                Ok(i)=>b.stock[i]=fact,Err(i)=>b.stock.insert(i,fact),
            }
        }
        for mut fact in markets{
            fact.time.repeats=0;
            match b.markets.binary_search_by_key(&fact.key,|r|r.key){
                Ok(i)=>b.markets[i]=fact,Err(i)=>b.markets.insert(i,fact),
            }
        }
    }

    pub fn exchange_news(&mut self,c:&County,x:&str,y:&str){
        let (a,b)=(self.actors.id(x),self.actors.id(y));
        self.tell(c,a,b);
        self.tell(c,b,a);
    }

    // TALK.kin 允许家中碰面时转述其他家人先前的自述。按原事发时刻比新旧，
    // 传话不延长有效期，也不向交易对象传递。只转述已有消息，不查外出者实况。
    fn relay_kin(&mut self,c:&County,from:Person,to:Person){
        let sender=&self.actors[from];
        let listener=&self.actors[to];
        let mut changes=Vec::new();
        for report in &sender.recall.kin{
            if report.id==to||self.minute-report.seen.minute>c.parameters.stability||
                listener.family.binary_search(&report.id).is_err(){continue;}
            let slot=listener.recall.kin.iter().position(|k|k.id==report.id);
            if slot.is_some_and(|k|listener.recall.kin[k].seen.minute>=report.seen.minute){continue;}
            let mut next=report.clone();
            next.seen.repeats=0;
            next.direct=false;
            next.courses=listener.body.needs.iter().map(|n|sender.body.needs.iter().position(|v|v.id==n.id)
                .map_or(Reported::default(),|i|report.courses[i])).collect();
            changes.push((slot,next));
        }
        let target=&mut self.actors[to].recall.kin;
        for (slot,next) in changes{
            if let Some(i)=slot{target[i]=next;}else{target.push(next);}
        }
    }

    pub fn welcome(&mut self,c:&County,id:&str){
        let a=self.actors.id(id);
        for b in self.housemates(a){
            self.tell(c,a,b);
            self.relay_kin(c,a,b);
            self.tell(c,b,a);
            self.relay_kin(c,b,a);
        }
    }
}
