use super::*;
#[cfg(test)]
mod evidence;
#[cfg(test)]
mod quotes;
#[cfg(test)]
mod engine_hardening_013a;
#[cfg(test)]
mod indexes;
#[cfg(test)]
mod settlement;
#[cfg(test)]
mod cancellation;
use crate::ledger::{Lot,Source};
use crate::cluster::CrossClusterMsg as Msg;
use crate::shard::{number_of,numbered,shell::Step,Loan,Merged,ShardId,ShardMap,Shards,SiteRevisions,Spread};
use std::collections::{HashMap,HashSet,VecDeque};
use serde::{Deserialize,Deserializer,Serializer,ser::{SerializeSeq,SerializeStruct,SerializeTuple}};

const REFUSED:Refusal="why_obligation";

#[cfg(test)]
mod history_codec_tests{
    use super::*;
    fn sample(some:bool)->Agreement{
        Agreement{id:"agreement_水".into(),issuer:"issuer".into(),counterparty:some.then(||"worker".into()),place:"market".into(),
            deliver:Delivery{resource:"food".into(),qty:7,source:some.then(||"field".into()),receiver:"receiver".into()},
            reward:Reward{resource:"coin".into(),qty:2,account:some.then(||"escrow".into()),purpose:some.then(||"reserved".into())},
            remaining:0,created_at_minute:11,expires_at_minute:33,duration:19,deadline_minute:some.then_some(44),
            status:if some{"fulfilled"}else{"cancelled"}.into(),closed_at_minute:some.then_some(55),expired:!some}
    }
    fn compact()->Value{
        let mut history=History::default();history.push_back(sample(true));serde_json::to_value(history).unwrap()
    }
    #[test]
    fn history_codec_twenty_columns_preserve_every_memory_field(){
        for some in [false,true]{
            let source=sample(some);let memory=serde_json::to_value(&source).unwrap();
            let mut history=History::default();history.push_back(source);
            let bytes=serde_json::to_string(&history).unwrap();
            let wire:Value=serde_json::from_str(&bytes).unwrap();
            assert_eq!(wire["version"],1);assert_eq!(wire["rows"][0].as_array().unwrap().len(),20);
            let restored:History=serde_json::from_str(&bytes).unwrap();
            assert!(!restored.legacy);assert_eq!(serde_json::to_value(&restored[0]).unwrap(),memory);
            assert_eq!(serde_json::to_string(&restored).unwrap(),bytes);
        }
    }
    #[test]
    fn history_codec_legacy_objects_and_index_restore_keep_original_format(){
        let rows=std::collections::VecDeque::from([sample(true),sample(false)]);
        let objects=serde_json::to_string(&rows).unwrap();
        let old=format!("{{\"next\":3,\"live\":{{}},\"history\":{objects}}}");
        let (next,mut book)=serde_json::from_str::<StoredBook>(&old).unwrap().open();
        assert!(book.history.legacy);book.restore();book.verify_index().unwrap();
        assert_eq!(serde_json::to_string(&book.stored(next)).unwrap(),old);
        let expected=serde_json::to_value(book.history.back().unwrap()).unwrap();
        book.history.pop_front().unwrap();assert!(!book.history.legacy);
        assert_eq!(serde_json::to_value(&book.history[0]).unwrap(),expected);
        assert_eq!(serde_json::to_value(&book.history).unwrap()["version"],1);
        let mut history:History=serde_json::from_str(&objects).unwrap();
        history.push_back(sample(true));assert!(!history.legacy);
    }
    #[test]
    fn history_codec_empty_arrays_are_compatible_and_noop_reads_do_not_migrate(){
        assert_eq!(serde_json::to_string(&History::default()).unwrap(),"[]");
        let mut old:History=serde_json::from_str("[]").unwrap();
        assert!(old.legacy&&old.is_empty());assert!(old.pop_front().is_none());assert!(old.legacy);
        assert_eq!(serde_json::to_string(&old).unwrap(),"[]");
        old.push_back(sample(false));assert!(!old.legacy);
        old.pop_front().unwrap();assert_eq!(serde_json::to_string(&old).unwrap(),"[]");
    }
    #[test]
    fn history_codec_rejects_versions_lengths_and_types(){
        let valid=compact();
        for version in [json!(0),json!(2),json!("1"),json!(1.0),json!(null)]{
            let mut bad=valid.clone();bad["version"]=version;
            assert!(serde_json::from_value::<History>(bad).is_err());
        }
        for len in 0..20{
            let mut bad=valid.clone();bad["rows"][0].as_array_mut().unwrap().truncate(len);
            assert!(serde_json::from_value::<History>(bad).is_err(),"missing columns {len}");
        }
        let mut extra=valid.clone();extra["rows"][0].as_array_mut().unwrap().push(json!(0));
        assert!(serde_json::from_value::<History>(extra).is_err());
        for column in 0..20{
            let mut bad=valid.clone();
            bad["rows"][0][column]=if matches!(column,5|9|12|13|14|15|16|18){json!("wrong integer")}else{json!(123)};
            assert!(serde_json::from_value::<History>(bad).is_err(),"wrong type column {column}");
        }
        for value in [json!(1.5),json!(u64::MAX)]{
            let mut bad=valid.clone();bad["rows"][0][5]=value;
            assert!(serde_json::from_value::<History>(bad).is_err());
        }
        for bad in [json!(null),json!([false]),json!([valid["rows"][0].clone()]),json!({"rows":[]}),
            json!({"version":1}),json!({"version":1,"rows":null}),json!({"version":1,"rows":[],"unknown":true})]{
            assert!(serde_json::from_value::<History>(bad).is_err());
        }
    }
}

// 约定按发约地点归片，已关闭的约须保持全县关闭顺序，历史与它的索引留在这里。
#[derive(Default)]
pub(super) struct Book {
    shards:Shards<ShardObligations>,
    history:History,
    expiry:Option<i64>,
    past:HistoryIndex,
    // 约号 → 所在分片；当事人 → 有约的各片。只查不遍历。
    at:crate::index::NameMap<String,ShardId>,
    parties:crate::index::NameMap<String,Spread>,
    // 片借出期间，历史连同索引收作共看的底本。外壳新关的约排在底本之后，仍记在自己的 history 与 past。
    elder:Loan<(History,HistoryIndex)>,
    // 外壳没有约号表与当事人分布，查找只问手上几片。立约与撤簿依次记在这里，归还时在原表上照做。
    filed:Vec<Filing>,
    #[cfg(test)]
    cash_posts:Vec<CashPost>,
}
// 一份活约入簿或离簿。
struct Filing{id:String,shard:ShardId,parties:[Option<String>;2],add:bool}
#[derive(Default)]
pub(crate) struct ShardObligations{live:Table<Agreement>,lookup:AgreementIndex,revs:SiteRevisions}
const _:fn()=||{fn assert_sync<T:Sync+Send>(){} assert_sync::<ShardObligations>();};

// 存档里的样子。约号计数由全县发号处保管，只在这里与约定写在一起。
#[derive(Serialize)]
pub(super) struct BookView<'a>{next:u64,live:Live<'a>,history:&'a History}
struct Live<'a>(&'a Book);
impl Serialize for Live<'_>{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.collect_map(self.0.rows())}
}
#[derive(Default,Deserialize)]
pub(super) struct StoredBook{pub next:u64,pub live:Table<Agreement>,pub history:History}
impl StoredBook{
    pub(super) fn open(self)->(u64,Book){
        let mut book=Book{history:self.history,..Book::default()};
        for (id,row) in self.live{book.place(id,row);}
        (self.next,book)
    }
}

