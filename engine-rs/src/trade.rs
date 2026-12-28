use crate::{data::County, game::Game, ledger::{Leg,Source,Refusal,DENIED,INVALID}, view::Selection};
use serde::Serialize;
use crate::index::{Person,Population,Good,Whom,Site};
use crate::shard::{numbered,IdAuthority,Merged,ShardId,ShardMap,Shards,SiteRevisions,Spread};
use std::collections::{BTreeMap,BTreeSet};
use std::{cell::OnceCell,rc::Rc};

use crate::wire::MAX_SAFE;
mod backing;
use backing::WantBound;

// wire-v1 的正安全整数范围。议价的中间积仍用 i128，只有最终报价才能下转换。
pub(crate) fn quantity(value:i128)->Option<i64>{
    i64::try_from(value).ok().filter(|q|(1..=MAX_SAFE).contains(q))
}

#[derive(Clone,Copy)]
struct PaymentPiece<'a>{key:&'a str,lot:&'a crate::ledger::Lot,qty:i64}
enum Payment<'a>{One(PaymentPiece<'a>),Many(Vec<PaymentPiece<'a>>)}
impl<'a> Payment<'a>{
    fn pieces(&self)->&[PaymentPiece<'a>]{
        match self{Self::One(p)=>std::slice::from_ref(p),Self::Many(p)=>p}
    }
}

// 每种货只缓存最大可交批与总数。单批足额直接借用，合批时才分配选件空间。
#[derive(Default)]
struct PaymentStock<'a>{
    free:Option<(&'a String,&'a crate::ledger::Lot)>,
    blocked:Option<(&'a String,&'a crate::ledger::Lot,Refusal)>,
    available:i128,
    total:i128,
}
fn payment_eligible(id:&str,lot:&crate::ledger::Lot)->bool{
    lot.owner==id&&lot.place.is_none()&&lot.spendable&&lot.qty>0
}
impl<'a> PaymentStock<'a>{
    fn add(&mut self,g:&Game,c:&County,id:&str,key:&'a String,lot:&'a crate::ledger::Lot){
        if !payment_eligible(id,lot){return;}
        self.total+=lot.qty;
        if g.can_pay(c,id,key,lot){
            self.available+=lot.qty;
            if self.free.is_none_or(|(k,l)|lot.qty>l.qty||lot.qty==l.qty&&key<k){self.free=Some((key,lot));}
        }else if self.blocked.is_none_or(|(k,l,_)|lot.qty>l.qty||lot.qty==l.qty&&key<k){
            self.blocked=Some((key,lot,g.give_lot(c,id,key,lot,1).unwrap_err()));
        }
    }
    fn select(&self,g:&Game,c:&County,id:&str,good:&str,amount:i64,
        lots:impl Iterator<Item=(&'a String,&'a crate::ledger::Lot)>)->Result<Payment<'a>,Refusal>{
        if amount<=0||self.total<i128::from(amount){return Err("why_not_enough");}
        if self.available<i128::from(amount){return Err(self.blocked.expect("blocked payment").2);}
        if let Some((key,lot))=self.free.filter(|(_,l)|l.qty>=i128::from(amount)){
            g.give_lot(c,id,key,lot,amount)?;
            return Ok(Payment::One(PaymentPiece{key,lot,qty:amount}));
        }
        let mut pieces:Vec<_>=lots.filter(|(k,l)|l.owner==id&&l.resource==good&&g.can_pay(c,id,k,l))
            .map(|(key,lot)|PaymentPiece{key:key.as_str(),lot,qty:0}).collect();
        pieces.sort_unstable_by(|a,b|b.lot.qty.cmp(&a.lot.qty).then(a.key.cmp(b.key)));
        let mut left=amount;
        let mut count=0;
        for p in &mut pieces{
            p.qty=i128::from(left).min(p.lot.qty) as i64;
            g.give_lot(c,id,p.key,p.lot,p.qty)?;
            left-=p.qty;
            count+=1;
            if left==0{break;}
        }
        if left!=0{return Err("why_not_enough");}
        pieces.truncate(count);
        Ok(Payment::Many(pieces))
    }
}

// 区域和谈话索引决定遍历次序。热路径只按单号取单，避免每次看单在全县树上反复比较共同前缀。
// 快照和完整遍历仍按单号字典序，散列表的桶序不进入存档或决策。
#[derive(Default)]
pub struct Offers{
    book:OfferIndex,
    // 单号 → 所在分片。已知地点的热路径直接到那一片取单，不经这里。
    at:crate::index::NameMap<String,ShardId>,
    // 外壳没有全县的单号表和人名分布，查找只问手上几片。挂撤依次记在这里，归还时在原表上照做。
    filed:Vec<Filing>,
}
// 一张单子入簿或离簿。
struct Filing{id:String,uid:u64,shard:ShardId,maker:Person,party:Option<Person>,add:bool}
// 槽位只供本片热读；按单号查撤与存档仍通过原来的字符串键。
#[derive(Default)]
struct OfferSlots{
    slots:Vec<Option<Offer>>,free:Vec<u32>,by_id:crate::index::NameMap<String,u32>,
}
impl OfferSlots{
    fn get(&self,key:&str)->Option<&Offer>{self.slots[*self.by_id.get(key)? as usize].as_ref()}
    fn get_mut(&mut self,key:&str)->Option<&mut Offer>{self.slots[*self.by_id.get(key)? as usize].as_mut()}
    fn contains_key(&self,key:&str)->bool{self.by_id.contains_key(key)}
    fn len(&self)->usize{self.by_id.len()}
    fn keys(&self)->impl Iterator<Item=&String>{self.by_id.keys()}
    fn iter(&self)->impl Iterator<Item=(&String,&Offer)>{self.by_id.iter().map(|(key,slot)|(key,self.at(*slot)))}
    fn insert(&mut self,key:String,mut o:Offer){
        assert!(!self.by_id.contains_key(&key));
        let slot=self.free.pop().unwrap_or_else(||{
            let slot=u32::try_from(self.slots.len()).expect("offer slot range");
            self.slots.push(None);slot
        });
        o.slot=slot;self.by_id.insert(key,slot);self.slots[slot as usize]=Some(o);
    }
    fn remove(&mut self,key:&str)->Option<Offer>{
        let slot=self.by_id.remove(key)?;self.free.push(slot);self.slots[slot as usize].take()
    }
    fn at(&self,slot:u32)->&Offer{self.slots[slot as usize].as_ref().expect("listed slot")}
}
impl std::ops::Index<&str> for OfferSlots{
    type Output=Offer;
    fn index(&self,key:&str)->&Offer{self.get(key).expect("listed offer")}
}
impl IntoIterator for OfferSlots{
    type Item=(String,Offer);
    type IntoIter=std::vec::IntoIter<Self::Item>;
    fn into_iter(self)->Self::IntoIter{{let Self{mut slots,by_id,..}=self;by_id.into_iter().map(|(key,slot)|(key,slots[slot as usize].take().expect("listed slot"))).collect::<Vec<_>>().into_iter()}}
}
// 一片的挂单，按挂出地点归片。单子与它的全部索引同在一片。
#[derive(Default)]
pub(crate) struct ShardOffers{
    rows:OfferSlots,
    book:Listings,
    revs:SiteRevisions,
}
impl ShardOffers{
    fn of<'a>(&'a self,keys:Option<&'a BTreeSet<String>>)->impl Iterator<Item=(&'a String,&'a Offer)>+use<'a>{
        keys.into_iter().flatten().map(|k|(k,&self.rows[k]))
    }

}
// 读入时还不知道怎样分片，先全部装在一片，restore 再归片并重建索引。
impl<'de> serde::Deserialize<'de> for Offers{
    fn deserialize<D:serde::Deserializer<'de>>(d:D)->Result<Self,D::Error>{
        crate::index::NameMap::<String,Offer>::deserialize(d).map(Self::from)
    }
}
impl From<crate::index::NameMap<String,Offer>> for Offers{
    fn from(rows:crate::index::NameMap<String,Offer>)->Self{
        let mut out=Self::default();
        out.at=rows.keys().map(|k|(k.clone(),ShardId(0))).collect();
        for (key,o) in rows{out.book.shards.at_mut(ShardId(0)).rows.insert(key,o);}
        out
    }
}

