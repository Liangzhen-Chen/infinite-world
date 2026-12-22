//! 玩家记事本是知情库里的观察回执。只在发生时取证，读屏不改时间或记录。
use super::*;
use serde::Deserialize;
use crate::trade::Offer;

#[derive(Default,Serialize,Deserialize)]
pub(crate) struct Journal {
    next:u64,
    visits:BTreeMap<Site,Stamp>,
    people:BTreeMap<Person,(Site,Stamp)>,
    quotes:BTreeMap<u64,(Site,Stamp,Quote)>,
    terms:BTreeMap<String,Stamp>,
    events:std::collections::VecDeque<(Site,Stamp,Event)>,
}

#[derive(Clone,Copy,Serialize,Deserialize)]
struct Stamp { minute:i64, sequence:u64 }

#[derive(Serialize,Deserialize)]
enum Quote {
    Price { item:String, quantity:i64, currency:String, amount:i64, bid:bool },
    Heard { speaker:String, give:String, qty:i64, want:String, count:i64 },
}

#[derive(Serialize,Deserialize)]
pub(crate) enum Event {
    Arrive, Move, Sleep, Wait, Reshape, Stop, Failed(String),
    Goods(Use,String,i128),
    Exchange { peer:Option<String>, give:String, qty:i64, want:String, count:i64, deal:bool },
    Agreement { action:Change, item:String, issuer:String },
}

#[derive(Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) enum Use { Gather, Ground, Spill, Ingest, Pick, Put, WearClothes, Doff, Takeout, Craft, CancelOffer, RenewOffer }
#[derive(Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) enum Change { PostAgreement, AcceptAgreement, FulfillAgreement, CancelAgreement, BreachAgreement, ExpireAgreement }

impl Journal {
    pub(crate) fn empty(&self)->bool{self.next==0}
    // 遗忘清掉内容，后续事实仍不能复用旧序号。
    pub(in crate::game) fn cleared(&self)->Self{Self{next:self.next,..Self::default()}}
    fn stamp(&mut self,minute:i64)->Stamp {
        self.next+=1;
        Stamp{minute,sequence:self.next}
    }

    pub(crate) fn expire(&mut self,p:&crate::data::Parameters,now:i64){
        let fresh=|at:&Stamp|now-at.minute<=p.stability;
        self.people.retain(|_,(_,at)|fresh(at));
        self.visits.retain(|_,at|fresh(at));
        self.quotes.retain(|_,(_,at,_)|fresh(at)&&now-at.minute<p.history);
        while self.events.front().is_some_and(|(_,at,_)|!fresh(at)||now-at.minute>=p.history){self.events.pop_front();}
    }
}

impl Stamp {
    fn row(&self,c:&County,kind:&str,source:&str,mut row:Value)->Value {
        row["id"]=json!(format!("{kind}/{}",self.sequence));
        row["kind"]=json!(kind);
        row["source"]=json!(source);
        row["at"]=json!({"minute":self.minute,"sequence":self.sequence,"day":self.minute/c.day,"minuteOfDay":self.minute%c.day});
        row
    }
}

// 引擎只下发原始份数和计量键。换算复用客户端背包的 amountOf。
fn quantity(resource:&str,n:i128)->Value { json!({"qty":n.to_string(),"unit":resource}) }
fn exchange(actor:&str,peer:Option<&str>,give:&str,qty:i64,want:&str,count:i64,deal:bool)->Value {
    let mut row=json!({"type":if deal{"trade"}else if peer.is_some(){"negotiate"}else{"offer"},
        "actor":actor,"item":give,"itemQuantity":quantity(give,qty.into()),"wanted":want,"wantedQuantity":quantity(want,count.into())});
    if let Some(peer)=peer{row["counterparty"]=json!(peer);}
    row
}

