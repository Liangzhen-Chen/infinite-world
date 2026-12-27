use crate::index::{Person,Who};
use crate::{data::County,game::{Action,Game},ledger::{Refusal,DENIED,UNKNOWN}};
use crate::{shard::shell::{crew,Step},tier::Trigger};
use sha2::{Digest,Sha256};
use serde_json::{json,Value};
use std::panic::{catch_unwind,AssertUnwindSafe};

#[cfg(test)]
mod watch;

// 拒绝余下的工作时，已完成部分仍有回执。随本次调用返回，不借用停机档保存。
pub(crate) struct Rejection(pub Refusal,pub Value);
impl From<Refusal> for Rejection{
    fn from(reason:Refusal)->Self{Self(reason,Value::Null)}
}
pub(crate) type Outcome=Result<Value,Rejection>;
// 一分钟里最早出的一处错，以及出在哪一步。
#[derive(Debug)]
pub(crate) struct Fault{pub step:Step,pub cause:Refusal}

pub(crate) fn guarded<T>(f:impl FnOnce()->Result<T,Refusal>)->Result<T,Refusal>{
    catch_unwind(AssertUnwindSafe(f)).unwrap_or(Err("Panic"))
}

// 同刻各人的先后由各自的摘要抽定。
type Tie=[u8;32];

impl Game{
    // 只跟踪正在进行且依赖共享物资的活动。每次完整过账后按当前可达的替代原料和工具重算，
    // 不占库存，也不把开工时看见的批号当作唯一来源。保留当前分钟其他人的结算和决策。
    pub(crate) fn check_dependencies(&mut self,c:&County,watch:Option<&str>,settled:&mut Option<Outcome>)->Result<(),Refusal>{
        // 账本每次改动一户，都会把正读这户的做工者放进待核集。集外的人所读各户自上次核验后没有变过。
        let mut pending=self.take_pending();
        if pending.is_empty(){
            #[cfg(test)]
            for &i in self.dependent(){
                let a=self.actors()[i].activity().as_ref().unwrap();
                let Action::Craft{recipe,batches,..}=&a.action else{unreachable!()};
                self.craft_inputs(c,self.actors().name(i),&c.recipes[recipe],*batches).expect("invalid cached craft inputs");
            }
            return Ok(());
        }
        let names=self.names().clone();
        while let Some(i)=pending.pop_first(){
            if let Err(cause)=self.recheck(c,i,Who::of(&names,i),watch,settled){
                // 没核完的人连同出错者都留到下一次重核。
                pending.insert(i);
                self.requeue(pending);
                return Err(cause);
            }
            // 这次交付也可能消耗另一位制作者已经检查过的公用材料。
            pending.append(&mut self.take_pending());
        }
        Ok(())
    }

    fn recheck(&mut self,c:&County,i:Person,id:Who<'_>,watch:Option<&str>,settled:&mut Option<Outcome>)->Result<(),Refusal>{
        let Some(activity)=self.actors()[i].activity() else{return Ok(());};
        let Action::Craft{recipe,batches,..}=&activity.action else{return Ok(());};
        let (recipe,rule)=c.recipes.get_key_value(recipe).expect("active recipe");
        let (asked,started,due)=(*batches,activity.started,activity.due);
        self.metrics.craft_rechecks+=1;
        let reason=match self.craft_inputs(c,id,rule,asked){
            Err(reason) if crate::ledger::precondition(reason)=>reason,
            other=>return other.map(|_|()),
        };
        if self.metrics.trace.is_some(){
            eprintln!("INTERRUPT {}",json!([self.minute,id,recipe,started,due,reason]));
        }
        let halted=self.checkup(c,i,watch)?;
        if !halted.is_null(){
            if Some(id.name())==watch{*settled=Some(Ok(halted));}
            return Ok(());
        }
        let mut facts=self.interrupt(c,id)?;
        // 中断按已过工时和仍能取用的材料结算，零整批时不扣料也不练习。
        if facts.is_null(){facts=json!({"batches":0,"asked":asked,"failed":0});}
        facts["reason"]=json!(reason);
        self.metrics.craft_interrupted+=1;
        self.log_event(c,json!({"seq":self.seq(),"kind":"event","ok":false,"actor":id,"code":DENIED,"reason":reason,"facts":facts}));
        if Some(id.name())==watch{*settled=Some(Err(Rejection(reason,facts)));}
        self.wake(id,self.minute+1);
        Ok(())
    }