// 只有交易准入通过后才构造变更。Game 不向其它模块借出可写的挂单、序号或索引。
pub(crate) struct Change<'a>(Edit<'a>);
enum Edit<'a>{
    Publish(Offer),
    Remove{key:&'a str,pause:bool},
    Extend{key:&'a str,expires:i64},
}
impl<'a> Change<'a>{
    pub(crate) fn removed(&self)->Option<&'a str>{if let Edit::Remove{key,..}=self.0{Some(key)}else{None}}
    pub(crate) fn apply(self,orders:&mut Offers,people:&Population,ids:&mut IdAuthority){
        match self.0{
            Edit::Publish(o)=>{
                let site=orders.book.shards.map().site(&o.place).expect("listed place");
                assert_eq!(ids.offer(site),Some(o.seq));
                orders.publish(people,o);
            }
            Edit::Remove{key,pause}=>orders.remove(people,key,pause),
            Edit::Extend{key,expires}=>orders.extend(key,expires),
        }
    }
}

impl Offers{
    #[cfg(test)]
    pub(crate) fn corrupt_deadline(&mut self){for shard in self.book.shards.iter_mut(){shard.book.until.clear();}}

    pub(crate) fn book(&self)->&OfferIndex{&self.book}

    pub(crate) fn open(map:ShardMap)->Self{
        Self{book:OfferIndex{shards:Shards::open(map),spread:vec![]},..Default::default()}
    }
    pub(crate) fn lend(&mut self,out:&mut Self,shards:&[ShardId]){self.book.shards.lend(&mut out.book.shards,shards);}
    pub(crate) fn reclaim(&mut self,shell:&mut Self){
        self.book.shards.reclaim(&mut shell.book.shards);
        for row in shell.filed.drain(..){self.file(row);}
    }
    pub(crate) fn confine(&mut self,sites:Option<std::sync::Arc<[bool]>>){self.book.shards.confine(sites);}
    fn file(&mut self,row:Filing){
        if self.book.shards.is_part(){self.filed.push(row);return;}
        let Filing{id,shard,maker,party,add,..}=row;
        track(&mut self.book.spread,maker,party,|spread|if add{spread.raise(shard)}else{spread.lower(shard)});
        if add{self.at.insert(id,shard);}else{self.at.remove(&id);}
    }
    // 外壳撤下的单号，原主据此清掉自己的备忘。
    pub(crate) fn withdrawn(&self)->impl Iterator<Item=u64>+'_ {self.filed.iter().filter(|row|!row.add).map(|row|row.uid)}
    fn locate(&self,key:&str)->Option<ShardId>{
        let shards=&self.book.shards;
        if !shards.is_part(){return self.at.get(key).copied();}
        shards.held().find(|&s|shards.at(s).rows.contains_key(key))
    }
    fn get_mut(&mut self,key:&str)->Option<&mut Offer>{let s=self.locate(key)?;self.book.shards.at_mut(s).rows.get_mut(key)}
    fn publish(&mut self,people:&Population,o:Offer){
        if let Some(root)=o.thread.as_ref().and_then(|k|self.get_mut(k)).filter(|root|root.maker!=o.maker){
            let speaker=people.id(&o.maker);
            let word=Word{speaker,began:o.start,qty:o.qty,want:o.want_qty,paused:false};
            if let Some(w)=root.words.iter_mut().find(|w|w.speaker==speaker){*w=word;}
            else{root.words.push(word);}
        }
        self.insert(people,o);
    }
    fn insert(&mut self,people:&Population,mut o:Offer){
        let map=self.book.shards.map().clone();
        let s=map.of(&o.place);
        self.book.shards.admit(map.site(&o.place)).expect("listed place in hand");
        static NEXT_UID:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(1);
        if o.uid==0{o.uid=NEXT_UID.fetch_add(1,std::sync::atomic::Ordering::Relaxed);}
        assert_ne!(o.uid,u64::MAX,"offer uid range");
        self.file(Filing::of(people,&o,s,true));
        let shard=self.book.shards.at_mut(s);
        let key=o.id.clone();shard.rows.insert(key.clone(),o);
        let o=&shard.rows[&key];
        shard.revs.offer(map.site(&o.place),o.public_pair());
        shard.book.add(people,map.site(&o.place).expect("listed place"),o,|key|&shard.rows[key]);
    }

    fn remove(&mut self,people:&Population,key:&str,pause:bool){
        let Some(s)=self.locate(key) else{return};
        let site=|o:&Offer|self.book.shards.map().site(&o.place);
        let site=site(&self.book.shards.at(s).rows[key]);
        let shard=self.book.shards.at_mut(s);
        let o=shard.rows.remove(key).unwrap();
        shard.book.remove(people,site.expect("listed place"),&o);
        shard.revs.offer(site,o.public_pair());
        self.file(Filing::of(people,&o,s,false));
        if pause{
            let maker=people.id(&o.maker);
            if let Some(root)=o.thread.as_ref().and_then(|k|self.get_mut(k)){
                if let Some(last)=root.words.iter_mut().find(|w|w.speaker==maker){last.paused=true;}
            }
        }
    }

    // 此刻到期、将由 expire 撤下的单号。
    pub(crate) fn lapsed(&self,now:i64)->impl Iterator<Item=&String>{
        self.book.shards.iter().flat_map(move |s|s.book.until.range(..=now).flat_map(|(_,keys)|self.book.listed(s,Some(keys))))
    }
    // 有单到期或有话该听见的各处。
    pub(crate) fn astir(&self,now:i64)->impl Iterator<Item=crate::index::Site>+use<'_>{
        let shards=&self.book.shards;
        shards.iter().flat_map(move |s|s.book.until.range(..=now).chain(s.book.hearing.range(..=now)).flat_map(|(_,keys)|keys).map(|k|&s.rows[k]))
            .filter_map(|o|shards.map().site(&o.place))
    }
    pub(crate) fn expire(&mut self,people:&Population,now:i64)->u64{
        let gone:Vec<_>=self.lapsed(now).cloned().collect();
        for key in &gone{self.remove(people,key,false);}
        gone.len() as u64
    }

    fn extend(&mut self,key:&str,expiry:i64){
        let s=self.locate(key).expect("listed offer");
        let shard=self.book.shards.at_mut(s);
        let o=shard.rows.get_mut(key).unwrap();
        let until=&mut shard.book.until;
        let bucket=until.get_mut(&o.expires).unwrap();
        let tag=bucket.take(key).unwrap();
        if bucket.is_empty(){until.remove(&o.expires);}
        until.entry(expiry).or_default().insert(tag);
        o.expires=expiry;
    }

    pub(crate) fn restore(&mut self,c:&County,people:&Population,names:&[String],ids:&IdAuthority,now:i64)->Result<(),Refusal>{
        let old=std::mem::replace(self,Self::open(c.shard_map.clone()));
        let mut rows:Vec<_>=old.book.shards.drain().flat_map(|s|s.rows).collect();
        for (id,o) in &mut rows{
            if id!=&o.id||!o.issued_by(c,ids)||!o.valid_numbers()||o.give==o.want||!c.items.contains_key(&o.give)
                ||!c.items.contains_key(&o.want)||people.find(&o.maker).is_none()
                ||o.party.as_ref().is_some_and(|x|people.find(x).is_none())
                ||o.words.len()>names.len()||o.words.iter().enumerate().any(|(i,w)|
                    o.thread.is_some()||w.speaker.0>=names.len()||names[w.speaker.0]==o.maker||
                    w.began<o.start||w.began>now||o.words[..i].iter().any(|x|x.speaker==w.speaker))
                ||o.party.is_some()!=o.thread.is_some()||o.party.is_some()!=o.replied.is_some()
                ||!c.places.contains_key(&o.place)||o.start>now||o.expires<=now{return Err("invalid offer");}
            o.restore_pair(c);
            o.is_visitor=c.visitors.contains_key(&o.maker);
            o.publisher=Some(people.id(&o.maker));
        }
        for (_,o) in rows{self.insert(people,o);}
        Ok(())
    }

    // 按权威行核对每个键，再反查总数和空桶。这里不调用 add，避免共同漏记同一种索引。
    pub(crate) fn verify(&self,c:&County,people:&Population,ids:&IdAuthority,now:i64)->Result<(),String>{
        fn has<K:Ord>(map:&BTreeMap<K,BTreeSet<String>>,k:&K,id:&str)->bool{
            map.get(k).is_some_and(|set|set.contains(id))
        }
        let shards=&self.book.shards;
        let mut indexed=BTreeSet::new();
        for id in shards.iter().flat_map(|s|s.book.pairs.values()).flat_map(|pairs|pairs.values()).flatten(){
            if !indexed.insert(id){return Err(format!("duplicate pair index entry {id}"));}
        }
        let mut replies=0;
        let mut public=0;
        let mut spread=vec![];
        for (id,o) in shards.iter().flat_map(|s|s.rows.iter()){
            let home=shards.map().of(&o.place);
            if self.at.get(id)!=Some(&home)||!shards.at(home).rows.contains_key(id){return Err(format!("offer shard {id}"));}
            let b=&shards.at(home).book;
            {let f=Filing::of(people,o,home,true);track(&mut spread,f.maker,f.party,|row|row.raise(home));}
            if o.id!=*id||!o.issued_by(c,ids)||o.expires<=now||!o.valid_numbers()
                ||!c.items.contains_key(&o.give)||!c.items.contains_key(&o.want)
                ||o.pair!=Some(GoodsPair::new(c,&o.give,&o.want)){
                return Err(format!("invalid offer {id}"));
            }
            let maker=people.find(&o.maker).ok_or("unknown maker")?;
            let i=people.id(&o.maker);
            if maker.lost||o.publisher!=Some(i)||!has(&b.own,&i,id)||!b.place.get(&c.geo.by_name[&o.place]).is_some_and(|rows|rows.iter().any(|(key,slot)|key==id&&*slot==o.slot))||!has(&b.until,&o.expires,id){
                return Err(format!("listing index {id}"));
            }
            if let Some(to)=&o.party{
                if to==&o.maker||people.find(to).is_none_or(|a|a.lost)||!has(&b.hearing,&o.hear,id)
                    ||!has(&b.talk,&i,id)||!has(&b.talk,&people.id(to),id){
                    return Err(format!("conversation index {id}"));
                }
                replies+=1;
            }else{
                if !indexed.contains(id){return Err(format!("pair index missing {id}"));}
                public+=1;
            }
        }
        let mut entries=0;
        for (shard,(place,pairs)) in shards.iter().flat_map(|s|s.book.pairs.iter().map(move |row|(s,row))){
            if pairs.is_empty(){return Err("empty place pair index".into());}
            for ((give,want),ids) in pairs{
                if ids.is_empty(){return Err("empty pair index bucket".into());}
                let mut previous:Option<&Offer>=None;
                for id in ids{
                    let o=shard.rows.get(id).ok_or_else(||format!("extra pair index entry {id}"))?;
                    if o.party.is_some(){return Err(format!("private pair index entry {id}"));}
                    let goods=o.goods();
                    if &o.place!=place||goods.give!=*give||goods.want!=*want{
                        return Err(format!("wrong pair index bucket {id}"));
                    }
                    // 独立核对相邻权威行，不复用插入比较器或 add。
                    if let Some(a)=previous{
                        let left=i128::from(a.want_qty)*i128::from(o.qty);
                        let right=i128::from(o.want_qty)*i128::from(a.qty);
                        if left>right||left==right&&a.seq>=o.seq{return Err(format!("pair index order {id}"));}
                    }
                    previous=Some(o);
                    entries+=1;
                }
            }
        }
        if entries!=public{return Err("extra pair index entries".into());}
        let n=self.len();
        if self.book.sizes()!=[n,n,2*replies,replies,n]||shards.iter().map(|s|&s.book).any(|b|b.place.values().any(Vec::is_empty)||b.own.values().chain(b.talk.values())
            .chain(b.hearing.values()).chain(b.until.values()).any(BTreeSet::is_empty)){
            return Err("extra offer index entries".into());
        }
        if (0..spread.len().max(self.book.spread.len())).any(|i|spread.get(i).unwrap_or(&NOWHERE)!=self.book.spread.get(i).unwrap_or(&NOWHERE)){
            return Err("offer spread".into());
        }
        Ok(())
    }

    // 一片的挂单，按单号升序。
    pub(crate) fn in_shard(&self,s:ShardId)->BTreeMap<&String,&Offer>{self.book.shards.at(s).rows.iter().collect()}
    pub fn len(&self)->usize{if self.book.shards.is_part(){self.book.shards.iter().map(|s|s.rows.len()).sum()}else{self.at.len()}}
    pub fn is_empty(&self)->bool{self.len()==0}
    // 当前簇以外的单子看不见。
    pub fn get(&self,k:&str)->Option<&Offer>{self.book.shards.at(self.locate(k)?).rows.get(k).filter(|o|self.book.covers(o))}
    pub fn keys(&self)->impl Iterator<Item=&String>{
        let mut keys:Vec<_>=self.book.shards.iter().flat_map(|s|s.rows.keys()).collect();
        keys.sort_unstable();
        keys.into_iter()
    }
    #[cfg(test)]
    pub fn values(&self)->impl Iterator<Item=&Offer>{
        self.keys().map(|k|&self[k])
    }
    #[cfg(test)]
    pub fn contains_key(&self,k:&str)->bool{self.locate(k).is_some()}
}
impl std::ops::Index<&str> for Offers{
    type Output=Offer;
    fn index(&self,k:&str)->&Offer{self.get(k).expect("listed offer")}
}
impl Serialize for Offers{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        s.collect_map(self.keys().map(|k|(k,&self[k])))
    }
}

