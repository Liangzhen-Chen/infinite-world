use super::{Belief,Plan,Selection,Need,UNIT,ratio};
use crate::trade::Quote;

fn ceil(x:i128,y:i128)->i128{(x+y-1)/y}
pub(super) fn bid_total(wallet:i128,qty:i128,need:i128,reference:Option<i128>,severity:i64)->i128{
    let cap=wallet.min(ceil(wallet*qty,need));
    let low=cap.min(reference.unwrap_or(1)).max(1);
    let high=cap.max(wallet.min(reference.unwrap_or(cap)));
    low+ceil((high-low)*severity.clamp(0,UNIT) as i128,UNIT.into())
}

impl Belief<'_>{
    pub(super) fn daily(&self,index:usize)->i64{
        let others=self.recall.kin.iter().filter(|r|r.seen.fresh(self.parameters,self.view.minute)).map(|r|r.daily[index]);
        self.view.body.needs[index].awake+others.sum::<i64>()
    }

    pub(super) fn buffer(&self,index:usize,piece:i64)->i128{
        let daily=self.daily(index);
        let days=self.recall.buffer.expect("resident sellBuffer");
        ceil(ratio(daily,days,UNIT).into(),piece.into()).max(1)
    }

    pub(super) fn owned(&self,resource:&str)->i128{
        let v=&self.view;
        let here=v.lots.iter().filter(|(_,l)|l.resource==resource).map(|(_,l)|l.qty).sum::<i128>();
        here+v.recalled.iter().flat_map(|(_,r)|&r.stored).filter(|l|l.resource==resource).map(|l|l.balance).sum::<i128>()
    }

    fn spare(&self,resource:&str,qty:i128)->bool{
        let v=&self.view;
        let species=&v.body.species;
        let item=&self.items[resource];
        for (i,n) in v.body.needs.iter().enumerate(){
            let Some(&s)=item.supply[species].get(&n.id) else{continue};
            let piece=ratio(s,UNIT,n.reserve);
            if piece<=0 || self.daily(i)==0{continue;}
            let contribution=|key:&str,count:i128|self.items.get(key).and_then(|x|x.supply[species].get(&n.id)).map_or(0,|&u|ratio(u,UNIT,n.reserve) as i128*count);
            let now=v.lots.iter().map(|(_,l)|contribution(&l.resource,l.qty)).sum::<i128>();
            let seen=v.recalled.iter().flat_map(|(_,r)|&r.stored).map(|l|contribution(&l.resource,l.balance)).sum::<i128>();
            if now+seen-qty*(piece as i128)<(self.buffer(i,piece)*piece as i128){return false;}
        }
        true
    }

    pub(super) fn prior(&self,good:&str,coin:&str,qty:i128,seller:bool)->Option<i128>{
        let v=&self.view;
        let mut units=0i128;
        let mut money=0i128;
        let mut last=None;
        for d in &self.recall.deals{
            if d.sold!=seller || d.item!=good || d.currency!=coin || v.minute-d.minute>self.parameters.history.min(self.parameters.stability){continue;}
            units+=d.pieces as i128;
            money+=d.amount as i128;
            last=Some(d.minute);
        }
        let mine=last.map(|t|{
            let age=if seller{(v.minute-t)/self.day}else{0};
            ceil(qty*money,units*(1+age) as i128)
        });
        v.offers.iter().filter(|o|!o.mine && !o.reply && o.give==good && o.want==coin)
            .map(|o|ceil(o.want_qty as i128*qty,o.qty.into())).chain(mine).min()
    }

    fn concede(&self,o:&Quote<'_>,pressure:i64)->i64{
        let v=&self.view;
        let (_,close)=self.parameters.market.hours(v.minute,self.day);
        let horizon=v.body.alarm(self.day,false,true).map(|t|v.minute+t).into_iter().chain(close).min();
        let start=if o.thread.is_none(){v.minute}else{o.start};
        let time=horizon.map_or(0,|t|if t<=v.minute{UNIT}else{ratio(v.minute-start,UNIT,t-start)});
        pressure.max(time).clamp(0,UNIT)
    }

    fn can_reply(&self,o:&Quote<'_>)->bool{
        let v=&self.view;
        if o.mine||o.busy{return false;}
        if o.reply{return true;}
        !v.offers.iter().any(|other|other.mine&&other.thread==Some(o.id)) &&
        !self.recall.haggle.iter().any(|m|m.site==self.location&&m.offered==o.give&&m.wanted==o.want &&
            v.minute-m.minute<=self.parameters.stability && (o.qty as i128*m.cost as i128)<=m.qty as i128*o.want_qty as i128)
    }

    fn selection(&self,o:&Quote<'_>,reply:Option<(&str,i128,i128)>)->Plan{
        let mut s=Selection::default();
        s.targets.insert("offer".into(),o.id.to_owned());
        if let Some((key,qty,want))=reply{
            s.lot=Some((self.view.id.into(),key.into()));
            s.numbers.insert("qty".into(),qty as i64);
            s.numbers.insert("wantQty".into(),want as i64);
            Plan::Negotiate("offer.counter",s)
        }else{Plan::Negotiate("offer.accept",s)}
    }

    pub(super) fn sell(&self)->Option<Plan>{
        let v=&self.view;
        let mut answer=None;
        for o in v.offers.iter().filter(|o|self.can_reply(o)&&self.items[o.give].medium&&!self.items[o.want].medium){
            let qty=o.want_qty as i128;
            let Some((key,_))=v.lots.iter().find(|(_,l)|l.owner==v.id&&l.place.is_none()&&l.resource==o.want&&l.loose&&l.qty>=qty) else{continue;};
            if !self.spare(&o.want,qty)||self.surplus(&o.want)<qty||self.feeling(o.want){continue;}
            let known=self.prior(&o.want,&o.give,qty,true);
            let wallet=self.owned(&o.give);
            if wallet==0 && known.is_none() && !self.recall.deals.iter().any(|d|d.currency==o.give){continue;}
            let supply=&self.items[o.want].supply[&v.body.species];
            let pieces=v.body.needs.iter().enumerate().filter_map(|(i,n)|{
                let relief=ratio(*supply.get(&n.id)?,UNIT,n.reserve);
                (relief>0).then(||self.buffer(i,relief))
            }).min().unwrap_or_else(||self.owned(&o.want).max(ceil(self.recall.buffer.unwrap().into(),UNIT.into())));
            let opening=known.unwrap_or_else(||bid_total(wallet.max(1),qty,pieces.max(qty),None,UNIT));
            let floor=known.unwrap_or(1);
            let pressure=if wallet>0{0}else{v.body.needs.iter().filter(|n|n.feel.is_some_and(|s|s<=n.severity)).map(|n|n.severity).max().unwrap_or(0)};
            let ask=opening-(opening-floor)*self.concede(o,pressure) as i128/UNIT as i128;
            let last=o.replied.map(|(goods,cost)|ceil(cost as i128*qty,goods.into()));
            let price=last.map_or(ask,|n|ask.min(n));
            let moved=last.is_none_or(|n|price<n);
            if o.qty as i128>=price || !moved && o.qty as i128>=floor{return Some(self.selection(o,None));}
            if moved && o.answerable && answer.is_none(){answer=Some(self.selection(o,Some((key,qty,price))));}
        }
        answer
    }

    pub(super) fn bid(&self,index:usize,n:&Need)->Option<Plan>{
        let v=&self.view;
        let mut answer=None;
        for o in v.offers.iter().filter(|o|self.can_reply(o)&&self.items[o.want].medium){
            let item=&self.items[o.give];
            let Some((qty,_,_))=self.portion(n,item,o.qty.into()) else{continue};
            let Some((key,lot))=v.lots.iter().filter(|(_,l)|l.owner==v.id && l.place.is_none() && l.loose && l.resource==o.want)
                .max_by_key(|(_,l)|l.qty) else{continue;};
            let q=qty as i128;
            let piece=ratio(item.supply[&v.body.species][&n.id],UNIT,n.reserve);
            let count=self.buffer(index,piece);
            let prior=self.prior(&o.give,&o.want,q,false);
            let offer=bid_total(lot.qty,q,count,prior,self.concede(o,n.severity));
            let limit=bid_total(lot.qty,q,count,prior,UNIT);
            let last=o.replied.map(|(coins,goods)|coins as i128*q/goods as i128);
            let price=last.map_or(offer,|p|offer.max(p));
            let moved=last.is_none_or(|p|price>p);
            if q==o.qty as i128&&(price>=o.want_qty.into()||!moved&&limit>=o.want_qty.into())&&lot.qty>=o.want_qty.into(){
                return Some(self.selection(o,None));
            }
            if moved&&o.answerable&&price<=lot.qty&&answer.is_none(){answer=Some(self.selection(o,Some((key,price,q))));}
        }
        if answer.is_some(){return answer;}
        let goal=self.memories.iter().find(|m|m.need==index&&m.seen.fresh(self.parameters,v.minute))?;
        let good=&goal.resource;
        if !self.items[good].trade || v.offers.iter().any(|o|o.mine&&o.want==*good){return None;}
        let (key,pay)=v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.owner==v.id&&l.loose&&self.items.get(&l.resource).is_some_and(|r|r.medium))
            .max_by_key(|(_,l)|l.qty)?;
        let piece=ratio(*self.items[good].supply[&v.body.species].get(&n.id)?,UNIT,n.reserve);
        if piece<=0{return None;}
        let count=self.buffer(index,piece);
        let qty=ceil(n.severity.into(),piece.into()).max((count/pay.qty).min(count-self.owned(good)));
        let price=bid_total(pay.qty,qty,count,self.prior(good,&pay.resource,qty,false),n.severity);
        let mut s=Selection::default();
        s.lot=Some((v.id.into(),(*key).clone()));
        s.targets.insert("want".into(),good.clone());
        s.numbers.insert("qty".into(),price as i64);
        s.numbers.insert("wantQty".into(),qty as i64);
        s.numbers.insert("minutes".into(),self.parameters.expiry);
        Some(Plan::Negotiate("offer.post",s))
    }
}
