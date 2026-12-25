use crate::{body::{Body, Table}, data::{County,Fit}, index::Person};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::borrow::Cow;

pub type Refusal = &'static str;
pub const DENIED: Refusal = "E-ACT-PRECONDITION";
pub fn precondition(code:Refusal)->bool{code==DENIED||code.starts_with("why_")}
pub const UNKNOWN: Refusal = "E-DIM-UNKNOWN-READ";
pub const INVALID: Refusal = "E-EFF-PARAM";

#[derive(Deserialize, Serialize, Clone)]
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

// 账本仍只有一份。按持有人或源单元查询走散列表，户内选批固定按键序。
// 全账遍历、存档及恢复校验都保留原来的两层字典序。
#[derive(Deserialize)]
#[serde(transparent)]
pub struct Accounts<T>(crate::index::NameMap<String,Table<T>>);
impl<T> Default for Accounts<T>{
    fn default()->Self{Self(Default::default())}
}
impl<T> Accounts<T>{
    pub fn get(&self,id:&str)->Option<&Table<T>>{self.0.get(id)}
    fn get_mut(&mut self,id:&str)->Option<&mut Table<T>>{self.0.get_mut(id)}
    fn insert(&mut self,id:String,row:Table<T>){self.0.insert(id,row);}
    fn remove(&mut self,id:&str)->Option<Table<T>>{self.0.remove(id)}
    fn entry(&mut self,id:String)->std::collections::hash_map::Entry<'_,String,Table<T>>{self.0.entry(id)}
    pub fn values(&self)->impl Iterator<Item=&Table<T>>{self.into_iter().map(|(_,row)|row)}
    fn iter_mut(&mut self)->impl Iterator<Item=(&String,&mut Table<T>)>{
        let mut rows:Vec<_>=self.0.iter_mut().collect();
        rows.sort_unstable_by(|a,b|a.0.cmp(b.0));
        rows.into_iter()
    }
    pub fn is_empty(&self)->bool{self.0.is_empty()}
}
impl<'a,T> IntoIterator for &'a Accounts<T>{
    type Item=(&'a String,&'a Table<T>);
    type IntoIter=std::vec::IntoIter<Self::Item>;
    fn into_iter(self)->Self::IntoIter{
        let mut rows:Vec<_>=self.0.iter().collect();
        rows.sort_unstable_by(|a,b|a.0.cmp(b.0));
        rows.into_iter()
    }
}
impl<T> std::ops::Index<&str> for Accounts<T>{
    type Output=Table<T>;
    fn index(&self,id:&str)->&Table<T>{&self.0[id]}
}
impl<T:Serialize> Serialize for Accounts<T>{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.collect_map(self)}
}

// 户名只在账本内换成编号，用来取修订数。只按名查，不遍历，也不进入存档。
// 编号按开户先后发，读档时按户名重发。用它排序会使连续运行与读档续跑次序不同，所以不给 Ord。
#[derive(Copy,Clone,PartialEq,Eq,Hash,Debug)]
pub struct Owner(u32);
#[derive(Default)]
struct OwnerIndex{
    names:Vec<String>,
    by_name:crate::index::NameMap<String,u32>,
}

#[derive(Serialize, Default,serde::Deserialize)]
pub struct Ledger {
    // 账户以持有人和批次索引。来源共用底层存量单元，多个取用点不复制余额。
    goods: Accounts<Lot>,
    reserves: Accounts<i128>,
    // 来源 → 存量单元 → 累计流入件数。产品由地块的取用配对确定。
    regrowth: Table<Table<i128>>,
    outflow: Table<i128>,
    production: Table<i128>,
    next: u64,
    issued:Table<u64>,
    #[serde(skip)]
    ground: Table<BTreeSet<(String,String)>>,
    #[serde(skip)]
    owners:OwnerIndex,
    // 挂单的交货腿只依赖挂单人的账户。与 owners 等长，开户时一起变长。
    #[serde(skip)]
    versions:Vec<u64>,
    #[serde(skip)]
    revision:u64,
    // 仅缓存放在脚下的器具拿起一件时会带出的货种。器具和可盛物的每次变动都失效。
    #[serde(skip)]
    packed:std::cell::RefCell<crate::index::NameMap<String,Table<Vec<crate::index::Good>>>>,
    // 户名 → 正从该户取料做工的人。只按户名查，不遍历。
    #[serde(skip)]
    watchers:crate::index::NameMap<String,BTreeSet<Person>>,
    // 人 → 登记过的各户，收工时据此撤登记。
    #[serde(skip)]
    watching:std::collections::BTreeMap<Person,Vec<String>>,
    // 自上次取走后所读各户有过变动的做工者。允许残留已收工的人，由取用方过滤。
    #[serde(skip)]
    pending:BTreeSet<Person>,
}

