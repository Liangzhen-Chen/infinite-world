use crate::{data::County, game::Game, ledger::{Leg,Source,Refusal,DENIED,INVALID}, view::Selection};
use serde::Serialize;
use serde_json::{json, Value};

#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Offer{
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
pub struct Quote<'a>{
    pub seq:u64,
    pub reason:Option<&'static str>,pub cannot:Option<&'static str>,
    pub id:&'a str,pub place:&'a str,pub mine:bool,pub reply:bool,
    pub give:&'a str,pub want:&'a str,pub qty:i64,pub want_qty:i64,
    pub thread:Option<&'a str>,pub start:i64,pub replied:Option<(i64,i64)>,pub previous:Option<(i64,i64)>,
    pub expires:i64,pub hear:i64,pub busy:bool,pub answerable:bool,
}
impl Offer{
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
    fn conversing_elsewhere(&self,id:&str,peer:&str)->bool{
        self.offers.values().any(|o|o.expires>self.minute&&o.party.as_deref().is_some_and(|to|
            (o.maker==id&&to!=peer)||(to==id&&o.maker!=peer)))
    }
    // 等待不占手。还价人与挂单人都必须当面、清醒且空闲，菜单和提交共用这一判断。
    fn face(&self,id:&str,peer:&str)->Result<(),Refusal>{
        let me=&self.actors[id];
        let other=&self.actors[peer];
        if id==peer||me.site!=other.site{return Err("why_not_same_place");}
        if me.busy(){return Err("E-ACT-BUSY");}
        if me.lost||other.lost{return Err("why_maker_unable");}
        if other.busy(){return Err("why_maker_busy");}
        Ok(())
    }