// 各片簿子合起来的只读视图。按地点问的直达一片，按人问的只看他有单子的那几片。
#[derive(Default)]
pub struct OfferIndex{shards:Shards<ShardOffers>,spread:Vec<Spread>}
static NOWHERE:Spread=Spread::EMPTY;
// 挂单人和谈话双方在这一片各添一行。
fn track(spread:&mut Vec<Spread>,maker:Person,party:Option<Person>,change:impl Fn(&mut Spread)){
    let mut at=|Person(i):Person|{
        if spread.len()<=i{spread.resize_with(i+1,Spread::default);}
        change(&mut spread[i]);
    };
    at(maker);
    if let Some(to)=party{at(maker);at(to);}
}
impl Filing{
    fn of(people:&Population,o:&Offer,shard:ShardId,add:bool)->Self{
        Self{id:o.id.clone(),uid:o.uid,shard,maker:people.id(&o.maker),party:o.party.as_ref().map(|to|people.id(to)),add}
    }
}
impl OfferIndex{
    fn at(&self,place:&str)->&ShardOffers{self.shards.here(place)}
    // 外壳里手上几片都要问。
    fn near(&self,who:Person)->impl Iterator<Item=&ShardOffers>{
        let part=self.shards.is_part();
        let known=if part{&NOWHERE}else{self.spread.get(who.0).unwrap_or(&NOWHERE)};
        known.iter().chain(self.shards.held().filter(move |_|part)).map(|s|self.shards.at(s))
    }
    fn covers(&self,o:&Offer)->bool{!self.shards.is_confined()||self.shards.map().site(&o.place).is_none_or(|site|self.shards.covers(site))}
    // 一人名下的单号，按单号升序。当前簇以外的不算。
    fn listed<'a>(&'a self,s:&'a ShardOffers,keys:Option<&'a BTreeSet<String>>)->impl Iterator<Item=&'a String>+use<'a>{
        keys.into_iter().flatten().filter(|&k|!self.shards.is_confined()||self.covers(&s.rows[k]))
    }
    fn owns(&self,who:Person)->bool{self.near(who).any(|s|self.listed(s,s.book.own.get(&who)).next().is_some())}
    // 本人最先该撤的一张。先撤自己挂的，再撤谈话中的，各按单号。
    fn first_of(&self,who:Person)->Option<&String>{
        self.near(who).filter_map(|s|self.listed(s,s.book.own.get(&who)).next()).min()
            .or_else(||self.near(who).filter_map(|s|self.listed(s,s.book.talk.get(&who)).next()).min())
    }

    pub fn pair_offers(&self,place:&str,give:Good,want:Good)->&[String]{
        self.at(place).book.pairs.get(place).and_then(|pairs|pairs.get(&(give,want))).map_or(&[],Vec::as_slice)
    }

    pub(crate) fn place_pairs(&self,place:&str)->impl Iterator<Item=(&(Good,Good),&[String])>{
        self.at(place).book.pairs.get(place).into_iter().flat_map(|pairs|pairs.iter()).map(|(pair,ids)|(pair,ids.as_slice()))
    }
    pub(crate) fn sizes(&self)->[usize;5]{
        self.shards.iter().fold([0;5],|mut sum,s|{
            for (sum,n) in sum.iter_mut().zip(s.book.sizes()){*sum+=n;}
            sum
        })
    }
}
#[cfg(test)]
impl OfferIndex{
    pub(crate) fn add<'a>(&mut self,people:&Population,site:Site,o:&Offer,lookup:impl Fn(&str)->&'a Offer){
        let s=self.shards.map().of(&o.place);
        self.shards.at_mut(s).book.add(people,site,o,lookup);
    }
    fn whole(&self)->Listings{
        fn join<K:Ord+Clone>(all:&mut BTreeMap<K,BTreeSet<String>>,rows:&BTreeMap<K,BTreeSet<String>>){
            for (k,ids) in rows{all.entry(k.clone()).or_default().extend(ids.iter().cloned());}
        }
        self.shards.iter().fold(Listings::default(),|mut all,s|{
            let b=&s.book;
            all.place.extend(b.place.clone());join(&mut all.own,&b.own);join(&mut all.talk,&b.talk);
            join(&mut all.hearing,&b.hearing);join(&mut all.until,&b.until);
            all.pairs.extend(b.pairs.clone());
            all
        })
    }
    fn pairs(&self)->BTreeMap<String,BTreeMap<(Good,Good),Vec<String>>>{self.whole().pairs}
    fn pairs_at(&mut self,place:&str)->&mut BTreeMap<String,BTreeMap<(Good,Good),Vec<String>>>{
        let s=self.shards.map().of(place);
        &mut self.shards.at_mut(s).book.pairs
    }
    pub(crate) fn revisions(&self,s:ShardId)->&SiteRevisions{&self.shards.at(s).revs}
}
#[cfg(test)]
impl PartialEq for OfferIndex{fn eq(&self,other:&Self)->bool{self.whole()==other.whole()}}
#[cfg(test)]
impl std::fmt::Debug for OfferIndex{
    fn fmt(&self,f:&mut std::fmt::Formatter<'_>)->std::fmt::Result{self.whole().fmt(f)}
}

// 只保存未结单据的键。区域和谈话按单号，公开货对按价序，到期按时钟弹出。
#[derive(Default,Debug,PartialEq)]
struct Listings{
    place:BTreeMap<Site,Vec<(String,u32)>>,
    own:BTreeMap<Person,BTreeSet<String>>,
    talk:BTreeMap<Person,BTreeSet<String>>,
    hearing:BTreeMap<i64,BTreeSet<String>>,
    until:BTreeMap<i64,BTreeSet<String>>,
    // 派生价序不进入存档。
    pairs:BTreeMap<String,BTreeMap<(Good,Good),Vec<String>>>,
}

impl Listings{
    fn sizes(&self)->[usize;5]{
        [self.place.values().map(Vec::len).sum(),self.own.values().map(BTreeSet::len).sum(),
         self.talk.values().map(BTreeSet::len).sum(),self.hearing.values().map(BTreeSet::len).sum(),
         self.until.values().map(BTreeSet::len).sum()]
    }
    fn add<'a>(&mut self,people:&Population,site:Site,o:&Offer,lookup:impl Fn(&str)->&'a Offer){
        let maker=people.id(&o.maker);
        self.own.entry(maker).or_default().insert(o.id.clone());
        let local=self.place.entry(site).or_default();
        let at=local.binary_search_by(|(id,_)|id.cmp(&o.id)).expect_err("new listing");
        local.insert(at,(o.id.clone(),o.slot));
        self.until.entry(o.expires).or_default().insert(o.id.clone());
        if let Some(to)=&o.party{
            self.hearing.entry(o.hear).or_default().insert(o.id.clone());
            self.talk.entry(maker).or_default().insert(o.id.clone());
            self.talk.entry(people.id(to)).or_default().insert(o.id.clone());
        }else{
            let goods=o.goods();
            let pairs=if let Some(pairs)=self.pairs.get_mut(o.place.as_str()){pairs}
                else{self.pairs.entry(o.place.clone()).or_default()};
            let ids=pairs.entry((goods.give,goods.want)).or_default();
            // want_qty/qty 升序与买序一致；worth 同货对化简也同向，再按 seq 升序。
            // 两量均为正且不超过 MAX_SAFE < 2^53，交叉乘积 < 2^106，不溢出 i128。
            let at=ids.binary_search_by(|id|{
                let a=lookup(id);
                (i128::from(a.want_qty)*i128::from(o.qty)).cmp(&(i128::from(o.want_qty)*i128::from(a.qty)))
                    .then(a.seq.cmp(&o.seq))
            }).unwrap_err();
            ids.insert(at,o.id.clone());
        }
    }

    fn remove(&mut self,people:&Population,site:Site,o:&Offer){
        fn erase<K:Ord>(map:&mut BTreeMap<K,BTreeSet<String>>,key:&K,id:&str){
            let Some(ids)=map.get_mut(key) else{return;};
            ids.remove(id);
            if ids.is_empty(){map.remove(key);}
        }
        let maker=people.id(&o.maker);
        erase(&mut self.own,&maker,&o.id);
        let local=self.place.get_mut(&site).expect("listing bucket");
        let at=local.binary_search_by(|(id,_)|id.cmp(&o.id)).expect("listed offer");
        local.remove(at);if local.is_empty(){self.place.remove(&site);}
        erase(&mut self.until,&o.expires,&o.id);
        if let Some(to)=&o.party{
            erase(&mut self.hearing,&o.hear,&o.id);
            erase(&mut self.talk,&maker,&o.id);
            erase(&mut self.talk,&people.id(to),&o.id);
        }else{
            let goods=o.goods();
            let key=(goods.give,goods.want);
            let pairs=self.pairs.get_mut(o.place.as_str()).expect("public place bucket");
            let ids=pairs.get_mut(&key).expect("public pair bucket");
            let at=ids.iter().position(|id|id==&o.id).expect("public pair entry");
            ids.remove(at);
            if ids.is_empty(){pairs.remove(&key);}
            if pairs.is_empty(){self.pairs.remove(o.place.as_str());}
        }
    }
}
use serde_json::{json, Value};

// 根单仍在时，按参与者保存该人第一句的时刻和最后一句。根单收起时一起释放。
#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Word{
    pub speaker:Person,pub began:i64,pub qty:i64,pub want:i64,pub paused:bool,
}

// 在挂牌和读档时由已核实的品名解析。金额、数量、交付能力仍按此刻实况判。
#[derive(Clone,Copy,PartialEq)]
pub struct GoodsPair{
    pub give:Good,pub want:Good,pub gives_money:bool,pub wants_money:bool,
}

// 居民比价时只保留实际报出的四项。新挂单与菜单走同一个提交入口。
pub(crate) struct Listing{
    pub from:String,pub want:String,pub qty:i64,pub want_qty:i64,
}
impl Listing{
    pub fn new(from:&str,want:&str,qty:i64,want_qty:i64)->Self{
        Self{from:from.into(),want:want.into(),qty,want_qty}
    }
}
struct TradeInput<'a>{
    offer:Option<&'a str>,want:Option<&'a str>,minutes:Option<i64>,
    lot:Option<(&'a str,&'a str)>,qty:Option<i64>,want_qty:Option<i64>,
}
impl GoodsPair{
    fn new(c:&County,give:&str,want:&str)->Self{
        Self{give:c.products.id[give],want:c.products.id[want],gives_money:c.items[give].medium,wants_money:c.items[want].medium}
    }
}
#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Offer{
    #[serde(skip)]
    slot:u32,
    #[serde(skip)]
    pub(crate) uid:u64,
    #[serde(skip)]
    is_visitor:bool,
    #[serde(skip)]
    pair:Option<GoodsPair>,
    #[serde(skip)]
    publisher:Option<Person>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub words:Vec<Word>,
    pub seq:u64,
    pub id:String,
    pub place:String,
    pub maker:String,
    pub from:String,
    // 成件的原始身份随条款存档。仅凭现有账本无法区分已交出的成件和合过批的散货。
    #[serde(skip_serializing_if="Option::is_none")]
    instance:Option<String>,
    #[serde(default)]
    want_from:WantBound,
    pub give:String,
    pub qty:i64,
    pub want:String,
    pub want_qty:i64,
    pub party:Option<String>,
    pub thread:Option<String>,
    pub hear:i64,
    pub start:i64,
    pub replied:Option<(i64,i64)>,
    pub previous:Option<(i64,i64)>,
    pub expires:i64,
}
#[derive(Clone,Copy,PartialEq,Eq)]
struct MobileCheck{departure:Option<i64>,location:crate::index::Site,pos:[i64;3],motion:crate::motion::Motion}
// 挂单人名下的账户、核验时的账户版本、行商当时的脚程，以及核验结果。
// 手上拿着的单件还看挂单人当时是否闲着，散货这一项为空。
type MakerCheck=(crate::ledger::Owner,u64,Option<MobileCheck>,Option<bool>,Result<(),Refusal>);
// 只存可重算的核验结果，丢掉也不改变任何结算。按单号只查不遍历，撤单、到期和读档时清掉。
#[derive(Default)]
pub(crate) struct WorkerScratch{
    checked:std::cell::RefCell<crate::index::NameMap<u64,MakerCheck>>,
    #[cfg(test)]
    checked_counts:std::cell::RefCell<crate::index::NameMap<u64,(usize,usize)>>,
}
impl WorkerScratch{
    #[cfg(test)]
    fn checked(&self,key:&u64)->Option<MakerCheck>{self.checked.borrow().get(key).copied()}
    fn remember(&self,key:&u64,row:MakerCheck){
        let mut rows=self.checked.borrow_mut();
        if let Some(old)=rows.get_mut(key){*old=row;}else{rows.insert(*key,row);}
    }
    pub(crate) fn forget(&mut self,key:&u64){
        self.checked.get_mut().remove(key);
        #[cfg(test)]
        self.checked_counts.get_mut().remove(key);
    }
    pub(crate) fn clear(&mut self){
        self.checked.get_mut().clear();
        #[cfg(test)]
        self.checked_counts.get_mut().clear();
    }
    #[cfg(test)]
    pub(crate) fn checked_counts(&self,key:&u64)->(usize,usize){self.checked_counts.borrow().get(key).copied().unwrap_or_default()}
    #[cfg(test)]
    fn count(&self,key:&u64,hit:bool){
        let mut rows=self.checked_counts.borrow_mut();
        let n=rows.entry(*key).or_default();
        if hit{n.0+=1;}else{n.1+=1;}
    }
}
// 挂单与簿子由分片线程共读，核验缓存只能放在 WorkerScratch。混回来时，这里编不过。
const _:fn()=||{fn assert_sync<T:Sync>(){} assert_sync::<Offer>();assert_sync::<Offers>();assert_sync::<ShardOffers>();};
pub(crate) fn extra_mass(c:&County,give:&str,qty:i64,take:&str,n:i64)->i128{
    let mass=|name:&str|c.items.get(name).map_or(0,|it|i128::from(it.mass));
    mass(take)*i128::from(n)-mass(give)*i128::from(qty)
}

// 决策和网页只拿公开报价。出物账户和当事人标识留在交易写者内。
#[cfg_attr(test,derive(Clone))]
pub struct Quote<'a>{
    pub goods:GoodsPair,
    pub seq:u64,
    pub reason:Option<&'static str>,
    cannot:OnceCell<Option<Refusal>>,
    payment:Option<Rc<QuotePayment<'a>>>,
    #[cfg(test)]
    evaluations:std::cell::Cell<usize>,
    pub id:&'a str,pub place:&'a str,pub mine:bool,pub reply:bool,
    pub give:&'a str,pub want:&'a str,pub qty:i64,pub want_qty:i64,
    pub thread:Option<&'a str>,pub start:i64,pub replied:Option<(i64,i64)>,pub previous:Option<(i64,i64)>,
    pub expires:i64,pub hear:i64,pub busy:bool,pub answerable:bool,pub paused:bool,
}