impl Event {
    fn shown(&self,id:&str,place:&str)->Value {
        let simple=|kind:&str|json!({"type":kind,"actor":id});
        let mut e=match self{
            Self::Arrive=>simple("arrive"),
            Self::Move=>simple("move"),
            Self::Sleep=>simple("sleep"),
            Self::Wait=>simple("wait"),
            Self::Reshape=>simple("reshape"),
            Self::Stop=>simple("stop"),
            Self::Failed(recipe)=>json!({"type":"failed","actor":id,"recipe":recipe}),
            Self::Goods(kind,item,n)=>json!({"type":kind,"actor":id,"item":item,"itemQuantity":quantity(item,*n)}),
            Self::Exchange{peer,give,qty,want,count,deal}=>exchange(id,peer.as_deref(),give,*qty,want,*count,*deal),
            Self::Agreement{action,item,issuer}=>{
                let mut row=json!({"type":action,"actor":id,"item":item});
                if matches!(action,Change::AcceptAgreement){row["counterparty"]=json!(issuer);}
                row
            }
        };
        if matches!(self,Self::Move|Self::Arrive){e["place"]=json!(place);}
        else{e["location"]=json!(place);}
        e
    }
}

impl Game {
    pub(crate) fn remember(&mut self,id:&str,event:Event){
        if !self.seats.contains(id){return;}
        let a=self.actors.get_mut(id).unwrap();
        let journal=&mut a.recall.journal;
        let at=journal.stamp(self.minute);
        if matches!(event,Event::Arrive|Event::Move){journal.visits.insert(a.location,at);}
        journal.events.push_back((a.location,at,event));
    }

    pub(crate) fn remember_exchange(&mut self,o:&Offer,taker:Option<&str>) {
        if self.seats.contains(&o.maker){
            self.remember(&o.maker,Event::Exchange{peer:taker.or(o.party.as_deref()).map(str::to_owned),
                give:o.give.clone(),qty:o.qty,want:o.want.clone(),count:o.want_qty,deal:taker.is_some()});
        }
        if let Some(id)=taker.filter(|id|self.seats.contains(*id)){
            self.remember(id,Event::Exchange{peer:Some(o.maker.clone()),
                give:o.want.clone(),qty:o.want_qty,want:o.give.clone(),count:o.qty,deal:true});
        }
    }

    pub(crate) fn remember_terms(&mut self,r:&Agreement) {
        for who in std::iter::once(&r.issuer).chain(&r.counterparty){
            if !self.seats.contains(who){continue;}
            let journal=&mut self.actors.get_mut(who).unwrap().recall.journal;
            let at=journal.stamp(self.minute);
            journal.terms.insert(r.id.clone(),at);
        }
    }

    pub(crate) fn forget_terms(&mut self,key:&str){
        for id in &self.seats{self.actors.get_mut(id).unwrap().recall.journal.terms.remove(key);}
    }

    // 与现场面板共用人和报价的可见性判定。只记本人眼前的公示单，
    // 私下还价须等话传到，且永远不会成为当地公开物价。
    pub(crate) fn witness_scene(&mut self,c:&County,id:&str) {
        let a=&self.actors[id];
        if a.away(){return;}
        let site=a.location;
        let v=self.local(c,id);
        let known=&a.recall.journal;
        let people:Vec<_>=self.people_here(&v).map(|p|self.actors.id(p)).filter(|p|
            !known.people.get(p).is_some_and(|(s,t)|*s==site&&t.minute==self.minute)).collect();
        let quotes:Vec<_>=v.offers.iter().filter(|o|!o.mine&&o.place==v.site&&!known.quotes.contains_key(&o.seq)).filter_map(|o|{
            let q=if o.reply {
                let speaker=&self.offers[o.id].maker;
                if !self.actors[speaker].visible_at(v.site){return None;}
                Quote::Heard{speaker:speaker.clone(),give:o.give.into(),qty:o.qty,want:o.want.into(),count:o.want_qty}
            }else{
                if o.goods.gives_money==o.goods.wants_money{return None;}
                let (item,quantity,currency,amount)=if o.goods.gives_money{(o.want,o.want_qty,o.give,o.qty)}else{(o.give,o.qty,o.want,o.want_qty)};
                Quote::Price{item:item.into(),quantity,currency:currency.into(),amount,bid:o.goods.gives_money}
            };
            Some((o.seq,q))
        }).collect();
        let journal=&mut self.actors.get_mut(id).unwrap().recall.journal;
        for person in people{
            let stamp=journal.stamp(self.minute);
            journal.people.insert(person,(site,stamp));
        }
        for (seq,q) in quotes{
            let stamp=journal.stamp(self.minute);
            journal.quotes.insert(seq,(site,stamp,q));
        }
    }

