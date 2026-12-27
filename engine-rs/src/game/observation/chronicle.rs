//! 展示只读 Observation、Recall、当事人的约定账和已结算事件。刷新页面不会强化记忆。
use super::*;
use serde::Deserialize;
use crate::trade::Offer;
use crate::data::Parameters;
use crate::memory::{Fact,Recall};

// 仅分配同席、同分钟也不冲突的流水号。遗忘不回收号码。
#[derive(Clone,Default,Serialize,Deserialize)]
pub(crate) struct Journal { next:u64 }

#[derive(Clone,Copy,Serialize,Deserialize)]
pub(crate) struct Stamp { minute:i64, pub(crate) sequence:u64 }

#[derive(Clone,Copy)]
struct OpeningMemory{site:Site,time:Trace}

impl OpeningMemory{
    fn stamp(self,o:&Observation)->Option<Stamp>{
        let sequence=o.opening?;
        let visit=o.sequence?;
        // observe_goods 在同一分钟沿用序号。若重温间隔改为非零，须一起复核写入序号与观察分钟。
        (o.site==self.site&&visit>=sequence&&o.minute>=self.time.minute
            &&((visit==sequence)==(o.minute==self.time.minute))).then_some(Stamp{minute:self.time.minute,sequence})
    }
}

impl Journal {
    pub(crate) fn empty(&self)->bool{self.next==0}
    pub(in crate::game) fn cleared(&self)->Self{Self{next:self.next}}
    pub(in crate::game) fn stamp(&mut self,minute:i64)->Stamp {
        self.next+=1;
        Stamp{minute,sequence:self.next}
    }
}

impl Observation {
    pub(crate) fn trace(&self)->Trace{Trace{minute:self.minute,repeats:self.encounters}}
}

// 现场观察与物资共用 Fact、witness 和 Trace。序号标识这一回观察，不参与内容比较。
#[derive(Clone,Serialize,Deserialize)]
pub(crate) struct Seen<V>{data:V,sequence:u64}
impl<V:PartialEq> PartialEq for Seen<V>{
    fn eq(&self,other:&Self)->bool{self.data==other.data}
}
pub(crate) type PriceKey=(Site,Person,Good,Good,bool);
impl Journal {
    fn see<K:Copy+Ord,V:PartialEq>(&mut self,book:&mut Vec<Fact<K,Seen<V>>>,key:K,data:V,at:i64,p:&Parameters,revisit:bool){
        let (row,changed)=witness(book,key,Seen{data,sequence:0},at,p,revisit);
        if changed{
            row.value.sequence=self.stamp(at).sequence;
        }
    }
}
impl Recall {
    pub(crate) fn observe_prices(&mut self,c:&County,prices:BTreeMap<PriceKey,(u64,i64,i64)>,now:i64,arrived:bool){
        for (key,(_,quantity,amount)) in prices{
            self.serial.see(&mut self.prices,key,(quantity,amount),now,&c.parameters,arrived);
        }
        // 每个地点、摊主、货物、币种和方向只留最后一次亲见。按现有事件窗口限制序列化成本。
        if self.prices.len()>c.day as usize{
            self.prices.sort_unstable_by_key(|f|std::cmp::Reverse(f.value.sequence));
            self.prices.truncate(c.day as usize);
            self.prices.sort_unstable_by_key(|f|f.key);
        }
    }
}
impl Game{
    pub(crate) fn observe_people(&mut self,c:&County,id:&str){
        let site=self.actors[id].location;
        let here=self.visible_people(id,c.geo.name(site)).map(|other|self.actors.id(other)).collect::<Vec<_>>();
        let now=self.minute;
        let recall=self.recall_mut(id);
        for other in here{
            recall.serial.see(&mut recall.people,other,site,now,&c.parameters,true);
        }
    }
}

