use super::{Belief,Plan,Selection,Need,UNIT,ratio};
use crate::{trade::Quote,memory::Order};

fn ceil(x:i128,y:i128)->i128{(x+y-1)/y}
pub(super) fn bid_total(wallet:i128,qty:i128,need:i128,reference:Option<i128>,severity:i64)->i128{
    let cap=wallet.min(ceil(wallet*qty,need));
    let low=cap.min(reference.unwrap_or(1)).max(1);
    let high=cap.max(wallet.min(reference.unwrap_or(cap)));
    low+ceil((high-low)*severity.clamp(0,UNIT) as i128,UNIT.into())
}

impl Belief<'_>{
    pub(super) fn daily(&self,index:usize)->i64{
        let others=self.kin.iter().map(|r|r.daily[index]);
        self.view.body.needs[index].awake+others.sum::<i64>()
    }

    pub(super) fn buffer(&self,index:usize,piece:i64)->i128{
        let daily=self.daily(index);
        let days=self.recall.buffer.expect("resident sellBuffer");
        ceil(ratio(daily,days,UNIT).into(),piece.into()).max(1)
    }

    pub(super) fn owned(&self,resource:&str)->i128{
        let Some(&good)=self.products.id.get(resource) else{return 0};
        self.pantry.binary_search_by_key(&good,|p|p.0).map_or(0,|k|self.pantry[k].1)
    }

    pub(super) fn has_money(&self)->bool{
        self.view.lots.iter().any(|(_,l)|l.place.is_none()&&l.loose&&self.items.get(&l.resource).is_some_and(|it|it.medium))
    }

    pub(super) fn missing_goods(&self,intent:&mut super::work::Intent){
        let v=&self.view;
        let Some((key,pay))=v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.loose&&self.items.get(&l.resource).is_some_and(|it|it.medium))
            .max_by_key(|(_,l)|l.qty) else{return;};
        for &(g,_) in self.recall.wants.iter().chain(self.kin.iter().flat_map(|k|&k.wants)){
            let name=self.products.name(g);
            let count=self.wants(g);
            let qty=count-self.owned(name)-self.sought(g);
            if qty<=0||intent.listings.iter().any(|(_,s)|s.targets["want"]==name){continue;}
            let days=ceil(self.recall.buffer.unwrap().into(),UNIT.into());
            let severity=(qty*UNIT as i128/count) as i64;
            let price=bid_total(pay.qty,qty,qty.max(days),self.prior(name,&pay.resource,qty,false),severity);
            let mut s=Selection::default();
            s.lot=Some((v.id.into(),(*key).clone()));
            s.targets.insert("want".into(),name.into());
            s.numbers.insert("qty".into(),price as i64);
            s.numbers.insert("wantQty".into(),qty as i64);
            intent.list(s,false);
        }
    }

    pub(super) fn ask_listings(&self,intent:&mut super::work::Intent){
        let v=&self.view;
        for (key,l) in &v.lots{
            if !l.loose||l.place.is_some()||l.owner!=v.id{continue;}
            let Some(deal)=self.recall.deals.iter().rev().find(|d|d.site==self.location&&d.item==l.resource&&d.sold
                &&v.minute-d.minute<=self.parameters.history) else{continue;};
            if l.qty<deal.pieces.into()||self.surplus(&l.resource)<deal.pieces.into(){continue;}
            let mut s=Selection::default();
            s.lot=Some((v.id.into(),(*key).clone()));
            s.targets.insert("want".into(),deal.currency.clone());
            s.numbers.insert("qty".into(),deal.pieces);
            s.numbers.insert("wantQty".into(),deal.amount);
            intent.listings.push((false,s));
        }
    }

    fn wallet(&self,coin:&str)->i128{
        let v=&self.view;
        let local=v.lots.iter().filter(|(_,l)|l.owner==v.id&&l.resource==coin).map(|(_,l)|l.qty);
        let stored=v.recalled.iter().flat_map(|(_,o)|&o.stored)
            .filter(|l|l.spendable&&l.resource==coin).map(|l|l.balance);
        local.chain(stored).sum()
    }

    fn reference(&self,good:&str,coin:&str)->Option<(i128,i128)>{
        self.recall.deals.iter().rev().find(|d|d.item==good&&d.currency==coin)
            .map(|d|(d.amount as i128,d.pieces as i128)).or_else(||
                self.view.offers.iter().filter(|o|!o.mine&&!o.reply&&o.give==good&&o.want==coin)
                    .map(|o|(o.want_qty as i128,o.qty as i128))
                    .min_by(|(a,b),(x,y)|(a*y).cmp(&(b*x))))
    }

    pub(super) fn worth(&self,coin:Option<crate::index::Good>,a:Order,x:i64,b:Order,y:i64)->std::cmp::Ordering{
        use std::cmp::Ordering;
        let value=|o:Order|{
            let currency=coin?;
            if o.give==currency{return Some((o.qty as i128,1i128));}
            let (p,q)=self.reference(self.products.name(o.give),self.products.name(currency))?;
            Some((p*o.qty as i128,q))
        };
        match (value(a),value(b)){
            (Some((p,q)),Some((m,n)))=>(m*q*x as i128).cmp(&(p*n*y as i128)),
            (Some(_),None)=>Ordering::Less,
            (None,Some(_))=>Ordering::Greater,
            (None,None)=>a.give.cmp(&b.give).then((b.qty as i128*x as i128).cmp(&(a.qty as i128*y as i128))),
        }.then(a.seq.cmp(&b.seq))
    }

    fn material_cost(&self,name:&str,coin:&str,qty:i128)->i128{
        self.recipes.values().filter_map(|r|{
            let out=r.outputs.iter().find(|p|p.resource==name)?;
            let mut batch=0;
            for group in &r.inputs{
                let mut least=None;
                for input in group.iter().filter(|i|i.consumed){
                    for item in &input.items{
                        let Some(&g)=self.products.physical.get(item) else{continue};
                        if let Some((price,pieces))=self.reference(self.products.name(g),coin){
                            let cost=ceil(price*input.qty as i128,pieces);
                            least=Some(cost.min(least.unwrap_or(cost)));
                        }
                    }
                }
                batch+=least.unwrap_or(0);
            }
            Some(ceil(batch*qty,out.qty.into()))
        }).min().unwrap_or(0)
    }

    pub(super) fn deadly(&self,n:&Need)->bool{
        n.lethal.is_some()||n.overflow.as_ref().and_then(|k|self.view.body.needs.iter().find(|x|&x.id==k))
            .is_some_and(|x|self.deadly(x))
    }

    fn allowance(&self,index:usize,name:&str,qty:i128,coin:&str,wallet:i128)->i128{
        let b=&self.view.body;
        if self.deadly(&b.needs[index]){return wallet;}
        let own=self.products.id[name];
        let mut basket=vec![(own,qty)];
        for (i,n) in b.needs.iter().enumerate().filter(|(_,n)|self.deadly(n)){
            let Some(m)=self.memories.iter().filter(|m|m.need==i&&m.seen.fresh(self.parameters,self.view.minute))
                .min_by_key(|m|m.site) else{continue};
            let g=self.products.id[&m.resource];
            if self.trips.iter().any(|t|t.products.contains(&m.resource.as_str()))||
                self.view.here.iter().any(|x|x.available>0&&x.row.product==m.resource){continue;}
            let Some(&unit)=self.items[&m.resource].supply[&b.species].get(&n.id) else{continue};
            let piece=ratio(unit,UNIT,n.reserve);
            if piece<=0{continue;}
            let need=self.buffer(i,piece);
            match basket.iter_mut().find(|(k,_)|*k==g){
                Some((_,q))=>*q=need.max(*q),
                None=>basket.push((g,need)),
            }
        }
        let prices:Option<Vec<_>>=basket.iter().map(|(g,_)|self.reference(self.products.name(*g),coin)).collect();
        let scale=prices.as_ref().map_or(1,|p|p.iter().map(|r|r.1).product::<i128>());
        let weight=|i:usize|{
            let (g,count)=basket[i];
            count*prices.as_ref().map_or_else(||self.items[self.products.name(g)].mass as i128,|p|p[i].0*(scale/p[i].1))
        };
        let sum=(0..basket.len()).map(weight).sum::<i128>();
        ceil(wallet*weight(0),sum).max(1)
    }

    fn buy_back(&self,name:&str,coin:&str,qty:i128)->Option<i128>{
        let wallet=self.wallet(coin);
        if wallet==0{
            return (self.recall.deals.iter().any(|d|d.currency==coin)||
                self.view.offers.iter().any(|o|!o.mine&&!o.reply&&o.want==coin&&!self.items[o.give].medium)).then_some(1);
        }
        let b=&self.view.body;
        let highest=b.needs.iter().enumerate().filter_map(|(i,n)|{
            let piece=ratio(*self.items[name].supply[&b.species].get(&n.id)?,UNIT,n.reserve);
            if piece<=0{return None;}
            let count=self.buffer(i,piece);
            let purse=self.allowance(i,name,count,coin,wallet);
            Some(bid_total(purse,qty,count.max(qty),None,UNIT))
        }).max();
        Some(highest.unwrap_or_else(||{
            let count=self.owned(name).max(ceil(self.recall.buffer.unwrap().into(),UNIT.into()));
            bid_total(wallet,qty,count.max(qty),None,UNIT)
        }))
    }

    // 一口价守保留价。当面还价另计开口和底价。
    fn reserve(&self,name:&str,coin:&str,qty:i128)->Option<(i128,i128,i128)>{
        let seen=self.prior(name,coin,qty,true);
        let material=self.material_cost(name,coin,qty);
        let price=seen.or_else(||self.buy_back(name,coin,qty))?.max(material);
        let floor=if seen.is_some(){price}else{material.max(1)};
        let open=self.recall.deals.iter().rev().find(|d|d.sold&&d.item==name&&d.currency==coin)
            .map_or(price,|d|ceil(d.amount as i128*qty,d.pieces.into())).max(floor);
        Some((price,open,floor))
    }

    pub(super) fn ask(&self,name:&str,coin:&str,qty:i128)->Option<i128>{
        self.reserve(name,coin,qty).map(|r|r.0)
    }

    pub(super) fn prior(&self,good:&str,coin:&str,qty:i128,seller:bool)->Option<i128>{
        if !seller{return self.reference(good,coin).map(|(p,q)|ceil(p*qty,q));}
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
        // evaluate 已经先处理本人未到期的还价。等待期间不会走到任何应单分支。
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
        let mut offers:Vec<_>=v.offers.iter().filter(|o|!self.items[o.want].medium&&self.can_reply(o)).collect();
        let coin=offers.iter().filter(|o|self.items[o.give].medium).map(|o|self.products.id[o.give]).min();
        // 先按原全集选计价货币，再排除身上没有可交付数量的单，余下仍按原比较器稳定排序。
        offers.retain(|o|v.lots.iter().any(|(_,l)|l.owner==v.id&&l.place.is_none()&&l.resource==o.want&&l.loose&&l.qty>=o.want_qty as i128));
        offers.sort_by(|a,b|b.reply.cmp(&a.reply).then_with(||self.worth(coin,Order::seen(self,a),a.want_qty,Order::seen(self,b),b.want_qty)));
        for o in offers{
            let qty=o.want_qty as i128;
            let Some((key,_))=v.lots.iter().find(|(_,l)|l.owner==v.id&&l.place.is_none()&&l.resource==o.want&&l.loose&&l.qty>=qty) else{continue;};
            let order=Order::seen(self,o);
            let delta=[(order.want,-qty)];
            if !self.items[o.give].medium{
                if o.cannot.is_none()&&self.may_sell(order,&delta,0){return Some(self.selection(o,None));}
                continue;
            }
            if !self.keeps(order.want,&delta){continue;}
            let Some((reserve,opening,floor))=self.reserve(o.want,o.give,qty) else{continue;};
            if !o.reply{
                if o.qty as i128>=reserve&&o.cannot.is_none(){return Some(self.selection(o,None));}
                if self.recall.market!=Some(self.location){continue;}
            }
            let wallet=self.wallet(o.give);
            let pressure=if wallet>0{0}else{v.body.needs.iter().filter(|n|n.feel.is_some_and(|s|s<=n.severity)).map(|n|n.severity).max().unwrap_or(0)};
            let ask=opening-(opening-floor)*self.concede(o,pressure) as i128/UNIT as i128;
            let last=o.replied.map(|(goods,cost)|ceil(cost as i128*qty,goods.into()));
            let price=last.map_or(ask,|n|ask.min(n));
            let moved=last.is_none_or(|n|price<n);
            let they_moved=o.previous.is_none_or(|(coins,goods)|o.qty as i128*goods as i128>coins as i128*qty);
            if o.cannot.is_none()&&(o.qty as i128>=price || (!moved||!they_moved)&&o.qty as i128>=floor){return Some(self.selection(o,None));}
            if moved && o.answerable && answer.is_none(){answer=Some(self.selection(o,Some((key,qty,price))));}
        }
        answer
    }

    fn purchase(&self,index:usize,name:&str,coin:&str,wallet:i128)->Option<(i128,i128,i128)>{
        let b=&self.view.body;
        let n=&b.needs[index];
        let piece=ratio(*self.items[name].supply[&b.species].get(&n.id)?,UNIT,n.reserve);
        if piece<=0{return None;}
        let count=self.buffer(index,piece);
        let purse=self.allowance(index,name,count,coin,wallet);
        let room=count-self.owned(name)-self.sought(self.products.id[name]);
        let qty=ceil(n.severity.into(),piece.into()).max((count/purse).min(room));
        Some((qty,purse,count))
    }

    pub(super) fn bid(&self,index:usize,n:&Need)->Option<Plan>{
        let v=&self.view;
        let mut answer=None;
        let mut offers:Vec<_>=v.offers.iter().filter(|o|self.items[o.want].medium&&self.can_reply(o)).collect();
        offers.sort_by(|a,b|b.reply.cmp(&a.reply).then((a.want_qty as i128*b.qty as i128).cmp(&(b.want_qty as i128*a.qty as i128))).then(a.seq.cmp(&b.seq)));
        for o in offers{
            let Some((key,lot))=v.lots.iter().filter(|(_,l)|l.owner==v.id && l.place.is_none() && l.loose && l.resource==o.want)
                .max_by_key(|(_,l)|l.qty) else{continue;};
            let Some((q,purse,count))=self.purchase(index,o.give,o.want,lot.qty) else{continue;};
            let prior=self.prior(o.give,o.want,q,false);
            let g=o.qty as i128;
            let low=bid_total(purse,q,count,prior,0);
            let high=bid_total(purse,q,count,prior,UNIT).max(if g<=q{prior.unwrap_or(0)}else{0});
            let offer=(low+ceil((high-low)*self.concede(o,n.severity) as i128,UNIT.into()))*g/q;
            let limit=high*g/q;
            let last=o.replied.map(|(coins,goods)|coins as i128*g/goods as i128);
            let price=last.map_or(offer,|p|offer.max(p));
            let moved=last.is_none_or(|p|price>p);
            let they_moved=o.previous.is_none_or(|(goods,cost)|(o.want_qty as i128)*(goods as i128)<(cost as i128)*g);
            if o.cannot.is_none()&&(price>=o.want_qty.into()||(!moved||!they_moved)&&limit>=o.want_qty.into())&&lot.qty>=o.want_qty.into(){
                return Some(self.selection(o,None));
            }
            if moved&&o.answerable&&price>=1&&price<=lot.qty&&answer.is_none(){answer=Some(self.selection(o,Some((key,price,g))));}
        }
        if answer.is_some(){return answer;}
        let goal=self.memories.iter().filter(|m|m.need==index&&m.seen.fresh(self.parameters,v.minute)).min_by_key(|m|m.site)?;
        let good=&goal.resource;
        if !self.items[good].trade{return None;}
        let (key,pay)=v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.owner==v.id&&l.loose&&self.items.get(&l.resource).is_some_and(|r|r.medium))
            .max_by_key(|(_,l)|l.qty)?;
        let (qty,purse,count)=self.purchase(index,good,&pay.resource,pay.qty)?;
        let price=bid_total(purse,qty,count,self.prior(good,&pay.resource,qty,false),n.severity);
        let mut s=Selection::default();
        s.lot=Some((v.id.into(),(*key).clone()));
        s.targets.insert("want".into(),good.clone());
        s.numbers.insert("qty".into(),price as i64);
        s.numbers.insert("wantQty".into(),qty as i64);

        Some(Plan::Negotiate("offer.post",s))
    }
}
