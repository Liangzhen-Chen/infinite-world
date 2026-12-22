use super::{Belief,Plan,Selection,Need,UNIT,ratio};
use crate::{trade::{Listing,Quote,quantity},memory::Order};

fn ceil(x:i128,y:i128)->i128{(x+y-1)/y}

// 只在本轮感知里按支付物和交付物合并最低公开单价，保留同价时第一张单的分子分母。
pub(super) type Prices=std::collections::BTreeMap<(crate::index::Good,crate::index::Good),(i128,i128)>;

pub(super) fn bid_total(wallet:i128,qty:i128,need:i128,reference:Option<i128>,severity:i64)->i128{
    let cap=wallet.min(ceil(wallet*qty,need));
    let low=cap.min(reference.unwrap_or(1)).max(1);
    let high=cap.max(wallet.min(reference.unwrap_or(cap)));
    low+ceil((high-low)*severity.clamp(0,UNIT) as i128,UNIT.into())
}

#[derive(Clone,Copy)]
struct Terms{qty:i128,purse:i128,count:i128,severity:i64,reference:Option<i128>}
impl Terms{
    fn willing(self,g:i128,t:i64)->i128{
        let bid=|s|bid_total(self.purse,self.qty,self.count,self.reference,s);
        if g>self.qty||self.reference.is_none(){return bid(t);}
        let lo=bid(0);
        let hi=bid(UNIT).max(self.reference.unwrap());
        lo+ceil((hi-lo)*t.clamp(0,UNIT) as i128,UNIT.into())
    }
}