// 批次引用随投影持有，避免向同一视图的 lots 借用。所有报价共享一次惰性清点。
struct QuotePayment<'a>{
    game:&'a Game,c:&'a County,id:&'a str,
    lots:Vec<(&'a String,&'a crate::ledger::Lot)>,
    from_ledger:bool,
    stock:OnceCell<BTreeMap<Good,PaymentStock<'a>>>,
}
impl<'a> QuotePayment<'a>{
    fn lots(&self)->impl Iterator<Item=(&'a String,&'a crate::ledger::Lot)>+'_ {
        self.game.ledger().in_hand(self.id).filter(|_|self.from_ledger)
            .chain(self.lots.iter().copied().filter(|_|!self.from_ledger))
    }
    fn evaluate(&self,o:&Quote<'_>)->Result<(),Refusal>{
        if o.reply{
            if let Some(pay)=self.game.bound_payment(self.c,self.id,&self.game.offers()[o.id])?{
                return self.game.side_payment(self.c,self.id,pay.pieces(),o.give,o.qty,false);
            }
        }
        let payment=self.stock.get_or_init(||{
            let mut payment=BTreeMap::<Good,PaymentStock<'_>>::new();
            for (key,lot) in self.lots(){
                if !payment_eligible(self.id,lot){continue;}
                let Some(g)=lot.good else{continue};
                payment.entry(g).or_default().add(self.game,self.c,self.id,key,lot);
            }
            #[cfg(test)]
            assert!(payment.values().all(|stock|stock.total>0),"ineligible goods in quote payment table");
            payment
        });
        let stock=payment.get(&o.goods.want).ok_or("why_not_enough")?;
        #[cfg(test)]
        assert_eq!(stock.free.map(|x|x.0),Game::pay_from(self.lots()
            .filter(|(k,l)|l.owner==self.id&&self.game.can_pay(self.c,self.id,k,l)),o.want,1).map(|x|x.0));
        let pay=stock.select(self.game,self.c,self.id,o.want,o.want_qty,self.lots())?;
        self.game.side_payment(self.c,self.id,pay.pieces(),o.give,o.qty,false)
    }
}
impl Offer{
    // 单号由挂出地点与当地序号拼成，序号不超过当地已发的数。
    fn issued_by(&self,c:&County,ids:&IdAuthority)->bool{
        c.geo.by_name.get(&self.place).is_some_and(|&site|
            self.id==numbered("offer",site,self.seq)&&(1..=ids.site_offer_seq(site)).contains(&self.seq))
    }
    fn valid_numbers(&self)->bool{
        self.want_from.valid(self.want_qty)&&self.instance.as_ref().is_none_or(|key|!key.is_empty()&&self.qty==1)
            &&self.expires<=MAX_SAFE && std::iter::once((self.qty,self.want_qty)).chain(self.replied)
            .chain(self.previous).chain(self.words.iter().map(|w|(w.qty,w.want)))
            .all(|(q,w)|quantity(q.into()).is_some()&&quantity(w.into()).is_some())
    }
    fn restore_pair(&mut self,c:&County){
        self.pair=Some(GoodsPair::new(c,&self.give,&self.want));
    }
    fn public_pair(&self)->Option<(Good,Good)>{self.party.is_none().then(||(self.goods().give,self.goods().want))}
    pub fn goods(&self)->GoodsPair{self.pair.expect("indexed goods")}
    pub fn visible(&self,id:&str,site:&str,now:i64)->bool{
        self.shown_to(self.maker==id,id,site,now)
    }
    fn shown_to(&self,mine:bool,id:&str,site:&str,now:i64)->bool{
        now<self.expires && (mine || (self.hear<=now && self.party.as_deref().is_none_or(|p|p==id) && site==self.place))
    }
}

impl Quote<'_>{
    #[cfg(test)]
    pub(crate) fn payment_pending(&self)->bool{self.payment.is_some()&&self.cannot.get().is_none()}
    #[cfg(test)]
    pub(crate) fn reference_cannot(&self)->Option<Refusal>{
        if let Some(payment)=&self.payment{payment.evaluate(self).err()}else{self.cannot.get().copied().flatten()}
    }
    pub fn cannot(&self)->Option<Refusal>{
        *self.cannot.get_or_init(||{
            #[cfg(test)]
            {self.evaluations.set(self.evaluations.get()+1);assert_eq!(self.evaluations.get(),1);}
            let result=self.payment.as_ref().and_then(|p|p.evaluate(self).err());
            #[cfg(test)]
            lazy_payment_020::evaluated(self,result);
            result
        })
    }
    pub fn shown(&self,now:i64)->Value{
        let cannot=self.cannot();
        let mut q=json!({"id":self.id,"mine":self.mine,"place":self.place,"counter":self.reply,"thread":self.thread,
            "give":{"resource":self.give,"qty":self.qty.to_string()},"want":{"resource":self.want,"qty":self.want_qty.to_string()},
            "expiresAtMinute":self.expires,"expiresIn":self.expires-now});
        if self.mine&&self.reply{q["heardIn"]=json!((self.hear-now).max(0));}
        if let Some(reason)=self.reason{q["makerCannot"]=json!({"code":DENIED,"facts":{"reason":reason}});}
        else if cannot==Some("E-ACT-BUSY"){q["cannot"]=json!({"code":"E-ACT-BUSY","facts":{}});}
        else if let Some(reason)=cannot{q["cannot"]=json!({"code":DENIED,"facts":{"reason":reason}});}
        q
    }
}

