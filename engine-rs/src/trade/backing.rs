//! 一张还价单保存双方的承诺。批号只用于快查，成件随实例走。
use super::*;
use crate::ledger::Lot;

#[derive(Clone,Default,Serialize,serde::Deserialize)]
pub(super) enum WantBound{
    #[default]
    Legacy,
    Any,
    Piece{instance:String},
}

impl WantBound{
    pub(super) fn from_give(old:&Offer)->Self{
        match &old.instance{
            Some(instance)=>Self::Piece{instance:instance.clone()},
            None=>Self::Any,
        }
    }

    pub(super) fn valid(&self,qty:i64)->bool{
        !matches!(self,Self::Piece{instance} if instance.is_empty()||qty!=1)
    }
}

impl Game{
    // 在整县用整户查找。分片工作时同户可能有货在别处，只能看随身和脚下。
    fn live_piece<'a>(&'a self,id:&str,good:&str,instance:&str,hint:Option<&'a str>)->Option<PaymentPiece<'a>>{
        let matches=|l:&Lot|l.owner==id&&l.resource==good&&l.instance.as_deref()==Some(instance);
        if let Some(key)=hint{
            if let Some(lot)=self.ledger().lot(id,key).filter(|l|matches(l)){
                return Some(PaymentPiece{key,lot,qty:1});
            }
        }
        let shards=&self.book().shards;
        let (key,lot)=if shards.is_part()||shards.is_confined(){
            let people=self.actors();
            let who=people.id(id);
            let site=people.nearby(who)?.site();
            self.ledger().within(people.name(who),site).find(|(_,l)|matches(l))
        }else{
            self.ledger().held(id).find(|(_,l)|matches(l))
        }?;
        Some(PaymentPiece{key,lot,qty:1})
    }

    pub(super) fn maker_piece<'a>(&'a self,o:&'a Offer)->Result<PaymentPiece<'a>,Refusal>{
        if let Some(instance)=&o.instance{
            return self.live_piece(&o.maker,&o.give,instance,Some(&o.from)).ok_or("why_maker_not_enough");
        }
        let lot=self.ledger().lot(&o.maker,&o.from).filter(|l|l.resource==o.give).ok_or("why_maker_not_enough")?;
        Ok(PaymentPiece{key:&o.from,lot,qty:o.qty})
    }

    // 旧私单只有在原挂单人正是当前付款人时，才能从原单取回付款实例。
    fn wanted_piece<'a>(&'a self,c:&County,id:&str,o:&Offer)->Result<Option<PaymentPiece<'a>>,Refusal>{
        let Some(thread)=&o.thread else{return Ok(None)};
        let (instance,hint)=match &o.want_from{
            WantBound::Any=>return Ok(None),
            WantBound::Piece{instance}=>(instance.as_str(),None),
            WantBound::Legacy=>{
                if !c.items[&o.want].instanced{return Ok(None);}
                let root=self.offers().get(thread).filter(|r|r.thread.is_none()&&r.expires>self.minute
                    &&r.maker==id&&r.give==o.want&&r.qty==o.want_qty)
                    .ok_or("why_original_offer_gone")?;
                (root.instance.as_deref().ok_or("why_original_offer_gone")?,Some(root.from.as_str()))
            }
        };
        self.live_piece(id,&o.want,instance,hint).map(Some).ok_or("why_not_enough")
    }

    pub(crate) fn counter_lot(&self,c:&County,id:&str,o:&Offer,key:&str)->bool{
        let Some(lot)=self.ledger().lot(id,key).filter(|l|l.resource==o.want) else{return false};
        self.wanted_piece(c,id,o).is_ok_and(|bound|bound.is_none_or(|p|lot.instance==p.lot.instance))
    }

    pub(super) fn counter_piece(&self,c:&County,o:&Offer)->Result<(),Refusal>{
        if o.instance.is_some(){
            self.check_piece(c,&o.maker,&self.maker_piece(o)?,true)?;
        }
        Ok(())
    }

    pub(super) fn bound_payment<'a>(&'a self,c:&County,id:&str,o:&Offer)->Result<Option<Payment<'a>>,Refusal>{
        let Some(p)=self.wanted_piece(c,id,o)? else{return Ok(None)};
        if !payment_eligible(id,p.lot){return Err("why_not_enough");}
        self.check_piece(c,id,&p,false)?;
        Ok(Some(Payment::One(p)))
    }

    pub(crate) fn own_quoted_lot<'a>(&'a self,c:&County,id:&str,o:&'a Offer)->Option<(&'a str,&'a Lot,i64)>{
        let p=if o.maker==id{self.maker_piece(o).ok()?}
            else if o.party.as_deref()==Some(id){self.wanted_piece(c,id,o).ok()??}
            else{return None};
        Some((p.key,p.lot,p.qty))
    }
}
