//! 挂单跟随账本实际扣除的来源批。只有过账成功后才改挂单。
use super::*;
use crate::game::{Event,Use};

pub(crate) struct Move {
    owner:String,key:String,resource:String,purpose:String,place:Option<String>,
}

impl Game {
    fn has_listing_from(&self,owner:&str,key:&str)->bool{
        owner.seek(self.actors()).is_some_and(|who|self.book().owns(who.i())&&
            self.posted(who.i()).any(|o|o.from==key))
    }

    pub(crate) fn listed_debits(&self,legs:&[Leg])->Vec<Leg>{
        legs.iter().filter(|leg|matches!(&leg.from,Source::Lot(owner,key) if self.has_listing_from(owner,key))).cloned().collect()
    }

    // 同人拿放时，只有散货会合批或重编批号，目的批与账本同以用途、品种和存放处确定。
    pub(crate) fn listed_moves(&self,legs:&[Leg])->Vec<Move>{
        legs.iter().filter_map(|leg|{
            let (Source::Lot(owner,key),Some((to,place)))=(&leg.from,&leg.to) else{return None};
            if owner!=to||!self.has_listing_from(owner,key){return None;}
            let lot=self.ledger().lot(owner,key).filter(|l|l.loose)?;
            Some(Move{owner:owner.clone(),key:key.clone(),resource:lot.resource.clone(),purpose:lot.purpose.clone(),place:place.clone()})
        }).collect()
    }

    pub(crate) fn rebind_moves(&mut self,moves:Vec<Move>){
        for m in moves{
            let site=self.actors()[&m.owner].site();
            let to=self.ledger().within(&m.owner,site).find(|(_,l)|l.loose&&l.purpose==m.purpose&&
                l.resource==m.resource&&l.place==m.place).map(|(key,_)|key.clone());
            if let Some(to)=to{self.rebind_listing(&m.owner,&m.key,&to);}
        }
    }

    pub(crate) fn rebind_listing(&mut self,owner:&str,old:&str,to:&str){
        if old==to||self.ledger().lot(owner,old).is_some()||!self.has_listing_from(owner,old){return;}
        let keys=self.posted(self.actors().id(owner)).filter(|o|o.from==old).map(|o|o.id.clone()).collect::<Vec<_>>();
        for key in keys{self.apply_listing(Change(Edit::Rebind{key:&key,from:to}));}
    }

    pub(crate) fn settle_listings(&mut self,c:&County,legs:&[Leg],sale:Option<&str>,transfer:Use){
        for leg in legs{
            let Source::Lot(owner,key)=&leg.from else{continue};
            if !self.has_listing_from(owner,key){continue;}
            let cause=match &leg.to{
                None=>Use::UsedUp,
                Some((to,_)) if to==owner=>continue,
                Some(_) if sale.is_some()=>Use::SoldOut,
                Some(_)=>transfer,
            };
            self.close_missing(c,owner,key,cause,sale);
        }
    }

    pub(crate) fn close_missing(&mut self,c:&County,owner:&str,key:&str,cause:Use,sale:Option<&str>){
        if self.ledger().lot(owner,key).is_some()||!self.has_listing_from(owner,key){return;}
        let mut orders=self.posted(self.actors().id(owner)).filter(|o|o.from==key)
            .map(|o|o.id.clone()).collect::<BTreeSet<_>>();
        let replies=self.talks(owner).filter(|o|o.thread.as_ref().is_some_and(|k|orders.contains(k)))
            .map(|o|o.id.clone()).collect::<Vec<_>>();
        orders.extend(replies);
        for key in orders{
            // 成交的那一单由交易写者收掉，并单独记两腿成交事实。
            if sale==Some(key.as_str()){continue;}
            let o=self.offers()[&key].clone();
            self.apply_listing(Change(Edit::Remove{key:&key,pause:false}));
            self.metrics.cancelled+=1;
            if o.expires<=self.minute{continue;}
            let (item,n)=if o.maker==owner{(&o.give,o.qty)}else{(&o.want,o.want_qty)};
            if o.maker==owner||o.hear<=self.minute{
                self.remember_for(c,owner,Event::Goods(cause,item.clone(),n.into()),Some(&key));
            }
            if let Some(peer)=o.party.as_deref().map(|to|if to==owner{o.maker.as_str()}else{to}){
                if (o.maker==peer||o.hear<=self.minute)&&self.actors().nearby(self.actors().id(peer))
                    .is_some_and(|a|a.visible_at(&o.place)){
                    self.remember_for(c,peer,Event::Goods(Use::ReplyUnavailable,item.clone(),n.into()),Some(&key));
                }
            }
        }
    }

    // 收到还价的是原单发布者时，单件只能用原单绑定的这一件，不能从同类品中另挑。
    fn backing<'a>(&'a self,id:&str,thread:Option<&str>)->Option<&'a Offer>{
        self.offers().get(thread?).filter(|o|o.maker==id)
    }

    pub(crate) fn counter_lot(&self,id:&str,thread:Option<&str>,key:&str)->bool{
        self.backing(id,thread).is_none_or(|o|o.from==key||
            self.ledger().lot(id,&o.from).is_some_and(|l|l.loose&&l.spendable&&l.place.is_none()))
    }

    pub(super) fn bound_payment<'a>(&'a self,c:&County,id:&str,thread:Option<&str>,good:&str,n:i64)
        ->Option<Result<Payment<'a>,Refusal>>{
        let o=self.backing(id,thread)?;
        let missing=Some(Err("why_not_enough"));
        let Some(lot)=self.ledger().lot(id,&o.from) else{return missing};
        if lot.resource!=good||!payment_eligible(id,lot){return missing;}
        if lot.loose{return None;}
        Some(self.give_lot(c,id,&o.from,lot,n).map(|_|Payment::One(PaymentPiece{key:&o.from,lot,qty:n})))
    }
}