// 单笔事务内保留原有批次的字典序，仅复制被改的批次。空位留到提交时再删。
struct Batch<'a>{
    key:Cow<'a,str>,
    lot:Option<Cow<'a,Lot>>,
}
fn stage<'a>(goods:&'a Accounts<Lot>,owner:&str)->Vec<Batch<'a>>{
    let Some(row)=goods.get(owner) else{return vec![]};
    row.iter().map(|(key,l)|Batch{key:Cow::Borrowed(key),lot:Some(Cow::Borrowed(l))}).collect()
}

impl Ledger {
    pub(crate) fn post_take(&mut self,c:&County,id:&str,legs:&[Leg],day:i64,wear:crate::wear::Wear)->Result<(),Refusal>{
        let (issued,updates,split)=wear.parts();
        self.post(c,legs)?;
        if updates.is_empty()&&split.is_empty(){return Ok(());}
        let row=self.goods.get_mut(id).expect("worn vessels");
        for (key,left) in updates{Self::set_durability(row,key.as_str(),left,day);}
        if !split.is_empty(){self.issued.insert(id.into(),issued);}
        for (key,dest,lot) in split{
            let source=row.get_mut(&key).unwrap();
            source.qty-=1;
            if source.qty==0{row.remove(&key);}
            row.insert(dest,lot);
        }
        self.changed(id,true);
        Ok(())
    }

    fn set_durability(row:&mut Table<Lot>,key:&str,left:i64,day:i64){
        row.get_mut(key).expect("verified piece").wear=Some((left,day));
    }

    // 用损与同次加工、采收的分录共同提交。任何一腿被拒，耐久与持有边均未写入。
    pub(crate) fn post_use(&mut self,c:&County,mut legs:Vec<Leg>,day:i64,used:&[(String,String,i64)],home:Option<(&str,&str)>)
        ->Result<Vec<(String,String,String)>,Refusal>{
        let mut changes=Vec::new();
        let mut losses=Vec::new();
        for (index,(owner,key,times)) in used.iter().enumerate(){
            if used[..index].iter().any(|(o,k,_)|o==owner&&k==key){return Err(INVALID);}
            let l=self.goods.get(owner).and_then(|r|r.get(key)).ok_or(DENIED)?;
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
        for (owner,key,left) in changes{
            Self::set_durability(self.goods.get_mut(owner).unwrap(),key,left,day);
            self.changed(owner,false);
        }
        Ok(losses)
    }

    // 修补不另造一件。先预核原件和实料，再一次过账；保留上次实际磨损日。
    pub(crate) fn mend(&mut self,c:&County,legs:&[Leg],piece:&(String,String,i64),restore:i64)->Result<String,Refusal>{
        let (owner,key,_)=piece;
        let l=self.goods.get(owner).and_then(|r|r.get(key)).ok_or(DENIED)?;
        let name=l.resource.clone();
        let (left,day)=l.wear.ok_or(DENIED)?;
        if !l.spendable||l.instance.is_none()||restore<=0||left>c.usage.rules[&name].threshold||legs.is_empty()
            ||legs.iter().any(|leg|leg.to.is_some()||!matches!(&leg.from,Source::Lot(o,k) if o!=owner||k!=key)){return Err(DENIED);}
        let next=left.checked_add(restore).filter(|n|*n<=c.scale).ok_or(INVALID)?;
        let count=l.repairs.unwrap_or(0).checked_add(1).ok_or(INVALID)?;
        self.post(c,legs)?;
        let row=self.goods.get_mut(owner).unwrap();
        Self::set_durability(row,key,next,day);
        row.get_mut(key).unwrap().repairs=Some(count);
        self.changed(owner,false);
        Ok(name)
    }

    pub(crate) fn is_pristine(&self)->bool{
        self.goods.is_empty()&&self.reserves.is_empty()&&self.regrowth.is_empty()&&self.outflow.is_empty()&&self.production.is_empty()
            &&self.next==0&&self.issued.is_empty()&&self.ground.is_empty()&&self.owners.names.is_empty()&&self.versions.is_empty()
            &&self.revision==0&&self.packed.borrow().is_empty()
            &&self.watchers.is_empty()&&self.watching.is_empty()&&self.pending.is_empty()
    }

    // 取料户的唯一判据。本人在前，在家时再加同户各账户。
    pub(crate) fn read_accounts<'a>(actor:&'a str,body:&'a Body,place:&str,home:Option<&str>)->impl Iterator<Item=&'a str>+use<'a>{
        let shared=if home==Some(place){body.household.as_slice()}else{&[]};
        std::iter::once(actor).chain(shared.iter().map(String::as_str))
    }
    // 新登记者一律待核，开工和读档后的首次重核都会查到他。
    pub(crate) fn watch(&mut self,i:Person,accounts:Vec<String>){
        for owner in &accounts{self.watchers.entry(owner.clone()).or_default().insert(i);}
        self.watching.insert(i,accounts);
        self.pending.insert(i);
    }
    pub(crate) fn unwatch(&mut self,i:Person){
        for owner in self.watching.remove(&i).into_iter().flatten(){
            if let Some(readers)=self.watchers.get_mut(&owner){
                readers.remove(&i);
                if readers.is_empty(){self.watchers.remove(&owner);}
            }
        }
    }
    pub(crate) fn clear_watch(&mut self){
        self.watchers.clear();
        self.watching.clear();
        self.pending.clear();
    }
    pub(crate) fn take_pending(&mut self)->BTreeSet<Person>{std::mem::take(&mut self.pending)}
    pub(crate) fn requeue(&mut self,rest:BTreeSet<Person>){self.pending.extend(rest);}
    // 正反两张登记表都须与按当刻状态重建的结果相同。
    pub(crate) fn watches(&self,expected:std::collections::BTreeMap<Person,Vec<String>>)->bool{
        let mut readers=crate::index::NameMap::<String,BTreeSet<Person>>::default();
        for (&i,owners) in &expected{
            for owner in owners{readers.entry(owner.clone()).or_default().insert(i);}
        }
        self.watching==expected&&self.watchers==readers
    }
    // 每个改动 goods 的写口都经 changed 或 index_owner 走到这里。
    fn mark(&mut self,owner:&str){
        if let Some(readers)=self.watchers.get(owner){self.pending.extend(readers.iter().copied());}
    }