impl Belief<'_>{
    pub(super) fn daily(&self,index:usize)->i64{
        self.daily[index]
    }

    pub(super) fn buffer(&self,index:usize,piece:i64)->Option<i128>{
        let daily=self.daily(index);
        let days=self.recall.buffer?;
        Some(ceil(ratio(daily,days,UNIT).into(),piece.into()).max(1))
    }

    pub(super) fn owned(&self,resource:&str)->i128{
        let Some(&good)=self.products.id.get(resource) else{return 0};
        self.stock(good)
    }

    pub(super) fn stock(&self,good:crate::index::Good)->i128{
        self.pantry.binary_search_by_key(&good,|p|p.0).map_or(0,|k|self.pantry[k].1)
    }

    pub(super) fn has_money(&self)->bool{
        self.payer
    }

    pub(super) fn known_item(&self,i:usize)->Option<&str>{
        let v=&self.view;
        let m=self.memories.iter().filter(|m|m.need==i&&m.seen.fresh(self.parameters,v.minute)).min_by_key(|m|m.site);
        let other=self.trips.iter().take_while(|t|m.is_none_or(|r|t.site<r.site))
            .find_map(|t|self.known_at(t,i));
        other.or_else(||m.map(|r|r.resource.as_str()))
    }

    pub(super) fn free_at_source(&self,name:&str)->bool{
        self.free.contains(&self.products.id[name])||
            self.view.here.iter().any(|x|x.available>0&&x.row.product==name)
    }

    // 同户代买只用本人听到的自报。按对方实际缺口向上取整，再折回本人单位。
    pub(super) fn shopping(&self,mut needs:Vec<(usize,i64)>)->Vec<(usize,i64)>{
        let b=&self.view.body;
        if self.has_money()||self.recall.market==Some(self.location){
            for k in self.kin.iter().filter(|k|!k.medium){
                for (i,course) in k.courses.iter().enumerate().filter(|(_,n)|n.felt){
                    let n=&b.needs[i];
                    let peer=self.products.supply.get(&k.species).and_then(|rows|rows.get(i)).filter(|(id,_)|*id==n.id);
                    let piece=|g:crate::index::Good|{
                        let unit=peer.map_or_else(||self.items[self.products.name(g)].supply[&k.species].get(&n.id).copied().unwrap_or(0),
                            |(_,units)|units[g.0]);
                        if unit==0{0}else{ratio(unit,UNIT,course.reserve)}
                    };
                    if self.pantry.iter().any(|&(g,q)|q>0&&piece(g)>0){continue;}
                    let Some(name)=self.known_item(i) else{continue};
                    let each=piece(self.products.id[name]);
                    let unit=self.nutrition_at(i,name);
                    let mine=if unit==0{0}else{ratio(unit,UNIT,n.reserve)};
                    if each<=0||mine<=0{continue;}
                    let extra=super::ceiling(course.severity.into(),each)*mine;
                    if let Some((_,s))=needs.iter_mut().find(|(idx,_)|*idx==i){*s+=extra;}
                    else{
                        let own=if n.severity>=n.feel.unwrap_or(0){n.severity}else{0};
                        needs.push((i,own+extra));
                    }
                }
            }
        }
        needs.retain(|&(i,_)|self.known_item(i).is_none_or(|name|!self.free_at_source(name)));
        needs
    }

    // 只出随身可交的余量。实物还要扣掉同户承诺，保留在手工单及下一批生产所需。
    fn bid_funds(&self,want:&str,intent:&super::work::Intent,materials:&[(crate::index::Good,i128)])->Option<(&str,&str,i128)>{
        let v=&self.view;
        let cash=self.has_money();
        if !cash&&self.recall.market!=Some(self.location){return None;}
        v.lots.iter().filter_map(|(key,l)|{
            let g=l.good?;
            if !self.sale_lot(key,l)||l.resource==want||self.products.medium[g.0]!=cash{return None;}
            let mut balance=l.qty;
            if !cash{
                if !self.items[&l.resource].trade||self.feeling(&l.resource)||self.job_uses(g)||materials.iter().any(|(k,_)|*k==g){return None;}
                if intent.listings.iter().any(|(_,s)|s.want!=want&&v.lots.iter().any(|(k,a)|**k==s.from&&a.good==Some(g))){return None;}
                let held=self.kin.iter().flat_map(|r|&r.asks).filter(|(k,_)|*k==g).map(|(_,q)|*q as i128).sum::<i128>();
                balance=balance.min(self.ready_to_sell(g)-held);
            }
            (balance>0).then_some((key.as_str(),l.resource.as_str(),balance,l.qty))
        }).max_by(|a,b|a.3.cmp(&b.3).then(b.0.cmp(a.0))).map(|(key,name,n,_)|(key,name,n))
    }

    pub(super) fn missing_goods(&self,intent:&mut super::work::Intent,materials:&[(crate::index::Good,i128)]){
        let mut missing:Vec<_>=self.recall.wants.iter().chain(self.kin.iter().flat_map(|k|&k.wants)).map(|&(g,_)|g)
            .chain(materials.iter().map(|&(g,_)|g)).collect();
        missing.sort_unstable();
        missing.dedup();
        for g in missing{
            let name=self.products.name(g);
            // 非当场必需的换装和生火集中在集期询价，闭集不反复占用家人手里的口粮钱。
            if !self.should_bid(g){continue;}
            let count=self.wants(g)+materials.iter().filter(|(k,_)|*k==g).map(|(_,q)|*q).sum::<i128>();
            let qty=count-self.stock(g)-self.sought(g);
            if qty<=0||intent.listings.iter().any(|(_,s)|s.want==name){continue;}
            let Some(days)=self.recall.buffer.map(|n|ceil(n.into(),UNIT.into()))else{return};
            let severity=(qty*UNIT as i128/count) as i64;
            let Some((key,pay,balance))=self.bid_funds(name,intent,materials) else{continue;};
            let price=bid_total(balance,qty,qty.max(days),self.prior(name,pay,qty,false),severity);
            if let (Some(price),Some(qty))=(quantity(price),quantity(qty)){
                intent.list(Listing::new(key,name,price,qty),false);
            }
        }
    }

    pub(super) fn ask_listings(&self,intent:&mut super::work::Intent,materials:&[(crate::index::Good,i128)]){
        if self.recall.deals.is_empty(){return;}
        let v=&self.view;
        for (key,l) in &v.lots{
            if !self.sale_lot(key,l)||intent.listings.iter().any(|(_,s)|s.from==**key||v.lots.iter().any(|(k,a)|**k==s.from&&a.resource==l.resource)){continue;}
            let Some(deal)=self.recall.deals.iter().rev().find(|d|d.site==self.location&&d.item==l.resource&&self.recent(d)) else{continue;};
            let good=self.products.id[&l.resource];
            if self.job_uses(good)||materials.iter().any(|(g,_)|*g==good){continue;}
            let committed=self.kin.iter().flat_map(|k|&k.asks).filter(|(g,_)|*g==good).map(|(_,q)|*q as i128).sum::<i128>();
            if l.qty<deal.pieces.into()||self.ready_to_sell(good)-committed<deal.pieces.into(){continue;}
            intent.listings.push((false,Listing::new(key,&deal.currency,deal.pieces,deal.amount)));
        }
    }

    fn wallet(&self,coin:&str)->i128{
        let v=&self.view;
        let local=v.lots.iter().filter(|(_,l)|l.owner==v.id&&l.resource==coin).map(|(_,l)|l.qty);
        let stored=v.recalled.iter().flat_map(|(_,o)|&o.stored)
            .filter(|l|l.spendable&&l.resource==coin).map(|l|l.balance);
        local.chain(stored).sum()
    }

    fn recent(&self,d:&crate::memory::Deal)->bool{
        let age=self.view.minute-d.minute;
        age<self.parameters.history&&age<=self.parameters.stability
    }

    fn public_price(&self,good:&str,coin:&str)->Option<(i128,i128)>{
        if self.view.offers.is_empty(){return None;}
        self.prices.get_or_init(||{
            let mut prices=Prices::new();
            for o in self.view.offers.iter().filter(|o|!o.mine&&!o.reply&&!o.busy){
                let (p,q)=(o.want_qty as i128,o.qty as i128);
                let old=prices.entry((o.goods.give,o.goods.want)).or_insert((p,q));
                if p*old.1<q*old.0{*old=(p,q);}
            }
            prices
        }).get(&(*self.products.id.get(good)?,*self.products.id.get(coin)?)).copied()
    }

    fn reference(&self,good:&str,coin:&str)->Option<(i128,i128)>{
        if !self.items[coin].medium{return self.public_price(good,coin);}
        self.recall.deals.iter().rev().find(|d|d.item==good&&d.currency==coin&&self.recent(d))
            .map(|d|(d.amount as i128,d.pieces as i128)).or_else(||self.public_price(good,coin))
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
        if !self.products.made[self.products.id[name].0]{return 0;}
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
        if self.deadly(&b.needs[index])||!self.items[coin].medium{return wallet;}
        let own=self.products.id[name];
        let mut basket=vec![(own,qty)];
        for (i,n) in b.needs.iter().enumerate().filter(|(_,n)|self.deadly(n)){
            let Some(resource)=self.known_item(i) else{continue};
            let g=self.products.id[resource];
            if self.free_at_source(resource){continue;}
            let Some(&unit)=self.items[resource].supply[&b.species].get(&n.id) else{continue};
            let piece=ratio(unit,UNIT,n.reserve);
            if piece<=0{continue;}
            let Some(need)=self.buffer(i,piece)else{return 0};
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
            return (self.recall.currencies.contains(&self.products.id[coin])||
                self.recall.deals.iter().any(|d|d.currency==coin&&self.recent(d))||
                self.view.offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.want==coin&&!o.goods.gives_money)).then_some(1);
        }
        let b=&self.view.body;
        let highest=b.needs.iter().enumerate().filter_map(|(i,n)|{
            let piece=ratio(*self.items[name].supply[&b.species].get(&n.id)?,UNIT,n.reserve);
            if piece<=0{return None;}
            let count=self.buffer(i,piece)?;
            let purse=self.allowance(i,name,count,coin,wallet);
            Some(bid_total(purse,qty,count.max(qty),None,UNIT))
        }).max();
        highest.or_else(||{
            let count=self.owned(name).max(ceil(self.recall.buffer?.into(),UNIT.into()));
            Some(bid_total(wallet,qty,count.max(qty),None,UNIT))
        })
    }

    // 一口价守保留价。当面还价另计开口和底价。
    fn reserve(&self,name:&str,coin:&str,qty:i128)->Option<(i128,i128,i128)>{
        let seen=self.prior(name,coin,qty,true);
        let material=self.material_cost(name,coin,qty);
        let price=seen.or_else(||self.buy_back(name,coin,qty))?.max(material);
        let floor=if seen.is_some(){price}else{material.max(1)};
        let open=self.recall.deals.iter().rev().find(|d|d.sold&&d.item==name&&d.currency==coin&&self.recent(d))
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
            if d.sold!=seller || d.item!=good || d.currency!=coin || !self.recent(d){continue;}
            units+=d.pieces as i128;
            money+=d.amount as i128;
            last=Some(d.minute);
        }
        let mine=last.map(|t|{
            let age=if seller{(v.minute-t)/self.day}else{0};
            ceil(qty*money,units*(1+age) as i128)
        });
        // 对正数量先取最低单价再整笔向上取整，与每单取整后取最低值相同。
        self.public_price(good,coin).map(|(p,q)|ceil(p*qty,q)).into_iter().chain(mine).min()
    }

    fn concede(&self,o:&Quote<'_>,pressure:i64)->i64{
        let v=&self.view;
        let (_,close)=self.hours;
        let horizon=self.next_need().map(|t|v.minute+t).into_iter().chain(close).min();
        let start=o.start;
        let time=horizon.map_or(0,|t|if t<=v.minute{UNIT}else{ratio(v.minute-start,UNIT,t-start)});
        pressure.max(time).clamp(0,UNIT)
    }

    fn can_reply(&self,o:&Quote<'_>)->bool{
        let v=&self.view;
        if o.mine||o.busy{return false;}
        if o.reply||o.paused{return true;}
        // evaluate 已经先处理本人未到期的还价。等待期间不会走到任何应单分支。
        !self.recall.haggle.iter().any(|m|m.site==self.location&&m.offered==o.give&&m.wanted==o.want &&
            v.minute-m.minute<=self.parameters.stability && (o.qty as i128*m.cost as i128)<=m.qty as i128*o.want_qty as i128)
    }

    fn selection(&self,o:&Quote<'_>,reply:Option<(&str,i128,i128)>)->Option<Plan>{
        let mut s=Selection::default();
        s.targets.insert("offer".into(),o.id.to_owned());
        if let Some((key,qty,want))=reply{
            s.lot=Some((self.view.id.into(),key.into()));
            s.numbers.insert("qty".into(),quantity(qty)?);
            s.numbers.insert("wantQty".into(),quantity(want)?);
            Some(Plan::Negotiate("offer.counter",s))
        }else{Some(Plan::Negotiate("offer.accept",s))}
    }

    pub(super) fn sell(&self,talk:Option<(bool,i64)>)->Option<Plan>{
        let v=&self.view;
        // 应卖只接求物单，且必须从本人手上的散货中交割。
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
            // 交割已被本轮投影拒绝的单只可能走货币还价。实物公开单已在首次应卖时核过。
            if o.cannot.is_some()&&(talk.is_none()||!o.goods.gives_money){continue;}
            if self.recall.job.is_some_and(|j|j.want!=o.goods.want&&self.job_uses(o.goods.want)){continue;}
            let batch=if let Some((_,lot))=stock.iter().find(|(g,_)|*g==o.goods.want){*lot}else{
                let lot=v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&self.sale_lot(k,l))
                    .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)));
                stock.push((o.goods.want,lot));
                lot
            };
            let payable=batch.filter(|(_,l)|l.qty>=o.want_qty.into());
            #[cfg(test)]
            assert_eq!(payable.map(|x|x.0),v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&
                self.sale_lot(k,l)&&l.qty>=o.want_qty.into())
                .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka))).map(|x|x.0));
            if let Some((key,_))=payable{
                if o.goods.gives_money&&!self.can_sell_amount(o.goods.want,o.want_qty.into()){continue;}
                offers.push((o,key));
            }
        }
        offers.sort_unstable_by(|(a,_),(b,_)|b.reply.cmp(&a.reply).then_with(||self.worth(coin,Order::seen(self,a),a.want_qty,Order::seen(self,b),b.want_qty)));
        let mut last=None;
        for (o,key) in offers{
            let qty=o.want_qty as i128;
            let order=Order::seen(self,o);
            let delta=[(order.want,-qty)];
            if !o.goods.gives_money{
                if o.cannot.is_none()&&self.may_sell(order,&delta,0){return self.selection(o,None);}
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
            #[cfg(test)]
            assert_eq!(price,self.reserve(o.want,o.give,qty));
            let Some((reserve,opening,floor))=price else{continue;};
            let Some((_,pressure))=talk else{
                if o.qty as i128>=reserve&&o.cannot.is_none(){return self.selection(o,None);}
                continue;
            };
            let ask=opening-(opening-floor)*self.concede(o,pressure) as i128/UNIT as i128;
            let last=o.replied.map(|(goods,cost)|ceil(cost as i128*qty,goods.into()));
            let price=last.map_or(ask,|n|ask.min(n));
            let moved=last.is_none_or(|n|price<n);
            let they_moved=o.previous.is_none_or(|(coins,goods)|o.qty as i128*goods as i128>coins as i128*qty);
            if o.qty as i128>=price || (!moved||!they_moved)&&o.qty as i128>=floor{
                if o.reply&&o.cannot.is_none(){return self.selection(o,None);}
                continue;
            }
            if moved && o.answerable && answer.is_none(){answer=self.selection(o,Some((key,qty,price)));}
        }
        answer
    }

    fn purchase(&self,index:usize,severity:i64,name:&str,coin:&str,wallet:i128)->Option<Terms>{
        let b=&self.view.body;
        let n=&b.needs[index];
        let piece=ratio(*self.items[name].supply[&b.species].get(&n.id)?,UNIT,n.reserve);
        if piece<=0{return None;}
        let count=self.buffer(index,piece)?;
        let purse=self.allowance(index,name,count,coin,wallet);
        let good=self.products.id[name];
        let room=count-self.stock(good)-self.sought(good);
        let qty=ceil(severity.into(),piece.into()).max((count/purse).min(room));
        Some(Terms{qty,purse,count,severity,reference:self.prior(name,coin,qty,false)})
    }

    pub(super) fn bids(&self,needs:&[(usize,i64)],intent:&mut super::work::Intent,materials:&[(crate::index::Good,i128)]){
        if needs.is_empty(){return;}
        let v=&self.view;
        for &(i,severity) in needs{
            let Some(good)=self.known_item(i) else{continue};
            if !self.items[good].trade{continue;}
            let Some((key,pay,balance))=self.bid_funds(good,intent,materials) else{continue;};
            let Some(t)=self.purchase(i,severity,good,pay,balance) else{continue};
            let price=bid_total(t.purse,t.qty,t.count,t.reference,t.severity);
            if self.flow&&!self.has_money(){
                let n=&v.body.needs[i];
                let g=self.products.id[good];
                eprintln!("NEED-BID {}",serde_json::json!([v.minute,v.id,pay,good,n.id,n.severity,
                    n.feel,severity,t.qty,price,t.purse,t.reference,self.stock(g),self.sought(g)]));
            }
            if self.focus{
                let n=&v.body.needs[i];
                let g=self.products.id[good];
                let family:Vec<_>=self.kin.iter().map(|k|{
                    let a=k.courses[i];
                    (a.awake,a.reserve,k.bids.iter().filter(|(id,_)|*id==g).map(|(_,q)|i128::from(*q)).sum::<i128>(),a.severity,a.felt,k.medium,&k.species)
                }).collect();
                let pantry:Vec<_>=self.pantry.iter().map(|&(g,q)|(self.products.name(g),q)).collect();
                eprintln!("BID {}",serde_json::json!({"at":v.minute,"id":v.id,"good":good,"need":n.id,"species":v.body.species,
                    "awake":n.awake,"reserve":n.reserve,"feel":n.feel,"severity":n.severity,"family":family,"pantry":pantry,
                    "days":self.recall.buffer,"stock":self.owned(good),"wallet":balance,"deadly":self.deadly(n),
                    "daily":self.daily(i),"count":t.count,"purse":t.purse,"reference":t.reference,
                    "wanted":severity,"qty":t.qty,"price":price}));
            }
            if let (Some(price),Some(qty))=(quantity(price),quantity(t.qty)){
                intent.list(Listing::new(key,good,price,qty),self.deadly(&v.body.needs[i]));
            }
        }
    }

    fn buy_terms(&self,needs:&[(usize,i64)],o:&Quote<'_>,wallet:i128,materials:&[(crate::index::Good,i128)])->Vec<Terms>{
        let mut terms=Vec::new();
        for &(i,severity) in needs{
            if let Some(t)=self.purchase(i,severity,o.give,o.want,wallet){terms.push(t);}
        }
        if self.recall.market==Some(self.location){
            let good=o.goods.give;
            let count=self.wants(good)+materials.iter().filter(|(k,_)|*k==good).map(|(_,q)|*q).sum::<i128>();
            let qty=count-self.stock(good)-self.sought(good);
            if qty>0{
                let severity=(qty*UNIT as i128/count) as i64;
                let Some(days)=self.recall.buffer else{return terms};
                let count=qty.max(ceil(days.into(),UNIT.into()));
                terms.push(Terms{qty,count,purse:wallet,severity,reference:self.prior(o.give,o.want,qty,false)});
            }
        }
        terms
    }

    pub(super) fn buy(&self,needs:&[(usize,i64)],heard:bool)->Option<Plan>{
        let v=&self.view;
        if !self.has_money()||needs.is_empty()&&self.recall.market!=Some(self.location){return None;}
        let mut answer=None;
        let mut asks=v.offers.iter().filter(|o|!o.mine&&!o.busy&&o.goods.wants_money&&!o.goods.gives_money).peekable();
        asks.peek()?;
        // 同一次看单共用一次估料。成交后会重建投影，重新核对库存。
        let materials=if self.recall.market==Some(self.location){self.materials()}else{vec![]};
        if needs.is_empty()&&materials.is_empty()&&self.recall.wants.is_empty()&&self.kin.iter().all(|k|k.wants.is_empty()){
            return None;
        }
        // 一次决策中同一货对的预算、缺口与参考价相同。最终比价仍按每张单的实际件数走。
        let mut budgets:Vec<(crate::trade::GoodsPair,Vec<Terms>)>=Vec::new();
        let mut offers=Vec::new();
        let mut payment=None;
        for o in asks{
            if !matches!(payment,Some((coin,_)) if coin==o.goods.want){
                payment=Some((o.goods.want,v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&self.sale_lot(k,l))
                    .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)))));
            }
            let Some((key,lot))=payment.unwrap().1 else{continue;};
            let budget=budgets.iter().position(|(pair,_)|*pair==o.goods).unwrap_or_else(||{
                budgets.push((o.goods,self.buy_terms(needs,o,lot.qty,&materials)));
                budgets.len()-1
            });
            if !budgets[budget].1.is_empty(){offers.push((o,key,lot,budget));}
        }
        // 只排序实际能补本人或同户缺口的卖单。仍先比较公开单，再按单价和原序号。
        offers.sort_unstable_by(|(a,..),(b,..)|a.reply.cmp(&b.reply).then((a.want_qty as i128*b.qty as i128).cmp(&(b.want_qty as i128*a.qty as i128))).then(a.seq.cmp(&b.seq)));
        for (o,key,lot,budget) in offers{
            let terms=&budgets[budget].1;
            let g=o.qty as i128;
            let Some(t)=terms.iter().copied().reduce(|b,t|{
                if t.willing(g,t.severity)*b.qty>b.willing(g,b.severity)*t.qty{t}else{b}
            }) else{continue;};
            let x=o.want_qty as i128;
            if !o.reply&&o.cannot.is_none()&&x*t.qty<=t.willing(g,t.severity)*g{return self.selection(o,None);}
            if o.reply!=heard||!self.can_reply(o){continue;}
            let offer=t.willing(g,self.concede(o,t.severity))*g/t.qty;
            let limit=t.willing(g,UNIT)*g/t.qty;
            let last=o.replied.map(|(coins,goods)|coins as i128*g/goods as i128);
            let price=last.map_or(offer,|p|offer.max(p));
            let moved=last.is_none_or(|p|price>p);
            let they_moved=o.previous.is_none_or(|(goods,cost)|x*(goods as i128)<(cost as i128)*g);
            if price>=x||(!moved||!they_moved)&&limit>=x{
                if o.reply&&o.cannot.is_none(){return self.selection(o,None);}
                continue;
            }
            if moved&&o.answerable&&price>=1&&price<=lot.qty&&answer.is_none(){answer=self.selection(o,Some((key,price,g)));}
        }
        answer
    }
}

