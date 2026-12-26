use super::*;
pub(crate) mod chronicle;
#[cfg(test)]
mod expiry;
#[cfg(test)]
mod home_goods;
use crate::memory::{Trace,witness};
use crate::index::Good;

impl Game{
    pub(crate) fn recall_mut(&mut self,id:impl Whom)->&mut crate::memory::Recall{
        let id=id.whom(self.actors());
        &mut self.actors[id].recall
    }

    pub(crate) fn recall_at_mut(&mut self,i:Person)->&mut crate::memory::Recall{
        &mut self.actors[i].recall
    }

    pub(crate) fn remember_stock(&mut self,c:&County,i:Person,site:Site,arrived:bool){
        let now=self.minute;
        let r=&mut self.actors[i].recall;
        for &tap in &c.geo.nearby[site.0]{
            let row=c.geo.source(tap).1;
            let qty=self.ledger.reserves()[&row.unit][&row.stock];
            witness(&mut r.stock,tap,qty,now,&c.parameters,arrived);
        }
    }

    // 与 observer.onHanded 同步。归户真正落账后，在场家人忘掉此处扑空，
    // 不刷新亲历时间、成败次数。只有食物入账才通知同户在场的空闲居民。
    pub(super) fn delivery_audience(&self,c:&County,i:Person,action:&Action)->Vec<(Person,Option<i64>)>{
        let Action::Stow{to:Some(house),owner,key,..}=action else{return Vec::new()};
        let a=&self.actors[i];
        if !a.body.household.contains(house)||!self.ledger.lot(owner,key)
            .is_some_and(|lot|lot.for_home(self.actors.name(i),&a.body,&c.items,&c.products)){return Vec::new();}
        self.family_here(i).filter_map(|peer|{
            let b=&self.actors[peer];
            (peer!=i&&!b.lost&&b.autonomous.is_some()&&b.activity.is_none()
                &&b.wake.is_none_or(|at|at>self.minute)&&b.body.household.contains(house))
                .then_some((peer,b.wake))
        }).collect()
    }

    pub(crate) fn handed(&mut self,c:&County,giver:&str,house:&str,audience:&[(Person,Option<i64>)]){
        let mut notified=Vec::new();
        let site=self.actors[giver].location;
        let family:Vec<_>=self.people_at(c.geo.name(site)).filter(|id|*id!=giver).map(|id|self.actors.id(id))
            .filter(|&i|!self.actors[i].lost&&self.actors[i].body.household.iter().any(|h|h==house)).collect();
        for peer in family{
            let a=&mut self.actors[peer];
            if audience.contains(&(peer,a.wake)){notified.push(peer);}
            for t in &mut a.trials{
                if t.site==site&&t.stuck.is_some()&&t.seen.fresh(&c.parameters,self.minute){t.stuck=None;}
            }
        }
        for i in notified{self.wake(&self.names().clone()[i.0],self.minute);}
    }

