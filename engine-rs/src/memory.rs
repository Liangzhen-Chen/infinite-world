use crate::{body::{Body,Table,UNIT,ratio},data::{County,Parameters},game::{Game,Actor},index::{Site,Person,Good,Tap,Whom}};
use serde::Serialize;
use std::borrow::Cow;
use std::collections::BTreeMap;

impl crate::view::SubjectiveView<'_>{
    // 求购、留用、碎裂记缺和补足销账都按同一个知情范围清点。
    pub(crate) fn inventory(&self,c:&County,kin:&[std::borrow::Cow<'_,Kin>],mut add:impl FnMut(Good,i128)){
        Self::count_inventory(c,self.minute,&self.lots,&self.recalled,&self.body,kin,&mut add);
        for k in kin{for &(g,q) in &k.carried{add(g,q);}}
    }

    pub(crate) fn count_inventory(c:&County,now:i64,lots:&[(&String,&crate::ledger::Lot)],
        recalled:&[(&str,&crate::game::Observation)],body:&Body,kin:&[Cow<'_,Kin>],mut add:impl FnMut(Good,i128)){
        for (_,l) in lots{
            if let Some(g)=l.good{add(g,l.qty);}
        }
        for (_,o) in recalled{
            if o.goods_seen.fresh(&c.parameters,now){
                for l in o.stored.iter().filter(|l|l.spendable){
                    if let Some(g)=l.good.or_else(||c.products.id.get(&l.resource).copied()){add(g,l.balance);}
                }
            }
            Self::pantry_left(c,now,o,body,kin,&mut add);
        }
    }

    // 离家后家人照常吃用。记得的家仓按上次亲见至今的时长扣掉他们的日耗，扣完为止，只扣吃完的整件。
    // 一件货能补几种需要时，按剩得最多的那种算。补不了任何需要的货原样记着。
    pub(crate) fn pantry_left(c:&County,now:i64,o:&crate::game::Observation,body:&Body,kin:&[Cow<'_,Kin>],mut add:impl FnMut(Good,i128)){
        if o.household.is_empty(){return;}
        let mut unmerged;
        let rows=if o.merged_household.is_empty(){
            unmerged=o.household.clone();merge(&mut unmerged);&unmerged
        }else{&o.merged_household};
        let table=c.products.supply.get(&body.species).map_or(&[][..],Vec::as_slice);
        let mut small=[(0usize,0i128,0i128);8];
        let mut large=Vec::new();
        let mut count=0;
        for (i,n) in body.needs.iter().enumerate(){
            let Some((index,(_,units)))=table.iter().enumerate().find(|(_, (id,_))|*id==n.id) else{continue;};
            // 家仓里没有补得了这一项的货，就不必合计家人的日耗。
            if !rows.iter().any(|(g,_)|units[g.0]>0){continue;}
            let daily=kin.iter().map(|k|i128::from(k.courses[i].daily())).sum::<i128>();
            if daily<=0{continue;}
            let held=rows.iter().map(|&(g,q)|i128::from(units[g.0])*q).sum::<i128>();
            let used=(index,held,held.min(daily*i128::from(now-o.minute)/i128::from(c.day)));
            if body.needs.len()<=small.len(){small[count]=used;}else{large.push(used);}
            count+=1;
        }
        let used=if body.needs.len()<=small.len(){&small[..count]}else{large.as_slice()};
        for &(g,q) in rows{
            let gone=used.iter().filter(|(index,..)|table[*index].1[g.0]>0).map(|&(_,held,eaten)|if held>0{q*eaten/held}else{0}).min();
            add(g,q-gone.unwrap_or(0));
        }
    }

    // knownSupplies 先按地点展开 tapsKnown，再用非空 homeKnown 整处覆盖。
    // 有针对某需要的亲身尝试时，调用者仍优先读该条记录。
    pub(crate) fn home_supply<'a>(&'a self,items:&crate::index::Roster<crate::data::Item>,
        products:&'a crate::index::Products,p:&Parameters,site:Site,need:usize)->(bool,Option<&'a str>){
        let held=self.lots.iter().map(|(_,l)|(l.resource.as_str(),l.good));
        let stored=self.recalled.iter().filter(|(_,o)|o.goods_seen.fresh(p,self.minute))
            .flat_map(|(_,o)|o.stored.iter().filter(|l|l.spendable).map(|l|(l.resource.as_str(),l.good.or_else(||products.id.get(&l.resource).copied()))));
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

// 同一种货的几批合成一行，按货种编号升序。
pub(crate) fn merge(rows:&mut Vec<(Good,i128)>){
    rows.sort_unstable_by_key(|(g,_)|*g);
    rows.dedup_by(|b,a|{
        if b.0!=a.0{return false;}
        a.1+=b.1;
        true
    });
}

#[derive(Serialize,Clone,Copy,Default,serde::Deserialize,PartialEq)]
pub struct Trace{pub minute:i64,pub repeats:u32}
impl Trace{
    pub fn fresh(&self,p:&Parameters,now:i64)->bool{
        let Some(age)=now.checked_sub(self.minute).filter(|age|*age>=0) else{return false};
        let mut span=p.stability;
        for _ in 0..self.repeats{
            if span>=age{return true;}
            let next=i128::from(span)*i128::from(p.reinforce)/i128::from(UNIT);
            if next==i128::from(span){return false;}
            let Ok(next)=i64::try_from(next) else{return true};
            span=next;
        }
        age<=span
    }
    pub fn revisit(&mut self,p:&Parameters,now:i64){
        if now<=self.minute{return;}
        self.repeats=if self.fresh(p,now){self.repeats.saturating_add(1)}else{0};
        self.minute=now;
    }
    fn relayed(self,p:&Parameters,now:i64)->Option<Self>{
        let time=Self{minute:self.minute,repeats:0};
        time.fresh(p,now).then_some(time)
    }
}

#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Deal{
    pub site:Site,pub minute:i64,pub sold:bool,pub item:String,pub pieces:i64,pub currency:String,pub amount:i64
}
impl Deal{
    pub fn fresh(&self,p:&Parameters,now:i64)->bool{
        let age=now-self.minute;
        age<p.history&&age<=p.stability
    }
}
#[derive(Clone,Copy,Default,Serialize,serde::Deserialize,PartialEq)]
pub struct Reported{
    pub severity:i64,pub reserve:i64,pub awake:i64,pub felt:bool,
}
impl Reported{
    // 每日耗量，单位与物品表的补给量相同，不随谁来听而变。
    pub(crate) fn daily(&self)->i64{ratio(self.awake,self.reserve,UNIT)}
}

#[derive(Clone,Copy)]
struct Current<'a>{row:&'a crate::body::Need,values:Reported,asleep:i64}
impl crate::body::Course for Current<'_>{
    fn row(&self)->&crate::body::Need{self.row}
    fn levels(&self)->(i64,i64,i64,i64){(self.values.severity,self.values.reserve,self.values.awake,self.asleep)}
    fn set(&mut self,s:i64){self.values.severity=s;}
}
impl Actor{
    fn reported(&self,c:&County,listener:&Body,at:i64)->Vec<Reported>{
        let mut small=self.body.needs.first().map(|row|[Current{row,values:Reported::default(),asleep:0};8]);
        let mut large;
        let build=|i:usize|{let row=&self.body.needs[i];Current{
            row,asleep:row.asleep,values:Reported{severity:self.anchor.as_ref().map_or(row.severity,|(_,s)|s[i]),
                reserve:row.reserve,awake:row.awake,felt:false}
        }};
        let n=self.body.needs.len();
        let rows=if n<=8{
            let rows=small.as_mut().map_or(&mut [][..],|rows|&mut rows[..n]);
            for (i,row) in rows.iter_mut().enumerate(){*row=build(i);}
            rows
        }else{large=(0..n).map(build).collect::<Vec<_>>();large.as_mut_slice()};
        c.growth.rates(self.body.profile,at,Some(self.settled),c.scale,|i,_,reserve,rates,_|{
            rows[i].values.reserve=reserve;
            if let Some((awake,asleep))=rates{rows[i].values.awake=awake;rows[i].asleep=asleep;}
        });
        let start=self.anchor.as_ref().map_or(self.settled,|(t,_)|*t);
        let asleep=self.activity().as_ref().is_some_and(|a|matches!(a.action,crate::game::Action::Sleep));
        crate::body::settle_needs(rows,at-start,c.day,asleep);
        listener.needs.iter().enumerate().map(|(i,n)|{
            let Some(r)=rows.get(i).filter(|r|r.row.id==n.id).or_else(||rows.iter().find(|r|r.row.id==n.id)) else{return Reported::default()};
            let mut v=r.values;
            v.felt=v.severity>0&&v.severity>=r.row.feel.unwrap_or(0);
            v
        }).collect()
    }
}