#[test]
fn seller_does_not_wrap_a_scaled_counteroffer(){
    use crate::{day0::Day0,data::{County,Direction},game::{Game,Action}};
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let sample:serde_json::Value=crate::samples::order();
    let buyer=sample["buyer"].as_str().unwrap();
    let seller=sample["seller"].as_str().unwrap();
    let coin=sample["coin"].as_str().unwrap();
    let max=(1i64<<53)-1;
    let large=i64::MAX/max+1;
    let mut game=Game::new(&c);
    game.resident_start(&c,[buyer.to_owned(),seller.to_owned()].into_iter().collect()).unwrap();
    let (key,lot)=game.local_goods(&c,seller).lots.into_iter().find(|(_,l)|l.place.is_some()&&l.loose&&
        l.qty>i128::from(large*2)&&c.items.get(&l.resource).is_some_and(|i|i.trade&&!i.medium)).unwrap();
    let (owner,key,good)=(lot.owner.clone(),key.clone(),lot.resource.clone());
    for (id,qty) in [(seller,large*2),(buyer,1)]{
        let end=game.minute+c.parameters.stow_minutes;
        game.begin(&c,id,Action::Stow{direction:Direction::Pick,owner:owner.clone(),key:key.clone(),qty,to:None},end).unwrap();
        game.advance(&c,end,Some(id)).unwrap();
    }
    let post=|g:&mut Game,give:&str,want:&str,qty:i64|{
        let mut s=Selection::default();
        s.lot=Some((buyer.into(),g.payment(buyer,give,1).unwrap()));
        s.targets.insert("want".into(),want.into());
        s.numbers.extend([("qty".into(),1),("wantQty".into(),qty),("minutes".into(),c.parameters.expiry)]);
        g.trade(&c,buyer,"offer.post",&s).unwrap();
    };
    post(&mut game,&good,coin,max);
    // 同一现场用实际卖价折算。先越过安全整数，再越过 i64，最后校验边界内还价仍可提交。
    for qty in [2,large,large*2,1]{
        post(&mut game,coin,&good,qty);
        let b=game.projected(&c,seller).unwrap();
        assert_eq!(b.prior(&good,coin,qty.into(),true),Some(i128::from(max)*i128::from(qty)));
        let reply=b.sell(Some((false,0)));
        if qty>1{assert!(reply.is_none());continue;}
        let Some(Plan::Negotiate("offer.counter",s))=reply else{panic!("missing safe counter")};
        assert_eq!(s.numbers["wantQty"],max);
        game.trade(&c,seller,"offer.counter",&s).unwrap();
    }
    game.verify_invariants(&c).unwrap();
}

#[cfg(test)]
mod engine_hardening_013a;