    // 一户的货逐批读走 held。整张表不外借，日后按地点分开存放时调用处不用改。
    pub(crate) fn lot(&self,owner:&str,key:&str)->Option<&Lot>{self.goods.get(owner)?.get(key)}
    pub(crate) fn has_account(&self,owner:&str)->bool{self.goods.get(owner).is_some()}
    // 账上各户，按户名升序。
    pub(crate) fn accounts(&self)->impl Iterator<Item=&String>{(&self.goods).into_iter().map(|(owner,_)|owner)}
    // 全县货批，先按户名、再按批次键升序。
    pub(crate) fn lots(&self)->impl Iterator<Item=&Lot>{self.accounts().flat_map(|owner|self.held(owner)).map(|(_,l)|l)}
    #[cfg(test)]
    pub(crate) fn goods(&self)->&Accounts<Lot>{&self.goods}
    pub(crate) fn reserves(&self)->&Accounts<i128>{&self.reserves}
    pub(crate) fn credited(&self,c:&County,unit:&str)->i128{
        self.regrowth.get(c.regrowth.source()).and_then(|r|r.get(unit)).copied().unwrap_or(0)
    }
    pub(crate) fn issued(&self)->&Table<u64>{&self.issued}
    pub(crate) fn revision(&self)->u64{self.revision}
    #[cfg(test)]
    pub(crate) fn outflow(&self)->&Table<i128>{&self.outflow}
    #[cfg(test)]
    pub(crate) fn production(&self)->&Table<i128>{&self.production}

    pub(crate) fn restore_indexes(&mut self,c:&County){self.restore_owners(c,&[]);}
    // 已开的户保留编号，只清修订数。新读入的账本没有旧编号，全部按名升序开户。
    pub(crate) fn restore_owners(&mut self,c:&County,people:&[String]){
        for l in self.goods.iter_mut().flat_map(|(_,row)|row.values_mut()){
            l.good=c.products.id.get(&l.resource).copied();
        }
        let names:BTreeSet<_>=self.goods.0.keys().chain(people).cloned().collect();
        for name in &names{self.ensure_owner(name);}
        self.versions.fill(0);
        self.reindex();
    }
    pub(crate) fn owner(&self,name:&str)->Option<Owner>{self.owners.by_name.get(name).copied().map(Owner)}
    pub(crate) fn ensure_owner(&mut self,name:&str)->Owner{
        if let Some(owner)=self.owner(name){return owner;}
        let slot=u32::try_from(self.owners.names.len()).expect("too many accounts");
        self.owners.names.push(name.to_owned());
        self.owners.by_name.insert(name.to_owned(),slot);
        self.versions.push(0);
        Owner(slot)
    }
    fn verify_owners(&self)->bool{
        let o=&self.owners;
        self.versions.len()==o.names.len()&&o.by_name.len()==o.names.len()
            &&o.names.iter().enumerate().all(|(i,name)|o.by_name.get(name).is_some_and(|&n|n as usize==i))
            &&self.goods.0.keys().all(|name|o.by_name.contains_key(name))
    }

