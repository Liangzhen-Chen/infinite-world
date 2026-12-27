use crate::{body::{Body, Table}, data::{County,Fit}, index::{Person,Site}, shard::{numbered,IdAuthority,LotDraft,Merged,ShardId,ShardMap,Shards,SiteRevisions,Spread,CROSS_CLUSTER_VIOLATION}};
mod owners;
pub use owners::Owner;
use owners::Owners;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap,BTreeSet};
use std::borrow::Cow;

pub type Refusal = &'static str;
pub const DENIED: Refusal = "E-ACT-PRECONDITION";
pub fn precondition(code:Refusal)->bool{code==DENIED||code.starts_with("why_")}
pub const UNKNOWN: Refusal = "E-DIM-UNKNOWN-READ";
pub const INVALID: Refusal = "E-EFF-PARAM";

#[derive(Deserialize, Serialize, Clone, PartialEq, Eq)]
pub struct Lot {
    // 资源名在批次存续期间不变。仅运行时索引，读档按校验后的物品表重建。
    #[serde(skip)]
    pub good:Option<crate::index::Good>,
    pub owner: String,
    pub purpose: String,
    pub resource: String,
    pub key: String,
    pub instance: Option<String>,
    pub holding: Option<String>,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub wear:Option<(i64,i64)>,
    // 原件成功修补次数。过户随实物走，原始错峰耐久不重置。
    #[serde(default,skip_serializing_if="Option::is_none")]
    repairs:Option<u32>,
    pub place: Option<String>,
    pub spendable: bool,
    pub loose: bool,
    #[serde(with = "quantity")]
    pub qty: i128,
}

impl Lot{
    pub(crate) fn durability(&self,c:&County)->Option<f64>{
        c.usage.rules.get(&self.resource)?;
        Some(self.wear.map_or(c.scale,|(left,_)|left) as f64/c.scale as f64)
    }
}

mod quantity {
    use serde::{Deserialize, Deserializer, Serializer};
    pub fn deserialize<'de, D: Deserializer<'de>>(deserializer: D) -> Result<i128, D::Error> {
        let n = String::deserialize(deserializer)?.parse::<u128>().map_err(serde::de::Error::custom)?;
        i128::try_from(n).map_err(serde::de::Error::custom)
    }
    pub fn serialize<S: Serializer>(n: &i128, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&n.to_string())
    }
}

// 一户在手的批次，按批次键升序。首片的表直接借来，货分在几片时才逐片归并。
#[derive(Clone,Copy)]
pub struct Row<'a>{first:Option<&'a Table<Lot>>,rest:Option<Rest<'a>>}
#[derive(Clone,Copy)]
struct Rest<'a>{book:&'a Ledger,owner:Owner,shards:&'a [(ShardId,usize)]}
impl<'a> Rest<'a>{
    fn tables(self)->impl Iterator<Item=&'a Table<Lot>>+use<'a>{self.shards.iter().filter_map(move |r|self.book.shards.get(r.0)?.rows.get(self.owner))}
}
impl<'a> Row<'a>{
    pub fn get(&self,key:&str)->Option<&'a Lot>{
        self.first.and_then(|row|row.get(key)).or_else(||self.rest?.tables().find_map(|row|row.get(key)))
    }
    pub(crate) fn iter(&self)->Merged<std::collections::btree_map::Iter<'a,String,Lot>>{
        let first=self.first.map(|row|row.iter()).unwrap_or_default();
        match self.rest{
            None=>Merged::One(first),
            Some(rest)=>Merged::of(std::iter::once(first).chain(rest.tables().map(|row|row.iter()))),
        }
    }
}
impl Serialize for Row<'_>{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.collect_map(self.iter())}
}
struct Goods<'a>(&'a Ledger);
impl Serialize for Goods<'_>{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.collect_map(self.0.accounts().map(|owner|(owner,self.0.row(owner))))}
}
// 存量按单元取一次散列，直达所在分片的那一行。完整遍历按单元名升序。
pub(crate) struct Reserves<'a>(&'a Ledger);
impl<'a> IntoIterator for Reserves<'a>{
    type Item=(&'a String,&'a Table<i128>);
    type IntoIter=std::vec::IntoIter<Self::Item>;
    fn into_iter(self)->Self::IntoIter{
        let mut rows:Vec<_>=self.0.shards.iter().flat_map(|s|s.reserves.iter().map(|(unit,row)|(unit,row))).collect();
        rows.sort_unstable_by_key(|r|r.0);
        rows.into_iter()
    }
}
impl std::ops::Index<&str> for Reserves<'_>{
    type Output=Table<i128>;
    fn index(&self,unit:&str)->&Table<i128>{self.0.stocks(unit).expect("known unit")}
}
pub(crate) struct Issued<'a>(&'a Ledger);
impl<'a> Issued<'a>{
    pub(crate) fn get(&self,id:&str)->Option<&'a u64>{let owner=self.0.owner(id)?;self.0.shards.at(self.0.base(owner)).issued.get(owner)}
    pub(crate) fn iter(&self)->impl Iterator<Item=(&'a String,&'a u64)>+use<'a>{
        let mut rows:Vec<_>=self.0.shards.iter().flat_map(|s|s.issued.iter()).map(|(owner,n)|(self.0.owners.name(owner),n)).collect();
        rows.sort_unstable();
        rows.into_iter()
    }
}
impl Serialize for Issued<'_>{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.collect_map(self.iter())}
}

// 各户在一片里的批次，按户号直接取，不必再算散列。
struct Rows<T>(Vec<Option<T>>);
impl<T> Default for Rows<T>{fn default()->Self{Self(vec![])}}
impl<T> Rows<T>{
    fn get(&self,owner:Owner)->Option<&T>{self.0.get(owner.0 as usize)?.as_ref()}
    fn get_mut(&mut self,owner:Owner)->Option<&mut T>{self.0.get_mut(owner.0 as usize)?.as_mut()}
    fn insert(&mut self,owner:Owner,row:T){
        let i=owner.0 as usize;
        if self.0.len()<=i{self.0.resize_with(i+1,||None);}
        self.0[i]=Some(row);
    }
    fn remove(&mut self,owner:Owner)->Option<T>{self.0.get_mut(owner.0 as usize)?.take()}
    fn iter(&self)->impl Iterator<Item=(Owner,&T)>{self.0.iter().enumerate().filter_map(|(i,row)|Some((Owner(i as u32),row.as_ref()?)))}
    fn values_mut(&mut self)->impl Iterator<Item=&mut T>{self.0.iter_mut().flatten()}
    fn renumber(&mut self,changed:&[(Owner,Owner)]){
        let rows:Vec<_>=changed.iter().filter_map(|&(from,to)|Some((to,self.remove(from)?))).collect();
        for (owner,row) in rows{self.insert(owner,row);}
    }
    fn drain(self)->impl Iterator<Item=(Owner,T)>{self.0.into_iter().enumerate().filter_map(|(i,row)|Some((Owner(i as u32),row?)))}
}
impl<T> std::ops::Index<Owner> for Rows<T>{
    type Output=T;
    fn index(&self,owner:Owner)->&T{self.0[owner.0 as usize].as_ref().expect("account row")}
}

// 一片的账。每批货、每份存量只在一片，流水各记各片，全县总数由门面相加。
#[derive(Default)]
pub(crate) struct ShardLedger{
    // 随身与落地同在一行。
    rows:Rows<Table<Lot>>,
    ground:Table<BTreeSet<(String,String)>>,
    // 来源共用底层存量单元，多个取用点不复制余额。
    reserves:Vec<(String,Table<i128>)>,
    // 来源 → 存量单元 → 累计流入件数。产品由地块的取用配对确定。
    regrowth:Table<Table<i128>>,
    outflow:Table<i128>,
    production:Table<i128>,
    issued:Rows<u64>,
    revision:u64,
    // 自上次取走后所读各户有过变动的做工者。允许残留已收工的人，由取用方过滤。
    pending:BTreeSet<Person>,
    // 整户搬动前待知会的户，眼下随记随发。
    pending_remote_broadcasts:Vec<Owner>,
    // 正在这一片从各户取料做工的人，按户号存。取料只在脚下，不在手的片变了与他无关。
    watchers:Rows<BTreeSet<Person>>,
    // 人 → 登记过的各户，收工时据此撤登记。
    watching:BTreeMap<Person,Vec<String>>,
    site_revs:SiteRevisions,
}
const _:fn()=||{fn assert_sync<T:Sync+Send>(){} assert_sync::<ShardLedger>();};
// 门面已经查到的那一行：哪一户，或片内第几个存量单元。
#[derive(Clone,Copy)]
enum Consumed{Lot(Owner),Field(usize)}
impl ShardLedger{
    // 单笔消耗在写入前完成全部核验，不需要复制整户财物来回滚。返回是否牵动器具装载。
    fn consume(&mut self,c:&County,map:&ShardMap,from:&Source,row:Consumed,resource:&str,qty:&i128)->Result<bool,Refusal>{
        let total=self.outflow.get(resource).copied().unwrap_or(0).checked_add(*qty).ok_or(INVALID)?;
        let packing=match (from,row){
            (Source::Lot(name,key),Consumed::Lot(owner))=>{
                let row=self.rows.get_mut(owner).ok_or(DENIED)?;
                let lot=row.get_mut(key).ok_or(DENIED)?;
                if !lot.spendable || lot.resource!=*resource || lot.qty<*qty || (!lot.loose&&lot.qty!=*qty){return Err(DENIED);}
                let packing=lot.good.is_none_or(|g|c.products.packing_input[g.0]);
                self.site_revs.goods(lot.place.as_ref().and_then(|p|map.site(p)));
                lot.qty-=*qty;
                if lot.qty==0{
                    let lot=row.remove(key).unwrap();
                    self.lift(name,key,&lot);
                }
                packing
            }
            (Source::Field(unit,stock),Consumed::Field(i))=>{
                let have=self.reserves[i].1.get_mut(stock).ok_or(UNKNOWN)?;
                if *have<*qty{return Err(DENIED);}
                *have-=*qty;
                self.site_revs.reserve(map.site(unit));
                false
            }
            _=>return Err(INVALID),
        };
        if let Some(sum)=self.outflow.get_mut(resource){*sum=total;}else{self.outflow.insert(resource.to_owned(),total);}
        Ok(packing)
    }
    fn lay(&mut self,owner:&str,key:&str,lot:&Lot){
        let Some(site)=&lot.place else{return};
        let pair=(owner.to_owned(),key.to_owned());
        if let Some(here)=self.ground.get_mut(site){here.insert(pair);}else{self.ground.insert(site.clone(),BTreeSet::from([pair]));}
    }
    fn lift(&mut self,owner:&str,key:&str,lot:&Lot){
        let Some(site)=&lot.place else{return};
        let Some(here)=self.ground.get_mut(site) else{return};
        here.remove(&(owner.to_owned(),key.to_owned()));
        if here.is_empty(){self.ground.remove(site);}
    }
}

