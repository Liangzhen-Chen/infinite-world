use super::{Action,Belief,Game,County,Plan,Trip,UNIT,ratio,ceiling};
use crate::trade::Listing;
use crate::{body::curve,data::{Direction,Recipe},index::{Good,Site,Whom},memory::{Order,Trace},trade::Quote};

enum Pickup { Ingredient, FullBatch, ForSale }

// 同一份不可变感知中的候选与载重投影一起失效，不跨决策保留。
pub(super) struct Storage{
    goods:Vec<(Good,i128)>,
    // 仅记最近一次载重查询；多货种交替时重新求解，候选表仍保持原来的切片接口。
    room:std::cell::Cell<Option<(Good,i128)>>,
}
impl Storage{
    fn new(goods:Vec<(Good,i128)>)->Self{
        Self{goods,room:std::cell::Cell::new(None)}
    }
}

// 熟食只凭本集亲耳听到的需求备货。闭集后保留行情记忆，
// 不再拿家中口粮反复做无人收取的批次。已经接下的工单按自身期限处理。
fn prepared_food(products:&crate::index::Products,v:&super::SubjectiveView<'_>,g:Good)->bool{
    products.made[g.0]&&products.nourishing.get(&v.body.species).is_some_and(|row|row[g.0])
}
pub(super) fn current(products:&crate::index::Products,v:&super::SubjectiveView<'_>,day:i64,close:Option<i64>,g:Good,t:Trace)->bool{
    !prepared_food(products,v,g)||close.is_some()&&t.minute/day==v.minute/day
}

// 每趟分别扣整件损耗，良品期望保留定点尾数，合计够交整件才算数。
fn expected_units(p:&crate::data::Parameters,scale:i64,r:&Recipe,skill:i64,qty:i64,batches:i64)->i128{
    let made=i128::from(qty)*i128::from(batches);
    let kept=made-made*i128::from(curve(&p.spill,skill))/i128::from(scale);
    kept*i128::from(scale-curve(&p.failure,skill-r.minimum))
}

pub(super) fn yield_per_batch(p:&crate::data::Parameters,scale:i64,r:&Recipe,skill:i64,qty:i64)->i64{
    (expected_units(p,scale,r,skill,qty,1)/i128::from(scale)) as i64
}

pub(crate) struct Production{
    pub batches:i64,
    pub first:i64,
    pub minutes:i64,
    pub expected:i128,
}

impl crate::data::Parameters{
    // 满趟数由交货缺口决定，末趟只做够交货的最少批次。下一次决策仍以眼前实物重新估算。
    pub(crate) fn production(&self,scale:i64,r:&Recipe,skill:i64,qty:i64,missing:i128)->Option<Production>{
        self.craft_minutes(scale,r,skill,1).ok()?;
        let expected=|n|expected_units(self,scale,r,skill,qty,n);
        if expected(1)<i128::from(scale){return None;}
        let per=i128::from(curve(&self.mastery,skill))*i128::from(r.minutes);
        let cap=i64::try_from(i128::from(self.work_limit)*i128::from(scale)/per).ok()?;
        let need=missing.max(1).checked_mul(i128::from(scale))?;
        let full=expected(cap);
        let trips=i64::try_from((need-1)/full).ok()?;
        let made=i128::from(trips)*full;
        let (mut lo,mut hi)=(1,cap);
        while lo<hi{
            let mid=lo+(hi-lo)/2;
            if made+expected(mid)>=need{hi=mid;}else{lo=mid+1;}
        }
        let batches=trips.checked_mul(cap)?.checked_add(lo)?;
        let minutes=self.craft_minutes(scale,r,skill,cap).ok()?.checked_mul(trips)?
            .checked_add(self.craft_minutes(scale,r,skill,lo).ok()?)?;
        Some(Production{batches,first:batches.min(cap),minutes,expected:(made+expected(lo))/i128::from(scale)})
    }
}

#[derive(Default)]
pub(super) struct Intent{
    pub resume:Option<(usize,i64,Option<super::Choice>)>,
    pub sold:Option<super::AfterSale>,
    pub goal:Option<(Site,usize)>,
    pub job:Option<Order>,
    pub drop_job:bool,
    pub extra:Vec<(String,i64)>,
    pub stall:Vec<(Good,i64)>,
    pub listings:Vec<(bool,Listing)>,
}

impl Intent{
    pub(super) fn list(&mut self,s:Listing,deadly:bool){
        if let Some((was,old))=self.listings.iter_mut().find(|(_,r)|r.want==s.want){
            if (deadly,s.qty)>(*was,old.qty){*was=deadly;*old=s;}
        }else{self.listings.push((deadly,s));}
    }
}

impl Order{
    pub(super) fn seen(b:&Belief<'_>,o:&Quote<'_>)->Self{
        Self{site:b.location,seq:o.seq,expires:o.expires,give:o.goods.give,qty:o.qty,
            want:o.goods.want,count:o.want_qty}
    }
}

impl Game{
    // 只读本次亲眼所见。与 standing 一样排除自己的单、私下还价、忙碌和不能交货的挂单。
    // 是否付得起是听者的事，不能拿 cannot 当作挂单失效。
    pub(super) fn order_update<'a>(&'a self,c:&'a County,id:impl Whom,b:&mut Belief<'a>)
        ->Option<(Option<Order>,Vec<(Good,i128,Trace)>)>{
        let id=id.whom(self.actors());
        let location=b.location;
        let now=b.view.minute;
        let market=b.recall.market==Some(location);
        let mut job=b.recall.job();
        if !market&&job.is_none(){return None;}
        let mut heard=Vec::<(Good,i128)>::new();
        // jobSeen 查本人能看见的原单。挂单人暂时忙碌会阻止新接单，未撤的旧约仍在。
        if let Some(j)=job.as_mut().filter(|j|j.site==location){
            if let Some(o)=b.view.offers.iter().find(|o|!o.mine&&o.seq==j.seq){j.expires=o.expires;}
            else{job=None;}
        }
        for o in b.view.offers.iter().take(if market{b.view.offers.len()}else{0}).filter(|o|!o.mine&&!o.reply&&!o.busy){
            if o.goods.wants_money{continue;}
            let g=o.goods.want;
            match heard.binary_search_by_key(&g,|e|e.0){
                Ok(k)=>heard[k].1+=i128::from(o.want_qty),
                Err(k)=>heard.insert(k,(g,o.want_qty.into())),
            }
        }
        job=job.filter(|j|j.expires>now);
        let recall=b.recall.clone();
        let mut orders=std::borrow::Cow::Borrowed(recall.orders());
        if market{
            // 同种求购共享同一份主观库存，只在归并后核一次余货。
            heard.retain(|(g,_)|c.products.solid[g.0]||c.products.made[g.0]||b.goods_spare(*g)>0);
            let open=b.hours.1.is_some();
            let keep=|(g,_,t):&(Good,i128,Trace)|t.fresh(&c.parameters,now)&&
                (!open||heard.binary_search_by_key(g,|e|e.0).is_ok()||!prepared_food(b.products,&b.view,*g)&&b.goods_spare(*g)<=0);
            if orders.iter().any(|row|!keep(row)){orders.to_mut().retain(keep);}
            if !heard.is_empty(){
                for (g,qty) in heard{
                    let position=orders.binary_search_by_key(&g,|e|e.0);
                    if position.is_ok_and(|k|orders[k].1==qty&&b.actionable(g,orders[k].2)){continue;}
                    if b.goods_spare(g)<=0{
                        if !c.products.solid[g.0]&&!b.craft().iter().any(|(_,r,s)|b.expected(r,*s,g)){continue;}
                        if !b.routes_ready{self.routes(c,id,b);}
                        if !b.can_supply(g){continue;}
                    }
                    let entry=(g,qty,Trace{minute:now,repeats:0});
                    match position{
                        Ok(k)=>orders.to_mut()[k]=entry,
                        Err(k)=>orders.to_mut().insert(k,entry),
                    }
                }
            }
            // 熟食收购离场时已从本集订单中删除，不随其他挂牌重新生效。
            if orders.iter().ne(b.recall.orders().iter().filter(|(_,_,t)|t.fresh(&c.parameters,now))){
                if orders.iter().any(|(_,_,seen)|*seen!=(Trace{minute:now,repeats:0})){
                    for (_,_,seen) in orders.to_mut(){*seen=Trace{minute:now,repeats:0};}
                }
            }
        }
        (job!=b.recall.job()||*orders!=*b.recall.orders()).then(||(job,orders.into_owned()))
    }
}

impl<'a> Belief<'a>{
    pub(super) fn wants(&self,g:Good)->i128{
        self.recall.wants.iter().chain(self.kin().iter()
            .flat_map(|k|&k.wants)).filter(|(id,_)|*id==g).map(|(_,n)|*n as i128).max().unwrap_or(0)
    }
    pub(super) fn feeling(&self,resource:&str)->bool{
        let b=&self.view.body;
        b.needs.iter().enumerate().any(|(i,n)|n.severity>0&&n.feel.is_some_and(|t|n.severity>=t)
            &&self.nutrition_at(i,resource)>0)
    }
    fn piece(&self,g:Good,i:usize)->i128{
        let b=&self.view.body;
        let need=&b.needs[i];
        if let Some(units)=self.units(i){
            let q=units[g.0];
            return if q>0{ratio(q,UNIT,need.reserve).max(0) as i128}else{0};
        }
        self.items.at(g.0).supply[&b.species].get(&need.id)
            .map_or(0,|q|ratio(*q,UNIT,need.reserve).max(0) as i128)
    }