#[derive(Clone,PartialEq,Serialize,serde::Deserialize)]
pub struct Kin{
    pub direct:bool,
    pub carried:Vec<(Good,i128)>,
    pub bids:Vec<(Good,i64)>,
    pub asks:Vec<(Good,i64)>,
    pub stall:Vec<(Good,i64)>,
    pub wants:Vec<(Good,i64)>,
    pub id:Person,pub seen:Trace,pub courses:Vec<Reported>,pub medium:bool,pub species:String,
}
impl Kin{
    // 只留是谁、属何物种、每日耗多少，近况连同听到的时刻一并清空。再做一次结果不变。
    pub(crate) fn faded(&self)->Self{
        Self{id:self.id,species:self.species.clone(),
            courses:self.courses.iter().map(|r|Reported{awake:r.awake,reserve:r.reserve,..Default::default()}).collect(),
            direct:false,seen:Trace::default(),medium:false,carried:vec![],bids:vec![],asks:vec![],stall:vec![],wants:vec![]}
    }
    // 近况过期而尚未清扫的，读起来与清扫后一样。
    fn recalled(&self,p:&Parameters,now:i64)->Cow<'_,Self>{
        if self.seen.fresh(p,now){Cow::Borrowed(self)}else{Cow::Owned(self.faded())}
    }
}
// 近况已经过期的家人。按人物编号升序，与 Recall::kin 不重人，只由本模块增减。
#[derive(Clone,Default,Serialize,serde::Deserialize)]
#[serde(transparent)]
pub(crate) struct Relatives(Vec<Kin>);
impl Relatives{
    pub(crate) fn rows(&self)->&[Kin]{&self.0}
    fn is_empty(&self)->bool{self.0.is_empty()}
    fn keep(&mut self,k:&Kin){
        match self.0.binary_search_by_key(&k.id,|r|r.id){
            Ok(i)=>self.0[i]=k.faded(),
            Err(i)=>self.0.insert(i,k.faded()),
        }
    }
    // 又有了此人的近况。
    fn release(&mut self,id:Person){
        if let Ok(i)=self.0.binary_search_by_key(&id,|r|r.id){self.0.remove(i);}
    }
}
#[derive(Clone,Serialize,serde::Deserialize)]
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

