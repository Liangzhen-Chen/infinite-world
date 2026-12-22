use super::*;
pub(crate) mod chronicle;
use crate::memory::{Trace,witness};
use crate::index::Good;

// 先保留仍有实物的旧记录。多个替代品按资源键选，结果不依赖分批和枚举顺序。
fn replacement_here<'a>(old:&str,available:impl Iterator<Item=&'a str>)->Option<&'a str>{
    let mut best:Option<&str>=None;
    for name in available{
        if name==old{return None;}
        best=Some(best.map_or(name,|prior|prior.min(name)));
    }
    best
}

impl Game{
    pub(crate) fn recall_mut(&mut self,id:&str)->&mut crate::memory::Recall{
        &mut self.actors.get_mut(id).unwrap().recall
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
            r.see_stock(tap,qty,now,&c.parameters,arrived);
        }
    }

    // 与 observer.onHanded 同步。归户真正落账后，在场家人忘掉此处扑空，
    // 不刷新亲历时间、成败次数。只有食物入账才通知同户在场的空闲居民。
    pub(super) fn delivery_audience(&self,c:&County,i:Person,action:&Action)->Vec<(Person,Option<i64>)>{
        let Action::Stow{to:Some(house),owner,key,..}=action else{return Vec::new()};
        let a=&self.actors[i];
        if !a.body.household.contains(house)||!self.ledger.goods().get(owner).and_then(|r|r.get(key))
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
        for id in &self.occupants[c.geo.name(site)]{
            if id==giver{continue;}
            let peer=self.actors.id(id);
            let a=self.actors.get_mut(id).unwrap();
            if a.lost||!a.body.household.iter().any(|h|h==house){continue;}
            if audience.contains(&(peer,a.wake)){notified.push(id.clone());}
            for t in &mut a.trials{
                if t.site==site&&t.stuck.is_some()&&t.seen.fresh(&c.parameters,self.minute){t.stuck=None;}
            }
        }
        for id in notified{self.wake(&id,self.minute);}
    }

    // 只在为特定需要到达目的地时修订亲历。已经忘掉的目的地不凭空重建记录。
    pub fn check_goal(&mut self,c:&County,id:&str){
        let index=self.actors.id(id);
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
        // 成功可能只因身上有货。纠正目的地时只认眼前能取的定点货批和取用点，
        // 不把其他地点的库存记忆、同户随身物或本人行囊当成目的地供应。
        let correction=previous.filter(|_|success).and_then(|i|{
            let old=&self.actors[index].trials[i].resource;
            let lots=view.lots.iter().filter_map(|(_,l)|{
                (l.place.as_deref()==Some(view.site)&&l.qty>0&&one(&l.resource,l.good)).then_some(l.resource.as_str())
            });
            let taps=view.here.iter().filter_map(|s|{
                let row=s.row;
                if s.available<=0||!one(&row.product,c.products.id.get(&row.product).copied()){return None;}
                let usable=row.facility||c.parameters.methods.iter().any(|(method,m)|m.kinds.contains(&row.kind)
                    &&self.harvest(c,id,s.point,&row.stock,method,c.parameters.work_limit).is_ok_and(|leg|
                        leg.resource==row.product&&leg.qty>0));
                usable.then_some(row.product.as_str())
            });
            replacement_here(old,lots.chain(taps)).map(str::to_owned)
        });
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
        if let Some(resource)=correction{trial.resource=resource;}
        if success{trial.won+=1;trial.stuck=None;}
        else{trial.lost+=1;trial.stuck=Some(a.body.gravity(need));}
        for t in a.trials.iter_mut().filter(|t|t.site==site){t.seen=seen;}
    }

    pub fn observe(&mut self,c:&County,id:&str,arrived:bool){
        if self.actors[id].lost{return;}
        self.public_facts(c,id,arrived);
        self.observe_goods(c,id,arrived);
        // 与 JS noteGoods 同刻：到场和主动离场才销缺。原地动作收尾
        // 只刷新脚下存放，不因进食或等待提前放弃补回来的器物。
        self.settle_wants(c,id);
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
    }

    pub(crate) fn observe_goods(&mut self,c:&County,id:&str,arrived:bool){
        if self.actors[id].lost{return;}
        let i=self.actors.id(id);
        let a=&self.actors[i];
        let site=a.location;
        // holdingsKnown 在记忆中把同资源、同用途的各批合为一行。脚下现见仍逐批显示。
        let mut stored:Vec<Stored>=Vec::new();
        for (_,l) in self.ledger.held(id).filter(|(_,l)|l.place.as_ref()==Some(&a.site)&&l.good.is_some()){
            if let Some(row)=stored.iter_mut().find(|x|x.resource==l.resource&&x.purpose==l.purpose){
                row.balance+=l.qty;
            }else{
                stored.push(Stored{resource:l.resource.clone(),purpose:l.purpose.clone(),balance:l.qty,spendable:l.spendable});
            }
        }
        stored.sort_by(|a,b|(&a.resource,&a.purpose).cmp(&(&b.resource,&b.purpose)));
        let seen=crate::memory::Trace{minute:self.minute,repeats:0};
        let household=if a.home.as_ref()==Some(&a.site){
            a.body.household.iter().flat_map(|holder|self.ledger.held(holder))
                .filter(|(_,l)|l.place.as_ref()==Some(&a.site)&&l.spendable)
                .filter_map(|(_,l)|Some((l.good?,l.qty))).collect()
        }else{Vec::new()};
        let actor=&mut self.actors[i];
        let observations=&mut actor.observations;
        let personal=self.seats.contains(id);
        match observations.binary_search_by_key(&site,|o|o.site){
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
                if old.stored!=stored||!old.goods_seen.fresh(&c.parameters,self.minute){
                    old.goods_seen=seen;
                }else if arrived{old.goods_seen.revisit(&c.parameters,self.minute);}
                old.stored=stored;
                old.household=household;
            }
            Err(k)=>observations.insert(k,Observation{site,minute:self.minute,encounters:0,goods_seen:seen,stored,household,
                opening:None,sequence:personal.then(||actor.recall.serial.stamp(self.minute).sequence)})
        }
    }

}

