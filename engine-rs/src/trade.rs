use crate::{data::County, game::Game, ledger::{Leg,Source,Refusal,DENIED,INVALID}, view::Selection};
use serde::Serialize;
use crate::index::{Person,Population,Good};
use std::collections::{BTreeMap,BTreeSet};

use crate::wire::MAX_SAFE;

// wire-v1 的正安全整数范围。议价的中间积仍用 i128，只有最终报价才能下转换。
pub(crate) fn quantity(value:i128)->Option<i64>{
    i64::try_from(value).ok().filter(|q|(1..=MAX_SAFE).contains(q))
}

// 区域和谈话索引决定遍历次序。热路径只按单号取单，避免每次看单在全县树上反复比较共同前缀。
// 快照和完整遍历仍按单号字典序，散列表的桶序不进入存档或决策。
#[derive(Default,serde::Deserialize)]
#[serde(transparent)]
pub struct Offers{
    rows:std::collections::HashMap<String,Offer>,
    #[serde(skip)]
    book:OfferIndex,
}

// 只有交易准入通过后才构造变更。Game 不向其它模块借出可写的挂单、序号或索引。
pub(crate) struct Change<'a>(Edit<'a>);
enum Edit<'a>{
    Publish(Offer),
    Remove{key:&'a str,pause:bool},
    Extend{key:&'a str,expires:i64},
}
impl Change<'_>{
    pub(crate) fn apply(self,orders:&mut Offers,people:&Population,seq:&mut u64){
        match self.0{
            Edit::Publish(o)=>{
                assert_eq!(o.seq,*seq+1);
                *seq=o.seq;
                orders.publish(people,o);
            }
            Edit::Remove{key,pause}=>orders.remove(people,key,pause),
            Edit::Extend{key,expires}=>orders.extend(key,expires),
        }
    }
}

impl Offers{
    #[cfg(test)]
    pub(crate) fn corrupt_deadline(&mut self){self.book.until.clear();}

    pub(crate) fn book(&self)->&OfferIndex{&self.book}

    fn publish(&mut self,people:&Population,o:Offer){
        if let Some(root)=o.thread.as_ref().and_then(|k|self.rows.get_mut(k)).filter(|root|root.maker!=o.maker){
            let speaker=people.id(&o.maker);
            let word=Word{speaker,began:o.start,qty:o.qty,want:o.want_qty,paused:false};
            if let Some(w)=root.words.iter_mut().find(|w|w.speaker==speaker){*w=word;}
            else{root.words.push(word);}
        }
        self.book.add(people,&o);
        self.rows.insert(o.id.clone(),o);
    }

    fn remove(&mut self,people:&Population,key:&str,pause:bool){
        let Some(o)=self.rows.remove(key) else{return};
        self.book.remove(people,&o);
        if pause{
            let maker=people.id(&o.maker);
            if let Some(root)=o.thread.as_ref().and_then(|k|self.rows.get_mut(k)){
                if let Some(last)=root.words.iter_mut().find(|w|w.speaker==maker){last.paused=true;}
            }
        }
    }

    pub(crate) fn expire(&mut self,people:&Population,now:i64)->u64{
        let mut expired=0;
        while self.book.until.first_key_value().is_some_and(|(&time,_)|time<=now){
            let (_,keys)=self.book.until.pop_first().unwrap();
            expired+=keys.len() as u64;
            for key in keys{self.remove(people,&key,false);}
        }
        expired
    }

    fn extend(&mut self,key:&str,expiry:i64){
        let o=self.rows.get_mut(key).unwrap();
        let bucket=self.book.until.get_mut(&o.expires).unwrap();
        let tag=bucket.take(key).unwrap();
        if bucket.is_empty(){self.book.until.remove(&o.expires);}
        self.book.until.entry(expiry).or_default().insert(tag);
        o.expires=expiry;
    }

    pub(crate) fn restore(&mut self,c:&County,people:&Population,names:&[String],seq:u64,now:i64)->Result<(),Refusal>{
        self.book=OfferIndex::default();
        for (id,o) in &mut self.rows{
            if id!=&o.id||o.seq>seq||o.seq==0||*id!=format!("offer_{}",o.seq)||!o.valid_numbers()||o.give==o.want||!c.items.contains_key(&o.give)
                ||!c.items.contains_key(&o.want)||people.find(&o.maker).is_none()
                ||o.party.as_ref().is_some_and(|x|people.find(x).is_none())
                ||o.words.len()>names.len()||o.words.iter().enumerate().any(|(i,w)|
                    o.thread.is_some()||w.speaker.0>=names.len()||names[w.speaker.0]==o.maker||
                    w.began<o.start||w.began>now||o.words[..i].iter().any(|x|x.speaker==w.speaker))
                ||o.party.is_some()!=o.thread.is_some()||o.party.is_some()!=o.replied.is_some()
                ||!c.places.contains_key(&o.place)||o.start>now||o.expires<=now{return Err("invalid offer");}
            o.restore_pair(c);
            o.publisher=Some(people.id(&o.maker));
            o.checked.set(None);
            self.book.add(people,o);
        }
        Ok(())
    }

    // 按权威行核对每个键，再反查总数和空桶。这里不调用 add，避免共同漏记同一种索引。
    pub(crate) fn verify(&self,c:&County,people:&Population,seq:u64,now:i64)->Result<(),String>{
        fn has<K:Ord>(map:&BTreeMap<K,BTreeSet<String>>,k:&K,id:&str)->bool{
            map.get(k).is_some_and(|set|set.contains(id))
        }
        let b=&self.book;
        let mut replies=0;
        for (id,o) in &self.rows{
            if o.id!=*id||o.seq==0||o.seq>seq||*id!=format!("offer_{}",o.seq)||o.expires<=now||!o.valid_numbers()
                ||!c.items.contains_key(&o.give)||!c.items.contains_key(&o.want)
                ||o.pair!=Some(GoodsPair::new(c,&o.give,&o.want)){
                return Err(format!("invalid offer {id}"));
            }
            let maker=people.find(&o.maker).ok_or("unknown maker")?;
            let i=people.id(&o.maker);
            if maker.lost||o.publisher!=Some(i)||!has(&b.own,&i,id)||!has(&b.place,&o.place,id)||!has(&b.until,&o.expires,id){
                return Err(format!("listing index {id}"));
            }
            if let Some(to)=&o.party{
                if to==&o.maker||people.find(to).is_none_or(|a|a.lost)||!has(&b.hearing,&o.hear,id)
                    ||!has(&b.talk,&i,id)||!has(&b.talk,&people.id(to),id){
                    return Err(format!("conversation index {id}"));
                }
                replies+=1;
            }
        }
        let n=self.len();
        if b.sizes()!=[n,n,2*replies,replies,n]||b.place.values().chain(b.own.values()).chain(b.talk.values())
            .chain(b.hearing.values()).chain(b.until.values()).any(BTreeSet::is_empty){
            return Err("extra offer index entries".into());
        }
        Ok(())
    }