    // 开局侧直接按创世批次和唯一源单元加总，不用过账或重建索引推测初值。
    // 每种资源分别核对，等重异物和不同币种不能抵销。
    pub(crate) fn verify(&self,c:&County,starting:&[Lot])->Result<(),String>{
        let mut expected=Table::<i128>::new();
        let mut add=|r:&str,q:i128|->Result<(),String>{
            let n=expected.entry(r.into()).or_default();
            *n=n.checked_add(q).ok_or_else(||format!("opening overflow: {r}"))?;
            Ok(())
        };
        for lot in c.inventory.iter().chain(starting){add(&lot.resource,lot.qty)?;}
        let mut sources=BTreeSet::new();
        for s in c.sources.values().flatten(){
            if sources.insert((&s.unit,&s.stock)){
                if self.reserves.get(&s.unit).is_none_or(|row|!row.contains_key(&s.stock)){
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
        if !self.verify_owners(){return Err("ledger versions".into());}
        let mut repairs=Table::<i128>::new();
        let mut placed=0;
        for (owner,row) in &self.goods{
            for (key,lot) in row{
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
                    if !self.ground.get(site).is_some_and(|set|set.contains(&(owner.clone(),key.clone()))){
                        return Err(format!("ground {site}/{owner}/{key}"));
                    }
                }
            }
        }
        if repairs.iter().any(|(k,n)|self.outflow.get(k).is_none_or(|spent|spent<n)){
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
            if !self.goods.get(owner).and_then(|row|row.get(key)).is_some_and(|l|l.place.is_some()&&l.good.is_some_and(|g|c.products.container[g.0])){return true;}
            match self.contents(c,owner,key,1){
                Ok(legs)=>legs.iter().map(|leg|c.products.id[&leg.resource]).ne(expected.iter().copied()),
                Err(_)=>true
            }
        }).count()).sum()
    }
    pub(crate) fn ground_counts(&self)->(usize,usize,usize){
        (self.ground.len(),self.ground.values().filter(|s|s.is_empty()).count(),self.ground.values().map(BTreeSet::len).sum())
    }
    pub(crate) fn version(&self,owner:Owner)->u64{self.versions[owner.0 as usize]}
    fn changed(&mut self,owner:&str,packing:bool){
        self.mark(owner);
        self.revision+=1;
        if packing{self.packed.get_mut().remove(owner);}
        let slot=self.ensure_owner(owner).0 as usize;
        self.versions[slot]+=1;
    }
    pub(crate) fn set_holding(&mut self,_:&County,owner:&str,key:&str,held:Option<String>)->Result<&Lot,Refusal>{
        let lot=self.goods.get_mut(owner).and_then(|row|row.get_mut(key)).ok_or(UNKNOWN)?;
        lot.holding=held;
        self.changed(owner,false);
        Ok(&self.goods[owner][key])
    }

    pub(crate) fn leave_estate(&mut self,c:&County,id:&str,corpse:&str,site:&str)->Result<(),Refusal>{
        if self.goods.get(corpse).is_some(){return Err("E-LEDGER-UNBALANCED");}
        self.index_owner(id,false);
        let mut goods=self.goods.remove(id).unwrap_or_default();
        let keep:Vec<_>=goods.iter().filter(|(_,l)|!c.items.contains_key(&l.resource)).map(|(k,_)|k.clone()).collect();
        for k in keep {
            self.goods.entry(id.into()).or_default().insert(k.clone(),goods.remove(&k).unwrap());
        }
        for lot in goods.values_mut(){
            lot.owner=corpse.to_owned();
            lot.holding=None;
            lot.place.get_or_insert_with(||site.to_owned());
        }
        if !goods.is_empty(){self.goods.insert(corpse.to_owned(),goods);}
        self.changed(id,true);
        self.index_owner(id,true);
        self.index_owner(corpse,true);
        Ok(())
    }