    // 每笔实际消耗只进既有事件账一次。目击者在过账当刻确定，之后离家或回家都不改变名单。
    pub(in crate::game) fn notice_audience(&mut self,id:&str,code:&str)->BTreeMap<String,u64>{
        let mut audience=BTreeMap::new();
        let actor=&self.actors[id];
        if matches!(code,"notice_firing"|"notice_heating")&&actor.visible_at(actor.site()){
            for peer in self.family_here(self.actors.id(id)){
                let other=self.actors.name(peer);
                let b=&self.actors[peer];
                if other!=id&&self.seats.contains(other)&&!b.away()&&b.visible_at(actor.site()){
                    audience.insert(other.to_owned(),0);
                }
            }
        }
        if self.seats.contains(id){audience.insert(id.to_owned(),0);}
        for (who,sequence) in &mut audience{
            *sequence=self.actors.get_mut(who).unwrap().recall.journal.stamp(self.minute).sequence;
        }
        audience
    }

    pub(in crate::game) fn verify_memory(&self,c:&County)->Result<(),String>{
        let mut uses:BTreeMap<Person,Vec<Stamp>>=BTreeMap::new();
        for row in &self.events {
            if row["ok"]!=true{
                if row.get("audience").is_some(){return Err("unexpected audience".into());}
                continue;
            }
            let actor=row["actor"].as_str().filter(|id|self.actors.find(id).is_some()).ok_or("notice actor")?;
            let place=row["place"].as_str().ok_or("notice place")?;
            if !c.places.contains_key(place){return Err("notice site".into());}
            let minute=row["minute"].as_i64().ok_or("notice minute")?;
            for (id,n) in row["audience"].as_object().ok_or("notice audience")?{
                self.actors.find(id).ok_or("notice witness")?;
                let who=self.actors.id(id);
                if id!=actor&&(!matches!(row["code"].as_str(),Some("notice_firing"|"notice_heating"))||
                    !self.actors[actor].family.contains(&who)){return Err("private notice".into());}
                uses.entry(who).or_default().push(Stamp{minute,sequence:n.as_u64().ok_or("notice stamp")?});
            }
        }
        let site=|s:Site|s.0<c.geo.names.len();
        let person=|id:&str|self.actors.find(id).is_some();
        let goods=|k:&str|c.items.contains_key(k);
        for who in self.actors.ids(){
            let j=&self.actors[who].recall.journal;
            let id=self.actors.name(who);
            if j.empty()&&j.people.is_empty()&&j.visits.is_empty()&&j.events.is_empty()&&j.terms.is_empty()
                &&j.quotes.is_empty()&&!uses.contains_key(&who){continue;}
            let mut stamps=BTreeMap::new();
            let mut valid=|at:Stamp|at.sequence>0&&at.sequence<=j.next&&(c.at..=self.minute).contains(&at.minute)
                &&stamps.insert(at.sequence,at.minute).is_none();
            if j.next>crate::wire::MAX_SAFE as u64||uses.remove(&who).into_iter().flatten().any(|t|!valid(t))||
                j.people.iter().any(|(p,(s,t))|*p==who||p.0>=self.names.len()||!site(*s)||!valid(*t))||
                j.visits.iter().any(|(s,t)|!site(*s)||!valid(*t)){
                return Err(format!("invalid witnesses {id}"));
            }
            for (seq,(s,t,q)) in &j.quotes{
                let ok=match q{
                    Quote::Price{item,quantity,currency,amount,..}=>*quantity>0&&*amount>0&&c.items.get(item).is_some_and(|i|!i.medium)
                        &&c.items.get(currency).is_some_and(|i|i.medium),
                    Quote::Heard{speaker,give,qty,want,count}=>speaker!=id&&person(speaker)&&goods(give)&&goods(want)&&*qty>0&&*count>0,
                };
                if !ok||!valid(*t)||!site(*s)||*seq==0||*seq>self.offer_seq(){return Err(format!("invalid quote {id}"));}
            }
            for (key,t) in &j.terms{
                if !valid(*t)||!self.personal_agreements(id).any(|r|r.id==*key&&c.places.contains_key(&r.place)&&r.created_at_minute<=t.minute){
                    return Err(format!("invalid agreement witness {id}"));
                }
            }
            let mut last=0;
            for (s,t,e) in &j.events{
                let ok=match e{
                    Event::Goods(_,k,n)=>goods(k)&&*n>0,
                    Event::Exchange{peer,give,qty,want,count,deal}=>goods(give)&&goods(want)&&*qty>0&&*count>0&&
                        peer.as_ref().map_or(!deal,|p|p!=id&&person(p)),
                    Event::Agreement{item,issuer,..}=>goods(item)&&person(issuer),
                    Event::Failed(recipe)=>c.recipes.contains_key(recipe),
                    _=>true,
                };
                let visit=matches!(e,Event::Arrive|Event::Move)&&j.visits.get(s).is_some_and(|a|a.sequence==t.sequence&&a.minute==t.minute);
                if !ok||!site(*s)||t.sequence<=last||!visit&&!valid(*t){return Err(format!("invalid event {id}"));}
                last=t.sequence;
            }
            if !stamps.values().is_sorted(){return Err(format!("out of order {id}"));}
        }
        Ok(())
    }