#[derive(Default)]
pub struct Ledger {
    shards:Shards<ShardLedger>,
    // 留给入场的未物化批次。只有整县账本持有，分片和流通读口均不可取。
    opening:Table<Lot>,
    // 存量单元 → 所在分片与片内行号。
    units:std::sync::Arc<crate::index::NameMap<String,(ShardId,usize)>>,
    // 批次、挂单与约定都从这里取号。
    ids:IdAuthority,
    owners:Owners,
    // 仅缓存放在脚下的器具拿起一件时会带出的货种。器具和可盛物的每次变动都失效。
    packed:std::cell::RefCell<crate::index::NameMap<String,Table<Vec<crate::index::Good>>>>,
}
impl Serialize for Ledger{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        #[derive(Serialize)]
        struct View<'a>{goods:Goods<'a>,#[serde(skip_serializing_if="Table::is_empty")] opening:&'a Table<Lot>,reserves:Table<Table<i128>>,regrowth:Table<Table<i128>>,outflow:Table<i128>,production:Table<i128>,next:Vec<(Site,u64)>,issued:Issued<'a>}
        let Flows{reserves,regrowth,outflow,production,..}=self.flows();
        View{goods:Goods(self),opening:&self.opening,reserves,regrowth,outflow,production,next:self.ids.lots(),issued:Issued(self)}.serialize(s)
    }
}
// 不按片写进存档的账：各处存量、累计流入与全县流水合计。
#[derive(Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Flows{
    #[serde(default,skip_serializing_if="Table::is_empty")]
    opening:Table<Lot>,
    reserves:Table<Table<i128>>,regrowth:Table<Table<i128>>,outflow:Table<i128>,production:Table<i128>,
}
// 一片写进存档的账：各户的批次与已发件号，都按户名升序。
#[derive(Default)]
pub(crate) struct Slice<'a>{pub goods:BTreeMap<&'a str,&'a Table<Lot>>,pub issued:BTreeMap<&'a str,u64>}
impl Ledger{
    pub(crate) fn flows(&self)->Flows{
        let mut regrowth=Table::<Table<i128>>::new();
        for shard in self.shards.iter(){
            for (source,rows) in &shard.regrowth{regrowth.entry(source.clone()).or_default().extend(rows.iter().map(|(unit,n)|(unit.clone(),*n)));}
        }
        Flows{opening:self.opening.clone(),reserves:self.reserves().into_iter().map(|(unit,row)|(unit.clone(),row.clone())).collect(),regrowth,
            outflow:self.sum(|s|&s.outflow),production:self.sum(|s|&s.production)}
    }
    // 货在哪片就写在哪片。搬空的户也是账户，空行停在哪片要看搬动先后，一律写在持有人所在的片。
    pub(crate) fn slices(&self)->Vec<Slice<'_>>{
        let mut out:Vec<_>=self.shards.iter().map(|_|Slice::default()).collect();
        for (k,shard) in self.shards.iter().enumerate(){
            for (owner,row) in shard.rows.iter(){
                let name=self.owners.name(owner).as_str();
                let mut at=k;
                if row.is_empty(){
                    if self.held(name).next().is_some(){continue;}
                    at=self.base(owner).0 as usize;
                }
                out[at].goods.insert(name,row);
            }
            for (owner,&n) in shard.issued.iter(){out[k].issued.insert(self.owners.name(owner),n);}
        }
        out
    }
    // 读入时还不知道怎样分片，先全部装在一片，restore_indexes 再按地点归片。
    pub(crate) fn assemble(goods:Table<Table<Lot>>,issued:Table<u64>,flows:Flows,ids:IdAuthority)->Self{
        let Flows{opening,reserves,regrowth,outflow,production}=flows;
        let mut book=Self{ids,opening,..Default::default()};
        let shard=ShardLedger{reserves:reserves.into_iter().collect(),regrowth,outflow,production,..Default::default()};
        book.load(goods,issued,shard);
        book
    }
}
impl<'de> Deserialize<'de> for Ledger{
    fn deserialize<D:serde::Deserializer<'de>>(d:D)->Result<Self,D::Error>{
        #[derive(Deserialize)]
        struct Stored{goods:Table<Table<Lot>>,#[serde(default)] opening:Table<Lot>,reserves:Table<Table<i128>>,regrowth:Table<Table<i128>>,outflow:Table<i128>,production:Table<i128>,next:Vec<(Site,u64)>,issued:Table<u64>}
        let Stored{goods,opening,reserves,regrowth,outflow,production,next,issued}=Stored::deserialize(d)?;
        let ids=IdAuthority::resume_lots(next).ok_or_else(||serde::de::Error::custom("duplicate site numbers"))?;
        Ok(Self::assemble(goods,issued,Flows{opening,reserves,regrowth,outflow,production},ids))
    }
}