    pub(crate) fn event(&mut self,c:&County,id:&str,phase:&str,cause:Refusal){
        self.panicked|=cause=="Panic";
        self.log_event(c,json!({"seq":self.seq(),"kind":"event","ok":false,"actor":id,"phase":phase,"cause":cause}));
    }

    // 受控席位被身体打断时，本次推进以中途停下作答。
    fn checkup(&mut self,c:&County,i:Person,watch:Option<&str>)->Result<Value,Refusal>{
        let halted=self.metabolic(c,i)?;
        if !halted.is_null()&&watch==Some(self.actors().name(i)){self.stopped=true;}
        Ok(halted)
    }

    fn individual(&mut self,c:&County,i:Person,watch:Option<&str>,phase:&str)->Result<Value,Refusal>{
        // 照例行过日子的人被叫醒，先把今天补算到此刻，再像别人一样拿主意。
        if self.actors()[i].routine().is_some(){
            let due=self.actors()[i].alarm_time().is_some_and(|t|t<=self.minute);
            self.promote_to_f(c,i,if due{Trigger::Due}else{Trigger::Directed})?;
            if self.actors()[i].lost{return Ok(Value::Null);}
        }
        let halted=self.checkup(c,i,watch)?;
        let names=self.names().clone();
        let id=Who::of(&names,i);
        if phase=="settle"{
            if self.actors()[i].activity().is_none(){return Ok(if halted.is_null(){json!({})}else{halted});}
            let _span=crate::phases::Phase::Settlement.start();
            #[cfg(test)]
            let pending=self.actors()[i].activity().clone();
            #[cfg(test)]
            let before=pending.as_ref().and_then(|a|crate::accounting::before(self,a));
            let action=&self.actors()[i].activity().as_ref().unwrap().action;
            let stow=matches!(action,crate::game::Action::Stow{..});
            let pickup=self.pickup_snapshot(c,&id,action);
            let kind=match action{
                Action::Ingest{from:crate::ledger::Source::Field(..),..}=>"ingest.stock",
                Action::Ingest{..}=>"ingest",Action::Work{..}=>"take",Action::Craft{..}=>"craft",
                Action::Walk{..}=>"walk",Action::Wait=>"wait",Action::Sleep=>"sleep",
                Action::Stow{..}=>"stow",Action::Await=>"await",
            };
            let result=self.settle(c,id);
            if result.is_ok(){self.metrics.last_completed=Some((self.minute,i,kind));}
            if stow{
                if result.is_ok(){self.metrics.stow_settled+=1;}else{self.metrics.stow_refused+=1;}
            }
            if let Some(row)=pickup{self.record_pickup(row,result.as_ref().err().copied());}
            #[cfg(test)]
            if let Some(balances)=before{
                crate::accounting::after(self,&id,pending.as_ref().unwrap(),balances,result.as_ref().err().copied());
            }
            #[cfg(test)]
            if let Err(reason)=&result{
                eprintln!("SETTLE {} {id} {reason} {}",self.minute,json!(pending));
            }
            result
        }else{
            self.cancel_wake(i);
            // 挂单只在决策时所在地发生，决策本身不搬人。
            let site=self.actors()[i].location();
            let seq=self.site_offer_seq(site);
            self.decide(c,id)?;
            self.count_choice(c,id,site,seq);
            Ok(Value::Null)
        }
    }