    pub(crate) fn memory_batch(&self,c:&County,id:&str)->Value {
        let j=&self.actors[id].recall.journal;
        let mut rows=Vec::new();
        for (site,at) in &j.visits{
            rows.push(at.row(c,"visit","firsthand",json!({"place":c.geo.name(*site)})));
        }
        for (person,(site,at)) in &j.people{
            rows.push(at.row(c,"encounter","firsthand",json!({"person":self.actors.name(*person),"place":c.geo.name(*site)})));
        }
        for (site,at,q) in j.quotes.values(){
            let place=c.geo.name(*site);
            rows.push(match q{
                Quote::Price{item,quantity,currency,amount,bid}=>at.row(c,"price","firsthand",json!({"bid":bid,
                    "place":place,"item":item,"unit":item,"quantity":quantity.to_string(),"currency":currency,"amount":amount.to_string()})),
                Quote::Heard{speaker,give,qty,want,count}=>at.row(c,"event","heard",json!({
                    "event":exchange(speaker,Some(id),give,*qty,want,*count,false)})),
            });
        }
        for (site,at,e) in &j.events{
            rows.push(at.row(c,"event","self",json!({"event":e.shown(id,c.geo.name(*site))})));
        }
        for r in self.personal_agreements(id){
            if let Some(at)=j.terms.get(&r.id){
                rows.push(at.row(c,"agreement","self",json!({"agreement":r.memory(self.minute)})));
            }
        }
        for e in &self.events{
            if e["ok"]!=true{continue;}
            let Some(sequence)=e["audience"][id].as_u64() else{continue};
            let at=Stamp{sequence,minute:e["minute"].as_i64().unwrap()};
            let mut event=json!({"type":e["code"],"actor":e["actor"],"location":e["place"]});
            if e["qty"]!=0{
                event["item"]=e["resource"].clone();
                event["itemQuantity"]=quantity(e["resource"].as_str().unwrap(),e["qty"].as_i64().unwrap().into());
            }
            rows.push(at.row(c,"event",if e["actor"]==id{"self"}else{"firsthand"},json!({"event":event})));
        }
        rows.sort_by_key(|r|r["at"]["sequence"].as_u64());
        json!({"observerId":id,"records":rows})
    }
}

#[cfg(test)]
mod tests{
    use super::*;

    #[test]
    fn observation_sequence_survives_same_minute_and_restore(){
        let mut journal=Journal::default();
        let time=crate::wire::MAX_SAFE;
        let first=journal.stamp(time);
        let bytes=serde_json::to_string(&journal).unwrap();
        let mut restored:Journal=serde_json::from_str(&bytes).unwrap();
        assert!(restored.stamp(first.minute).sequence>first.sequence);
        assert!(restored.cleared().stamp(first.minute).sequence>restored.next);
        assert_eq!(serde_json::to_string(&restored).unwrap(),{
            journal.stamp(time);
            serde_json::to_string(&journal).unwrap()
        });
    }
}