    pub fn len(&self)->usize{self.rows.len()}
    pub fn is_empty(&self)->bool{self.rows.is_empty()}
    pub fn get(&self,k:&str)->Option<&Offer>{self.rows.get(k)}
    pub fn keys(&self)->impl Iterator<Item=&String>{
        let mut keys:Vec<_>=self.rows.keys().collect();
        keys.sort_unstable();
        keys.into_iter()
    }
    #[cfg(test)]
    pub fn values(&self)->impl Iterator<Item=&Offer>{
        self.keys().map(|k|&self.rows[k])
    }
    #[cfg(test)]
    pub fn contains_key(&self,k:&str)->bool{self.rows.contains_key(k)}
}
impl std::ops::Index<&str> for Offers{
    type Output=Offer;
    fn index(&self,k:&str)->&Offer{&self.rows[k]}
}
impl Serialize for Offers{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        s.collect_map(self.keys().map(|k|(k,&self.rows[k])))
    }
}

// 只保存未结单据的键，顺序与权威表相同。地点看公开单，谈话只查双方，到期按时钟弹出。
#[derive(Default,Debug,PartialEq)]
pub struct OfferIndex{
    place:BTreeMap<String,BTreeSet<String>>,
    own:BTreeMap<Person,BTreeSet<String>>,
    talk:BTreeMap<Person,BTreeSet<String>>,
    hearing:BTreeMap<i64,BTreeSet<String>>,
    until:BTreeMap<i64,BTreeSet<String>>,
}

impl OfferIndex{
    pub(crate) fn sizes(&self)->[usize;5]{
        [self.place.values().map(BTreeSet::len).sum(),self.own.values().map(BTreeSet::len).sum(),
         self.talk.values().map(BTreeSet::len).sum(),self.hearing.values().map(BTreeSet::len).sum(),
         self.until.values().map(BTreeSet::len).sum()]
    }
    pub(crate) fn add(&mut self,people:&Population,o:&Offer){
        let maker=people.id(&o.maker);
        self.own.entry(maker).or_default().insert(o.id.clone());
        self.place.entry(o.place.clone()).or_default().insert(o.id.clone());
        self.until.entry(o.expires).or_default().insert(o.id.clone());
        if let Some(to)=&o.party{
            self.hearing.entry(o.hear).or_default().insert(o.id.clone());
            self.talk.entry(maker).or_default().insert(o.id.clone());
            self.talk.entry(people.id(to)).or_default().insert(o.id.clone());
        }
    }

    fn remove(&mut self,people:&Population,o:&Offer){
        fn erase<K:Ord>(map:&mut BTreeMap<K,BTreeSet<String>>,key:&K,id:&str){
            let Some(ids)=map.get_mut(key) else{return;};
            ids.remove(id);
            if ids.is_empty(){map.remove(key);}
        }
        let maker=people.id(&o.maker);
        erase(&mut self.own,&maker,&o.id);
        erase(&mut self.place,&o.place,&o.id);
        erase(&mut self.until,&o.expires,&o.id);
        if let Some(to)=&o.party{
            erase(&mut self.hearing,&o.hear,&o.id);
            erase(&mut self.talk,&maker,&o.id);
            erase(&mut self.talk,&people.id(to),&o.id);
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
#[cfg_attr(test,derive(Debug))]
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
    pair:Option<GoodsPair>,
    #[serde(skip)]
    publisher:Option<Person>,
    #[serde(skip)]
    checked:std::cell::Cell<Option<(usize,u64,Result<(),Refusal>)>>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub words:Vec<Word>,
    pub seq:u64,
    pub id:String,
    pub place:String,
    pub maker:String,
    pub from:String,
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

// 决策和网页只拿公开报价。出物账户和当事人标识留在交易写者内。
#[cfg_attr(test,derive(Debug,PartialEq))]
pub struct Quote<'a>{
    pub goods:GoodsPair,
    pub seq:u64,
    pub reason:Option<&'static str>,pub cannot:Option<&'static str>,
    pub id:&'a str,pub place:&'a str,pub mine:bool,pub reply:bool,
    pub give:&'a str,pub want:&'a str,pub qty:i64,pub want_qty:i64,
    pub thread:Option<&'a str>,pub start:i64,pub replied:Option<(i64,i64)>,pub previous:Option<(i64,i64)>,
    pub expires:i64,pub hear:i64,pub busy:bool,pub answerable:bool,pub paused:bool,
}
impl Offer{
    fn valid_numbers(&self)->bool{
        self.expires<=MAX_SAFE && std::iter::once((self.qty,self.want_qty)).chain(self.replied)
            .chain(self.previous).chain(self.words.iter().map(|w|(w.qty,w.want)))
            .all(|(q,w)|quantity(q.into()).is_some()&&quantity(w.into()).is_some())
    }
    fn restore_pair(&mut self,c:&County){
        self.pair=Some(GoodsPair::new(c,&self.give,&self.want));
    }
    pub fn goods(&self)->GoodsPair{self.pair.expect("indexed goods")}
    pub fn visible(&self,id:&str,site:&str,now:i64)->bool{
        now<self.expires && (self.maker==id || (site==self.place && self.hear<=now && self.party.as_deref().is_none_or(|p|p==id)))
    }
}

impl Quote<'_>{
    pub fn shown(&self,now:i64)->Value{
        let mut q=json!({"id":self.id,"mine":self.mine,"place":self.place,"counter":self.reply,"thread":self.thread,
            "give":{"resource":self.give,"qty":self.qty.to_string()},"want":{"resource":self.want,"qty":self.want_qty.to_string()},
            "expiresAtMinute":self.expires,"expiresIn":self.expires-now});
        if self.mine&&self.reply{q["heardIn"]=json!((self.hear-now).max(0));}
        if let Some(reason)=self.reason{q["makerCannot"]=json!({"code":DENIED,"facts":{"reason":reason}});}
        else if self.cannot==Some("E-ACT-BUSY"){q["cannot"]=json!({"code":"E-ACT-BUSY","facts":{}});}
        else if let Some(reason)=self.cannot{q["cannot"]=json!({"code":DENIED,"facts":{"reason":reason}});}
        q
    }
}

impl Game {
    pub fn posted(&self,who:Person)->impl Iterator<Item=&Offer>{
        self.book().own.get(&who).into_iter().flatten().map(|k|&self.offers()[k])
    }
    pub fn talks<'a>(&'a self,id:&str)->impl Iterator<Item=&'a Offer>+use<'a>{
        self.book().talk.get(&self.actors().id(id)).into_iter().flatten().map(|k|&self.offers()[k])
    }
    // nextHearing 是独立时钟。说话人离开或撤回时删索引，不能覆盖听者自己的闹钟。
    pub fn next_hearing(&self)->Option<i64>{
        self.book().hearing.range(self.minute+1..).next().map(|(&at,_)|at)
    }