// 现有快照按键只留一个值。转述另附收到的来路，不重存时间、内容和私账。
// 本人亲见时没有这条附注。不可辨的说者不写人物编号。
#[derive(Clone,Copy,Serialize,serde::Deserialize,PartialEq,Eq,Debug)]
struct Hop{speaker:Option<Person>,received:i64}
type Routes<K>=BTreeMap<K,Box<[Hop]>>;
type Departures<K>=BTreeMap<K,i64>;
#[derive(Clone,Default,Serialize,serde::Deserialize)]
pub(crate) struct Origins{
    stock:Routes<Tap>,
    markets:Routes<Site>,
    #[serde(default,skip_serializing_if="BTreeMap::is_empty")]
    left_stock:Departures<Tap>,
    #[serde(default,skip_serializing_if="BTreeMap::is_empty")]
    left_markets:Departures<Site>,
}
impl Origins{
    fn empty(&self)->bool{
        self.stock.is_empty()&&self.markets.is_empty()&&self.left_stock.is_empty()&&self.left_markets.is_empty()
    }
}

type Report<K,V>=(Fact<K,V>,Box<[Hop]>);
impl<K:Copy+Ord,V:Clone+PartialEq> Fact<K,V>{
    // 比较的是同一个快照。只有时刻、内容都相同才比较路径，不能从同一分钟
    // 不同的数量倒推有人说谎。没有可核实的独立样本时，各跳同用对称先验，
    // 因而较短路径的权重大。既有亲见和相同路径都不重记。
    fn relay(&self,paths:&Routes<K>,known:&[Self],heard:&Routes<K>,hop:Hop,to:Person,p:&Parameters)
        ->Option<Report<K,V>>{
        let time=self.time.relayed(p,hop.received)?;
        let path=paths.get(&self.key).map_or(&[][..],|v|v.as_ref());
        if path.iter().any(|h|h.speaker==Some(to)||h.received>hop.received){return None;}
        if let Ok(k)=known.binary_search_by_key(&self.key,|f|f.key){
            let old=&known[k];
            if old.value==self.value&&!heard.contains_key(&self.key)&&old.time.fresh(p,hop.received){return None;}
            if old.time.minute>time.minute{return None;}
            if old.time.minute==time.minute&&
                (old.value!=self.value||heard.get(&self.key).is_none_or(|r|r.len()<=path.len()+1)){return None;}
        }
        let chain=path.iter().copied().chain([hop]).collect();
        Some((Self{key:self.key,value:self.value.clone(),time},chain))
    }