    fn round(&mut self,c:&County,watch:Option<&str>,settled:&mut Option<Outcome>)->Result<(),Refusal>{
        let now=self.minute;
        let names=self.names().clone();
        let sort=crate::phases::Phase::Order.start();
        let mut order:Vec<_>=self.due_until(now).collect();
        let hearing=self.audible();
        for peer in &hearing{
            let id=&names[peer.0];
            if self.seats.contains(id){self.remember_replies(c,id);}
        }
        order.extend(hearing.iter().copied());
        // 原始摘要字节与小写十六进制字符串排序一致。摘要留作步骤戳，归还外壳时据此并出全县的先后。
        let prefix=Sha256::new().chain_update(format!("{}|activity|",c.seed));
        let tail=format!("|{now}|activity_tie");
        let sort_order=|order:Vec<Person>|{
            let mut order:Vec<(Tie,Person)>=order.into_iter().map(|i|(prefix.clone().chain_update(&names[i.0]).chain_update(&tail).finalize().into(),i)).collect();
            order.sort_unstable();
            order.dedup();
            order
        };
        let mut order=sort_order(order);
        drop(sort);
        let mut faults:Vec<(String,Step,Refusal)>=Vec::new();
        let mut ended=vec![false;order.len()];
        let mut handing=false;
        for phase in ["settle","decide"]{
            // 恰在截止分钟做完的先交工，再关闭到期的约。随后决策的人看到的是关闭后的约和退回的报酬。
            if phase=="decide"{self.expire_agreements(c)?;}
            for (k,&(tie,i)) in order.iter().enumerate(){
                self.mark(||if phase=="settle"{Step::Settle(tie)}else{Step::Decide(tie)});
                let id=&names[i.0];
                let a=&self.actors()[i];
                if phase=="settle"{
                    if !a.activity().as_ref().is_some_and(|x|x.due<=now){continue;}
                    handing|=matches!(&a.activity().as_ref().unwrap().action,Action::Stow{to:Some(_),..});
                    ended[k]=true;
                }else if a.activity().is_some() || a.lost || a.autonomous.is_none()
                    || !(ended[k]||hearing.contains(&i)||a.alarm_time().is_some_and(|w|w<=now))
                    || faults.iter().any(|(who,..)|who==id){continue;}
                if phase=="decide"{
                    if ended[k]{self.metrics.due+=1;}
                    else if a.alarm_time().is_some_and(|w|w<=now){self.metrics.alarm+=1;}
                    else{self.metrics.heard+=1;}
                }
                let version=self.ledger().revision_total();
                let out=guarded(||self.individual(c,i,watch,phase));
                match out{
                    Err(cause) if !crate::ledger::precondition(cause)=>{
                        self.event(c,id,phase,cause);
                        if cause=="Panic"{return Err(cause);}
                        // 玩家结算失败也要把同刻已完成的居民交给决策阶段，否则其到期记录已移走，后续不会再醒。
                        self.release(c,id,watch,settled)?;
                        faults.push((id.clone(),self.step_now(),cause));
                    }
                    _=>{
                        if let Err(reason)=out{
                            self.log_event(c,json!({"seq":self.seq(),"kind":"event","ok":false,"actor":id,"code":DENIED,"reason":reason}));
                        }
                        // 同刻多人结算时先保留已完成者的下次唤醒，决策阶段会先撤销它。
                        // 后续结算一旦 panic 就能原地停机，无需在故障后补跑任何居民。
                        if phase=="settle"&&k+1<order.len(){self.wake(id,now+1);}
                        if Some(id.as_str())==watch{*settled=Some(out.map_err(Into::into));}
                    }
                }
                if self.ledger().revision_total()!=version{self.check_dependencies(c,watch,settled)?;}
            }
            // 先落完同刻的账再决定谁能看到交货。新增醒者与原有到期者共用排序。
            if phase=="settle"&&handing{
                let added:Vec<_>=self.due_at(now).iter().copied().filter(|i|!order.iter().any(|(_,x)|x==i)).collect();
                if !added.is_empty(){
                    let finished:std::collections::BTreeSet<_>=order.iter().zip(ended)
                        .filter_map(|(&(_,i),done)|done.then_some(i)).collect();
                    order=sort_order(order.into_iter().map(|(_,i)|i).chain(added).collect());
                    ended=order.iter().map(|(_,i)|finished.contains(i)).collect();
                }
            }
        }
        // 仅撤掉故障者当前唤醒。保留自主起点，之后仍能由交易、消息或复生唤醒，不安排定时重试。
        for (id,..) in &faults {self.cancel_wake(self.actors().id(id));}
        // 报最早的一处，步骤也停回那一处。
        let Some((_,step,cause))=faults.into_iter().next() else{return Ok(())};
        self.mark(||step);
        Err(cause)
    }