    pub(crate) fn rebuild_body(&mut self,c:&County,site:&str,legs:&[Leg],batch:&str,balances:[i64;2],revived:bool)->Result<(),Refusal>{
        let matter=&c.reshape["matter"];
        let owner=c.reshape["root"].as_str().ok_or(UNKNOWN)?;
        let purpose=matter["purpose"].as_str().ok_or(UNKNOWN)?;
        self.post(c,legs)?;
        self.index_owner(owner,false);
        for (i,resource) in crate::reshape::resources(c).into_iter().enumerate(){
            let balance=balances[i];
            let key=format!("{purpose}/{resource}/{batch}");
            let have=self.goods.get(owner).and_then(|row|row.get(&key)).map_or(0,|l|l.qty);
            *self.production.entry(resource.into()).or_default()+=i128::from(balance)-have;
            let batches=self.goods.entry(owner.into()).or_default();
            if revived {
                *self.outflow.entry(resource.into()).or_default()+=balance as i128;
                batches.remove(&key);
            }else if balance>0 {
                batches.insert(key,Lot{key:batch.into(),owner:owner.into(),purpose:purpose.into(),resource:resource.into(),
                    good:c.products.id.get(resource).copied(),
                    qty:balance.into(),instance:None,holding:None,repairs:None,wear:None,spendable:true,loose:true,place:Some(site.into())});
            }
        }
        self.index_owner(owner,true);
        Ok(())
    }

