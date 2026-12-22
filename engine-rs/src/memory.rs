use crate::{body::{Body,Table,UNIT,ratio},data::{County,Parameters},game::{Game,Actor},index::{Site,Person,Good,Tap}};
use serde::Serialize;

impl crate::view::SubjectiveView<'_>{
    // 求购、留用、碎裂记缺和补足销账都按同一个知情范围清点。
    pub(crate) fn inventory(&self,c:&County,kin:&[std::borrow::Cow<'_,Kin>],mut add:impl FnMut(Good,i128)){
        Self::count_inventory(c,self.minute,&self.lots,&self.recalled,&mut add);
        for k in kin{for &(g,q) in &k.carried{add(g,q);}}
    }

    pub(crate) fn count_inventory(c:&County,now:i64,lots:&[(&String,&crate::ledger::Lot)],
        recalled:&[(&str,&crate::game::Observation)],mut add:impl FnMut(Good,i128)){
        for (_,l) in lots{
            if let Some(g)=l.good{add(g,l.qty);}
        }
        for (_,o) in recalled{
            if o.goods_seen.fresh(&c.parameters,now){
                for l in o.stored.iter().filter(|l|l.spendable){
                    if let Some(&g)=c.products.id.get(&l.resource){add(g,l.balance);}
                }
            }
            for &(g,q) in &o.household{add(g,q);}
        }
    }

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
        c.growth.rates(self.body.profile,at,Some(self.settled),c.scale,|i,_,reserve,rates,_|{
            rows[i].values.reserve=reserve;
            if let Some((awake,asleep))=rates{rows[i].values.awake=awake;rows[i].asleep=asleep;}
        });
        let start=self.anchor.as_ref().map_or(self.settled,|(t,_)|*t);
        let asleep=self.activity().as_ref().is_some_and(|a|matches!(a.action,crate::game::Action::Sleep));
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

pub(crate) fn witness<'a,K:Copy+Ord,V:PartialEq>(book:&'a mut Vec<Fact<K,V>>,key:K,value:V,at:i64,p:&Parameters,arrived:bool)->(&'a mut Fact<K,V>,bool){
    let fresh=Trace{minute:at,repeats:0};
    let (index,changed)=match book.binary_search_by_key(&key,|row|row.key){
        Err(i)=>{book.insert(i,Fact{key,value,time:fresh});(i,true)},
        Ok(i)=>{
            let old=&mut book[i];
            let changed=old.value!=value||!old.time.fresh(p,at);
            let revisit=arrived&&old.time.minute!=at;
            if changed{
                old.value=value;
                old.time=fresh;
            }else if revisit{old.time.revisit(p,at);}
            (i,changed||revisit)
        }
    };
    (&mut book[index],changed)
}

#[derive(Clone,Default,Serialize,serde::Deserialize,PartialEq)]
pub struct Tally{pub bids:Vec<(Good,i128)>,pub asks:Vec<(Good,i128)>}

#[derive(Serialize,Default,serde::Deserialize)]
pub struct Recall{
    #[serde(default,skip_serializing_if="crate::game::Journal::empty")]
    pub(crate) serial:crate::game::Journal,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub(crate) people:Vec<Fact<Person,crate::game::Seen<Site>>>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub(crate) prices:Vec<Fact<crate::game::PriceKey,crate::game::Seen<(i64,i64)>>>,
    #[serde(default,skip_serializing_if="Table::is_empty")]
    pub(crate) terms:Table<crate::game::Stamp>,
    // knowsCoin 只需知道本人名下开过这种账户。零余额仍保留这一事实，不生成空货批。
    pub currencies:std::collections::BTreeSet<Good>,
    pub stock:Vec<Fact<Tap,i128>>,
    // 仅标记本人确实见空的取用点。数量和日期仍以 stock 为准。
    #[serde(default,skip_serializing_if="std::collections::BTreeSet::is_empty")]
    pub seen_empty:std::collections::BTreeSet<Tap>,
    pub markets:Vec<Fact<Site,Tally>>,
    pub wants:Vec<(Good,i64)>,
    pub job:Option<Order>,
    pub orders:Vec<(Good,i128,Trace)>,
    // orders 是总量。这里仅留其中本人可制作的公开现金单明细，不能再计入总量。
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub cash_orders:Vec<(Order,Trace)>,
    pub stall:Vec<(Good,i64)>,
    pub goal:Option<(Site,usize)>,
    pub deals:Vec<Deal>,
    pub kin:Vec<Kin>,
    pub haggle:Vec<Bargain>,
    pub market:Option<Site>,
    pub buffer:Option<i64>,
}