    // 家里撑不撑得住，只看家仓和本人手里的。家人说过随身带着的货没有归仓，不在场的人吃不到，
    // 也可能早已卖掉。互相指望对方兜里那份，就谁也不往家里送。
    // 家人正伸手去拿的也算已离仓，免得两人各拿同一份余货，又双双嫌家里不够而放回。
    fn over(&self,i:usize)->i128{
        let margins=self.margins.get_or_init(||vec![std::cell::OnceCell::new();self.daily_values().len()]);
        *margins[i].get_or_init(||{
            let worth=|rows:&[(Good,i128)]|rows.iter().map(|&(g,q)|self.piece(g,i)*q).sum::<i128>();
            let stock=worth(self.pantry())-self.kin().iter().map(|k|worth(&k.carried)).sum::<i128>()
                -self.picking.iter().filter_map(|(owner,key,q)|self.view.lots.iter()
                    .find(|(k,l)|l.owner==*owner&&k.as_str()==*key).and_then(|(_,l)|l.good).map(|g|self.piece(g,i)*q)).sum::<i128>();
            self.recall.buffer.map_or(0,|days|stock-ratio(self.daily(i),days,UNIT) as i128)
        })
    }

    fn margin<'b>(&'b self,g:Good)->impl Iterator<Item=(usize,i128)>+use<'a,'b>{
        (0..self.view.body.needs.len()).filter_map(move |i|{
            let piece=self.piece(g,i);
            (piece>0&&self.daily(i)>0).then_some((i,piece))
        })
    }

    pub(super) fn surplus(&self,resource:&str)->i128{
        let g=self.products.id[resource];
        self.surplus_of(g)
    }

    fn surplus_of(&self,g:Good)->i128{
        let stock=self.stock(g);
        self.margin(g).map(|(i,p)|stock.min(self.over(i).max(0)/p)).min()
            .unwrap_or_else(||self.goods_spare(g))
    }

    fn sale_surplus(&self,g:Good)->i128{
        let spare=self.surplus_of(g);
        // 已在收储的货，出门卖多少与归仓留多少使用同一目标。
        // 达到目标只表示可以卖超出的部分，不能把整趟口粮又从家里取走。
        if self.order_qty(g)==0&&self.products.solid[g.0]&&self.items.at(g.0).trade&&
            self.products.nourishing.get(&self.view.body.species).is_none_or(|row|row[g.0]){
            if let Some(short)=self.storing(g){
                let locked=spare.min((self.carried_good(g)-short).max(0));
                if self.supply_contract||self.agreements.iter().any(|r|r.status=="active"){return locked;}
                return locked.max(self.storage_release(g,spare)).min(spare);
            }
        }
        spare
    }

    fn storage_release(&self,g:Good,spare:i128)->i128{
        let needs_cash=self.recall.wants.iter().chain(self.kin().iter().flat_map(|k|&k.wants))
            .any(|&(other,_)|other!=g&&self.lacks(other)>0&&self.for_money_sale(other));
        let demand=self.goods.offers(self,g).buyer||self.recall.markets.iter().any(|m|
            Some(m.key)==self.recall.market&&m.time.fresh(self.parameters,self.view.minute)&&m.value.bids.iter().any(|&(k,n)|k==g&&n>0));
        if !needs_cash&&!demand{return 0;}
        self.margin(g).map(|(i,p)|{
            // 基础储备必须已在仓；取出销售载量不会改变全户盈余和释放比例。
            let excess=self.over(i);
            if excess-p*self.carried_good(g)<p{return 0;}
            let safe=i128::from(ratio(self.daily(i),self.recall.buffer.unwrap_or(0),UNIT));
            let span=(i128::from(self.daily(i))*self.parameters.year_period.unwrap_or(0)-safe).max(1);
            spare*excess.min(span)/span
        }).min().unwrap_or(0)
    }

    // 仅满一趟不减速载量才打断年度收储。口粮不够、无需求、滞销均走原回仓路径。
    pub(super) fn storage_sale(&self,g:Good)->i128{
        if self.hours.1.is_none()&&!self.goods.offers(self,g).buyer{return 0;}
        if self.supply_contract||self.agreements.iter().any(|r|r.status=="active"){return 0;}
        if self.order_qty(g)>0||self.storing(g).is_none_or(|short|short<=0){return 0;}
        let spare=self.sale_surplus(g);
        if spare<=0||self.stalled(g,spare){return 0;}
        let piece=self.products.mass[g.0];
        let base=(self.carried_mass()-self.carried_good(g)*i128::from(piece)).max(0);
        let load=self.view.motion.unslowed(&self.parameters.speed,self.scale,base,piece,i64::MAX.into());
        if load>0&&spare>=load{spare}else{0}
    }

    pub(super) fn sale_lot(&self,key:&str,l:&crate::ledger::Lot)->bool{
        // 散装又不是盛器的货从不列入不可动用，不必为它清点整份名单。
        l.place.is_none()&&l.spendable&&l.owner==self.view.id&&
            (l.loose&&!l.good.is_some_and(|g|self.products.container[g.0])||!self.unavailable().contains(&key))
    }

    // 家户自留量只由全户的补给与工具需要决定。
    pub(super) fn reserve_goods(&self,g:Good)->i128{
        let mut wanted=self.wants(g);
        if self.recall.job().is_none()&&!self.products.container[g.0]{return wanted;}
        let item=self.items.at(g.0);
        if let Some(job)=self.recall.job().filter(|j|j.expires>self.view.minute&&j.want!=g){
            for r in self.recipes.values().filter(|r|r.outputs.iter().any(|o|o.resource==self.products.name(job.want))){
                for tool in r.inputs.iter().flatten().filter(|o|!o.consumed&&o.items.contains(&item.item)){
                    wanted=wanted.max(i128::from(tool.qty));
                }
            }
        }
        if item.fits.is_empty(){return wanted;}
        let sole=item.fits.keys().any(|r|{
            super::vessel::holds(item,r)>0&&self.items[r].supply[&self.view.body.species].iter().any(|(_,v)|*v>0)
                &&!self.pantry().iter().any(|&(k,n)|n>0&&k!=g&&super::vessel::holds(self.items.at(k.0),r)>0)
        });
        if sole{wanted.max(1)}else{wanted}
    }

    // 实际成交和报价再扣除本人此刻在路上离不开的一件，家里的器物不能替代。
    fn hand_limit(&self,g:Good,limit:i128)->i128{
        if limit<=0||!self.products.container[g.0]{return limit;}
        let item=self.items.at(g.0);
        let held=self.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.spendable&&l.owner==self.view.id);
        let last=item.fits.keys().any(|r|super::vessel::holds(item,r)>0&&self.feeling(r)&&
            !held.clone().any(|(_,l)|l.good!=Some(g)&&self.items.get(&l.resource).is_some_and(|it|super::vessel::holds(it,r)>0)));
        if !last{return limit;}
        let carried=held.filter(|(_,l)|l.good==Some(g)).map(|(_,l)|l.qty).sum::<i128>();
        limit.min((carried-1).max(0))
    }

    pub(super) fn ready_to_sell(&self,g:Good)->i128{
        self.hand_limit(g,self.sale_surplus(g))
    }

    fn actionable(&self,g:Good,t:Trace)->bool{
        t.fresh(self.parameters,self.view.minute)&&current(self.products,&self.view,self.day,self.hours.1,g,t)
    }

    pub(super) fn order_qty(&self,g:Good)->i128{
        self.recall.orders().iter().find(|&&(k,_,t)|k==g&&self.actionable(g,t)).map_or(0,|&(_,qty,_)|qty)
    }

    pub(super) fn sale_stock(&self,index:usize)->bool{
        let (key,l)=self.view.lots[index];
        if l.place.is_none(){return self.sale_lot(key,l);}
        l.spendable&&match self.filled(){Ok(rows)=>!rows.iter().any(|&(i,_)|i==index),Err(_)=>false}
    }

    fn goods_spare(&self,g:Good)->i128{
        let it=self.items.at(g.0);
        if it.medium||!it.supply[&self.view.body.species].is_empty(){return 0;}
        let hand=self.view.lots.iter().enumerate().filter(|(i,(_,l))|l.good==Some(g)&&self.sale_stock(*i)).map(|(_,(_,l))|l.qty).sum::<i128>();
        hand.min((self.stock(g)-self.reserve_goods(g)).max(0))
    }
    fn pledged(&self,g:Good)->i128{
        if self.products.medium[g.0]{return 0;}
        let family=self.kin().iter().flat_map(|r|&r.asks).filter(|(k,_)|*k==g).map(|(_,n)|*n as i128);
        let own=self.view.offers.iter().filter(|o|o.mine&&o.goods.give==g).map(|o|o.qty as i128);
        family.chain(own).sum()
    }

    // 纯交出一项货时，把每条边际换成整件上限。所有同种求购共享本轮的自留和承诺。
    pub(super) fn can_sell_amount(&self,g:Good,qty:i128)->bool{
        debug_assert!(qty>0);
        let limit=match self.sale_limit.get(){
            Some((key,n)) if key==g=>n,
            _=>{
                let n=if self.products.medium[g.0]||self.feeling(self.products.name(g)){0}else{
                    let left=self.margin(g).map(|(i,p)|self.over(i).max(0)/p).min()
                        .unwrap_or_else(||self.stock(g)-self.reserve_goods(g));
                    self.hand_limit(g,left)-self.pledged(g)
                };
                self.sale_limit.set(Some((g,n)));
                n
            }
        };
        #[cfg(test)]
        assert_eq!(qty<=limit,self.keeps(g,&[(g,-qty)]),"sale limit differs from combined settlement");
        qty<=limit
    }

    // 同一笔交割连同耗料和预计成品合并计算，只有净减少的需要才检查安全边际。
    pub(super) fn keeps(&self,want:Good,delta:&[(Good,i128)])->bool{
        let name=self.products.name(want);
        if self.products.medium[want.0]||self.feeling(name){return false;}
        let net=|g:Good,n:i128|if n<0{n-self.pledged(g)}else{n};
        // 单一货品的交割只需清点一次已承诺数量。多种耗料和成品仍逐项合并再核边际。
        if let &[(g,q)]=delta{
            if g==want{
                let change=net(g,q);
                let mut margins=self.margin(g).peekable();
                if margins.peek().is_none(){return self.hand_limit(g,self.stock(g)-self.reserve_goods(g))+change>=0;}
                return change>=0||margins.all(|(i,p)|self.over(i)+p*change>=0);
            }
        }
        if self.margin(want).next().is_none(){
            let change=delta.iter().find(|(g,_)|*g==want).map_or(0,|&(_,q)|net(want,q));
            if self.hand_limit(want,self.stock(want)-self.reserve_goods(want))+change<0{return false;}
        }
        (0..self.view.body.needs.len()).filter(|&i|self.daily(i)>0).all(|i|{
            let change=delta.iter().map(|&(g,q)|{let p=self.piece(g,i);if p==0{0}else{p*net(g,q)}}).sum::<i128>();
            change>=0||self.over(i)+change>=0
        })
    }

    // 只用本人记得的储备及日耗估算一次往返值得分取的数量。
    pub(super) fn needed_share(&self,g:Good)->i64{
        self.margin(g).filter(|(i,_)|self.over(*i)<0)
            .map(|(i,p)|((i128::from(self.view.body.needs[i].awake)+p-1)/p) as i64)
            .max().unwrap_or(0)
    }

    // 估算家户还缺多少整件，以及最紧迫的需求已到哪一档。
    pub(super) fn shortage(&self,g:Good)->Option<(i128,i64)>{
        self.margin(g).filter_map(|(i,p)|{
            let missing=-self.over(i);
            if missing<=0{return None;}
            let target=ratio(self.daily(i),self.recall.buffer?,UNIT).max(1);
            let urgency=(missing*i128::from(UNIT)/i128::from(target)).min(i128::from(UNIT)) as i64;
            Some(((missing+p-1)/p,urgency.max(self.view.body.needs[i].severity).min(UNIT)))
        }).max_by_key(|&(_,u)|u)
    }

    pub(super) fn lasts(&self,g:Good,n:i128)->i128{
        self.margin(g).map(|(i,p)|p*n*UNIT as i128/self.daily(i) as i128).max().unwrap_or(0)
    }

    pub(super) fn sought(&self,g:Good)->i128{
        self.kin().iter().flat_map(|r|&r.bids).filter(|(k,_)|*k==g).map(|(_,n)|*n as i128).sum()
    }
    pub(super) fn lacks(&self,g:Good)->i128{
        (self.wants(g)-self.stock(g)-self.sought(g)).max(0)
    }

    pub(super) fn may_sell(&self,o:Order,delta:&[(Good,i128)],minutes:i64)->bool{
        // 直接应单的净支出只有交给对方的货，和现金应卖复用同一上限。加工仍合并整批物料后核算。
        let allowed=match delta{
            &[(g,q)] if g==o.want&&q<0=>self.can_sell_amount(g,-q),
            _=>self.keeps(o.want,delta),
        };
        if !allowed{return false;}
        let pay=self.products.name(o.give);
        if self.products.medium[o.give.0]{
            return self.ask(self.products.name(o.want),pay,o.count.into()).is_some_and(|n|n<=o.qty as i128);
        }
        if self.lacks(o.give)>0{return true;}
        if !self.margin(o.give).any(|(i,_)|self.over(i)<0)||self.free_at_source(pay){return false;}
        let work=minutes as i128*UNIT as i128/self.day as i128;
        let spent=delta.iter().filter(|(_,n)|*n<0).map(|&(g,n)|self.lasts(g,-n)).fold(work,i128::max);
        self.lasts(o.give,o.qty.into())>=spent
    }

    fn minutes(&self)->i64{self.parameters.stow_minutes}

    pub(super) fn job_uses(&self,g:Good)->bool{
        let Some(j)=self.recall.job().filter(|j|j.expires>self.view.minute) else{return false};
        j.want==g||self.recipes.values().any(|r|r.outputs.iter().any(|o|o.resource==self.products.name(j.want))
            &&r.inputs.iter().flatten().any(|o|o.items.contains(&self.items.at(g.0).item)))
    }

    pub(super) fn stalled(&self,g:Good,spare:i128)->bool{
        self.recall.stall.iter().chain(self.kin().iter().flat_map(|r|&r.stall)).any(|(k,n)|*k==g&&*n as i128>=spare)
    }

    // 记得要交的成品会占用燃料。例如窑料既能烧饭又能供作坊，
    // 把备好的余料交回家，下一刻又会按同一张单取出。
    pub(super) fn preparing(&self,g:Good)->bool{
        if self.craft().is_empty()||!self.order_active{return false;}
        let item=self.items.at(g.0);
        self.craft().iter().any(|(_,r,_)|r.outputs.iter().any(|o|self.order_qty(self.products.id[&o.resource])>0)
            &&r.inputs.iter().flatten().any(|o|o.consumed&&o.items.iter().any(|it|it==&item.item||
                self.products.container[g.0]&&self.products.physical.get(it).is_some_and(|&need|
                    super::vessel::holds(item,self.products.name(need))>0))))
    }

    pub(super) fn fuel_for_home(&self,g:Good)->bool{
        self.products.fuel[g.0]&&self.order_qty(g)==0&&!self.job_uses(g)&&!self.preparing(g)
    }

    // 随身的货里该交回家的各批与件数。
    fn deliveries<'b>(&'b self)->impl Iterator<Item=(&'a String,&'a crate::ledger::Lot,i128,Option<i128>)>+use<'a,'b>{
        let v=&self.view;
        let settled=self.residence.is_some()&&!v.body.household.is_empty();
        v.lots.iter().enumerate().filter(move |_|settled).filter_map(move |(index,&(key,l))|{
            if !l.for_home(v.id,&v.body,self.items,self.products)&&!(l.good.is_some_and(|g|self.products.fuel[g.0])&&l.can_put(v.id,self.parameters,self.products)){return None;}
            if l.good.is_some_and(|g|self.job_uses(g)){return None;}
            let kept=v.lots[..index].iter().filter(|(_,p)|p.good==l.good&&p.loose&&p.owner==v.id&&p.place.is_none())
                .map(|(_,p)|p.qty).sum::<i128>();
            let g=l.good?;
            let mut store_short=None;
            let qty=if self.fuel_for_home(g){l.qty}
                else if let Some(short)=self.store_delivery(g){
                    store_short=Some(short);
                    (short-kept).max(0).min(l.qty).min((self.carried_good(g)-self.storage_sale(g)-kept).max(0))
                }
                else{l.qty-(self.surplus(&l.resource)-kept).max(0)};
            (qty>0).then_some((key,l,qty,store_short))
        })
    }

    pub(super) fn deliver(&self)->Option<Plan>{
        let v=&self.view;
        let (key,l,qty,_)=self.deliveries().next()?;
        #[cfg(test)]
        eprintln!("HOME {} at {} {} carried {} household {} spare {} delivery {}",
            v.id,v.minute,l.resource,l.qty,self.owned(&l.resource),self.surplus(&l.resource),qty);
        Some(Plan::Start(Action::Stow{direction:Direction::Put,owner:l.owner.clone(),
            key:key.clone(),qty:qty as i64,to:v.body.household.first().cloned()},self.minutes()))
    }

    // 人在外，手里的货值不值得专程送回家。柴没有逐日用量，有就送。
    // 吃用的货看记得的家仓：不够家人再吃一天，就先送回去再办别的事。
    // 没有别的事可做时（idle）不必等到告急，但离家后家里吃掉的那点零头不算，免得守着集市的卖家来回空跑。
    pub(super) fn homebound(&self,idle:bool)->bool{
        let rows:Vec<_>=self.deliveries().filter_map(|(_,l,qty,short)|Some((l.good?,l.qty,qty,short))).collect();
        if rows.is_empty(){return false;}
        if rows.iter().any(|&(g,..)|self.fuel_for_home(g)){return true;}
        // 本趟已装足，或余缺已小于剩余不减速载重，就先归仓。
        // 家人在途中吃掉的零头不会把已收足的一趟变回逐分钟追补。
        if rows.iter().any(|&(g,_,_,short)|{
            short.is_some_and(|short|{
                let carried=self.carried_good(g);
                if short<carried{return false;}
                let room=self.store_room(g);
                room==0||short-carried<room
            })
        }){return true;}
        let v=&self.view;
        let day=i128::from(self.day);
        let seen=v.recalled.iter().find(|(place,_)|Some(*place)==self.residence).map(|&(_,o)|o);
        let mut home=Vec::new();
        if let Some(o)=seen{crate::view::SubjectiveView::pantry_left(self.county,v.minute,o,&v.body,self.kin(),|g,q|home.push((g,q)));}
        let runs_out=|i:usize|home.iter().map(|&(g,q)|self.piece(g,i)*q).sum::<i128>()
            <i128::from(self.daily(i)-v.body.needs[i].awake);
        rows.iter().any(|&(g,carried,qty,_)|self.margin(g).any(|(i,_)|runs_out(i))||
            idle&&(qty==carried||seen.is_none_or(|o|self.margin(g).all(|(i,p)|
                p*(qty-1)*day>i128::from(self.daily(i))*i128::from(v.minute-o.minute)))))
    }

    // sellTrip 在出发前和到家拿货时都只比较步速。容器余量由实际取用判定。
    pub(super) fn unslowed(&self,name:&str,limit:i128)->i128{
        let v=&self.view;
        let mass=self.items[name].mass;
        if limit<=0||mass<=0{return 0;}
        v.motion.unslowed(&self.parameters.speed,self.scale,self.carried_mass(),mass,limit)
    }

    fn pickups(&self,name:&str,mut qty:i128,purpose:Pickup)->Option<(Plan,i64)>{
        let whole=matches!(purpose,Pickup::FullBatch);
        let v=&self.view;
        let mut first=None;
        let mut time=0i64;
        for (i,(key,l)) in v.lots.iter().enumerate(){
            if l.place.is_none()||l.resource!=name||!l.loose&&whole||matches!(purpose,Pickup::ForSale)&&!self.sale_stock(i){continue;}
            let pending=self.picking.iter().filter(|(owner,k,_)|*owner==l.owner&&*k==key.as_str()).map(|(_,_,q)|q).sum::<i128>();
            let lo=self.unslowed(name,qty.min(l.qty-pending));
            if lo<=0{continue;}
            first.get_or_insert_with(||Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),
                key:(*key).clone(),qty:lo as i64,to:None},self.minutes()));
            time=time.checked_add(self.minutes())?;
            qty-=lo;
            if !whole||qty<=0{return Some((first?,time));}
        }
        None
    }

    pub(super) fn go(t:&Trip<'_>)->Plan{
        Plan::Start(Action::Walk{place:t.place.into(),landing:t.landing.clone()},t.minutes)
    }
    fn carried(&self,name:&str)->i128{
        self.carried_good(self.products.id[name])
    }
    fn carried_good(&self,g:Good)->i128{
        self.goods.lots(self,g).carried
    }

    pub(super) fn pack_tool(&self,c:&County,place:&str)->Option<Plan>{
        if self.residence!=Some(self.view.site){return None;}
        let rows=c.sources.get(place)?;
        for &(key,l) in &self.view.lots{
            if l.place.is_none()||l.instance.is_none()||!l.spendable{continue;}
            let Some(rule)=self.usage.rules.get(&l.resource) else{continue};
            if !rule.methods.iter().any(|m|rows.iter().any(|src|c.parameters.methods[m].kinds.contains(&src.kind))){continue;}
            if self.view.lots.iter().any(|(_,p)|p.place.is_none()&&p.resource==l.resource)
                ||self.picking.iter().any(|&(o,k,_)|o==l.owner&&k==key)||self.unslowed(&l.resource,1)<1{continue;}
            return Some(Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),key:key.clone(),qty:1,to:None},self.minutes()));
        }
        None
    }

    // 本聚落有已知的补给机会，家里的存量还撑不到下一季时，先收进家仓。
    // 一季按历法的一年算，与地块生长同一份年长。返回还缺的件数。
    // 赶集的那一天（开着市，或一天内开市）照常把余粮带去卖，收粮让给其余日子。
    pub(super) fn storing(&self,g:Good)->Option<i128>{
        // 不在静态取用表里的货绝不可能成为储粮候选，不为它构造整份候选。
        if !self.products.storable[g.0]||!self.store_open()||!self.town_has_storable(){return None;}
        self.store_goods().iter().find(|x|x.0==g).map(|x|x.1)
    }

    // 年度收储只适用于本人已知的本地取用机会，不扩大普通家庭的日常留粮范围。
    fn store_delivery(&self,g:Good)->Option<i128>{
        if self.order_qty(g)>0||!self.store_open(){return None;}
        self.storing(g).filter(|&short|short>0)
    }

    // 专程储粮至少要有一趟不减速载重的缺口。采收和择路共用这个口径，
    // 已经在手的货仍按家仓缺口交付，不依赖还能否开下一趟。
    pub(super) fn store_load(&self,g:Good,short:i128)->Option<i128>{
        if self.order_qty(g)>0{return None;}
        let left=short-self.carried_good(g);
        if left<=0{return None;}
        let room=self.store_room(g);
        (room>0&&left>=room).then_some(room)
    }

    fn store_room(&self,g:Good)->i128{
        let name=self.products.name(g);
        let Some(store)=self.storage.get().filter(|s|s.goods.iter().any(|r|r.0==g)) else{return self.spare(name)};
        if let Some((_,room))=store.room.get().filter(|r|r.0==g){return room;}
        let room=self.spare(name);
        store.room.set(Some((g,room)));
        room
    }

    fn town_has_storable(&self)->bool{
        self.town.is_some_and(|t|!self.county.geo.town_storable_taps[t.0].is_empty())
    }

    // 不收粮的情形先挡掉：没有备货天数、没有住处，或正逢赶集。
    fn store_open(&self)->bool{
        let (next,close)=self.hours;
        self.recall.buffer.is_some()&&self.residence.is_some()
            &&!(self.recall.market.is_some()&&(close.is_some()||next-self.view.minute<self.day))
    }

    // 家仓离下一季目标还差多少件，包含本人尚未归仓的同种货。
    // 零和负值也保留，分别表示已够与可出售的超额，不能让目标在刚补平时消失。
    fn store_short(&self,g:Good)->Option<i128>{
        if !self.products.solid[g.0]||!self.items.at(g.0).trade{return None;}
        let mut margins=self.margin(g).peekable();
        margins.peek()?;
        let days=self.recall.buffer?;
        let period=self.parameters.year_period?;
        margins.map(|(i,p)|{
            let daily=i128::from(self.daily(i));
            let missing=daily*period-self.over(i)-i128::from(ratio(self.daily(i),days,UNIT))
                +p*self.carried_good(g);
            if missing>0{(missing+p-1)/p}else{missing/p}
        }).max()
    }

    // 旧见闻过期后只知道该再看看，不知道远处是否有货。空田和熟田按同一时钟再访。
    // 来源只用亲见或已知地标的记忆；到场后的真实存量仍由正常观察入口更新。
    // 眼前和记得的本聚落取用点里，正该往家收的货。
    pub(super) fn store_goods(&self)->&[(Good,i128)]{
        if !self.store_open()||!self.town_has_storable(){return &[];}
        &self.storage.get_or_init(||{
        let mut rows:Vec<(Good,i128)>=Vec::new();
        let c=self.county;
        let now=self.view.minute;
        let here=self.view.here.iter().filter(|s|self.local_town==self.town&&s.available>0).map(|s|(s.tap,false));
        let remembered=self.recall.stock.iter().filter(|f|f.value>0&&f.time.fresh(self.parameters,now)).map(|f|(f.key,false));
        // 长期地标不因库存记忆过期而消失；只用自身时钟判断是否值得再看。
        let familiar=c.geo.town_storable_taps[self.town.unwrap().0].iter().copied()
            .filter(|tap|self.familiar.binary_search(&c.geo.sources[tap.0].0).is_ok()).map(|tap|(tap,true));
        let nourishing=self.products.nourishing.get(&self.view.body.species);
        for (tap,revisit) in here.chain(remembered).chain(familiar){
            let (site,row)=&c.geo.sources[tap.0];
            if row.vessel||c.geo.town[site.0]!=self.town{continue;}
            let g=self.products.tap_good[tap.0];
            if !self.products.storable[g.0]{continue;}
            // 静态补给表已证明没有任何摄入收益的原料，不会产生储粮缺口。
            if nourishing.is_some_and(|supply|!supply[g.0]){continue;}
            // 同货种已有合格来源后，不为每个地标重复查库存记忆或计算家户缺口。
            if rows.iter().any(|row|row.0==g){continue;}
            if revisit&&(self.view.here.iter().any(|s|s.tap==tap)||self.recall.draw(tap,self.parameters,now)==Some(0)){continue;}
            if let Some(short)=self.store_short(g){rows.push((g,short));}
        }
        Storage::new(rows)
        }).goods
    }

    // 头一种该往家收的货就在脚下，本人还背得动：收粮只需脚下这一步，不必算路。
    pub(super) fn store_here(&self)->bool{
        if !self.store_open()||self.local_town!=self.town{return false;}
        self.store_goods().iter().find(|&&(g,short)|self.store_load(g,short).is_some()).is_some_and(|&(g,_)|{
            let name=self.products.name(g);
            self.unslowed(name,1)>0&&self.view.here.iter().any(|s|s.available>0&&!s.row.vessel&&s.row.product==name)
        })
    }

    pub(super) fn wants_store(&self)->bool{
        if !self.store_open(){return false;}
        self.store_goods().iter().any(|&(g,short)|self.store_load(g,short).is_some())
    }

    fn harvest_for_store(&self)->Option<Plan>{
        let v=&self.view;
        for &(g,short) in self.store_goods(){
            let name=self.products.name(g);
            if let Some(load)=self.store_load(g,short){
                if let Some(step)=self.gather(name,load){return Some(step);}
            }else if v.site!=self.home&&self.carried_good(g)>0&&self.store_delivery(g).is_some_and(|need|need>=self.carried_good(g)){
                return self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)).map(Self::go);
            }
        }
        None
    }

    pub(super) fn replenish(&self)->Option<Plan>{
        let v=&self.view;
        for &(key,l) in &v.lots{
            if l.instance.is_none()||l.place.is_some()||l.holding.as_deref()!=self.parameters.stow["carryKind"].as_str(){continue;}
            if self.usage.rules.get(&l.resource).is_some_and(|r|r.days)&&
                !v.lots.iter().any(|(_,p)|p.resource==l.resource&&p.holding!=l.holding&&p.place.is_none()){
                return Some(Plan::Start(Action::Stow{direction:Direction::Wear,owner:v.id.into(),key:key.clone(),qty:1,to:None},self.minutes()));
            }
        }
        for &(g,n) in self.recall.wants{
            let name=self.products.name(g);
            if !self.products.fuel[g.0]{continue;}
            let short=i128::from(n)-self.stock(g);
            if short>0&&self.routes_ready&&self.unslowed(name,1)>0{
                if let Some(step)=self.gather(name,short){return Some(step);}
            }
        }
        if self.routes_ready||self.store_here(){return self.harvest_for_store();}
        None
    }

    pub(super) fn gather(&self,name:&str,wanted:i128)->Option<Plan>{
        let g=self.products.id[name];
        if wanted<=0||!self.products.solid[g.0]&&!self.products.vessel[g.0]{return None;}
        if self.products.vessel[g.0]&&self.spare(name)<=0{
            let (key,l)=self.view.lots.iter().find(|(_,l)|l.place.is_some()&&super::vessel::holds(&self.items[&l.resource],name)>0
                &&self.unslowed(&l.resource,1)>0)?;
            return Some(Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),key:(*key).clone(),qty:1,to:None},self.minutes()));
        }
        // sourcesOf 先选最近的取用点。脚下能接触的存量单元路程为零，即使
        // 本人背不动一件也不能改走一遍到同一堆的路。
        if self.local_town==self.town&&self.town.is_some()&&self.view.here.iter().any(|x|
            x.row.product==name&&x.available>0){
            let &(mut draw,_,_,max)=match self.harvest(){Ok(rows)=>rows,Err(_)=>return None}.iter().find(|(_,_,product,_)|*product==name)?;
            let rate=self.parameters.methods[draw.method].rate;
            let mass=self.items[name].mass;
            let minutes=ceiling(wanted.min(max as i128)*mass as i128,rate);
            draw.asked=draw.asked.min(ratio(minutes,rate,mass)).min(i64::try_from(wanted).unwrap_or(i64::MAX));
            return Some(Plan::Start(draw.into(),minutes));
        }
        self.trips.iter().filter(|t|t.town==self.town&&t.products.contains(&name)).min_by_key(|t|t.minutes).map(Self::go)
    }

    fn station(&self,recipe:&Recipe,workplace:Option<Site>)->Option<Option<&Trip<'a>>>{
        let fits=|tools:&[String],away:bool|recipe.inputs.iter().filter(|g|g.iter().all(|o|!o.consumed)).all(|g|
            g.iter().any(|o|o.items.iter().any(|it|o.qty==1&&tools.contains(it)||
                self.view.lots.iter().filter(|(_,l)|(!away||l.place.is_none())&&l.good.is_some_and(|g|self.products.item[g.0]==*it))
                    .map(|(_,l)|l.qty).sum::<i128>()>=o.qty.into())));
        if fits(self.tools,false){return Some(None);}
        // 当前地点连落地工具都算上仍不够，空场也一定不够。
        self.trips.iter().filter(|t|workplace.is_some()&&t.town==workplace&&!t.tools.is_empty()&&fits(t.tools,true)).min_by_key(|t|t.minutes).map(Some)
    }

    fn produce(&self,name:&str,recipe:&Recipe,skill:i64,product:&str,job:Option<Order>)->Option<(Plan,i64)>{
        self.make(name,recipe,skill,product,job,&mut Vec::new())
    }

    fn make(&self,name:&str,recipe:&Recipe,skill:i64,product:&str,job:Option<Order>,path:&mut Vec<Good>)->Option<(Plan,i64)>{
        let output=recipe.outputs.iter().find(|out|out.resource==product)?;
        let target=self.products.id[product];
        if path.contains(&target){return None;}
        path.push(target);
        let p=self.parameters;
        let scale=self.scale;
        let missing=job.map_or(1,|j|i128::from(j.count)-self.carried(product));
        let run=p.production(scale,recipe,skill,output.qty,missing)?;
        let batches=run.batches;
        let duration=p.craft_minutes(scale,recipe,skill,run.first).ok()?;
        let hand=|item:&str,carried:bool|self.view.lots.iter().filter(|(_,l)|(!carried||l.place.is_none())
            &&l.good.is_some_and(|g|self.products.item[g.0]==item)).map(|(_,l)|l.qty).sum::<i128>();
        let workplace=match job{
            Some(j) if j.site==self.location=>self.local_town,
            Some(j)=>self.trips.iter().find(|t|t.site==j.site).and_then(|t|t.town),
            None=>self.town,
        };
        let station=self.station(recipe,workplace)?;
        let out=station.map_or(0,|t|t.minutes);
        let back=match job{
            Some(j) if j.site==self.location=>out,
            Some(j)=>self.trips.iter().find(|t|t.site==j.site)?.minutes,
            None=>0,
        };
        // 先在家取够盛器。到了上游作坊才发现没有罐子，会让下一道工序断在井边。
        if job.is_none(){
            for group in &recipe.inputs{
                if group.iter().any(|o|!o.consumed||o.items.iter().any(|it|hand(it,true)>=i128::from(o.qty)*i128::from(batches))){continue;}
                for o in group{
                    for item in &o.items{
                        let Some(&g)=self.products.physical.get(item) else{continue};
                        let key=self.products.name(g);
                        if !self.products.vessel[g.0]||self.spare(key)+hand(item,true)>=i128::from(o.qty)*i128::from(batches){continue;}
                        if let Some((k,l))=self.view.lots.iter().find(|(_,l)|l.place.is_some()&&
                            super::vessel::holds(&self.items[&l.resource],key)>0&&self.unslowed(&l.resource,1)>0){
                            // 多带一件盛器后，还要能带走本地已经备妥的整批干料。
                            let mut load=self.carried_mass()+i128::from(self.items[&l.resource].mass);
                            for options in &recipe.inputs{
                                let extra=options.iter().filter(|o|o.consumed).flat_map(|o|o.items.iter().filter_map(|it|{
                                    let g=self.products.physical.get(it)?;
                                    let count=i128::from(o.qty)*i128::from(batches);
                                    if self.products.vessel[g.0]||hand(it,false)<count{return None;}
                                    Some((count-hand(it,true)).max(0)*i128::from(self.products.mass[g.0]))
                                })).min().unwrap_or(0);
                                load+=extra;
                            }
                            let speed=|mass|self.view.motion.speed(&p.speed,scale,mass);
                            if speed(load)<speed(self.carried_mass()){return None;}
                            return Some((Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),key:(*k).clone(),qty:1,to:None},self.minutes()),duration));
                        }
                    }
                }
            }
        }
        let mut first=None;
        let mut pickup_minutes=0i64;
        let mut change=Vec::new();
        if let Some(o)=job{change.push((o.want,run.expected-o.count as i128));}
        // 散装液体按容积取用，固体按不减速的余量。先备干料再装水，避免满罐时背不起最后一件干料。
        let liquid=|group:&Vec<crate::data::Ingredient>|group.iter().flat_map(|o|&o.items).all(|it|
            self.products.physical.get(it).is_some_and(|g|self.products.vessel[g.0]));
        let materials=||recipe.inputs.iter().filter(|g|g.iter().all(|o|o.consumed));
        for group in materials().filter(|g|!liquid(g)).chain(materials().filter(|g|liquid(g))){
            let candidates=||group.iter().flat_map(|o|o.items.iter().map(move |it|(it,o.qty as i128*batches as i128)));
            let (it,qty)=candidates().find(|(it,q)|hand(it,false)>=*q).or_else(||candidates().find(|(k,_)|
                self.products.physical.get(*k).is_some_and(|&g|self.source_path(g,&mut path.clone()))))?;
            let &g=self.products.physical.get(it)?;
            let key=self.products.name(g);
            if job.is_some(){
                if hand(it,false)<qty{return None;}
                if let Some((_,n))=change.iter_mut().find(|(k,_)|*k==g){*n-=qty;}
                else{change.push((g,-qty));}
            }
            let short=qty-hand(it,true);
            if short>0&&(station.is_some()||job.is_none())&&(first.is_none()||job.is_some()){
                // 听过收购消息并不等于有保底收入。离家备货只取留足家用后
                // 能带走的整批原料，与归户用同一个余量，否则会反复拿出又交回。
                if job.is_none()&&self.view.site==self.home&&self.goods.lots(self,g).stored
                    &&self.surplus_of(g)<qty{return None;}
                if let Some((step,dt))=self.pickups(key,short,if job.is_some(){Pickup::FullBatch}else{Pickup::Ingredient}){
                    first.get_or_insert(step);
                    pickup_minutes=pickup_minutes.checked_add(dt)?;
                }else if job.is_some(){return None;}
                else if let Some(plan)=self.gather(key,short){return Some((plan,duration));}
                else{
                    return self.craft().iter().find_map(|(up,r,s)|self.make(up,r,*s,key,None,&mut path.clone()));
                }
            }
        }
        if let Some(o)=job{
            if !recipe.inputs.iter().any(|g|g.iter().all(|i|i.consumed))||!self.may_sell(o,&change,run.minutes){return None;}
        }
        let time=run.minutes.checked_add(out)?.checked_add(back)?.checked_add(pickup_minutes)?;
        if !self.earnings_safe(time){return None;}
        let step=first.or_else(||station.map(Self::go)).unwrap_or_else(||Plan::Start(
            Action::Craft{recipe:name.into(),batches:run.first,skill},duration));
        Some((step,time))
    }

    pub(super) fn work_step(&self,o:Order)->Option<(Plan,i64)>{
        let name=self.products.name(o.want);
        if self.goods.lots(self,o.want).largest.is_some_and(|n|n>=o.count.into()){
            #[cfg(test)]
            assert!(self.view.lots.iter().any(|(_,l)|l.place.is_none()&&l.resource==name&&l.qty>=o.count.into()));
            if self.recall.job().is_none()||!self.may_sell(o,&[(o.want,-(o.count as i128))],0){return None;}
            let t=self.trips.iter().find(|t|t.site==o.site)?;
            return Some((Self::go(t),t.minutes));
        }
        self.craft().iter().find_map(|(key,r,s)|self.produce(key,r,*s,name,Some(o)))
    }

    pub(super) fn work_order(&self)->Option<(Plan,Order)>{
        #[cfg(test)]
        super::exchange::streaming_022::begin_coin();
        let actual=self.work_order_pairs();
        #[cfg(test)]
        super::exchange::streaming_022::work(self,&actual);
        actual
    }

    fn work_order_pairs(&self)->Option<(Plan,Order)>{
        if self.recall.job().is_none()&&self.craft().is_empty(){return None;}
        let v=&self.view;
        let mut orders=Vec::new();
        if let Some(job)=self.recall.job(){orders.push((0,job));}
        else{
            for (&(_,want),ids) in self.offer_book.place_pairs(){
                if !self.products.made[want.0]||!self.craft().iter().any(|(_,r,_)|
                    r.outputs.iter().any(|o|self.products.id[&o.resource]==want)){continue;}
                for id in ids{
                    let Ok(i)=v.offers.binary_search_by_key(&id.as_str(),|o|o.id) else{continue};
                    let o=&v.offers[i];
                    if !o.mine&&!o.reply&&!o.busy{orders.push((i,Order::seen(self,o)));}
                }
            }
        }
        let mut coin=None;
        let jobs:Vec<_>=orders.into_iter().filter_map(|(i,o)|{
            let (step,dt)=self.work_step(o)?;
            if o.expires-v.minute<=dt{return None;}
            if self.products.medium[o.give.0]&&coin.is_none_or(|g|o.give<g){coin=Some(o.give);}
            Some((i,step,o,dt))
        }).collect();
        #[cfg(test)]
        super::exchange::streaming_022::actual_coin(coin);
        // All feasible jobs contribute to coin; elapsed work time remains the divisor.
        jobs.into_iter().min_by(|(_,_,a,x),(_,_,b,y)|{
            #[cfg(test)]
            super::exchange::streaming_022::new_comparison();
            self.worth(coin,*a,*x,*b,*y)
        }).map(|(_,step,o,_)|(step,o))
    }

    pub(super) fn heap(&self,g:Good)->bool{
        self.trips.heap(self,g)
    }

    fn expected(&self,r:&Recipe,skill:i64,product:Good)->bool{
        let Some(o)=r.outputs.iter().find(|o|self.products.name(product)==o.resource) else{return false;};
        yield_per_batch(self.parameters,self.scale,r,skill,o.qty)>0
    }

    // 只从已知的本聚落原料堆和工具中判断能否供货。
    fn possible_recipe(&self,r:&Recipe,skill:i64,product:Option<Good>)->bool{
        // 没有明确收购消息时，家中的口粮不作为专程去外地找买家的依据。
        if product.is_none()&&r.inputs.iter().filter(|group|group.iter().all(|o|o.consumed)).any(|group|
            !group.iter().flat_map(|o|&o.items).any(|it|self.products.physical.get(it).is_some_and(|&g|self.heap(g)))){return false;}
        let wanted=product.map(|g|self.products.name(g));
        r.outputs.iter().filter(|o|wanted.is_none_or(|name|name==o.resource)).any(|o|{
            let g=self.products.id[&o.resource];
            self.expected(r,skill,g)&&self.ingredients(r,&mut vec![g])
        })
    }

    fn source_path(&self,g:Good,path:&mut Vec<Good>)->bool{
        if path.contains(&g){return false;}
        if self.heap(g)||self.goods.lots(self,g).has||self.for_money_sale(g){return true;}
        if !self.products.made[g.0]{return false;}
        path.push(g);
        let feasible=self.craft().iter().any(|(_,r,s)|self.expected(r,*s,g)&&self.ingredients(r,path));
        path.pop();
        feasible
    }

    fn ingredients(&self,r:&Recipe,path:&mut Vec<Good>)->bool{
        let mut used=false;
        for group in r.inputs.iter().filter(|g|g.iter().all(|x|x.consumed)){
            used=true;
            if !group.iter().flat_map(|o|&o.items).any(|k|self.products.physical.get(k).is_some_and(|&g|self.source_path(g,path))){return false;}
        }
        used&&self.station(r,self.town).is_some()
    }

    fn can_supply(&self,g:Good)->bool{
        self.heap(g)||self.products.made[g.0]&&self.craft().iter().any(|(_,r,s)|self.possible_recipe(r,*s,Some(g)))
    }

    // 只为本人愿意接、能按时交的第一张单估耗材。已有的替代品也留用，求购时再减库存。
    pub(super) fn materials(&self)->Vec<(Good,i128)>{
        let mut required=Vec::<(Good,i128)>::new();
        if self.craft().is_empty()||!self.order_active{return required;}
        for &(g,n,t) in self.recall.orders(){
            if !self.actionable(g,t)||self.stock(g)>=n+self.reserve_goods(g){continue;}
            let Some((_,r,s))=self.craft().iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(g))) else{continue;};
            // 旧行情可以自己备货。花钱求料要有眼前来得及做完、送回的单。
            let Some(station)=self.station(r,self.local_town) else{continue;};
            let travel=station.map_or(0,|t|t.minutes as i128*2);
            let name=self.products.name(g);
            let Some(out)=r.outputs.iter().find(|o|o.resource==name) else{continue;};
            let have=self.carried(name);
            let Some(batches)=self.view.offers.iter().find_map(|o|{
                let qty=i128::from(o.want_qty);
                if o.mine||o.reply||o.busy||o.goods.want!=g||qty<=have{return None;}
                let run=self.parameters.production(self.scale,r,*s,out.qty,qty-have)?;
                let total=travel+i128::from(run.minutes);
                let safe=self.earnings_safe(i64::try_from(total).ok()?);
                let paid=self.may_sell(Order::seen(self,o),&[(g,run.expected-qty)],i64::try_from(total).ok()?);
                #[cfg(test)]
                if self.view.body.needs.iter().any(super::critical)&&(!safe||!paid){
                    eprintln!("MATERIAL-030C {}",serde_json::json!({"id":self.view.id,"good":name,"travel":travel,
                        "work":run.minutes,"total":total,"life":self.view.body.lifetime(self.day,false),"safe":safe,
                        "paid":paid,"ask":self.ask(name,o.give,qty),"bid":o.qty}));
                }
                if total>=i128::from(o.expires-self.view.minute)||!safe{return None;}
                paid.then_some(run.batches)
            }) else{continue;};
            for group in r.inputs.iter().filter(|group|group.iter().all(|x|x.consumed)){
                let mut options=group.iter().flat_map(|o|o.items.iter().filter_map(|item|
                    self.products.physical.get(item).map(|&k|(k,i128::from(o.qty)*i128::from(batches)))));
                if let Some((k,q))=options.clone().find(|(k,q)|self.stock(*k)>=*q)
                    .or_else(||options.find(|(k,_)|self.source_path(*k,&mut vec![g]))){
                    self.require_input(k,q,&mut vec![g],&mut required);
                }
            }
            break;
        }
        required
    }

    fn require_input(&self,g:Good,n:i128,path:&mut Vec<Good>,out:&mut Vec<(Good,i128)>){
        if path.contains(&g){return;}
        let short=n-self.stock(g);
        if short>0&&!self.heap(g)&&!self.for_money_sale(g){
            if let Some((_,r,s))=self.craft().iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(g))){
                let qty=r.outputs.iter().find(|o|o.resource==self.products.name(g)).unwrap().qty;
                if let Some(run)=self.parameters.production(self.scale,r,*s,qty,short){
                    path.push(g);
                    for group in &r.inputs{
                        if let Some((k,count))=group.iter().filter(|i|i.consumed).flat_map(|i|i.items.iter().map(move |it|(it,i.qty)))
                            .find_map(|(it,n)|self.products.physical.get(it).copied().filter(|k|self.source_path(*k,path)).map(|k|(k,n))){
                            self.require_input(k,i128::from(count)*i128::from(run.batches),path,out);
                        }
                    }
                    path.pop();
                    return;
                }
            }
        }
        if let Some((_,need))=out.iter_mut().find(|(id,_)|*id==g){*need+=n;}
        else{out.push((g,n));}
    }

    fn buyer(&self)->bool{
        let at=self.view.minute;
        self.order_active||
            self.recall.markets.iter().any(|m|Some(m.key)==self.recall.market&&m.time.fresh(self.parameters,at)&&
                m.value.bids.iter().any(|&(g,n)|n>0&&self.can_supply(g)))
    }

    pub(super) fn visit(&self)->bool{
        !self.has_money()&&self.can_gather||self.buyer()||self.craft().iter().any(|(_,r,s)|self.possible_recipe(r,*s,None))
    }

    // 离家前先核实整条链的原料。只有市集现货时仍可求购，但手头尚不能
    // 动工，不能在每次决定时拿起一只盛器又因上游缺料而放回。
    fn provisioned(&self,r:&Recipe,batches:i64,path:&mut Vec<Good>)->bool{
        r.inputs.iter().filter(|g|g.iter().all(|o|o.consumed)).all(|group|group.iter().any(|o|{
            let required=i128::from(o.qty)*i128::from(batches);
            o.items.iter().any(|it|{
                let Some(&g)=self.products.physical.get(it) else{return false};
                if path.contains(&g){return false;}
                let name=self.products.name(g);
                if self.carried(name)>=required{return true;}
                if self.goods.lots(self,g).stored{
                    return self.surplus_of(g)>=required&&self.pickups(name,required-self.carried(name),Pickup::FullBatch).is_some();
                }
                if self.heap(g){return true;}
                path.push(g);
                let make=self.craft().iter().any(|(_,recipe,skill)|{
                    let Some(out)=recipe.outputs.iter().find(|v|v.resource==name) else{return false};
                    let Some(run)=self.parameters.production(self.scale,recipe,*skill,out.qty,required-self.carried(name)) else{return false};
                    self.provisioned(recipe,run.batches,path)
                });
                path.pop();
                make
            })
        }))
    }

    pub(super) fn supply(&self)->Option<Plan>{
        for &(key,qty,t) in self.recall.orders(){
            if !self.actionable(key,t){continue;}
            let name=self.products.name(key);
            let bulk=self.goods.lots(self,key).sale;
            let short=qty-bulk.min(self.stock(key)-self.reserve_goods(key));
            // 加工会先扣料，不能将原料和产物视为同时背在身上。
            if short<=0||!self.products.made[key.0]&&self.unslowed(name,1)<1{continue;}
            let spare=self.goods_spare(key);
            if spare>0&&self.stalled(key,spare){continue;}
            // 只取回卸下的非食用余货。家用口粮由 market_trip 另算。
            if spare>bulk{
                if let Some((step,_))=self.pickups(name,short.min(spare-bulk),Pickup::ForSale){return Some(step);}
            }
            if let Some((k,r,s))=self.craft().iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(key))){
                if self.stock(key)>=qty&&self.margin(key).next().is_some(){continue;}
                if self.view.site==self.home&&!self.provisioned(r,1,&mut vec![key]){continue;}
                if let Some((step,_))=self.produce(k,r,*s,name,None){return Some(step);}
            }else if let Some(step)=self.gather(name,short){return Some(step);}
        }
        None
    }

    // 出发与到集询价用同一条件，家人缺柴不等于本人也要跑一趟。
    pub(super) fn should_bid(&self,g:Good)->bool{
        let fuel=self.products.fuel[g.0];
        if fuel&&self.heap(g){return false;}
        if fuel||self.usage.rules.get(self.products.name(g)).is_some_and(|r|r.into.is_empty()){
            return self.hours.1.is_some()&&self.recall.wants.iter().any(|&(k,_)|k==g);
        }
        true
    }

    pub(super) fn market_trip(&self,intent:&mut Intent,felt:bool,broke:bool,shopping:&[(usize,i64)],close:Option<i64>)->Option<Plan>{
        let market=self.recall.market?;
        let v=&self.view;
        let (demand,supply)=self.recall.market_evidence(self.parameters,v.minute);
        let open=close.is_some();
        if !open&&!demand&&!supply{return None;}
        let journey=self.market_only.as_ref().or_else(||self.trips.iter().find(|t|t.site==market));
        let buy=||{
            if !self.has_money(){return None;}
            let missing=!felt&&open&&self.recall.wants.iter().chain(self.kin().iter().flat_map(|k|&k.wants)).any(|&(g,_)|{
                self.should_bid(g)&&self.lacks(g)>0
            });
            if !missing&&(shopping.is_empty()||!open&&!supply){return None;}
            self.depart(journey?,shopping)
        };
        if felt&&!broke||!open&&!demand{return buy();}
        let mut fetch=None;
        let mut home=false;
        if self.location==market||journey.is_some_and(|t|self.affords(t.minutes)){
            for &(g,_) in self.pantry(){
                let name=self.products.name(g);
                let it=self.items.at(g.0);
                if !it.trade||it.medium{continue;}
                let food=!it.supply[&v.body.species].is_empty();
                if !food&&(!open||self.order_qty(g)==0){continue;}
                let spare=self.sale_surplus(g);
                // 销售余量已扣同一份家仓目标，只带真正超出的部分。
                if spare<=0||self.stalled(g,spare){continue;}
                let carried=v.lots.iter().any(|(k,l)|l.good==Some(g)&&self.sale_lot(k,l));
                if carried{
                    if self.location==market{intent.stall.push((g,spare as i64));}
                    else{return self.depart(journey?,&[]);}
                }else if v.site==self.home{
                    let qty=if food{spare}else{spare.min(self.order_qty(g))};
                    if fetch.is_none(){fetch=self.pickups(name,qty,Pickup::ForSale).map(|(step,_)|step);}
                }else if !home&&self.unslowed(name,1)>0{
                    home=v.recalled.iter().any(|(place,o)|Some(*place)==self.residence&&
                        (o.stored.iter().any(|l|l.spendable&&l.resource==name)||o.household.iter().any(|(k,q)|*k==g&&*q>0)));
                }
            }
        }
        if !intent.stall.is_empty(){return None;}
        if home{return self.trips.iter().find(|t|t.place==self.home).map(Self::go);}
        if fetch.is_some(){return fetch;}
        if let Some(step)=buy(){return Some(step);}
        let trip=journey?;
        if open&&(if broke{self.buyer()}else{self.visit()}){return self.depart(trip,&[]);}
        None
    }
}