#[derive(Serialize,Deserialize)]
pub(crate) enum Event {
    Move, Sleep, Awaken(i64), Wait{elapsed:i64,interrupted:bool}, Reshape, Stop, Failed(String),
    Heard{give:String,qty:i64,want:String,count:i64},
    Declined{peer:String,give:String,qty:i64,want:String,count:i64},
    Closed{sleep:bool},
    Goods(Use,String,i128),
    Exchange { peer:Option<String>, give:String, qty:i64, want:String, count:i64, deal:bool },
    Agreement { action:Change, item:String, issuer:String, witnessed:bool,
        #[serde(default,skip_serializing_if="Option::is_none")] refund:Option<(String,i64)> },
}

#[derive(Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) enum Use { Gather, Ground, Spill, Ingest, Pick, Put, WearClothes, Doff, Takeout, Craft, CancelOffer, RenewOffer }
#[derive(Clone,Copy,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub(crate) enum Change { PostAgreement, AcceptAgreement, FulfillAgreement, CancelAgreement, BreachAgreement, ExpireAgreement }

impl Stamp {
    pub(in crate::game) fn recent(row:&Value,p:&Parameters,now:i64)->bool{
        row["minute"].as_i64().is_some_and(|minute|Trace{minute,repeats:0}.fresh(p,now))
    }
    fn time(&self,c:&County)->Value{
        json!({"minute":self.minute,"sequence":self.sequence,"day":self.minute/c.day,"minuteOfDay":self.minute%c.day})
    }
    fn row(&self,c:&County,kind:&str,source:&str,mut row:Value)->Value {
        row["id"]=json!(format!("{kind}/{}",self.sequence));
        row["kind"]=json!(kind);
        row["source"]=json!(source);
        row["at"]=self.time(c);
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
    fn contact(&self,actor:&str,observer:&str)->bool{
        matches!(self,Self::Exchange{deal:true,..})||actor!=observer&&matches!(self,
            Self::Heard{..}|Self::Declined{..}|Self::Agreement{action:Change::AcceptAgreement|Change::FulfillAgreement,..})
    }

    fn shown(&self,id:&str,place:Option<&str>,observer:&str)->Value {
        let simple=|kind:&str|json!({"type":kind,"actor":id});
        let mut e=match self{
            Self::Move=>simple("move"),
            Self::Sleep=>simple("sleep"),
            Self::Wait{elapsed,interrupted}=>json!({"type":if *interrupted{"waitStopped"}else{"wait"},"actor":id,"duration":elapsed}),
            Self::Awaken(elapsed)=>json!({"type":"awaken","actor":id,"duration":elapsed}),
            Self::Heard{give,qty,want,count}=>exchange(id,Some(observer),give,*qty,want,*count,false),
            Self::Declined{peer,give,qty,want,count}=>{
                let mut row=exchange(id,Some(peer),want,*count,give,*qty,false);
                row["type"]=json!("declined");
                row
            }
            Self::Closed{sleep}=>simple(if *sleep{"closedBeforeSleep"}else{"closedOnDeparture"}),
            Self::Reshape=>simple("reshape"),
            Self::Stop=>simple("stop"),
            Self::Failed(recipe)=>json!({"type":"failed","actor":id,"recipe":recipe}),
            Self::Goods(kind,item,n)=>json!({"type":kind,"actor":id,"item":item,"itemQuantity":quantity(item,*n)}),
            Self::Exchange{peer,give,qty,want,count,deal}=>{
                if *deal&&id!=observer{exchange(observer,Some(id),want,*count,give,*qty,true)}
                else{exchange(id,peer.as_deref(),give,*qty,want,*count,*deal)}
            }
            Self::Agreement{action,item,issuer,refund,..}=>{
                let mut row=json!({"type":action,"actor":id,"item":item});
                if matches!(action,Change::AcceptAgreement){row["counterparty"]=json!(issuer);}
                if let Some((resource,n))=refund{
                    row["wanted"]=json!(resource);
                    row["wantedQuantity"]=quantity(resource,(*n).into());
                }
                row
            }
        };
        if matches!(self,Self::Move){e["place"]=json!(place);}
        else if let Some(site)=place{e["location"]=json!(site);}
        e
    }
}

impl Game {
    // 在分片归还事件后，只用本刻本人有权知道的事实打断等候。
    pub(crate) fn contacted(&self,id:&str)->bool{
        self.contacted_except(id,None)
    }

    pub(crate) fn contacted_except(&self,id:&str,awaited:Option<&str>)->bool{
        self.events.iter().rev().take_while(|e|e["minute"].as_i64().is_none_or(|m|m==self.minute))
            .filter(|e|awaited.is_none_or(|key|e["terms"]["reference"]!=key))
            .any(|e|e["audience"][id].is_u64()&&Self::event_detail(e).ok().flatten()
                .is_some_and(|fact|fact.contact(e["actor"].as_str().unwrap_or_default(),id)))
    }