impl Recall{
    fn prune_stock(&mut self,p:&Parameters,now:i64){
        self.stock.retain(|e|e.time.fresh(p,now));
        self.seen_empty.retain(|k|self.stock.binary_search_by_key(k,|e|e.key).is_ok());
    }
    pub(crate) fn valid_empty(&self)->bool{
        self.seen_empty.iter().all(|key|self.stock.binary_search_by_key(key,|f|f.key).is_ok_and(|k|self.stock[k].value==0))
    }

    pub(crate) fn see_stock(&mut self,key:Tap,value:i128,now:i64,p:&Parameters,arrived:bool){
        // 首次目击不沿用听说的日期或重复次数。
        let first=value==0&&self.seen_empty.insert(key);
        if value!=0{self.seen_empty.remove(&key);}
        witness(&mut self.stock,key,value,now,p,arrived);
        if first{
            let i=self.stock.binary_search_by_key(&key,|f|f.key).unwrap();
            self.stock[i].time=Trace{minute:now,repeats:0};
        }
    }

    fn hear_stock(&mut self,key:Tap,value:i128,minute:i64){
        let fact=Fact{key,value,time:Trace{minute,repeats:0}};
        match self.stock.binary_search_by_key(&key,|r|r.key){
            Ok(i) if self.stock[i].time.minute>=minute=>return,
            Ok(i)=>self.stock[i]=fact,
            Err(i)=>self.stock.insert(i,fact),
        }
        self.seen_empty.remove(&key);
    }

    pub(crate) fn cash_valid(&self,c:&County,now:i64,seq:u64)->bool{
        self.cash_orders.iter().all(|(o,_)|self.orders.iter().any(|(g,_,_)|*g==o.want))&&
        self.orders.iter().all(|(g,n,_)|*n>=self.cash_orders.iter().filter(|(o,_)|o.want==*g).map(|(o,_)|i128::from(o.count)).sum())&&
        self.cash_orders.windows(2).all(|w|w[0].0.seq<w[1].0.seq)&&
        self.cash_orders.iter().all(|(o,t)|Some(o.site)==self.market&&o.seq>0&&o.seq<=seq&&
            t.repeats==0&&t.minute>=c.at&&t.minute<=now&&o.expires>t.minute&&o.expires<=crate::wire::MAX_SAFE&&
            c.products.medium.get(o.give.0)==Some(&true)&&c.products.made.get(o.want.0)==Some(&true)&&
            crate::trade::quantity(o.qty.into()).is_some()&&crate::trade::quantity(o.count.into()).is_some())
    }

    pub(crate) fn remaining_orders(&self,g:Good,total:i128,p:&Parameters,now:i64)->i128{
        total-self.cash_orders.iter().filter(|(o,t)|o.want==g&&(o.expires<=now||!t.fresh(p,now)))
            .map(|(o,_)|i128::from(o.count)).sum::<i128>()
    }