    pub fn audible(&self)->BTreeSet<Person>{
        self.book().hearing.range(..=self.minute).flat_map(|(_,ids)|ids).filter_map(|key|{
            let o=&self.offers()[key];
            let to=self.actors().id(o.party.as_deref()?);
            (self.actors()[to].site()==&o.place&&self.actors()[&o.maker].site()==&o.place).then_some(to)
        }).collect()
    }

    pub fn waiting(&self,id:&str)->Option<i64>{
        self.talks(id).filter(|o|o.maker==id&&o.expires>self.minute).map(|o|o.expires).min()
    }
    fn conversing_elsewhere(&self,id:&str,peer:&str)->bool{
        self.other_talk(self.book().talk.get(&self.actors().id(id)),id,peer)
    }
    fn other_talk(&self,keys:Option<&BTreeSet<String>>,id:&str,peer:&str)->bool{
        keys.into_iter().flatten().map(|k|&self.offers()[k]).any(|o|o.expires>self.minute&&o.party.as_deref().is_some_and(|to|
            (o.maker==id&&to!=peer)||(to==id&&o.maker!=peer)))
    }
    // 等待不占手。还价人与挂单人都必须当面、清醒且空闲，菜单和提交共用这一判断。
    fn face(&self,c:&County,id:&str,peer:&str)->Result<(),Refusal>{
        self.face_to_face(Some(c),self.actors().id(id),self.actors().id(peer))
    }
    fn face_to_face(&self,c:Option<&County>,id:Person,peer:Person)->Result<(),Refusal>{
        self.face_with_ability(c,id,peer,None)
    }
    fn face_with_ability(&self,c:Option<&County>,id:Person,peer:Person,able:Option<bool>)->Result<(),Refusal>{
        let me=&self.actors()[id];
        let other=&self.actors()[peer];
        if id==peer{return Err("why_not_same_place");}
        if !other.visible_at(me.site()){return Err("why_maker_away");}
        if me.busy(){return Err("E-ACT-BUSY");}
        if other.busy(){return Err("why_maker_busy");}
        if me.lost||other.lost||c.is_some_and(|c|!able.unwrap_or_else(||me.able(c))||!other.able(c)){return Err("why_maker_unable");}
        Ok(())
    }

    #[cfg(test)]
    fn face_to_face_reference(&self,c:Option<&County>,id:Person,peer:Person)->Result<(),Refusal>{
        let me=&self.actors()[id];
        let other=&self.actors()[peer];
        if id==peer{return Err("why_not_same_place");}
        if !other.visible_at(me.site()){return Err("why_maker_away");}
        if me.busy(){return Err("E-ACT-BUSY");}
        if other.busy(){return Err("why_maker_busy");}
        if me.lost||other.lost||c.is_some_and(|c|!me.able(c)||!other.able(c)){return Err("why_maker_unable");}
        Ok(())
    }