impl Game {
    pub fn posted(&self,who:Person)->impl Iterator<Item=&Offer>{
        Merged::of(self.book().near(who).map(move |s|s.of(s.book.own.get(&who)))).map(|(_,o)|o).filter(|o|self.book().covers(o))
    }
    pub fn talks<'a>(&'a self,id:&str)->impl Iterator<Item=&'a Offer>+use<'a>{
        let who=self.actors().id(id);
        Merged::of(self.book().near(who).map(move |s|s.of(s.book.talk.get(&who)))).map(|(_,o)|o).filter(|o|self.book().covers(o))
    }
    // nextHearing 是独立时钟。说话人离开或撤回时删索引，不能覆盖听者自己的闹钟。
    pub fn next_hearing(&self)->Option<i64>{
        self.book().shards.iter().filter_map(|s|s.book.hearing.range(self.minute+1..).next()).map(|(&at,_)|at).min()
    }

    pub fn audible(&self)->BTreeSet<Person>{
        self.book().shards.iter().flat_map(|s|s.book.hearing.range(..=self.minute).flat_map(|(_,ids)|ids).map(|key|&s.rows[key])).filter_map(|o|{
            let to=self.actors().id(o.party.as_deref()?);
            [to,self.actors().id(&o.maker)].iter().all(|&i|self.actors().nearby(i).is_some_and(|a|a.site()==&o.place)).then_some(to)
        }).collect()
    }

    pub fn waiting(&self,id:&str)->Option<i64>{
        self.talks(id).filter(|o|o.maker==id&&o.expires>self.minute).map(|o|o.expires).min()
    }
    fn conversing_elsewhere(&self,id:impl Whom,peer:&str)->bool{
        let id=id.whom(self.actors());
        self.other_talk(self.talking(id.i()),&id,peer)
    }
    fn talking(&self,who:Person)->impl Iterator<Item=&Offer>{self.book().near(who).flat_map(move |s|s.of(s.book.talk.get(&who))).map(|(_,o)|o).filter(|o|self.book().covers(o))}
    fn other_talk<'a>(&self,mut talks:impl Iterator<Item=&'a Offer>,id:&str,peer:&str)->bool{
        talks.any(|o|o.expires>self.minute&&o.party.as_deref().is_some_and(|to|
            (o.maker==id&&to!=peer)||(to==id&&o.maker!=peer)))
    }
    // 等待不占手。还价人与挂单人都必须当面、清醒且空闲，菜单和提交共用这一判断。
    fn face(&self,c:&County,id:impl Whom,peer:&str)->Result<(),Refusal>{
        let id=id.whom(self.actors());
        self.face_to_face(Some(c),id.i(),self.actors().id(peer))
    }
    fn face_to_face(&self,c:Option<&County>,id:Person,peer:Person)->Result<(),Refusal>{
        let me=&self.actors()[id];
        if id==peer{return Err("why_not_same_place");}
        let Some(other)=self.actors().nearby(peer) else{return Err("why_maker_away")};
        if !other.visible_at(me.site()){return Err("why_maker_away");}
        if me.busy(){return Err("E-ACT-BUSY");}
        if other.busy(){return Err("why_maker_busy");}
        if me.lost||other.lost||c.is_some_and(|c|!me.able(c)||!other.able(c)){return Err("why_maker_unable");}
        Ok(())
    }

    fn can_answer(&self,id:impl Whom,peer:&str)->bool{
        let id=id.whom(self.actors());
        self.waiting(&id).is_none()
            && !self.conversing_elsewhere(id,peer)&&!self.conversing_elsewhere(peer,&id)
    }
    #[cfg(test)]
    pub fn quotes<'a>(&'a self,id:&str,site:&str)->Vec<Quote<'a>>{
        self.project_quotes(None,id,site)
    }
    fn project_quotes<'a>(&'a self,terms:Option<(&'a County,&[(&'a String,&'a crate::ledger::Lot)],bool)>,id:impl Whom,site:&str)->Vec<Quote<'a>>{
        let id=id.whom(self.actors());
        #[cfg(test)]
        if let Some((_,lots,true))=terms{
            assert_eq!(lots.iter().copied().filter(|(_,l)|payment_eligible(id.name(),l)).map(|(k,_)|k).collect::<Vec<_>>(),
                self.ledger().in_hand(id.name()).filter(|(_,l)|payment_eligible(id.name(),l)).map(|(k,_)|k).collect::<Vec<_>>(),
                "ledger quote payment batch order");
        }
        let me=id.i();
        // 多半问的就是脚下，直接用本人的地点编号。
        let a=&self.actors()[me];
        let shard=if a.site()==site&&!self.book().shards.is_confined(){self.book().shards.at(self.book().shards.map().at(a.location()))}else{self.book().at(site)};
        let local=self.book().shards.map().site(site).and_then(|s|shard.book.place.get(&s)).map_or(&[][..],Vec::as_slice);
        let mine=self.book().near(me).map(|s|self.book().listed(s,s.book.own.get(&me)).count()).sum::<usize>();
        if local.is_empty()&&mine==0{return Vec::new();}
        let quiet=self.book().shards.iter().all(|s|s.book.talk.is_empty());
        let incoming:Vec<_>=if quiet{Vec::new()}else{self.talking(me).collect()};
        let waiting=!incoming.is_empty()&&self.waiting(&id).is_some();
        let mut rows=Vec::with_capacity(local.len().max(mine));
        // 一次感知按货种清点本人随身批次，报价与成交共用选批口径。
        let mut payment=None;
        // 本人的挂牌通常也在当地。只有确有异地单时才合并两个有序索引。
        let here=mine==0||shard.book.own.get(&me).is_some_and(|own|own.len()==mine&&own.iter().all(|id|local.binary_search_by(|(key,_)|key.cmp(id)).is_ok()));
        // 各处都没人在谈时，不必逐个去查挂单人的话头。
        let me_busy=a.busy();
        let me_lost=a.lost;
        let me_site=a.site();
        let me_able=OnceCell::new();
        let mut last_maker:Option<(Person,bool)>=None;
        let mut checked=Some(self.scratch.checked.borrow());
        let mut append=|o:&'a Offer|{
            let maker=o.publisher.expect("indexed offer");
            if !o.shown_to(maker==me,&id,site,self.minute){return;}
            // 不在手上的挂单人必在别处，与走开的人同样看待。
            let seller=self.actors().nearby(maker);
            let busy=seller.is_some_and(|a|a.busy());
            let absent=(maker!=me&&!seller.is_some_and(|a|a.visible_at(site))).then_some("why_maker_away");
            // 忙碌的挂单人已经无法交割和答话，无须再次核算双方接触条件。
            let face=if let Some(reason)=absent{Err(reason)}else if busy{Err("why_maker_busy")}else{
                (||{
                    if me==maker{return Err("why_not_same_place");}
                    let other=seller.ok_or("why_maker_away")?;
                    if !other.visible_at(me_site){return Err("why_maker_away");}
                    if me_busy{return Err("E-ACT-BUSY");}
                    if me_lost||other.lost{return Err("why_maker_unable");}
                    if let Some((c,_,_))=terms{
                        if !*me_able.get_or_init(||a.able(c)){return Err("why_maker_unable");}
                        let able=if let Some((_,able))=last_maker.filter(|r|r.0==maker){able}
                        else{
                            let able=other.able(c);
                            last_maker=Some((maker,able));
                            able
                        };
                        if !able{return Err("why_maker_unable");}
                    }
                    Ok(())
                })()
            };
            let own_error=terms.filter(|_|me!=maker&&o.thread.is_some()).and_then(|(c,_,_)|self.bound_payment(c,&id,o).err());
            let answerable=own_error.is_none()&&!waiting&&!busy&&face.is_ok()&&(quiet||
                !self.other_talk(incoming.iter().copied(),&id,&o.maker)&&!self.other_talk(self.talking(maker),&o.maker,&id));
            let mut reason=if own_error.is_some(){None}else{absent.or(busy.then_some("why_maker_busy"))};
            let mut cannot=OnceCell::from(own_error);
            let mut payer=None;
            if let Some((c,_lots,from_ledger))=terms.filter(|_|reason.is_none()&&own_error.is_none()){
                reason=self.maker_side_cached(c,o,&mut checked).err();
                if maker!=me&&reason.is_none(){
                    if let Err(reason)=face{cannot=OnceCell::from(Some(reason));}
                    else{
                        cannot=OnceCell::new();
                        payer=Some(Rc::clone(payment.get_or_insert_with(||Rc::new(QuotePayment{
                            game:self,c,id:self.actors().name(me),lots:if from_ledger{Vec::new()}else{_lots.to_vec()},from_ledger,stock:OnceCell::new(),
                        }))));
                    }
                }
            }
            let answerable=answerable&&(reason.is_none()||terms.is_none_or(|(c,_,_)|self.counter_piece(c,o).is_ok()));
            let word=o.words.iter().find(|w|w.speaker==me);
            rows.push(Quote{goods:o.goods(),reason,cannot,payment:payer,
                #[cfg(test)] evaluations:std::cell::Cell::new(0),
                seq:o.seq,id:&o.id,place:&o.place,mine:maker==me,reply:o.party.is_some(),give:&o.give,want:&o.want,
                qty:o.qty,want_qty:o.want_qty,thread:o.thread.as_deref(),start:if let Some(key)=&o.thread{
                    self.offers().get(key).filter(|r|r.publisher==Some(me)).map_or(o.start,|r|r.start)
                }else{word.map_or(self.minute,|w|w.began)},
                replied:o.replied.or_else(||word.map(|w|(w.qty,w.want))),previous:o.previous,paused:word.is_some_and(|w|w.paused),
                expires:o.expires,hear:o.hear,busy:reason.is_some(),answerable});
        };
        if here{for &(_,slot) in local{append(shard.rows.at(slot));}}
        else{
            let all:BTreeMap<_,_>=local.iter().map(|(id,slot)|(id,shard.rows.at(*slot))).chain(self.posted(me).map(|o|(&o.id,o))).collect();
            for o in all.into_values(){append(o);}
        }
        #[cfg(test)]
        lazy_payment_020::projected(&rows,site);
        rows
    }

    // 两腿都按交割后的容积核算。允许先挂出暂时收不下的单，界面和居民应单都看同一份拒因。
    fn side(&self,c:&County,who:&str,key:&str,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let missing=if maker{"why_maker_not_enough"}else{"why_not_enough"};
        let lot=self.ledger().lot(who,key).ok_or(missing)?;
        self.side_lot(c,who,key,lot,qty,take,n,maker)?;
        if c.visitors.contains_key(who){self.mobile_goods(c,who,&lot.resource,qty,take,n,maker)?;}
        Ok(())
    }
    fn side_lot(&self,c:&County,who:&str,key:&str,lot:&crate::ledger::Lot,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        self.side_payment(c,who,&[PaymentPiece{key,lot,qty}],take,n,maker)
    }
    fn check_piece(&self,c:&County,who:&str,p:&PaymentPiece<'_>,maker:bool)->Result<(),Refusal>{
        let missing=if maker{"why_maker_not_enough"}else{"why_not_enough"};
        if p.lot.place.is_some(){return Err(if maker{"why_maker_put_down"}else{"why_already_put_down"});}
        if p.lot.qty<p.qty.into(){return Err(missing);}
        self.give_lot(c,who,p.key,p.lot,p.qty).map_err(|why|match (maker,why){
            (true,"why_set_aside")=>missing,
            (true,"why_held_piece")=>"why_maker_held_piece",
            (true,"why_vessel_not_empty")=>"why_maker_vessel_not_empty",
            _=>why,
        })?;
        Ok(())
    }
    fn side_payment(&self,c:&County,who:&str,pieces:&[PaymentPiece<'_>],take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        for p in pieces{self.check_piece(c,who,p,maker)?;}
        if c.products.needs_vessel(take){
            let need=if maker{"why_maker_no_container"}else{"why_no_container"};
            let capacity=self.ledger().room(c,who,take,None).map_err(|_|need)?;
            if capacity<n.into(){return Err(need);}
            let mut given=0;
            for p in pieces{given+=p.qty as i128*crate::ledger::Ledger::capacity(c,p.lot,take).map_err(|_|need)?;}
            if capacity-given<n.into(){
                return Err(if maker{"why_maker_container_given_away"}else{"why_container_given_away"});
            }
        }
        Ok(())
    }
    pub(crate) fn mobile_exchange(&self,c:&County,who:&str,key:&str,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let lot=self.ledger().lot(who,key).ok_or(INVALID)?;
        self.mobile_goods(c,who,&lot.resource,qty,take,n,maker)
    }
    // 同种付款货按整组总量计净重，义务履约仍通过原有单来源接口调用。
    fn mobile_goods(&self,c:&County,who:&str,give:&str,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let extra=extra_mass(c,give,qty,take,n);
        if extra>0{
            self.mobile_load(c,who,extra,maker,self.actors()[who].effective_motion(c,self.minute))?;
        }
        Ok(())
    }
    fn mobile_load(&self,c:&County,who:&str,extra:i128,maker:bool,motion:crate::motion::Motion)->Result<(),Refusal>{
            let mass=self.ledger().mass(c,who)+extra;
            self.caravan_exchange_motion(c,who,mass,motion).map_err(|why|
                if maker&&why=="why_too_heavy"{"why_maker_too_heavy"}else{why})?;
            if motion.load(&c.parameters.speed,c.scale,mass).1<=0{
                return Err(if maker{"why_maker_too_heavy"}else{"why_too_heavy"});
            }
        Ok(())
    }

    // 行情和备货只读脚下别人摆出的公开单。不必为每名旁观者试算其私人付款腿。
    fn maker_side(&self,c:&County,o:&Offer)->Result<(),Refusal>{
        self.maker_side_cached(c,o,&mut Some(self.scratch.checked.borrow()))
    }
    fn maker_side_cached<'s>(&'s self,c:&County,o:&Offer,checks:&mut Option<std::cell::Ref<'s,crate::index::NameMap<u64,MakerCheck>>>)->Result<(),Refusal>{
        let cached=checks.as_ref().and_then(|rows|rows.get(&o.uid)).copied();
        let busy=||self.actors()[o.publisher.expect("indexed offer")].busy();
        let valid=cached.is_some_and(|(slot,version,_,hand,_)|version==self.ledger().version(slot)&&hand.is_none_or(|was|was==busy()));
        let mut extra=0;
        let state=if valid&&cached.unwrap().2.is_none(){None}else{
            if o.is_visitor{extra=extra_mass(c,&o.give,o.qty,&o.want,o.want_qty);}
            if extra>0{
                let a=&self.actors()[&o.maker];let p=a.pos();
                Some(MobileCheck{departure:a.departure(c),location:a.location(),pos:[p.w,p.x,p.y],motion:a.effective_motion(c,self.minute)})
            }else{None}
        };
        // 先验持有人版本，再查可能已经移走的批次。
        if let Some((_,_,previous,_,out))=cached{
            if valid&&previous==state{
                #[cfg(test)]
                {self.scratch.count(&o.uid,true);
                assert_eq!(out,self.maker_piece(o).and_then(|p|self.side(c,&o.maker,p.key,o.qty,&o.want,o.want_qty,true)),"stale maker side {}",o.id);}
                return out;
            }
        }
        let PaymentPiece{key,lot,..}=self.maker_piece(o)?;
        #[cfg(test)]
        self.scratch.count(&o.uid,false);
        let result=self.side_lot(c,&o.maker,key,lot,o.qty,&o.want,o.want_qty,true).and_then(|()|
            if let Some(state)=state{self.mobile_load(c,&o.maker,extra,true,state.motion)}else{Ok(())});
        if let Some(slot)=self.ledger().owner(&o.maker){
            drop(checks.take());
            self.scratch.remember(&o.uid,(slot,self.ledger().version(slot),state,(!lot.loose).then(busy),result));
            *checks=Some(self.scratch.checked.borrow());
        }
        result
    }

    // 地点、听见时刻、忙闲与谈判对象仍逐次读。付款腿不跨人共享，实际成交重验双方。
    pub fn standing<'a,W:Whom>(&'a self,c:&'a County,id:W,site:&str)->impl Iterator<Item=&'a Offer>+use<'a,W>{
        let id=id.whom(self.actors());
        let me=id.i();
        let at=c.geo.by_name.get(site).copied();
        let here=at.map(|i|c.geo.name(i));
        let shards=&self.book().shards;
        let shard=shards.at(at.map_or(ShardId(0),|i|shards.map().at(i)));
        at.and_then(|s|shard.book.place.get(&s)).into_iter().flatten().map(|(_,slot)|shard.rows.at(*slot)).filter(move |o|
            o.party.is_none()&&o.publisher!=Some(me)&&o.expires>self.minute&&o.hear<=self.minute&&
            self.actors().nearby(o.publisher.expect("indexed offer")).is_some_and(|a|here.is_some_and(|site|a.visible_at(site))&&!a.busy())&&
            self.maker_side(c,o).is_ok())
    }

    pub fn visible_terms<'a>(&'a self,c:&'a County,id:impl Whom,site:&str,lots:&[(&'a String,&'a crate::ledger::Lot)])->Vec<Quote<'a>>{
        let id=id.whom(self.actors());
        self.project_quotes(Some((c,lots,false)),id,site)
    }

    pub(crate) fn ledger_terms<'a>(&'a self,c:&'a County,id:impl Whom,site:&str,lots:&[(&'a String,&'a crate::ledger::Lot)])->Vec<Quote<'a>>{
        self.project_quotes(Some((c,lots,true)),id,site)
    }
    pub(crate) fn has_local_offers(&self,site:Site)->bool{
        let shards=&self.book().shards;
        shards.at(shards.map().at(site)).book.place.get(&site).is_some_and(|rows|!rows.is_empty())
    }

    pub fn handover(&self,c:&County,owner:&str,key:&str,amount:i64)->Result<(),Refusal>{
        let lot=self.ledger().lot(owner,key).ok_or("why_not_enough")?;
        self.give_lot(c,owner,key,lot,amount)
    }
    pub(crate) fn give_lot(&self,c:&County,owner:&str,key:&str,lot:&crate::ledger::Lot,amount:i64)->Result<(),Refusal>{
        if amount<=0||lot.qty<i128::from(amount){return Err("why_not_enough");}
        if !lot.spendable{return Err("why_set_aside");}
        if lot.place.is_some(){return Err("why_already_put_down");}
        if !lot.loose{
            let carry=c.parameters.stow["carryKind"].as_str().ok_or(INVALID)?;
            if lot.instance.is_none()||lot.qty!=1||lot.holding.as_deref()!=Some(carry)
                ||self.actors()[owner].busy(){return Err("why_held_piece");}
        }
        if lot.good.is_some_and(|g|c.products.plain[g.0]){return Ok(());}
        let item=c.items.get(&lot.resource).filter(|r|r.trade).ok_or(DENIED)?;
        // 身上没有它盛得了的货，它必是空的，不必逐种排装载。
        let filled=||lot.good.is_none_or(|g|self.ledger().in_hand(owner)
            .any(|(_,l)|l.good.is_some_and(|k|c.products.fits[g.0].iter().any(|f|f.0==k))));
        if !item.fits.is_empty()&&filled()&&!self.ledger().contents(c,owner,key,amount.into())?.is_empty(){return Err("why_vessel_not_empty");}
        Ok(())
    }
    pub(crate) fn can_pay(&self,c:&County,id:&str,k:&str,l:&crate::ledger::Lot)->bool{
        l.place.is_none()&&l.spendable&&l.qty>0&&
            (l.loose&&l.good.is_some_and(|g|c.products.plain[g.0])||self.give_lot(c,id,k,l,1).is_ok())
    }
    pub fn payment(&self,id:&str,good:&str,amount:i64)->Option<String>{
        self.paying(id,good,amount).cloned()
    }
    fn payment_group<'a>(&'a self,c:&County,id:&str,good:&str,amount:i64)->Result<Payment<'a>,Refusal>{
        let mut stock=PaymentStock::default();
        for (k,l) in self.ledger().in_hand(id).filter(|(_,l)|l.resource==good){stock.add(self,c,id,k,l);}
        stock.select(self,c,id,good,amount,self.ledger().in_hand(id))
    }
    fn paying(&self,id:&str,good:&str,amount:i64)->Option<&String>{
        Self::pay_from(self.ledger().in_hand(id),good,amount).map(|(k,_)|k)
    }
    fn pay_from<'a>(lots:impl Iterator<Item=(&'a String,&'a crate::ledger::Lot)>,good:&str,amount:i64)
        ->Option<(&'a String,&'a crate::ledger::Lot)>{
        lots.filter(|(_,l)|l.place.is_none()&&l.spendable&&l.resource==good&&l.qty>=i128::from(amount))
            .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)))
    }

    pub fn withdraw(&mut self,id:impl Whom) {
        let id=id.whom(self.actors());
        self.expire();
        let i=id.i();
        while let Some(key)=self.book().first_of(i).cloned(){
            if self.metrics.flow{eprintln!("EXCHANGE {}",json!([self.minute,id,"offer.away",key]));}
            self.apply_listing(Change(Edit::Remove{key:&key,pause:true}));
            self.metrics.away+=1;
        }
    }

    // 等还价期间只保护即将过期的原号，不用短暂的答话期限重新定价。
    pub fn hold_listings(&mut self,c:&County,id:impl Whom,by:i64)->Result<(),Refusal>{
        let id=id.whom(self.actors());
        let a=&self.actors()[id];
        let mark=a.body.alarm(c.day,false,true).map(|d|self.minute+d);
        let market=a.recall.market.map(|_|c.parameters.market.hours(self.minute,c.day).0);
        let Some(next)=mark.into_iter().chain(market).filter(|&at|at>by+1).min() else{return Ok(());};
        let keys:Vec<_>=self.posted(id.i()).filter(|o|
            o.party.is_none()&& &o.place==a.site()&&o.expires<=by).map(|o|o.id.clone()).collect();
        for key in keys{
            if let Err(reason)=self.change_listing(c,id,&key,Some(deadline(next,1)?)){
                if !crate::ledger::precondition(reason){return Err(reason);}
            }
        }
        Ok(())
    }

    // 与 reconcileBids / reconcileAsks 一致，原地忙完或下一次决策时还可见旧单。
    // 相同条件只在必要时续到下一分钟，不把原号当重新挂单。
    #[cfg(test)]
    pub fn reconcile(&mut self,c:&County,id:impl Whom,desired:Vec<(bool,Selection)>,next:Option<i64>)->Result<(),Refusal>{
        let id=id.whom(self.actors());
        let rows=desired.into_iter().map(|(urgent,s)|{
            let (_,key)=s.lot.as_ref().filter(|(owner,_)|owner==id.name()).ok_or(DENIED)?;
            Ok((urgent,Listing::new(key,&s.targets["want"],s.numbers["qty"],s.numbers["wantQty"])))
        }).collect::<Result<Vec<_>,Refusal>>()?;
        self.reconcile_after(c,id,rows,next,false)
    }
    pub(crate) fn reconcile_after(&mut self,c:&County,id:impl Whom,mut desired:Vec<(bool,Listing)>,next:Option<i64>,spoke:bool)->Result<(),Refusal>{
        let id=id.whom(self.actors());
        let actor=id.i();
        if desired.is_empty()&&!self.book().owns(actor){return Ok(());}
        let until=match next{Some(t)=>deadline(t,1)?,None=>deadline(self.minute,c.parameters.expiry)?};
        let hold=spoke||self.talks(&id).any(|o|o.party.as_deref()==Some(&id)&&o.hear<=self.minute);
        let mut changes=Vec::new();
        for o in self.posted(actor).filter(|o|o.party.is_none()){
            let found=desired.iter().position(|(_,s)|&o.place==self.actors()[actor].site()&&
                s.want==o.want&&(
                    hold&&o.goods().gives_money&&self.ledger().lot(&id,&s.from).is_some_and(|l|c.items[&l.resource].medium)||
                    // 同批易物换相同件数时，原价仍在本轮愿付量内就续期，不跟自己抬价。
                    s.from==o.from&&(s.want_qty==o.want_qty||
                        o.goods().wants_money&&!o.goods().gives_money&&s.qty==o.qty&&{
                            let difference=(i128::from(o.want_qty)-i128::from(s.want_qty)).abs();
                            difference<=1||difference*10<=i128::from(o.want_qty)
                        })&&
                        (s.qty==o.qty||!o.goods().gives_money&&!o.goods().wants_money&&o.qty<s.qty)));
            if let Some(i)=found{
                if o.expires>=until{desired.remove(i);continue;}
                if self.handover(c,&id,&o.from,o.qty).is_ok(){
                    desired.remove(i);
                    changes.push((o.id.clone(),Some(until)));
                    continue;
                }
            }
            changes.push((o.id.clone(),None));
        }
        for (key,target) in changes{
            self.change_listing(c,id,&key,target)?;
        }
        for (_,listing) in desired{
            // 原单已对账。易物不能在本人忙碌时交割，下一次决定再按当时缺口和可付量开新单。
            if self.actors()[actor].busy()&&!c.items[&listing.want].medium{
                if let Some(l)=self.ledger().lot(&id,&listing.from)
                    .filter(|l|!c.items[&l.resource].medium){
                    if self.metrics.flow{eprintln!("DEFERRED-BID {}",json!([self.minute,id,l.resource,listing.want]));}
                    continue;
                }
            }
            let request=TradeInput{offer:None,want:Some(&listing.want),minutes:Some(until-self.minute),
                lot:Some((&id,&listing.from)),qty:Some(listing.qty),want_qty:Some(listing.want_qty)};
            if let Err(reason)=self.submit_trade(c,id,"offer.post",request){
                if !crate::ledger::precondition(reason){return Err(reason);}
            }
        }
        Ok(())
    }

    pub(crate) fn may_end_offer(&self,c:&County,id:&str,o:&Offer)->bool{
        o.expires>self.minute&&(o.maker==id||o.party.as_deref()==Some(id)
            &&o.visible(id,self.actors()[id].site(),self.minute)&&self.face(c,id,&o.maker).is_ok())
    }

    // 人和居民都提交绝对到期时刻，撤单没有目标时刻。
    fn change_listing(&mut self,c:&County,id:impl Whom,key:&str,until:Option<i64>)->Result<(),Refusal>{
        let id=id.whom(self.actors());
        if !self.actors()[id].able(c){return Err("E-ACT-CAPACITY");}
        self.expire();
        let now=self.minute;
        let actor=&self.actors()[id];
        if actor.away() {return Err("E-ACT-CAPACITY");}
        let o=self.offers().get(key).ok_or(DENIED)?;
        let Some(expiry)=until else{
            if !self.may_end_offer(c,&id,o){return Err(DENIED);}
            let declined=(o.maker!=id.name()).then(||o.clone());
            if self.metrics.flow{eprintln!("EXCHANGE {}",json!([now,id,"offer.cancel",key]));}
            self.metrics.cancelled+=1;
            self.apply_listing(Change(Edit::Remove{key,pause:true}));
            if let Some(offer)=declined{
                self.remember_decline(c,&id,&offer);
                self.wake(&offer.maker,now+1);
            }
            return Ok(());
        };
        if o.maker!=id.name(){return Err(DENIED);}
        if o.party.is_some(){return Err("why_word_not_renewable");}
        if &o.place!=actor.site(){return Err("why_not_same_place");}
        let p=self.maker_piece(o).map_err(|_|"why_not_enough")?;
        self.give_lot(c,&id,p.key,p.lot,p.qty)?;
        let prior=o.expires;
        if expiry<=prior||expiry>MAX_SAFE{return Err(INVALID);}
        self.apply_listing(Change(Edit::Extend{key,expires:expiry}));
        self.metrics.renew+=1;
        if self.metrics.trace.is_some()||self.metrics.flow{eprintln!("EXCHANGE {}",json!([now,id,"offer.renew",key,prior,expiry]));}
        Ok(())
    }

    pub fn trade(&mut self,c:&County,id:impl Whom,op:&str,s:&Selection)->Result<Value,Refusal>{
        let id=id.whom(self.actors());
        if matches!(op,"offer.cancel"|"offer.renew"){
            let key=s.targets.get("offer").ok_or(DENIED)?;
            let until=if op=="offer.renew"{
                let o=self.offers().get(key).filter(|o|o.maker==id.name()&&o.expires>self.minute).ok_or(DENIED)?;
                Some(deadline(o.expires,*s.numbers.get("minutes").ok_or(INVALID)?)?)
            }else{None};
            let prior=self.seats.contains(id.name()).then(||self.offers().get(key).filter(|o|o.maker==id.name()).map(|o|(o.give.clone(),o.qty))).flatten();
            self.change_listing(c,id,key,until)?;
            if let Some((give,n))=prior{
                use crate::game::{Event,Use};
                self.remember(c,&id,Event::Goods(if until.is_some(){Use::RenewOffer}else{Use::CancelOffer},give,n.into()));
            }
            return Ok(json!({}));
        }
        self.submit_trade(c,id,op,TradeInput{
            offer:s.targets.get("offer").map(String::as_str),want:s.targets.get("want").map(String::as_str),
            minutes:s.numbers.get("minutes").copied(),lot:s.lot.as_ref().map(|(h,k)|(h.as_str(),k.as_str())),
            qty:s.numbers.get("qty").copied(),want_qty:s.numbers.get("wantQty").copied(),
        })
    }

    fn submit_trade(&mut self,c:&County,id:impl Whom,op:&str,s:TradeInput<'_>)->Result<Value,Refusal>{
        let id=id.whom(self.actors());
        if !self.actors()[id].able(c){return Err("E-ACT-CAPACITY");}
        // 拒绝旧号时不借机清理到期单。先按当前时刻核验可见性和本人承诺。
        if matches!(op,"offer.counter"|"offer.accept"){
            let o=s.offer.and_then(|k|self.offers().get(k))
                .filter(|o|o.visible(&id,self.actors()[id].site(),self.minute)&&o.maker!=id.name()).ok_or(DENIED)?;
            self.bound_payment(c,&id,o)?;
        }
        self.expire();
        let now=self.minute;
        let actor=&self.actors()[id];
        if actor.busy()&&matches!(op,"offer.counter"|"offer.accept"){return Err("E-ACT-BUSY");}
        if actor.away() {return Err("E-ACT-CAPACITY");}
        let add=|minutes|deadline(now,minutes);
        let site=actor.site().clone();
        let old=s.offer.filter(|_|op!="offer.post").and_then(|key|self.offers().get(key)).cloned();
        let mut party=None;
        let mut thread=None;
        let mut hear=now;
        let mut start=now;
        let mut replied=None;
        let (want,expires)=match op {
            "offer.post"=>(s.want.ok_or(INVALID)?.to_owned(),add(s.minutes.ok_or(INVALID)?)?),
            "offer.accept"|"offer.counter"=>{
                let o=old.as_ref().ok_or(DENIED)?;
                self.face(c,id,&o.maker)?;
                let root=o.thread.clone().unwrap_or_else(||o.id.clone());
                if op=="offer.accept"{
                    let pay=match self.bound_payment(c,&id,o)?{
                        Some(pay)=>pay,None=>self.payment_group(c,&id,&o.want,o.want_qty)?,
                    };
                    self.side_payment(c,&id,pay.pieces(),&o.give,o.qty,false)?;
                    let from=self.maker_piece(o)?.key;
                    self.side(c,&o.maker,from,o.qty,&o.want,o.want_qty,true)?;
                    self.mobile_goods(c,&id,&o.want,o.want_qty,&o.give,o.qty,false)?;
                    if !c.visitors.contains_key(&o.maker){self.mobile_exchange(c,&o.maker,from,o.qty,&o.want,o.want_qty,true)?;}
                    let maker=Leg{from:Source::Lot(o.maker.clone(),from.into()),resource:o.give.clone(),qty:o.qty.into(),to:Some((id.name().into(),None))};
                    let payment=|p:&PaymentPiece<'_>|Leg{from:Source::Lot(id.name().into(),p.key.into()),resource:o.want.clone(),qty:p.qty.into(),to:Some((o.maker.clone(),None))};
                    // 常见散货仍用栈上两腿；多批一次性提交给同一交割写者。
                    let single;
                    let multiple;
                    let legs=match &pay{
                        Payment::One(p)=>{single=[maker,payment(p)];single.as_slice()},
                        Payment::Many(p)=>{multiple=std::iter::once(maker).chain(p.iter().map(payment)).collect::<Vec<_>>();multiple.as_slice()},
                    };
                    #[cfg(test)]
                    self.observe_vessel_sale(c,legs,true);
                    self.hand_over(c,legs)?;
                    #[cfg(test)]
                    if self.fail_exchange {panic!("injected after payment before removing offer");}
                    self.apply_listing(Change(Edit::Remove{key:&o.id,pause:false}));
                    #[cfg(test)]
                    self.observe_vessel_sale(c,legs,false);
                    self.metrics.accept+=1;
                    #[cfg(test)]
                    {
                        let id=id.name();
                        // 以物易物有两条货物流，但只完成一笔交易。
                        if [id,o.maker.as_str()].iter().any(|who|c.residents.get(*who).is_some_and(|r|r.market.as_ref()==Some(&site))){
                            self.metrics.market_deals+=1;
                        }
                        for (seller,buyer,goods,n,pay) in [(o.maker.as_str(),id,&o.give,o.qty,&o.want),(id,o.maker.as_str(),&o.want,o.want_qty,&o.give)]{
                            if !c.items[goods].medium{
                                let price=if seller==id{o.qty}else{o.want_qty};
                                if c.visitors.contains_key(seller)||c.visitors.contains_key(buyer){
                                    assert!(c.items[pay].medium);
                                    assert_ne!(c.visitors.contains_key(seller),c.visitors.contains_key(buyer));
                                    let selling=c.visitors.contains_key(seller);
                                    self.external_price(c,if selling{seller}else{buyer},goods,selling,n,price);
                                    println!("EXTERNAL {now} {seller} {buyer} {goods} qty={n} payment={price}");
                                }
                                self.metrics.sales.push((seller.into(),buyer.into(),goods.clone(),n,c.items[pay].medium));
                            }
                        }
                    }
                    if self.metrics.trace.is_some()||self.metrics.flow{eprintln!("EXCHANGE {}",json!([now,id,op,o.id,o.maker,o.give,o.qty,o.want,o.want_qty]));}
                    self.exchange_news(c,&id,&o.maker);
                    self.remember_exchange(c,o,Some(&id));
                    for who in [id.name(),o.maker.as_str()] {
                        let recall=self.recall_mut(who);
                        recall.haggle.clear();
                        if recall.job.is_some_and(|j|j.site==c.geo.by_name[&o.place]&&j.seq==o.seq){recall.job=None;}
                        let payment=c.items[&o.give].medium;
                        if payment!=c.items[&o.want].medium{
                            let (item,pieces,currency,amount)=if payment{(&o.want,o.want_qty,&o.give,o.qty)}else{(&o.give,o.qty,&o.want,o.want_qty)};
                            recall.currencies.insert(c.products.id[currency]);
                            recall.deals.push(crate::memory::Deal{site:c.geo.by_name[&site],minute:now,sold:(who==o.maker)!=payment,
                                item:item.clone(),pieces,currency:currency.clone(),amount});
                        }
                        if who==o.maker&&(!c.items[&o.want].medium||self.cash_continuation(c,who)){
                            self.wake(who,now+1);
                        }
                    }
                    return Ok(json!({"qty":o.qty,"wantQty":o.want_qty}));
                }
                self.counter_piece(c,o)?;
                if !self.can_answer(id,&o.maker){return Err(DENIED);}
                start=if o.party.is_none(){o.words.iter().find(|w|w.speaker==id.i()).map_or(now,|w|w.began)}else{o.start};
                replied=Some((o.qty,o.want_qty));
                party=Some(o.maker.clone());
                thread=Some(root);
                hear=add(c.parameters.turn)?;
                (o.give.clone(),add(2*c.parameters.turn)?)
            }
            _=>return Err(INVALID)
        };
        let (holder,key)=s.lot.filter(|(holder,_)|*holder==id.name()).ok_or(DENIED)?;
        let lot=self.ledger().lot(holder,key).ok_or(DENIED)?;
        let qty=quantity(s.qty.ok_or(INVALID)?.into()).ok_or(INVALID)?;
        let want_qty=quantity(s.want_qty.ok_or(INVALID)?.into()).ok_or(INVALID)?;
        if lot.qty<i128::from(qty){
            // 与 PaymentStock.total 同口径，只在选中批次不足时盘点本人随身同类物品。
            let total=self.ledger().in_hand(holder).filter(|(_,l)|l.resource==lot.resource&&payment_eligible(holder,l))
                .fold(0i128,|total,(_,l)|total.saturating_add(l.qty));
            if total>=i128::from(qty){return Err("why_single_lot_limit");}
        }
        self.give_lot(c,holder,key,lot,qty)?;
        if lot.resource==want || !c.items.get(&want).is_some_and(|i|i.trade){return Err(DENIED);}
        let want_from=if op=="offer.counter"{
            let prior=old.as_ref().ok_or(DENIED)?;
            if !self.counter_lot(c,&id,prior,key){return Err(DENIED);}
            WantBound::from_give(prior)
        }else{WantBound::Any};
        if !want_from.valid(want_qty){return Err(DENIED);}
        let instance=if lot.loose{None}else{Some(lot.instance.clone().ok_or(DENIED)?)};
        let give=lot.resource.clone();
        if let Some(o)=old.as_ref().filter(|o|o.party.as_deref()==Some(&id)){self.apply_listing(Change(Edit::Remove{key:&o.id,pause:true}));}
        let here=c.geo.by_name[&site];
        let seq=self.ledger().ids().peek_offer(here).ok_or(INVALID)?;
        let tag=numbered("offer",here,seq);
        let offer=Offer{slot:0,uid:0,is_visitor:c.visitors.contains_key(id.name()),pair:Some(GoodsPair::new(c,&give,&want)),publisher:Some(id.i()),
            words:Vec::new(),seq,id:tag,place:site.clone(),maker:id.name().into(),from:key.to_owned(),instance,give,qty,
            want,want_qty,want_from,party:party.clone(),thread,hear,start,replied,previous:old.as_ref().and_then(|o|o.replied),expires};
        if let Some(previous)=&old{
            if previous.party.is_none(){
                self.recall_mut(id).haggle.push(crate::memory::Bargain{
                    site:c.geo.by_name[&site],offered:previous.give.clone(),wanted:previous.want.clone(),
                    qty:previous.qty,cost:previous.want_qty,minute:now});
            }
        }
        if self.metrics.trace.is_some()||self.metrics.flow{
            eprintln!("EXCHANGE {}",json!([now,id,op,offer.id,offer.party,offer.give,qty,offer.want,want_qty,hear,expires,offer.thread]));
        }
        // intoHand 在挂单或还价成功时就为本人开收款户，撤单或到期不销户。
        if offer.goods().wants_money{
            self.recall_mut(id).currencies.insert(offer.goods().want);
        }
        self.remember_exchange(c,&offer,None);
        self.apply_listing(Change(Edit::Publish(offer)));
        self.metrics.peak_open=self.metrics.peak_open.max(self.offers().len());
        if party.is_some(){self.metrics.counter+=1;}else{self.metrics.post+=1;}
        Ok(json!({}))
    }
}