    fn can_answer(&self,id:&str,peer:&str)->bool{
        !self.offers.values().any(|o|o.expires>self.minute&&o.maker==id&&o.party.is_some())
            && !self.conversing_elsewhere(id,peer)&&!self.conversing_elsewhere(peer,id)
    }
    pub fn quotes<'a>(&'a self,id:&str,site:&str)->Vec<Quote<'a>>{
        self.offers.values().filter(|o|o.visible(id,site,self.minute)).map(|o|{
            let busy=self.actors[&o.maker].busy();
            Quote{reason:busy.then_some("why_maker_busy"),cannot:None,seq:o.seq,id:&o.id,place:&o.place,mine:o.maker==id,reply:o.party.is_some(),give:&o.give,want:&o.want,
                qty:o.qty,want_qty:o.want_qty,thread:o.thread.as_deref(),start:o.thread.as_ref().and_then(|key|self.offers.get(key)).filter(|r|r.maker==id).map_or(o.start,|r|r.start),
                replied:o.replied,previous:o.previous,
                expires:o.expires,hear:o.hear,busy,answerable:self.face(id,&o.maker).is_ok()&&self.can_answer(id,&o.maker)}
        }).collect()
    }

    // 两腿都按交割后的容积核算。允许先挂出暂时收不下的单，界面和居民应单都看同一份拒因。
    fn side(&self,c:&County,who:&str,key:&str,qty:i64,take:&str,n:i64,maker:bool)->Result<(),Refusal>{
        let missing=if maker{"why_maker_not_enough"}else{"why_not_enough"};
        let lot=self.ledger.goods.get(who).and_then(|r|r.get(key)).ok_or(missing)?;
        if lot.place.is_some(){return Err(if maker{"why_maker_put_down"}else{"why_already_put_down"});}
        if lot.qty<qty.into(){return Err(missing);}
        if self.handover(c,who,key,qty).is_err(){
            return Err(if maker{"why_maker_vessel_not_empty"}else{"why_vessel_not_empty"});
        }
        if c.products.needs_vessel(take){
            let need=if maker{"why_maker_no_container"}else{"why_no_container"};
            let capacity=self.ledger.room(c,who,take,None).map_err(|_|need)?;
            if capacity<n.into(){return Err(need);}
            if capacity-qty as i128*crate::ledger::Ledger::capacity(c,lot,take).map_err(|_|need)?<n.into(){
                return Err(if maker{"why_maker_container_given_away"}else{"why_container_given_away"});
            }
        }
        Ok(())
    }

    pub fn visible_terms<'a>(&'a self,c:&County,id:&str,site:&str)->Vec<Quote<'a>>{
        let mut quotes=self.quotes(id,site);
        for q in &mut quotes{
            let o=&self.offers[q.id];
            if !q.busy{
                q.reason=self.side(c,&o.maker,&o.from,o.qty,&o.want,o.want_qty,true).err();
                q.busy=q.reason.is_some();
            }
            if !q.mine&&!q.busy{
                q.cannot=self.face(id,&o.maker).and_then(|_|self.payment(id,q.want,q.want_qty).ok_or("why_not_enough")
                    .and_then(|k|self.side(c,id,&k,q.want_qty,q.give,q.qty,false))).err();
            }
        }
        quotes
    }

    pub fn handover(&self,c:&County,owner:&str,key:&str,amount:i64)->Result<(),Refusal>{
        let lot=self.ledger.goods.get(owner).and_then(|r|r.get(key)).ok_or("why_not_enough")?;
        if amount<=0||lot.qty<i128::from(amount){return Err("why_not_enough");}
        if !lot.spendable{return Err("why_set_aside");}
        if lot.place.is_some(){return Err("why_already_put_down");}
        if !lot.loose{return Err("why_held_piece");}
        if !c.items.get(&lot.resource).is_some_and(|r|r.trade){return Err(DENIED);}
        if !self.ledger.contents(c,owner,key,amount.into())?.is_empty(){return Err("why_vessel_not_empty");}
        Ok(())
    }
    pub fn payment(&self,id:&str,good:&str,amount:i64)->Option<String>{
        self.ledger.held(id).find(|(_,l)|l.place.is_none()&&l.spendable&&l.loose&&l.resource==good&&l.qty>=i128::from(amount)).map(|(k,_)|k.clone())
    }

    pub fn expire(&mut self){
        self.offers.retain(|_,o|o.expires>self.minute);
    }

    pub fn withdraw(&mut self,id:&str) {
        self.expire();
        self.offers.retain(|_,o|o.maker!=id&&o.party.as_deref()!=Some(id));
    }

    pub fn trade(&mut self,c:&County,id:&str,op:&str,s:&Selection)->Result<Value,Refusal>{
        self.expire();
        let now=self.minute;
        let actor=&self.actors[id];
        if actor.busy()&&matches!(op,"offer.counter"|"offer.accept"){return Err("E-ACT-BUSY");}
        if actor.away() {return Err("E-ACT-CAPACITY");}
        let site=actor.site.clone();
        let old=s.targets.get("offer").and_then(|key|self.offers.get(key)).cloned();
        let add=|minutes:i64|now.checked_add(minutes).filter(|v|*v>now && *v<1i64<<53).ok_or(INVALID);
        let mut party=None;
        let mut thread=None;
        let mut hear=now;
        let mut start=now;
        let mut replied=None;
        let (want,expires)=match op {
            "offer.post"=>(s.targets["want"].clone(),add(s.numbers["minutes"])?),
            "offer.cancel"|"offer.renew"=>{
                let o=old.filter(|o|o.maker==id).ok_or(DENIED)?;
                if op=="offer.cancel"{
                    self.offers.remove(&o.id);
                }else{
                    if o.party.is_some(){return Err("why_word_not_renewable");}
                    if o.place!=site{return Err("why_not_same_place");}
                    if !self.ledger.goods.get(id).and_then(|m|m.get(&o.from)).is_some_and(|lot|lot.resource==o.give){return Err("why_not_enough");}
                    self.handover(c,id,&o.from,o.qty)?;
                    let expiry=add(s.numbers["minutes"])?;
                    if expiry<=o.expires{return Err(INVALID);}
                    self.offers.get_mut(&o.id).unwrap().expires=expiry;
                }
                return Ok(json!({}));
            }
            "offer.accept"|"offer.counter"=>{
                let o=old.as_ref().filter(|o|o.visible(id,&site,now) && o.maker!=id).ok_or(DENIED)?;
                self.face(id,&o.maker)?;
                let root=o.thread.clone().unwrap_or_else(||o.id.clone());
                if op=="offer.accept"{
                    let pay=self.payment(id,&o.want,o.want_qty).ok_or("why_not_enough")?;
                    self.side(c,id,&pay,o.want_qty,&o.give,o.qty,false)?;
                    self.side(c,&o.maker,&o.from,o.qty,&o.want,o.want_qty,true)?;
                    let legs=[
                        Leg{from:Source::Lot(o.maker.clone(),o.from.clone()),resource:o.give.clone(),qty:o.qty.into(),to:Some((id.into(),None))},
                        Leg{from:Source::Lot(id.into(),pay),resource:o.want.clone(),qty:o.want_qty.into(),to:Some((o.maker.clone(),None))},
                    ];
                    self.ledger.post(c,&legs)?;
                    self.offers.remove(&o.id);
                    self.metrics.accept+=1;
                    self.exchange_news(c,id,&o.maker);
                    for who in [id,o.maker.as_str()] {
                        let recall=&mut self.actors.get_mut(who).unwrap().recall;
                        recall.haggle.clear();
                        recall.stall.clear();
                        if recall.job.is_some_and(|j|j.seq==o.seq){recall.job=None;}
                        let payment=c.items[&o.give].medium;
                        if payment!=c.items[&o.want].medium{
                            let (item,pieces,currency,amount)=if payment{(&o.want,o.want_qty,&o.give,o.qty)}else{(&o.give,o.qty,&o.want,o.want_qty)};
                            recall.deals.push(crate::memory::Deal{site:c.geo.by_name[&site],minute:now,sold:(who==o.maker)!=payment,
                                item:item.clone(),pieces,currency:currency.clone(),amount});
                        }
                        self.wake(who,now+1);
                    }
                    return Ok(json!({"qty":o.qty,"wantQty":o.want_qty}));
                }
                if !self.can_answer(id,&o.maker){return Err(DENIED);}
                start=if o.party.is_none(){now}else{o.start};
                replied=Some((o.qty,o.want_qty));
                party=Some(o.maker.clone());
                thread=Some(root);
                hear=add(c.parameters.turn)?;
                (o.give.clone(),add(2*c.parameters.turn)?)
            }
            _=>return Err(INVALID)
        };
        let (holder,key)=s.lot.as_ref().filter(|(holder,_)|holder==id).ok_or(DENIED)?;
        let lot=self.ledger.goods.get(holder).and_then(|row|row.get(key)).ok_or(DENIED)?;
        let qty=s.numbers["qty"];
        let want_qty=s.numbers["wantQty"];
        self.handover(c,holder,key,qty)?;
        if want_qty<1 || lot.resource==want || !c.items.get(&want).is_some_and(|i|i.trade){return Err(DENIED);}
        if old.as_ref().is_some_and(|o|o.want!=lot.resource){return Err(DENIED);}
        if let Some(o)=old.as_ref().filter(|o|o.party.as_deref()==Some(id)){self.offers.remove(&o.id);}
        self.offer_seq+=1;
        let tag=format!("offer_{}",self.offer_seq);
        let offer=Offer{seq:self.offer_seq,id:tag.clone(),place:site.clone(),maker:id.into(),from:key.clone(),give:lot.resource.clone(),qty,
            want,want_qty,party:party.clone(),thread,hear,start,replied,previous:old.as_ref().and_then(|o|o.replied),expires};
        if let Some(previous)=&old{
            if previous.party.is_none(){
                self.actors.get_mut(id).unwrap().recall.haggle.push(crate::memory::Bargain{
                    site:c.geo.by_name[&site],offered:previous.give.clone(),wanted:previous.want.clone(),
                    qty:previous.qty,cost:previous.want_qty,minute:now});
            }
        }
        self.offers.insert(tag,offer);
        if party.is_some(){self.metrics.counter+=1;}else{self.metrics.post+=1;}
        let hearers=if let Some(party)=party {vec![party]}else{
            self.occupants[&site].iter().filter(|who|who.as_str()!=id).cloned().collect()
        };
        for who in hearers {self.wake(&who,hear.max(now+1));}
        Ok(json!({}))
    }
}