    fn receive((fact,path):Report<K,V>,book:&mut Vec<Self>,paths:&mut Routes<K>,left:&mut Departures<K>){
        left.remove(&fact.key);
        paths.insert(fact.key,path);
        match book.binary_search_by_key(&fact.key,|r|r.key){
            Ok(i)=>book[i]=fact,Err(i)=>book.insert(i,fact),
        }
    }

    // 听说后第一次亲见看原事分钟。已经亲见过的只认实际离场，不能拿上次记录的年龄猜。
    fn firsthand(book:&mut Vec<Self>,paths:&mut Routes<K>,left:&mut Departures<K>,key:K,value:V,now:i64,p:&Parameters){
        let returned=left.remove(&key).is_some_and(|at|at<now);
        let heard=paths.remove(&key).is_some();
        witness(book,key,value,now,p,heard||returned);
    }

    fn clear_lapsed(book:&mut Vec<Self>,paths:&mut Routes<K>,left:&mut Departures<K>,p:&Parameters,now:i64){
        book.retain(|f|{
            if f.time.fresh(p,now){return true;}
            paths.remove(&f.key);
            left.remove(&f.key);
            false
        });
    }

    // 一格的附注只能随正文存在。传闻的每一跳都在原事之后，允许同分钟接续。
    fn sound(book:&[Self],paths:&Routes<K>,left:&Departures<K>,who:Person,count:usize,start:i64,now:i64)->bool{
        if book.windows(2).any(|w|w[0].key>=w[1].key)||book.iter().any(|f|!(start..=now).contains(&f.time.minute)){return false;}
        let trace=|key:&K|book.binary_search_by_key(key,|f|f.key).ok().map(|i|book[i].time);
        left.iter().all(|(key,at)|trace(key).is_some_and(|t|(t.minute..=now).contains(at)))&&
        paths.iter().all(|(key,path)|{
            let Some(t)=trace(key) else{return false};
            if t.repeats!=0||path.is_empty(){return false;}
            let mut last=t.minute;
            let mut speakers=std::collections::BTreeSet::new();
            path.iter().all(|h|{
                if !(last..=now).contains(&h.received)||h.speaker.is_some_and(|i|i==who||i.0>=count||!speakers.insert(i)){return false;}
                last=h.received;
                true
            })&&left.get(key).is_none_or(|at|*at>=last)
        })
    }
}