    // 外壳里的一分钟：先撤过期的单，再逐人过节拍，最后同刻结算与决策。只推进在手且在当前簇的人。
    pub(crate) fn pass_minute(&mut self,c:&County,watch:Option<&str>,settled:&mut Option<Outcome>,tick_in_progress:&mut bool)->Result<(),Fault>{
        self.tick(c,watch,settled,tick_in_progress).map_err(|cause|Fault{step:self.step_now(),cause})?;
        let done=self.round(c,watch,settled).map_err(|cause|Fault{step:self.step_now(),cause});
        // 有人结算出错，同刻该动身的人照样动身。
        self.mark(||Step::Embark);
        if done.as_ref().err().is_none_or(|fault|fault.cause!="Panic"){self.embark(c);}
        done
    }
    fn tick(&mut self,c:&County,watch:Option<&str>,settled:&mut Option<Outcome>,tick_in_progress:&mut bool)->Result<(),Refusal>{
        let (at,tick)=(self.minute,c.parameters.tick);
        let growth=c.reshape["tickMinutes"].as_i64().ok_or(UNKNOWN)?;
        self.mark(||Step::Open);
        self.expire();
        if at%tick==0 || at%growth==0{
            let _span=crate::phases::Phase::Tick.start();
            // 整个节拍成功前都不可提交。外层 guarded 也会捕获此处的 panic。
            *tick_in_progress=true;
            let mut version=self.ledger().revision_total();
            for i in self.actors().aboard(){
                self.mark(||Step::Tick(i));
                let a=&self.actors()[i];
                let (routine,here)=(a.routine().is_some(),!a.lost&&!a.outside());
                if at%c.day==0&&here{*if routine{&mut self.metrics.d_actor_days}else{&mut self.metrics.f_actor_days}+=1;}
                // 照例行过日子的人已在日界结清，不再逐拍推进。
                if routine{continue;}
                if at%tick==0{
                    let halted=self.checkup(c,i,watch)?;
                    if !halted.is_null()&&watch==Some(self.actors().name(i)){settled.get_or_insert(Ok(halted));}
                }
                if at%growth==0 && self.actors()[i].reshape.is_some(){let names=self.names().clone();self.reshape_tick(c,&names[i.0])?;}
                if self.ledger().revision_total()!=version{
                    self.check_dependencies(c,watch,settled)?;
                    version=self.ledger().revision_total();
                }
            }
            *tick_in_progress=false;
        }
        Ok(())
    }

    pub fn advance(&mut self,c:&County,end:i64,watch:Option<&str>)->Result<Value,Refusal>{
        self.advance_outcome(c,end,watch).map_err(|Rejection(code,_)|code)
    }

