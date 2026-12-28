use super::{Belief,Plan,Selection,Need,UNIT,ratio};
use crate::{trade::{Listing,Quote,quantity},memory::Order};

fn ceil(x:i128,y:i128)->i128{(x+y-1)/y}

// 只在本轮感知里按支付物和交付物合并最低公开单价，保留同价时第一张单的分子分母。
pub(super) type Prices=Vec<((crate::index::Good,crate::index::Good),Option<(i128,i128)>)>;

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

impl crate::game::Game{
    // 例行层给常设挂单现算价格的入口。与当面决策用同一个保留价和出价函数，只是不看眼前的单，
    // 剩下的依据全是本人记得的成交和本人的身家。target 是想备齐的总数，有它就是求购，没有就是出售。
    pub(crate) fn standing_price(&self,c:&crate::data::County,id:&str,good:&str,coin:&str,qty:i128,target:Option<i128>)->Result<Option<i128>,crate::ledger::Refusal>{
        let recall=super::RecallView::new(&self.actors()[id].recall,None);
        let b=self.believe(c,id,self.local_goods(c,id),recall)?;
        let Some(target)=target else{return Ok(b.ask(good,coin,qty))};
        let wallet=b.wallet(coin);
        let Some(days)=b.recall.buffer.map(|n|ceil(n.into(),UNIT.into())) else{return Ok(None)};
        let severity=(qty*i128::from(UNIT)/target) as i64;
        Ok((wallet>0).then(||bid_total(wallet,qty,qty.max(days),b.prior(good,coin,qty,false),severity)))
    }
}