    pub(crate) fn prune_orders(&mut self,p:&Parameters,now:i64){
        self.cash_orders.retain(|(o,t)|{
            if o.expires>now&&t.fresh(p,now)&&self.orders.iter().any(|(g,_,at)|*g==o.want&&at.fresh(p,now)){return true;}
            if let Some((_,n,_))=self.orders.iter_mut().find(|(g,_,_)|*g==o.want){*n-=i128::from(o.count);}
            false
        });
        self.orders.retain(|(_,n,t)|*n>0&&t.fresh(p,now));
    }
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
        self.expire_memories(p,now);
        self.recall.haggle.clear();
        self.recall.stall.clear();
        for e in &mut self.trials{e.stuck=None;}
    }
    pub(crate) fn expire_memories(&mut self,p:&Parameters,now:i64){
        self.recall.people.retain(|f|f.time.fresh(p,now));
        self.recall.prices.retain(|f|f.time.fresh(p,now));
        self.observations.retain(|o|o.trace().fresh(p,now));
        self.trials.retain(|e|e.seen.fresh(p,now));
        self.recall.prune_stock(p,now);
        self.recall.markets.retain(|e|e.time.fresh(p,now));
        self.recall.kin.retain(|e|e.seen.fresh(p,now));
        self.recall.deals.retain(|e|now-e.minute<p.history&&now-e.minute<=p.stability);
        self.recall.prune_orders(p,now);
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
    // 当面沟通只投影家人自己知道的存货，不能查询放在别处的货堆。
    fn report_stock(&self,c:&County,speaker:Person,mut add:impl FnMut(Good,i128))->bool{
        let b=&self.actors()[speaker];
        let mut medium=false;
        for (_,l) in self.ledger().held(self.actors().name(speaker)).filter(|(_,l)|l.spendable&&l.place.as_ref().is_none_or(|p|p==b.site())){
            if let Some(g)=l.good{
                medium|=l.place.is_none()&&l.qty>0&&c.products.medium[g.0];
                add(g,l.qty);
            }
        }
        for o in &b.observations{
            if o.site==b.location()||!o.goods_seen.fresh(&c.parameters,self.minute){continue;}
            for l in o.stored.iter().filter(|l|l.spendable){
                if let Some(&g)=c.products.id.get(&l.resource){add(g,l.balance);}
            }
        }
        medium
    }

    fn report(&self,c:&County,listener:Person,speaker:Person)->Kin{
        let b=&self.actors()[speaker];
        let courses=b.reported(c,&self.actors()[listener].body,self.minute);
        let mut carried=Vec::new();
        let medium=self.report_stock(c,speaker,|g,q|carried.push((g,q)));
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
        let a=&self.actors()[me];
        if a.home.as_ref()!=Some(a.site())||a.body.household.is_empty(){return vec![];}
        self.family_here(me).filter(|&other|{
            let b=&self.actors()[other];
            other!=me&&!b.lost&&b.home.as_ref()==Some(a.site())
        }).collect()
    }

    fn heard_kin<'a,'b>(&'a self,c:&'b County,me:Person,present:&'b [Person])->impl Iterator<Item=&'a Kin>+use<'a,'b>{
        self.actors()[me].recall.kin.iter().filter(move |r|!present.contains(&r.id)&&r.seen.fresh(&c.parameters,self.minute)&&
            self.actors()[r.id].shares_household(&self.actors()[me]))
    }

    // 销缺只用清单。与当面和离家报告共享同一来源，不重算家人的身体、出价与求购。
    pub(crate) fn known_inventory(&self,c:&County,id:&str,mut add:impl FnMut(Good,i128)){
        let (lots,recalled)=self.known_stores(c,id);
        crate::view::SubjectiveView::count_inventory(c,self.minute,&lots,&recalled,&mut add);
        let me=self.actors().id(id);
        let present=self.housemates(me);
        for r in self.heard_kin(c,me,&present){for &(g,q) in &r.carried{add(g,q);}}
        for peer in present{self.report_stock(c,peer,&mut add);}
    }

    pub fn household<'a>(&'a self,c:&County,id:&str)->Vec<std::borrow::Cow<'a,Kin>>{
        let me=self.actors().id(id);
        let present=self.housemates(me);
        let heard=self.heard_kin(c,me,&present);
        let mut reports=Vec::with_capacity(self.actors()[me].recall.kin.len()+present.len());
        reports.extend(heard.map(std::borrow::Cow::Borrowed));
        reports.extend(present.into_iter().map(|peer|std::borrow::Cow::Owned(self.report(c,me,peer))));
        reports
    }

    // 离家后只能凭分开时听到的自述。反复听到原话不延长记忆。
    pub fn meet(&mut self,c:&County,id:&str){
        let me=self.actors().id(id);
        for peer in self.housemates(me){
            for (listener,speaker) in [(me,peer),(peer,me)]{
                let next=self.report(c,listener,speaker);
                let now=self.minute;
                let reports=&mut self.recall_at_mut(listener).kin;
                if let Some(entry)=reports.iter_mut().find(|r|r.id==speaker){
                    if !entry.direct||!entry.seen.fresh(&c.parameters,now)||entry.wants!=next.wants||entry.courses!=next.courses||entry.medium!=next.medium||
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
        let i=self.actors().id(id);
        let site=self.actors()[i].location();
        let now=self.minute;
        self.remember_stock(c,i,site,arrived);
        let personal=self.seats.contains(id)&&!self.actors()[i].away();
        if personal{self.observe_people(c,id);}
        if self.offers().is_empty()&&self.actors()[i].recall.markets.is_empty(){return;}
        let mut prices=std::collections::BTreeMap::new();
        let mut tally=Tally::default();
        let sum=|rows:&mut Vec<(Good,i128)>,g:Good,n:i64|{
            match rows.binary_search_by_key(&g,|r|r.0){
                Ok(k)=>rows[k].1+=n as i128,
                Err(k)=>rows.insert(k,(g,n.into())),
            }
        };
        for o in self.standing(c,id,c.geo.name(site)){
            let pair=o.goods();
            if personal&&pair.wants_money!=pair.gives_money{
                let (item,currency,quantity,amount)=if pair.gives_money{(pair.want,pair.give,o.want_qty,o.qty)}else{(pair.give,pair.want,o.qty,o.want_qty)};
                let key=(site,self.actors().id(&o.maker),item,currency,pair.gives_money);
                let latest=prices.entry(key).or_insert((o.seq,quantity,amount));
                if o.seq>latest.0{*latest=(o.seq,quantity,amount);}
            }
            if !pair.wants_money{sum(&mut tally.bids,pair.want,o.want_qty);}
            if !pair.gives_money{sum(&mut tally.asks,pair.give,o.qty);}
        }
        let r=self.recall_at_mut(i);
        if personal{r.observe_prices(c,prices,now,arrived);}
        if tally==Tally::default()&&!r.markets.iter().any(|m|m.key==site&&m.value!=tally&&m.time.fresh(&c.parameters,now)){return;}
        witness(&mut r.markets,site,tally,now,&c.parameters,arrived);
    }

    fn tell(&mut self,c:&County,from:Person,to:Person){
        let now=self.minute;
        let a=&self.actors()[from].recall;
        let b=&self.actors()[to].recall;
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
        let b=self.recall_at_mut(to);
        for (key,value,minute) in stock{
            b.hear_stock(key,value,minute);
        }
        for mut fact in markets{
            fact.time.repeats=0;
            match b.markets.binary_search_by_key(&fact.key,|r|r.key){
                Ok(i)=>b.markets[i]=fact,Err(i)=>b.markets.insert(i,fact),
            }
        }
    }

    // 仅当面提示已知公开招约所指的那一处。普通交谈仍走 tell 的整批见闻。
    pub(crate) fn report_empty(&mut self,c:&County,id:&str){
        let a=&self.actors()[id];
        if a.recall.seen_empty.is_empty()||a.away()||self.next_agreement().is_none(){return;}
        let mut reports=Vec::new();
        for r in self.known_agreements(id).filter(|r|r.status=="open"&&r.issuer!=id){
            let Some(point)=&r.deliver.source else{continue;};
            let b=&self.actors()[&r.issuer];
            if b.site()!=a.site()||b.away()||b.busy()||!b.able(c){continue;}
            for &tap in &c.geo.direct[c.geo.by_name[point].0]{
                if c.geo.source(tap).1.product!=r.deliver.resource||!a.recall.seen_empty.contains(&tap){continue;}
                let Ok(k)=a.recall.stock.binary_search_by_key(&tap,|f|f.key)else{continue;};
                let f=&a.recall.stock[k];
                if f.value==0&&f.time.fresh(&c.parameters,self.minute)&&self.minute-f.time.minute<=c.parameters.stability{
                    reports.push((self.actors().id(&r.issuer),tap,f.time.minute));
                }
            }
        }
        for (to,tap,when) in reports{self.recall_at_mut(to).hear_stock(tap,0,when);}
    }

    pub fn exchange_news(&mut self,c:&County,x:&str,y:&str){
        let (a,b)=(self.actors().id(x),self.actors().id(y));
        self.tell(c,a,b);
        self.tell(c,b,a);
    }

    // TALK.kin 允许家中碰面时转述其他家人先前的自述。按原事发时刻比新旧，
    // 传话不延长有效期，也不向交易对象传递。只转述已有消息，不查外出者实况。
    fn relay_kin(&mut self,c:&County,from:Person,to:Person){
        let sender=&self.actors()[from];
        let listener=&self.actors()[to];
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
        let target=&mut self.recall_at_mut(to).kin;
        for (slot,next) in changes{
            if let Some(i)=slot{target[i]=next;}else{target.push(next);}
        }
    }

    pub fn welcome(&mut self,c:&County,id:&str){
        let a=self.actors().id(id);
        for b in self.housemates(a){
            self.share_home_goods(a,b);
            self.tell(c,a,b);
            self.relay_kin(c,a,b);
            self.tell(c,b,a);
            self.relay_kin(c,b,a);
        }
    }
}

#[cfg(test)]
#[test]
fn witnessed_cash_is_part_of_the_total_until_expiry(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let site=c.geo.by_name.values().next().copied().unwrap();
    let give=Good(c.products.medium.iter().position(|x|*x).unwrap());
    let want=Good(c.products.made.iter().position(|x|*x).unwrap());
    let t=Trace{minute:c.at,repeats:0};
    let order=Order{seq:1,site,expires:c.at+2,give,qty:2,want,count:3};
    let mut r=Recall{market:Some(site),orders:vec![(want,4,t)],..Default::default()};
    let old=serde_json::to_value(&r).unwrap();
    assert!(old.get("cash_orders").is_none());
    let observer:Recall=serde_json::from_value(old).unwrap();
    r.cash_orders.push((order,t));
    assert!(r.cash_valid(&c,c.at,1));
    let mut saved:Recall=serde_json::from_slice(&serde_json::to_vec(&r).unwrap()).unwrap();
    assert!(saved.cash_orders==r.cash_orders&&observer.cash_orders.is_empty());
    assert_eq!(saved.remaining_orders(want,4,&c.parameters,c.at),4);
    saved.cash_orders.push((order,t));
    assert!(!saved.cash_valid(&c,c.at,1));
    saved.cash_orders.pop();
    for invalid in [Order{give:want,..order},Order{count:0,..order},Order{seq:2,..order},Order{expires:c.at,..order}]{
        saved.cash_orders[0].0=invalid;
        assert!(!saved.cash_valid(&c,c.at,1));
    }
    assert_eq!(r.remaining_orders(want,4,&c.parameters,c.at+2),1);
    r.prune_orders(&c.parameters,c.at+2);
    assert!(r.cash_orders.is_empty()&&r.orders[0].1==1);
}

#[test]
fn only_direct_empty_sightings_can_warn_a_present_issuer(){
    use crate::{day0::Day0,view::Selection};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (issuer,point,good)=c.residents.keys().find_map(|id|{
        if !g.actors()[id].able(&c){return None;}
        let (point,names)=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next()?;
        Some((id,point,names[0].clone()))
    }).unwrap();
    let tap=*c.geo.direct[c.geo.by_name[&point].0].iter().find(|&&k|c.geo.source(k).1.product==good).unwrap();
    let a=&g.actors()[issuer];
    let (place,pos)=(a.site().clone(),a.pos().clone());
    let witness=c.residents.keys().find(|id|g.actors()[*id].site()!=&place&&g.actors()[*id].able(&c)).unwrap();
    let mut offer=Selection::default();
    offer.targets.extend([("source".into(),point),("want".into(),good)]);
    offer.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    g.mutate_obligation(&c,issuer,"obligation.post",&offer).unwrap();
    let now=g.minute+1;
    g.minute=now;
    let p=&c.parameters;
    g.recall_mut(witness).see_stock(tap,0,now,p,false);
    g.report_empty(&c,witness);
    assert_ne!(g.actors()[issuer].recall.draw(tap,p,now),Some(0));
    g.land(&c,witness,place,pos,None);
    g.report_empty(&c,witness);
    let told=&g.actors()[issuer].recall;
    assert_eq!(told.draw(tap,p,now),Some(0));
    assert!(!told.seen_empty.contains(&tap));
    let mut saved=serde_json::to_value(&g.actors()[witness].recall).unwrap();
    let mut restored:Recall=serde_json::from_value(saved.clone()).unwrap();
    assert!(restored.valid_empty()&&restored.seen_empty.contains(&tap));
    saved.as_object_mut().unwrap().remove("seen_empty");
    let old:Recall=serde_json::from_value(saved).unwrap();
    assert!(old.seen_empty.is_empty());
    assert!(serde_json::to_value(&old).unwrap().get("seen_empty").is_none());
    restored.hear_stock(tap,0,now+1);
    assert!(!restored.seen_empty.contains(&tap));
    restored.see_stock(tap,1,now+2,p,true);
    restored.hear_stock(tap,0,now);
    assert_eq!(restored.draw(tap,p,now+2),Some(1));
    restored.seen_empty.insert(tap);
    assert!(!restored.valid_empty());
    restored.stock.clear();
    assert!(!restored.valid_empty());
    restored.see_stock(tap,0,now+3,p,true);
    restored.prune_stock(p,now+4+p.stability);
    assert!(restored.seen_empty.is_empty()&&restored.stock.is_empty());
}