// 只改变持久化投影。旧对象数组保留来源，索引恢复和只读访问不触发格式迁移。
#[derive(Default)]
pub(super) struct History{rows:std::collections::VecDeque<Agreement>,legacy:bool}
impl std::ops::Deref for History{
    type Target=std::collections::VecDeque<Agreement>;
    fn deref(&self)->&Self::Target{&self.rows}
}
impl<'a> IntoIterator for &'a History{
    type Item=&'a Agreement;
    type IntoIter=std::collections::vec_deque::Iter<'a,Agreement>;
    fn into_iter(self)->Self::IntoIter{self.rows.iter()}
}
impl History{
    fn push_back(&mut self,row:Agreement){self.legacy=false;self.rows.push_back(row);}
    fn pop_front(&mut self)->Option<Agreement>{
        let row=self.rows.pop_front();
        if row.is_some(){self.legacy=false;}
        row
    }
}

struct HistoryRow<'a>(&'a Agreement);
impl Serialize for HistoryRow<'_>{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        let r=self.0;
        let mut row=s.serialize_tuple(20)?;
        row.serialize_element(&r.id)?;
        row.serialize_element(&r.issuer)?;
        row.serialize_element(&r.counterparty)?;
        row.serialize_element(&r.place)?;
        row.serialize_element(&r.deliver.resource)?;
        row.serialize_element(&r.deliver.qty)?;
        row.serialize_element(&r.deliver.source)?;
        row.serialize_element(&r.deliver.receiver)?;
        row.serialize_element(&r.reward.resource)?;
        row.serialize_element(&r.reward.qty)?;
        row.serialize_element(&r.reward.account)?;
        row.serialize_element(&r.reward.purpose)?;
        row.serialize_element(&r.remaining)?;
        row.serialize_element(&r.created_at_minute)?;
        row.serialize_element(&r.expires_at_minute)?;
        row.serialize_element(&r.duration)?;
        row.serialize_element(&r.deadline_minute)?;
        row.serialize_element(&r.status)?;
        row.serialize_element(&r.closed_at_minute)?;
        row.serialize_element(&r.expired)?;
        row.end()
    }
}

#[derive(Deserialize)]
struct StoredHistoryRow(String,String,Option<String>,String,String,i64,Option<String>,String,
    String,i64,Option<String>,Option<String>,i64,i64,i64,i64,Option<i64>,String,Option<i64>,bool);
impl From<StoredHistoryRow> for Agreement{
    fn from(row:StoredHistoryRow)->Self{
        let StoredHistoryRow(id,issuer,counterparty,place,resource,qty,source,receiver,
            money,reward,account,purpose,remaining,created_at_minute,expires_at_minute,duration,
            deadline_minute,status,closed_at_minute,expired)=row;
        Self{id,issuer,counterparty,place,deliver:Delivery{resource,qty,source,receiver},
            reward:Reward{resource:money,qty:reward,account,purpose},remaining,created_at_minute,
            expires_at_minute,duration,deadline_minute,status,closed_at_minute,expired}
    }
}
struct HistoryRows<'a>(&'a History);
impl Serialize for HistoryRows<'_>{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        let mut rows=s.serialize_seq(Some(self.0.len()))?;
        for row in self.0{rows.serialize_element(&HistoryRow(row))?;}
        rows.end()
    }
}
impl Serialize for History{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        // 空盘恢复会重建Game；统一空数组避免无历史内容时仅因来源产生字节差异。
        if self.legacy||self.rows.is_empty(){return self.rows.serialize(s);}
        let mut format=s.serialize_struct("History",2)?;
        format.serialize_field("version",&1u8)?;
        format.serialize_field("rows",&HistoryRows(self))?;
        format.end()
    }
}
impl<'de> Deserialize<'de> for History{
    fn deserialize<D:Deserializer<'de>>(d:D)->Result<Self,D::Error>{
        #[derive(Deserialize)]
        #[serde(deny_unknown_fields)]
        struct Compact{version:u64,rows:std::collections::VecDeque<StoredHistoryRow>}
        struct Stored;
        impl<'de> serde::de::Visitor<'de> for Stored{
            type Value=History;
            fn expecting(&self,f:&mut std::fmt::Formatter)->std::fmt::Result{f.write_str("legacy agreement objects or versioned history rows")}
            fn visit_seq<A:serde::de::SeqAccess<'de>>(self,mut seq:A)->Result<History,A::Error>{
                let mut rows=std::collections::VecDeque::new();
                while let Some(value)=seq.next_element::<Value>()?{
                    if !value.is_object(){return Err(serde::de::Error::custom("legacy history row must be an object"));}
                    rows.push_back(serde_json::from_value(value).map_err(serde::de::Error::custom)?);
                }
                Ok(History{rows,legacy:true})
            }
            fn visit_map<A:serde::de::MapAccess<'de>>(self,map:A)->Result<History,A::Error>{
                let Compact{version,rows}=Compact::deserialize(serde::de::value::MapAccessDeserializer::new(map))?;
                if version!=1{return Err(serde::de::Error::custom("unsupported obligation history version"));}
                Ok(History{rows:rows.into_iter().map(Agreement::from).collect(),legacy:false})
            }
        }
        d.deserialize_any(Stored)
    }
}

// 每局独立的测试观测，不进入生产构建或存档；保留同分钟关闭的约及重复观测。
#[cfg(test)]
struct CashPost{
    id:String,minute:i64,site:String,recent:bool,visible:bool,
}

// 只存活约的键。两组都按 live 的字符串键排序，当事人读到自己的公开单也只取一次。
#[derive(Default,PartialEq,Eq)]
struct AgreementIndex{
    parties:Table<BTreeSet<String>>,
    public:Table<BTreeSet<String>>,
    due:BTreeSet<(i64,String)>,
}
impl AgreementIndex{
    fn update(&mut self,r:&Agreement,add:bool){
        let change=|table:&mut Table<BTreeSet<String>>,key:&str|{
            if add{
                table.entry(key.to_owned()).or_default().insert(r.id.clone());
            }else if let Some(ids)=table.get_mut(key){
                ids.remove(&r.id);
                if ids.is_empty(){table.remove(key);}
            }
        };
        change(&mut self.parties,&r.issuer);
        if let Some(id)=&r.counterparty{change(&mut self.parties,id);}
        if r.status=="open"{change(&mut self.public,&r.place);}
        let due=(r.due(),r.id.clone());
        if add{self.due.insert(due);}else{self.due.remove(&due);}
    }

    fn from_live(live:&Table<Agreement>)->Self{
        let mut index=Self::default();
        for r in live.values(){index.update(r,true);}
        index
    }
}

