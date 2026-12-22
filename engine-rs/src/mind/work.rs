use super::{Action,Belief,Game,County,Plan,Trip,UNIT,ratio,ceiling};
use crate::trade::Listing;
use crate::{body::curve,data::{Direction,Recipe},index::{Good,Site},memory::{Order,Trace},trade::Quote};

enum Pickup { Ingredient, FullBatch, ForSale }

#[derive(PartialEq,Eq,Debug,Copy,Clone)]
struct Margin{coin:Good,net:i128,minutes:i64,product:Good,seq:u64}

impl Margin{
    fn better(&self,other:&Self)->bool{
        // 不同币种间没有汇率。固定按计价物顺序，同币种先比单位工时再比总净收入。
        self.coin.cmp(&other.coin)
            .then_with(||(other.net*i128::from(self.minutes)).cmp(&(self.net*i128::from(other.minutes))))
            .then(other.net.cmp(&self.net)).then(self.product.cmp(&other.product)).then(self.seq.cmp(&other.seq)).is_lt()
    }
}

#[test]
fn profitable_batch_is_independent_of_order_sequence(){
    let a=Margin{coin:Good(1),net:2,minutes:60,product:Good(2),seq:2};
    let b=Margin{net:6,minutes:90,product:Good(3),seq:4,..a};
    let c=Margin{net:1,minutes:15,product:Good(4),seq:3,..a};
    let d=Margin{net:3,minutes:100,..a};
    let choose=|v:[Margin;4]|v.into_iter().reduce(|x,y|if y.better(&x){y}else{x});
    assert_eq!(choose([a,b,c,d]),Some(b));
    assert_eq!(choose([d,c,b,a]),Some(b));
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
    pub resume:Option<(usize,i64,Option<super::Choice>,Option<(Action,i64)>)>,
    pub sold:Option<super::AfterSale>,
    pub goal:Option<(Site,usize)>,
    pub gathering:Option<Good>,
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
    pub(super) fn order_update<'a>(&'a self,c:&'a County,id:&str,b:&mut Belief<'a>)
        ->Option<(Option<Order>,Vec<(Good,i128,Trace)>,Vec<(Order,Trace)>)>{
        let location=b.location;
        let now=b.view.minute;
        let market=b.recall.market==Some(location);
        let mut job=b.recall.job;
        if !market&&job.is_none(){return None;}
        let mut heard=Vec::<(Good,i128)>::new();
        let mut cash=Vec::new();
        let mut made=Vec::new();
        // jobSeen 查本人能看见的原单。挂单人暂时忙碌会阻止新接单，未撤的旧约仍在。
        if let Some(j)=job.as_mut().filter(|j|j.site==location){
            if let Some(o)=b.view.offers.iter().find(|o|!o.mine&&o.seq==j.seq){j.expires=o.expires;}
            else{job=None;}
        }
        for o in b.view.offers.iter().filter(|o|market&&!o.mine&&!o.reply&&!o.busy){
            if o.goods.wants_money{continue;}
            let g=o.goods.want;
            if o.goods.gives_money&&c.products.made[g.0]&&!b.craft.is_empty(){
                if !made.iter().any(|&(k,_)|k==g){
                    made.push((g,b.craft.iter().any(|(_,r,s)|b.expected(r,*s,g))));
                }
                if made.contains(&(g,true)){cash.push((Order::seen(b,o),Trace{minute:now,repeats:0}));}
            }
            match heard.binary_search_by_key(&g,|e|e.0){
                Ok(k)=>heard[k].1+=i128::from(o.want_qty),
                Err(k)=>heard.insert(k,(g,o.want_qty.into())),
            }
        }
        job=job.filter(|j|j.expires>now);
        let mut orders=b.recall.orders.clone();
        if market{
            // 同种求购共享同一份主观库存，只在归并后核一次余货。
            heard.retain(|(g,_)|c.products.solid[g.0]||c.products.made[g.0]||b.goods_spare(*g)>0);
            // 回场未见原单（包括已经成交或撤销）即从旧总量移走，不抹去同时听到的易物单。
            for (o,_) in &b.recall.cash_orders{
                if heard.binary_search_by_key(&o.want,|e|e.0).is_err(){
                    if let Ok(k)=orders.binary_search_by_key(&o.want,|e|e.0){orders[k].1-=i128::from(o.count);}
                }
            }
            let open=b.hours.1.is_some();
            orders.retain(|(g,n,t)|*n>0&&t.fresh(&c.parameters,now)&&
                (!open||heard.binary_search_by_key(g,|e|e.0).is_ok()||!prepared_food(b.products,&b.view,*g)&&b.goods_spare(*g)<=0));
            if !heard.is_empty(){
                for (g,qty) in heard{
                    let position=orders.binary_search_by_key(&g,|e|e.0);
                    let same=position.is_ok_and(|k|orders[k].1==qty&&b.actionable(g,orders[k].2));
                    let priced=made.contains(&(g,true));
                    if same&&!priced{continue;}
                    let available=if priced{b.ready_to_sell(g)>0}else{b.goods_spare(g)>0};
                    if !available{
                        if !priced&&!c.products.solid[g.0]&&!b.craft.iter().any(|(_,r,s)|b.expected(r,*s,g)){continue;}
                        if !b.routes_ready{self.routes(c,id,b);}
                        // 现金需求即使同量也须重验原料。现货、直接应单、易物仍各用原入口。
                        if priced&&!b.batch_source(g,&mut Vec::new()){
                            b.trace_batch(g,"no_batch_source");
                            let barter=b.view.offers.iter().filter(|o|!o.mine&&!o.reply&&!o.busy&&o.goods.want==g&&!o.goods.gives_money)
                                .map(|o|i128::from(o.want_qty)).sum::<i128>();
                            cash.retain(|(o,_)|o.want!=g);
                            if let Ok(k)=position{orders.remove(k);}
                            if barter>0&&b.can_supply(g){
                                let k=orders.partition_point(|x|x.0<g);
                                orders.insert(k,(g,barter,Trace{minute:now,repeats:0}));
                            }
                            continue;
                        }
                        if !priced&&!b.can_supply(g){continue;}
                    }
                    if priced{b.trace_batch(g,if available{"ready"}else{"batch_source"});}
                    if same{continue;}
                    let entry=(g,qty,Trace{minute:now,repeats:0});
                    match position{
                        Ok(k)=>orders[k]=entry,
                        Err(k)=>orders.insert(k,entry),
                    }
                }
            }
            cash.retain(|(o,_)|orders.binary_search_by_key(&o.want,|e|e.0).is_ok());
            cash.sort_unstable_by_key(|(o,_)|o.seq);
            // 数量和条款都没变时保留亲见时刻，不因每分钟重复看单重做投影。
            if cash.len()==b.recall.cash_orders.len()&&cash.iter().zip(&b.recall.cash_orders)
                .all(|((o,_),(old,t))|old==o&&t.fresh(&c.parameters,now)){
                cash.clone_from(&b.recall.cash_orders);
            }
            // 熟食收购离场时已从本集订单中删除，不随其他挂牌重新生效。
            let orders_changed=orders!=b.recall.orders;
            if orders_changed||cash!=b.recall.cash_orders{
                for (g,_,seen) in &mut orders{
                    if orders_changed||cash.iter().any(|(o,_)|o.want==*g){*seen=Trace{minute:now,repeats:0};}
                }
            }
        }else{cash.clone_from(&b.recall.cash_orders);}
        (job!=b.recall.job||orders!=b.recall.orders||cash!=b.recall.cash_orders).then_some((job,orders,cash))
    }
}

// 仅本次看单期间使用。每次试选替代原料都带上已占用的库存，失败时整个分支丢弃。
#[derive(Clone,Default)]
struct Batch<'a>{
    raw:std::collections::BTreeMap<Good,i128>,
    extra:std::collections::BTreeMap<Good,i128>,
    first:Option<(&'a str,&'a Recipe,i64,i64)>,
    minutes:i64,
    added_mass:i128,
}

impl<'a> Belief<'a>{
    pub(super) fn wants(&self,g:Good)->i128{
        self.recall.wants.iter().chain(self.kin.iter()
            .flat_map(|k|&k.wants)).filter(|(id,_)|*id==g).map(|(_,n)|*n as i128).max().unwrap_or(0)
    }
    pub(super) fn feeling(&self,resource:&str)->bool{
        let b=&self.view.body;
        b.needs.iter().enumerate().any(|(i,n)|n.severity>0&&n.feel.is_some_and(|t|n.severity>=t)
            &&self.nutrition_at(i,resource)>0)
    }
    pub(super) fn piece(&self,g:Good,i:usize)->i128{
        let b=&self.view.body;
        let need=&b.needs[i];
        if let Some((_,units))=self.nutrition.get(i).filter(|(id,_)|*id==need.id){
            let q=units[g.0];
            return if q>0{ratio(q,UNIT,need.reserve).max(0) as i128}else{0};
        }
        self.items[self.products.name(g)].supply[&b.species].get(&need.id)
            .map_or(0,|q|ratio(*q,UNIT,need.reserve).max(0) as i128)
    }