// 单笔事务内保留原有批次的字典序，仅复制被改的批次。空位留到提交时再删。
struct Batch<'a>{
    key:Cow<'a,str>,
    lot:Option<Held<'a>>,
}
// 没改过的只借用，改过的另放一处，暂存表里每行都很小。
enum Held<'a>{Old(&'a Lot),New(Box<Lot>)}
impl std::ops::Deref for Held<'_>{
    type Target=Lot;
    fn deref(&self)->&Lot{match self{Self::Old(l)=>l,Self::New(l)=>l}}
}
impl Held<'_>{
    fn edit(&mut self)->&mut Lot{
        if let Self::Old(l)=self{*self=Self::New(Box::new(l.clone()));}
        let Self::New(l)=self else{unreachable!()};
        l
    }
    fn own(self)->Lot{match self{Self::Old(l)=>l.clone(),Self::New(l)=>*l}}
}
fn row_key(purpose:&str,resource:&str,key:&str)->String{[purpose,"/",resource,"/",key].concat()}
fn stage(row:Row<'_>)->Vec<Batch<'_>>{
    row.iter().map(|(key,l)|Batch{key:Cow::Borrowed(key),lot:Some(Held::Old(l))}).collect()
}

impl Ledger {
    pub(crate) fn post_take(&mut self,c:&County,id:&str,legs:&[Leg],day:i64,wear:crate::wear::Wear)->Result<(),Refusal>{
        let (issued,updates,split)=wear.parts();
        self.post(c,legs)?;
        if updates.is_empty()&&split.is_empty(){return Ok(());}
        let slot=self.ensure_owner(id);
        let mut at=Vec::new();
        for (key,left) in updates{
            let (s,lot)=self.lot_mut(id,&key).expect("verified piece");
            lot.wear=Some((left,day));
            note(&mut at,s);
        }
        if !split.is_empty(){
            let base=self.base(slot);
            self.shards.at_mut(base).issued.insert(slot,issued);
        }
        for (key,dest,lot) in split{
            let (_,source)=self.lot_mut(id,&key).unwrap();
            source.qty-=1;
            if source.qty==0{self.replace(slot,key,None,&mut at);}
            self.replace(slot,dest,Some(lot),&mut at);
        }
        self.tidy(slot,true);
        self.changed(slot,&at,true);
        Ok(())
    }

    fn set_durability(&mut self,owner:&str,key:&str,left:i64,day:i64){
        let (s,lot)=self.lot_mut(owner,key).expect("verified piece");
        lot.wear=Some((left,day));
        let slot=self.ensure_owner(owner);
        self.changed(slot,&[s],false);
    }

    // 用损与同次加工、采收的分录共同提交。任何一腿被拒，耐久与持有边均未写入。
    pub(crate) fn post_use(&mut self,c:&County,mut legs:Vec<Leg>,day:i64,used:&[(String,String,i64)],home:Option<(&str,&str)>)
        ->Result<Vec<(String,String,String)>,Refusal>{
        let mut changes=Vec::new();
        let mut losses=Vec::new();
        for (index,(owner,key,times)) in used.iter().enumerate(){
            if used[..index].iter().any(|(o,k,_)|o==owner&&k==key){return Err(INVALID);}
            let l=self.lot(owner,key).ok_or(DENIED)?;
            let id=l.instance.as_ref().ok_or(DENIED)?;
            let rule=c.usage.rules.get(&l.resource).ok_or(UNKNOWN)?;
            if rule.days&&(*times!=1||l.wear.is_some_and(|(_,last)|last>=day)){return Err(DENIED);}
            if *times<=0||!rule.into.is_empty()||!l.spendable||legs.iter().any(|leg|matches!(&leg.from,Source::Lot(o,k) if o==owner&&k==key)){return Err(DENIED);}
            let left=l.wear.map_or(c.scale,|v|v.0)-times.checked_mul(rule.per).ok_or(INVALID)?;
            if left>0{changes.push((owner,key,left));}
            else{
                losses.push((owner.clone(),id.clone(),l.resource.clone()));
                if let Some(scrap)=&rule.salvage{
                    let to=home.map_or_else(||(owner.clone(),None),|(holder,at)|(holder.to_owned(),Some(at.to_owned())));
                    legs.push(Leg{from:Source::Craft,resource:scrap.clone(),qty:1,to:Some(to)});
                }
                legs.push(Leg{from:Source::Lot(owner.clone(),key.clone()),resource:l.resource.clone(),qty:1,to:None});
            }
        }
        if !legs.is_empty(){self.post(c,&legs)?;}
        for (owner,key,left) in changes{self.set_durability(owner,key,left,day);}
        Ok(losses)
    }

    // 修补不另造一件。先预核原件和实料，再一次过账；保留上次实际磨损日。
    pub(crate) fn mend(&mut self,c:&County,legs:&[Leg],piece:&(String,String,i64),restore:i64)->Result<String,Refusal>{
        let (owner,key,_)=piece;
        let l=self.lot(owner,key).ok_or(DENIED)?;
        let name=l.resource.clone();
        let (left,day)=l.wear.ok_or(DENIED)?;
        if !l.spendable||l.instance.is_none()||restore<=0||left>c.usage.rules[&name].threshold||legs.is_empty()
            ||legs.iter().any(|leg|leg.to.is_some()||!matches!(&leg.from,Source::Lot(o,k) if o!=owner||k!=key)){return Err(DENIED);}
        let next=left.checked_add(restore).filter(|n|*n<=c.scale).ok_or(INVALID)?;
        let count=l.repairs.unwrap_or(0).checked_add(1).ok_or(INVALID)?;
        self.post(c,legs)?;
        self.lot_mut(owner,key).unwrap().1.repairs=Some(count);
        self.set_durability(owner,key,next,day);
        Ok(name)
    }

    pub(crate) fn ids(&self)->&IdAuthority{&self.ids}
    pub(crate) fn ids_mut(&mut self)->&mut IdAuthority{&mut self.ids}
    pub(crate) fn is_pristine(&self)->bool{
        // 封存区不是流通账、席位、发号或活动。其归属在整盘核验里另核。
        self.shards.iter().all(|s|s.rows.iter().next().is_none()&&s.reserves.is_empty()&&s.regrowth.is_empty()&&s.outflow.is_empty()&&s.production.is_empty()
            &&s.issued.iter().next().is_none()&&s.ground.is_empty()&&s.revision==0&&s.pending.is_empty()&&s.pending_remote_broadcasts.is_empty()
            &&s.watchers.iter().next().is_none()&&s.watching.is_empty())
            &&self.ids.is_fresh()&&self.units.is_empty()&&self.owners.is_empty()
            &&self.packed.borrow().is_empty()
    }

    // 借出几片。户主目录与存量目录共看，装载缓存各自重算。
    pub(crate) fn lend(&mut self,out:&mut Self,shards:&[ShardId]){
        out.units=self.units.clone();
        out.packed.get_mut().clear();
        // 绝大多数外壳只借一片，直接用它那份升序的地点表。
        let map=self.shards.map();
        out.ids=if let &[s]=shards{self.ids.take_local_slice(map.sites_in(s))}
            else{self.ids.take_local_slice(&shards.iter().map(|&s|map.sites_in(s)).collect::<Vec<_>>().concat())};
        out.owners=self.owners.lend();
        self.shards.lend(&mut out.shards,shards);
    }
    pub(crate) fn confine(&mut self,sites:Option<std::sync::Arc<[bool]>>){self.shards.confine(sites);}
    pub(crate) fn drop_base(&mut self){self.owners.drop_base();}
    pub(crate) fn recall(&mut self){self.owners.recall();}
    pub(crate) fn reclaim(&mut self,shell:&mut Self,shards:&[ShardId]){
        // 外壳里算好的装载留给原主，这一户若随后又被别的外壳动过，照样作废。
        let packed=self.packed.get_mut();
        let renamed=self.owners.absorb(shell.owners.changes(),self.shards.map(),shards,|name|{packed.remove(name);});
        for (owner,rows) in shell.packed.get_mut().drain(){packed.entry(owner).or_default().extend(rows);}
        // 外壳里新开的户在这里可能排在另一号，各片的行跟着改号。
        for shard in shell.shards.iter_mut(){
            shard.rows.renumber(&renamed);
            shard.issued.renumber(&renamed);
            shard.watchers.renumber(&renamed);
        }
        self.shards.reclaim(&mut shell.shards);
        self.ids.merge_local_slice(std::mem::take(&mut shell.ids));
    }

    fn row(&self,name:&str)->Row<'_>{
        let Some(owner)=self.owner(name) else{return Row{first:None,rest:None}};
        let (first,shards)=self.owners.at(owner).spread.split();
        Row{first:first.and_then(|s|self.shards.get(s)?.rows.get(owner)),rest:(!shards.is_empty()).then_some(Rest{book:self,owner,shards})}
    }
    // 整户的货都在手、都在当前簇，才许按整户读。
    fn whole(&self,owner:Owner)->bool{
        !self.shards.is_part()||self.owners.at(owner).spread.iter().all(|s|self.shards.get(s).is_some())
    }
    // 这一批放在哪里，随身的看持有人。
    fn stand(&self,owner:&str,place:Option<&String>)->Option<Site>{
        place.map_or_else(||Some(self.seat(owner)),|p|self.shards.map().site(p))
    }
    fn covers(&self,l:&Lot)->bool{
        !self.shards.is_confined()||self.stand(&l.owner,l.place.as_ref()).is_none_or(|site|self.shards.covers(site))
    }
    // 过账前逐腿核对落点与出处。不在手的片、当前簇以外的地点一律拒绝，不当成没有货。
    fn admit(&self,legs:&[Leg])->Result<(),Refusal>{
        for leg in legs{
            match &leg.from{
                Source::Lot(name,key)=>if let Some(l)=self.peek(name,key){
                    self.shards.admit(self.stand(name,l.place.as_ref()))?;
                }else if self.owner(name).is_some_and(|o|!self.whole(o)){
                    debug_assert!(false,"{CROSS_CLUSTER_VIOLATION} {name}/{key}");
                    return Err(CROSS_CLUSTER_VIOLATION);
                },
                Source::Field(unit,_)=>self.shards.admit(self.shards.map().spot(unit))?,
                Source::Craft=>{}
            }
            if let Some((name,place))=&leg.to{self.shards.admit(self.stand(name,place.as_ref()))?;}
        }
        Ok(())
    }
    // 随身货只在持有人所在的一片，同一落点的货只在落点那一片。只问这些时不必归并整户。
    fn on_person(&self,name:&str)->Option<&Table<Lot>>{
        let owner=self.owner(name)?;
        let site=self.owners.at(owner).site;
        assert!(self.shards.covers(site),"{CROSS_CLUSTER_VIOLATION} {name}");
        self.shards.at(self.shards.map().at(site)).rows.get(owner)
    }
    fn beside(&self,owner:Owner,key:&str)->Option<&Table<Lot>>{Some(&self.shards.at(self.find(owner,key)?).rows[owner])}
    fn stocks(&self,unit:&str)->Option<&Table<i128>>{self.units.get(unit).map(|&(_,i)|&self.shards.here(unit).reserves[i].1)}
    fn stock_mut(&mut self,unit:&str,stock:&str)->Option<(ShardId,&mut i128)>{
        let &(s,i)=self.units.get(unit)?;
        Some((s,self.shards.at_mut(s).reserves[i].1.get_mut(stock)?))
    }
    // 各片流水相加，品名取并集，结清为零的也照列。
    fn sum(&self,pick:impl Fn(&ShardLedger)->&Table<i128>)->Table<i128>{
        let mut total=Table::new();
        for shard in self.shards.iter(){
            for (name,n) in pick(shard){
                if let Some(sum)=total.get_mut(name){*sum+=*n;}else{total.insert(name.clone(),*n);}
            }
        }
        total
    }
    // 持有人所在地点，未开户的先按名册推。边界货仓没有对应人物，先认它挂靠的关口。
    fn seat(&self,name:&str)->Site{
        self.owner(name).map_or_else(||self.shards.map().anchor(name).unwrap_or(Site(0)),|o|self.owners.at(o).site)
    }
    pub(crate) fn base_shard(&self,name:&str)->ShardId{self.shards.map().at(self.seat(name))}
    fn base(&self,owner:Owner)->ShardId{self.shards.map().at(self.owners.at(owner).site)}
    // 一批货的归属：放下的看落点，随身的看持有人。
    fn home(&self,owner:&str,place:Option<&String>)->(ShardId,Option<Site>){
        place.map_or_else(||(self.base_shard(owner),None),|p|self.spot(p))
    }
    fn spot(&self,place:&str)->(ShardId,Option<Site>){
        let map=self.shards.map();
        let site=map.site(place);
        (site.map_or(ShardId(0),|s|map.at(s)),site)
    }
    // 这一批若在账上，只会在哪一片。全户只在一片时不先探，由取用处判断有没有。
    fn find(&self,owner:Owner,key:&str)->Option<ShardId>{
        let spread=&self.owners.at(owner).spread;
        let (first,rest)=spread.split();
        if rest.is_empty(){return first.filter(|&s|self.shards.get(s).is_some());}
        spread.iter().find(|&s|self.shards.get(s).is_some_and(|shard|shard.rows[owner].contains_key(key)))
    }
    fn lot_mut(&mut self,name:&str,key:&str)->Option<(ShardId,&mut Lot)>{
        let owner=self.owner(name)?;
        let s=self.find(owner,key)?;
        Some((s,self.shards.at_mut(s).rows.get_mut(owner)?.get_mut(key)?))
    }
    // 写入或撤去一批。落点不变时原地改，否则从旧片取出再放进新片，地面索引随之更新。
    fn replace(&mut self,owner:Owner,key:String,mut lot:Option<Lot>,at:&mut Vec<ShardId>){
        if let Some(s)=self.find(owner,&key){
            let (map,shard)=self.shards.with_map(s);
            let row=shard.rows.get_mut(owner).unwrap();
            if let Some(old)=row.get_mut(&key){
                note(at,s);
                shard.site_revs.goods(old.place.as_ref().and_then(|p|map.site(p)));
                if let Some(new)=lot.take_if(|new|new.place==old.place){*old=new;return;}
                let old=row.remove(&key).unwrap();
                shard.lift(self.owners.name(owner),&key,&old);
            }
        }
        let Some(lot)=lot else{return};
        let (s,site)=lot.place.as_ref().map_or_else(||(self.base(owner),None),|p|self.spot(p));
        note(at,s);
        self.open_row(owner,s);
        let shard=self.shards.at_mut(s);
        shard.site_revs.goods(site);
        shard.lay(self.owners.name(owner),&key,&lot);
        shard.rows.get_mut(owner).unwrap().insert(key,lot);
    }
    fn open_row(&mut self,owner:Owner,s:ShardId){
        let rows=&mut self.shards.at_mut(s).rows;
        if rows.get(owner).is_none(){
            rows.insert(owner,Table::new());
            self.owners.at_mut(owner).spread.raise(s);
        }
    }
    // 收掉各片空行。keep 为真时至少留一行，账户本身不因搬空而销户。
    // 外壳看不到别片的行，只收手上的，这一分钟有没有要求销户或留户先记下，归还后由 close_accounts 定。
    fn tidy(&mut self,owner:Owner,keep:bool){
        let spread=&self.owners.at(owner).spread;
        let held:Vec<_>=spread.iter().filter(|&s|self.shards.get(s).is_some()).collect();
        let empty:Vec<_>=held.iter().copied().filter(|&s|self.shards.at(s).rows[owner].is_empty()).collect();
        let bare=!empty.is_empty()&&empty.len()==held.len();
        let spare=usize::from(keep&&bare);
        if self.shards.is_part(){
            let account=self.owners.at_mut(owner);
            account.swept|=!keep;
            account.kept|=keep&&bare;
        }
        for &s in empty.iter().skip(spare){
            self.shards.at_mut(s).rows.remove(owner);
            self.owners.at_mut(owner).spread.lower(s);
        }
    }
    // 各只外壳都归还后，逐户定下空账的去留。同一分钟里只要有一处留户就留，与谁先归还、同不同片无关。
    pub(crate) fn close_accounts(&mut self){
        for owner in self.owners.take_touched(){
            let account=self.owners.at_mut(owner);
            let (swept,kept)=(std::mem::take(&mut account.swept),std::mem::take(&mut account.kept));
            if kept&&account.spread.is_empty(){let s=self.base(owner);self.open_row(owner,s);}
            if swept||kept{self.tidy(owner,kept);}
        }
    }
    // 持有人落到新地点。跨片时随身货与已发件号一起带走，放下的货留在原片。账目没有变动，不动修订数。
    pub(crate) fn transfer_carrier_lots(&mut self,name:&str,site:Site){
        let owner=self.ensure_owner(name);
        let old=std::mem::replace(&mut self.owners.at_mut(owner).site,site);
        let (from,to)=(self.shards.map().at(old),self.shards.map().at(site));
        if from==to{return;}
        if let Some(n)=self.shards.at_mut(from).issued.remove(owner){self.shards.at_mut(to).issued.insert(owner,n);}
        let Some(row)=self.shards.at_mut(from).rows.get_mut(owner) else{return};
        // 只有随身货的账户整张表搬走，还有货放在原地的只抽走随身的几批。
        let mut carried=if row.values().all(|l|l.place.is_none()){std::mem::take(row)}
            else{row.extract_if(..,|_,l|l.place.is_none()).collect()};
        if !carried.is_empty(){
            self.open_row(owner,to);
            self.shards.at_mut(to).rows.get_mut(owner).unwrap().append(&mut carried);
        }
        self.tidy(owner,true);
    }

    // 取料户的唯一判据。本人在前，在家时再加同户各账户。
    pub(crate) fn read_accounts<'a>(actor:&'a str,body:&'a Body,place:&str,home:Option<&str>)->impl Iterator<Item=&'a str>+use<'a>{
        let shared=if home==Some(place){body.household.as_slice()}else{&[]};
        std::iter::once(actor).chain(shared.iter().map(String::as_str))
    }
    // 新登记者一律待核，开工和读档后的首次重核都会查到他。
    pub(crate) fn watch(&mut self,i:Person,accounts:Vec<String>){
        let s=accounts.first().map_or(ShardId(0),|owner|self.base_shard(owner));
        for name in &accounts{
            let owner=self.ensure_owner(name);
            let watchers=&mut self.shards.at_mut(s).watchers;
            if let Some(readers)=watchers.get_mut(owner){readers.insert(i);}else{watchers.insert(owner,BTreeSet::from([i]));}
        }
        let shard=self.shards.at_mut(s);
        shard.watching.insert(i,accounts);
        shard.pending.insert(i);
    }
    pub(crate) fn unwatch(&mut self,i:Person){
        for shard in self.shards.iter_mut(){
            let Some(accounts)=shard.watching.remove(&i) else{continue};
            for name in &accounts{
                let owner=self.owners.find(name).expect("watched account");
                if let Some(readers)=shard.watchers.get_mut(owner){
                    readers.remove(&i);
                    if readers.is_empty(){shard.watchers.remove(owner);}
                }
            }
        }
    }
    pub(crate) fn clear_watch(&mut self){
        for shard in self.shards.iter_mut(){
            shard.watchers=Rows::default();
            shard.watching.clear();
            shard.pending.clear();
        }
    }
    pub(crate) fn take_pending(&mut self)->BTreeSet<Person>{
        let mut all=BTreeSet::new();
        for shard in self.shards.iter_mut(){
            if !shard.pending.is_empty(){all.append(&mut shard.pending);}
        }
        all
    }
    // 只看不取。诊断用。
    pub(crate) fn pending(&self)->BTreeSet<Person>{self.shards.iter().flat_map(|s|&s.pending).copied().collect()}
    // 已收工的不再放回。
    pub(crate) fn requeue(&mut self,rest:BTreeSet<Person>){
        for shard in self.shards.iter_mut(){shard.pending.extend(rest.iter().copied().filter(|i|shard.watching.contains_key(i)));}
    }
    // 正反两张登记表都须与按当刻状态重建的结果相同。
    pub(crate) fn watches(&self,expected:std::collections::BTreeMap<Person,Vec<String>>)->bool{
        let mut readers=Table::<BTreeSet<Person>>::new();
        for (&i,owners) in &expected{
            for owner in owners{readers.entry(owner.clone()).or_default().insert(i);}
        }
        let watching:BTreeMap<_,_>=self.shards.iter().flat_map(|s|&s.watching).map(|(&i,owners)|(i,owners.clone())).collect();
        let mut watchers=Table::<BTreeSet<Person>>::new();
        for (owner,row) in self.shards.iter().flat_map(|s|s.watchers.iter()){watchers.entry(self.owners.name(owner).clone()).or_default().extend(row);}
        watching==expected&&watchers==readers&&self.shards.iter().map(|s|s.watching.len()).sum::<usize>()==expected.len()
    }
    // 一户有变动：知会正从该户取料的人，涉及的各片修订数递增，装载缓存失效。每个改动货物的写口都走到这里。
    fn stir(&mut self,owner:Owner,at:&[ShardId],packing:bool){
        let base=[self.nearest(owner)];
        let at=if at.is_empty(){&base[..]}else{at};
        for shard in self.shards.iter_mut(){
            if let Some(readers)=shard.watchers.get(owner){shard.pending.extend(readers.iter().copied());}
        }
        for &s in at{self.shards.at_mut(s).revision+=1;}
        if packing{self.packed.get_mut().remove(self.owners.name(owner));}
    }
    fn changed(&mut self,owner:Owner,at:&[ShardId],packing:bool){
        self.stir(owner,at,packing);
        self.owners.at_mut(owner).version+=1;
    }
    // 持有人所在的片。家户、遗物与无主物没有所在地点，外壳里就记在手上头一片，合计不变。
    fn nearest(&self,owner:Owner)->ShardId{
        let base=self.base(owner);
        if self.shards.get(base).is_some(){base}else{self.shards.held().next().expect("a shard in hand")}
    }
    // 整户搬动前，先知会一遍读这户的人。
    fn broadcast(&mut self,owner:Owner){
        let s=self.nearest(owner);
        self.shards.at_mut(s).pending_remote_broadcasts.push(owner);
        for owner in std::mem::take(&mut self.shards.at_mut(s).pending_remote_broadcasts){self.stir(owner,&[s],true);}
    }

    // 一户的货逐批读走 held。整张表不外借，日后按地点分开存放时调用处不用改。
    // 不在手的片与当前簇以外的批次看不见。
    pub(crate) fn lot(&self,owner:&str,key:&str)->Option<&Lot>{self.peek(owner,key).filter(|l|self.covers(l))}
    fn peek(&self,owner:&str,key:&str)->Option<&Lot>{
        let owner=self.owner(owner)?;
        self.owners.at(owner).spread.iter().find_map(|s|self.shards.get(s)?.rows[owner].get(key))
    }
    pub(crate) fn has_account(&self,owner:&str)->bool{self.owner(owner).is_some_and(|o|!self.owners.at(o).spread.is_empty())}
    // 账上各户，按户名升序。
    pub(crate) fn accounts(&self)->impl Iterator<Item=&String>{
        let mut names:Vec<_>=self.owners.iter().filter(|(_,a)|!a.spread.is_empty()).map(|(name,_)|name).collect();
        names.sort_unstable();
        names.into_iter()
    }
    // 全县货批，先按户名、再按批次键升序。
    pub(crate) fn lots(&self)->impl Iterator<Item=&Lot>{self.accounts().flat_map(|owner|self.held(owner)).map(|(_,l)|l)}
    pub(crate) fn reserves(&self)->Reserves<'_>{Reserves(self)}
    pub(crate) fn credited(&self,c:&County,unit:&str)->i128{
        self.shards.at(self.shards.map().of(unit)).regrowth.get(c.regrowth.source()).and_then(|r|r.get(unit)).copied().unwrap_or(0)
    }
    pub(crate) fn issued(&self)->Issued<'_>{Issued(self)}
    // 全县合计。
    pub(crate) fn site_goods_revision(&self,site:Site)->u64{
        self.shards.at(self.shards.map().at(site)).site_revs.goods_revision(site)
    }
    #[cfg(test)]
    pub(crate) fn revision(&self)->u64{self.shards.iter().map(|s|s.revision).fold(0,u64::wrapping_add)}
    // 手上各片的修订数之和，前后比较即知这一步有没有动过账。各片的修订数只增不减，和不变即每片都没变，
    // 前提是两次之间手上的片没有换。做工者只取随身与脚下的货，本人所在的片和他关注的各户在此地的货都在手，
    // 不在手的片改了账与他无关。
    pub(crate) fn revision_total(&self)->u64{self.shards.iter().map(|shard|shard.revision).sum()}

    pub(crate) fn restore_indexes(&mut self,c:&County){self.restore_owners(c,&[]);}
    // 已开的户保留编号，只清修订数。新读入的账本没有旧编号，全部按名升序开户。
    pub(crate) fn restore_owners(&mut self,c:&County,people:&[String]){
        self.partition(c);
        for l in self.shards.iter_mut().flat_map(|s|s.rows.values_mut()).flat_map(|row|row.values_mut()){
            l.good=c.products.id.get(&l.resource).copied();
        }
        let names:BTreeSet<_>=people.iter().collect();
        for name in names{self.ensure_owner(name);}
        for (_,a) in self.owners.iter_mut(){a.version=0;}
        self.reindex();
    }
    // 照县里的划分重新归片。换过划分的账本不认旧地点，持有人先按名册就位，再由人物索引校准。
    fn partition(&mut self,c:&County){
        let old=std::mem::replace(&mut self.shards,Shards::open(c.shard_map.clone()));
        let moved=!old.map().same(&c.shard_map);
        for (name,a) in self.owners.iter_mut(){
            a.spread=Spread::default();
            if moved{
                a.site=c.shard_map.anchor(name).or_else(||c.residents.get(name).or_else(||c.visitors.get(name)).and_then(|r|c.shard_map.site(&r.place)))
                    .unwrap_or(Site(0));
            }
        }
        let mut units=crate::index::NameMap::default();
        for shard in old.drain(){
            let ShardLedger{rows,ground:_,reserves,regrowth,outflow,production,issued,revision,pending,pending_remote_broadcasts:_,site_revs:_,watchers:_,watching:_}=shard;
            for (owner,row) in rows.drain(){
                let name=self.owners.name(owner).clone();
                // 空账户也是账户，在本人所在的片留一行。
                if row.is_empty(){let s=self.base_shard(&name);self.open_row(owner,s);}
                for (key,lot) in row{
                    let (s,_)=self.home(&name,lot.place.as_ref());
                    self.open_row(owner,s);
                    self.shards.at_mut(s).rows.get_mut(owner).unwrap().insert(key,lot);
                }
                self.tidy(owner,true);
            }
            for (unit,row) in reserves{
                let s=c.shard_map.of(&unit);
                let rows=&mut self.shards.at_mut(s).reserves;
                units.insert(unit.clone(),(s,rows.len()));
                rows.push((unit,row));
            }
            for (source,rows) in regrowth{
                for (unit,n) in rows{self.shards.at_mut(c.shard_map.of(&unit)).regrowth.entry(source.clone()).or_default().insert(unit,n);}
            }
            for (owner,n) in issued.drain(){let s=self.base(owner);self.shards.at_mut(s).issued.insert(owner,n);}
            // 流水只有全县合计才进存档，重新归片时并入首片。
            let first=self.shards.at_mut(ShardId(0));
            for (name,n) in outflow{*first.outflow.entry(name).or_default()+=n;}
            for (name,n) in production{*first.production.entry(name).or_default()+=n;}
            first.revision+=revision;
            first.pending.extend(pending);
        }
        self.units=units.into();
    }
    // 全部装进首片。只用于刚读入或刚开局、还没有归片的账本。
    fn load(&mut self,goods:Table<Table<Lot>>,issued:Table<u64>,shard:ShardLedger){
        let first=ShardId(0);
        self.units=shard.reserves.iter().enumerate().map(|(i,(unit,_))|(unit.clone(),(first,i))).collect::<crate::index::NameMap<_,_>>().into();
        *self.shards.at_mut(first)=shard;
        for (name,row) in goods{
            let owner=self.ensure_owner(&name);
            self.open_row(owner,first);
            self.shards.at_mut(first).rows.insert(owner,row);
        }
        for (name,n) in issued{let owner=self.ensure_owner(&name);self.shards.at_mut(first).issued.insert(owner,n);}
    }
    pub(crate) fn owner(&self,name:&str)->Option<Owner>{self.owners.find(name)}
    pub(crate) fn ensure_owner(&mut self,name:&str)->Owner{
        if let Some(owner)=self.owner(name){return owner;}
        self.owners.open(name,self.shards.map().anchor(name).unwrap_or(Site(0)))
    }
    // 每批货、每份存量与流入只在它该在的那一片，各户的分布表与实际所在一致。
    fn verify_shards(&self)->bool{
        let map=self.shards.map();
        let mut units=0;
        let mut rows=0;
        for (i,s) in self.shards.iter().enumerate(){
            let here=ShardId(i as u32);
            units+=s.reserves.len();
            rows+=s.rows.iter().count();
            let placed=|owner:Owner,l:&Lot|match &l.place{
                Some(p)=>map.of(p)==here,
                None=>self.base(owner)==here,
            };
            if !s.pending_remote_broadcasts.is_empty()||s.rows.iter().any(|(owner,row)|!self.owners.at(owner).spread.has(here)
                    ||!row.values().all(|l|placed(owner,l)))
                ||s.ground.keys().any(|p|map.of(p)!=here)
                ||s.reserves.iter().enumerate().any(|(k,(unit,_))|map.of(unit)!=here||self.units.get(unit)!=Some(&(here,k)))
                ||s.regrowth.values().flat_map(|r|r.keys()).any(|unit|map.of(unit)!=here)
                ||s.issued.iter().any(|(owner,_)|self.base(owner)!=here){return false;}
        }
        units==self.units.len()&&rows==self.owners.iter().map(|(_,a)|a.spread.iter().count()).sum::<usize>()
            &&self.owners.iter().all(|(name,a)|map.anchor(name).is_none_or(|site|site==a.site))
    }
    // 人物所在地点与账上记的一致，随身货才跟对了片。
    pub(crate) fn stands_at(&self,name:&str,site:Site)->bool{self.owner(name).is_some_and(|o|self.owners.at(o).site==site)}

    // 开局侧直接按创世批次和唯一源单元加总，不用过账或重建索引推测初值。
    // 每种资源分别核对，等重异物和不同币种不能抵销。
    pub(crate) fn verify(&self,c:&County,birth:Option<&crate::data::Template>)->Result<(),String>{
        let opening=match birth{
            Some(template)=>Self::opening_commit(c,template).ok().map(|(_,sealed)|sealed),
            None=>Self::opening_reserve(c).ok(),
        };
        if opening.as_ref()!=Some(&self.opening){return Err("opening reserve".into());}
        let mut expected=Table::<i128>::new();
        let mut add=|r:&str,q:i128|->Result<(),String>{
            let n=expected.entry(r.into()).or_default();
            *n=n.checked_add(q).ok_or_else(||format!("opening overflow: {r}"))?;
            Ok(())
        };
        for lot in c.inventory.iter().chain(&c.opening_stock){add(&lot.resource,lot.qty)?;}
        let mut sources=BTreeSet::new();
        for s in c.sources.values().flatten(){
            if sources.insert((&s.unit,&s.stock)){
                if self.stocks(&s.unit).is_none_or(|row|!row.contains_key(&s.stock)){
                    return Err(format!("missing reserve: {}/{}",s.unit,s.stock));
                }
                add(&s.product,s.qty.parse().map_err(|_|"opening reserve")?)?;
            }
        }
        expected.retain(|_,n|*n!=0);
        let actual=self.opening_totals(c).ok_or("invalid ledger row")?;
        if expected!=actual{
            let name=expected.keys().chain(actual.keys()).find(|k|expected.get(*k)!=actual.get(*k)).unwrap();
            return Err(format!("balance {name}: {:?} != {:?}",actual.get(name),expected.get(name)));
        }
        if !self.owners.verify(){return Err("ledger versions".into());}
        if !self.verify_shards(){return Err("ledger shards".into());}
        let mut repairs=Table::<i128>::new();
        let mut placed=0;
        for owner in self.accounts(){
            for (key,lot) in self.held(owner){
                if let Some(count)=lot.repairs{
                    let rule=c.usage.rules.get(&lot.resource).ok_or("unknown repair")?;
                    let r=rule.mend.as_ref().and_then(|k|c.recipes.get(k)).ok_or("missing repair recipe")?;
                    let input=r.inputs.iter().flatten().find(|o|o.consumed).ok_or("no repair input")?;
                    let mat=c.products.physical.get(&input.items[0]).ok_or("unknown repair material")?;
                    *repairs.entry(c.products.name(*mat).into()).or_default()+=i128::from(count)*i128::from(input.qty);
                    if count==0||lot.wear.is_none(){return Err("missing repair target".into());}
                }
                if let Some((left,d))=lot.wear{
                    let piece=lot.instance.as_ref().ok_or("missing worn piece")?;
                    let rule=c.usage.rules.get(&lot.resource).ok_or("missing wear rule")?;
                    let start=c.usage.aged.get(piece).map_or(c.scale,|x|x.0);
                    let restore=rule.mend.as_ref().and_then(|k|c.recipes.get(k)?.mend).unwrap_or(0);
                    let gained=i128::from(lot.repairs.unwrap_or(0))*i128::from(restore);
                    let spent=i128::from(start)+gained-i128::from(left);
                    if left<=0||left>c.scale||spent<0||spent%i128::from(rule.per)!=0||
                        rule.days&&spent>i128::from(d)*i128::from(rule.per)||
                        gained>0&&left>rule.threshold+restore{return Err(format!("invalid use or repair {piece}"));}
                }
                if lot.good!=c.products.id.get(&lot.resource).copied(){return Err(format!("product {owner}/{key}"));}
                if let Some(site)=&lot.place{
                    placed+=1;
                    if !self.shards.at(self.shards.map().of(site)).ground.get(site).is_some_and(|set|set.contains(&(owner.clone(),key.clone()))){
                        return Err(format!("ground {site}/{owner}/{key}"));
                    }
                }
            }
        }
        let outflow=self.sum(|s|&s.outflow);
        if repairs.iter().any(|(k,n)|outflow.get(k).is_none_or(|spent|spent<n)){
            return Err("repair material not consumed".into());
        }
        let (_,empty,entries)=self.ground_counts();
        if empty!=0||entries!=placed{return Err("extra ground entries".into());}
        // 包装按需缓存，缺项允许，已有项一律绕开缓存重新拆腿。
        if self.stale_packing(c)!=0{return Err("packed contents".into());}
        Ok(())
    }

    pub(crate) fn packed_count(&self)->usize{
        self.packed.borrow().values().map(|row|row.len()).sum()
    }
    pub(crate) fn stale_packing(&self,c:&County)->usize{
        self.packed.borrow().iter().map(|(owner,rows)|rows.iter().filter(|&(key,expected)|{
            if !self.lot(owner,key).is_some_and(|l|l.place.is_some()&&l.good.is_some_and(|g|c.products.container[g.0])){return true;}
            match self.contents(c,owner,key,1){
                Ok(legs)=>legs.iter().map(|leg|c.products.id[&leg.resource]).ne(expected.iter().copied()),
                Err(_)=>true
            }
        }).count()).sum()
    }
    pub(crate) fn ground_counts(&self)->(usize,usize,usize){
        self.shards.iter().flat_map(|s|s.ground.values()).fold((0,0,0),|(sites,empty,entries),here|(sites+1,empty+usize::from(here.is_empty()),entries+here.len()))
    }
    pub(crate) fn version(&self,owner:Owner)->u64{self.owners.at(owner).version}
    pub(crate) fn set_holding(&mut self,_:&County,owner:&str,key:&str,held:Option<String>)->Result<(),Refusal>{
        let (s,lot)=self.lot_mut(owner,key).ok_or(UNKNOWN)?;
        lot.holding=held;
        let slot=self.ensure_owner(owner);
        self.changed(slot,&[s],false);
        Ok(())
    }

    // 死者随身与留在本簇的货当场归入遗产户。别处的遗物由 estate_sites 查明，另发信去归并。
    pub(crate) fn leave_estate(&mut self,c:&County,id:&str,corpse:&str,site:&str)->Result<(),Refusal>{
        if self.has_account(corpse){return Err("E-LEDGER-UNBALANCED");}
        self.move_estate(c,id,corpse,site);
        Ok(())
    }
    // 一人随身与留在此地这一簇的货。只看在手的片，别处的不算。
    pub(crate) fn estate<'a>(&'a self,c:&'a County,id:&str,site:&'a str)->impl Iterator<Item=(&'a String,&'a Lot)>{
        self.row(id).iter().filter(move |(_,l)|l.place.as_ref().is_none_or(|p|self.same_cluster(c,p,site)))
    }
    // 死者名下还有货的各簇，每簇报一处地点，按簇号升序。须各片都在手。
    pub(crate) fn estate_sites(&self,c:&County,id:&str)->Vec<Site>{
        let mut rest=BTreeMap::new();
        for p in self.held(id).filter(|(_,l)|c.items.contains_key(&l.resource)).filter_map(|(_,l)|self.shards.map().site(l.place.as_ref()?)){
            rest.entry(c.clusters.of(p)).and_modify(|q:&mut Site|*q=p.min(*q)).or_insert(p);
        }
        rest.into_values().collect()
    }
    pub(crate) fn same_cluster(&self,c:&County,a:&str,b:&str)->bool{
        let map=self.shards.map();
        a==b||map.site(a).zip(map.site(b)).is_some_and(|(a,b)|c.clusters.of(a)==c.clusters.of(b))
    }
    // 一簇之内的遗物归户，遗产户可以已有别处并来的货。
    pub(crate) fn move_estate(&mut self,c:&County,id:&str,corpse:&str,site:&str){
        let slot=self.ensure_owner(id);
        self.broadcast(slot);
        let estate:Vec<_>=self.estate(c,id,site).filter(|(_,l)|c.items.contains_key(&l.resource)).map(|(k,l)|(k.clone(),l.clone())).collect();
        let heir=self.ensure_owner(corpse);
        let (mut from,mut to)=(vec![],vec![]);
        for (key,mut lot) in estate{
            self.replace(slot,key.clone(),None,&mut from);
            lot.owner=corpse.to_owned();
            lot.holding=None;
            lot.place.get_or_insert_with(||site.to_owned());
            self.replace(heir,key,Some(lot),&mut to);
        }
        self.tidy(slot,false);
        self.changed(slot,&from,true);
        self.stir(heir,&to,true);
    }

    pub(crate) fn rebuild_body(&mut self,c:&County,site:&str,legs:&[Leg],batch:&str,balances:[i64;2],revived:bool)->Result<(),Refusal>{
        let matter=&c.reshape["matter"];
        let owner=c.reshape["root"].as_str().ok_or(UNKNOWN)?;
        let purpose=matter["purpose"].as_str().ok_or(UNKNOWN)?;
        self.post(c,legs)?;
        let slot=self.ensure_owner(owner);
        self.broadcast(slot);
        let here=self.shards.map().of(site);
        let mut at=Vec::new();
        for (i,resource) in crate::reshape::resources(c).into_iter().enumerate(){
            let balance=balances[i];
            let key=format!("{purpose}/{resource}/{batch}");
            let have=self.lot(owner,&key).map_or(0,|l|l.qty);
            let shard=self.shards.at_mut(here);
            *shard.production.entry(resource.into()).or_default()+=i128::from(balance)-have;
            if revived {
                *shard.outflow.entry(resource.into()).or_default()+=balance as i128;
                self.replace(slot,key,None,&mut at);
            }else if balance>0 {
                self.replace(slot,key,Some(Lot{key:batch.into(),owner:owner.into(),purpose:purpose.into(),resource:resource.into(),
                    good:c.products.id.get(resource).copied(),
                    qty:balance.into(),instance:None,holding:None,repairs:None,wear:None,spendable:true,loose:true,place:Some(site.into())}),&mut at);
            }
        }
        self.open_row(slot,here);
        self.tidy(slot,true);
        self.stir(slot,&at,true);
        Ok(())
    }

    pub fn ground_at<'a>(&'a self,site:&str)->impl Iterator<Item=(&'a String,&'a Lot)>+use<'a>{
        let shard=self.shards.here(site);
        // 同一户的货相邻，换户时才再查一次。
        let mut last:Option<(&String,&Table<Lot>)>=None;
        shard.ground.get(site).into_iter().flatten().map(move |(owner,key)|{
            let row=match last{
                Some((name,row)) if name==owner=>row,
                _=>&shard.rows[self.owner(owner).expect("ground owner")],
            };
            last=Some((owner,row));
            (key,&row[key])
        })
    }

    fn reindex(&mut self){
        self.packed.get_mut().clear();
        let owners=&self.owners;
        for shard in self.shards.iter_mut(){
            let mut ground=Table::<BTreeSet<_>>::new();
            for (owner,row) in shard.rows.iter(){
                for (key,l) in row{
                    if let Some(site)=&l.place{ground.entry(site.clone()).or_default().insert((owners.name(owner).clone(),key.clone()));}
                }
            }
            shard.ground=ground;
        }
    }

    // 先核完整个日界，所有地块的库存腿与来源腿都能入账才一起提交。
    pub(crate) fn credit_growth(&mut self,c:&County,credits:&[(&str,i128)])->Result<(),Refusal>{
        if credits.is_empty(){return Ok(());}
        let source=c.regrowth.source();
        let mut rows=Table::new();
        for &(unit,qty) in credits{
            let stock=c.regrowth.credit_stock(unit,qty).ok_or(INVALID)?;
            let src=c.geo.stock_source(unit,stock).ok_or(UNKNOWN)?;
            let cap=c.regrowth.capacity(src).ok_or(INVALID)?;
            let balance=self.stocks(unit).ok_or(UNKNOWN)?[stock].checked_add(qty).filter(|&n|n<=cap).ok_or(INVALID)?;
            let prior=self.credited(c,unit);
            let total=prior.checked_add(qty).ok_or(INVALID)?;
            if rows.insert(unit.to_owned(),(stock,balance,total)).is_some(){return Err(INVALID);}
        }
        let mut at=Vec::new();
        for (unit,(stock,balance,total)) in rows{
            let (s,have)=self.stock_mut(&unit,stock).unwrap();
            *have=balance;
            let site=self.shards.map().site(&unit);
            let shard=self.shards.at_mut(s);
            shard.site_revs.reserve(site);
            if let Some(flows)=shard.regrowth.get_mut(source){flows.insert(unit,total);}
            else{shard.regrowth.insert(source.to_owned(),Table::from([(unit,total)]));}
            note(&mut at,s);
        }
        for s in at{self.shards.at_mut(s).revision+=1;}
        Ok(())
    }

    // 从库存和来源去向重构初始余额，核对停机快照是否少记或多记了一腿。
    pub fn opening_totals(&self,c:&County)->Option<Table<i128>>{
        let mut totals=Table::<i128>::new();
        let mut account=|r:&str,q:i128|{
            let balance=totals.entry(r.into()).or_default();
            *balance=balance.checked_add(q)?;
            Some(())
        };
        for lot in self.opening.values(){account(&lot.resource,lot.qty)?;}
        for owner in self.accounts(){
            for (k,l) in self.held(owner){
                if l.qty<=0||owner!=&l.owner||*k!=format!("{}/{}/{}",l.purpose,l.resource,l.key)
                    ||l.place.as_ref().is_some_and(|p|!c.places.contains_key(p)){return None;}
                account(&l.resource,l.qty)?;
            }
        }
        for (unit,stocks) in self.reserves(){
            for (stock,n) in stocks{
                let src=c.geo.stock_source(unit,stock)?;
                let opening=src.qty.parse::<i128>().ok()?;
                if *n<0||*n>c.regrowth.capacity(src)?||*n>opening.checked_add(self.credited(c,unit))?{return None;}
                account(&src.product,*n)?;
            }
        }
        for (source,rows) in self.shards.iter().flat_map(|s|&s.regrowth){
            if source!=c.regrowth.source()||rows.is_empty(){return None;}
            for (unit,&n) in rows{
                let stock=c.regrowth.credit_stock(unit,n)?;
                let src=c.geo.stock_source(unit,stock)?;
                account(&src.product,-n)?;
            }
        }
        for (k,n) in &self.sum(|s|&s.production){if *n<0{return None;} account(k,-*n)?;}
        for (k,n) in &self.sum(|s|&s.outflow){if *n<0{return None;} account(k,*n)?;}
        totals.retain(|_,n|*n!=0);
        Some(totals)
    }
    pub(crate) fn capacity(c:&County,lot:&Lot,product:&str)->Result<i128,Refusal>{
        if !lot.spendable||lot.good.is_some_and(|g|!c.products.container[g.0]){return Ok(0);}
        match c.items.get(&lot.resource).and_then(|it|it.fits.get(product)){
            Some(Fit::Count(n))=>Ok((*n).into()),
            Some(Fit::Missing(_))=>Err(UNKNOWN),
            None=>Ok(0)
        }
    }

    // 同一持有人、同一落点的器具只排一次。分配按逐件物在前、散货在后，
    // 拿一件取批尾。多批同货需逐批拆腿，或表中有未知容量时交给 contents 原路核算。
    fn fill_at(&self,c:&County,at:&str,lot:&Lot,cache:&mut Table<Vec<crate::index::Good>>){
        let mut vessels=Vec::new();
        let mut amounts=Vec::new();
        for (key,l) in self.owner(&lot.owner).and_then(|owner|self.beside(owner,at)).into_iter().flatten().filter(|(_,l)|l.place==lot.place){
            let Some(g)=l.good else{continue};
            if l.spendable&&c.products.container[g.0]{vessels.push((key,l,g));}
            if c.products.contents[g.0]{
                if amounts.iter().any(|&(k,_)|k==g){return;}
                amounts.push((g,l.qty));
            }
        }
        if vessels.len()<2{return;}
        if vessels.iter().any(|(_,_,g)|c.products.fits[g.0].iter().any(|(k,cap)|
            cap.is_none()&&amounts.iter().any(|(name,_)|name==k))){return;}
        vessels.sort_unstable_by_key(|&(key,l,_)|(l.instance.is_none(),l.instance.as_ref().unwrap_or(key)));
        for (key,l,g) in vessels{
            let mut goods=vec![];
            for (product,capacity) in &c.products.fits[g.0]{
                let Some((_,left))=amounts.iter_mut().find(|(k,_)|k==product) else{continue};
                let per=i128::from(capacity.expect("measured vessel"));
                if *left>per*(l.qty-1){goods.push(*product);}
                *left-=per*l.qty;
            }
            cache.insert(key.clone(),goods);
        }
    }

    // reachable 按持有人连续返回。一个人的全部器具只访问一次外层表，
    // 保留首次遇见的地点、逐批顺序和缺失容量的原始报错时机。
    pub(crate) fn project_vessels(&self,c:&County,lots:&[(&String,&Lot)])->Result<Vec<(usize,crate::index::Good)>,Refusal>{
        let mut out=Vec::new();
        let mut cache=self.packed.borrow_mut();
        let mut vessels=lots.iter().copied().enumerate().filter(|(_,(_,l))|
            l.place.is_some()&&l.good.is_some_and(|g|c.products.container[g.0])).peekable();
        while let Some(&(_,(at,first)))=vessels.peek(){
            let owner=&first.owner;
            if !cache.contains_key(owner){
                let mut row=Table::new();
                self.fill_at(c,at,first,&mut row);
                cache.insert(owner.clone(),row);
            }
            let row=cache.get_mut(owner).unwrap();
            while let Some((index,(key,_)))=vessels.next_if(|(_,(_,l))|&l.owner==owner){
                let compute=||self.contents(c,owner,key,1).map(|legs|
                    legs.iter().map(|leg|c.products.id[&leg.resource]).collect::<Vec<_>>());
                if let Some(goods)=row.get(key){
                    #[cfg(test)]
                    assert_eq!(goods,&compute()?,"stale container {key}");
                    out.extend(goods.iter().map(|&g|(index,g)));
                }else{
                    let goods=compute()?;
                    out.extend(goods.iter().map(|&g|(index,g)));
                    row.insert(key.clone(),goods);
                }
            }
        }
        Ok(out)
    }

    // 与容器分配的排序相同，先逐件物再散货。同批取最后几件，按账户顺序搬里面的货。
    pub fn contents(&self,c:&County,holder:&str,key:&str,count:i128)->Result<Vec<Leg>,Refusal>{
        self.contents_batch(c,holder,&[(key,count)])
    }

    // 盛量仍按原始容器顺序计算。各容器从同一张扣余表取货，不能重复使用前批。
    pub(crate) fn contents_batch(&self,c:&County,holder:&str,containers:&[(&str,i128)])->Result<Vec<Leg>,Refusal>{
        let owner=self.owner(holder).filter(|&o|!self.owners.at(o).spread.is_empty()).ok_or(DENIED)?;
        let mut moves=vec![];
        let mut remaining=std::collections::BTreeMap::new();
        for &(key,count) in containers{
            let row=self.beside(owner,key).ok_or(DENIED)?;
            let lot=row.get(key).ok_or(DENIED)?;
            if !lot.spendable{continue;}
            let Some(item)=c.items.get(&lot.resource).filter(|it|!it.fits.is_empty()) else{continue};
            if count<=0||count>lot.qty{return Err(DENIED);}
            for (product,fit) in &item.fits{
                if matches!(fit,Fit::Count(0)){continue;}
                // 货种编号与资源名一一对应。先比编号，同种货才再比放在哪里。
                let Some(&want)=c.products.id.get(product) else{continue};
                let same=||row.iter().filter(|(_,l)|l.good==Some(want)&&l.place==lot.place);
                let mut held=same().map(|(_,l)|l.qty).sum::<i128>();
                if held==0{continue;}
                let Fit::Count(per)=*fit else{return Err(UNKNOWN);};
                let per=i128::from(per);
                let rank=(lot.instance.is_none(),lot.instance.as_deref().unwrap_or(key));
                // 装不了东西的批次不占容量，不必看它放在哪里。
                for (k,l) in row.iter().filter(|(_,l)|l.spendable&&l.good.is_none_or(|g|c.products.container[g.0])&&l.place==lot.place){
                    if (l.instance.is_none(),l.instance.as_deref().unwrap_or(k.as_str()))<rank{
                        held-=Self::capacity(c,l,product)?*l.qty;
                    }
                }
                let mut left=(held-per*(lot.qty-count)).min(per*count);
                for (k,l) in same(){
                    if left<=0{break;}
                    let balance=remaining.entry(k).or_insert(l.qty);
                    let qty=left.min(*balance);
                    if qty==0{continue;}
                    *balance-=qty;
                    moves.push(Leg{from:Source::Lot(holder.into(),k.clone()),resource:product.clone(),qty,to:None});
                    left-=qty;
                }
                if left>0{return Err(DENIED);}
            }
        }
        Ok(moves)
    }
    fn opening_rows<'a>(c:&County,lots:impl Iterator<Item=&'a Lot>)->Result<Table<Table<Lot>>,Refusal>{
        let mut goods=Table::<Table<Lot>>::new();
        for lot in lots {
            let key = format!("{}/{}/{}", lot.purpose, lot.resource, lot.key);
            let row = goods.entry(lot.owner.clone()).or_default();
            let mut initial=lot.clone();
            initial.wear=lot.instance.as_ref().and_then(|v|c.usage.aged.get(v)).copied();
            if row.insert(key, initial).is_some() { return Err("E-LEDGER-UNBALANCED"); }
        }
        Ok(goods)
    }

    fn opening_core(c:&County)->Result<(&str,i128,&str),Refusal>{
        let core=&c.reshape["core"];
        let resource=core["resource"].as_str().filter(|s|!s.is_empty()).ok_or(INVALID)?;
        let qty=core["count"].as_i64().filter(|&n|n>0).ok_or(INVALID)?;
        let purpose=core["purpose"].as_str().filter(|s|!s.is_empty()&&*s!=c.unmaterialized.purpose.as_str()).ok_or(INVALID)?;
        Ok((resource,i128::from(qty),purpose))
    }

    fn opening_reserve(c:&County)->Result<Table<Lot>,Refusal>{
        // 创世把 place.gridSpaces[0].root 原样编入 reshape.root。这个户头不在县内可达地点中。
        let world_root=c.reshape["root"].as_str().ok_or(INVALID)?;
        if !c.abandoned.contains(world_root)||c.places.contains_key(world_root)
            ||c.residents.contains_key(world_root)||c.visitors.contains_key(world_root){
            return Err(INVALID);
        }
        let (core_resource,core_qty,_)=Self::opening_core(c)?;
        let mut stock=Table::new();
        for lot in &c.opening_stock{
            if lot.key!=c.unmaterialized.open_lot||lot.purpose!=c.unmaterialized.purpose||lot.spendable
                ||lot.qty<=0||lot.instance.is_some()||lot.place.is_some()||lot.wear.is_some()||lot.repairs.is_some()
                ||lot.loose||lot.holding.is_some()||lot.owner!=world_root{return Err(INVALID);}
            if lot.resource==core_resource{
                if lot.qty!=core_qty{return Err(INVALID);}
            }else if !c.items.contains_key(&lot.resource){return Err(INVALID);}
            if stock.insert(lot.resource.clone(),lot.clone()).is_some(){return Err(INVALID);}
        }
        if !stock.contains_key(core_resource){return Err(INVALID);}
        Ok(stock)
    }

    // 把互斥模板拆成实发和封存余量，并用第零日的唯一预留核清每种资源。
    fn opening_commit(c:&County,template:&crate::data::Template)->Result<(Table<Table<Lot>>,Table<Lot>),Refusal>{
        let mut stock=Self::opening_reserve(c)?;
        let (core_resource,core_qty,core_purpose)=Self::opening_core(c)?;
        let claim=format!("{}{}",c.unmaterialized.claim_prefix,template.subject);
        let mut sealed=Table::new();
        let mut pieces=BTreeSet::new();
        let mut core_issued=false;
        for lot in &template.lots{
            let remaining=stock.get_mut(&lot.resource).ok_or(INVALID)?;
            if lot.qty<=0||lot.wear.is_some()||lot.repairs.is_some(){return Err(INVALID);}
            if lot.resource==core_resource{
                if core_issued||lot.qty!=core_qty||lot.purpose!=core_purpose||lot.place.is_some()||lot.instance.is_some(){return Err(INVALID);}
                core_issued=true;
            }else if lot.purpose==core_purpose{return Err(INVALID);}
            if lot.purpose==c.unmaterialized.purpose{
                if lot.owner!=remaining.owner||lot.key!=claim||lot.spendable||lot.loose||lot.place.is_some()
                    ||lot.instance.is_some()||lot.holding.is_some()||sealed.insert(lot.resource.clone(),lot.clone()).is_some(){
                    return Err(INVALID);
                }
            }else if lot.owner!=template.subject
                ||lot.place.as_ref().is_some_and(|p|!c.places.contains_key(p))
                ||lot.instance.as_ref().is_some_and(|id|id.is_empty()||lot.loose||lot.qty!=1||!pieces.insert(id)){
                return Err(INVALID);
            }
            remaining.qty=remaining.qty.checked_sub(lot.qty).filter(|q|*q>=0).ok_or(INVALID)?;
        }
        if !core_issued{return Err(INVALID);}
        if stock.values().any(|row|row.qty!=0){return Err("E-LEDGER-UNBALANCED");}
        let rows=Self::opening_rows(c,template.lots.iter().filter(|l|l.purpose!=c.unmaterialized.purpose))?;
        Ok((rows,sealed))
    }

    // 整笔预核，通过后只剩归片写入与预留的所有权移交。
    pub(crate) fn admit_template(&mut self,c:&County,template:&crate::data::Template)->Result<(),Refusal>{
        let (rows,sealed)=Self::opening_commit(c,template)?;
        let existing:BTreeSet<_>=self.lots().filter_map(|l|l.instance.as_ref()).collect();
        if self.shards.is_part()||self.opening!=Self::opening_reserve(c)?
            ||rows.iter().any(|(name,row)|row.iter().any(|(k,l)|{
                self.peek(name,k).is_some()||l.instance.as_ref().is_some_and(|id|existing.contains(id))
            })){
            return Err("E-LEDGER-UNBALANCED");
        }
        for (name,row) in rows{
            let owner=self.ensure_owner(&name);
            let mut at=Vec::new();
            for (key,mut lot) in row{
                lot.good=c.products.id.get(&lot.resource).copied();
                self.replace(owner,key,Some(lot),&mut at);
            }
            self.changed(owner,&at,true);
        }
        self.opening=sealed;
        Ok(())
    }

    pub fn open(c: &County) -> Result<Self, Refusal> {
        let goods=Self::opening_rows(c,c.inventory.iter())?;
        let mut reserves=Table::<Table<i128>>::new();
        for src in c.sources.values().flatten() {
            let qty = src.qty.parse::<i128>().map_err(|_| UNKNOWN)?;
            let unit = reserves.entry(src.unit.clone()).or_default();
            if unit.insert(src.stock.clone(), qty).is_some_and(|old| old != qty) { return Err("E-LEDGER-UNBALANCED"); }
        }
        let mut book=Self{opening:Self::opening_reserve(c)?,..Default::default()};
        book.load(goods,Table::new(),ShardLedger{reserves:reserves.into_iter().collect(),..Default::default()});
        book.restore_indexes(c);
        Ok(book)
    }

    // 整户的货。只看随身或脚下的改用 within，家人在别处放着的货不必都在手。
    pub fn held(&self, owner: &str) -> impl Iterator<Item=(&String, &Lot)> {
        assert!(self.owner(owner).is_none_or(|o|self.whole(o)),"{CROSS_CLUSTER_VIOLATION} {owner}");
        self.row(owner).iter().inspect(|(k,l)|assert!(self.covers(l),"{CROSS_CLUSTER_VIOLATION} {}/{k}",l.owner))
    }
    // 这一户随身的和放在此地的，按批次键升序。人不在手时只剩放在此地的。
    pub(crate) fn within<'a>(&'a self,owner:&'a str,place:&'a str)->impl Iterator<Item=(&'a String,&'a Lot)>+use<'a>{
        let (near,owner)=(self.shards.here(place),self.owner(owner));
        let here=self.shards.map().of(place);
        let away=owner.map(|o|self.base(o)).filter(|&s|s!=here);
        let row=move |shard:&'a ShardLedger|shard.rows.get(owner?);
        Merged::of(row(near).into_iter().chain(away.and_then(|s|row(self.shards.get(s)?))).map(|row|row.iter()))
            .filter(move |(_,l)|l.place.as_deref().is_none_or(|p|p==place)&&self.covers(l))
    }

    // 随身的货，带批次键。
    pub(crate) fn in_hand<'a>(&'a self,owner:&str)->impl Iterator<Item=(&'a String,&'a Lot)>{
        self.on_person(owner).into_iter().flatten().filter(|(_,lot)|lot.place.is_none())
    }
    pub fn carried<'a>(&'a self, owner: &str) -> impl Iterator<Item=&'a Lot> {self.in_hand(owner).map(|(_,lot)|lot)}

    pub fn mass(&self, c: &County, id: &str) -> i128 {
        self.carried(id).filter_map(|lot| Some(lot.qty * c.products.mass[lot.good?.0] as i128)).sum()
    }

    pub fn room(&self, c: &County, id: &str, product: &str, skip: Option<&str>) -> Result<i128, Refusal> {
        Self::space(c,product,self.on_person(id).into_iter().flatten().filter(|(k,_)|Some(k.as_str())!=skip).map(|(_,l)|l))
    }
    fn space<'a>(c:&County,product:&str,lots:impl Iterator<Item=&'a Lot>)->Result<i128,Refusal>{
        let mut room = 0;
        let good=c.products.id.get(product).copied();
        for lot in lots.filter(|l|l.place.is_none()) {
            if let (Some(g),Some(want))=(lot.good,good){
                if let Some((_,capacity))=c.products.fits[g.0].iter().filter(|_|lot.spendable).find(|(k,_)|*k==want){
                    room+=lot.qty*i128::from(capacity.ok_or(UNKNOWN)?);
                }
                if g==want{room-=lot.qty;}
            }else{
                room+=lot.qty*Self::capacity(c,lot,product)?;
                if lot.resource==product{room-=lot.qty;}
            }
        }
        Ok(room)
    }

    pub fn reachable<'a>(&'a self, actor: &str, body: &Body, place: &str, home:Option<&str>) -> Vec<(&'a String, &'a Lot)> {
        let n=1+if home==Some(place){body.household.len()}else{0};
        let mut small=[Row{first:None,rest:None};4];
        let mut large;
        let rows=if n<=small.len(){
            for (i,holder) in Self::read_accounts(actor,body,place,home).enumerate(){small[i]=self.row(holder);}
            &small[..n]
        }else{large=Self::read_accounts(actor,body,place,home).map(|holder|self.row(holder)).collect::<Vec<_>>();large.as_mut_slice()};
        // 一次申请够用的容量，不逐户扩。
        let mut out:Vec<(&String,&Lot)>=Vec::with_capacity(rows.iter().filter_map(|row|row.first).map(|row|row.len()).sum());
        // 首户是本人，随身货也可取。其余各户只取放在此地的。
        for (k,row) in rows.iter().copied().enumerate(){
            let here=|(_,l):&(&'a String,&'a Lot)|l.spendable&&l.place.as_deref().map_or(k==0,|p|p==place);
            let Some(rest)=row.rest else{
                out.extend(row.first.into_iter().flatten().filter(here));
                continue;
            };
            // 货散在几片的户只问两片：放在此地的归此地那片，本人随身的归本人所在那片。
            let near=self.shards.map().of(place);
            let at=|s:ShardId|self.shards.at(s).rows.get(rest.owner);
            let mine=(k==0).then(||self.base(rest.owner)).filter(|&s|s!=near).and_then(at);
            out.extend(Merged::of(at(near).into_iter().chain(mine).map(|row|row.iter())).filter(here));
        }
        out
    }

    #[cfg(test)]
    pub fn speed(&self, c: &County, id: &str, body: &Body) -> i64 {
        body.motion(c,None).speed(&c.parameters.speed,c.scale,self.mass(c,id))
    }

    // 先在受影响的账户副本上逐腿核验。任何一步失败都不会把部分结果写回账本。
    pub fn post(&mut self, c: &County, legs: &[Leg]) -> Result<(), Refusal> {
        self.post_partition(c,legs,None)
    }

    // 分区指令只能由约定写者签发。锁、退和交付均沿用同一份暂存及守恒检查。
    pub(crate) fn post_partition(&mut self,c:&County,legs:&[Leg],partition:Option<crate::game::Partition>)->Result<(),Refusal>{
        self.post_checked(c,legs,partition,true)
    }

    pub(crate) fn check_post(&mut self,c:&County,legs:&[Leg])->Result<(),Refusal>{
        self.post_checked(c,legs,None,false)
    }

    fn post_checked(&mut self,c:&County,legs:&[Leg],partition:Option<crate::game::Partition>,commit:bool)->Result<(),Refusal>{
        if legs.iter().any(|leg|matches!(leg.from,Source::Craft)&&!c.craftable(&leg.resource)){return Err(INVALID);}
        self.settle(c,legs,partition,commit)
    }

    fn settle(&mut self,c:&County,legs:&[Leg],partition:Option<crate::game::Partition>,commit:bool)->Result<(),Refusal>{
        if self.shards.is_part(){self.admit(legs)?;}
        if let (true,[Leg{from,resource,qty,to:None}])=(commit,legs){
            if *qty<=0{return Err(INVALID);}
            let (s,row)=match from{
                Source::Lot(name,key)=>{
                    let owner=self.owner(name).ok_or(DENIED)?;
                    let s=self.find(owner,key).ok_or(DENIED)?;
                    (s,Consumed::Lot(owner))
                }
                Source::Field(unit,_)=>{
                    let &(s,i)=self.units.get(unit).ok_or(UNKNOWN)?;
                    (s,Consumed::Field(i))
                }
                Source::Craft=>return Err(INVALID),
            };
            let (map,shard)=self.shards.with_map(s);
            let packing=shard.consume(c,map,from,row,resource,qty)?;
            match row{
                Consumed::Lot(owner)=>{self.tidy(owner,false);self.changed(owner,&[s],packing);}
                Consumed::Field(_)=>self.shards.at_mut(s).revision+=1,
            }
            return Ok(());
        }
        // 临时行借用本笔指令的户名。写入新户时才为户名分配空间。
        let mut staged = std::collections::BTreeMap::new();
        let mut drawn=LotDraft::default();
        let mut from_stock = Table::<Table<i128>>::new();
        // 流水记在货物离开或产出的那一片。
        let mut out = std::collections::BTreeMap::<(ShardId,&str),i128>::new();
        let mut made = std::collections::BTreeMap::<(ShardId,&str),i128>::new();
        let mut check = Vec::new();
        for leg in legs {
            if leg.qty <= 0 { return Err(INVALID); }
            let good = &leg.resource;
            let mut piece = match &leg.from {
                Source::Lot(owner,key) => {
                    let row=staged.entry(owner.as_str()).or_insert_with(||stage(self.row(owner)));
                    let i=row.binary_search_by(|b|b.key.as_ref().cmp(key)).map_err(|_|DENIED)?;
                    let slot=&mut row[i].lot;
                    let lot=slot.as_deref().ok_or(DENIED)?;
                    if !(lot.spendable || partition.as_ref().is_some_and(|p|p.unlocks(owner,key)&&lot.purpose==c.parameters.escrow)) || lot.resource != *good || lot.qty < leg.qty || (!lot.loose && lot.qty != leg.qty) {
                        return Err(DENIED);
                    }
                    if lot.qty==leg.qty{
                        slot.take().unwrap().own()
                    }else{
                        let part=lot.clone();
                        slot.as_mut().unwrap().edit().qty-=leg.qty;
                        part
                    }
                }
                src => {
                    match src {
                        Source::Field(unit, stock) => {
                            let available = self.stocks(unit).and_then(|r| r.get(stock)).ok_or(UNKNOWN)?;
                            let delta = from_stock.entry(unit.clone()).or_default().entry(stock.clone()).or_default();
                            *delta += leg.qty;
                            if *delta > *available { return Err(DENIED); }
                        }
                        Source::Craft => {
                            let s=leg.to.as_ref().map_or(ShardId(0),|(owner,place)|self.home(owner,place.as_ref()).0);
                            *made.entry((s,good.as_str())).or_default() += leg.qty;
                        }
                        _ => unreachable!(),
                    }
                    Lot { good:c.products.id.get(good).copied(), owner: String::new(), purpose: c.parameters.outfit["purpose"].as_str().ok_or(UNKNOWN)?.into(),
                        resource: good.clone(), key: String::new(), instance: None, holding: None, repairs:None,wear:None, place: None,
                        spendable: true, loose: true, qty: leg.qty }
                }
            };
            if let Some((owner,place)) = &leg.to {
                if piece.place.is_none() && !piece.owner.is_empty() {
                    if let Source::Lot(from,_)=&leg.from{check.push(from.as_str());}
                }
                if place.is_none() { check.push(owner.as_str()); }
                piece.qty = leg.qty;
                piece.owner.clone_from(owner);
                piece.place.clone_from(place);
                let site=||place.as_ref().and_then(|p|self.shards.map().site(p)).unwrap_or_else(||self.seat(owner));
                let row=staged.entry(owner.as_str()).or_insert_with(||stage(self.row(owner)));
                if matches!(leg.from,Source::Craft)&&c.usage.rules.contains_key(good){
                    let count=usize::try_from(piece.qty).map_err(|_|INVALID)?;
                    for _ in 0..count{
                        let site=site();
                        let next=self.ids.draft_lot(site,&mut drawn).ok_or(INVALID)?;
                        let (lot_key,instance)=c.usage.crafted_at(good,site,next).ok_or(UNKNOWN)?;
                        let mut one=piece.clone();
                        one.qty=1;one.loose=false;one.key=lot_key;one.instance=Some(instance);
                        one.holding=if place.is_none(){Some(c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?.into())}else{None};
                        let key=row_key(&one.purpose,&one.resource,&one.key);
                        match row.binary_search_by(|b|b.key.as_ref().cmp(&key)){
                            Ok(_)=>return Err(INVALID),
                            Err(i)=>row.insert(i,Batch{key:Cow::Owned(key),lot:Some(Held::New(Box::new(one)))}),
                        }
                    }
                    continue;
                }
                let locked=partition.as_ref().is_some_and(|change|change.apply(c,leg,&mut piece));
                if piece.loose && !locked {
                    if let Some(lot)=row.iter_mut().filter_map(|b|b.lot.as_mut()).find(|l|l.loose&&l.resource==*good&&l.purpose==piece.purpose&&l.place==*place){
                        let lot=lot.edit();
                        lot.qty = lot.qty.checked_add(piece.qty).ok_or(INVALID)?;
                        continue;
                    }
                    let site=site();
                    let next=self.ids.draft_lot(site,&mut drawn).ok_or(INVALID)?;
                    piece.key = numbered("b",site,next);
                }
                let key = row_key(&piece.purpose,&piece.resource,&piece.key);
                match row.binary_search_by(|b|b.key.as_ref().cmp(&key)){
                    Ok(i) if row[i].lot.is_some()=>return Err("E-LEDGER-UNBALANCED"),
                    Ok(i)=>row[i].lot=Some(Held::New(Box::new(piece))),
                    Err(i)=>row.insert(i,Batch{key:Cow::Owned(key),lot:Some(Held::New(Box::new(piece)))}),
                }
            } else {
                let s=match &leg.from{
                    Source::Lot(owner,_)=>self.home(owner,piece.place.as_ref()).0,
                    Source::Field(unit,_)=>self.shards.map().of(unit),
                    Source::Craft=>ShardId(0),
                };
                *out.entry((s,good.as_str())).or_default() += leg.qty;
            }
        }
        check.sort_unstable();
        check.dedup();
        for holder in check {
            let lots=||staged[holder].iter().filter_map(|b|b.lot.as_deref());
            for lot in lots().filter(|l|l.place.is_none()) {
                if lot.good.is_some_and(|g|c.products.vessel[g.0])
                    && Self::space(c,&lot.resource,lots())? < 0 { return Err(DENIED); }
            }
        }
        if !commit{return Ok(());}
        let packing=legs.iter().any(|leg|c.products.id.get(&leg.resource).is_none_or(|g|c.products.packing_input[g.0]));
        let changes:Vec<_>=staged.into_iter().map(|(owner,row)|{
            let edits:Vec<_>=row.into_iter().filter_map(|b|match b.lot{
                Some(Held::Old(_))=>None,
                Some(Held::New(l))=>Some((b.key.into_owned(),Some(l))),
                None=>Some((b.key.into_owned(),None)),
            }).collect();
            (owner,edits)
        }).collect();
        for (owner,edits) in changes {
            let slot=self.ensure_owner(owner);
            let mut at=Vec::new();
            for (key,change) in edits{self.replace(slot,key,change.map(|l|*l),&mut at);}
            self.tidy(slot,false);
            self.changed(slot,&at,packing);
        }
        self.ids.settle_lots(drawn);
        let mut at=Vec::new();
        for (unit, stocks) in from_stock {
            let site=self.shards.map().site(&unit);
            for (stock, qty) in stocks {
                let (s,have)=self.stock_mut(&unit,&stock).unwrap();
                *have-=qty;
                self.shards.at_mut(s).site_revs.reserve(site);
                note(&mut at,s);
            }
        }
        for ((s,id), qty) in out {*self.shards.at_mut(s).outflow.entry(id.to_owned()).or_default() += qty;note(&mut at,s);}
        for ((s,id), qty) in made {*self.shards.at_mut(s).production.entry(id.to_owned()).or_default() += qty;note(&mut at,s);}
        for s in at{self.shards.at_mut(s).revision+=1;}
        Ok(())
    }
}
fn note(at:&mut Vec<ShardId>,s:ShardId){if !at.contains(&s){at.push(s);}}