    // 只看正在等待的人和共用时钟的其他席位。同刻提醒优先报出需要切换的席位。
    fn watch_alarm(&self,c:&County,id:&str,end:i64)->Option<(i64,Option<Person>)>{
        let now=self.minute;
        let action=self.actors()[id].activity().as_ref().map(|x|&x.action);
        let resting=matches!(action,Some(Action::Wait|Action::Sleep));
        let mut next=None;
        if self.seats.len()>1{
            for peer in self.seats.iter().filter(|p|p.as_str()!=id){
                let actor=&self.actors()[peer];
                if actor.lost{continue;}
                let sleeping=actor.activity().as_ref().is_some_and(|x|matches!(x.action,Action::Sleep));
                let body=actor.body_at(c,now);
                // 作业只看守危机，休息时也听同伴的主观提醒。
                let delay=body.crisis(c.day,sleeping).into_iter()
                    .chain(resting.then(||body.alarm(c.day,sleeping,true)).flatten()).min();
                if let Some(t)=delay.filter(|&t|t<=end-now){
                    // 致死前留出切换席位的最后一分钟。
                    let at=now+t-i64::from(actor.body_at(c,now+t).fatal());
                    if next.is_none_or(|(prior,_)|at<prior){next=Some((at,Some(self.actors().id(peer))));}
                }
            }
        }
        if matches!(action,Some(Action::Wait)){
            if let Some(t)=self.actors()[id].body_at(c,now).alarm(c.day,false,false).filter(|&t|t<=end-now){
                if next.is_none_or(|(prior,_)|now+t<prior){next=Some((now+t,None));}
            }
        }
        next
    }

    pub(crate) fn advance_outcome(&mut self,c:&County,end:i64,watch:Option<&str>)->Outcome{
        self.advance_awaiting(c,end,watch,None)
    }