impl Belief<'_>{
    pub(super) fn daily(&self,index:usize)->i64{
        self.daily_values()[index]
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
        self.pantry().binary_search_by_key(&good,|p|p.0).map_or(0,|k|self.pantry()[k].1)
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
            self.here_has(self.products.id[name])
    }

    // 同户代买只用本人听到的自报。按对方实际缺口向上取整，再折回本人单位。
    pub(super) fn shopping(&self,mut needs:Vec<(usize,i64)>)->Vec<(usize,i64)>{
        let b=&self.view.body;
        if self.has_money()||self.recall.market==Some(self.location){
            for k in self.kin().iter().filter(|k|!k.medium){
                for (i,course) in k.courses.iter().enumerate().filter(|(_,n)|n.felt){
                    let n=&b.needs[i];
                    let peer=self.products.supply.get(&k.species).and_then(|rows|rows.get(i)).filter(|(id,_)|*id==n.id);
                    let piece=|g:crate::index::Good|{
                        let unit=peer.map_or_else(||self.items.at(g.0).supply[&k.species].get(&n.id).copied().unwrap_or(0),
                            |(_,units)|units[g.0]);
                        if unit==0{0}else{ratio(unit,UNIT,course.reserve)}
                    };
                    // 对方吃得到的只有家仓、本人手里和他自己带着的，别的家人兜里的不算。
                    let others=|g:crate::index::Good|self.kin().iter().filter(|o|o.id!=k.id).flat_map(|o|&o.carried)
                        .filter(|r|r.0==g).map(|r|r.1).sum::<i128>();
                    if self.pantry().iter().any(|&(g,q)|q>0&&piece(g)>0&&q>others(g)){continue;}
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
                let held=self.kin().iter().flat_map(|r|&r.asks).filter(|(k,_)|*k==g).map(|(_,q)|*q as i128).sum::<i128>();
                balance=balance.min(self.ready_to_sell(g)-held);
            }
            (balance>0).then_some((key.as_str(),l.resource.as_str(),balance,l.qty))
        }).max_by(|a,b|a.3.cmp(&b.3).then(b.0.cmp(a.0))).map(|(key,name,n,_)|(key,name,n))
    }

    pub(super) fn missing_goods(&self,intent:&mut super::work::Intent,materials:&[(crate::index::Good,i128)]){
        let mut missing:Vec<_>=self.recall.wants.iter().chain(self.kin().iter().flat_map(|k|&k.wants)).map(|&(g,_)|g)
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
        let v=&self.view;
        for (key,l) in &v.lots{
            if !self.sale_lot(key,l)||intent.listings.iter().any(|(_,s)|s.from==**key||v.lots.iter().any(|(k,a)|a.good==l.good&&**k==s.from)){continue;}
            let good=self.products.id[&l.resource];
            if self.products.medium[good.0]||!self.items[&l.resource].trade{continue;}
            if self.job_uses(good)||materials.iter().any(|(g,_)|*g==good){continue;}
            let committed=self.kin().iter().flat_map(|k|&k.asks).filter(|(g,_)|*g==good).map(|(_,q)|*q as i128).sum::<i128>();
            let available=l.qty.min(self.ready_to_sell(good)-committed);
            if available<=0{continue;}
            let deal=self.recall.deals.iter().rev().find(|d|d.site==self.location&&d.item==l.resource&&self.recent(d));
            let terms=deal.map(|d|(d.currency.as_str(),i128::from(d.pieces))).or_else(||{
                let public=||v.offers.iter().filter(|o|!o.mine&&!o.reply&&!o.busy);
                public().find(|o|o.goods.want==good&&o.goods.gives_money).map(|o|(o.give,i128::from(o.want_qty).min(l.qty)))
            });
            let Some((coin,qty))=terms else{continue;};
            let qty=v.offers.iter().find(|o|o.mine&&!o.reply&&!o.busy&&o.goods.give==good&&o.want==coin&&
                i128::from(o.qty)<=available).map_or(qty,|o|i128::from(o.qty));
            // 沿用成交或公开整批的数量。自留量逐分钟变化时不拆出越来越小的新单。
            if available<qty{continue;}
            let Some(qty)=quantity(qty) else{continue;};
            let Some(price)=self.ask(&l.resource,coin,qty.into()).and_then(quantity) else{continue;};
            intent.listings.push((false,Listing::new(key,coin,qty,price)));
        }
    }

    fn wallet(&self,coin:&str)->i128{
        self.goods.lots(self,self.products.id[coin]).wallet
    }

    fn recent(&self,d:&crate::memory::Deal)->bool{
        d.fresh(self.parameters,self.view.minute)
    }

    fn public_price(&self,good:&str,coin:&str)->Option<(i128,i128)>{
        let pair=(*self.products.id.get(good)?,*self.products.id.get(coin)?);
        if let Some(&(_,price))=self.prices.borrow().iter().find(|(key,_)|*key==pair){
            #[cfg(test)]
            streaming_022::price(self,pair,price,false);
            return price;
        }
        let mut best:Option<(usize,i128,i128)>=None;
        for id in self.offer_book.pair_offers(pair.0,pair.1){
            let Ok(i)=self.view.offers.binary_search_by_key(&id.as_str(),|o|o.id) else{continue};
            let o=&self.view.offers[i];
            if o.mine||o.reply||o.busy{continue;}
            let (p,q)=(i128::from(o.want_qty),i128::from(o.qty));
            if let Some((old,n,d))=best{
                #[cfg(test)]
                streaming_022::new_comparison();
                if p*d>n*q{break;}
                if i<old{best=Some((i,p,q));}
            }else{best=Some((i,p,q));}
        }
        let price=best.map(|(_,p,q)|(p,q));
        #[cfg(test)]
        streaming_022::price(self,pair,price,true);
        self.prices.borrow_mut().push((pair,price));
        price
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

    pub(super) fn restocks(&self,give:crate::index::Good,want:crate::index::Good)->bool{self.restock(give,want).is_some()}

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
            count*prices.as_ref().map_or_else(||self.items.at(g.0).mass as i128,|p|p[i].0*(scale/p[i].1))
        };
        let sum=(0..basket.len()).map(weight).sum::<i128>();
        ceil(wallet*weight(0),sum).max(1)
    }

    fn buy_back(&self,name:&str,coin:&str,qty:i128)->Option<i128>{
        let back=self.rebuy(name,coin,qty);
        if self.wallet(coin)>0&&back.is_some(){
            if let Some(glut)=self.glut(name,coin,qty,None){return back.map(|b|b.min(glut));}
        }
        back
    }

    // 按自家钱包估的回购价：卖了这些，日后照现钱买回自留所需要花多少。
    fn rebuy(&self,name:&str,coin:&str,qty:i128)->Option<i128>{
        let wallet=self.wallet(coin);
        if wallet==0{
            return (self.recall.currencies.contains(&self.products.id[coin])||
                self.recall.deals.iter().any(|d|d.currency==coin&&self.recent(d))||
                self.goods.offers(self,self.products.id[coin]).buyer).then_some(1);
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

    // 只对本人历史成交或首次公开买价折算余货，公开卖价不能反复叠乘折扣。
    fn glut(&self,name:&str,coin:&str,qty:i128,seen:Option<i128>)->Option<i128>{
        let b=&self.view.body;
        if !b.needs.iter().any(|n|self.items[name].supply[&b.species].get(&n.id).is_some_and(|&u|u>0)){return None;}
        let surplus=self.surplus(name);
        if surplus<qty||qty<=0{return None;}
        let keep=(self.owned(name)-surplus).max(0);
        let (total,units)=if let Some(price)=seen{(price,1)}else{
            let bid=self.public_price(coin,name).filter(|&(units,coins)|units>0&&coins>0).map(|(units,coins)|(coins,units));
            let (coins,units)=bid.or_else(||self.recall.deals.iter().rev().find(|d|d.item==name&&d.currency==coin&&d.pieces>0&&self.recent(d))
                .map(|d|(d.amount as i128,d.pieces as i128)))?;
            (coins.checked_mul(qty)?,units)
        };
        Some(ceil(total.checked_mul(keep)?,units.checked_mul(keep+surplus)?).max(1))
    }

    // 一口价守保留价。当面还价另计开口和底价。
    fn reserve(&self,name:&str,coin:&str,qty:i128)->Option<(i128,i128,i128)>{
        let mine=self.sale_history(name,coin,qty);
        let market_ask=self.public_price(name,coin).map(|(p,q)|ceil(p*qty,q));
        let seen=market_ask.into_iter().chain(mine).min();
        let material=self.material_cost(name,coin,qty);
        let glut=if mine.is_some()||market_ask.is_none(){self.glut(name,coin,qty,mine)}else{None};
        let price=market_ask.into_iter().chain(glut).chain(mine).min()
            .or_else(||self.buy_back(name,coin,qty))?.max(material).max(1);
        let floor=glut.map_or_else(||if seen.is_some(){price}else{material.max(1)},|g|g.min(price).max(material).max(1));
        let open=self.recall.deals.iter().rev().find(|d|d.sold&&d.item==name&&d.currency==coin&&self.recent(d))
            .map_or(seen.unwrap_or(price),|d|ceil(d.amount as i128*qty,d.pieces.into())).max(floor);
        Some((price,open,floor))
    }

    pub(super) fn ask(&self,name:&str,coin:&str,qty:i128)->Option<i128>{
        self.reserve(name,coin,qty).map(|r|r.0)
    }

    pub(super) fn prior(&self,good:&str,coin:&str,qty:i128,seller:bool)->Option<i128>{
        if !seller{return self.reference(good,coin).map(|(p,q)|ceil(p*qty,q));}
        self.public_price(good,coin).map(|(p,q)|ceil(p*qty,q)).into_iter()
            .chain(self.sale_history(good,coin,qty)).min()
    }

    fn sale_history(&self,good:&str,coin:&str,qty:i128)->Option<i128>{
        let v=&self.view;
        let mut units=0i128;
        let mut money=0i128;
        let mut last=None;
        for d in self.recall.deals{
            if !d.sold || d.item!=good || d.currency!=coin || !self.recent(d){continue;}
            units+=d.pieces as i128;
            money+=d.amount as i128;
            last=Some(d.minute);
        }
        last.map(|t|{
            let age=(v.minute-t)/self.day;
            ceil(qty*money,units*(1+age) as i128)
        })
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
        #[cfg(test)]
        streaming_022::begin_coin();
        let actual=self.sell_stream(talk);
        #[cfg(test)]
        streaming_022::sell(self,talk,&actual);
        actual
    }

    fn sell_stream(&self,talk:Option<(bool,i64)>)->Option<Plan>{
        let v=&self.view;
        // 应卖只接求物单，交割可行性由交易投影核完整组批次。
        if !v.lots.iter().any(|(k,l)|self.sale_lot(k,l)&&
            l.good.is_some_and(|g|!self.products.medium[g.0])){return None;}
        let mut answer=None;
        let eligible=|o:&Quote<'_>|!o.mine&&!o.busy&&!o.goods.wants_money&&match talk{
            None=>!o.reply,
            Some((heard,_))=>o.reply==heard&&(o.reply||o.goods.gives_money)&&self.can_reply(o),
        };
        // Coin includes all eligible visible bids, including goods we cannot deliver.
        let coin=v.offers.iter().filter(|o|eligible(o)&&o.goods.gives_money).map(|o|o.goods.give).min();
        #[cfg(test)]
        {lazy_payment_020::coin(self,coin,talk);streaming_022::actual_coin(coin);}
        let mut stock=std::collections::BTreeMap::new();
        for (key,lot) in v.lots.iter().filter(|(k,l)|self.sale_lot(k,l)){
            let Some(good)=lot.good else{continue};
            let best=stock.entry(good).or_insert((key,lot));
            if lot.qty>best.1.qty||lot.qty==best.1.qty&&key<best.0{*best=(key,lot);}
        }
        let related=|_give,want|stock.contains_key(&want)&&!self.products.medium[want.0]
            &&!self.recall.job().is_some_and(|j|j.want!=want&&self.job_uses(want));
        // Apply the baseline pre-sort checks before exposing a stream head to worth.
        let accept=|o:&Quote<'_>|{
            if !eligible(o)||!related(o.goods.give,o.goods.want){return false;}
            let (_,lot)=stock[&o.goods.want];
            if o.cannot().is_some()&&(talk.is_none()||!o.goods.gives_money){return false;}
            if o.cannot().is_some()&&lot.qty<o.want_qty.into(){return false;}
            !o.goods.gives_money||self.can_sell_amount(o.goods.want,o.want_qty.into())
        };
        let compare=|a:&Quote<'_>,b:&Quote<'_>|b.reply.cmp(&a.reply)
            .then_with(||self.worth(coin,Order::seen(self,a),a.want_qty,Order::seen(self,b),b.want_qty));
        let offers=ordered_022::Ordered::new(self,&related,&accept,&compare);
        let mut last=None;
        for o in offers{
            let (key,lot)=stock[&o.goods.want];
            let single=lot.qty>=o.want_qty.into();
            let qty=o.want_qty as i128;
            let order=Order::seen(self,o);
            let delta=[(order.want,-qty)];
            if !o.goods.gives_money{
                if o.cannot().is_none()&&self.may_sell(order,&delta,0){return self.selection(o,None);}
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
                if o.qty as i128>=reserve&&o.cannot().is_none(){return self.selection(o,None);}
                continue;
            };
            let ask=opening-(opening-floor)*self.concede(o,pressure) as i128/UNIT as i128;
            let last=o.replied.map(|(goods,cost)|ceil(cost as i128*qty,goods.into()));
            let price=last.map_or(ask,|n|ask.min(n));
            let moved=last.is_none_or(|n|price<n);
            let they_moved=o.previous.is_none_or(|(coins,goods)|o.qty as i128*goods as i128>coins as i128*qty);
            if o.qty as i128>=price || (!moved||!they_moved)&&o.qty as i128>=floor{
                if o.reply&&o.cannot().is_none(){return self.selection(o,None);}
                continue;
            }
            if moved && o.answerable && single && answer.is_none(){answer=self.selection(o,Some((key,qty,price)));}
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
                let family:Vec<_>=self.kin().iter().map(|k|{
                    let a=k.courses[i];
                    (a.awake,a.reserve,k.bids.iter().filter(|(id,_)|*id==g).map(|(_,q)|i128::from(*q)).sum::<i128>(),a.severity,a.felt,k.medium,&k.species)
                }).collect();
                let pantry:Vec<_>=self.pantry().iter().map(|&(g,q)|(self.products.name(g),q)).collect();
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

    // 在集上零卖惯了的货：近来本人卖出多少就备回多少。返回缺口、近来卖出的总钱数、总件数与笔数。
    fn restock(&self,good:crate::index::Good,coin:crate::index::Good)->Option<(i128,i128,i128,i128)>{
        if self.recall.market!=Some(self.location)||self.products.medium[good.0]||!self.products.medium[coin.0]{return None;}
        let (name,cash)=(self.products.name(good),self.products.name(coin));
        let (mut units,mut money,mut sales)=(0i128,0i128,0i128);
        for d in self.recall.deals.iter().filter(|d|d.sold&&d.item==name&&d.currency==cash&&self.recent(d)){
            units+=i128::from(d.pieces);
            money+=i128::from(d.amount);
            sales+=1;
        }
        let gap=units-self.stock(good)-self.sought(good);
        (gap>0&&money>0).then_some((gap,money,units,sales))
    }

    // 进货前先留够要命几样的自留天数用度，按此刻的参考价折钱。估不出价就不进货。
    fn upkeep(&self,coin:&str)->Option<i128>{
        let b=&self.view.body;
        let mut total=0i128;
        for (i,n) in b.needs.iter().enumerate().filter(|(_,n)|self.deadly(n)){
            let Some(resource)=self.known_item(i) else{continue};
            if self.free_at_source(resource){continue;}
            let Some(&unit)=self.items[resource].supply[&b.species].get(&n.id) else{continue};
            let piece=ratio(unit,UNIT,n.reserve);
            if piece<=0{continue;}
            let need=(self.buffer(i,piece)?-self.owned(resource)).max(0);
            if need==0{continue;}
            let (p,q)=self.reference(resource,coin)?;
            total=total.checked_add(ceil(p.checked_mul(need)?,q))?;
        }
        Some(total)
    }

    // 批发进货：这一整批比自己平均每笔零卖的量大、又不超过近来卖出的缺口，单价比自己近来零卖价便宜，
    // 付完仍留得住自留用度，就整批收下。零碎小单不算批发，不在居民之间来回倒手。
    pub(super) fn resells(&self,o:&Quote<'_>,wallet:i128)->bool{
        if o.reply{return false;}
        let Some((gap,money,units,sales))=self.restock(o.goods.give,o.goods.want) else{return false};
        let (x,lot)=(i128::from(o.want_qty),i128::from(o.qty));
        lot<=gap&&lot*sales>units&&x*units<money*lot&&self.upkeep(o.want).is_some_and(|k|wallet-x>=k)
    }

    pub(super) fn resale(&self)->bool{
        self.recall.market==Some(self.location)&&self.recall.deals.iter().any(|d|d.sold&&self.recent(d))
    }

    pub(super) fn buy(&self,needs:&[(usize,i64)],heard:bool)->Option<Plan>{
        #[cfg(test)]
        let before=streaming_022::begin_buy(self);
        let actual=self.buy_stream(needs,heard);
        #[cfg(test)]
        streaming_022::buy(self,needs,heard,&actual,before);
        actual
    }

    fn buy_stream(&self,needs:&[(usize,i64)],heard:bool)->Option<Plan>{
        let v=&self.view;
        if !self.has_money()||needs.is_empty()&&self.recall.market!=Some(self.location){return None;}
        let mut answer=None;
        if !v.offers.iter().any(|o|!o.mine&&!o.busy&&o.goods.wants_money&&!o.goods.gives_money){return None;}
        // 同一次看单共用一次估料。成交后会重建投影，重新核对库存。
        let materials=if self.recall.market==Some(self.location){self.materials()}else{vec![]};
        let resale=self.resale();
        if needs.is_empty()&&materials.is_empty()&&self.recall.wants.is_empty()&&self.kin().iter().all(|k|k.wants.is_empty())&&!resale{
            return None;
        }
        // 一次决策中同一货对的预算、缺口与参考价相同。最终比价仍按每张单的实际件数走。
        let mut budgets:Vec<(crate::trade::GoodsPair,Vec<Terms>)>=Vec::new();
        let related=|give:crate::index::Good,want:crate::index::Good|self.products.medium[want.0]&&!self.products.medium[give.0]
            &&(needs.iter().any(|&(i,_)|self.nutrition_at(i,self.products.name(give))>0)
                ||self.recall.market==Some(self.location)&&(self.wants(give)>0||materials.iter().any(|(g,_)|*g==give))
                ||resale&&self.restock(give,want).is_some());
        let eligible=|o:&Quote<'_>|!o.mine&&!o.busy&&related(o.goods.give,o.goods.want);
        let compare=|a:&Quote<'_>,b:&Quote<'_>|a.reply.cmp(&b.reply)
            .then((i128::from(a.want_qty)*i128::from(b.qty)).cmp(&(i128::from(b.want_qty)*i128::from(a.qty))))
            .then(a.seq.cmp(&b.seq));
        let offers=ordered_022::Ordered::new(self,&related,&eligible,&compare);
        let mut payment=None;
        for o in offers{
            if !matches!(payment,Some((coin,_,_)) if coin==o.goods.want){
                let mut total=0;
                let batch=v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&self.sale_lot(k,l))
                    .inspect(|(_,l)|total+=l.qty).max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka)));
                payment=Some((o.goods.want,batch,total));
            }
            let (_,batch,wallet)=payment.unwrap();
            let Some((key,lot))=batch else{continue;};
            if resale&&self.resells(o,wallet)&&o.cannot().is_none(){return self.selection(o,None);}
            let budget=budgets.iter().position(|(pair,_)|*pair==o.goods).unwrap_or_else(||{
                budgets.push((o.goods,self.buy_terms(needs,o,wallet,&materials)));
                budgets.len()-1
            });
            let terms=&budgets[budget].1;
            let g=o.qty as i128;
            let Some(t)=terms.iter().copied().reduce(|b,t|{
                if t.willing(g,t.severity)*b.qty>b.willing(g,b.severity)*t.qty{t}else{b}
            }) else{continue;};
            let x=o.want_qty as i128;
            if !o.reply&&x*t.qty<=t.willing(g,t.severity)*g&&o.cannot().is_none(){return self.selection(o,None);}
            if o.reply!=heard||!self.can_reply(o){continue;}
            let offer=t.willing(g,self.concede(o,t.severity))*g/t.qty;
            let limit=t.willing(g,UNIT)*g/t.qty;
            let last=o.replied.map(|(coins,goods)|coins as i128*g/goods as i128);
            let price=last.map_or(offer,|p|offer.max(p));
            let moved=last.is_none_or(|p|price>p);
            let they_moved=o.previous.is_none_or(|(goods,cost)|x*(goods as i128)<(cost as i128)*g);
            if price>=x||(!moved||!they_moved)&&limit>=x{
                if o.reply&&o.cannot().is_none(){return self.selection(o,None);}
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

#[cfg(test)]
mod lazy_payment_020;

#[cfg(test)]
mod wholesale_025a2;

mod ordered_022;
#[cfg(test)]
mod reference_022;
#[cfg(test)]
pub(super) mod streaming_022;