#[derive(Clone, Serialize,serde::Deserialize)]
pub enum Source {
    Lot(String,String),
    Field(String,String),
    Craft,
}

#[derive(Clone, Serialize,serde::Deserialize)]
pub struct Leg {
    pub from: Source,
    pub resource: String,
    pub qty: i128,
    pub to: Option<(String,Option<String>)>,
}

#[cfg(test)]
mod settlement;

// 测试读口。各片合成原来的一张表，按名升序。
#[cfg(test)]
pub(crate) struct Accounts<'a>(std::collections::BTreeMap<&'a str,(&'a String,Row<'a>)>);
#[cfg(test)]
impl<'a> Accounts<'a>{
    pub(crate) fn get(&self,id:&str)->Option<&Row<'a>>{self.0.get(id).map(|r|&r.1)}
    pub(crate) fn values(&self)->impl Iterator<Item=&Row<'a>>{self.0.values().map(|r|&r.1)}
    pub(crate) fn is_empty(&self)->bool{self.0.is_empty()}
}
#[cfg(test)]
impl<'a> IntoIterator for Accounts<'a>{
    type Item=(&'a String,Row<'a>);
    type IntoIter=std::collections::btree_map::IntoValues<&'a str,Self::Item>;
    fn into_iter(self)->Self::IntoIter{self.0.into_values()}
}
#[cfg(test)]
impl<'a> std::ops::Index<&str> for Accounts<'a>{
    type Output=Row<'a>;
    fn index(&self,id:&str)->&Row<'a>{&self.0[id].1}
}
#[cfg(test)]
impl<'a> Row<'a>{
    pub(crate) fn values(&self)->impl Iterator<Item=&'a Lot>+use<'a>{self.iter().map(|(_,l)|l)}
    pub(crate) fn contains_key(&self,key:&str)->bool{self.get(key).is_some()}
}
#[cfg(test)]
impl std::ops::Index<&str> for Row<'_>{
    type Output=Lot;
    fn index(&self,key:&str)->&Lot{self.get(key).expect("known lot")}
}