#[cfg(test)]
mod goods_path_tests{
    use super::*;
    use crate::day0::Day0;
    use std::path::Path;

    // 原扫描和递归独立保留。退场条件与 GoodsIndex 的测试对拍相同。
    fn heap(b:&Belief<'_>,g:Good)->bool{
        if !(b.products.solid[g.0]||b.products.vessel[g.0])||b.town.is_none(){return false;}
        let name=b.products.name(g);
        b.view.here.iter().any(|s|s.row.product==name&&s.available>0)||
            b.trips.iter().any(|t|t.town==b.town&&t.products.contains(&name))
    }
    fn source(b:&Belief<'_>,g:Good,path:&mut Vec<Good>,cycles:&mut usize)->bool{
        if path.contains(&g){*cycles+=1;return false;}
        if heap(b,g)||b.view.lots.iter().any(|(_,l)|l.good==Some(g))||
            b.view.offers.iter().any(|o|!o.mine&&!o.busy&&o.goods.give==g&&o.goods.wants_money){return true;}
        if !b.products.made[g.0]{return false;}
        path.push(g);
        let answer=b.craft().iter().any(|(_,r,s)|b.expected(r,*s,g)&&ingredients(b,r,path,cycles));
        path.pop();
        answer
    }
    fn ingredients(b:&Belief<'_>,r:&Recipe,path:&mut Vec<Good>,cycles:&mut usize)->bool{
        let mut used=false;
        for group in r.inputs.iter().filter(|g|g.iter().all(|x|x.consumed)){
            used=true;
            if !group.iter().flat_map(|o|&o.items).any(|k|b.products.physical.get(k)
                .is_some_and(|&g|source(b,g,path,cycles))){return false;}
        }
        used&&b.station(r,b.town).is_some()
    }
    fn supply(b:&Belief<'_>,g:Good,cycles:&mut usize)->bool{
        heap(b,g)||b.products.made[g.0]&&b.craft().iter().any(|(_,r,s)|{
            r.outputs.iter().any(|o|{
                let k=b.products.id[&o.resource];
                k==g&&b.expected(r,*s,k)&&ingredients(b,r,&mut vec![k],cycles)
            })
        })
    }