fn deadline(now:i64,minutes:i64)->Result<i64,Refusal>{
    now.checked_add(minutes).filter(|v|*v>now&&*v<=MAX_SAFE).ok_or(INVALID)
}

#[cfg(test)]
mod multi_piece;

#[cfg(test)]
pub(crate) mod lazy_payment_020;

#[cfg(test)]
#[test]
fn quote_payment_table_excludes_ground_and_other_owners(){
    use crate::{data::Direction,day0::Day0,game::Action};
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (viewer,money)=c.residents.keys().filter(|id|game.actors()[*id].able(&c)).find_map(|id|{
        let (_,money)=game.ledger().held(id).find(|(k,l)|l.place.is_none()&&l.qty>0&&c.items[&l.resource].medium&&game.can_pay(&c,id,k,l))?;
        game.ledger().held(id).find(|(_,l)|l.place.is_some()&&l.spendable&&l.qty>0&&l.good.is_some()&&l.resource!=money.resource)?;
        Some((id.clone(),money.resource.clone()))
    }).expect("real owner with grounded goods and carried payment");
    let (maker,clothing)=c.residents.keys().filter(|id|**id!=viewer&&game.actors()[*id].able(&c)&&game.payment(id,&money,1).is_some())
        .find_map(|id|game.ledger().held(id).find(|(_,l)|l.resource!=money&&l.instance.is_some()&&c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l))
            .map(|(k,_)|(id.clone(),k.clone()))).expect("real peer with clothing to doff");
    let a=&game.actors()[&viewer];
    game.land(&c,&maker,a.site().clone(),a.pos().clone(),None);
    let end=game.minute+c.parameters.stow_minutes;
    game.begin(&c,&maker,Action::Stow{direction:Direction::Doff,owner:maker.clone(),key:clothing.clone(),qty:1,to:None},end).unwrap();
    game.advance(&c,end,Some(&maker)).unwrap();
    assert!(!game.actors()[&maker].busy());
    let lot=&game.ledger().goods()[&maker][&clothing];
    assert!(c.items[&lot.resource].trade);
    assert_ne!(lot.resource,money);
    game.give_lot(&c,&maker,&clothing,lot,1).unwrap();
    let mut selection=Selection::default();
    selection.lot=Some((maker.clone(),clothing.clone()));
    selection.targets.insert("want".into(),money.clone());
    selection.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
    game.trade(&c,&maker,"offer.post",&selection).unwrap();
    let offer=game.posted(game.actors().id(&maker)).last().unwrap().id.clone();
    let payment=game.ledger().held(&viewer).find(|(k,l)|l.resource==money&&l.place.is_none()&&l.qty>=1&&game.can_pay(&c,&viewer,k,l)).unwrap();
    assert!(payment_eligible(&viewer,payment.1));
    let ground=game.ledger().held(&viewer).find(|(_,l)|l.place.is_some()&&l.spendable&&l.qty>0&&l.good.is_some()&&l.resource!=money).unwrap();
    assert_eq!(ground.1.owner,viewer);
    let foreign=game.ledger().held(&maker).find(|(k,_)|**k==clothing).unwrap();
    assert_ne!(foreign.1.owner,viewer);
    assert!(foreign.1.place.is_none()&&game.can_pay(&c,&maker,foreign.0,foreign.1));
    let mut checked=[false;2];
    for (index,(key,lot)) in [ground,foreign].into_iter().enumerate(){
        assert!(lot.spendable&&lot.qty>0&&lot.good.is_some());
        assert_ne!(lot.good,payment.1.good);
        assert!(!payment_eligible(&viewer,lot));
        let mut stock=PaymentStock::default();
        stock.add(&game,&c,&viewer,key,lot);
        assert_eq!((stock.total,stock.available),(0,0));
        assert!(stock.free.is_none()&&stock.blocked.is_none());
        stock.add(&game,&c,&viewer,payment.0,payment.1);
        assert_eq!((stock.total,stock.available),(payment.1.qty,payment.1.qty));
        let lots=[payment,(key,lot)];
        let quotes=game.visible_terms(&c,&viewer,game.actors()[&viewer].site(),&lots);
        let quote=quotes.iter().find(|q|q.id==offer).unwrap();
        assert_eq!(quote.reason,None);
        assert_eq!(quote.cannot(),None);
        checked[index]=true;
        println!("QUOTE-PAYMENT case={index} owner={} place={:?} excluded={} payment={}",lot.owner,lot.place,lot.resource,payment.1.resource);
    }
    assert_eq!(checked,[true,true]);
    game.verify_invariants(&c).unwrap();
}