// 历史行的绝对序号。裁剪队首只推进 base，其余序号不变；各键内按关闭先后升序。只按键查，不遍历。
#[derive(Default,PartialEq,Eq)]
struct HistoryIndex{
    base:u64,
    party:HashMap<String,VecDeque<u64>>,
    expired_at:HashMap<String,VecDeque<u64>>,
    id:HashMap<String,u64>,
}
impl HistoryIndex{
    fn push(&mut self,r:&Agreement,at:u64){
        self.party.entry(r.issuer.clone()).or_default().push_back(at);
        if let Some(id)=&r.counterparty{self.party.entry(id.clone()).or_default().push_back(at);}
        if r.expired{self.expired_at.entry(r.place.clone()).or_default().push_back(at);}
        self.id.insert(r.id.clone(),at);
    }
    fn pop(&mut self,r:&Agreement){
        let first=|table:&mut HashMap<String,VecDeque<u64>>,key:&str|{
            if let Some(rows)=table.get_mut(key){
                rows.pop_front();
                if rows.is_empty(){table.remove(key);}
            }
        };
        first(&mut self.party,&r.issuer);
        if let Some(id)=&r.counterparty{first(&mut self.party,id);}
        if r.expired{first(&mut self.expired_at,&r.place);}
        if self.id.get(&r.id)==Some(&self.base){self.id.remove(&r.id);}
        self.base+=1;
    }
    fn from_rows(base:u64,rows:&History)->Self{
        let mut index=Self{base,..Self::default()};
        for (at,r) in (base..).zip(rows){index.push(r,at);}
        index
    }
}
impl Book {
    pub(super) fn open(map:ShardMap)->Self{Self{shards:Shards::open(map),..Self::default()}}
    pub(super) fn lend(&mut self,out:&mut Self,shards:&[ShardId]){
        let (history,past)=(&mut self.history,&mut self.past);
        out.elder=self.elder.lend(||(std::mem::take(history),std::mem::take(past)));
        self.shards.lend(&mut out.shards,shards);
        let (old,index)=out.elder.get().unwrap();
        out.past=HistoryIndex{base:index.base+old.len() as u64,..Default::default()};
        out.expiry=out.next_due();
    }
    pub(super) fn drop_base(&mut self){self.elder.drop_copy();}
    pub(super) fn recall(&mut self){if let Some((history,past))=self.elder.recall(){(self.history,self.past)=(history,past);}}
    // 返回外壳里有没有动过约，以及外壳新关的约。新关的约由调用方排好先后再补进历史。
    pub(super) fn reclaim(&mut self,shell:&mut Self)->(bool,impl Iterator<Item=Agreement>+use<>){
        let stored=!shell.filed.is_empty();
        self.shards.reclaim(&mut shell.shards);
        for row in shell.filed.drain(..){self.file(row);}
        #[cfg(test)]
        self.cash_posts.append(&mut shell.cash_posts);
        if self.shards.all_home(){self.expiry=self.next_due();}
        (stored,std::mem::take(&mut shell.history.rows).into_iter())
    }
    // 这一片上有约到期的各处。
    pub(super) fn astir(&self,now:i64)->impl Iterator<Item=Site>+use<'_>{
        self.shards.iter().flat_map(move |s|s.lookup.due.iter().take_while(move |(at,_)|*at<=now).filter_map(|(_,id)|s.live.get(id)))
            .filter_map(|r|self.shards.map().site(&r.place))
    }
    pub(super) fn confine(&mut self,sites:Option<std::sync::Arc<[bool]>>){self.shards.confine(sites);}
    fn file(&mut self,row:Filing){
        if self.shards.is_part(){self.filed.push(row);return;}
        let Filing{id,shard,parties,add}=row;
        track(&mut self.parties,parties.iter().flatten(),shard,add);
        if add{self.at.insert(id,shard);}else{self.at.remove(&id);}
    }
    fn locate(&self,id:&str)->Option<ShardId>{
        if !self.shards.is_part(){return self.at.get(id).copied();}
        self.shards.held().find(|&s|self.shards.at(s).live.contains_key(id))
    }
    // 当前簇以外的约看不见。
    fn covers(&self,r:&Agreement)->bool{!self.shards.is_confined()||self.shards.map().site(&r.place).is_none_or(|site|self.shards.covers(site))}

    pub(super) fn stored(&self,next:u64)->BookView<'_>{BookView{next,live:Live(self),history:&self.history}}
    pub(super) fn in_shard(&self,s:ShardId)->&Table<Agreement>{&self.shards.at(s).live}
    pub(super) fn history(&self)->&History{&self.history}
    // 只归片，不建索引。存档里的键原样保留，与约号不符由整盘核验报出。
    fn place(&mut self,id:String,row:Agreement){
        let s=self.shards.map().of(&row.place);
        self.at.insert(id.clone(),s);
        self.shards.at_mut(s).live.insert(id,row);
    }
    #[cfg(test)]
    fn adopt(&mut self,row:Agreement){self.place(row.id.clone(),row);}
    fn partition(&mut self,map:ShardMap){
        self.at.clear();
        for shard in std::mem::replace(&mut self.shards,Shards::open(map)).drain(){
            for (id,row) in shard.live{self.place(id,row);}
        }
    }
    fn restore(&mut self){
        self.parties.clear();
        for (i,shard) in self.shards.iter_mut().enumerate(){
            shard.lookup=AgreementIndex::from_live(&shard.live);
            for r in shard.live.values(){track(&mut self.parties,r.parties(),ShardId(i as u32),true);}
        }
        self.past=HistoryIndex::from_rows(0,&self.history);
        self.expiry=self.next_due();
    }
    fn next_due(&self)->Option<i64>{self.shards.iter().filter_map(|s|s.lookup.due.first()).map(|(at,_)|*at).min()}

    pub(super) fn verify_index(&self)->Result<(),String>{
        let mut parties=Default::default();
        for (i,shard) in self.shards.iter().enumerate(){
            let here=ShardId(i as u32);
            for (id,r) in &shard.live{
                if self.at.get(id)!=Some(&here)||self.shards.map().of(&r.place)!=here{return Err(format!("agreement shard {id}"));}
                track(&mut parties,r.parties(),here,true);
            }
        }
        if self.shards.iter().any(|s|s.lookup!=AgreementIndex::from_live(&s.live))||
            self.at.len()!=self.shards.iter().map(|s|s.live.len()).sum::<usize>()||self.parties!=parties||
            self.past!=HistoryIndex::from_rows(self.past.base,&self.history){return Err("agreement index".into());}
        Ok(())
    }
    // 活约按约号升序。
    fn rows(&self)->impl Iterator<Item=(&String,&Agreement)>{Merged::of(self.shards.iter().map(|s|s.live.iter()))}
    pub(super) fn live(&self)->impl Iterator<Item=&Agreement>{self.rows().map(|(_,r)|r)}
    fn is_empty(&self)->bool{if self.shards.is_part(){self.shards.iter().all(|s|s.live.is_empty())}else{self.at.is_empty()}}
    fn find(&self,id:&str)->Option<&Agreement>{self.shards.at(self.locate(id)?).live.get(id).filter(|r|self.covers(r))}
    // 有这人约的各片。外壳里手上几片都要问。
    fn near(&self,id:&str)->impl Iterator<Item=ShardId>+use<'_>{
        let part=self.shards.is_part();
        self.parties.get(id).into_iter().flat_map(Spread::iter).chain(self.shards.held().filter(move |_|part))
    }
    #[cfg(test)]
    fn lookup(&self)->AgreementIndex{
        let mut all=AgreementIndex::default();
        for s in self.shards.iter(){
            all.parties.extend(s.lookup.parties.clone());
            all.public.extend(s.lookup.public.clone());
            all.due.extend(s.lookup.due.clone());
        }
        all
    }
    #[cfg(test)]
    fn corrupt_party(&mut self,id:&str,key:&str)->bool{
        let s=self.at[key];
        self.shards.at_mut(s).lookup.parties.get_mut(id).unwrap().remove(key)
    }
    #[cfg(test)]
    pub(crate) fn revisions(&self,s:ShardId)->&SiteRevisions{&self.shards.at(s).revs}

    pub(super) fn push_history(&mut self,row:Agreement){
        self.past.push(&row,self.past.base+self.history.len() as u64);
        self.history.push_back(row);
    }
    fn pop_history(&mut self)->Option<Agreement>{
        let row=self.history.pop_front()?;
        self.past.pop(&row);
        Some(row)
    }
    fn history_at(&self,at:u64)->&Agreement{
        if let Some((old,index))=self.elder.get().filter(|_|at<self.past.base){return &old[(at-index.base) as usize];}
        &self.history[(at-self.past.base) as usize]
    }
    // 外壳里别簇这一分钟刚关的约，归还以后才看得见。
    fn settled(&self,at:u64)->bool{at<self.past.base||self.covers(self.history_at(at))}
    // 底本在前，外壳新关的在后。
    fn pasts(&self)->[Option<&HistoryIndex>;2]{[self.elder.get().map(|old|&old.1),Some(&self.past)]}
    fn history_of<'a>(&'a self,id:&str)->impl DoubleEndedIterator<Item=&'a Agreement>{
        self.pasts().map(|past|past?.party.get(id)).into_iter().flatten().flatten().filter(|&&at|self.settled(at)).map(|&at|self.history_at(at))
    }
    fn expired_history_at<'a>(&'a self,place:&str)->impl Iterator<Item=&'a Agreement>{
        self.pasts().map(|past|past?.expired_at.get(place)).into_iter().flatten().flatten().filter(|&&at|self.settled(at)).map(|&at|self.history_at(at))
    }
    pub(super) fn history_by_id(&self,id:&str)->Option<&Agreement>{self.pasts().into_iter().flatten().find_map(|past|past.id.get(id)).filter(|&&at|self.settled(at)).map(|&at|self.history_at(at))}
    // 按约号升序，与 live 的键序一致。
    pub(super) fn live_of<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        Merged::of(self.near(id).map(move |s|{
            let shard=self.shards.at(s);
            shard.lookup.parties.get(id).into_iter().flatten().filter_map(|k|shard.live.get_key_value(k))
        })).map(|(_,r)|r).filter(|r|self.covers(r))
    }
    // 到期先后不同的约仍按约号升序关闭。当前簇以外的由它自己的簇关。
    fn overdue(&self,now:i64)->Table<Agreement>{
        self.shards.iter().flat_map(|s|s.lookup.due.iter().take_while(|(at,_)|*at<=now).filter_map(|(_,id)|s.live.get(id)))
            .filter(|r|self.covers(r)).map(|r|(r.id.clone(),r.clone())).collect()
    }

    fn record(&mut self,row:Agreement,live:bool){
        if let Some(s)=self.locate(&row.id){
            let shard=self.shards.at_mut(s);
            let previous=shard.live.remove(&row.id).unwrap();
            shard.lookup.update(&previous,false);
            self.file(Filing::of(&previous,s,false));
        }
        let map=self.shards.map();
        let (s,site)=(map.of(&row.place),map.site(&row.place));
        self.shards.admit(site).expect("agreement place in hand");
        let shard=self.shards.at_mut(s);
        shard.revs.obligation(site);
        if live{
            shard.lookup.update(&row,true);
            self.file(Filing::of(&row,s,true));
            self.shards.at_mut(s).live.insert(row.id.clone(),row);
        }else{self.push_history(row);}
        self.expiry=self.next_due();
    }
    fn draw(&mut self,key:&str,n:i64)->i64{
        let s=self.locate(key).expect("checked commission");
        let (map,shard)=self.shards.with_map(s);
        let row=shard.live.get_mut(key).unwrap();
        row.remaining-=n;
        shard.revs.obligation(map.site(&row.place));
        row.remaining
    }

    #[cfg(test)]
    fn known<'a>(&'a self,id:&'a str,site:&'a str,away:bool,now:i64)->impl Iterator<Item=&'a Agreement>{self.known_in(self.shards.map().of(site),id,site,away,now)}
    fn known_in<'a>(&'a self,here:ShardId,id:&'a str,site:&'a str,away:bool,now:i64)->impl Iterator<Item=&'a Agreement>{
        static EMPTY:BTreeSet<String>=BTreeSet::new();
        // 公开的约只在脚下这一片，本人的约可能还散在别片。多数人眼下没有约。
        let party=self.near(id).next().is_some();
        Merged::of(std::iter::once(here).chain(self.near(id).filter(move |&s|s!=here)).map(move |s|{
            let shard=self.shards.at(s);
            let personal=if party{shard.lookup.parties.get(id).unwrap_or(&EMPTY)}else{&EMPTY};
            let public=if away||s!=here{&EMPTY}else{shard.lookup.public.get(site).unwrap_or(&EMPTY)};
            personal.union(public).filter_map(|k|shard.live.get_key_value(k))
        })).map(|(_,r)|r).filter(move |r|r.check_time(now).is_ok()&&
            (r.party(id)||r.status=="open"&&!away&&r.place==site)&&self.covers(r))
    }

    // 不论活约还是往约。
    pub(super) fn any(&self,id:&str)->Option<&Agreement>{self.find(id).or_else(||self.history_by_id(id))}
    pub(super) fn has_assignment(&self,id:&str)->bool{self.live_of(id).any(|row|row.counterparty.as_deref()==Some(id))}
    pub(super) fn receiving<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        self.live_of(id).filter(move |row|row.issuer==id&&row.status=="active")
    }
}
impl Filing{
    fn of(r:&Agreement,shard:ShardId,add:bool)->Self{Self{id:r.id.clone(),shard,parties:[Some(r.issuer.clone()),r.counterparty.clone()],add}}
}
fn track<'a>(parties:&mut crate::index::NameMap<String,Spread>,who:impl Iterator<Item=&'a String>,s:ShardId,add:bool){
    for id in who{
        let spread=parties.entry(id.clone()).or_default();
        if add{spread.raise(s);}else{spread.lower(s);}
        if spread.is_empty(){parties.remove(id);}
    }
}
#[derive(Clone,PartialEq,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct Agreement {
    pub id:String, pub issuer:String, pub counterparty:Option<String>, pub place:String,
    pub deliver:Delivery, pub reward:Reward, pub remaining:i64,
    pub created_at_minute:i64,pub expires_at_minute:i64,pub duration:i64,pub deadline_minute:Option<i64>,
    pub status:String,closed_at_minute:Option<i64>,
    #[serde(default,skip_serializing_if="std::ops::Not::not")]
    expired:bool,
}
#[derive(Clone,PartialEq,Serialize,Deserialize)]
pub(crate) struct Delivery {
    pub resource:String,pub qty:i64,pub source:Option<String>,receiver:String,
}
#[derive(Clone,PartialEq,Serialize,Deserialize)]
pub(crate) struct Reward {
    pub resource:String,pub qty:i64,account:Option<String>,purpose:Option<String>,
}
impl Reward{
    pub(super) fn locked(&self)->bool{self.account.is_some()}
    // 从发约人的托管里取出，交到 to 手上。
    fn release(&self,issuer:&str,to:&str)->Option<(Leg,Partition)>{
        let key=self.account.clone()?;
        let change=Partition{owner:issuer.into(),key:key.clone(),lock:None,purpose:self.purpose.clone()?};
        let leg=Leg{from:Source::Lot(issuer.into(),key),resource:self.resource.clone(),qty:self.qty.into(),to:Some((to.into(),None))};
        Some((leg,change))
    }
}
impl Agreement {
    pub(super) fn expired_refund(&self)->Option<(String,i64)>{
        (self.expired&&self.reward.account.is_some()).then(||(self.reward.resource.clone(),self.reward.qty))
    }
    pub(crate) fn share_due(&self)->Option<i64>{
        self.reward.account.is_none().then(||self.deliver.qty-self.reward.qty)
    }
    // remaining 只记指定来源尚未完成的采集。交割时只扣给对方的净额。
    pub(crate) fn transfer_qty(&self)->i64{self.share_due().unwrap_or(self.deliver.qty)}
    fn due(&self)->i64{self.deadline_minute.unwrap_or(self.expires_at_minute)}
    fn remaining_time(&self,now:i64)->i64{(self.due()-now).max(0)}
    pub(crate) fn check_time(&self,now:i64)->Result<(),Refusal>{
        let expired=if self.closed_at_minute.is_some(){self.expired||self.status=="breached"}else{self.remaining_time(now)==0};
        if expired{Err(if self.counterparty.is_none(){"why_accept_expired"}else{"why_delivery_expired"})}else{Ok(())}
    }
    pub fn shown(&self)->Value{
        let mut v=json!(self);
        v["reward"]=json!({"resource":self.reward.resource,"qty":self.reward.qty,"locked":self.reward.account.is_some()});
        v.as_object_mut().unwrap().remove("closedAtMinute");
        v
    }
    pub(super) fn parties(&self)->impl Iterator<Item=&String>{std::iter::once(&self.issuer).chain(&self.counterparty)}
    pub(super) fn party(&self,id:&str)->bool{self.issuer==id||self.counterparty.as_deref()==Some(id)}
    pub(super) fn memory(&self,now:i64)->Value{
        json!({"id":self.id,"issuer":self.issuer,"counterparty":self.counterparty,"place":self.place,
            "status":if self.expired{"expired"}else{self.status.as_str()},
            "expiresIn":self.closed_at_minute.is_none().then(||self.remaining_time(now)),
            "deliver":{"resource":self.deliver.resource,"qty":self.deliver.qty.to_string(),"unit":self.deliver.resource},
            "reward":{"resource":self.reward.resource,"qty":self.reward.qty.to_string(),"unit":self.reward.resource,
                "locked":self.reward.account.is_some()}})
    }
}