    #[test]
    fn goods_index_keeps_path_sensitive_recipe_cycles(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let recipes=day.initial.county["recipes"].clone();
        let c=County::take(&mut day).unwrap();
        let mut game=Game::new(&c);
        game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let mut blocked=0;
        let mut witnessed=0;
        for id in c.residents.keys(){
            // 真实 Day0 配方不变：先查空路径，再查含自己的路径，再查空路径。
            let mut real=game.projected(&c,id).unwrap();
            real.craft=std::cell::OnceCell::from(game.available_crafts(&c,id));
            for (i,_) in c.products.names.iter().enumerate(){
                let g=Good(i);
                for initial in [vec![],vec![g],vec![]]{
                    let (mut old,mut new)=(initial.clone(),initial.clone());
                    let answer=source(&real,g,&mut old,&mut 0);
                    assert_eq!(real.source_path(g,&mut new),answer);
                    assert_eq!(new,initial);
                    assert_eq!(old,initial);
                }
                if real.source_path(g,&mut vec![]){blocked+=1;assert!(!real.source_path(g,&mut vec![g]));}
                assert_eq!(real.can_supply(g),supply(&real,g,&mut 0));
            }
            // msg_c17af73987e0 的书面裁定：只在本单测克隆真实 Recipe，改一条消耗边。
            // 从已知配方的实际依赖 A -> B 选两个节点，不按物品或配方名称特判。
            for &(a_name,a_recipe,_) in real.craft(){
                for output in &a_recipe.outputs{
                    let a=c.products.id[&output.resource];
                    if heap(&real,a)||real.view.lots.iter().any(|(_,l)|l.good==Some(a))||real.for_money_sale(a){continue;}
                    let Some(b)=a_recipe.inputs.iter().filter(|group|group.iter().all(|o|o.consumed))
                        .flat_map(|group|group.iter()).flat_map(|o|&o.items)
                        .filter_map(|it|c.products.physical.get(it).copied()).find(|&b|b!=a&&c.products.made[b.0]&&
                            !heap(&real,b)&&!real.view.lots.iter().any(|(_,l)|l.good==Some(b))&&!real.for_money_sale(b)) else{continue};
                    let Some(&(b_name,_,_))=real.craft().iter().find(|(_,r,_)|r.outputs.iter().any(|o|c.products.id[&o.resource]==b)) else{continue};
                    let mut back:Recipe=serde_json::from_value(recipes[b_name].clone()).unwrap();
                    let edge=back.inputs.iter_mut().filter(|group|group.iter().all(|o|o.consumed))
                        .flat_map(|group|group.iter_mut()).find(|o|o.items.len()==1).unwrap();
                    edge.items[0]=c.products.item[a.0].clone();
                    let mut cycle=game.projected(&c,id).unwrap();
                    cycle.craft=std::cell::OnceCell::from(game.available_crafts(&c,id));
                    cycle.craft.get_mut().unwrap().iter_mut().find(|(name,_,_)|*name==b_name).unwrap().1=&back;
                    let mut hits=0;
                    for g in [a,b]{
                        for initial in [vec![],vec![a],vec![b],vec![]]{
                            let (mut old,mut new)=(initial.clone(),initial.clone());
                            let answer=source(&cycle,g,&mut old,&mut hits);
                            assert_eq!(cycle.source_path(g,&mut new),answer);
                            assert_eq!(new,initial);
                            assert_eq!(old,initial);
                        }
                        assert_eq!(cycle.can_supply(g),supply(&cycle,g,&mut hits));
                    }
                    // 空路径必须真的沿 A -> B -> A 到达阻断点，不能仅靠预填 path 命中。
                    let mut empty_hits=0;
                    assert!(!source(&cycle,a,&mut vec![],&mut empty_hits));
                    assert!(empty_hits>0&&hits>empty_hits);
                    assert!(!cycle.source_path(a,&mut vec![]));
                    println!("GOODS-CYCLE {id} {a_name} {b_name} empty_path_hits={empty_hits}");
                    witnessed+=1;
                    break;
                }
                if witnessed>0{break;}
            }
            if witnessed>0{break;}
        }
        assert!(blocked>0&&witnessed>0);
        println!("GOODS-PATH real_blocked={blocked} cyclic_fixtures={witnessed}");
    }
}