#[cfg(test)]
impl Ledger{
    pub(crate) fn goods(&self)->Accounts<'_>{Accounts(self.accounts().map(|owner|(owner.as_str(),(owner,self.row(owner)))).collect())}
    pub(crate) fn outflow(&self)->&Table<i128>{Box::leak(Box::new(self.sum(|s|&s.outflow)))}
    pub(crate) fn production(&self)->&Table<i128>{Box::leak(Box::new(self.sum(|s|&s.production)))}
    fn ground(&self)->Table<BTreeSet<(String,String)>>{self.shards.iter().flat_map(|s|s.ground.clone()).collect()}
    // 逐片换下地面索引，再原样换回。
    fn swap_ground(&mut self,ground:&mut Vec<Table<BTreeSet<(String,String)>>>){
        ground.resize_with(self.shards.map().len(),Table::new);
        for (shard,ground) in self.shards.iter_mut().zip(ground){std::mem::swap(&mut shard.ground,ground);}
    }
    fn corrupt_lot(&mut self,find:impl Fn(&Lot)->bool)->&mut Lot{
        let (owner,key)=self.accounts().find_map(|o|self.held(o).find(|(_,l)|find(l)).map(|(k,_)|(o.clone(),k.clone()))).unwrap();
        self.lot_mut(&owner,&key).unwrap().1
    }
    // 某片实存的批次：户名、批次键、是否随身。
    pub(crate) fn stored(&self,s:ShardId)->BTreeSet<(String,String,bool)>{
        self.shards.at(s).rows.iter().flat_map(|(o,row)|{let name=self.owners.name(o);row.iter().map(move |(k,l)|(name.clone(),k.clone(),l.place.is_none()))}).collect()
    }
    pub(crate) fn revisions(&self,s:ShardId)->&SiteRevisions{&self.shards.at(s).site_revs}
    // 测试布场专用。把固定设施换成同一件可搬实物时登记来源，不放宽正式过账的来源名单。
    pub(crate) fn lay_fixture(&mut self,c:&County,owner:&str,place:&str,resource:&str){
        self.restore_indexes(c);
        self.settle(c,&[Leg{from:Source::Craft,resource:resource.into(),qty:1,to:Some((owner.into(),Some(place.into())))}],None,true).unwrap();
    }
    pub(crate) fn corrupt_reserve(&mut self,unit:&str,stock:&str){
        *self.stock_mut(unit,stock).unwrap().1+=1;
    }
    pub(crate) fn corrupt_quantity(&mut self){
        self.corrupt_lot(|_|true).qty+=1;
    }
}