    fn over(&self,i:usize)->i128{
        let margins=self.margins.get_or_init(||vec![std::cell::OnceCell::new();self.daily.len()]);
        *margins[i].get_or_init(||{
            let stock=self.pantry.iter().map(|&(g,q)|self.piece(g,i)*q).sum::<i128>();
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

    pub(super) fn sale_lot(&self,key:&str,l:&crate::ledger::Lot)->bool{
        l.owner==self.view.id&&l.place.is_none()&&l.spendable&&!self.unavailable.contains(&key)
    }

    // 家户自留量只由全户的补给与工具需要决定。
    pub(super) fn reserve_goods(&self,g:Good)->i128{
        let mut wanted=self.wants(g);
        if self.recall.job.is_none()&&!self.products.container[g.0]{return wanted;}
        let item=&self.items[self.products.name(g)];
        if let Some(job)=self.recall.job.filter(|j|j.expires>self.view.minute&&j.want!=g){
            for r in self.recipes.values().filter(|r|r.outputs.iter().any(|o|o.resource==self.products.name(job.want))){
                for tool in r.inputs.iter().flatten().filter(|o|!o.consumed&&o.items.contains(&item.item)){
                    wanted=wanted.max(i128::from(tool.qty));
                }
            }
        }
        if item.fits.is_empty(){return wanted;}
        let sole=item.fits.keys().any(|r|{
            super::vessel::holds(item,r)>0&&self.items[r].supply[&self.view.body.species].iter().any(|(_,v)|*v>0)
                &&!self.pantry.iter().any(|&(k,n)|n>0&&k!=g&&super::vessel::holds(&self.items[self.products.name(k)],r)>0)
        });
        if sole{wanted.max(1)}else{wanted}
    }

    // 实际成交和报价再扣除本人此刻在路上离不开的一件，家里的器物不能替代。
    fn hand_limit(&self,g:Good,limit:i128)->i128{
        if limit<=0||!self.products.container[g.0]{return limit;}
        let name=self.products.name(g);
        let item=&self.items[name];
        let held=self.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.spendable&&l.owner==self.view.id);
        let last=item.fits.keys().any(|r|super::vessel::holds(item,r)>0&&self.feeling(r)&&
            !held.clone().any(|(_,l)|l.resource!=name&&self.items.get(&l.resource).is_some_and(|it|super::vessel::holds(it,r)>0)));
        if !last{return limit;}
        let carried=held.filter(|(_,l)|l.resource==name).map(|(_,l)|l.qty).sum::<i128>();
        limit.min((carried-1).max(0))
    }

    pub(super) fn ready_to_sell(&self,g:Good)->i128{
        self.hand_limit(g,self.surplus_of(g))
    }

    fn actionable(&self,g:Good,t:Trace)->bool{
        t.fresh(self.parameters,self.view.minute)&&current(self.products,&self.view,self.day,self.hours.1,g,t)
    }

    pub(super) fn order_qty(&self,g:Good)->i128{
        self.recall.orders.iter().find(|&&(k,_,t)|k==g&&self.actionable(g,t)).map_or(0,|&(_,qty,_)|self.recall.remaining_orders(g,qty,self.parameters,self.view.minute).max(0))
    }

    pub(super) fn sale_stock(&self,index:usize)->bool{
        let (key,l)=self.view.lots[index];
        if l.place.is_none(){return self.sale_lot(key,l);}
        l.spendable&&!self.filled.iter().any(|&(i,_)|i==index)
    }

    fn goods_spare(&self,g:Good)->i128{
        let name=self.products.name(g);
        let it=&self.items[name];
        if it.medium||!it.supply[&self.view.body.species].is_empty(){return 0;}
        let hand=self.view.lots.iter().enumerate().filter(|(i,(_,l))|l.resource==name&&self.sale_stock(*i)).map(|(_,(_,l))|l.qty).sum::<i128>();
        hand.min((self.stock(g)-self.reserve_goods(g)).max(0))
    }
    pub(super) fn pledged(&self,g:Good)->i128{
        if self.products.medium[g.0]{return 0;}
        let family=self.kin.iter().flat_map(|r|&r.asks).filter(|(k,_)|*k==g).map(|(_,n)|*n as i128);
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

    // 非食品工钱只抵本人已经登记的缺额、可核实的当批缺料，或近期卖过的货。
    // 同地有现钱可赚时，以同种钱的实收比较，不给没有行情的余货虚拟价格。
    pub(super) fn takes_goods_wage(&self,reward:Good,n:i64,deliver:Good,qty:i64,minutes:i64)->bool{
        let name=self.products.name(reward);
        if n<=0||self.products.medium[reward.0]||self.margin(reward).next().is_some()
            ||self.unslowed(name,n.into())<i128::from(n)||!self.affords(minutes)
            ||self.view.body.needs.iter().any(|need|need.feel.is_some_and(|f|need.severity>=f)){return false;}
        if self.recall.wants.iter().any(|&(k,q)|k==reward&&i128::from(q)>self.stock(k)+self.sought(k)){return true;}
        if self.materials().iter().any(|&(k,q)|k==reward&&self.batch_gap(k,q)>0){return true;}
        self.recall.deals.iter().rev().filter(|d|d.site==self.location&&d.sold&&d.item==name&&self.recent(d)).any(|d|{
            let coin=self.products.id[&d.currency];
            let gross=i128::from(n)*i128::from(d.amount)/i128::from(d.pieces);
            let alternative=self.view.offers.iter().filter(|q|!q.mine&&!q.reply&&!q.busy&&q.goods.give==coin
                &&q.goods.want==deliver&&q.want_qty<=qty&&q.expires-self.view.minute>minutes)
                .map(|q|i128::from(q.qty)*i128::from(qty)/i128::from(q.want_qty)).max().unwrap_or(0);
            let work=self.agreements.iter().filter(|r|r.status=="open"&&r.reward.resource==d.currency
                &&r.deliver.resource==self.products.name(deliver)&&r.deliver.qty<=qty&&r.duration>minutes)
                .map(|r|i128::from(r.reward.qty)).max().unwrap_or(0);
            gross>alternative.max(work)
        })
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
        self.kin.iter().flat_map(|r|&r.bids).filter(|(k,_)|*k==g).map(|(_,n)|*n as i128).sum()
    }
    pub(super) fn lacks(&self,g:Good)->i128{
        self.procurement_gap(g,self.wants(g)).max(0)
    }

    pub(super) fn procurement_gap(&self,g:Good,count:i128)->i128{
        let available=self.stock(g)+self.sought(g);
        if self.house_bids.is_empty(){return count-available;}
        // 同户为修补挂出的量最多冲抵修补目标，不截走另一份加工用料。
        let covered=self.house_bids.iter().filter(|(k,_)|*k==g).map(|&(_,q)|q).sum::<i128>();
        count-available-covered.min((self.wants(g)-available).max(0))
    }

    // 同户每笔明单最多抵一次。本人刚挂的公开单由对账原位续挂，私下议价时不会再发起采购。
    pub(super) fn batch_gap(&self,g:Good,units:i128)->i128{
        if units<=0{return self.lacks(g);}
        let bids=self.house_bids.iter().filter(|(k,_)|*k==g).map(|(_,n)|*n).sum::<i128>();
        let available=(self.stock(g)-self.pledged(g)).max(0);
        (self.wants(g)+units-available-self.sought(g)-bids).max(0)
    }

    // 仅当场易物有这条补充路径。净余量不含已承诺货物，补到自留目标便不再加分。
    pub(super) fn spot_barter(&self,o:Order)->bool{
        let give=i128::from(o.count);
        if self.products.medium[o.give.0]||self.products.medium[o.want.0]||o.give==o.want||
            self.free_at_source(self.products.name(o.give))||!self.can_sell_amount(o.want,give){return false;}
        let Some((gap,_))=self.shortage(o.give)else{return false;};
        let missing=gap-self.sought(o.give)-self.house_bids.iter().filter(|(g,_)|*g==o.give).map(|p|p.1).sum::<i128>();
        let available=self.ready_to_sell(o.want)-self.pledged(o.want);
        if !barter_share(o.qty.into(),missing,give,available){return false;}
        let price=|g:Good,coin:Good|{
            let name=self.products.name(g);
            let recent=self.recall.deals.iter().rev().find(|d|d.site==self.location&&d.item==name&&
                d.currency==self.products.name(coin)&&self.recent(d)).map(|d|(d.amount,d.pieces));
            recent.or_else(||self.view.offers.iter().find(|q|!q.mine&&!q.reply&&!q.busy&&q.cannot.is_none()&&
                q.expires>self.view.minute&&q.goods.give==g&&q.goods.want==coin).map(|q|(q.want_qty,q.qty)))
        };
        self.recall.currencies.iter().all(|&coin|{
            let Some(((p,n),(q,m)))=price(o.give,coin).zip(price(o.want,coin))else{return true;};
            barter_value(o.qty,p,n,o.count,q,m)
        })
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
        let Some(j)=self.recall.job.filter(|j|j.expires>self.view.minute) else{return false};
        j.want==g||self.recipes.values().any(|r|r.outputs.iter().any(|o|o.resource==self.products.name(j.want))
            &&r.inputs.iter().flatten().any(|o|o.items.contains(&self.items[self.products.name(g)].item)))
    }

    pub(super) fn stalled(&self,g:Good,spare:i128)->bool{
        self.recall.stall.iter().chain(self.kin.iter().flat_map(|r|&r.stall)).any(|(k,n)|*k==g&&*n as i128>=spare)
    }

    // 记得要交的成品会占用燃料。例如窑料既能烧饭又能供作坊，
    // 把备好的余料交回家，下一刻又会按同一张单取出。
    pub(super) fn preparing(&self,g:Good)->bool{
        if self.craft.is_empty()||!self.order_active{return false;}
        let item=&self.items[self.products.name(g)];
        self.craft.iter().any(|(_,r,_)|r.outputs.iter().any(|o|self.order_qty(self.products.id[&o.resource])>0)
            &&r.inputs.iter().flatten().any(|o|o.consumed&&o.items.iter().any(|it|it==&item.item||
                self.products.container[g.0]&&self.products.physical.get(it).is_some_and(|&need|
                    super::vessel::holds(item,self.products.name(need))>0))))
    }

    pub(super) fn fuel_for_home(&self,g:Good)->bool{
        self.products.fuel[g.0]&&self.order_qty(g)==0&&!self.job_uses(g)&&!self.preparing(g)
    }

    pub(super) fn deliver(&self)->Option<Plan>{
        let v=&self.view;
        self.residence?;
        let house=v.body.household.first()?;
        for (index,(key,l)) in v.lots.iter().enumerate(){
            if !l.for_home(v.id,&v.body,self.items,self.products)&&!(l.good.is_some_and(|g|self.products.fuel[g.0])&&l.can_put(v.id,self.parameters,self.products)){continue;}
            if l.good.is_some_and(|g|self.job_uses(g)){continue;}
            let kept=v.lots[..index].iter().filter(|(_,p)|p.resource==l.resource&&p.loose&&p.owner==v.id&&p.place.is_none())
                .map(|(_,p)|p.qty).sum::<i128>();
            let qty=if self.fuel_for_home(self.products.id[&l.resource]){l.qty}
                else{l.qty-(self.surplus(&l.resource)-kept).max(0)};
            #[cfg(test)]
            if qty>0{eprintln!("HOME {} at {} {} carried {} household {} spare {} delivery {}",
                v.id,v.minute,l.resource,l.qty,self.owned(&l.resource),self.surplus(&l.resource),qty);}
            if qty>0{return Some(Plan::Start(Action::Stow{direction:Direction::Put,owner:l.owner.clone(),
                key:(*key).clone(),qty:qty as i64,to:Some(house.clone())},self.minutes()));}
        }
        None
    }

    // sellTrip 在出发前和到家拿货时都只比较步速。容器余量由实际取用判定。
    pub(super) fn unslowed(&self,name:&str,limit:i128)->i128{
        self.unslowed_after(name,limit,0)
    }

    fn unslowed_after(&self,name:&str,limit:i128,extra:i128)->i128{
        let v=&self.view;
        let mass=self.items[name].mass;
        if limit<=0||mass<=0{return 0;}
        v.motion.unslowed(&self.parameters.speed,self.scale,self.carried_mass()+extra,mass,limit)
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

    fn go(t:&Trip<'_>)->Plan{
        Plan::Start(Action::Walk{place:t.place.into(),landing:t.landing.clone()},t.minutes)
    }
    fn carried(&self,name:&str)->i128{
        self.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.resource==name).map(|(_,l)|l.qty).sum()
    }

    // 只复核已选定的直接采收。加工会扣料，不能按成品与原料同时在手估算。
    pub(super) fn supply_tool(&self,c:&County,place:&str,gathering:Option<Good>)->Option<(Plan,i128)>{
        let (pick,mass)=self.pack_tool(c,place)?;
        if gathering.is_some_and(|g|self.unslowed_after(self.products.name(g),1,mass)<1){return None;}
        Some((pick,mass))
    }

    pub(super) fn pack_tool(&self,c:&County,place:&str)->Option<(Plan,i128)>{
        if self.residence!=Some(self.view.site){return None;}
        let rows=c.sources.get(place)?;
        for &(key,l) in &self.view.lots{
            if l.place.is_none()||l.instance.is_none()||!l.spendable{continue;}
            let Some(rule)=self.usage.rules.get(&l.resource) else{continue};
            if !rule.methods.iter().any(|m|rows.iter().any(|src|c.parameters.methods[m].kinds.contains(&src.kind))){continue;}
            if self.view.lots.iter().any(|(_,p)|p.place.is_none()&&p.resource==l.resource)
                ||self.picking.iter().any(|&(o,k,_)|o==l.owner&&k==key)||self.unslowed(&l.resource,1)<1{continue;}
            let pick=Plan::Start(Action::Stow{direction:Direction::Pick,owner:l.owner.clone(),key:key.clone(),qty:1,to:None},self.minutes());
            return Some((pick,i128::from(self.items[&l.resource].mass)));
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
        for &(g,n) in &self.recall.wants{
            let name=self.products.name(g);
            if !self.products.fuel[g.0]{continue;}
            let short=i128::from(n)-self.stock(g);
            if short>0&&self.routes_ready&&self.unslowed(name,1)>0{
                if let Some(step)=self.gather(name,short){return Some(step);}
            }
        }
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
            let &(mut draw,_,_,max)=self.harvest.iter().find(|(_,_,product,_)|*product==name)?;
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
                if job.is_none()&&self.view.site==self.home&&self.view.lots.iter().any(|(_,l)|l.place.is_some()&&l.good==Some(g))
                    &&self.surplus_of(g)<qty{return None;}
                if let Some((step,dt))=self.pickups(key,short,if job.is_some(){Pickup::FullBatch}else{Pickup::Ingredient}){
                    first.get_or_insert(step);
                    pickup_minutes=pickup_minutes.checked_add(dt)?;
                }else if job.is_some(){return None;}
                else if let Some(plan)=self.gather(key,short){return Some((plan,duration));}
                else{
                    return self.craft.iter().find_map(|(up,r,s)|self.make(up,r,*s,key,None,&mut path.clone()));
                }
            }
        }
        if let Some(o)=job{
            if !recipe.inputs.iter().any(|g|g.iter().all(|i|i.consumed))||!self.may_sell(o,&change,run.minutes){return None;}
        }
        let time=run.minutes.checked_add(out)?.checked_add(back)?.checked_add(pickup_minutes)?;
        let step=first.or_else(||station.map(Self::go)).unwrap_or_else(||Plan::Start(
            Action::Craft{recipe:name.into(),batches:run.first,skill},duration));
        Some((step,time))
    }

    pub(super) fn work_step(&self,o:Order)->Option<(Plan,i64)>{
        let name=self.products.name(o.want);
        if self.view.lots.iter().any(|(_,l)|l.place.is_none()&&l.resource==name&&l.qty>=o.count.into()){
            if self.recall.job.is_none()||!self.may_sell(o,&[(o.want,-(o.count as i128))],0){return None;}
            let t=self.trips.iter().find(|t|t.site==o.site)?;
            return Some((Self::go(t),t.minutes));
        }
        self.craft.iter().find_map(|(key,r,s)|self.produce(key,r,*s,name,Some(o)))
    }

    pub(super) fn work_order(&self)->Option<(Plan,Order)>{
        if self.recall.job.is_none()&&self.craft.is_empty(){return None;}
        let v=&self.view;
        if let Some(job)=self.recall.job{
            let (step,dt)=self.work_step(job)?;
            return (job.expires-v.minute>dt).then_some((step,job));
        }
        self.local_work(v.offers.iter().filter(|o|!o.mine&&!o.reply&&!o.busy&&self.products.made[o.goods.want.0])
            .map(|o|Order::seen(self,o)))
    }

    // 同一份投影、同一个地点的相同条款只核一次工料与往返。到期与比价仍逐原单按原顺序处理。
    fn local_work(&self,orders:impl Iterator<Item=Order>)->Option<(Plan,Order)>{
        let mut estimates=std::collections::BTreeMap::new();
        let key=|o:Order|(o.site,o.give,o.qty,o.want,o.count);
        let mut coin=None;
        let jobs:Vec<_>=orders.filter_map(|o|{
            let (_,dt)=estimates.entry(key(o)).or_insert_with(||self.work_step(o)).as_ref()?;
            if o.expires-self.view.minute<=*dt{return None;}
            if self.products.medium[o.give.0]&&coin.is_none_or(|g|o.give<g){coin=Some(o.give);}
            Some((o,*dt))
        }).collect();
        let (best,_)=jobs.into_iter().min_by(|(a,x),(b,y)|self.worth(coin,*a,*x,*b,*y))?;
        estimates.remove(&key(best))?.map(|(step,_)|(step,best))
    }

    pub(super) fn heap(&self,g:Good)->bool{
        if !(self.products.solid[g.0]||self.products.vessel[g.0])||self.town.is_none(){return false;}
        let name=self.products.name(g);
        self.view.here.iter().any(|s|s.row.product==name&&s.available>0)||
            self.trips.iter().any(|t|t.town==self.town&&t.products.contains(&name))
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
        r.outputs.iter().any(|o|{
            let g=self.products.id[&o.resource];
            product.is_none_or(|p|p==g)&&self.expected(r,skill,g)&&self.ingredients(r,&mut vec![g])
        })
    }

    fn source_path(&self,g:Good,path:&mut Vec<Good>)->bool{
        if path.contains(&g){return false;}
        if self.heap(g)||self.view.lots.iter().any(|(_,l)|l.good==Some(g))||
            self.view.offers.iter().any(|o|!o.mine&&!o.busy&&o.goods.give==g&&o.goods.wants_money){return true;}
        if !self.products.made[g.0]{return false;}
        path.push(g);
        let feasible=self.craft.iter().any(|(_,r,s)|self.expected(r,*s,g)&&self.ingredients(r,path));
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
        self.heap(g)||self.products.made[g.0]&&self.craft.iter().any(|(_,r,s)|self.possible_recipe(r,*s,Some(g)))
    }

    // 只问本人能否凑齐一批材料。采购前仍由 restock 核算总价、净收益和承诺。
    fn batch_source(&self,g:Good,path:&mut Vec<Good>)->bool{
        if self.heap(g){return true;}
        if path.contains(&g)||!self.products.made[g.0]{return false;}
        path.push(g);
        let possible=self.craft.iter().any(|(_,r,s)|{
            if !self.expected(r,*s,g)||self.station(r,self.town).is_none(){return false;}
            let mut bill=std::collections::BTreeMap::<Good,i128>::new();
            r.inputs.iter().filter(|group|group.iter().all(|o|o.consumed)).all(|group|group.iter().any(|o|{
                o.items.iter().any(|it|{
                    let Some(&k)=self.products.physical.get(it)else{return false;};
                    let home=self.view.recalled.iter().filter(|(site,obs)|Some(*site)==self.residence&&obs.goods_seen.fresh(self.parameters,self.view.minute))
                        .map(|(_,obs)|obs.household.iter().filter(|(key,_)|*key==k).map(|(_,n)|*n).sum::<i128>()
                            +obs.stored.iter().filter(|l|l.spendable&&l.resource==self.products.name(k)).map(|l|l.balance).sum::<i128>()).sum::<i128>();
                    let here=self.view.lots.iter().filter(|(_,l)|l.good==Some(k)&&l.spendable).map(|(_,l)|l.qty).sum::<i128>();
                    let gap=i128::from(o.qty)+self.reserve_goods(k)+self.pledged(k)-here-home;
                    if gap<=0||self.batch_source(k,path){return true;}
                    self.view.offers.iter().filter(|q|!q.mine&&!q.reply&&!q.busy&&q.goods.give==k&&q.goods.wants_money).any(|q|{
                        let coin=q.goods.want;
                        let Some(price)=self.visible_bill(k,coin,gap)else{return false;};
                        let total=bill.entry(coin).or_default();
                        if *total+price>self.free_cash(coin,&[(k,gap)]){return false;}
                        *total+=price;
                        true
                    })
                })
            }))
        });
        path.pop();
        possible
    }

    // 只为本人最近成交过、如今仍有买方且赶得及的整批补料。每笔净缺额须有眼前报价。
    fn restock(&self)->Option<Vec<(Good,i128)>>{
        let v=&self.view;
        if !self.has_money()||self.recall.deals.is_empty()||self.recall.job.is_some(){return None;}
        let mut best=None;
        let mut seen=std::collections::BTreeSet::new();
        for d in self.recall.deals.iter().rev().filter(|d|d.sold&&d.site==self.location&&self.recent(d)){
            let g=self.products.id[&d.item];
            let coin=self.products.id[&d.currency];
            if !self.products.made[g.0]||!seen.insert((g,coin))||self.ready_to_sell(g)>0{continue;}
            let Some((_,r,s))=self.craft.iter().find(|(_,r,s)|self.expected(r,*s,g))else{continue;};
            let Some(station)=self.station(r,self.local_town)else{continue;};
            let Some(out)=r.outputs.iter().find(|o|o.resource==d.item)else{continue;};
            let Some(run)=self.parameters.production(self.scale,r,*s,out.qty,1)else{continue;};
            let minutes=run.minutes+2*station.map_or(0,|t|t.minutes);
            if !self.affords(minutes)||self.hours.1.is_none_or(|close|close-v.minute<=minutes){continue;}
            let live=self.recall.cash_orders.iter().filter(|(o,t)|o.want==g&&o.give==coin&&o.expires-v.minute>minutes
                &&self.actionable(g,*t)&&v.offers.iter().any(|q|!q.mine&&!q.reply&&!q.busy&&Order::seen(self,q)==*o));
            let mut quantity=0;
            let mut gross=0;
            for (o,_) in live{
                if i128::from(o.count)+quantity>run.expected{continue;}
                quantity+=i128::from(o.count);
                gross+=i128::from(o.qty);
            }
            if quantity==0{continue;}
            gross=gross.min(i128::from(d.amount)*quantity/i128::from(d.pieces));
            let mut parts=Vec::<(Good,i128)>::new();
            let known=r.inputs.iter().filter(|group|group.iter().all(|o|o.consumed)).all(|group|{
                let mut choices=group.iter().flat_map(|o|o.items.iter().filter_map(|it|
                    self.products.physical.get(it).map(|&k|(k,i128::from(o.qty)))));
                let Some((k,n))=choices.clone().find(|(k,n)|self.surplus_of(*k)>=*n).or_else(||choices.find(|(k,_)|
                    v.offers.iter().any(|q|!q.mine&&!q.busy&&!q.reply&&q.goods.give==*k&&q.goods.want==coin)))else{return false;};
                if let Some((_,qty))=parts.iter_mut().find(|(key,_)|*key==k){*qty+=n;}else{parts.push((k,n));}
                true
            });
            if !known{continue;}
            let mut cost=0;
            let mut bill=0;
            let mut load=self.carried_mass();
            let viable=parts.iter().all(|&(k,n)|{
                if self.job_uses(k)||self.feeling(self.products.name(k)){return false;}
                let gap=self.batch_gap(k,n);
                let retained=n.min(self.stock(k));
                if retained>0&&self.surplus_of(k)-self.pledged(k)<retained{return false;}
                let Some((price,units))=self.reference(self.products.name(k),&d.currency)else{return false;};
                cost+=((n-gap).max(0)*price+units-1)/units;
                if gap==0{return true;}
                let Some(total)=self.visible_bill(k,coin,gap)else{return false;};
                bill+=total;
                cost+=total;
                load+=gap*i128::from(self.products.mass[k.0]);
                true
            });
            if !viable||bill==0||gross<=cost||load>i128::from(v.motion.capacity)||self.free_cash(coin,&parts)<bill{continue;}
            let rank=Margin{coin,net:gross-cost,minutes,product:g,seq:0};
            if best.as_ref().is_none_or(|(old,_)|rank.better(old)){best=Some((rank,parts));}
        }
        best.map(|(_,parts)|parts)
    }

    // 当前当面接活依旧可以易货。已成交过的现金货，先核整批预算。
    pub(super) fn materials(&self)->Vec<(Good,i128)>{
        let mut required=Vec::<(Good,i128)>::new();
        if self.craft.is_empty()||!self.order_active||self.view.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0)){return required;}
        if let Some(batch)=self.restock(){return batch;}
        for &(g,n,t) in &self.recall.orders{
            let n=self.recall.remaining_orders(g,n,self.parameters,self.view.minute);
            if n<=0||!self.actionable(g,t)||self.stock(g)>=n+self.reserve_goods(g){continue;}
            let Some((_,r,s))=self.craft.iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(g))) else{continue;};
            // 旧行情可以自己备货。花钱求料要有眼前来得及做完、送回的单。
            let Some(station)=self.station(r,self.local_town) else{continue;};
            let travel=station.map_or(0,|t|t.minutes as i128*2);
            let name=self.products.name(g);
            let Some(out)=r.outputs.iter().find(|o|o.resource==name) else{continue;};
            let have=self.carried(name);
            let Some(batches)=self.view.offers.iter().find_map(|o|{
                let qty=i128::from(o.want_qty);
                if o.mine||o.reply||o.busy||o.goods.want!=g||qty<=have{return None;}
                if o.goods.gives_money&&self.recall.deals.iter().any(|d|d.sold&&d.item==name&&self.recent(d)){return None;}
                let run=self.parameters.production(self.scale,r,*s,out.qty,qty-have)?;
                if travel+i128::from(run.minutes)>=i128::from(o.expires-self.view.minute){return None;}
                self.may_sell(Order::seen(self,o),&[(g,run.expected-qty)],run.minutes).then_some(run.batches)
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
        if short>0&&!self.heap(g)&&!self.view.offers.iter().any(|o|!o.mine&&!o.busy&&o.goods.give==g&&o.goods.wants_money){
            if let Some((_,r,s))=self.craft.iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(g))){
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
        !self.has_money()&&self.can_gather||self.buyer()||self.craft.iter().any(|(_,r,s)|self.possible_recipe(r,*s,None))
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
                if self.products.vessel[g.0]&&self.heap(g){return true;}
                if self.view.lots.iter().any(|(_,l)|l.place.is_some()&&l.good==Some(g)){
                    return self.surplus_of(g)>=required&&self.pickups(name,required-self.carried(name),Pickup::FullBatch).is_some();
                }
                if self.heap(g){return true;}
                path.push(g);
                let make=self.craft.iter().any(|(_,recipe,skill)|{
                    let Some(out)=recipe.outputs.iter().find(|v|v.resource==name) else{return false};
                    let Some(run)=self.parameters.production(self.scale,recipe,*skill,out.qty,required-self.carried(name)) else{return false};
                    self.provisioned(recipe,run.batches,path)
                });
                path.pop();
                make
            })
        }))
    }

    // 仅记录已经执行到的判据，不为追踪另算库存、价格或路线。
    fn trace_batch(&self,g:Good,stage:&str){
        if self.trace_focus{
            eprintln!("CASH-BATCH {}",serde_json::json!([self.view.minute,self.view.id,g,stage]));
        }
    }

    fn trace_input(&self,g:Good,k:Good,stage:&str){
        if self.trace_focus{
            self.trace_batch(g,stage);
            eprintln!("BATCH-INPUT {}",serde_json::json!([self.view.minute,self.view.id,g,k,stage]));
        }
    }

    // 原料都能实际拿到才算成本。未取得的中间品按制成所需的整批原料计价，
    // 多出的部分可以接着用，不把未售的副产物折成收入。
    fn batch_steps(&self,recipe:(&'a str,&'a Recipe,i64),run:&Production,path:&mut Vec<Good>,mut plan:Batch<'a>)->Option<Batch<'a>>{
        let (key,r,skill)=recipe;
        let travel=self.station(r,self.town)?.map_or(0,|t|t.minutes);
        let mut spent=0i128;
        for group in r.inputs.iter().filter(|group|group.iter().all(|o|o.consumed)){
            let (next,mass)=group.iter().flat_map(|o|o.items.iter().map(move |it|(it,o.qty))).find_map(|(it,n)|{
                let &g=self.products.physical.get(it)?;
                if path.contains(&g)||self.job_uses(g){return None;}
                let qty=i128::from(n)*i128::from(run.batches);
                let mass=qty.checked_mul(self.products.mass[g.0].into())?;
                let mut next=plan.clone();
                let extra=next.extra.entry(g).or_default();
                let take=qty.min(*extra);
                *extra-=take;
                let used=next.raw.get(&g).copied().unwrap_or(0);
                let spare=(self.surplus_of(g)-self.pledged(g)-used).max(0);
                let raw=spare.min(qty-take);
                if raw>0{next.raw.insert(g,used+raw);}
                let missing=qty-take-raw;
                if missing==0{return Some((next,mass));}
                if self.products.vessel[g.0]&&self.heap(g){
                    next.raw.insert(g,used+raw+missing);
                    return Some((next,mass));
                }
                // 每层须对应另一种可制造的产物，递归绝不超出本人掌握的工序数。
                if !self.products.made[g.0]||path.len()>=self.craft.len(){return None;}
                path.push(g);
                let made=self.craft.iter().find_map(|&up|{
                    let (_,parent,s)=up;
                    let out=parent.outputs.iter().find(|o|o.resource==self.products.name(g))?;
                    let batches=self.parameters.production(self.scale,parent,s,out.qty,missing)?;
                    let mut p=self.batch_steps(up,&batches,path,next.clone())?;
                    *p.extra.entry(g).or_default()+=batches.expected-missing;
                    Some((p,mass))
                });
                path.pop();
                made
            })?;
            plan=next;
            spent=spent.checked_add(mass)?;
        }
        let result=r.outputs.iter().try_fold(0i128,|m,o|m.checked_add((i128::from(o.qty)*i128::from(run.batches))
            .checked_mul(self.items[&o.resource].mass.into())?))?;
        plan.added_mass=plan.added_mass.checked_add((result-spent).max(0))?;
        plan.minutes=plan.minutes.checked_add(run.minutes)?.checked_add(travel.checked_mul(2)?)?;
        plan.first.get_or_insert((key,r,skill,run.first));
        Some(plan)
    }

    // 只为整批材料估算已知的一趟取用。远处必须有未失效的余量报告，到场按真实取用上限复核。
    fn liquid_trip(&self,g:Good,count:i128)->Option<(Plan,i64)>{
        let name=self.products.name(g);
        if count<=0||self.spare(name)<count||self.unslowed(name,count)<count{return None;}
        if let Some(&(mut d,_,_,limit))=self.harvest.iter().find(|(_,_,product,_)|*product==name){
            if i128::from(limit)<count{return None;}
            d.asked=i64::try_from(count).ok()?;
            let dt=ceiling(count.checked_mul(self.items[name].mass.into())?,self.parameters.methods[d.method].rate);
            return Some((Plan::Start(d.into(),dt),dt));
        }
        let mass=count.checked_mul(self.items[name].mass.into())?;
        self.trips.iter().filter(|t|t.town==self.town&&!t.hidden&&t.products.contains(&name)).filter_map(|t|{
            let rate=self.known_liquid.iter().find(|&&(site,k,have,_)|site==t.site&&g==k&&have>=count)?.3;
            let draw=ceiling(mass,rate);
            if draw>self.parameters.work_limit{return None;}
            Some((Self::go(t),t.minutes.checked_mul(2)?.checked_add(draw)?))
        }).min_by_key(|p|p.1)
    }

    fn upstream(&self,g:Good,recipe:(&'a str,&'a Recipe,i64),run:&Production,currency:&str,back:i64)->Option<(Plan,i64,i128)>{
        let mut path=vec![g];
        if !self.provisioned(recipe.1,run.batches,&mut path){return None;}
        let plan=self.batch_steps(recipe,run,&mut path,Batch::default())?;
        let mut minutes=plan.minutes.checked_add(back)?;
        let mut cost=0i128;
        let mut load=self.carried_mass().checked_add(plan.added_mass)?;
        let mut delta=Vec::new();
        let mut first=None;
        for (k,n) in plan.raw{
            let item=self.products.name(k);
            let Some((p,q))=self.reference(item,currency)else{self.trace_input(g,k,"upstream_price");return None;};
            if p<=0||q<=0{return None;}
            cost=cost.checked_add(n.checked_mul(p)?.checked_add(q-1)?/q)?;
            if self.products.vessel[k.0]{
                let usable=self.carried(item).min((self.surplus_of(k)-self.pledged(k)).max(0));
                if usable<n{
                    let missing=n-usable;
                    // 装运所需量须同时覆盖家庭自留的净缺口，不能把同一份液体同时算作自用和原料。
                    let reserve=self.shortage(k).map_or(0,|p|p.0);
                    let fetch=missing.checked_add(reserve)?;
                    let (step,dt)=self.liquid_trip(k,fetch)?;
                    let work=self.recall.deals.iter().rev().filter(|d|d.sold&&d.currency==currency&&self.recent(d))
                        .find_map(|d|self.craft.iter().find_map(|(_,r,skill)|{
                            let out=r.outputs.iter().find(|x|x.resource==d.item)?;
                            let time=self.parameters.craft_minutes(self.scale,r,*skill,1).ok()?;
                            liquid_cost(dt,d.amount,out.qty,d.pieces,time)
                        }))?;
                    cost=cost.checked_add(work)?;
                    minutes=minutes.checked_add(dt)?;
                    load=load.checked_add(fetch.checked_mul(i128::from(self.products.mass[k.0]))?)?;
                    if usable>0{delta.push((k,-usable));}
                    first.get_or_insert(step);
                    continue;
                }
            }
            delta.push((k,-n));
            let short=n-self.carried(item);
            if short>0{
                let (step,dt)=self.pickups(item,short,Pickup::FullBatch)?;
                minutes=minutes.checked_add(dt)?;
                first.get_or_insert(step);
                load=load.checked_add(short.checked_mul(i128::from(self.products.mass[k.0]))?)?;
            }
        }
        // 途中不降速才可沿用原路程估时。保守地按成品全部卖出核查家中余量。
        let m=self.view.motion;
        if cost==0||load>m.capacity.into()||m.speed(&self.parameters.speed,self.scale,load)<
            m.speed(&self.parameters.speed,self.scale,self.carried_mass())||!self.keeps(g,&delta){return None;}
        let (key,r,skill,batches)=plan.first?;
        let step=if let Some(step)=first{step}
            else if let Some(t)=self.station(r,self.town)?{Self::go(t)}
            else{Plan::Start(Action::Craft{recipe:key.into(),batches,skill},self.parameters.craft_minutes(self.scale,r,skill,batches).ok()?)};
        Some((step,minutes,cost))
    }

    // 同一货种的整批只估一次。原单不能拆分，按单价与单号累计本趟能交的件数。
    fn priced_batch(&self)->Option<Plan>{
        if self.recall.cash_orders.is_empty()||self.recall.job.is_some()||self.hours.1.is_none(){return None;}
        let v=&self.view;
        let market=self.recall.market?;
        let trip=self.market_only.as_ref().or_else(||self.trips.iter().find(|t|t.site==market));
        let back=if self.location==market{0}else{trip?.minutes};
        let mut demand=std::collections::BTreeMap::<_,Vec<_>>::new();
        for &(o,t) in &self.recall.cash_orders{
            if o.site!=market||o.expires-v.minute<=back||!self.actionable(o.want,t){continue;}
            if self.location==market&&!v.offers.iter().any(|q|!q.mine&&!q.reply&&!q.busy&&Order::seen(self,q)==o){continue;}
            demand.entry((o.want,o.give)).or_default().push(o);
        }
        let mut best=None;
        for ((g,coin),mut bids) in demand{
            let name=self.products.name(g);
            let spare=(self.ready_to_sell(g)-self.pledged(g)).max(0);
            if spare>0&&self.stalled(g,spare)||self.feeling(name){self.trace_batch(g,"stalled_or_needed");continue;}
            bids.sort_unstable_by(|a,b|(i128::from(b.qty)*i128::from(a.count)).cmp(&(i128::from(a.qty)*i128::from(b.count))).then(a.seq.cmp(&b.seq)));
            let currency=self.products.name(coin);
            let mut consider=|step:Plan,minutes:i64,units:i128,cost:i128,upstream:bool|{
                let arrive=v.minute.checked_add(minutes)?;
                if arrive>=self.hours.1?||!self.affords(minutes){self.trace_batch(g,"return_time");return None;}
                let mut left=units;
                let mut gross=0i128;
                for o in &bids{
                    if o.expires<=arrive||i128::from(o.count)>left{continue;}
                    if upstream&&!self.recall.cash_orders.iter().any(|(seen,t)|seen==o&&t.fresh(self.parameters,arrive)){continue;}
                    gross+=i128::from(o.qty);
                    left-=i128::from(o.count);
                    if left==0{break;}
                }
                if gross<=cost{self.trace_batch(g,"no_margin");return None;}
                let rank=Margin{coin,net:gross-cost,minutes:minutes.max(1),product:g,seq:bids[0].seq};
                if best.as_ref().is_none_or(|(old,_)|rank.better(old)){best=Some((rank,step));}
                Some(())
            };
            let hand=v.lots.iter().filter(|(k,l)|l.good==Some(g)&&self.sale_lot(k,l)).map(|(_,l)|l.qty).sum::<i128>().min(spare);
            if bids.iter().any(|o|i128::from(o.count)<=spare){
                if self.location==market{continue;}
                // 已有整批余货时优先带货，不再为了同一单追加生产。
                let available=self.unslowed(name,spare-hand);
                let ready=hand+available;
                if !bids.iter().any(|o|i128::from(o.count)<=ready){continue;}
                let value=self.reference(name,currency).or_else(||self.input_cost(name,currency,1,true).map(|p|(p,1)));
                let Some((price,units))=value.filter(|(price,_)|*price>0) else{continue;};
                let gross=bids.iter().find(|o|i128::from(o.count)<=ready).unwrap();
                if price.checked_mul(gross.count.into()).is_none_or(|cost|i128::from(gross.qty)*units<cost){continue;}
                if available>0{
                    if let Some((step,dt))=self.pickups(name,available,Pickup::ForSale){consider(step,back+dt,ready,0,false);}
                }else if let Some(step)=trip.and_then(|t|self.depart(t,&[])){consider(step,back,hand,0,false);}
                continue;
            }
            for &(key,r,skill) in &self.craft{
                let Some(out)=r.outputs.iter().find(|o|o.resource==name)else{continue;};
                let Some(run)=self.parameters.production(self.scale,r,skill,out.qty,1)else{continue;};
                let Some(station)=self.station(r,self.town)else{self.trace_batch(g,"station");continue;};
                let floor=run.minutes+back+station.map_or(0,|t|2*t.minutes);
                if !bids.iter().any(|o|o.expires-v.minute>floor&&i128::from(o.count)<=run.expected){self.trace_batch(g,"deadline_or_yield");continue;}
                let mut load=self.carried_mass();
                let mut spent=0;
                let mut cost=0;
                let inputs=r.inputs.iter().filter(|group|group.iter().all(|i|i.consumed));
                let mut delta=vec![(g,run.expected)];
                let mut missing_input=false;
                let enough=inputs.into_iter().all(|group|{
                    let selected=group.iter().flat_map(|o|o.items.iter().map(move |it|(it,i128::from(o.qty))))
                        .find_map(|(it,n)|{
                            let &k=self.products.physical.get(it)?;
                            let item=self.products.name(k);
                            if self.surplus_of(k)-self.pledged(k)<n||self.job_uses(k){
                                missing_input|=self.products.made[k.0]||self.products.vessel[k.0];
                                self.trace_input(g,k,"not_spare");return None;
                            }
                            let Some((price,units))=self.reference(item,currency)else{self.trace_input(g,k,"input_price");return None;};
                            Some((k,n,(n*price+units-1)/units))
                        });
                    let Some((k,n,price))=selected else{return false;};
                    cost+=price;
                    load+=(n-self.carried(self.products.name(k))).max(0)*i128::from(self.products.mass[k.0]);
                    spent+=n*i128::from(self.products.mass[k.0]);
                    delta.push((k,-n));
                    true
                });
                if !enough&&missing_input{
                    if let Some((step,time,bill))=self.upstream(g,(key,r,skill),&run,currency,back){
                        consider(step,time,run.expected,bill,true);
                        continue;
                    }
                }
                let result_mass=r.outputs.iter().map(|o|i128::from(o.qty)*i128::from(self.items[&o.resource].mass)).sum::<i128>();
                if !enough||cost<=0||load+(result_mass-spent).max(0)>i128::from(v.motion.capacity)
                    ||!self.keeps(g,&delta)||!self.provisioned(r,1,&mut vec![g]){self.trace_batch(g,"batch_constraints");continue;}
                if let Some((step,dt))=self.produce(key,r,skill,name,None){
                    consider(step,dt+back+station.map_or(0,|t|t.minutes),run.expected,cost,false);
                }else{self.trace_batch(g,"produce");}
            }
        }
        best.map(|(_,step)|step)
    }

    pub(super) fn supply(&self)->Option<(Plan,Option<Good>)>{
        if let Some(step)=self.priced_batch(){return Some((step,None));}
        for &(key,qty,t) in &self.recall.orders{
            if !self.actionable(key,t){continue;}
            // 已逐单估过的现金需求不在无价的易货分支重试。
            let qty=qty-self.recall.cash_orders.iter().filter(|(o,_)|o.want==key).map(|(o,_)|i128::from(o.count)).sum::<i128>();
            if qty<=0{continue;}
            let name=self.products.name(key);
            let bulk=self.view.lots.iter().filter(|(k,l)|l.resource==name&&self.sale_lot(k,l)).map(|(_,l)|l.qty).sum::<i128>();
            let short=qty-bulk.min(self.stock(key)-self.reserve_goods(key));
            // 加工会先扣料，不能将原料和产物视为同时背在身上。
            if short<=0||!self.products.made[key.0]&&self.unslowed(name,1)<1{continue;}
            let spare=self.goods_spare(key);
            if spare>0&&self.stalled(key,spare){continue;}
            // 只取回卸下的非食用余货。家用口粮由 market_trip 另算。
            if spare>bulk{
                if let Some((step,_))=self.pickups(name,short.min(spare-bulk),Pickup::ForSale){return Some((step,None));}
            }
            if let Some((k,r,s))=self.craft.iter().find(|(_,r,s)|self.possible_recipe(r,*s,Some(key))){
                if self.stock(key)>=qty&&self.margin(key).next().is_some(){continue;}
                if self.view.site==self.home&&!self.provisioned(r,1,&mut vec![key]){continue;}
                if let Some((step,_))=self.produce(k,r,*s,name,None){return Some((step,None));}
            }else if let Some(step)=self.gather(name,short){
                return Some((step,(!self.products.made[key.0]).then_some(key)));
            }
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
            let missing=!felt&&open&&self.recall.wants.iter().chain(self.kin.iter().flat_map(|k|&k.wants)).any(|&(g,_)|{
                self.should_bid(g)&&self.lacks(g)>0
            });
            if !missing&&(shopping.is_empty()||!open&&!supply){return None;}
            self.depart(journey?,shopping)
        };
        if felt&&!broke||!open&&!demand{return buy();}
        let mut fetch=None;
        let mut home=false;
        if self.location==market||journey.is_some_and(|t|self.affords(t.minutes)){
            for &(g,_) in &self.pantry{
                let name=self.products.name(g);
                let it=&self.items[name];
                if !it.trade||it.medium{continue;}
                let food=!it.supply[&v.body.species].is_empty();
                if !food&&(!open||self.order_qty(g)==0){continue;}
                let spare=self.surplus_of(g);
                if spare<=0||self.stalled(g,spare){continue;}
                let carried=v.lots.iter().any(|(k,l)|l.resource==name&&self.sale_lot(k,l));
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
        b.craft=g.available_crafts(&c,id);
        g.routes(&c,id,&mut b);
        let skill=b.craft.iter().find(|(name,_,_)|*name==recipe.as_str())?.2;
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

#[cfg(test)]
#[test]
fn duplicate_local_orders_still_compete_by_deadline_value_and_sequence(){
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let give=c.products.id[c.items.iter().find(|(_,it)|it.medium&&it.trade).unwrap().0];
    // 从开局实际具备的工料和买方钱袋选出可做的一单。两个时限恰好跨过交货边界。
    for id in c.residents.keys(){
        let a=&g.actors()[id];
        let Some(wallet)=g.family_here(g.actors().id(id)).filter(|&p|g.actors().name(p)!=id)
            .flat_map(|p|g.ledger().carried(g.actors().name(p)))
            .filter(|l|l.spendable&&l.loose&&l.good==Some(give)&&l.qty>1).map(|l|l.qty as i64).max() else{continue;};
        let mut b=g.projected(&c,id).unwrap();
        b.craft=g.available_crafts(&c,id);
        if b.craft.is_empty(){continue;}
        g.routes(&c,id,&mut b);
        for out in b.craft.iter().flat_map(|(_,r,_)|&r.outputs){
            let want=c.products.id[&out.resource];
            let row=Order{site:a.location(),seq:1,give,qty:wallet-1,want,count:1,expires:g.minute+c.day};
            let Some((_,dt))=b.work_step(row) else{continue;};
            let short=Order{expires:g.minute+dt,..row};
            let long=Order{seq:2,expires:g.minute+dt+1,..row};
            let later=Order{seq:3,..long};
            let higher=Order{seq:4,qty:wallet,..long};
            for rows in [vec![short],vec![short,long],vec![long,short],vec![later,long],vec![short,later,higher,long]]{
                let eager=rows.iter().copied().filter_map(|o|{
                    let (_,time)=b.work_step(o)?;
                    (o.expires-g.minute>time).then_some((o,time))
                }).min_by(|(x,p),(y,q)|b.worth(Some(give),*x,*p,*y,*q)).map(|(o,_)|o.seq);
                let cached=b.local_work(rows.iter().copied()).map(|(_,o)|o.seq);
                assert_eq!(cached,eager);
                assert_eq!(cached,match rows.len(){1=>None,4=>Some(higher.seq),_=>Some(long.seq)});
            }
            return;
        }
    }
    panic!("开局未找到能交付的同地工单");
}

#[test]
fn renewals_and_cancellations_are_only_seen_at_the_market(){
    use crate::{day0::Day0,trade::GoodsPair};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,market,want)=c.residents.keys().find_map(|id|{
        let mut b=game.projected(&c,id).ok()?;
        let market=b.recall.market?;
        if b.location==market{return None;}
        b.craft=game.available_crafts(&c,id);
        game.routes(&c,id,&mut b);
        let g=b.craft.iter().find_map(|(_,r,skill)|r.outputs.iter().find_map(|o|{
            let g=c.products.id[&o.resource];
            (!prepared_food(b.products,&b.view,g)&&b.expected(r,*skill,g)
                &&(b.ready_to_sell(g)>0||b.batch_source(g,&mut Vec::new()))).then_some(g)
        }))?;
        Some((id,market,g))
    }).unwrap();
    let give=Good(c.products.medium.iter().position(|q|*q).unwrap());
    let now=game.minute;
    let see=|game:&Game,at_market:bool,until:Option<i64>|{
        let mut b=game.projected(&c,id).unwrap();
        if at_market{b.location=market;}
        b.craft=game.available_crafts(&c,id);
        if let Some(expires)=until{
            b.view.offers.push(Quote{goods:GoodsPair{give,want,gives_money:true,wants_money:false},seq:1,
                reason:None,cannot:Some("why_not_enough"),id:"offer",place:c.geo.name(market),mine:false,reply:false,
                give:c.products.name(give),want:c.products.name(want),qty:1,want_qty:1,
                thread:None,start:now,replied:None,previous:None,expires,hear:now,busy:false,answerable:true,paused:false});
        }
        game.order_update(&c,id,&mut b)
    };
    let (_,orders,cash)=see(&game,true,Some(now+2)).unwrap();
    assert_eq!(cash.len(),1);
    let r=game.recall_mut(id);
    r.orders=orders;
    r.cash_orders=cash;
    assert!(see(&game,false,None).is_none());
    assert_eq!(game.actors()[id].recall.remaining_orders(want,1,&c.parameters,now+2),0);
    game.minute+=1;
    let (_,orders,cash)=see(&game,true,Some(now+4)).unwrap();
    assert_eq!((orders[0].1,cash.len(),cash[0].0.expires,cash[0].1.minute),(1,1,now+4,now+1));
    let r=game.recall_mut(id);
    r.orders=orders;
    r.cash_orders=cash;
    assert_eq!(r.remaining_orders(want,1,&c.parameters,now+2),1);
    let (_,orders,cash)=see(&game,true,None).unwrap();
    assert!(cash.is_empty()&&orders.is_empty());
}

#[test]
fn cash_batch_requires_known_inputs_even_after_equal_renewal(){
    use crate::{day0::Day0,trade::GoodsPair};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let coin=Good(c.products.medium.iter().position(|q|*q).unwrap());
    let (id,recipe,output,raw,n)=c.residents.keys().find_map(|id|{
        let mut b=game.projected(&c,id).ok()?;
        if b.recall.market.is_none()||b.free_cash(coin,&[])<1{return None;}
        b.craft=game.available_crafts(&c,id);
        b.craft.iter().find_map(|&(name,r,s)|{
            let mut consumed=r.inputs.iter().flatten().filter(|o|o.consumed);
            let o=consumed.next()?;
            if consumed.next().is_some(){return None;}
            let raw=*c.products.physical.get(&o.items[0])?;
            let g=c.products.id[&r.outputs.first()?.resource];
            (!prepared_food(b.products,&b.view,g)&&b.expected(r,s,g)&&b.reserve_goods(raw)==0
                &&!c.products.made[raw.0]&&c.items[c.products.name(raw)].trade).then_some((id,name.to_string(),g,raw,o.qty))
        })
    }).unwrap();
    let now=game.minute;
    let r=&c.recipes[&recipe];
    let tools=r.inputs.iter().flatten().filter(|o|!o.consumed).flat_map(|o|o.items.clone()).collect::<Vec<_>>();
    let observed=crate::game::Observation{minute:now,encounters:1,opening:None,sequence:None,goods_seen:Trace{minute:now,repeats:0},
        site:game.actors()[id].location(),stored:vec![],household:vec![(raw,n.into())]};
    let test=|game:&Game,local:bool,seen:bool,shop:bool|{
        let mut b=game.projected(&c,id).unwrap();
        b.location=b.recall.market.unwrap();
        b.craft=game.available_crafts(&c,id);
        b.craft.retain(|(key,_,_)|*key==recipe.as_str());
        b.routes_ready=true;
        b.tools=if shop{&tools}else{&[]};
        b.view.here.clear();
        b.view.lots.retain(|(_,l)|l.good==Some(coin));
        b.view.recalled.clear();
        b.pantry.retain(|(g,_)|*g==coin);
        if seen{b.view.recalled.push((b.residence.unwrap(),&observed));}
        let bid=|give:Good,want:Good,qty,seq|Quote{goods:GoodsPair{give,want,gives_money:give==coin,wants_money:want==coin},seq,
            reason:None,cannot:None,id:"offer",place:c.geo.name(b.location),mine:false,reply:false,
            give:c.products.name(give),want:c.products.name(want),qty,want_qty:1,
            thread:None,start:now,replied:None,previous:None,expires:now+c.day,hear:now,busy:false,answerable:true,paused:false};
        b.view.offers.push(bid(coin,output,1,1));
        if local{b.view.offers.push(bid(raw,coin,n,2));}
        game.order_update(&c,id,&mut b)
    };
    assert!(test(&game,false,false,true).is_none());
    assert!(test(&game,false,true,false).is_none());
    assert_eq!(test(&game,false,true,true).unwrap().2.len(),1);
    let (_,orders,cash)=test(&game,true,false,true).unwrap();
    assert_eq!(cash.len(),1);
    let recall=game.recall_mut(id);
    recall.orders=orders;
    recall.cash_orders=cash;
    let (_,orders,cash)=test(&game,false,false,true).unwrap();
    assert!(orders.is_empty()&&cash.is_empty());
}

#[test]
fn goods_wage_requires_a_personal_gap_or_a_real_recent_sale(){
    use crate::{day0::Day0,memory::Deal};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let coin=c.items.iter().find(|(_,it)|it.medium).unwrap().0;
    let (id,reward)=c.residents.keys().find_map(|id|{
        let b=game.projected(&c,id).ok()?;
        if !b.affords(5)||b.view.body.needs.iter().any(|n|n.feel.is_some_and(|f|n.severity>=f)){return None;}
        let g=c.products.id.values().copied().find(|&g|!c.products.medium[g.0]&&b.stock(g)==0&&b.wants(g)==0
            &&b.margin(g).next().is_none()&&b.unslowed(c.products.name(g),1)==1&&c.items[c.products.name(g)].trade)?;
        Some((id,g))
    }).unwrap();
    let site=game.actors()[id].location();
    let now=game.minute;
    let test=|game:&Game|game.projected(&c,id).unwrap().takes_goods_wage(reward,1,reward,1,5);
    assert!(!test(&game));
    game.recall_mut(id).wants.push((reward,1));
    assert!(test(&game));
    let r=game.recall_mut(id);
    r.wants.pop();
    r.deals.push(Deal{site,minute:now,sold:true,item:c.products.name(reward).into(),pieces:1,currency:coin.clone(),amount:2});
    assert!(test(&game));
    game.minute+=c.parameters.stability+1;
    assert!(!test(&game));
}

#[cfg(test)]
#[test]
fn upstream_cost_deadline_and_shared_stock_are_checked_before_picking(){
    use crate::{data::{Ingredient,Product},memory::{Deal,Recall}};
    let mut d=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,market)=c.residents.keys().find_map(|id|{
        let b=game.projected(&c,id).ok()?;
        let market=b.recall.market?;
        (b.location!=market&&b.affords(100)).then_some((id,market))
    }).unwrap();
    let products=&c.products;
    let coin=Good(products.medium.iter().position(|&v|v).unwrap());
    let mut goods=products.id.values().copied().filter(|&g|!products.medium[g.0]&&!products.container[g.0]&&
        !products.vessel[g.0]&&products.mass[g.0]>0&&c.items[products.name(g)].trade&&products.physical.get(&products.item[g.0])==Some(&g)&&
        c.items[products.name(g)].supply[&c.residents[id].body.species].is_empty()).collect::<Vec<_>>();
    goods.sort_by_key(|g|(products.mass[g.0],*g));
    let mut made=goods.iter().copied().filter(|g|products.made[g.0]);
    let mid=made.next().unwrap();
    let end=made.next().unwrap();
    let raw=goods.iter().copied().find(|g|*g!=mid&&*g!=end).unwrap();
    let recipe=|inputs:&[Good],output:Good|Recipe{mend:None,minimum:0,minutes:10,skill:String::new(),
        inputs:inputs.iter().map(|g|vec![Ingredient{items:vec![products.item[g.0].clone()],qty:1,consumed:true}]).collect(),
        outputs:vec![Product{resource:products.name(output).into(),qty:2,broken:None}]};
    let up=recipe(&[raw],mid);
    let down=recipe(&[mid,raw],end);
    let time=|r:&Recipe|c.parameters.production(c.scale,r,c.scale,2,1).unwrap().minutes;
    let required=time(&up)+time(&down)+1;
    let choose=|units:i128,known:bool,deadline:i64|{
        let mut lot=c.inventory.iter().find(|l|l.loose&&l.instance.is_none()).unwrap().clone();
        lot.good=Some(raw);lot.resource=products.name(raw).into();lot.qty=units;lot.owner=id.clone();lot.place=None;lot.spendable=true;
        let mut recall=Recall{market:Some(market),..Recall::default()};
        let stamp=Trace{minute:game.minute,repeats:0};
        let order=Order{seq:1,site:market,expires:game.minute+deadline,give:coin,qty:5,want:end,count:1};
        recall.cash_orders.push((order,stamp));
        if known{recall.deals.push(Deal{site:market,minute:game.minute,sold:false,item:lot.resource.clone(),pieces:1,currency:products.name(coin).into(),amount:1});}
        let mut b=game.projected(&c,id).unwrap();
        b.recall=&recall;
        b.view.lots=vec![(&lot.key,&lot)];
        b.pantry=vec![(raw,units)];
        b.craft=vec![("up",&up,c.scale),("down",&down,c.scale)];
        b.kin.clear();
        b.view.offers.clear();
        b.view.here.clear();
        b.hours=(game.minute,Some(game.minute+c.day));
        b.market_only=Some(Trip{place:c.geo.name(market),site:market,minutes:1,landing:game.actors()[id].pos().clone(),
            products:super::Supplies::List(vec![]),common:true,hidden:false,town:b.town,tools:&[]});
        b.priced_batch()
    };
    assert!(matches!(choose(2,true,required+1),Some(Plan::Start(Action::Craft{recipe,..},_))if recipe=="up"));
    assert!(choose(2,false,required+1).is_none());
    assert!(choose(2,true,required).is_none());
    assert!(choose(1,true,required+1).is_none());
}

#[cfg(test)]
#[test]
fn selected_gathering_keeps_a_unit_of_room_after_tool_pickup(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut game=Game::new(&c);
    game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (mut b,dest,name,weight)=c.residents.keys().find_map(|id|{
        let b=game.projected(&c,id).ok()?;
        let (site,key,mass)=c.sources.iter().find_map(|(site,rows)|{
            let (_,mass)=b.pack_tool(&c,site)?;
            let src=rows.iter().find(|s|!s.vessel&&!b.products.made[b.products.id[&s.product].0]
                &&b.items[&s.product].mass>0&&i128::from(b.items[&s.product].mass)<=mass)?;
            Some((site,&src.product,mass))
        })?;
        Some((b,site,key,mass))
    }).unwrap();
    let item=b.products.id[name];
    let mut material=c.inventory.iter().find(|l|l.instance.is_none()&&l.loose).unwrap().clone();
    material.owner=b.view.id.into();material.good=Some(item);material.resource=name.clone();material.place=None;material.spendable=true;
    b.view.lots.retain(|(_,l)|l.place.is_some()&&l.instance.is_some());
    let m=b.view.motion;
    let room=m.unslowed(&c.parameters.speed,c.scale,weight,c.items[name].mass,m.capacity.into());
    assert!(room>1);
    material.qty=room;
    b.view.lots.push((&material.key,&material));
    assert!(b.unslowed(name,1)>0);
    assert!(b.supply_tool(&c,dest,None).is_some(),"没有直接采收目标时不按原料拦截");
    assert!(b.supply_tool(&c,dest,Some(item)).is_none(),"能提工具但不能再带一单位原料");
    b.view.lots.pop();
    assert!(b.supply_tool(&c,dest,Some(item)).is_some(),"有余量仍取工具");
}

fn barter_share(received:i128,missing:i128,paid:i128,available:i128)->bool{
    missing>0&&paid>0&&available>=paid&&received.min(missing).checked_mul(available)
        .zip(paid.checked_mul(missing)).is_some_and(|(gain,cost)|gain>=cost)
}

fn barter_value(received:i64,p:i64,n:i64,paid:i64,q:i64,m:i64)->bool{
    (i128::from(received)*i128::from(p)).checked_mul(m.into())
        .zip((i128::from(paid)*i128::from(q)).checked_mul(n.into())).is_some_and(|(gain,cost)|gain>=cost)
}

#[test]
fn spot_barter_consumes_only_surplus_and_compares_real_value(){
    assert!(barter_share(5,10,2,10));
    assert!(!barter_share(5,10,6,10));
    assert!(!barter_share(5,0,2,10));
    assert!(!barter_share(5,2,2,1));
    assert!(!barter_value(100,1,100,2,1,1));
    assert!(barter_value(200,1,100,2,1,1));
}

fn liquid_cost(dt:i64,price:i64,yield_count:i64,sold:i64,minutes:i64)->Option<i128>{
    if [dt,price,yield_count,sold,minutes].iter().any(|&n|n<=0){return None;}
    let value=i128::from(dt).checked_mul(price.into())?.checked_mul(yield_count.into())?;
    Some((value-1)/(i128::from(sold)*i128::from(minutes))+1)
}

#[test]
fn liquid_gathering_values_work_only_with_known_sales_and_time(){
    assert_eq!(liquid_cost(10,5,2,1,50),Some(2));
    assert_eq!(liquid_cost(11,5,2,1,50),Some(3));
    assert_eq!(liquid_cost(10,0,2,1,50),None);
    assert_eq!(liquid_cost(10,5,2,1,0),None);
}

#[test]
fn liquid_batch_requires_real_room_and_a_known_draw(){
    use crate::{day0::Day0,data::Direction,ledger::Ledger};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,house,key,point,landing,row)=c.residents.keys().find_map(|id|{
        let a=&g.actors()[id];
        let house=a.body.household.first()?;
        if !a.able(&c)||a.home.as_ref()!=Some(a.site()){return None;}
        for (point,rows) in &c.sources{
            if point==a.site()||c.places[point].town!=c.places[a.site()].town||!c.places[point].points.contains(point){continue;}
            let Ok((_,landing))=c.walk(a.site(),a.pos(),point,g.minute,a.body.speed)else{continue;};
            for row in rows.iter().filter(|s|s.vessel&&s.facility){
                if g.ledger().room(&c,id,&row.product,None)!=Ok(0){continue;}
                let Some((key,_))=g.ledger().held(house).find(|(_,l)|l.place.as_ref()==Some(a.site())&&l.spendable&&
                    l.instance.is_some()&&Ledger::capacity(&c,l,&row.product).is_ok_and(|n|n>0))else{continue;};
                return Some((id,house.clone(),key.clone(),point,landing,row));
            }
        }
        None
    }).unwrap();
    let run=|g:&mut Game,action,dt|{
        let end=g.minute+dt;
        g.begin(&c,id,action,end).unwrap();
        g.minute=end;
        g.settle(&c,id).unwrap();
    };
    let source=|g:&Game|g.ledger().reserves()[&row.unit][&row.stock];
    let start=source(&g);
    let name=&row.product;
    let good=c.products.id[name];
    let instance=g.ledger().held(&house).find(|(k,_)|**k==key).unwrap().1.instance.clone();
    assert_eq!(g.ledger().room(&c,id,name,None).unwrap(),0);
    run(&mut g,Action::Stow{direction:Direction::Pick,owner:house,key,qty:1,to:None},c.parameters.stow_minutes);
    assert!(g.ledger().carried(id).any(|l|l.instance==instance));
    let space=g.ledger().room(&c,id,name,None).unwrap();
    assert!(space>0);
    g.land(&c,id,point.clone(),landing,None);
    let mut b=g.projected(&c,id).unwrap();
    assert_eq!(b.spare(name),space);
    assert!(b.liquid_trip(good,space+1).is_none());
    let (Plan::Start(draw@Action::Work{asked,..},dt),_)=b.liquid_trip(good,1).unwrap()else{panic!()};
    assert_eq!(asked,1);
    assert!(dt>0);
    b.harvest.clear();
    b.known_liquid.clear();
    assert!(b.liquid_trip(good,1).is_none());
    assert_eq!(source(&g),start);
    run(&mut g,draw,dt);
    assert_eq!(source(&g),start-1);
    assert_eq!(g.ledger().room(&c,id,name,None).unwrap(),space-1);
    assert!(g.ledger().carried(id).any(|l|l.resource==*name&&l.qty==1));
}