pub(crate) fn witness<'a,K:Copy+Ord,V:PartialEq>(book:&'a mut Vec<Fact<K,V>>,key:K,value:V,at:i64,p:&Parameters,arrived:bool)->(&'a mut Fact<K,V>,bool){
    let fresh=Trace{minute:at,repeats:0};
    let (index,changed)=match book.binary_search_by_key(&key,|row|row.key){
        Err(i)=>{book.insert(i,Fact{key,value,time:fresh});(i,true)},
        Ok(i)=>{
            let old=&mut book[i];
            let changed=old.value!=value||!old.time.fresh(p,at);
            let revisit=arrived&&old.time.minute<at;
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

#[derive(Clone,Serialize,Default,serde::Deserialize)]
pub struct Recall{
    #[serde(default,skip_serializing_if="Origins::empty")]
    pub(crate) origins:Origins,
    #[serde(default,skip_serializing_if="crate::game::Journal::empty")]
    pub(crate) serial:crate::game::Journal,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub(crate) people:Vec<Fact<Person,crate::game::Seen<Site>>>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub(crate) prices:Vec<Fact<crate::game::PriceKey,crate::game::Seen<(i64,i64)>>>,
    #[serde(default,skip_serializing_if="Table::is_empty")]
    pub(crate) terms:Table<crate::game::Stamp>,
    // 人在外时凭以行事的约定条款，离开约所在的簇时带上，回去即弃。承约人的一份也是采集凭据。
    #[serde(default,skip_serializing_if="Table::is_empty")]
    pub(crate) contracts:Table<crate::game::Agreement>,
    // knowsCoin 只需知道本人名下开过这种账户。零余额仍保留这一事实，不生成空货批。
    pub currencies:std::collections::BTreeSet<Good>,
    pub stock:Vec<Fact<Tap,i128>>,
    pub markets:Vec<Fact<Site,Tally>>,
    pub wants:Vec<(Good,i64)>,
    pub job:Option<Order>,
    pub orders:Vec<(Good,i128,Trace)>,
    pub stall:Vec<(Good,i64)>,
    pub goal:Option<(Site,usize)>,
    pub deals:Vec<Deal>,
    pub kin:Vec<Kin>,
    #[serde(default,skip_serializing_if="Relatives::is_empty")]
    pub(crate) relatives:Relatives,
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
        self.expire_memories(p,now);
        self.recall.haggle.clear();
        self.recall.stall.clear();
        for e in &mut self.trials{e.stuck=None;}
    }
    pub(crate) fn expire_memories(&mut self,p:&Parameters,now:i64){
        self.forget_lapsed(p,now);
        self.recall.prices.retain(|f|f.time.fresh(p,now));
        self.observations.retain(|o|o.trace().fresh(p,now));
        let Recall{markets,origins,..}=&mut self.recall;
        Fact::clear_lapsed(markets,&mut origins.markets,&mut origins.left_markets,p,now);
    }
    // 存盘也用它剔除过期项，写出的档与何时清扫无关。
    // 上面三类暂不在内，存盘照写过期行（A-94 第 2、3 条）：过期的行情、见闻和报价还会影响下一次记忆怎么写，
    // 行情的来路和离场分钟与正文同存同清。
    pub(crate) fn forget_lapsed(&mut self,p:&Parameters,now:i64){
        self.recall.people.retain(|f|f.time.fresh(p,now));
        self.trials.retain(|e|e.seen.fresh(p,now));
        let Recall{stock,origins,..}=&mut self.recall;
        Fact::clear_lapsed(stock,&mut origins.stock,&mut origins.left_stock,p,now);
        // 忘的是近况，不是家里有谁、每天吃多少。
        let Recall{kin,relatives,..}=&mut self.recall;
        kin.retain(|e|{
            let fresh=e.seen.fresh(p,now);
            if !fresh{relatives.keep(e);}
            fresh
        });
        self.recall.deals.retain(|e|e.fresh(p,now));
        self.recall.orders.retain(|(_,_,t)|t.fresh(p,now));
    }
}

impl Game{
    // 当面沟通只投影家人自己知道的存货，不能查询放在别处的货堆。
    fn report_stock(&self,c:&County,speaker:Person,mut add:impl FnMut(Good,i128))->bool{
        let b=&self.actors()[speaker];
        let mut medium=false;
        for (_,l) in self.ledger().within(self.actors().name(speaker),b.site()).filter(|(_,l)|l.spendable){
            if let Some(g)=l.good{
                medium|=l.place.is_none()&&l.qty>0&&c.products.medium[g.0];
                add(g,l.qty);
            }
        }
        for o in &b.observations{
            if o.site==b.location()||!o.goods_seen.fresh(&c.parameters,self.minute){continue;}
            for l in o.stored.iter().filter(|l|l.spendable){
                if let Some(g)=l.good.or_else(||c.products.id.get(&l.resource).copied()){add(g,l.balance);}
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

    fn heard_kin<'a,'b>(&'a self,c:&'b County,me:Person,present:&'b [Person])->impl Iterator<Item=Cow<'a,Kin>>+use<'a,'b>{
        let r=&self.actors()[me].recall;
        r.kin.iter().map(move |k|k.recalled(&c.parameters,self.minute)).chain(r.relatives.rows().iter().map(Cow::Borrowed))
            .filter(move |r|!present.contains(&r.id)&&
            self.actors().share_house(r.id,me))
    }

    // 销缺只用清单。与当面和离家报告共享同一来源，不重算家人的身体、出价与求购。
    pub(crate) fn known_inventory(&self,c:&County,id:&str,mut add:impl FnMut(Good,i128)){
        let (lots,recalled)=self.known_stores(c,id);
        let me=self.actors().id(id);
        let present=self.housemates(me);
        // 有家人在眼前时本人就在家，家仓是亲见的，不靠记忆折减。
        let kin:Vec<_>=self.heard_kin(c,me,&present).collect();
        crate::view::SubjectiveView::count_inventory(c,self.minute,&lots,&recalled,&self.actors()[me].body,&kin,&mut add);
        for r in &kin{for &(g,q) in &r.carried{add(g,q);}}
        for peer in present{self.report_stock(c,peer,&mut add);}
    }

    // 不在眼前的家人按人物编号排，先后与近况何时清扫无关。
    pub fn household<'a>(&'a self,c:&County,id:impl Whom)->Vec<Cow<'a,Kin>>{
        let id=id.whom(self.actors());
        let me=id.i();
        let present=self.housemates(me);
        let r=&self.actors()[me].recall;
        let mut reports=Vec::with_capacity(r.kin.len()+r.relatives.rows().len()+present.len());
        reports.extend(self.heard_kin(c,me,&present));
        reports.sort_unstable_by_key(|k|k.id);
        reports.extend(present.into_iter().map(|peer|Cow::Owned(self.report(c,me,peer))));
        reports
    }

    // 离家后只能凭分开时听到的自述。反复听到原话不延长记忆。
    pub fn meet(&mut self,c:&County,id:impl Whom){
        let id=id.whom(self.actors());
        let me=id.i();
        for peer in self.housemates(me){
            for (listener,speaker) in [(me,peer),(peer,me)]{
                let next=self.report(c,listener,speaker);
                let now=self.minute;
                let Recall{kin:reports,relatives,..}=self.recall_at_mut(listener);
                relatives.release(speaker);
                // 按人物编号排列，与存档同序，读档前后读到的次序一致。
                match reports.binary_search_by_key(&speaker,|r|r.id){
                    Ok(k)=>{
                        let entry=&mut reports[k];
                        if !entry.direct||!entry.seen.fresh(&c.parameters,now)||entry.wants!=next.wants||entry.courses!=next.courses||entry.medium!=next.medium||
                            entry.carried!=next.carried||entry.bids!=next.bids||entry.asks!=next.asks||entry.stall!=next.stall{
                            *entry=next;
                        }
                    }
                    Err(k)=>reports.insert(k,next),
                }
            }
        }
    }
}

impl Recall{
    pub(crate) fn public_memory_valid(&self,c:&County,who:Person,count:usize,now:i64)->bool{
        let o=&self.origins;
        Fact::sound(&self.stock,&o.stock,&o.left_stock,who,count,c.at,now)&&
        self.stock.iter().all(|f|f.key.0<c.geo.sources.len()&&f.value>=0)&&
        Fact::sound(&self.markets,&o.markets,&o.left_markets,who,count,c.at,now)&&
        self.markets.iter().all(|f|f.key.0<c.geo.names.len()&&
            [&f.value.bids,&f.value.asks].into_iter().all(|rows|
                rows.windows(2).all(|w|w[0].0<w[1].0)&&rows.iter().all(|(g,q)|g.0<c.products.names.len()&&*q>0)))
    }

    // 只在真实换地和出入境时调用。相邻地点共同可见的取用点没有离开视野。
    pub(crate) fn relocate(&mut self,c:&County,from:Option<Site>,to:Option<Site>,now:i64){
        if from==to{return;}
        let old=from.map_or(&[][..],|s|c.geo.nearby[s.0].as_slice());
        let new=to.map_or(&[][..],|s|c.geo.nearby[s.0].as_slice());
        let o=&mut self.origins;
        for &key in old{
            if !new.contains(&key)&&self.stock.binary_search_by_key(&key,|f|f.key).is_ok(){
                o.left_stock.insert(key,now);
            }
        }
        if let Some(site)=from.filter(|s|self.markets.binary_search_by_key(s,|f|f.key).is_ok()){
            o.left_markets.insert(site,now);
        }
        // 例行行程落位未必立即观察。同刻已回到视野，晚些时候再看也不能误作跨分钟。
        for key in new{
            if o.left_stock.get(key)==Some(&now){o.left_stock.remove(key);}
        }
        if let Some(site)=to.filter(|s|o.left_markets.get(s)==Some(&now)){o.left_markets.remove(&site);}
    }

    pub(crate) fn see_stock(&mut self,key:Tap,qty:i128,now:i64,p:&Parameters){
        Fact::firsthand(&mut self.stock,&mut self.origins.stock,&mut self.origins.left_stock,key,qty,now,p);
    }

    fn market_at(&self,site:Site,p:&Parameters,at:i64)->Option<&Tally>{
        let k=self.markets.binary_search_by_key(&site,|f|f.key).ok()?;
        let fact=&self.markets[k];
        fact.time.fresh(p,at).then_some(&fact.value)
    }

    fn remembers_offers(&self,site:Site,p:&Parameters,at:i64)->bool{
        self.market_at(site,p,at).is_some_and(|t|!t.bids.is_empty()||!t.asks.is_empty())
    }

    pub fn market_evidence(&self,p:&Parameters,at:i64)->(bool,bool){
        let Some(market)=self.market else{return (false,false)};
        if self.deals.iter().any(|d|d.site==market&&d.fresh(p,at)){return (true,true);}
        self.market_at(market,p,at).map_or((false,false),|t|(!t.bids.is_empty(),!t.asks.is_empty()))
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

// 只暂存听者会收下的条目。交谈的所有方向都读完以后才落入个人记忆。
#[derive(Default)]
struct News{
    stock:Vec<Report<Tap,i128>>,
    markets:Vec<Report<Site,Tally>>,
    kin:Vec<Kin>,
}
impl News{
    fn receive(self,r:&mut Recall){
        for row in self.stock{Fact::receive(row,&mut r.stock,&mut r.origins.stock,&mut r.origins.left_stock);}
        for row in self.markets{Fact::receive(row,&mut r.markets,&mut r.origins.markets,&mut r.origins.left_markets);}
        for next in self.kin{
            r.relatives.release(next.id);
            match r.kin.binary_search_by_key(&next.id,|k|k.id){Ok(i)=>r.kin[i]=next,Err(i)=>r.kin.insert(i,next)}
        }
    }

    // 多位家人谈到同一格，先取最新原事。同一原事保留较短的路径。
    fn combine(&mut self,mut other:Self){
        self.stock.append(&mut other.stock);
        self.markets.append(&mut other.markets);
        self.kin.append(&mut other.kin);
    }
    fn resolve(&mut self){
        use std::cmp::Reverse;
        fn newest<K:Copy+Ord,V:PartialEq>(rows:&mut Vec<Report<K,V>>){
            rows.sort_by_key(|(f,_)|(f.key,Reverse(f.time.minute)));
            rows.dedup_by(|(next,path),(kept,route)|{
                if next.key!=kept.key{return false;}
                if next.time.minute==kept.time.minute&&next.value==kept.value&&path.len()<route.len(){
                    std::mem::swap(path,route);
                }
                true
            });
        }
        newest(&mut self.stock);
        newest(&mut self.markets);
        self.kin.sort_by_key(|k|(k.id,Reverse(k.seen.minute)));
        self.kin.dedup_by_key(|k|k.id);
    }
}

impl Game{
    pub fn public_facts(&mut self,c:&County,id:impl Whom,arrived:bool){
        let id=id.whom(self.actors());
        let personal=self.seats.contains(id.name())&&!self.actors()[id].away();
        self.observe_public(c,id,arrived,personal);
    }

    fn observe_public(&mut self,c:&County,id:crate::index::Who<'_>,arrived:bool,personal:bool){
        let i=id.i();
        let site=self.actors()[i].location();
        let now=self.minute;
        self.remember_stock(c,i,site);
        if personal{self.observe_people(c,&id);}
        if !personal&&!self.has_local_offers(site)&&!self.actors()[i].recall.remembers_offers(site,&c.parameters,now){return;}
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
        if tally==Tally::default()&&!r.remembers_offers(site,&c.parameters,now){return;}
        Fact::firsthand(&mut r.markets,&mut r.origins.markets,&mut r.origins.left_markets,site,tally,now,&c.parameters);
    }

    fn before_talking(&mut self,c:&County,people:&[Person]){
        let names=self.names().clone();
        for &i in people{
            let a=&self.actors()[i];
            if !a.away()&&!self.actors().is_afloat(i)&&a.able(c){
                self.observe_public(c,crate::index::Who::of(&names,i),false,false);
            }
        }
    }

    fn news(&self,c:&County,from:Person,to:Person)->News{
        let now=self.minute;
        let a=&self.actors()[from].recall;
        let b=&self.actors()[to].recall;
        let listener=&self.actors()[to];
        let recognized=!listener.away()&&self.actors()[from].visible_at(listener.site());
        let hop=Hop{speaker:recognized.then_some(from),received:now};
        let stock:Vec<_>=a.stock.iter().filter_map(|f|
            f.relay(&a.origins.stock,&b.stock,&b.origins.stock,hop,to,&c.parameters)).collect();
        let markets:Vec<_>=a.markets.iter().filter_map(|f|{
            if f.value==Tally::default()&&!b.remembers_offers(f.key,&c.parameters,now){return None;}
            f.relay(&a.origins.markets,&b.markets,&b.origins.markets,hop,to,&c.parameters)
        }).collect();
        News{stock,markets,kin:Vec::new()}
    }

    fn tell(&mut self,c:&County,from:Person,to:Person){
        let pending=self.news(c,from,to);
        pending.receive(self.recall_at_mut(to));
    }

    pub fn exchange_news(&mut self,c:&County,x:&str,y:&str){
        let (a,b)=(self.actors().id(x),self.actors().id(y));
        self.before_talking(c,&[a,b]);
        // 先算回话。tell 也会先完整计算去话，两个方向都已确定才写第一笔。
        let reply=self.news(c,b,a);
        self.tell(c,a,b);
        reply.receive(self.recall_at_mut(a));
    }

    // TALK.kin 允许家中碰面时转述其他家人先前的自述。按原事发时刻比新旧，
    // 传话不延长有效期，也不向交易对象传递。只转述已有消息，不查外出者实况。
    fn home_news(&self,c:&County,from:Person,to:Person)->News{
        let sender=&self.actors()[from];
        let listener=&self.actors()[to];
        let mut changes=self.news(c,from,to);
        for report in &sender.recall.kin{
            let Some(seen)=report.seen.relayed(&c.parameters,self.minute) else{continue};
            if report.id==to||listener.family.binary_search(&report.id).is_err(){continue;}
            let slot=listener.recall.kin.binary_search_by_key(&report.id,|k|k.id);
            if slot.is_ok_and(|k|listener.recall.kin[k].seen.minute>=report.seen.minute){continue;}
            let mut next=report.clone();
            next.seen=seen;
            next.direct=false;
            next.courses=listener.body.needs.iter().map(|n|sender.body.needs.iter().position(|v|v.id==n.id)
                .map_or(Reported::default(),|i|report.courses[i])).collect();
            changes.kin.push(next);
        }
        changes
    }

    pub fn welcome(&mut self,c:&County,id:&str){
        let a=self.actors().id(id);
        let mut peers=self.housemates(a);
        if peers.is_empty(){return;}
        peers.sort_unstable();
        self.before_talking(c,&peers);
        let mut replies=News::default();
        let mut outgoing=Vec::with_capacity(peers.len());
        for &b in &peers{
            outgoing.push((b,self.home_news(c,a,b)));
            replies.combine(self.home_news(c,b,a));
        }
        if peers.len()>1{replies.resolve();}
        for (b,news) in outgoing{
            self.share_home_goods(a,b);
            news.receive(self.recall_at_mut(b));
        }
        replies.receive(self.recall_at_mut(a));
    }
}

#[cfg(test)]
mod provenance;