    pub(crate) fn advance_awaiting(&mut self,c:&County,end:i64,watch:Option<&str>,awaited:Option<&str>)->Outcome{
        let start=self.minute;
        let waiting=watch.filter(|id|self.actors()[*id].activity().as_ref().is_some_and(|a|matches!(a.action,Action::Wait)));
        let mut settled=None;
        let mut tick_in_progress=false;
        self.post_mail(c);
        self.trace_open();
        // 工作线程至多活到这次推进结束。
        let result=guarded(||std::thread::scope(|scope|{
            let tick=c.parameters.tick;
            let growth=c.reshape["tickMinutes"].as_i64().ok_or(UNKNOWN)?;
            let mut previous=watch.and_then(|id|self.reshape_watch(c,id));
            let mut alarm=None;
            let shared=watch.is_some()&&self.seats.len()>1;
            // 未满一分钟的步行也要结算落位，不重跑同刻的节拍与其他人决策。
            if end==start{
                if let Some(id)=watch.filter(|id|self.actors()[*id].activity().as_ref()
                    .is_some_and(|x|x.due==start&&x.precise.is_some())){
                    settled=Some(self.individual(c,self.actors().id(id),watch,"settle").map_err(Into::into));
                }
            }
            // 每个分量一只外壳，簇与簇互不相见，同刻的先后与分片无关。
            let mut crew=crew(self,c,watch,scope);
            while self.minute<end{
                let now=self.minute;
                // 醒来、进食和受寒都先把身体结算至当刻。无关居民的活动不触发身体投影。
                if let Some(id)=watch{
                    if now==start||now%tick==0||now%growth==0||self.actors()[id].settled==now
                        ||shared&&self.seats.iter().any(|p|self.actors()[p].settled==now){
                        alarm=self.watch_alarm(c,id,end);
                    }
                    if let Some((_,peer))=alarm.filter(|(at,_)|*at<=now){
                        self.watch_seat=peer.map(|i|self.actors().name(i).to_owned());
                        self.stopped=true;
                        if let Some(facts)=self.release(c,id,watch,&mut settled)?{settled.get_or_insert(Ok(facts));}
                        break;
                    }
                }
                let beat=|n:i64|now+n-now%n;
                let next=self.next_due().unwrap_or(end).max(now+1);
                let heard=self.next_hearing().unwrap_or(end);
                let moving=self.next_crossing().unwrap_or(end).max(now+1);
                let at=end.min(moving).min(self.next_agreement().unwrap_or(end)).min(heard).min(next).min(beat(tick)).min(beat(growth)).min(beat(c.day)).min(alarm.map_or(end,|a|a.0));
                self.minute=at;
                // 信已取出，送到一半出错就不可提交。
                tick_in_progress=true;
                self.trace_mail();
                self.deliver_mail(c,watch,&mut settled)?;
                tick_in_progress=false;
                if at%c.day==0{
                    self.grow_fields(c)?;
                    self.routine_day(c)?;
                    self.daily_memory(c);
                    self.domestic(c)?;
                    self.crossings(c)?;
                    self.check_dependencies(c,watch,&mut settled)?;
                }
                // 零点的全县事务到此做完，其余结算与决策在外壳里推进。出错或 panic 也由守卫把各片还回来。
                crew.pass_minute(self,c,at%tick==0||at%growth==0,&mut settled).map_err(|trouble|{tick_in_progress|=trouble.fatal;trouble.fault.cause})?;
                self.trace_minute(c);
                let ringing=alarm.filter(|a|a.0==at);
                let peer=if let Some(i)=ringing.and_then(|a|a.1){
                    Some(self.actors().name(i).to_owned())
                }else if shared{
                    self.seats.iter().find(|&peer|Some(peer.as_str())!=watch&&(self.contacted(peer)||self.talks(peer).any(|o|o.party.as_ref()==Some(peer)&&
                        o.hear>start&&o.hear<=at&&self.actors()[peer].site()==&o.place&&self.actors()[&o.maker].site()==&o.place))).cloned()
                }else{None};
                let peer_stop=peer.is_some()||waiting.is_some_and(|id|self.contacted_except(id,awaited));
                if peer.is_some(){self.watch_seat=peer;}
                if settled.is_some(){self.stopped|=peer_stop;break;}
                if let Some(id)=watch{
                    if previous.is_some()&&self.actors()[id].lost&&at==end{break;}
                    let mut stop=ringing.is_some() || previous.is_none()&&self.actors()[id].activity().is_none()
                        || self.talks(id).any(|o|o.party.as_deref()==Some(id)&&o.hear>start&&o.hear<=at);
                    stop|=peer_stop;
                    if let Some((have,stock))=previous {
                        previous=self.reshape_watch(c,id);
                        stop|=previous.is_none_or(|(after,current)|(0..2).any(|i|after[i]<have[i] ||
                            (stock[i]&&!current[i]&&self.actors()[id].reshape.as_ref().is_some_and(|r|r.short(i,after[i])))));
                    }
                    if stop{
                        self.stopped=true;
                        if let Some(facts)=self.release(c,id,watch,&mut settled)?{settled.get_or_insert(Ok(facts));}
                        break;
                    }
                }
            }
            Ok(())
        }));
        if !matches!(result,Err("Panic")){self.post_mail(c);}
        if let Err(cause)=result{
            self.panicked|=tick_in_progress||cause=="Panic";
            // 只保留内部诊断，dispatch 会丢弃整个故障世界。
            if let Some(id)=watch.filter(|_|!self.panicked){
                match self.release(c,id,watch,&mut settled){
                    Ok(Some(facts))=>{settled.get_or_insert(Ok(facts));}
                    Ok(None)=>{}
                    Err(reason)=>self.event(c,id,"dependencies",reason),
                }
                self.post_mail(c);
            }
            let mut note=json!({"cause":cause,"advancedMinutes":self.minute-start});
            match settled{
                Some(Ok(facts))=>{note["settled"]=json!({"ok":true,"facts":facts});note["facts"]=facts;}
                Some(Err(Rejection(code,facts)))=>{
                    note["settled"]=json!({"ok":false,"code":code});
                    if !facts.is_null(){note["settled"]["facts"]=facts.clone();note["facts"]=facts;}
                }
                None if watch.is_some()=>note["settled"]=json!({"ok":false,"code":cause}),
                _=>{}
            }
            self.halt=Some(note);
            self.log_event(c,json!({"seq":self.seq(),"kind":"event","ok":false,"halt":true}));
            return Err("E-WIRE-REPLY".into());
        }
        #[cfg(test)] if self.minute==c.at+c.day{crate::phases::report();}
        settled.unwrap_or_else(||Ok(json!({})))
    }
}