    fn can_answer(&self,id:&str,peer:&str)->bool{
        self.waiting(id).is_none()
            && !self.conversing_elsewhere(id,peer)&&!self.conversing_elsewhere(peer,id)
    }
    #[cfg(test)]
    pub fn quotes<'a>(&'a self,id:&str,site:&str)->Vec<Quote<'a>>{
        let rows=self.project_quotes(None,id,site);
        assert_eq!(rows,self.project_quotes_reference(None,id,site),"public quote projection");
        rows
    }
    fn project_quotes<'a>(&'a self,terms:Option<(&County,&[(&String,&crate::ledger::Lot)])>,id:&str,site:&str)->Vec<Quote<'a>>{
        let empty=BTreeSet::new();
        let local=self.book().place.get(site).unwrap_or(&empty);
        let me=self.actors().id(id);
        let mine=self.book().own.get(&me).unwrap_or(&empty);
        if local.is_empty()&&mine.is_empty(){return Vec::new();}
        let talks=&self.book().talk;
        let incoming=talks.get(&me);
        let waiting=incoming.is_some()&&self.waiting(id).is_some();
        let mut rows=Vec::with_capacity(local.len().max(mine.len()));
        // 一次感知只清点自己的随身散货一次。最大余额批不够时，别的批也不够。
        // 与 pay_from 同余额取最小账户键。成交仍由交易入口重新核算。
        // 付款按眼前持有的货种索引，避免为每个旁观者清空全世界的物品表。
        // 同时留存最大原批次，供不可交出的整件给出准确拒因。
        let mut payment=BTreeMap::<Good,[Option<(&String,&crate::ledger::Lot)>;2]>::new();
        let mut prepared=false;
        // 本人的挂牌通常也在当地。只有确有异地单时才合并两个有序索引。
        let here=mine.is_subset(local);
        let able=terms.map(|(c,_)|self.actors()[me].able(c));
        let mut last_maker=None;
        let mut append=|o:&'a Offer|{
            if !o.visible(id,site,self.minute){return;}
            let maker=o.publisher.expect("indexed offer");
            if last_maker.as_ref().is_some_and(|&(previous,_,_,_,_)|previous!=maker){last_maker=None;}
            let (_,busy,absent,face,other_talk)=*last_maker.get_or_insert_with(||{
                let busy=self.actors()[maker].busy();
                let absent=(maker!=me&&!self.actors()[maker].visible_at(site)).then_some("why_maker_away");
                let face=if let Some(reason)=absent{Err(reason)}else if busy{Err("why_maker_busy")}else{
                    self.face_with_ability(terms.map(|t|t.0),me,maker,able)
                };
                let other_talk=self.other_talk(incoming,id,&o.maker)||self.other_talk(talks.get(&maker),&o.maker,id);
                (maker,busy,absent,face,other_talk)
            });
            let answerable=!waiting&&!busy&&face.is_ok()&&!other_talk;
            let mut reason=absent.or(busy.then_some("why_maker_busy"));
            let mut cannot=None;
            if let Some((c,_lots))=terms.filter(|_|!busy&&absent.is_none()){
                reason=self.maker_side(c,o).err();
                if maker!=me&&reason.is_none(){
                    cannot=face.and_then(|_|{
                        let goods=o.goods();
                        if !prepared{
                            for &(key,l) in _lots{
                                let Some(g)=l.good else{continue};
                                if l.owner!=id||l.place.is_some()||!l.spendable||l.qty<=0{continue;}
                                let free=self.can_pay(c,id,key,l);
                                let best=&mut payment.entry(g).or_default()[usize::from(!free)];
                                if best.is_none_or(|(k,b)|l.qty>b.qty||l.qty==b.qty&&key<k){*best=Some((key,l));}
                            }
                            prepared=true;
                        }
                        let [available,held]=payment.get(&goods.want).copied().unwrap_or_default();
                        #[cfg(test)]
                        assert_eq!(available.map(|x|x.0),
                            Self::pay_from(_lots.iter().copied().filter(|(k,l)|l.owner==id&&self.can_pay(c,id,k,l)),&o.want,1).map(|x|x.0));
                        let (k,lot)=available.filter(|(_,l)|l.qty>=o.want_qty.into())
                            .or_else(||held.filter(|(_,l)|l.qty>=o.want_qty.into()))
                            .ok_or("why_not_enough")?;
                        self.side_lot(c,id,k,lot,o.want_qty,goods.give,o.qty,false)
                    }).err();
                }
            }
            let word=o.words.iter().find(|w|w.speaker==me);
            rows.push(Quote{goods:o.goods(),reason,cannot,seq:o.seq,id:&o.id,place:&o.place,mine:maker==me,reply:o.party.is_some(),give:&o.give,want:&o.want,
                qty:o.qty,want_qty:o.want_qty,thread:o.thread.as_deref(),start:if let Some(key)=&o.thread{
                    self.offers().get(key).filter(|r|r.maker==id).map_or(o.start,|r|r.start)
                }else{word.map_or(self.minute,|w|w.began)},
                replied:o.replied.or_else(||word.map(|w|(w.qty,w.want))),previous:o.previous,paused:word.is_some_and(|w|w.paused),
                expires:o.expires,hear:o.hear,busy:reason.is_some(),answerable});
        };
        if here{for k in local{append(&self.offers()[k]);}}
        else{for k in local.union(mine){append(&self.offers()[k]);}}
        rows
    }

    #[cfg(test)]
    fn project_quotes_reference<'a>(&'a self,terms:Option<(&County,&[(&String,&crate::ledger::Lot)])>,id:&str,site:&str)->Vec<Quote<'a>>{
        let empty=BTreeSet::new();
        let local=self.book().place.get(site).unwrap_or(&empty);
        let me=self.actors().id(id);
        let mine=self.book().own.get(&me).unwrap_or(&empty);
        if local.is_empty()&&mine.is_empty(){return Vec::new();}
        let talks=&self.book().talk;
        let incoming=talks.get(&me);
        let waiting=incoming.is_some()&&self.waiting(id).is_some();
        let mut rows=Vec::with_capacity(local.len().max(mine.len()));
        // 一次感知只清点自己的随身散货一次。最大余额批不够时，别的批也不够。
        // 与 pay_from 同余额取最小账户键。成交仍由交易入口重新核算。
        // 付款按眼前持有的货种索引，避免为每个旁观者清空全世界的物品表。
        // 同时留存最大原批次，供不可交出的整件给出准确拒因。
        let mut payment=BTreeMap::<Good,[Option<(&String,&crate::ledger::Lot)>;2]>::new();
        let mut prepared=false;
        // 本人的挂牌通常也在当地。只有确有异地单时才合并两个有序索引。
        let here=mine.is_subset(local);
        let mut append=|o:&'a Offer|{
            if !o.visible(id,site,self.minute){return;}
            let maker=o.publisher.expect("indexed offer");
            let busy=self.actors()[maker].busy();
            let absent=(maker!=me&&!self.actors()[maker].visible_at(site)).then_some("why_maker_away");
            // 忙碌的挂单人已经无法交割和答话，无须再次核算双方接触条件。
            let face=if let Some(reason)=absent{Err(reason)}else if busy{Err("why_maker_busy")}else{self.face_to_face_reference(terms.map(|t|t.0),me,maker)};
            let answerable=!waiting&&!busy&&face.is_ok()&&
                !self.other_talk(incoming,id,&o.maker)&&!self.other_talk(talks.get(&maker),&o.maker,id);
            let mut reason=absent.or(busy.then_some("why_maker_busy"));
            let mut cannot=None;
            if let Some((c,_lots))=terms.filter(|_|!busy&&absent.is_none()){
                reason=self.maker_side(c,o).err();
                if maker!=me&&reason.is_none(){
                    cannot=face.and_then(|_|{
                        let goods=o.goods();
                        if !prepared{
                            for &(key,l) in _lots{
                                let Some(g)=l.good else{continue};
                                if l.owner!=id||l.place.is_some()||!l.spendable||l.qty<=0{continue;}
                                let free=self.can_pay(c,id,key,l);
                                let best=&mut payment.entry(g).or_default()[usize::from(!free)];
                                if best.is_none_or(|(k,b)|l.qty>b.qty||l.qty==b.qty&&key<k){*best=Some((key,l));}
                            }
                            prepared=true;
                        }
                        let [available,held]=payment.get(&goods.want).copied().unwrap_or_default();
                        #[cfg(test)]
                        assert_eq!(available.map(|x|x.0),
                            Self::pay_from(_lots.iter().copied().filter(|(k,l)|l.owner==id&&self.can_pay(c,id,k,l)),&o.want,1).map(|x|x.0));
                        let (k,lot)=available.filter(|(_,l)|l.qty>=o.want_qty.into())
                            .or_else(||held.filter(|(_,l)|l.qty>=o.want_qty.into()))
                            .ok_or("why_not_enough")?;
                        self.side_lot_reference(c,id,k,lot,o.want_qty,&o.give,o.qty,false)
                    }).err();
                }
            }
            let word=o.words.iter().find(|w|w.speaker==me);
            rows.push(Quote{goods:o.goods(),reason,cannot,seq:o.seq,id:&o.id,place:&o.place,mine:maker==me,reply:o.party.is_some(),give:&o.give,want:&o.want,
                qty:o.qty,want_qty:o.want_qty,thread:o.thread.as_deref(),start:if let Some(key)=&o.thread{
                    self.offers().get(key).filter(|r|r.maker==id).map_or(o.start,|r|r.start)
                }else{word.map_or(self.minute,|w|w.began)},
                replied:o.replied.or_else(||word.map(|w|(w.qty,w.want))),previous:o.previous,paused:word.is_some_and(|w|w.paused),
                expires:o.expires,hear:o.hear,busy:reason.is_some(),answerable});
        };
        if here{for k in local{append(&self.offers()[k]);}}
        else{for k in local.union(mine){append(&self.offers()[k]);}}
        rows
    }

    // 两腿都按交割后的容积核算。允许先挂出暂时收不下的单，界面和居民应单都看同一份拒因。
    fn side(&self,c:&County,who:&str,key:&str,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let missing=if maker{"why_maker_not_enough"}else{"why_not_enough"};
        let lot=self.ledger().goods().get(who).and_then(|r|r.get(key)).ok_or(missing)?;
        self.side_lot(c,who,key,lot,qty,c.products.id[take],n,maker)
    }
    fn side_lot(&self,c:&County,who:&str,key:&str,lot:&crate::ledger::Lot,qty:i64,take:Good,n:i64,maker:bool)->Result<(),Refusal>{
        #[cfg(test)]
        let expected=self.side_lot_reference(c,who,key,lot,qty,c.products.name(take),n,maker);
        let result=(||{
        let missing=if maker{"why_maker_not_enough"}else{"why_not_enough"};
        if lot.place.is_some(){return Err(if maker{"why_maker_put_down"}else{"why_already_put_down"});}
        if lot.qty<qty.into(){return Err(missing);}
        self.give_lot(c,who,key,lot,qty).map_err(|why|match (maker,why){
            (true,"why_held_piece")=>"why_maker_held_piece",
            (true,"why_vessel_not_empty")=>"why_maker_vessel_not_empty",
            _=>why,
        })?;
        if c.products.vessel[take.0]{
            let take=c.products.name(take);
            let need=if maker{"why_maker_no_container"}else{"why_no_container"};
            let capacity=self.ledger().room(c,who,take,None).map_err(|_|need)?;
            if capacity<n.into(){return Err(need);}
            if capacity-qty as i128*crate::ledger::Ledger::capacity(c,lot,take).map_err(|_|need)?<n.into(){
                return Err(if maker{"why_maker_container_given_away"}else{"why_container_given_away"});
            }
        }
        Ok(())
        })();
        #[cfg(test)]
        assert_eq!(result,expected,"indexed side lot");
        result
    }
    #[cfg(test)]
    fn side_lot_reference(&self,c:&County,who:&str,key:&str,lot:&crate::ledger::Lot,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let missing=if maker{"why_maker_not_enough"}else{"why_not_enough"};
        if lot.place.is_some(){return Err(if maker{"why_maker_put_down"}else{"why_already_put_down"});}
        if lot.qty<qty.into(){return Err(missing);}
        self.give_lot(c,who,key,lot,qty).map_err(|why|match (maker,why){
            (true,"why_held_piece")=>"why_maker_held_piece",
            (true,"why_vessel_not_empty")=>"why_maker_vessel_not_empty",
            _=>why,
        })?;
        if c.products.needs_vessel(take){
            let need=if maker{"why_maker_no_container"}else{"why_no_container"};
            let capacity=self.ledger().room(c,who,take,None).map_err(|_|need)?;
            if capacity<n.into(){return Err(need);}
            if capacity-qty as i128*crate::ledger::Ledger::capacity(c,lot,take).map_err(|_|need)?<n.into(){
                return Err(if maker{"why_maker_container_given_away"}else{"why_container_given_away"});
            }
        }
        Ok(())
    }
    pub(crate) fn mobile_exchange(&self,c:&County,who:&str,key:&str,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let lot=self.ledger().goods().get(who).and_then(|r|r.get(key)).ok_or(INVALID)?;
        let extra=self.net_mass(c,lot,qty,take,n);
        if extra>0{
            let actor=&self.actors()[who];
            let motion=if actor.settled==self.minute{actor.motion(c,&actor.body)}else{actor.motion(c,&actor.body_at(c,self.minute))};
            if motion.load(&c.parameters.speed,c.scale,self.ledger().mass(c,who)+extra).1<=0{
                return Err(if maker{"why_maker_too_heavy"}else{"why_too_heavy"});
            }
        }
        Ok(())
    }
    fn net_mass(&self,c:&County,lot:&crate::ledger::Lot,qty:i64,take:&str,n:i64)->i128{
        let mass=|name:&str|c.items.get(name).map_or(0,|it|i128::from(it.mass));
        mass(take)*i128::from(n)-mass(&lot.resource)*i128::from(qty)
    }

    // 行情和备货只读脚下别人摆出的公开单。不必为每名旁观者试算其私人付款腿。
    fn maker_side(&self,c:&County,o:&Offer)->Result<(),Refusal>{
        // 缓存只为散货建立。先验持有人版本，再查可能已经移走的批次。
        if let Some((slot,version,out))=o.checked.get(){
            if version==self.ledger().version(slot){
                #[cfg(test)]
                assert_eq!(out,self.side(c,&o.maker,&o.from,o.qty,&o.want,o.want_qty,true),"stale maker side {}",o.id);
                return out;
            }
        }
        let lot=self.ledger().goods().get(&o.maker).and_then(|m|m.get(&o.from)).ok_or("why_maker_not_enough")?;
        let result=self.side_lot(c,&o.maker,&o.from,lot,o.qty,o.goods().want,o.want_qty,true);
        if let Some(&slot)=c.agent_names.get(&o.maker).filter(|_|lot.loose){
            o.checked.set(Some((slot,self.ledger().version(slot),result)));
        }
        result
    }

    // 地点、听见时刻、忙闲与谈判对象仍逐次读。付款腿不跨人共享，实际成交重验双方。
    pub fn standing<'a>(&'a self,c:&'a County,id:&'a str,site:&str)->impl Iterator<Item=&'a Offer>+use<'a>{
        let me=self.actors().id(id);
        let here=c.geo.by_name.get(site).map(|&i|c.geo.name(i));
        self.book().place.get(site).into_iter().flatten().map(|k|&self.offers()[k]).filter(move |o|
            o.party.is_none()&&o.publisher!=Some(me)&&o.expires>self.minute&&o.hear<=self.minute&&
            here.is_some_and(|site|self.actors()[o.publisher.expect("indexed offer")].visible_at(site))&&
            !self.actors()[o.publisher.expect("indexed offer")].busy()&&self.maker_side(c,o).is_ok())
    }

    pub fn visible_terms<'a>(&'a self,c:&County,id:&str,site:&str,lots:&[(&String,&crate::ledger::Lot)])->Vec<Quote<'a>>{
        let rows=self.project_quotes(Some((c,lots)),id,site);
        #[cfg(test)]
        assert_eq!(rows,self.project_quotes_reference(Some((c,lots)),id,site),"quote projection");
        rows
    }

    pub fn handover(&self,c:&County,owner:&str,key:&str,amount:i64)->Result<(),Refusal>{
        let lot=self.ledger().goods().get(owner).and_then(|r|r.get(key)).ok_or("why_not_enough")?;
        self.give_lot(c,owner,key,lot,amount)
    }
    pub(crate) fn give_lot(&self,c:&County,owner:&str,key:&str,lot:&crate::ledger::Lot,amount:i64)->Result<(),Refusal>{
        if amount<=0||lot.qty<i128::from(amount){return Err("why_not_enough");}
        if !lot.spendable{return Err("why_set_aside");}
        if lot.place.is_some(){return Err("why_already_put_down");}
        if !lot.loose{
            let instance=lot.instance.as_ref().ok_or("why_held_piece")?;
            let actor=&self.actors()[owner];
            let carry=c.parameters.carry_kind.as_str();
            let mut edges=actor.body.holdings.iter().filter(|e|e["subject"]==*instance);
            if lot.qty!=1||lot.holding.as_deref()!=Some(carry)||actor.activity().is_some()
                ||edges.next().is_none_or(|e|e["kind"]!=carry)||edges.next().is_some(){return Err("why_held_piece");}
        }
        if lot.good.is_some_and(|g|c.products.plain[g.0]){return Ok(());}
        let item=c.items.get(&lot.resource).filter(|r|r.trade).ok_or(DENIED)?;
        if !item.fits.is_empty()&&!self.ledger().contents(c,owner,key,amount.into())?.is_empty(){return Err("why_vessel_not_empty");}
        Ok(())
    }
    pub(crate) fn can_pay(&self,c:&County,id:&str,k:&str,l:&crate::ledger::Lot)->bool{
        l.place.is_none()&&l.spendable&&l.qty>0&&
            (l.loose&&l.good.is_some_and(|g|c.products.plain[g.0])||self.give_lot(c,id,k,l,1).is_ok())
    }
    pub fn payment(&self,id:&str,good:&str,amount:i64)->Option<String>{
        self.paying(id,good,amount).cloned()
    }
    fn paying(&self,id:&str,good:&str,amount:i64)->Option<&String>{
        Self::pay_from(self.ledger().held(id),good,amount).map(|(k,_)|k)
    }
    fn pay_from<'a>(lots:impl Iterator<Item=(&'a String,&'a crate::ledger::Lot)>,good:&str,amount:i64)
        ->Option<(&'a String,&'a crate::ledger::Lot)>{
        lots.filter(|(_,l)|l.place.is_none()&&l.spendable&&l.resource==good&&l.qty>=i128::from(amount))
            .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)))
    }

    pub fn withdraw(&mut self,id:&str) {
        self.expire();
        let i=self.actors().id(id);
        while let Some(key)=self.book().own.get(&i).or_else(||self.book().talk.get(&i)).and_then(|v|v.first()).cloned(){
            if self.metrics.flow{eprintln!("EXCHANGE {}",json!([self.minute,id,"offer.away",key]));}
            self.apply_listing(Change(Edit::Remove{key:&key,pause:true}));
            self.metrics.away+=1;
        }
    }

    // 等还价期间只保护即将过期的原号，不用短暂的答话期限重新定价。
    pub fn hold_listings(&mut self,c:&County,id:&str,by:i64)->Result<(),Refusal>{
        let a=&self.actors()[id];
        let mark=a.body.alarm(c.day,false,true).map(|d|self.minute+d);
        let market=a.recall.market.map(|_|c.parameters.market.hours(self.minute,c.day).0);
        let Some(next)=mark.into_iter().chain(market).filter(|&at|at>by+1).min() else{return Ok(());};
        let keys:Vec<_>=self.posted(self.actors().id(id)).filter(|o|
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
    pub fn reconcile(&mut self,c:&County,id:&str,desired:Vec<(bool,Selection)>,next:Option<i64>)->Result<(),Refusal>{
        let rows=desired.into_iter().map(|(urgent,s)|{
            let (_,key)=s.lot.as_ref().filter(|(owner,_)|owner==id).ok_or(DENIED)?;
            Ok((urgent,Listing::new(key,&s.targets["want"],s.numbers["qty"],s.numbers["wantQty"])))
        }).collect::<Result<Vec<_>,Refusal>>()?;
        self.reconcile_after(c,id,rows,next,false)
    }
    pub(crate) fn reconcile_after(&mut self,c:&County,id:&str,mut desired:Vec<(bool,Listing)>,next:Option<i64>,spoke:bool)->Result<(),Refusal>{
        let actor=self.actors().id(id);
        if desired.is_empty()&&!self.book().own.contains_key(&actor){return Ok(());}
        let until=match next{Some(t)=>deadline(t,1)?,None=>deadline(self.minute,c.parameters.expiry)?};
        let hold=spoke||self.talks(id).any(|o|o.party.as_deref()==Some(id)&&o.hear<=self.minute);
        let mut changes=Vec::new();
        for o in self.posted(actor).filter(|o|o.party.is_none()){
            let found=desired.iter().position(|(_,s)|&o.place==self.actors()[actor].site()&&
                s.want==o.want&&(
                    hold&&o.goods().gives_money&&self.ledger().goods().get(id).and_then(|r|r.get(&s.from)).is_some_and(|l|c.items[&l.resource].medium)||
                    // 同批易物换相同件数时，原价仍在本轮愿付量内就续期，不跟自己抬价。
                    s.from==o.from&&s.want_qty==o.want_qty&&
                        (s.qty==o.qty||!o.goods().gives_money&&!o.goods().wants_money&&o.qty<s.qty)));
            if let Some(i)=found{
                if o.expires>=until{desired.remove(i);continue;}
                if self.handover(c,id,&o.from,o.qty).is_ok(){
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
                if let Some(l)=self.ledger().goods().get(id).and_then(|r|r.get(&listing.from))
                    .filter(|l|!c.items[&l.resource].medium){
                    if self.metrics.flow{eprintln!("DEFERRED-BID {}",json!([self.minute,id,l.resource,listing.want]));}
                    continue;
                }
            }
            let request=TradeInput{offer:None,want:Some(&listing.want),minutes:Some(until-self.minute),
                lot:Some((id,&listing.from)),qty:Some(listing.qty),want_qty:Some(listing.want_qty)};
            if let Err(reason)=self.submit_trade(c,id,"offer.post",request){
                if !crate::ledger::precondition(reason){return Err(reason);}
            }
        }
        Ok(())
    }

    // 人和居民都提交绝对到期时刻，撤单没有目标时刻。
    fn change_listing(&mut self,c:&County,id:&str,key:&str,until:Option<i64>)->Result<(),Refusal>{
        if !self.actors()[id].able(c){return Err("E-ACT-CAPACITY");}
        self.expire();
        let now=self.minute;
        let actor=&self.actors()[id];
        if actor.away() {return Err("E-ACT-CAPACITY");}
        let o=self.offers().get(key).filter(|o|o.maker==id).ok_or(DENIED)?;
        let Some(expiry)=until else{
            if self.metrics.flow{eprintln!("EXCHANGE {}",json!([now,id,"offer.cancel",key]));}
            self.metrics.cancelled+=1;
            self.apply_listing(Change(Edit::Remove{key,pause:true}));
            return Ok(());
        };
        if o.party.is_some(){return Err("why_word_not_renewable");}
        if &o.place!=actor.site(){return Err("why_not_same_place");}
        let lot=self.ledger().goods().get(id).and_then(|m|m.get(&o.from))
            .filter(|lot|lot.resource==o.give).ok_or("why_not_enough")?;
        self.give_lot(c,id,&o.from,lot,o.qty)?;
        let prior=o.expires;
        if expiry<=prior||expiry>MAX_SAFE{return Err(INVALID);}
        self.apply_listing(Change(Edit::Extend{key,expires:expiry}));
        self.metrics.renew+=1;
        if self.metrics.trace.is_some()||self.metrics.flow{eprintln!("EXCHANGE {}",json!([now,id,"offer.renew",key,prior,expiry]));}
        Ok(())
    }

    pub fn trade(&mut self,c:&County,id:&str,op:&str,s:&Selection)->Result<Value,Refusal>{
        if matches!(op,"offer.cancel"|"offer.renew"){
            let key=s.targets.get("offer").ok_or(DENIED)?;
            let until=if op=="offer.renew"{
                let o=self.offers().get(key).filter(|o|o.maker==id&&o.expires>self.minute).ok_or(DENIED)?;
                Some(deadline(o.expires,*s.numbers.get("minutes").ok_or(INVALID)?)?)
            }else{None};
            let prior=self.seats.contains(id).then(||self.offers().get(key).map(|o|(o.give.clone(),o.qty))).flatten();
            self.change_listing(c,id,key,until)?;
            if let Some((give,n))=prior{
                use crate::game::{Event,Use};
                self.remember(c,id,Event::Goods(if until.is_some(){Use::RenewOffer}else{Use::CancelOffer},give,n.into()));
            }
            return Ok(json!({}));
        }
        self.submit_trade(c,id,op,TradeInput{
            offer:s.targets.get("offer").map(String::as_str),want:s.targets.get("want").map(String::as_str),
            minutes:s.numbers.get("minutes").copied(),lot:s.lot.as_ref().map(|(h,k)|(h.as_str(),k.as_str())),
            qty:s.numbers.get("qty").copied(),want_qty:s.numbers.get("wantQty").copied(),
        })
    }

    fn submit_trade(&mut self,c:&County,id:&str,op:&str,s:TradeInput<'_>)->Result<Value,Refusal>{
        if !self.actors()[id].able(c){return Err("E-ACT-CAPACITY");}
        self.expire();
        let now=self.minute;
        let actor=&self.actors()[id];
        if actor.busy()&&matches!(op,"offer.counter"|"offer.accept"){return Err("E-ACT-BUSY");}
        if actor.away() {return Err("E-ACT-CAPACITY");}
        let add=|minutes|deadline(now,minutes);
        let site=actor.site().clone();
        let old=s.offer.and_then(|key|self.offers().get(key)).cloned();
        let mut party=None;
        let mut thread=None;
        let mut hear=now;
        let mut start=now;
        let mut replied=None;
        let (want,expires)=match op {
            "offer.post"=>(s.want.ok_or(INVALID)?.to_owned(),add(s.minutes.ok_or(INVALID)?)?),
            "offer.accept"|"offer.counter"=>{
                let o=old.as_ref().filter(|o|o.visible(id,&site,now) && o.maker!=id).ok_or(DENIED)?;
                self.face(c,id,&o.maker)?;
                let root=o.thread.clone().unwrap_or_else(||o.id.clone());
                if op=="offer.accept"{
                    let pay=Self::pay_from(self.ledger().held(id).filter(|(k,l)|l.resource==o.want&&self.can_pay(c,id,k,l)),&o.want,o.want_qty)
                        .or_else(||Self::pay_from(self.ledger().held(id),&o.want,o.want_qty))
                        .ok_or("why_not_enough")?.0.clone();
                    self.side(c,id,&pay,o.want_qty,&o.give,o.qty,false)?;
                    self.side(c,&o.maker,&o.from,o.qty,&o.want,o.want_qty,true)?;
                    self.mobile_exchange(c,id,&pay,o.want_qty,&o.give,o.qty,false)?;
                    self.mobile_exchange(c,&o.maker,&o.from,o.qty,&o.want,o.want_qty,true)?;
                    let legs=[
                        Leg{from:Source::Lot(o.maker.clone(),o.from.clone()),resource:o.give.clone(),qty:o.qty.into(),to:Some((id.into(),None))},
                        Leg{from:Source::Lot(id.into(),pay),resource:o.want.clone(),qty:o.want_qty.into(),to:Some((o.maker.clone(),None))},
                    ];
                    #[cfg(test)]
                    self.observe_vessel_sale(c,&legs,true);
                    self.hand_over(c,&legs)?;
                    #[cfg(test)]
                    if self.fail_exchange {panic!("injected after payment before removing offer");}
                    self.apply_listing(Change(Edit::Remove{key:&o.id,pause:false}));
                    #[cfg(test)]
                    self.observe_vessel_sale(c,&legs,false);
                    self.metrics.accept+=1;
                    #[cfg(test)]
                    {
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
                    self.exchange_news(c,id,&o.maker);
                    self.remember_exchange(c,o,Some(id));
                    for who in [id,o.maker.as_str()] {
                        let recall=self.recall_mut(who);
                        recall.haggle.clear();
                        if recall.job.is_some_and(|j|j.seq==o.seq){recall.job=None;}
                        let payment=c.items[&o.give].medium;
                        if payment!=c.items[&o.want].medium{
                            let (item,pieces,currency,amount)=if payment{(&o.want,o.want_qty,&o.give,o.qty)}else{(&o.give,o.qty,&o.want,o.want_qty)};
                            recall.currencies.insert(c.products.id[currency]);
                            recall.deals.push(crate::memory::Deal{site:c.geo.by_name[&site],minute:now,sold:(who==o.maker)!=payment,
                                item:item.clone(),pieces,currency:currency.clone(),amount});
                        }
                        if who==o.maker&&!c.items[&o.want].medium{
                            self.wake(who,now+1);
                        }
                    }
                    return Ok(json!({"qty":o.qty,"wantQty":o.want_qty}));
                }
                if !self.can_answer(id,&o.maker){return Err(DENIED);}
                start=if o.party.is_none(){o.words.iter().find(|w|w.speaker==self.actors().id(id)).map_or(now,|w|w.began)}else{o.start};
                replied=Some((o.qty,o.want_qty));
                party=Some(o.maker.clone());
                thread=Some(root);
                hear=add(c.parameters.turn)?;
                (o.give.clone(),add(2*c.parameters.turn)?)
            }
            _=>return Err(INVALID)
        };
        let (holder,key)=s.lot.filter(|(holder,_)|*holder==id).ok_or(DENIED)?;
        let lot=self.ledger().goods().get(holder).and_then(|row|row.get(key)).ok_or(DENIED)?;
        let qty=quantity(s.qty.ok_or(INVALID)?.into()).ok_or(INVALID)?;
        let want_qty=quantity(s.want_qty.ok_or(INVALID)?.into()).ok_or(INVALID)?;
        self.give_lot(c,holder,key,lot,qty)?;
        if lot.resource==want || !c.items.get(&want).is_some_and(|i|i.trade){return Err(DENIED);}
        if old.as_ref().is_some_and(|o|o.want!=lot.resource){return Err(DENIED);}
        let give=lot.resource.clone();
        if let Some(o)=old.as_ref().filter(|o|o.party.as_deref()==Some(id)){self.apply_listing(Change(Edit::Remove{key:&o.id,pause:true}));}
        let seq=self.offer_seq()+1;
        let tag=format!("offer_{seq}");
        let offer=Offer{pair:Some(GoodsPair::new(c,&give,&want)),publisher:Some(self.actors().id(id)),checked:Default::default(),
            words:Vec::new(),seq,id:tag,place:site.clone(),maker:id.into(),from:key.to_owned(),give,qty,
            want,want_qty,party:party.clone(),thread,hear,start,replied,previous:old.as_ref().and_then(|o|o.replied),expires};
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
mod structural_perf_tests{
    use super::*;

    #[test]
    fn structural_quotes_preserve_per_offer_payment_and_maker_switches(){
        for seed in [0,1]{
            let (c,mut g,_)=crate::structural_perf::opened(seed);
            let [a,b,x,y]=Game::trade_sample(false);
            for (id,good) in [(&a,&x),(&b,&y)]{
                let v=g.local_goods(&c,id);
                let (key,lot)=v.lots.iter().find(|(_,l)|l.resource==*good&&l.place.is_some()&&l.qty>=2).unwrap();
                let action=crate::game::Action::Stow{direction:crate::data::Direction::Pick,owner:lot.owner.clone(),key:(*key).clone(),qty:2,to:None};
                let end=g.minute+c.parameters.stow_minutes;
                g.begin(&c,id,action,end).unwrap();
                g.advance(&c,end,Some(id)).unwrap();
            }
            for (id,give,want,cost) in [(&a,&x,&y,1),(&a,&x,&y,3),(&b,&y,&x,1),(&a,&x,&y,2)]{
                let (key,_)=g.ledger().held(id).find(|(_,l)|l.resource==*give&&l.place.is_none()&&l.qty>=1).unwrap();
                let s=Selection{targets:crate::body::Table::from([("want".into(),want.clone())]),
                    numbers:crate::body::Table::from([("qty".into(),1),("wantQty".into(),cost),("minutes".into(),c.parameters.expiry)]),
                    lot:Some((id.clone(),key.clone()))};
                g.trade(&c,id,"offer.post",&s).unwrap();
            }
            let check=|g:&Game|{
                for id in [&a,&b,&c.avatar]{
                    let v=g.local_goods(&c,id);
                    let rows=g.visible_terms(&c,id,v.site,&v.lots);
                    assert_eq!(rows,g.project_quotes_reference(Some((&c,&v.lots)),id,v.site));
                    assert_eq!(g.quotes(id,v.site),g.project_quotes_reference(None,id,v.site));
                }
            };
            check(&g);
            let v=g.local_goods(&c,&b);
            let rows=g.visible_terms(&c,&b,v.site,&v.lots);
            assert!(rows.iter().any(|q|!q.mine&&q.want_qty==1&&q.cannot.is_none()));
            assert!(rows.iter().any(|q|!q.mine&&q.want_qty==3&&q.cannot==Some("why_not_enough")));
            g.begin(&c,&b,crate::game::Action::Sleep,g.minute+c.parameters.tick).unwrap();
            check(&g);
        }
    }
}