#[cfg(test)]
mod price_ordered_021{
    use super::*;
    use crate::{data::Direction,day0::Day0,game::Action};
    use std::path::Path;

    fn post(c:&County,g:&mut Game,id:&str,key:&str,want:&str,qty:i64,want_qty:i64,root:Option<&str>)->String{
        let mut s=Selection::default();
        s.lot=Some((id.into(),key.into()));
        s.targets.insert("want".into(),want.into());
        s.numbers.extend([("qty".into(),qty),("wantQty".into(),want_qty),("minutes".into(),c.parameters.expiry)]);
        if let Some(root)=root{s.targets.insert("offer".into(),root.into());}
        g.trade(c,id,if root.is_some(){"offer.counter"}else{"offer.post"},&s).unwrap();
        let site=g.actors()[id].location();
        crate::shard::numbered("offer",site,g.site_offer_seq(site))
    }

    fn fixture()->(County,Game,Vec<String>,String){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let (maker,money,purse)=c.residents.keys().filter(|id|g.actors()[*id].able(&c)).find_map(|id|
            g.ledger().held(id).find(|(k,l)|l.qty>=3&&c.items[&l.resource].medium&&g.can_pay(&c,id,k,l))
                .map(|(k,l)|(id.clone(),l.resource.clone(),k.clone()))).expect("real carried money");
        let (peer,clothing)=c.residents.keys().filter(|id|**id!=maker&&g.actors()[*id].able(&c))
            .find_map(|id|g.ledger().held(id).find(|(_,l)|l.instance.is_some()&&c.items[&l.resource].trade&&
                c.wearable(l).is_some()&&l.holding.as_deref()==c.wearable(l))
                .map(|(k,_)|(id.clone(),k.clone()))).expect("real peer clothing");
        let a=&g.actors()[&maker];
        g.land(&c,&peer,a.site().clone(),a.pos().clone(),None);
        let end=g.minute+c.parameters.stow_minutes;
        g.begin(&c,&peer,Action::Stow{direction:Direction::Doff,owner:peer.clone(),key:clothing.clone(),qty:1,to:None},end).unwrap();
        g.advance(&c,end,Some(&peer)).unwrap();
        let good=g.ledger().goods()[&peer][&clothing].resource.clone();
        // 分数包含相同整数商但不同单价，以及 4/2 == 2/1 的同价不同序号。
        let mut public=Vec::new();
        for (qty,want_qty) in [(1,1),(2,1),(3,2),(2,4),(1,2),(1,MAX_SAFE)]{
            public.push(post(&c,&mut g,&maker,&purse,&good,qty,want_qty,None));
        }
        let root=post(&c,&mut g,&peer,&clothing,&money,1,1,None);
        let private=post(&c,&mut g,&maker,&purse,&good,1,1,Some(&root));
        assert!(g.offers()[private.as_str()].party.is_some());
        g.verify_invariants(&c).unwrap();
        (c,g,public,private)
    }