#[cfg(test)]
mod audit{
    use super::*;
    use std::path::Path;

    #[test]
    fn real_repairs_require_consumption_and_preserve_the_piece(){
        let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut d).unwrap();
        let mut g=crate::game::Game::new(&c);
        g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
        for _ in 0..45{
            assert_eq!(g.step(&c,c.day)["result"],"ok");
            if g.metrics.repairs==0{continue;}
            g.verify_invariants(&c).unwrap();
            let clean=serde_json::to_vec(g.ledger()).unwrap();
            let lot=g.ledger().goods().values().flat_map(|r|r.values()).find(|l|l.repairs.is_some()).unwrap();
            let piece=lot.instance.as_ref().unwrap();
            let rule=&c.usage.rules[&lot.resource];
            let recipe=rule.mend.as_ref().unwrap();
            let r=&c.recipes[recipe];
            let input=r.inputs.iter().flatten().find(|o|o.consumed).unwrap();
            let mat=c.products.name(c.products.physical[&input.items[0]]);
            let charges=g.metrics.transformed.iter().filter(|(name,k,_)|name==recipe&&k==mat).map(|(_,_,q)|*q).sum::<i128>();
            assert!(charges>=i128::from(input.qty)&&g.ledger().outflow()[mat]>=charges);
            assert!(c.usage.aged.contains_key(piece));
            println!("REPAIR piece={piece} recipe={recipe} material={mat} charged={charges} wear={:?}",lot.wear);
            for count in [None,Some(lot.repairs.unwrap()+1)]{
                let mut bad:Ledger=serde_json::from_slice(&clean).unwrap();
                bad.restore_indexes(&c);
                bad.verify(&c,None).unwrap();
                bad.corrupt_lot(|l|l.owner==lot.owner&&l.instance==lot.instance).repairs=count;
                assert!(bad.verify(&c,None).is_err());
            }
            return;
        }
        panic!("no completed repair");
    }

    #[test]
    fn crafting_only_issues_registered_products_and_residues(){
        let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut d).unwrap();
        let mut book=Ledger::open(&c).unwrap();
        let (owner,r)=c.residents.iter().next().unwrap();
        let leg=|name:&str|Leg{from:Source::Craft,resource:name.into(),qty:1,to:Some((owner.clone(),Some(r.place.clone())))};
        let mut lawful=BTreeSet::new();
        for out in c.recipes.values().flat_map(|r|&r.outputs){
            lawful.insert(out.resource.as_str());
            lawful.extend(out.broken.as_ref().map(|(residue,_)|residue.as_str()));
        }
        for rule in c.usage.rules.values(){
            lawful.extend(rule.salvage.as_deref());
            if !rule.into.is_empty(){lawful.insert(&rule.into);}
        }
        let known=lawful.iter().next().unwrap().to_string();
        // 村里的固定工具、原料和货币都不能凭创制腿登账，掺在合法产物里也整笔拒绝。
        let tool=c.items.iter().find(|(k,it)|!lawful.contains(k.as_str())&&c.places.values().any(|p|p.tools.contains(&it.item))).unwrap().0;
        let coin=c.items.iter().find(|(_,it)|it.medium).unwrap().0;
        let raw=&c.sources.values().flatten().next().unwrap().product;
        let before=serde_json::to_vec(&book).unwrap();
        for name in [tool,coin,raw,"","res_unregistered"]{
            assert_eq!(book.post(&c,&[leg(name)]),Err(INVALID),"{name}");
            assert_eq!(book.check_post(&c,&[leg(&known),leg(name)]),Err(INVALID),"{name}");
            assert_eq!(book.post(&c,&[leg(&known),leg(name)]),Err(INVALID),"{name}");
        }
        assert_eq!(serde_json::to_vec(&book).unwrap(),before);
        for name in lawful{
            book.post(&c,&[leg(name)]).unwrap();
            assert_eq!(book.production()[name],1,"{name}");
        }
        book.verify(&c,None).unwrap();
    }

    #[test]
    fn ground_packing_and_money_are_verified_against_source_rows(){
        let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut d).unwrap();
        let mut ledger=Ledger::open(&c).unwrap();
        ledger.verify(&c,None).unwrap();
        let mut old=Vec::new();ledger.swap_ground(&mut old);
        assert!(ledger.verify(&c,None).unwrap_err().contains("ground"));
        ledger.swap_ground(&mut old);
        let (owner,key)=ledger.ground().values().flatten().find(|(owner,key)|{
            let l=&ledger.goods()[owner][key];
            l.good.is_some_and(|g|c.products.container[g.0])&&ledger.contents(&c,owner,key,1).is_ok()
        }).unwrap().clone();
        let vessel=ledger.goods()[&owner][&key].clone();
        ledger.project_vessels(&c,&[(&key,&vessel)]).unwrap();
        ledger.verify(&c,None).unwrap();
        ledger.packed.get_mut().get_mut(&owner).unwrap().get_mut(&key).unwrap().push(vessel.good.unwrap());
        assert_eq!(ledger.verify(&c,None).unwrap_err(),"packed contents");
        ledger.packed.get_mut().clear();
        let coin=ledger.corrupt_lot(
            |lot|c.items.get(&lot.resource).is_some_and(|it|it.medium));
        coin.qty+=1;
        assert!(ledger.verify(&c,None).unwrap_err().contains("balance"));
    }
}