    pub(crate) fn remember(&mut self,c:&County,id:&str,event:Event){
        if !self.seats.contains(id){return;}
        let at=self.actors.get_mut(id).unwrap().recall.serial.stamp(self.minute);
        self.post_fact(c,id,Some(self.actors[id].site().clone()),event,BTreeMap::from([(id.to_owned(),at.sequence)]),None);
    }

    fn post_fact(&mut self,c:&County,actor:&str,place:Option<String>,fact:Event,audience:BTreeMap<String,u64>,terms:Option<Value>){
        let mut row=json!({"seq":self.seq(),"kind":"event","ok":true,"actor":actor,"minute":self.minute,
            "place":place,"audience":audience,"fact":fact});
        if let Some(terms)=terms{row["terms"]=terms;}
        self.log_event(c,row);
    }

    pub(crate) fn remember_exchange(&mut self,c:&County,o:&Offer,taker:Option<&str>) {
        // 挂单和还价只记发布人。成交两腿共用一条事实，按阅读者方向投影。
        let mut audience=BTreeMap::new();
        for who in std::iter::once(o.maker.as_str()).chain(taker){
            if !self.seats.contains(who){continue;}
            let at=self.actors.get_mut(who).unwrap().recall.serial.stamp(self.minute);
            audience.insert(who.to_owned(),at.sequence);
        }
        if audience.is_empty(){return;}
        let event=Event::Exchange{peer:taker.or(o.party.as_deref()).map(str::to_owned),give:o.give.clone(),qty:o.qty,
            want:o.want.clone(),count:o.want_qty,deal:taker.is_some()};
        self.post_fact(c,&o.maker,Some(o.place.clone()),event,audience,None);
    }

    pub(crate) fn remember_decline(&mut self,c:&County,id:&str,o:&Offer){
        let mut audience=BTreeMap::new();
        for who in [id,o.maker.as_str()]{
            if self.seats.contains(who){
                let at=self.actors.get_mut(who).unwrap().recall.serial.stamp(self.minute);
                audience.insert(who.to_owned(),at.sequence);
            }
        }
        if audience.is_empty(){return;}
        let event=Event::Declined{peer:o.maker.clone(),give:o.give.clone(),qty:o.qty,want:o.want.clone(),count:o.want_qty};
        self.post_fact(c,id,Some(o.place.clone()),event,audience,None);
    }

    // 私下还价只在交谈调度器真正送抵时入账，不进入公示报价。
    pub(crate) fn remember_replies(&mut self,c:&County,id:&str){
        let a=&self.actors[id];
        if a.away(){return;}
        let replies=self.talks(id).filter(|o|o.hear==self.minute&&o.party.as_deref()==Some(id)&&
            o.visible(id,a.site(),self.minute)&&self.actors.nearby(self.actors.id(&o.maker)).is_some_and(|b|b.visible_at(a.site())))
            .map(|o|{
                let mut terms=json!({"reference":o.id,"until":o.expires});
                if let Some((qty,want))=o.replied{
                    terms["priorGive"]=json!(qty.to_string());
                    terms["priorWant"]=json!(want.to_string());
                }
                (o.maker.clone(),o.place.clone(),Event::Heard{give:o.give.clone(),qty:o.qty,want:o.want.clone(),count:o.want_qty},terms)
            })
            .collect::<Vec<_>>();
        for (speaker,place,event,terms) in replies{
            let at=self.actors.get_mut(id).unwrap().recall.serial.stamp(self.minute);
            self.post_fact(c,&speaker,Some(place),event,BTreeMap::from([(id.to_owned(),at.sequence)]),Some(terms));
        }
    }