    // 只在为特定需要到达目的地时修订亲历。已经忘掉的目的地不凭空重建记录。
    pub fn check_goal(&mut self,c:&County,id:impl Whom){
        let id=id.whom(self.actors());
        let index=id.i();
        let a=&mut self.actors[index];
        let felt=|n:&crate::body::Need|n.severity>0&&n.feel.is_some_and(|f|f<=n.severity);
        for t in &mut a.trials{
            if t.stuck.is_some()&&!felt(&a.body.needs[t.need]){t.stuck=None;}
        }
        let Some((site,need))=a.recall.goal.take() else{return};
        if site!=a.location||!felt(&a.body.needs[need]){return;}
        a.trials.retain(|t|t.site!=site||t.seen.fresh(&c.parameters,self.minute));
        let previous=a.trials.iter().position(|t|t.site==site&&t.need==need);
        let view=self.local_goods(c,id);
        let supplies=c.products.supply.get(&view.body.species);
        let units=supplies.and_then(|rows|rows.get(need)).filter(|(key,_)|*key==view.body.needs[need].id);
        let one=|name:&str,good:Option<Good>|{
            if let Some(((_,values),g))=units.zip(good){return values[g.0]>0;}
            c.items.get(name).is_some_and(|it|it.supply[&view.body.species].get(&view.body.needs[need].id).is_some_and(|v|*v>0))
        };
        let success=view.lots.iter().any(|(_,l)|l.qty>0&&one(&l.resource,l.good))||
            view.here.iter().any(|s|s.available>0&&one(&s.row.product,c.products.id.get(&s.row.product).copied()));
        // 以地点为单位重温尝试记录。同一份记忆里的其他需要保留原来的成败次数。
        let mut seen=self.actors[index].trials.iter().find(|t|t.site==site).map(|t|t.seen).unwrap_or(Trace{minute:self.minute,repeats:0});
        seen.revisit(&c.parameters,self.minute);
        // writeTries 写入这一地点的整份 knownSupplies。到家时自己带回的水也属于
        // homeKnown；以后即便用光，仍记得它能解渴。只有为之而来的需要增加尝试次数。
        let a=&self.actors[index];
        let mut learned=Vec::new();
        let familiar=a.familiar.binary_search(&site).is_ok();
        for (k,n) in a.body.needs.iter().enumerate(){
            if a.trials.iter().any(|t|t.site==site&&t.need==k){continue;}
            // 物种表里没有任何物品能补这一项时，遍历家中库存和取用点也不会生成记录。
            if supplies.and_then(|rows|rows.get(k)).is_some_and(|(id,values)|*id==n.id&&!values.iter().any(|&q|q>0)){continue;}
            let helps=|r:&str|c.items.get(r).is_some_and(|it|it.supply[&a.body.species].get(&n.id).is_some_and(|&q|q>0));
            let (stocked,home)=if a.home.as_ref()==Some(&a.site){
                view.home_supply(&c.items,&c.products,&c.parameters,site,k)
            }else{(false,None)};
            let tap=||c.geo.direct[site.0].iter().map(|&i|c.geo.source(i).1.product.as_str())
                .find(|r|familiar&&helps(r));
            if let Some(resource)=if stocked{home}else{tap()}{
                learned.push(crate::game::Experience{site,need:k,resource:resource.into(),seen,stuck:None,won:0,lost:0});
            }
        }
        if previous.is_none()&&!learned.iter().any(|t|t.need==need){return;}
        let a=&mut self.actors[index];
        a.trials.extend(learned);
        let trial=a.trials.iter_mut().find(|t|t.site==site&&t.need==need).unwrap();
        if success{trial.won+=1;trial.stuck=None;}
        else{trial.lost+=1;trial.stuck=Some(a.body.gravity(need));}
        for t in a.trials.iter_mut().filter(|t|t.site==site){t.seen=seen;}
    }

    // observe、observe_goods、share_home_goods 是引擎写端，只由开局、动作收尾和家人碰面调用。
    // 决策只读已有见闻，不能自己补记。
    pub(crate) fn observe(&mut self,c:&County,id:impl Whom,arrived:bool){
        let id=id.whom(self.actors());
        if self.actors[id].lost{return;}
        self.public_facts(c,id,arrived);
        self.observe_goods(c,id,arrived);
        // 与 JS noteGoods 同刻：到场和主动离场才销缺。原地动作收尾
        // 只刷新脚下存放，不因进食或等待提前放弃补回来的器物。
        self.settle_wants(c,&id);
    }

    // 到家碰面时，照 TALK.kin 转述刚看到的家户存货。只更正听者在同一住处记下的
    // 公共部分，不延长其到访和个人存货的记忆，也不把别户或个人的存放批次带过去。
    pub(crate) fn share_home_goods(&mut self,from:Person,to:Person){
        let a=&self.actors[from];
        let b=&self.actors[to];
        let site=a.location();
        if a.home.as_ref()!=Some(a.site())||a.home!=b.home||site!=b.location()||
            !a.shares_household(b)||a.body.household!=b.body.household{return;}
        // 此处转述的是合并后的全户存量。仅部分同户不能外传其他户的合计。
        let Ok(i)=a.observations.binary_search_by_key(&site,|o|o.site) else{return;};
        let seen=&a.observations[i];
        if seen.minute!=self.minute{return;}
        let Ok(j)=b.observations.binary_search_by_key(&site,|o|o.site) else{return;};
        let old=&b.observations[j];
        if old.minute>=seen.minute||old.household==seen.household{return;}
        let reported=seen.household.clone();
        self.actors[to].observations[j].household=reported;
        self.actors[to].observations[j].goods_rev=None;
        self.actors[to].observations[j].merge_household();
    }