// 分区凭据不序列化，只能由本文件在核约后建立。它只作用于指定来源的一腿。
pub(crate) struct Partition { owner:String, key:String, purpose:String, lock:Option<String> }
impl Partition {
    pub(crate) fn unlocks(&self,owner:&str,key:&str)->bool{self.lock.is_none()&&self.owner==owner&&self.key==key}
    pub(crate) fn apply(&self,c:&County,leg:&Leg,piece:&mut Lot)->bool{
        if !matches!(&leg.from,Source::Lot(owner,key) if *owner==self.owner&&*key==self.key){return false;}
        if let Some(k)=&self.lock{
            piece.purpose=c.parameters.escrow.clone();
            if piece.loose {piece.key.clone_from(k);}
        }else{piece.purpose.clone_from(&self.purpose);}
        piece.spendable=self.lock.is_none();
        self.lock.is_some()
    }
}

impl Game{
    pub(super) fn restore_agreements(&mut self,c:&County){
        self.obligations.partition(c.shard_map.clone());
        self.obligations.restore();
    }
    // 只看本人刚过期的委托。下一次开集、现场新见闻或重新走完一趟的时间才可能改变供求。
    pub(crate) fn previously_unfilled(&self,id:&str,place:&str,point:&str,good:&str,since:i64)->bool{
        let told=self.told(id);
        self.obligations.history_of(id).rev().take_while(|r|r.closed_at_minute.is_some_and(|m|m>since))
            .any(|r|!told.contains_key(&r.id)&&r.issuer==id&&r.place==place&&r.expired&&
                r.deliver.source.as_deref()==Some(point)&&r.deliver.resource==good)
    }
    pub(crate) fn next_agreement(&self)->Option<i64>{self.obligations.expiry}
    // 人在外时手里的各约副本。眼下看不见的人没有。
    fn told(&self,id:&str)->&Table<Agreement>{
        static NONE:Table<Agreement>=Table::new();
        id.seek(&self.actors).and_then(|who|self.actors.nearby(who.i())).map_or(&NONE,|a|&a.recall.contracts)
    }
    // 本人所知的一份约。外出时以副本为准，知会没到就还不知道。
    fn terms_of(&self,id:&str,key:&str)->Option<&Agreement>{self.told(id).get(key).or_else(||self.obligations.find(key))}
    pub(crate) fn personal_agreements<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        let told=self.told(id);
        told.values().chain(self.obligations.live_of(id).chain(self.obligations.history_of(id)).filter(|r|!told.contains_key(&r.id)))
    }
    pub(crate) fn expired_invitations<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        self.obligations.expired_history_at(self.actors[id].site()).filter(move |r|r.issuer!=id)
    }
    pub(crate) fn known_agreements_for<'a>(&'a self,id:crate::index::Who<'a>)->Vec<&'a Agreement>{
        let actor=&self.actors[id];
        let here=self.obligations.shards.map().at(actor.location);
        let told=&actor.recall.contracts;
        if told.is_empty(){
            let book=&self.obligations;
            if !book.shards.is_part()&&book.at.is_empty(){return Vec::new();}
            let no_party=if book.shards.is_part(){
                book.shards.iter().all(|s|!s.lookup.parties.contains_key(id.name()))
            }else{!book.parties.contains_key(id.name())};
            if book.shards.at(here).live.is_empty()&&no_party{return Vec::new();}
        }
        told.values().filter(|r|r.check_time(self.minute).is_ok())
            .chain(self.obligations.known_in(here,id.name(),&actor.site,actor.away(),self.minute)
                .filter(|r|!told.contains_key(&r.id))).collect()
    }
    pub(crate) fn known_agreements<'a>(&'a self,id:&'a str)->impl Iterator<Item=&'a Agreement>{
        let (actor,told)=(&self.actors[id],self.told(id));
        told.values().filter(|r|r.check_time(self.minute).is_ok())
            .chain(self.obligations.known_in(self.obligations.shards.map().at(actor.location),id,&actor.site,actor.away(),self.minute).filter(|r|!told.contains_key(&r.id)))
    }
    // 公共场约定只追踪交付份额，不产生排他权。私田须先有可核验的地块使用权、
    // 转授范围及失效回收机制，才能以该依据取代无主条件。约号不能解锁私人库存。
    pub(crate) fn grantable(&self,c:&County,id:impl Whom,point:&str,resource:&str)->bool{
        // 发约人可能在别处，生死看户籍。
        id.seek(&self.actors).is_some_and(|id|!self.actors.is_lost(id.i()))&&c.sources.get(point).is_some_and(|sources|sources.iter().any(|r|
            !r.facility&&!r.vessel&&r.unit==point&&r.product==resource&&r.owners.is_empty()
            &&c.parameters.methods.values().any(|m|m.kinds.contains(&r.kind))))
    }

    // 在条款披露的行路地点加入前，单独从本人所知、可直接作业的地点推导。
    pub(crate) fn commission_sources(&self,c:&County,v:&crate::view::SubjectiveView<'_>)->Table<Vec<String>>{
        let mut out=Table::new();
        for &site in &v.known{
            let point=c.geo.name(site);
            let Some(rows)=c.sources.get(point) else{continue;};
            let goods=rows.iter().filter(|r|{
                if !self.grantable(c,v.id,point,&r.product)||!c.items[&r.product].trade{return false;}
                if let Some(here)=v.here.iter().find(|s|s.point==point&&s.row.stock==r.stock){return here.available>0;}
                !self.actors[v.id].recall.stock.iter().any(|f|{
                    let (place,row)=c.geo.source(f.key);
                    place==point&&row.stock==r.stock&&f.time.fresh(&c.parameters,v.minute)&&f.value<=0
                })
            }).map(|r|r.product.clone()).collect::<Vec<_>>();
            if !goods.is_empty(){out.insert(point.to_owned(),goods);}
        }
        out
    }
    fn post_terms(&mut self,c:&County,id:&str,s:&Selection)->Result<Agreement,Refusal>{
        let pos=|key:&str|s.numbers.get(key).copied().filter(|&n|n>0).ok_or(REFUSED);
        let (qty,reward,minutes,duration)=(pos("qty")?,pos("reward")?,pos("minutes")?,pos("duration")?);
        let expires=self.minute.checked_add(minutes).ok_or(REFUSED)?;
        expires.checked_add(duration).ok_or(REFUSED)?;
        let good=s.targets.get("want").filter(|name|c.items.get(*name).is_some_and(|it|it.trade)).ok_or(REFUSED)?;
        let source=s.targets.get("source").cloned();
        if let Some(point)=&source{
            if !self.commission_sources(c,&self.perceive(c,id)).get(point).is_some_and(|goods|goods.contains(good)){return Err(REFUSED);}
        }
        let site=self.actors[id].location;
        let seq=self.ledger.ids().peek_obligation(site).ok_or(REFUSED)?;
        let tag=numbered("a",site,seq);
        let mut pay=Reward{resource:good.clone(),qty:reward,purpose:None,account:None};
        if let Some((owner,key))=&s.lot{
            if owner!=id{return Err(REFUSED);}
            self.handover(c,id,key,reward)?;
            let lot=self.ledger.lot(id,key).unwrap();
            pay.resource=lot.resource.clone();
            pay.purpose=Some(lot.purpose.clone());
            let lot_key=if lot.loose{tag.clone()}else{lot.key.clone()};
            pay.account=Some(format!("{}/{}/{}",c.parameters.escrow,lot.resource,lot_key));
            let lock=Partition{owner:id.into(),key:key.clone(),purpose:lot.purpose.clone(),lock:Some(lot_key)};
            let leg=Leg{from:Source::Lot(id.into(),key.clone()),resource:pay.resource.clone(),qty:reward.into(),to:Some((id.into(),None))};
            self.ledger.post_partition(c,&[leg],Some(lock))?;
            self.rebind_listing(id,key,pay.account.as_deref().unwrap());
        }else if reward>=qty{return Err(REFUSED);}
        // 托管过账也会取号，落定后才从发号处真正取走约号。
        assert_eq!(self.ledger.ids_mut().obligation(site),Some(seq));
        Ok(Agreement{id:tag,issuer:id.into(),counterparty:None,place:self.actors[id].site.clone(),
            remaining:if source.is_some(){qty}else{0},deliver:Delivery{resource:good.clone(),qty,source,receiver:id.into()},reward:pay,
            created_at_minute:self.minute,expires_at_minute:expires,duration,deadline_minute:None,status:"open".into(),closed_at_minute:None,expired:false})
    }
    pub(crate) fn has_assignment(&self,id:&str)->bool{
        let told=self.told(id);
        if told.is_empty(){return self.obligations.has_assignment(id);}
        told.values().chain(self.obligations.live_of(id).filter(|r|!told.contains_key(&r.id))).any(|r|r.counterparty.as_deref()==Some(id))
    }

    pub(crate) fn delivery_ready(&self,c:&County,id:&str,r:&Agreement)->Result<(),Refusal>{
        if r.status!="active"||r.counterparty.as_deref()!=Some(id){return Err(REFUSED);}
        r.check_time(self.minute)?;
        if r.remaining!=0{return Err("why_delivery_collect");}
        let worker=&self.actors[id];
        if worker.away()||worker.busy()||!worker.able(c){return Err(REFUSED);}
        if worker.site()!=&r.place{return Err("why_delivery_return");}
        // 缺席只说明现场看不到人。不得透露异地活动、去向、病情或预计醒来的时刻。
        let Some(maker)=self.actors.nearby(self.actors.id(&r.issuer)).filter(|a|a.visible_at(&r.place)) else{return Err("why_delivery_absent")};
        if maker.activity().as_ref().is_some_and(|a|matches!(a.action,Action::Sleep)){return Err("why_delivery_asleep");}
        if maker.away()||maker.busy(){return Err("why_delivery_busy");}
        if !maker.able(c){return Err("why_delivery_unavailable");}
        Ok(())
    }
    pub(crate) fn delivery_lot(&self,c:&County,id:&str,key:&str,r:&Agreement)->Result<(),Refusal>{
        self.handover(c,id,key,r.transfer_qty())?;
        if self.ledger.lot(id,key).unwrap().resource!=r.deliver.resource{return Err(REFUSED);}
        Ok(())
    }

    // 收货人回到现场、睡醒或做完手头的事，已经等在当地的承约人才能看见。
    pub(super) fn notify_delivery(&mut self,c:&County,id:&str){
        if self.obligations.is_empty(){return;}
        let waiting:Vec<_>=self.obligations.receiving(id).filter_map(|r|{
            let who=r.counterparty.as_deref()?;
            // 还在别处的人没有等在这里。
            self.actors.nearby(self.actors.id(who))?;
            self.delivery_ready(c,who,r).is_ok().then(||who.to_owned())
        }).collect();
        for peer in waiting{self.wake(&peer,self.minute+1);}
    }

    pub(crate) fn can_receive_share(&self,c:&County,id:&str,good:&str,qty:i64)->bool{
        let extra=i128::from(c.items[good].mass)*i128::from(qty);
        let a=&self.actors[id];
        a.motion(c,&a.body_at(c,self.minute)).load(&c.parameters.speed,c.scale,self.ledger.mass(c,id)+extra).1>0
    }

    fn fulfill(&mut self,c:&County,id:&str,s:&Selection,r:&Agreement)->Result<(),Refusal>{
        let maker=&r.issuer;
        let (owner,key)=s.lot.as_ref().ok_or(REFUSED)?;
        if owner!=id{return Err(REFUSED);}
        self.delivery_ready(c,id,r)?;
        self.delivery_lot(c,id,key,r)?;
        let good=&r.deliver.resource;
        let n=r.transfer_qty();
        let mut legs=Vec::new();
        let mut partition=None;
        if let Some((payment,change))=r.reward.release(maker,id){
            self.mobile_exchange(c,id,key,n,&r.reward.resource,r.reward.qty,false)?;
            self.mobile_exchange(c,maker,&change.key,r.reward.qty,good,n,true)?;
            legs.push(payment);
            partition=Some(change);
        }else{
            if !self.can_receive_share(c,maker,good,n){return Err("why_maker_too_heavy");}
        }
        legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:good.clone(),qty:n.into(),to:Some((maker.clone(),None))});
        let balances=|g:&Game|{
            let hand=|who:&str|g.ledger.carried(who).filter(|l|l.resource==*good).map(|l|l.qty).sum::<i128>();
            (hand(id),hand(maker))
        };
        let before=(self.metrics.flow&&partition.is_none()).then(||balances(self));
        self.deliver(c,&legs,partition,None)?;
        if let Some(start)=before{
            eprintln!("SHARE-PAID {}",json!([self.minute,r.id,id,maker,good,start,balances(self),n,r.reward.qty]));
        }
        Ok(())
    }
    fn store_agreement(&mut self,c:&County,mut row:Agreement,change:Option<Change>){
        let live=matches!(row.status.as_str(),"open"|"active");
        if !live{
            row.remaining=0;
            row.closed_at_minute=Some(self.minute);
        }
        let (far,near):(Vec<_>,Vec<_>)=row.parties().map(|who|self.actors.id(who)).partition(|&i|self.remote(c,i,&row));
        self.remember_terms(c,&row,change,&near);
        for to in far{self.notify_terms(c,to,&row,change,true);}
        let book=&mut self.obligations;
        if self.metrics.flow{eprintln!("OBLIGATION {}",json!([self.minute,&row]));}
        book.record(row,live);
        if let Some(diary)=self.diary.as_mut().filter(|_|!live){diary.close();}
        self.trim_agreements(c);
    }
    // 外壳只新增，不裁剪。过期的旧约由原主归并后裁掉，所有人的留底一并撤下。
    pub(crate) fn trim_agreements(&mut self,c:&County){
        if self.diary.is_some(){return;}
        while self.obligations.history.front().is_some_and(|r|r.closed_at_minute.is_some_and(|m|m<self.minute-c.parameters.history)){
            let old=self.obligations.pop_history().unwrap();
            self.forget_terms(&old.id);
        }
    }
    // 外层动作才推进时钟。簇内决策仍只提交消息，不在分钟屏障里递归调度。
    pub(super) fn act_obligation(&mut self,c:&County,id:&str,op:&str,s:&Selection)->crate::scheduler::Outcome{
        let Some(key)=s.targets.get("id").filter(|k|op=="obligation.cancel"&&self.told(id).contains_key(*k)) else{
            return Ok(self.mutate_obligation(c,id,op,s)?);
        };
        if self.actors[id].activity().is_some(){return Err("E-ACT-BUSY".into());}
        // 看守中断后再次点撤约，只等原信或回信，不能再发一份。
        let pending=self.mail.iter().find_map(|(at,msg)|match msg{
            Msg::AgreementCancel{agreement} if agreement==key=>Some(at.effective_minute+1),
            Msg::RecallTermsNotify{row,change:Some(Change::CancelAgreement),..} if row.id==*key=>Some(at.effective_minute),
            _=>None,
        });
        let end=match pending{
            Some(at)=>at,
            None=>{
                let end=self.minute.checked_add(2).ok_or(REFUSED)?;
                self.mutate_obligation(c,id,op,s)?;
                end
            }
        };
        // 第一跳送到约地，第二跳带回结案通知并解锁随身托管物。
        self.begin(c,id,Action::Wait,end)?;
        // 这份约的接约消息仍记入见闻。它是正在等待的回信的一部分，不能截断第二跳。
        // 其他来意、身体报警和同局其他人的提醒照常打断。
        let wait=self.advance_awaiting(c,end,Some(id),Some(key))?;
        if self.minute<end||self.actors[id].lost{return Ok(wait);}
        let row=self.obligations.history_by_id(key).filter(|r|r.status=="cancelled"&&!r.expired
            &&r.counterparty.is_none()&&r.closed_at_minute==Some(end-1)).ok_or(REFUSED)?;
        Ok(json!({"id":row.id,"status":row.status}))
    }

    pub(crate) fn mutate_obligation(&mut self,c:&County,id:&str,op:&str,s:&Selection)->Result<Value,Refusal>{
        if !self.actors[id].able(c){return Err("E-ACT-CAPACITY");}
        if self.actors[id].away()||self.actors[id].busy(){return Err("E-ACT-BUSY");}
        let (row,change)=if op=="obligation.post"{
            let row=self.post_terms(c,id,s)?;
            #[cfg(test)]
            if row.reward.account.is_some()&&c.items[&row.reward.resource].medium&&c.residents.contains_key(&row.issuer){
                // post_terms 已完成托管扣款，此后尚未继续调度或发约通知。
                let recent=self.actors()[&row.issuer].recall.deals.iter().any(|d|d.item==row.deliver.resource&&d.currency==row.reward.resource&&
                    self.minute-d.minute<c.parameters.history&&self.minute-d.minute<=c.parameters.stability);
                let visible=self.local(c,&row.issuer).offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.give==row.deliver.resource&&o.want==row.reward.resource);
                self.obligations.cash_posts.push(CashPost{id:row.id.clone(),minute:self.minute,
                    site:self.actors[&row.issuer].site.clone(),recent,visible});
            }
            (row,Change::PostAgreement)
        }else{
            let key=s.targets.get("id").ok_or(REFUSED)?;
            let record=self.terms_of(id,key).or_else(||self.obligations.history_by_id(key)
                .filter(|r|r.party(id))).or_else(||
                (op=="obligation.accept").then(||self.expired_invitations(id).find(|r|r.id==*key)).flatten()).ok_or(REFUSED)?;
            record.check_time(self.minute)?;
            if record.closed_at_minute.is_some(){return Err(REFUSED);}
            let mut r=record.clone();
            let change=match op{
                "obligation.accept" if r.status=="open"&&r.issuer!=id&&self.actors[id].site==r.place=>{
                    if r.deliver.source.as_ref().is_some_and(|p|!self.grantable(c,&r.issuer,p,&r.deliver.resource)){return Err(REFUSED);}
                    r.counterparty=Some(id.into());
                    r.deadline_minute=Some(self.minute.checked_add(r.duration).ok_or(REFUSED)?);
                    r.status="active".into();
                    self.rouse_issuer(c,&r);
                    Change::AcceptAgreement
                }
                "obligation.fulfill" if r.status=="active"=>{
                    self.fulfill(c,id,s,&r)?;
                    self.rouse_issuer(c,&r);
                    r.status="fulfilled".into();
                    Change::FulfillAgreement
                }
                // 人不在约的所在，撤约的话要下一分钟才带到，眼下约仍开着。
                "obligation.cancel" if r.status=="open"&&r.issuer==id&&self.remote(c,self.actors.id(id),&r)=>{
                    self.send(self.actors[id].location,self.minute+1,Msg::AgreementCancel{agreement:r.id.clone()});
                    return Ok(json!({"id":r.id,"status":r.status}));
                }
                "obligation.cancel" if r.status=="open"&&r.issuer==id=>{self.refund(c,&r)?;r.status="cancelled".into();Change::CancelAgreement}
                _=>return Err(REFUSED),
            };
            (r,change)
        };
        let facts=json!({"id":row.id,"status":row.status});
        self.store_agreement(c,row,Some(change));
        Ok(facts)
    }
    fn rouse_issuer(&mut self,c:&County,r:&Agreement){
        let who=self.actors.id(&r.issuer);
        if self.remote(c,who,r){self.send(c.geo.by_name[&r.place],self.minute+1,Msg::AgreementWake{who});}
        else{self.wake(&r.issuer,self.minute+1);}
    }
    fn notify_terms(&mut self,c:&County,to:Person,row:&Agreement,change:Option<Change>,told:bool){
        if self.actors.is_lost(to){return;}
        self.send(c.geo.by_name[&row.place],self.minute+1,Msg::RecallTermsNotify{to,row:row.clone(),change,told});
    }
    pub(super) fn learn_terms(&mut self,c:&County,to:Person,row:Agreement,change:Option<Change>,told:bool){
        if self.actors[to].lost{return;}
        if told{self.remember_terms(c,&row,change,&[to]);}
        let keep=row.closed_at_minute.is_none()&&self.remote(c,to,&row);
        let copies=&mut self.actors[to].recall.contracts;
        if keep{copies.insert(row.id.clone(),row);}else{copies.remove(&row.id);}
    }
    // 托管的报酬跟着发约人走，人在别处就捎信去开锁。
    fn refund(&mut self,c:&County,r:&Agreement)->Result<(),Refusal>{
        let issuer=self.actors.id(&r.issuer);
        if !r.reward.locked(){return Ok(());}
        if self.remote(c,issuer,r){
            self.send(c.geo.by_name[&r.place],self.minute+1,Msg::EscrowUnlock{agreement:r.id.clone(),issuer,reward:r.reward.clone()});
            return Ok(());
        }
        self.unlock(c,&r.issuer,&r.reward)
    }
    // 发约人已故的，锁在他身死时就地开过，遗物里不再有这一笔。
    pub(super) fn unlock(&mut self,c:&County,issuer:&str,reward:&Reward)->Result<(),Refusal>{
        let Some((leg,change))=reward.release(issuer,issuer) else{return Ok(())};
        if self.actors[issuer].lost&&self.ledger.lot(issuer,&change.key).is_none(){return Ok(());}
        let key=change.key.clone();
        let purpose=change.purpose.clone();
        let lot=self.ledger.lot(issuer,&key).ok_or(REFUSED)?;
        let instance=lot.instance.clone();
        self.ledger.post_partition(c,&[leg],Some(change))?;
        let restored=self.ledger.in_hand(issuer).find(|(_,l)|l.spendable&&l.purpose==purpose&&
            l.resource==reward.resource&&l.instance==instance).map(|(k,_)|k.clone());
        if let Some(to)=restored{self.rebind_listing(issuer,&key,&to);}
        Ok(())
    }
    pub(super) fn cancel_from_afar(&mut self,c:&County,key:&str)->Result<(),Refusal>{
        // 送到之前已有人接下或到了期，撤约不成。
        let Some(mut r)=self.obligations.find(key).filter(|r|r.status=="open").cloned() else{return Ok(())};
        self.refund(c,&r)?;
        r.status="cancelled".into();
        self.store_agreement(c,r,Some(Change::CancelAgreement));
        Ok(())
    }
    pub(super) fn party_lost(&mut self,c:&County,key:&str,who:Person)->Result<(),Refusal>{
        let Some(mut r)=self.obligations.find(key).cloned() else{return Ok(())};
        if r.issuer!=self.actors.name(who){self.refund(c,&r)?;}
        r.status="cancelled".into();
        self.store_agreement(c,r,None);
        Ok(())
    }
    fn close_agreements(&mut self,c:&County,party:Option<&str>)->Result<(),Refusal>{
        let book=&self.obligations;
        let rows:Vec<_>=match party{
            Some(id)=>{let told=self.told(id);book.live_of(id).filter(|r|!told.contains_key(&r.id)).cloned().collect()}
            None=>book.overdue(self.minute).into_values().collect(),
        };
        for mut r in rows{
            if party.is_none(){self.mark(||Step::Expire(r.id.clone()));}
            self.refund(c,&r)?;
            r.expired=party.is_none()&&r.status=="open";
            r.status=if party.is_none()&&r.status=="active"{"breached"}else{"cancelled"}.into();
            let change=party.is_none().then_some(if r.expired{Change::ExpireAgreement}else{Change::BreachAgreement});
            self.store_agreement(c,r,change);
        }
        Ok(())
    }
    pub(crate) fn expire_agreements(&mut self,c:&County)->Result<(),Refusal>{
        if self.next_agreement().is_some_and(|t|t<=self.minute){self.close_agreements(c,None)?;}
        Ok(())
    }
    // 当地的约当场了结。别处的约托管先就地开锁，好并入遗物，再报丧由当地了结。
    pub(super) fn terminate_agreements(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        self.close_agreements(c,Some(id))?;
        let who=self.actors.id(id);
        for (agreement,r) in std::mem::take(&mut self.actors[who].recall.contracts){
            if r.issuer==id{self.unlock(c,id,&r.reward)?;}
            self.send(self.actors[who].location,self.minute+1,Msg::PartyLost{agreement,who});
        }
        Ok(())
    }

    pub(crate) fn check_commission(&self,c:&County,key:&str,id:&str,point:&str,stock:&str,n:i128)->Result<(),Refusal>{
        self.terms_of(id,key).ok_or(REFUSED)?.check_time(self.minute).map_err(|_|REFUSED)?;
        self.commission_covers(c,key,id,point,stock,n)
    }
    // 交工时核对。恰在截止分钟做完仍算按时，开工则须早于截止。
    pub(crate) fn commission_covers(&self,c:&County,key:&str,id:&str,point:&str,stock:&str,n:i128)->Result<(),Refusal>{
        let r=self.terms_of(id,key).ok_or(REFUSED)?;
        let resource=&r.deliver.resource;
        if r.status!="active"||r.counterparty.as_deref()!=Some(id)||r.issuer==id||self.minute>r.due()||
            r.deliver.source.as_deref()!=Some(point)||n<=0||n>i128::from(r.remaining)||
            !self.grantable(c,&r.issuer,point,resource)||!c.sources[point].iter().any(|p|p.stock==stock&&p.product==*resource){
            return Err(REFUSED);
        }
        Ok(())
    }
    pub(crate) fn begin_commission(&mut self,c:&County,id:&str,action:Action,end:i64,key:&str)->Result<(),Refusal>{
        let Action::Work{point,stock,asked,..}=&action else{return Err(REFUSED)};
        self.check_commission(c,key,id,point,stock,i128::from(*asked))?;
        self.begin(c,id,action,end)?;
        self.actors.get_mut(id).unwrap().activity.as_mut().unwrap().obligation=Some(key.to_owned());
        Ok(())
    }
    pub(crate) fn record_draw(&mut self,c:&County,id:&str,key:String,n:i64){
        if let Some(copy)=self.recall_mut(id).contracts.get_mut(&key){
            copy.remaining-=n;
            self.send(self.actors[id].location,self.minute+1,Msg::CommissionDraw{agreement:key,n});
        }else{self.draw_share(c,&key,n);}
    }
    // 从当地的约里划去一份。送到时约已了结的，交了工也不再记。
    pub(super) fn draw_share(&mut self,c:&County,key:&str,n:i64){
        if self.obligations.find(key).is_none(){return;}
        let left=self.obligations.draw(key,n);
        if self.metrics.flow{eprintln!("DRAW {}",json!([self.minute,key,n,left]));}
        let r=self.obligations.find(key).expect("live commission");
        let issuer=self.actors.id(&r.issuer);
        if self.remote(c,issuer,r){let r=r.clone();self.notify_terms(c,issuer,&r,None,false);}
    }
    pub(super) fn verify_agreements(&self,c:&County)->Result<(),String>{
        let mut locks=BTreeMap::new();
        // 报丧还在路上的约，当地暂且留着，亡故的发约人已不再押着报酬。
        let mourned:BTreeSet<_>=self.mail.iter().filter_map(|(_,m)|match m{Msg::PartyLost{agreement,who}=>Some((agreement.as_str(),self.names().get(who.0)?.as_str())),_=>None}).collect();
        // 约已了结、开锁的信还没到的，报酬仍押在发约人身上。
        for (_,m) in self.mail.iter(){
            let Msg::EscrowUnlock{issuer,reward,..}=m else{continue};
            let (Some(name),Some(key))=(self.names().get(issuer.0),&reward.account) else{return Err("invalid escrow release".into())};
            if self.actors[*issuer].lost{continue;}
            if locks.insert((name,key),(&reward.resource,i128::from(reward.qty))).is_some(){return Err("duplicate escrow".into());}
        }
        if self.next_agreement()!=self.obligations.live().map(Agreement::due).min(){return Err("agreement clock".into());}
        // 约号写明发约地点与当地序号，序号不超过当地已发的数。
        let issued=|r:&Agreement|number_of("a",&r.id).is_some_and(|(site,n)|c.geo.by_name.get(&r.place)==Some(&site)
            &&(1..=self.ledger.ids().site_obligation_next(site)).contains(&n));
        if let Some(r)=self.obligations.live().chain(&self.obligations.history).find(|r|!issued(r)){return Err(format!("unissued agreement {}",r.id));}
        for (id,r) in self.obligations.rows(){
            let gone=|who:&str|mourned.contains(&(id.as_str(),who));
            let valid=|who:&str|self.actors.find(who).is_some()&&self.actors[who].lost==gone(who);
            if id!=&r.id||!valid(&r.issuer)||r.deliver.receiver!=r.issuer||r.check_time(self.minute).is_err()||r.expired||!c.places.contains_key(&r.place)||
                r.counterparty.as_ref().is_some_and(|p|!valid(p)||p==&r.issuer)||
                r.status!=if r.counterparty.is_some(){"active"}else{"open"}||
                r.deadline_minute.is_some()!=r.counterparty.is_some()||r.reward.qty<=0||r.deliver.qty<=0||
                !(0..=r.deliver.qty).contains(&r.remaining)||r.deliver.source.is_none()&&r.remaining!=0||r.deliver.source.as_ref().is_some_and(|p|!gone(&r.issuer)&&!self.grantable(c,&r.issuer,p,&r.deliver.resource)){
                return Err(format!("invalid obligation {id}"));
            }
            if let Some(key)=&r.reward.account{
                if r.reward.purpose.is_none()||!gone(&r.issuer)&&locks.insert((&r.issuer,key),(&r.reward.resource,i128::from(r.reward.qty))).is_some(){return Err("duplicate escrow".into());}
            }else if r.reward.qty>=r.deliver.qty||r.reward.resource!=r.deliver.resource{return Err("invalid share".into());}
        }
        for holder in self.ledger.accounts(){
            for (key,lot) in self.ledger.held(holder){
                if lot.purpose==c.parameters.escrow&&(lot.spendable||locks.remove(&(holder,key))!=Some((&lot.resource,lot.qty))){return Err("orphan escrow".into());}
            }
        }
        if !locks.is_empty()||self.obligations.history.iter().any(|r|r.remaining!=0||
            r.closed_at_minute.is_none_or(|t|t<r.created_at_minute||t>self.minute)||
            !matches!(r.status.as_str(),"fulfilled"|"cancelled"|"breached")||
            r.expired&&(r.status!="cancelled"||r.counterparty.is_some()||r.closed_at_minute.is_none_or(|t|t<r.due()))||
            !c.places.contains_key(&r.place)||!c.items.contains_key(&r.deliver.resource)||!c.items.contains_key(&r.reward.resource)||
            r.deliver.qty<=0||r.reward.qty<=0||self.actors.find(&r.issuer).is_none()||
            r.counterparty.as_ref().is_some_and(|p|p==&r.issuer||self.actors.find(p).is_none())
        ){return Err("invalid closed agreement or missing escrow".into());}
        // 历史按关闭先后追加，约号永不复用。按当事人与约号取历史行都依赖这两点。
        let (mut ids,mut last)=(HashSet::new(),None);
        for r in &self.obligations.history{
            if r.closed_at_minute<last||!ids.insert(&r.id)||self.obligations.find(&r.id).is_some(){
                return Err(format!("disordered closed agreement {}",r.id));
            }
            last=r.closed_at_minute;
        }
        Ok(())
    }
}