#[test]
fn replacement_here_is_stable_and_keeps_existing_or_unconfirmed_goods(){
    assert_eq!(replacement_here("first",["third","second"].into_iter()),Some("second"));
    assert_eq!(replacement_here("first",["second","third"].into_iter()),Some("second"));
    assert_eq!(replacement_here("third",["second","third"].into_iter()),None);
    assert_eq!(replacement_here("first",std::iter::empty()),None);
}

#[test]
fn arrival_corrects_only_the_witnessed_need_and_not_from_carried_stock(){
    use crate::{day0::Day0,ledger::{Leg,Source}};
    let mut day=Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    // 选一处没有同需取用点、只有一种可食家存的住处，连同户旁观者一起留样。
    let (id,peer,site,i,other,old,actual,legs)=c.residents.keys().find_map(|id|{
        let a=&g.actors[id];
        if a.home.as_ref()!=Some(a.site()){return None;}
        let peer=g.family_here(g.actors.id(id)).find(|&p|p!=g.actors.id(id))?;
        let v=g.local_goods(&c,id);
        v.body.needs.iter().enumerate().find_map(|(i,n)|{
            n.feel?;
            let supports=|r:&str|c.items[r].supply[&v.body.species].get(&n.id).is_some_and(|&q|q>0);
            if v.here.iter().any(|s|supports(&s.row.product)){return None;}
            let lots:Vec<_>=v.lots.iter().filter(|(_,l)|supports(&l.resource)).collect();
            let actual=&lots.first()?.1.resource;
            if lots.iter().any(|(_,l)|l.place.is_none()||l.resource!=*actual||!l.loose){return None;}
            let old=c.items.keys().find(|k|*k!=actual&&supports(k))?;
            let other=v.body.needs.iter().enumerate().find(|(j,m)|*j!=i&&m.feel.is_some())?.0;
            let legs=lots.iter().map(|(k,l)|Leg{from:Source::Lot(l.owner.clone(),(**k).clone()),
                resource:l.resource.clone(),qty:l.qty,to:Some((id.clone(),None))}).collect::<Vec<_>>();
            Some((id,peer,a.location(),i,other,old.clone(),actual.clone(),legs))
        })
    }).expect("存在实物可领用的家庭");
    let who=g.actors.id(id);
    let seen=Trace{minute:g.minute,repeats:0};
    for p in [who,peer]{
        let a=&mut g.actors[p];
        a.trials.clear();
        for need in [i,other]{
            let n=&mut a.body.needs[need];
            n.severity=n.feel.unwrap().max(1);
            a.trials.push(Experience{site,need,resource:old.clone(),seen,stuck:None,won:2,lost:1});
        }
    }
    let arrive=|g:&mut Game|{
        g.recall_mut(id).goal=Some((site,i));
        g.check_goal(&c,id);
    };
    arrive(&mut g);
    assert_eq!(g.actors[who].trials[0].resource,actual);
    assert_eq!(g.actors[who].trials[1].resource,old);
    assert_eq!(g.actors[peer].trials[0].resource,old);
    assert_eq!(g.actors[peer].trials[0].won,2);
    arrive(&mut g);
    assert_eq!(g.actors[who].trials[0].resource,actual);
    // 全数领用后，归户前的旧记录和仅随身携带的货物都不能作为地点供应。
    g.ledger.post(&c,&legs).unwrap();
    g.actors[who].trials[0].resource=old.clone();
    arrive(&mut g);
    let trial=&g.actors[who].trials[0];
    assert_eq!(trial.resource,old);
    assert_eq!((trial.won,trial.lost),(5,1));
    assert_eq!(g.actors[who].trials[1].won,2);
}
