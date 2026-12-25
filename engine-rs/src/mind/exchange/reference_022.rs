// 退场：Item #234 K5 合入并完成南京同机整体 A/B 验收后，由专门清理单移除。
//! Baseline 7e68cef full-scan reference; retire after the approved A/B comparison.
use super::*;
impl Belief<'_>{
    pub(super) fn reference_sell(&self,talk:Option<(bool,i64)>)->Option<Plan>{
        let v=&self.view;
        // 应卖只接求物单，交割可行性由交易投影核完整组批次。
        if !v.lots.iter().any(|(k,l)|self.sale_lot(k,l)&&
            l.good.is_some_and(|g|!self.products.medium[g.0])){return None;}
        let mut answer=None;
        let mut offers=Vec::new();
        let mut coin=None;
        let mut stock=Vec::new();
        for o in v.offers.iter().filter(|o|!o.mine&&!o.busy&&!o.goods.wants_money&&match talk{
            None=>!o.reply,
            // 未还过价的公开易物单已在首次应卖时核过，不参与现金还价。
            Some((heard,_))=>o.reply==heard&&(o.reply||o.goods.gives_money)&&self.can_reply(o),
        }){
            // 按完整候选集取最小计价货币，只为本人有可交割货批的候选分配排序空间。
            if o.goods.gives_money&&coin.is_none_or(|g|o.goods.give<g){coin=Some(o.goods.give);}
            if self.recall.job().is_some_and(|j|j.want!=o.goods.want&&self.job_uses(o.goods.want)){continue;}
            let batch=if let Some((_,lot))=stock.iter().find(|(g,_)|*g==o.goods.want){*lot}else{
                let lot=v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&self.sale_lot(k,l))
                    .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)));
                stock.push((o.goods.want,lot));
                lot
            };
            if batch.is_none(){continue;}
            // 先确认本人有可交批次，再核付款腿；完整候选集的 coin 已在最前更新。
            if o.reference_cannot().is_some()&&(talk.is_none()||!o.goods.gives_money){continue;}
            if let Some((key,lot))=batch.filter(|(_,l)|o.reference_cannot().is_none()||l.qty>=o.want_qty.into()){
                if o.goods.gives_money&&!self.can_sell_amount(o.goods.want,o.want_qty.into()){continue;}
                offers.push((o,key,lot.qty>=o.want_qty.into()));
            }
        }
        streaming_022::reference_coin(coin);
        offers.sort_unstable_by(|(a,..),(b,..)|{streaming_022::old_comparison();b.reply.cmp(&a.reply).then_with(||self.worth(coin,Order::seen(self,a),a.want_qty,Order::seen(self,b),b.want_qty))});
        let mut last=None;
        for (o,key,single) in offers{
            let qty=o.want_qty as i128;
            let order=Order::seen(self,o);
            let delta=[(order.want,-qty)];
            if !o.goods.gives_money{
                if o.reference_cannot().is_none()&&self.may_sell(order,&delta,0){return self.selection(o,None);}
                continue;
            }
            let terms=(o.goods,qty);
            let price=match last{
                Some((pair,value)) if pair==terms=>value,
                _=>{
                    let value=self.reserve(o.want,o.give,qty);
                    last=Some((terms,value));
                    value
                }
            };
            let Some((reserve,opening,floor))=price else{continue;};
            let Some((_,pressure))=talk else{
                if o.qty as i128>=reserve&&o.reference_cannot().is_none(){return self.selection(o,None);}
                continue;
            };
            let ask=opening-(opening-floor)*self.concede(o,pressure) as i128/UNIT as i128;
            let last=o.replied.map(|(goods,cost)|ceil(cost as i128*qty,goods.into()));
            let price=last.map_or(ask,|n|ask.min(n));
            let moved=last.is_none_or(|n|price<n);
            let they_moved=o.previous.is_none_or(|(coins,goods)|o.qty as i128*goods as i128>coins as i128*qty);
            if o.qty as i128>=price || (!moved||!they_moved)&&o.qty as i128>=floor{
                if o.reply&&o.reference_cannot().is_none(){return self.selection(o,None);}
                continue;
            }
            if moved && o.answerable && single && answer.is_none(){answer=self.selection(o,Some((key,qty,price)));}
        }
        answer
    }
    pub(super) fn reference_buy(&self,needs:&[(usize,i64)],heard:bool)->Option<Plan>{
        let v=&self.view;
        if !self.has_money()||needs.is_empty()&&self.recall.market!=Some(self.location){return None;}
        let mut answer=None;
        let mut asks=v.offers.iter().filter(|o|!o.mine&&!o.busy&&o.goods.wants_money&&!o.goods.gives_money).peekable();
        asks.peek()?;
        // 同一次看单共用一次估料。成交后会重建投影，重新核对库存。
        let materials=if self.recall.market==Some(self.location){self.materials()}else{vec![]};
        let resale=self.resale();
        if needs.is_empty()&&materials.is_empty()&&self.recall.wants.is_empty()&&self.kin().iter().all(|k|k.wants.is_empty())&&!resale{
            return None;
        }
        // 一次决策中同一货对的预算、缺口与参考价相同。最终比价仍按每张单的实际件数走。
        let mut budgets:Vec<(crate::trade::GoodsPair,Vec<Terms>)>=Vec::new();
        let mut offers=Vec::new();
        let mut payment=None;
        for o in asks{
            if !matches!(payment,Some((coin,_,_)) if coin==o.goods.want){
                let mut total=0;
                let batch=v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&self.sale_lot(k,l))
                    .inspect(|(_,l)|total+=l.qty).max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)));
                payment=Some((o.goods.want,batch,total));
            }
            let (_,batch,wallet)=payment.unwrap();
            let Some((key,lot))=batch else{continue;};
            let budget=budgets.iter().position(|(pair,_)|*pair==o.goods).unwrap_or_else(||{
                budgets.push((o.goods,self.buy_terms(needs,o,wallet,&materials)));
                budgets.len()-1
            });
            let stocking=resale&&self.restocks(o.goods.give,o.goods.want);
            if !budgets[budget].1.is_empty()||stocking{offers.push((o,key,lot,budget,wallet,stocking));}
        }
        // 只排序实际能补本人或同户缺口的卖单。仍先比较公开单，再按单价和原序号。
        offers.sort_unstable_by(|(a,..),(b,..)|{streaming_022::old_comparison();a.reply.cmp(&b.reply).then((a.want_qty as i128*b.qty as i128).cmp(&(b.want_qty as i128*a.qty as i128))).then(a.seq.cmp(&b.seq))});
        for (o,key,lot,budget,wallet,stocking) in offers{
            if stocking&&self.resells(o,wallet)&&streaming_022::reference_payment(o).is_none(){return self.selection(o,None);}
            let terms=&budgets[budget].1;
            let g=o.qty as i128;
            let Some(t)=terms.iter().copied().reduce(|b,t|{
                if t.willing(g,t.severity)*b.qty>b.willing(g,b.severity)*t.qty{t}else{b}
            }) else{continue;};
            let x=o.want_qty as i128;
            if !o.reply&&streaming_022::reference_payment(o).is_none()&&x*t.qty<=t.willing(g,t.severity)*g{return self.selection(o,None);}
            if o.reply!=heard||!self.can_reply(o){continue;}
            let offer=t.willing(g,self.concede(o,t.severity))*g/t.qty;
            let limit=t.willing(g,UNIT)*g/t.qty;
            let last=o.replied.map(|(coins,goods)|coins as i128*g/goods as i128);
            let price=last.map_or(offer,|p|offer.max(p));
            let moved=last.is_none_or(|p|price>p);
            let they_moved=o.previous.is_none_or(|(goods,cost)|x*(goods as i128)<(cost as i128)*g);
            if price>=x||(!moved||!they_moved)&&limit>=x{
                if o.reply&&streaming_022::reference_payment(o).is_none(){return self.selection(o,None);}
                continue;
            }
            if moved&&o.answerable&&price>=1&&price<=lot.qty&&answer.is_none(){answer=self.selection(o,Some((key,price,g)));}
        }
        answer
    }
    pub(super) fn reference_work_order(&self)->Option<(Plan,Order)>{
        if self.recall.job().is_none()&&self.craft().is_empty(){return None;}
        let v=&self.view;
        let orders=self.recall.job().into_iter().chain(v.offers.iter().filter(|o|
            self.recall.job().is_none()&&!o.mine&&!o.reply&&!o.busy&&self.products.made[o.goods.want.0])
            .map(|o|Order::seen(self,o)));
        let mut coin=None;
        let jobs:Vec<_>=orders.filter_map(|o|{
            let (step,dt)=self.work_step(o)?;
            if o.expires-v.minute<=dt{return None;}
            if self.products.medium[o.give.0]&&coin.is_none_or(|g|o.give<g){coin=Some(o.give);}
            Some((step,o,dt))
        }).collect();
        streaming_022::reference_coin(coin);
        jobs.into_iter().min_by(|(_,a,x),(_,b,y)|{streaming_022::old_comparison();self.worth(coin,*a,*x,*b,*y)}).map(|(step,o,_)|(step,o))
    }
}