    // 同一份约定变更，此刻知情的几位当事人合记一条事件，各自保留自己的序号。未在场也只更新本人合同，不透露对方位置。
    pub(crate) fn remember_terms(&mut self,c:&County,r:&Agreement,change:Option<Change>,parties:&[Person]) {
        let mut audience=BTreeMap::new();
        let names=self.names().clone();
        for who in parties.iter().map(|i|&names[i.0]){
            if !self.seats.contains(who){continue;}
            let recall=&mut self.actors.get_mut(who).unwrap().recall;
            let at=recall.serial.stamp(self.minute);
            recall.terms.insert(r.id.clone(),at);
            audience.insert(who.clone(),at.sequence);
        }
        if audience.is_empty(){return;}
        let Some(action)=change else{return};
        let actor=r.counterparty.as_ref().unwrap_or(&r.issuer);
        let place=matches!(action,Change::PostAgreement|Change::AcceptAgreement|Change::FulfillAgreement).then(||r.place.clone());
        let witnessed=place.is_some()&&self.actors.nearby(self.actors.id(&r.issuer)).is_some_and(|a|!a.away()&&a.visible_at(&r.place));
        // 过期事实在 refund 成功过账之后写入。分成约定未托管报酬，不声称退款。
        let refund=if matches!(action,Change::ExpireAgreement){r.expired_refund()}else{None};
        let mut terms=json!({"reference":r.id});
        if matches!(action,Change::AcceptAgreement|Change::FulfillAgreement){
            terms["transfer"]=json!(r.transfer_qty());
        }
        self.post_fact(c,actor,place,Event::Agreement{action,item:r.deliver.resource.clone(),issuer:r.issuer.clone(),witnessed,refund},audience,Some(terms));
    }

    pub(crate) fn forget_terms(&mut self,key:&str){
        for id in &self.seats{self.actors.get_mut(id).unwrap().recall.terms.remove(key);}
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
            *sequence=self.actors.get_mut(who).unwrap().recall.serial.stamp(self.minute).sequence;
        }
        audience
    }