#[cfg(test)]
#[test]
fn wet_chain_prepares_vessel_intermediate_and_liquid(){
    use crate::day0::Day0;
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (recipe,r,intermediate,water)=c.recipes.iter().find_map(|(name,r)|{
        let goods:Vec<_>=r.inputs.iter().flatten().filter(|o|o.consumed).flat_map(|o|o.items.iter())
            .filter_map(|k|c.products.physical.get(k)).copied().collect();
        let mid=goods.iter().find(|k|c.products.made[k.0]&&!c.products.vessel[k.0])?;
        let wet=goods.iter().find(|k|c.products.vessel[k.0])?;
        Some((name,r,c.products.name(*mid),c.products.name(*wet)))
    }).unwrap();
    let product=&r.outputs[0].resource;
    let plan=|g:&Game,id:&str|{
        let mut b=g.projected(&c,id).ok()?;
        b.craft=std::cell::OnceCell::from(g.available_crafts(&c,id));
        g.routes(&c,id,&mut b);
        let skill=b.craft().iter().find(|(name,_,_)|*name==recipe.as_str())?.2;
        let (Plan::Start(action,dt),_)=b.produce(recipe,r,skill,product,None)? else{return None};
        Some((action,dt))
    };
    let id=c.residents.keys().filter(|id|g.actors()[*id].able(&c)&&plan(&g,id).is_some())
        .max_by_key(|id|g.actors()[*id].body.capacity).unwrap();
    let initial=g.ledger().opening_totals(&c).unwrap();
    let mut draw=false;
    for _ in 0..20{
        let (action,dt)=plan(&g,id).expect("known chain must have a next action");
        println!("WET-PLAN {id} {}",serde_json::to_value(&action).unwrap());
        let final_step=matches!(&action,Action::Craft{recipe:name,..} if name==recipe);
        if let Action::Work{stock,point,..}=&action{
            draw|=c.sources[point].iter().any(|row|row.stock==*stock&&row.product==water);
        }
        let due=g.minute+dt;
        if final_step{
            assert!(draw);
            assert!(g.ledger().production().get(intermediate).copied().unwrap_or_default()>0);
            let before=serde_json::to_value(g.ledger()).unwrap();
            let Action::Craft{recipe,batches,skill}=&action else{unreachable!()};
            g.begin(&c,id,Action::Craft{recipe:recipe.clone(),batches:*batches,skill:*skill},due).unwrap();
            g.interrupt(&c,id).unwrap();
            assert_eq!(serde_json::to_value(g.ledger()).unwrap(),before);
        }
        g.begin(&c,id,action,due).unwrap();
        g.advance(&c,due,Some(id)).unwrap();
        g.verify_invariants(&c).unwrap();
        assert_eq!(g.ledger().opening_totals(&c).unwrap(),initial);
        if final_step{
            for name in [water,intermediate]{assert!(g.metrics.transformed.iter().any(|(_,k,n)|k==name&&*n>0));}
            assert!(g.ledger().production().get(product).copied().unwrap_or_default()>0);
            return;
        }
    }
    panic!("cyclic preparation")
}