    fn restored(c:&County,g:&Game)->Offers{
        let mut offers:Offers=serde_json::from_slice(&serde_json::to_vec(g.offers()).unwrap()).unwrap();
        assert!(offers.book.pairs().is_empty());
        let names:Vec<_>=g.actors().ids().map(|i|g.actors().name(i).to_owned()).collect();
        offers.restore(c,g.actors(),&names,g.ledger().ids(),g.minute).unwrap();
        offers
    }

    #[test]
    fn public_pairs_order_renew_restore_and_remove(){
        let (c,mut g,ids,private)=fixture();
        let o=&g.offers()[ids[0].as_str()];
        let pair=o.goods();let site=o.place.clone();let maker=o.maker.clone();
        let key=(pair.give,pair.want);
        let expected=vec![ids[1].clone(),ids[2].clone(),ids[0].clone(),ids[3].clone(),ids[4].clone(),ids[5].clone()];
        assert_eq!(g.book().pair_offers(&site,pair.give,pair.want),expected);
        assert!(!g.book().pair_offers(&site,pair.give,pair.want).contains(&private));
        assert!(g.book().pair_offers(&site,pair.give,pair.give).is_empty());
        let index_before=g.book().pairs().clone();
        let bytes=serde_json::to_vec(&g).unwrap();
        for _ in 0..2{assert_eq!(g.book().pair_offers(&site,pair.give,pair.want),expected);}
        assert_eq!(serde_json::to_vec(&g).unwrap(),bytes,"query must be read only");
        g.change_listing(&c,&maker,&ids[0],Some(g.offers()[ids[0].as_str()].expires+1)).unwrap();
        assert_eq!(g.book().pairs(),index_before);
        g.verify_invariants(&c).unwrap();
        let saved=serde_json::to_vec(&g).unwrap();
        let mut loaded:Game=serde_json::from_slice(&saved).unwrap();
        assert!(loaded.book().pairs().is_empty());
        loaded.restore_indexes(&c).unwrap();
        assert_eq!(loaded.book().pairs(),index_before);
        assert_eq!(serde_json::to_vec(&loaded).unwrap(),saved);
        loaded.verify_invariants(&c).unwrap();
        let mut offers=restored(&c,&g);
        for id in &expected{
            offers.remove(g.actors(),id,true);
            assert!(!offers.book.pair_offers(&site,pair.give,pair.want).contains(id));
            offers.verify(&c,g.actors(),g.ledger().ids(),g.minute).unwrap();
        }
        assert!(!offers.book.pairs().get(site.as_str()).is_some_and(|pairs|pairs.contains_key(&key)),"last removal clears bucket");
        let remaining=offers.len() as u64;
        assert_eq!(offers.expire(g.actors(),MAX_SAFE),remaining);
        assert!(offers.book.pairs().is_empty());
    }

    // 单件拿在手上才能交。挂单人动手做别的时账本没变，核验却必须跟着忙闲改口。
    #[test]
    fn a_held_piece_is_rechecked_when_its_maker_gets_busy_and_free_again(){
        let (c,mut g,_,_)=fixture();
        let (key,maker,from)=g.offers().values().map(|o|(o.id.clone(),o.maker.clone(),o.from.clone()))
            .find(|(_,maker,from)|g.ledger().lot(maker,from).is_some_and(|l|!l.loose)).unwrap();
        let check=|g:&Game|g.maker_side(&c,&g.offers()[key.as_str()]);
        let version=|g:&Game|g.ledger().version(g.ledger().owner(&maker).unwrap());
        assert_eq!(check(&g),Ok(()));
        assert_eq!(check(&g),Ok(()));
        assert_eq!(g.checked_counts(&key),(1,1));

        let (before,end)=(version(&g),g.minute+1);
        g.begin(&c,&maker,Action::Wait,end).unwrap();
        assert_eq!(version(&g),before);
        assert_eq!(check(&g),Ok(()));
        assert_eq!(check(&g),Ok(()));
        assert_eq!(g.checked_counts(&key),(3,1));
        g.advance(&c,end,Some(&maker)).unwrap();
        assert!(g.actors()[&maker].activity().is_none());
        assert_eq!(version(&g),before);
        assert_eq!(check(&g),Ok(()));

        let counts=g.checked_counts(&key);
        let put=Action::Stow{direction:Direction::Put,owner:maker.clone(),key:from.clone(),qty:1,to:None};
        g.begin(&c,&maker,put,g.minute+c.parameters.stow_minutes).unwrap();
        assert_eq!(version(&g),before);
        assert_eq!(check(&g),Err("why_maker_held_piece"));
        assert_eq!(check(&g),Err("why_maker_held_piece"));
        assert_eq!(g.checked_counts(&key),(counts.0+1,counts.1+1));

        g.interrupt(&c,&maker).unwrap();
        assert!(g.actors()[&maker].activity().is_none());
        assert_eq!(version(&g),before);
        g.begin(&c,&maker,Action::Wait,g.minute+1).unwrap();
        assert_eq!(check(&g),Ok(()));
        assert_eq!(g.checked_counts(&key),(counts.0+1,counts.1+2));
        g.interrupt(&c,&maker).unwrap();
        assert_eq!(check(&g),Ok(()));
        assert_eq!(g.checked_counts(&key),(counts.0+2,counts.1+2));
        assert!(g.ledger().lot(&maker,&from).is_some());
        g.verify_invariants(&c).unwrap();
    }

    // 核验缓存按单号另存，单子撤下、到期或读档后必须一并清掉，否则只增不减。
    #[test]
    fn a_withdrawn_or_lapsed_listing_leaves_no_cached_check(){
        let (c,mut g,ids,_)=fixture();
        let o=&g.offers()[ids[0].as_str()];
        let (maker,site,expires)=(o.maker.clone(),o.place.clone(),o.expires);
        let peer=c.residents.keys().find(|id|**id!=maker&&g.actors()[*id].visible_at(&site)).unwrap().clone();
        let look=|g:&Game|{g.standing(&c,&peer,&site).count();};
        let uids:Vec<_>=ids.iter().map(|id|g.offers()[id.as_str()].uid).collect();
        let cached=|g:&Game|g.scratch.checked.borrow().keys().chain(g.scratch.checked_counts.borrow().keys()).cloned().collect::<BTreeSet<_>>();
        assert!(cached(&g).is_empty());
        look(&g);
        assert!(uids.iter().all(|id|g.scratch.checked(id).is_some()&&g.scratch.checked_counts(id)==(0,1)));

        // 主动撤单只清这一张。
        let mut s=Selection::default();
        s.targets.insert("offer".into(),ids[0].clone());
        g.trade(&c,&maker,"offer.cancel",&s).unwrap();
        assert!(!cached(&g).contains(&uids[0]));
        assert!(uids[1..].iter().all(|id|g.scratch.checked(id).is_some()));

        // 读档重建时整份清空，之后照常重新核验。
        g.restore_indexes(&c).unwrap();
        assert!(cached(&g).is_empty());
        look(&g);
        assert!(uids[1..].iter().all(|id|g.scratch.checked(id).is_some()));

        // 到期由时钟撤下，留下的缓存只能属于仍然挂着的单。
        g.advance(&c,expires,None).unwrap();
        assert!(ids.iter().all(|id|g.offers().get(id).is_none()));
        let left=cached(&g);
        assert!(uids.iter().all(|id|!left.contains(id)));
        assert!(left.iter().all(|id|g.offers().values().any(|o|o.uid==*id)));
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn independent_pair_verify_rejects_empty_place_bucket(){
        let (c,g,_,_)=fixture();
        let mut offers=restored(&c,&g);
        let place=c.places.keys().find(|p|!offers.book.pairs().contains_key(p.as_str())).unwrap();
        assert!(offers.book.pairs_at(place).insert(place.clone(),BTreeMap::new()).is_none());
        assert_eq!(offers.verify(&c,g.actors(),g.ledger().ids(),g.minute).unwrap_err(),"empty place pair index");
    }

    #[test]
    fn independent_pair_verify_rejects_four_corruptions(){
        let (c,g,ids,private)=fixture();
        let o=&g.offers()[ids[0].as_str()];let pair=o.goods();
        let place=o.place.clone();let key=(pair.give,pair.want);
        let mut extra=restored(&c,&g);
        extra.remove(g.actors(),&ids[0],true);
        extra.book.pairs_at(&place).get_mut(place.as_str()).unwrap().get_mut(&key).unwrap().push(ids[0].clone());
        assert_eq!(extra.verify(&c,g.actors(),g.ledger().ids(),g.minute).unwrap_err(),format!("extra pair index entry {}",ids[0]));
        let mut reversed=restored(&c,&g);
        reversed.book.pairs_at(&place).get_mut(place.as_str()).unwrap().get_mut(&key).unwrap().swap(0,1);
        assert_eq!(reversed.verify(&c,g.actors(),g.ledger().ids(),g.minute).unwrap_err(),format!("pair index order {}",ids[1]));
        let mut leaked=restored(&c,&g);
        leaked.book.pairs_at(&place).get_mut(place.as_str()).unwrap().get_mut(&key).unwrap().push(private.clone());
        assert_eq!(leaked.verify(&c,g.actors(),g.ledger().ids(),g.minute).unwrap_err(),format!("private pair index entry {private}"));
        let mut missing=restored(&c,&g);
        missing.book.pairs_at(&place).get_mut(place.as_str()).unwrap().get_mut(&key).unwrap().retain(|id|id!=&ids[0]);
        assert_eq!(missing.verify(&c,g.actors(),g.ledger().ids(),g.minute).unwrap_err(),format!("pair index missing {}",ids[0]));
    }
}