    pub fn ground_at<'a>(&'a self,site:&str)->impl Iterator<Item=(&'a String,&'a Lot)>+use<'a>{
        self.ground.get(site).into_iter().flatten().map(|(owner,key)|(key,&self.goods[owner][key]))
    }

    fn reindex(&mut self){
        self.packed.get_mut().clear();
        self.ground.clear();
        for (owner,row) in &self.goods {
            for (key,l) in row {
                if let Some(site)=&l.place {
                    self.ground.entry(site.clone()).or_default().insert((owner.clone(),key.clone()));
                }
            }
        }
    }

    fn index_owner(&mut self,owner:&str,add:bool){
        if add{self.ensure_owner(owner);}
        self.mark(owner);
        self.revision+=1;
        self.packed.get_mut().remove(owner);
        let Some(row)=self.goods.get(owner) else{return};
        for (key,l) in row{
            if let Some(site)=&l.place{
                let names=self.ground.entry(site.clone()).or_default();
                let pair=(owner.to_owned(),key.clone());
                if add{names.insert(pair);}else{
                    names.remove(&pair);
                    if names.is_empty(){self.ground.remove(site);}
                }
            }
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
            let balance=self.reserves[unit][stock].checked_add(qty).filter(|&n|n<=cap).ok_or(INVALID)?;
            let prior=self.credited(c,unit);
            let total=prior.checked_add(qty).ok_or(INVALID)?;
            if rows.insert(unit.to_owned(),(stock,balance,total)).is_some(){return Err(INVALID);}
        }
        let flows=self.regrowth.entry(source.to_owned()).or_default();
        for (unit,(stock,balance,total)) in rows{
            *self.reserves.get_mut(&unit).unwrap().get_mut(stock).unwrap()=balance;
            flows.insert(unit,total);
        }
        self.revision+=1;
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
        for (owner,goods) in &self.goods{
            for (k,l) in goods{
                if l.qty<=0||owner!=&l.owner||*k!=format!("{}/{}/{}",l.purpose,l.resource,l.key)
                    ||l.place.as_ref().is_some_and(|p|!c.places.contains_key(p)){return None;}
                account(&l.resource,l.qty)?;
            }
        }
        for (unit,stocks) in &self.reserves{
            for (stock,n) in stocks{
                let src=c.geo.stock_source(unit,stock)?;
                let opening=src.qty.parse::<i128>().ok()?;
                if *n<0||*n>c.regrowth.capacity(src)?||*n>opening.checked_add(self.credited(c,unit))?{return None;}
                account(&src.product,*n)?;
            }
        }
        for (source,rows) in &self.regrowth{
            if source!=c.regrowth.source()||rows.is_empty(){return None;}
            for (unit,&n) in rows{
                let stock=c.regrowth.credit_stock(unit,n)?;
                let src=c.geo.stock_source(unit,stock)?;
                account(&src.product,-n)?;
            }
        }
        for (k,n) in &self.production{if *n<0{return None;} account(k,-*n)?;}
        for (k,n) in &self.outflow{if *n<0{return None;} account(k,*n)?;}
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
    fn fill_at(&self,c:&County,lot:&Lot,cache:&mut Table<Vec<crate::index::Good>>){
        let mut vessels=Vec::new();
        let mut amounts=Vec::new();
        for (key,l) in self.held(&lot.owner).filter(|(_,l)|l.place==lot.place){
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
        while let Some(&(_,(_,first)))=vessels.peek(){
            let owner=&first.owner;
            if !cache.contains_key(owner){
                let mut row=Table::new();
                self.fill_at(c,first,&mut row);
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
        let row=self.goods.get(holder).ok_or(DENIED)?;
        let mut moves=vec![];
        let mut remaining=std::collections::BTreeMap::new();
        for &(key,count) in containers{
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
    pub fn open(c: &County, starting: &[Lot]) -> Result<Self, Refusal> {
        let mut book = Self::default();
        for lot in c.inventory.iter().chain(starting) {
            let key = format!("{}/{}/{}", lot.purpose, lot.resource, lot.key);
            let row = book.goods.entry(lot.owner.clone()).or_default();
            let mut initial=lot.clone();
            initial.wear=lot.instance.as_ref().and_then(|v|c.usage.aged.get(v)).copied();
            if row.insert(key, initial).is_some() { return Err("E-LEDGER-UNBALANCED"); }
        }
        for src in c.sources.values().flatten() {
            let qty = src.qty.parse::<i128>().map_err(|_| UNKNOWN)?;
            let unit = book.reserves.entry(src.unit.clone()).or_default();
            if unit.insert(src.stock.clone(), qty).is_some_and(|old| old != qty) { return Err("E-LEDGER-UNBALANCED"); }
        }
        book.restore_indexes(c);
        Ok(book)
    }

    pub fn held(&self, owner: &str) -> impl Iterator<Item=(&String, &Lot)> {
        self.goods.get(owner).into_iter().flat_map(|row| row.iter())
    }

    pub fn carried<'a>(&'a self, owner: &str) -> impl Iterator<Item=&'a Lot> {
        self.held(owner).map(|(_,lot)| lot).filter(|lot| lot.place.is_none())
    }

    pub fn mass(&self, c: &County, id: &str) -> i128 {
        self.carried(id).filter_map(|lot| Some(lot.qty * c.products.mass[lot.good?.0] as i128)).sum()
    }

    pub fn room(&self, c: &County, id: &str, product: &str, skip: Option<&str>) -> Result<i128, Refusal> {
        Self::space(c,product,self.held(id).filter(|(k,_)|Some(k.as_str())!=skip).map(|(_,l)|l))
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

    pub fn reachable(&self, actor: &str, body: &Body, place: &str, home:Option<&str>) -> Vec<(&String, &Lot)> {
        let mut out:Vec<(&String,&Lot)>=Vec::new();
        // 首户是本人，随身货也可取。其余各户只取放在此地的。
        for (k,holder) in Self::read_accounts(actor,body,place,home).enumerate(){
            if let Some(row)=self.goods.get(holder){
                out.reserve(row.len());
                out.extend(row.iter().filter(|(_,l)|l.spendable&&l.place.as_deref().map_or(k==0,|p|p==place)));
            }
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
        // 单笔消耗在写入前完成全部核验，不需要复制整户财物来回滚。
        if let (true,[Leg{from,resource,qty,to:None}])=(commit,legs){
            if *qty<=0{return Err(INVALID);}
            let total=self.outflow.get(resource).copied().unwrap_or(0).checked_add(*qty).ok_or(INVALID)?;
            match from {
                Source::Lot(owner,key)=>{
                    let row=self.goods.get_mut(owner).ok_or(DENIED)?;
                    let lot=row.get_mut(key).ok_or(DENIED)?;
                    if !lot.spendable || lot.resource!=*resource || lot.qty<*qty || (!lot.loose&&lot.qty!=*qty){return Err(DENIED);}
                    let packing=lot.good.is_none_or(|g|c.products.packing_input[g.0]);
                    lot.qty-=*qty;
                    if lot.qty==0{
                        if let Some(site)=&lot.place{
                            if let Some(names)=self.ground.get_mut(site){
                                names.remove(&(owner.clone(),key.clone()));
                                if names.is_empty(){self.ground.remove(site);}
                            }
                        }
                        row.remove(key);
                    }
                    if row.is_empty(){self.goods.remove(owner);}
                    self.changed(owner,packing);
                }
                Source::Field(unit,stock)=>{
                    let have=self.reserves.get_mut(unit).and_then(|r|r.get_mut(stock)).ok_or(UNKNOWN)?;
                    if *have<*qty{return Err(DENIED);}
                    *have-=*qty;
                    self.revision+=1;
                }
                Source::Craft=>return Err(INVALID),
            }
            self.outflow.insert(resource.clone(),total);
            return Ok(());
        }
        // 临时行借用本笔指令的户名。写入新户时才为户名分配空间。
        let mut staged = std::collections::BTreeMap::new();
        // 只记录可能改变落点的键，整笔核验后才提交。数量变化和随身换手都不改地面索引。
        let mut moved = Vec::new();
        let mut next = self.next;
        let mut from_stock = Table::<Table<i128>>::new();
        let mut out = Table::<i128>::new();
        let mut made = Table::<i128>::new();
        let mut check = Vec::new();
        for leg in legs {
            if leg.qty <= 0 { return Err(INVALID); }
            let good = &leg.resource;
            let mut piece = match &leg.from {
                Source::Lot(owner,key) => {
                    let row=staged.entry(owner.as_str()).or_insert_with(||stage(&self.goods,owner));
                    let i=row.binary_search_by(|b|b.key.as_ref().cmp(key)).map_err(|_|DENIED)?;
                    let slot=&mut row[i].lot;
                    let lot=slot.as_deref().ok_or(DENIED)?;
                    if !(lot.spendable || partition.as_ref().is_some_and(|p|p.unlocks(owner,key)&&lot.purpose==c.parameters.escrow)) || lot.resource != *good || lot.qty < leg.qty || (!lot.loose && lot.qty != leg.qty) {
                        return Err(DENIED);
                    }
                    if lot.qty==leg.qty{
                        if lot.place.is_some(){moved.push((owner.clone(),key.clone()));}
                        slot.take().unwrap().into_owned()
                    }else{
                        let part=lot.clone();
                        slot.as_mut().unwrap().to_mut().qty-=leg.qty;
                        part
                    }
                }
                src => {
                    match src {
                        Source::Field(unit, stock) => {
                            let available = self.reserves.get(unit).and_then(|r| r.get(stock)).ok_or(UNKNOWN)?;
                            let delta = from_stock.entry(unit.clone()).or_default().entry(stock.clone()).or_default();
                            *delta += leg.qty;
                            if *delta > *available { return Err(DENIED); }
                        }
                        Source::Craft => *made.entry(good.clone()).or_default() += leg.qty,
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
                let row=staged.entry(owner.as_str()).or_insert_with(||stage(&self.goods,owner));
                if matches!(leg.from,Source::Craft)&&c.usage.rules.contains_key(good){
                    let count=usize::try_from(piece.qty).map_err(|_|INVALID)?;
                    for _ in 0..count{
                        next=next.checked_add(1).ok_or(INVALID)?;
                        let (lot_key,instance)=c.usage.crafted(good,next).ok_or(UNKNOWN)?;
                        let mut one=piece.clone();
                        one.qty=1;one.loose=false;one.key=lot_key;one.instance=Some(instance);
                        one.holding=if place.is_none(){Some(c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?.into())}else{None};
                        let key=format!("{}/{}/{}",one.purpose,one.resource,one.key);
                        if place.is_some(){moved.push((owner.clone(),key.clone()));}
                        match row.binary_search_by(|b|b.key.as_ref().cmp(&key)){
                            Ok(_)=>return Err(INVALID),
                            Err(i)=>row.insert(i,Batch{key:Cow::Owned(key),lot:Some(Cow::Owned(one))}),
                        }
                    }
                    continue;
                }
                let locked=partition.as_ref().is_some_and(|change|change.apply(c,leg,&mut piece));
                if piece.loose && !locked {
                    if let Some(lot)=row.iter_mut().filter_map(|b|b.lot.as_mut()).find(|l|l.loose&&l.resource==*good&&l.purpose==piece.purpose&&l.place==*place){
                        let lot=lot.to_mut();
                        lot.qty = lot.qty.checked_add(piece.qty).ok_or(INVALID)?;
                        continue;
                    }
                    next += 1;
                    piece.key = format!("batch_{next}");
                }
                let key = format!("{}/{}/{}", piece.purpose, piece.resource, piece.key);
                if place.is_some(){moved.push((owner.clone(),key.clone()));}
                match row.binary_search_by(|b|b.key.as_ref().cmp(&key)){
                    Ok(i) if row[i].lot.is_some()=>return Err("E-LEDGER-UNBALANCED"),
                    Ok(i)=>row[i].lot=Some(Cow::Owned(piece)),
                    Err(i)=>row.insert(i,Batch{key:Cow::Owned(key),lot:Some(Cow::Owned(piece))}),
                }
            } else {
                *out.entry(good.clone()).or_default() += leg.qty;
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
        for pair in moved {
            let (owner,key)=&pair;
            let before=self.goods.get(owner).and_then(|row|row.get(key)).and_then(|l|l.place.as_ref());
            let after=staged[owner.as_str()].iter().find(|b|b.key.as_ref()==key).and_then(|b|b.lot.as_deref()).and_then(|l|l.place.as_ref());
            if before==after{continue;}
            if let Some(site)=before{
                if let Some(ids)=self.ground.get_mut(site){
                    ids.remove(&pair);
                    if ids.is_empty(){self.ground.remove(site);}
                }
            }
            if let Some(site)=after{self.ground.entry(site.clone()).or_default().insert(pair);}
        }
        let packing=legs.iter().any(|leg|c.products.id.get(&leg.resource).is_none_or(|g|c.products.packing_input[g.0]));
        let changes:Vec<_>=staged.into_iter().map(|(owner,row)|{
            let edits:Vec<_>=row.into_iter().filter_map(|b|match b.lot{
                Some(Cow::Borrowed(_))=>None,
                Some(Cow::Owned(l))=>Some((b.key.into_owned(),Some(l))),
                None=>Some((b.key.into_owned(),None)),
            }).collect();
            (owner,edits)
        }).collect();
        for (owner,edits) in changes {
            self.changed(owner,packing);
            let row=match self.goods.get_mut(owner){
                Some(row)=>row,
                None=>self.goods.entry(owner.to_owned()).or_default(),
            };
            for (key,change) in edits{
                if let Some(l)=change{row.insert(key,l);}else{row.remove(&key);}
            }
            if row.is_empty(){self.goods.remove(owner);}
        }
        self.next = next;
        if !from_stock.is_empty()||!made.is_empty()||!out.is_empty(){self.revision+=1;}
        for (unit, stocks) in from_stock {
            for (stock, qty) in stocks { *self.reserves.get_mut(&unit).unwrap().get_mut(&stock).unwrap() -= qty; }
        }
        for (id, qty) in out { *self.outflow.entry(id).or_default() += qty; }
        for (id, qty) in made { *self.production.entry(id).or_default() += qty; }
        Ok(())
    }
}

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

#[cfg(test)]
impl Ledger{
    // 测试布场专用。把固定设施换成同一件可搬实物时登记来源，不放宽正式过账的来源名单。
    pub(crate) fn lay_fixture(&mut self,c:&County,owner:&str,place:&str,resource:&str){
        self.restore_indexes(c);
        self.settle(c,&[Leg{from:Source::Craft,resource:resource.into(),qty:1,to:Some((owner.into(),Some(place.into())))}],None,true).unwrap();
    }
    pub(crate) fn corrupt_reserve(&mut self,unit:&str,stock:&str){
        *self.reserves.get_mut(unit).unwrap().get_mut(stock).unwrap()+=1;
    }
    pub(crate) fn corrupt_quantity(&mut self){
        let (_,lots)=self.goods.iter_mut().find(|(_,r)|!r.is_empty()).unwrap();
        lots.values_mut().next().unwrap().qty+=1;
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
            let lot=g.ledger().goods.values().flat_map(|r|r.values()).find(|l|l.repairs.is_some()).unwrap();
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
                bad.verify(&c,&[]).unwrap();
                bad.goods.get_mut(&lot.owner).unwrap().values_mut().find(|l|l.instance==lot.instance).unwrap().repairs=count;
                assert!(bad.verify(&c,&[]).is_err());
            }
            return;
        }
        panic!("no completed repair");
    }

    #[test]
    fn crafting_only_issues_registered_products_and_residues(){
        let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut d).unwrap();
        let mut book=Ledger::open(&c,&[]).unwrap();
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
        book.verify(&c,&[]).unwrap();
    }

    #[test]
    fn ground_packing_and_money_are_verified_against_source_rows(){
        let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut d).unwrap();
        let mut ledger=Ledger::open(&c,&[]).unwrap();
        ledger.verify(&c,&[]).unwrap();
        let old=std::mem::take(&mut ledger.ground);
        assert!(ledger.verify(&c,&[]).unwrap_err().contains("ground"));
        ledger.ground=old;
        let (owner,key)=ledger.ground.values().flatten().find(|(owner,key)|{
            let l=&ledger.goods[owner][key];
            l.good.is_some_and(|g|c.products.container[g.0])&&ledger.contents(&c,owner,key,1).is_ok()
        }).unwrap().clone();
        let vessel=&ledger.goods[&owner][&key];
        ledger.project_vessels(&c,&[(&key,vessel)]).unwrap();
        ledger.verify(&c,&[]).unwrap();
        ledger.packed.get_mut().get_mut(&owner).unwrap().get_mut(&key).unwrap().push(vessel.good.unwrap());
        assert_eq!(ledger.verify(&c,&[]).unwrap_err(),"packed contents");
        ledger.packed.get_mut().clear();
        let coin=ledger.goods.iter_mut().flat_map(|(_,row)|row.values_mut())
            .find(|lot|c.items.get(&lot.resource).is_some_and(|it|it.medium)).unwrap();
        coin.qty+=1;
        assert!(ledger.verify(&c,&[]).unwrap_err().contains("balance"));
    }
}