    fn opening_birth<'a>(&self,c:&'a County)->Result<Option<(&'a str,OpeningMemory)>,&'static str>{
        let Some(choice)=&self.birth else{
            return if self.created.is_null(){Ok(None)}else{Err("arrival without birth")};
        };
        let id=c.birth(choice).ok_or("unknown birth")?.subject.as_str();
        if !self.seats.contains(id)||!self.actors.contains(id)||!valid_birth(c,choice,&self.created,self.minute){
            return Err("invalid birth arrival");
        }
        let arrival=&self.created[id]["arrival"];
        let minute=arrival["at"].as_i64().ok_or("invalid arrival minute")?;
        let site=*c.geo.by_name.get(arrival["site"].as_str().ok_or("invalid arrival site")?).ok_or("invalid arrival site")?;
        Ok(Some((id,OpeningMemory{site,time:Trace{minute,repeats:0}})))
    }

    fn opening_origin(c:&County,id:&str,birth:Option<(&str,OpeningMemory)>)->Option<OpeningMemory>{
        match birth{
            Some((subject,opening))=>(id==subject).then_some(opening),
            None=>c.residents.get(id).and_then(|r|c.geo.by_name.get(&r.place))
                .map(|&site|OpeningMemory{site,time:Trace{minute:c.at,repeats:0}}),
        }
    }

    pub(in crate::game) fn verify_memory(&self,c:&County)->Result<(),String>{
        if !self.event_capacity_valid(c){return Err("event capacity".into());}
        let birth=self.opening_birth(c)?;
        let mut uses:BTreeMap<Person,Vec<Stamp>>=BTreeMap::new();
        let person=|id:&str|self.actors.find(id).is_some();
        let goods=|k:&str|c.items.contains_key(k);
        for row in &self.events {
            if row["ok"]!=true{
                if row.get("audience").is_some()||row.get("fact").is_some(){return Err("unexpected audience".into());}
                continue;
            }
            let actor=row["actor"].as_str().filter(|id|person(id)).ok_or("event actor")?;
            let minute=row["minute"].as_i64().ok_or("event minute")?;
            let event=Self::event_detail(row)?;
            if row["code"]=="notice_heating"{
                let (start,duration):(i64,i64)=serde_json::from_value(row["heat"].clone()).map_err(|_|"heat interval")?;
                if start<c.at||duration<=0||start>minute||duration>minute-start{return Err("invalid heating time".into());}
            }else if row.get("heat").is_some(){return Err("unexpected heating time".into());}
            let valid_site=row["place"].as_str().is_some_and(|s|c.places.contains_key(s));
            if !valid_site&&!(row["place"].is_null()&&matches!(&event,Some(Event::Agreement{..}))){
                return Err("event site".into());
            }
            let valid=match &event{
                Some(Event::Goods(_,k,n))=>goods(k)&&*n>0,
                Some(Event::Exchange{peer,give,qty,want,count,deal})=>goods(give)&&goods(want)&&*qty>0&&*count>0&&
                    peer.as_ref().map_or(!deal,|p|p!=actor&&person(p)),
                Some(Event::Heard{give,qty,want,count})=>goods(give)&&goods(want)&&*qty>0&&*count>0,
                Some(Event::Declined{peer,give,qty,want,count})=>peer!=actor&&person(peer)&&goods(give)&&goods(want)&&*qty>0&&*count>0,
                Some(Event::Agreement{item,issuer,action,refund,..})=>goods(item)&&person(issuer)&&
                    refund.as_ref().is_none_or(|(resource,n)|matches!(action,Change::ExpireAgreement)&&goods(resource)&&*n>0),
                Some(Event::Failed(recipe))=>c.recipes.contains_key(recipe),
                Some(Event::Wait{elapsed,..}|Event::Awaken(elapsed))=>*elapsed>0&&*elapsed<=minute-c.at,
                _=>true,
            };
            if !valid||event.is_some()&&row.get("code").is_some(){return Err("invalid event".into());}
            if let Some(terms)=row.get("terms"){
                let positive=|v:&Value|v.as_str().and_then(|s|s.parse::<i64>().ok()).is_some_and(|n|(1..=crate::wire::MAX_SAFE).contains(&n));
                let valid=match &event{
                    Some(Event::Heard{..})=>terms["until"].as_i64().is_some_and(|m|m>minute&&m<=crate::wire::MAX_SAFE)
                        &&terms.as_object().is_some_and(|t|t.len()==2||
                            t.len()==4&&positive(&terms["priorGive"])&&positive(&terms["priorWant"])),
                    Some(Event::Agreement{action:Change::AcceptAgreement|Change::FulfillAgreement,..})=>
                        terms.as_object().is_some_and(|t|t.len()==2)&&terms["transfer"].as_i64().is_some_and(|n|n>0),
                    Some(Event::Agreement{..})=>
                        terms.as_object().is_some_and(|t|t.len()==1),
                    _=>false,
                };
                if !valid||terms["reference"].as_str().is_none_or(str::is_empty){return Err("event terms".into());}
            }
            let audience=row["audience"].as_object().ok_or("event audience")?;
            for (id,n) in audience{
                self.actors.find(id).ok_or("event witness")?;
                let who=self.actors.id(id);
                let entitled=match &event{
                    Some(Event::Heard{..})=>id!=actor&&audience.len()==1,
                    Some(Event::Declined{peer,..})=>id==actor||id==peer,
                    Some(Event::Exchange{deal:true,peer:Some(taker),..})=>id==actor||id==taker,
                    Some(Event::Agreement{issuer,..})=>id==actor||id==issuer,
                    None=>id==actor||matches!(row["code"].as_str(),Some("notice_firing"|"notice_heating"))&&
                        self.actors[actor].family.contains(&who),
                    _=>id==actor,
                };
                if !entitled{return Err("private event".into());}
                uses.entry(who).or_default().push(Stamp{minute,sequence:n.as_u64().ok_or("event stamp")?});
            }
        }
        let site=|s:Site|s.0<c.geo.names.len();
        for who in self.actors.ids(){
            let actor=&self.actors[who];
            let r=&actor.recall;
            let id=self.actors.name(who);
            let mut stamps=BTreeMap::new();
            let mut valid=|seq:u64,minute:i64|seq>0&&seq<=r.serial.next&&(c.at..=self.minute).contains(&minute)
                &&stamps.insert(seq,minute).is_none();
            let opening=Self::opening_origin(c,id,birth);
            let mut marked=false;
            for o in &actor.observations{
                if o.sequence.is_some_and(|n|!valid(n,o.minute)){return Err(format!("invalid witnesses {id}"));}
                if o.opening.is_none(){continue;}
                let Some(at)=opening.and_then(|origin|origin.stamp(o)) else{return Err(format!("invalid opening witness {id}"));};
                if marked||Some(at.sequence)!=o.sequence&&!valid(at.sequence,at.minute){
                    return Err(format!("invalid opening witness {id}"));
                }
                marked=true;
            }
            if !marked&&opening.is_some_and(|o|o.time.fresh(&c.parameters,self.minute)){
                let required=birth.is_some_and(|(subject,_)|subject==id)||self.seats.contains(id)
                    &&actor.body.holdings.iter().any(|h|h["kind"]==c.parameters.seat&&h["subject"]==id);
                let disposition=c.reshape["cognition"].as_str()
                    .and_then(|record|c.reshape["records"][record]["atTerminate"].as_str());
                // 终止依法清空认知时也会移除到达见闻；认知保留时仍按原时刻遗忘。
                let cleared=actor.lost&&(disposition==Some("clear")||disposition==Some("hold")&&actor.reshape.is_none());
                if required&&!cleared{return Err(format!("missing opening witness {id}"));}
            }
            if r.serial.next>crate::wire::MAX_SAFE as u64||r.prices.len()>c.day as usize||
                r.people.windows(2).any(|p|p[0].key>=p[1].key)||r.prices.windows(2).any(|p|p[0].key>=p[1].key)||
                r.people.iter().any(|f|f.key==who||f.key.0>=self.actors.len()||!site(f.value.data)||!valid(f.value.sequence,f.time.minute)){
                return Err(format!("invalid witnesses {id}"));
            }
            for f in &r.prices{
                let (s,maker,item,coin,_)=f.key;
                let (n,pay)=f.value.data;
                if n<=0||pay<=0||!site(s)||maker==who||maker.0>=self.actors.len()||
                    c.products.medium.get(item.0)!=Some(&false)||c.products.medium.get(coin.0)!=Some(&true)||
                    !valid(f.value.sequence,f.time.minute){return Err(format!("invalid quote {id}"));}
            }
            // 合同与本次变更的事件共用一个序号；事件过期后合同仍可单独保留。
            let mut term_stamps=BTreeMap::new();
            for (key,t) in &r.terms{
                if term_stamps.insert(t.sequence,t.minute).is_some()||!self.personal_agreements(id).any(|a|a.id==*key&&a.created_at_minute<=t.minute){
                    return Err(format!("invalid agreement witness {id}"));
                }
            }
            let mut last=0;
            for at in uses.remove(&who).into_iter().flatten(){
                if term_stamps.remove(&at.sequence).is_some_and(|m|m!=at.minute){return Err("agreement time".into());}
                if at.sequence<=last||!valid(at.sequence,at.minute){return Err(format!("invalid event sequence {id}"));}
                last=at.sequence;
            }
            if term_stamps.into_iter().any(|(n,m)|!valid(n,m)){return Err("agreement stamp".into());}
            if !stamps.values().is_sorted(){return Err(format!("out of order {id}"));}
        }
        Ok(())
    }

    fn event_detail(row:&Value)->Result<Option<Event>,String>{
        row.get("fact").map(|v|serde_json::from_value(v.clone()).map_err(|e|e.to_string())).transpose()
    }

    pub(crate) fn memory_batch(&self,c:&County,id:&str)->Value {
        let actor=&self.actors[id];
        let r=&actor.recall;
        let mut rows=Vec::new();
        let opening=self.opening_birth(c).ok().and_then(|birth|Self::opening_origin(c,id,birth))
            .filter(|o|o.time.fresh(&c.parameters,self.minute));
        for o in &actor.observations{
            if let Some((origin,at))=opening.and_then(|origin|origin.stamp(o).map(|at|(origin,at))){
                rows.push(at.row(c,"event","self",json!({"event":{"type":"arrive","actor":id,"place":c.geo.name(origin.site)}})));
            }
            if let Some(sequence)=o.sequence.filter(|_|o.trace().fresh(&c.parameters,self.minute)){
                rows.push(Stamp{minute:o.minute,sequence}.row(c,"visit","firsthand",json!({"place":c.geo.name(o.site)})));
            }
        }
        for f in &r.prices{
            if !f.time.fresh(&c.parameters,self.minute){continue;}
            let (place,maker,item,coin,bid)=f.key;
            let (quantity,amount)=f.value.data;
            let item=c.products.name(item);
            let at=Stamp{minute:f.time.minute,sequence:f.value.sequence};
            rows.push(at.row(c,"price","firsthand",json!({"place":c.geo.name(place),"merchant":self.actors.name(maker),
                "bid":bid,"item":item,"unit":item,"quantity":quantity.to_string(),"currency":c.products.name(coin),"amount":amount.to_string()})));
        }
        for contract in self.personal_agreements(id){
            if let Some(at)=r.terms.get(&contract.id){
                rows.push(at.row(c,"agreement","self",json!({"agreement":contract.memory(self.minute)})));
            }
        }
        let mut interactions=BTreeMap::new();
        for e in &self.events{
            let Some(sequence)=e["audience"][id].as_u64() else{continue};
            if !Stamp::recent(e,&c.parameters,self.minute){continue;}
            let at=Stamp{sequence,minute:e["minute"].as_i64().unwrap()};
            let other=e["actor"].as_str().unwrap();
            let detail=Self::event_detail(e).expect("validated event");
            let contact=detail.as_ref().is_some_and(|d|d.contact(other,id));
            let mut source=if other==id{"self"}else{"firsthand"};
            let event=if let Some(detail)=detail{
                let peer=match &detail{
                    Event::Heard{..}=>{source="heard";Some(other)},
                    Event::Declined{peer,..}=>Some(if id==other{peer.as_str()}else{other}),
                    Event::Exchange{peer,..}=>{
                        source="self";
                        if other==id{peer.as_deref()}else{Some(other)}
                    }
                    Event::Agreement{issuer,witnessed,..}=>{
                        if other!=id&&!*witnessed{source="self";}
                        Some(if other==id{issuer}else{other})
                    }
                    _=>None,
                };
                let mut event=detail.shown(other,e["place"].as_str(),id);
                if let Event::Agreement{item,..}=&detail{
                    if let Some(n)=e["terms"]["transfer"].as_i64(){event["itemQuantity"]=quantity(item,n.into());}
                }
                if other!=id&&source=="self"&&matches!(detail,Event::Agreement{..}){event.as_object_mut().unwrap().remove("location");}
                if let Some(peer)=peer.filter(|p|*p!=id){
                    interactions.insert(peer.to_owned(),(at,event.clone()));
                }
                event
            }else{
                let mut event=json!({"type":e["code"],"actor":other,"location":e["place"]});
                if e["qty"]!=0{
                    event["item"]=e["resource"].clone();
                    event["itemQuantity"]=quantity(e["resource"].as_str().unwrap(),e["qty"].as_i64().unwrap().into());
                }
                if let Some(start)=e["heat"][0].as_i64(){
                    event["started"]=json!({"day":start/c.day,"minuteOfDay":start%c.day});
                    event["duration"]=e["heat"][1].clone();
                }
                event
            };
            let mut record=json!({});
            if contact{record["contact"]=json!(true);}
            if matches!(event["type"].as_str(),Some("trade"|"negotiate")){
                let medium=|k:&str|c.items[event[k].as_str().unwrap()].medium;
                if medium("item")!=medium("wanted"){
                    record["currency"]=event[if medium("item"){"item"}else{"wanted"}].clone();
                }
            }
            if let Some(terms)=e.get("terms"){
                for key in ["reference","until","priorGive","priorWant"]{
                    if let Some(value)=terms.get(key){record[key]=value.clone();}
                }
            }
            record["event"]=event;
            rows.push(at.row(c,"event",source,record));
        }
        for f in &r.people{
            if !f.time.fresh(&c.parameters,self.minute){continue;}
            let person=self.actors.name(f.key);
            let at=Stamp{minute:f.time.minute,sequence:f.value.sequence};
            let mut row=json!({"person":person,"place":c.geo.name(f.value.data)});
            if let Some((when,event))=interactions.remove(person){
                row["interaction"]=event;
                row["interactionAt"]=when.time(c);
            }
            rows.push(at.row(c,"encounter","firsthand",row));
        }
        rows.sort_unstable_by_key(|r|r["at"]["sequence"].as_u64());
        json!({"observerId":id,"records":rows})
    }
}

#[cfg(test)]
mod privacy;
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
