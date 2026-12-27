//! 私下议价只对原来挂出的那一件生效。
use super::*;

impl Game {
    // 没有议价链的公开单仍走原交割。私单失去原单后不能当成新的公开单。
    fn backing(&self,thread:Option<&str>)->Result<Option<&Offer>,Refusal>{
        thread.map(|key|self.offers().get(key).filter(|o|o.thread.is_none()&&o.expires>self.minute)
            .ok_or("why_original_offer_gone")).transpose()
    }

    pub(crate) fn own_original(&self,id:&str,thread:Option<&str>)->Option<&Offer>{
        self.backing(thread).ok().flatten().filter(|o|o.maker==id&&o.instance.is_some())
    }

    // 挂出时记下的是成交条款。散货仍按货种和数量支付，不跟踪移动后的批号。
    pub(crate) fn counter_lot(&self,id:&str,thread:Option<&str>,key:&str)->bool{
        self.backing(thread).is_ok_and(|root|root.is_none_or(|o|o.maker!=id||o.instance.is_none()||o.from==key))
    }

    fn original_piece<'a>(&'a self,o:&'a Offer,maker:bool)->Result<Option<PaymentPiece<'a>>,Refusal>{
        let Some(instance)=&o.instance else{return Ok(None)};
        let lot=self.ledger().lot(&o.maker,&o.from)
            .filter(|l|l.resource==o.give&&l.instance.as_ref()==Some(instance))
            .ok_or(if maker{"why_maker_not_enough"}else{"why_not_enough"})?;
        Ok(Some(PaymentPiece{key:&o.from,lot,qty:o.qty}))
    }

    pub(super) fn counter_piece(&self,c:&County,offer:&Offer)->Result<(),Refusal>{
        if offer.thread.is_none(){
            if let Some(piece)=self.original_piece(offer,true)?{self.check_piece(c,&offer.maker,&piece,true)?;}
        }
        Ok(())
    }

    // 对方出价买原件时，原件是收话人的付款腿。反向再还价时，它是报价人的交货腿。
    pub(super) fn check_reply(&self,c:&County,id:&str,offer:&Offer)->Result<(),Refusal>{
        let Some(root)=self.backing(offer.thread.as_deref())? else{return Ok(())};
        if offer.maker==id{return Ok(());}
        if root.maker==id{
            self.bound_payment(c,id,offer.thread.as_deref(),offer.want_qty)?;
        }else{
            if root.maker!=offer.maker{return Err(DENIED);}
            if let Some(piece)=self.original_piece(root,true)?{
                if offer.from!=piece.key{return Err(DENIED);}
                self.check_piece(c,&root.maker,&piece,true)?;
            }
        }
        Ok(())
    }

    pub(super) fn bound_payment<'a>(&'a self,c:&County,id:&str,thread:Option<&str>,n:i64)
        ->Result<Option<Payment<'a>>,Refusal>{
        let Some(root)=self.backing(thread)?.filter(|o|o.maker==id) else{return Ok(None)};
        let Some(mut p)=self.original_piece(root,false)? else{return Ok(None)};
        if !payment_eligible(id,p.lot){return Err("why_not_enough");}
        p.qty=n;
        self.give_lot(c,id,p.key,p.lot,n)?;
        Ok(Some(Payment::One(p)))
    }
}