    fn observed_goods(&self,id:crate::index::Who<'_>)->(Vec<Stored>,Vec<(Good,i128)>){
        let a=&self.actors[id];
        // holdingsKnown 在记忆中把同资源、同用途的各批合为一行。脚下现见仍逐批显示。
        let mut stored:Vec<Stored>=Vec::new();
        for (_,l) in self.ledger.within(&id,&a.site).filter(|(_,l)|l.place.is_some()&&l.good.is_some()){
            if let Some(row)=stored.iter_mut().find(|x|x.resource==l.resource&&x.purpose==l.purpose){
                row.balance+=l.qty;
            }else{
                stored.push(Stored{good:l.good,resource:l.resource.clone(),purpose:l.purpose.clone(),balance:l.qty,spendable:l.spendable});
            }
        }
        stored.sort_by(|a,b|(&a.resource,&a.purpose).cmp(&(&b.resource,&b.purpose)));
        let household=if a.home.as_ref()==Some(&a.site){
            a.body.household.iter().flat_map(|holder|self.ledger.within(holder,&a.site))
                .filter(|(_,l)|l.place.is_some()&&l.spendable)
                .filter_map(|(_,l)|Some((l.good?,l.qty))).collect()
        }else{Vec::new()};
        (stored,household)
    }

    pub(crate) fn observe_goods(&mut self,c:&County,id:impl Whom,arrived:bool){
        let id=id.whom(self.actors());
        if self.actors[id].lost{return;}
        let i=id.i();
        let a=&self.actors[i];
        let site=a.location;
        let rev=(self.ledger.site_goods_revision(site),a.home.as_ref()==Some(&a.site));
        let found=a.observations.binary_search_by_key(&site,|o|o.site);
        let cached=found.is_ok_and(|k|a.observations[k].goods_rev==Some(rev));
        #[cfg(test)]
        if cached{
            let (stored,household)=self.observed_goods(id);
            let old=&a.observations[found.unwrap()];
            assert_eq!(old.stored,stored,"stale stored goods cache");
            assert_eq!(old.household,household,"stale household goods cache");
        }
        let rebuilt=(!cached).then(||self.observed_goods(id));
        let seen=crate::memory::Trace{minute:self.minute,repeats:0};
        let actor=&mut self.actors[i];
        let observations=&mut actor.observations;
        let personal=self.seats.contains(id.name());
        match found{
            Ok(k)=>{
                let old=&mut observations[k];
                // 交还居民控制后，既有见闻仍随观察更新，不能把新时间挂在旧序号上。
                if old.sequence.map_or(personal,|_|old.minute!=self.minute){
                    old.sequence=Some(actor.recall.serial.stamp(self.minute).sequence);
                }
                let mut trace=old.trace();
                trace.revisit(&c.parameters,self.minute);
                old.encounters=trace.repeats;
                old.minute=trace.minute;
                if rebuilt.as_ref().is_some_and(|(stored,_)|old.stored!=*stored)||!old.goods_seen.fresh(&c.parameters,self.minute){
                    old.goods_seen=seen;
                }else if arrived{old.goods_seen.revisit(&c.parameters,self.minute);}
                if let Some((stored,household))=rebuilt{old.stored=stored;old.household=household;old.merge_household();}
                old.goods_rev=Some(rev);
            }
            Err(k)=>{let (stored,household)=rebuilt.expect("new goods observation");
                let mut merged_household=household.clone();crate::memory::merge(&mut merged_household);
                observations.insert(k,Observation{merged_household,goods_rev:Some(rev),site,minute:self.minute,encounters:0,goods_seen:seen,stored,household,
                opening:None,sequence:personal.then(||actor.recall.serial.stamp(self.minute).sequence)})}
        }
    }

}
