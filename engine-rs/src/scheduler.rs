use crate::{data::County,day0::digest,game::{Action,Game},ledger::{Refusal,DENIED,UNKNOWN}};
use serde_json::{json,Value};
use std::{collections::BTreeSet,panic::{catch_unwind,AssertUnwindSafe}};

fn guarded<T>(f:impl FnOnce()->Result<T,Refusal>)->Result<T,Refusal>{
    catch_unwind(AssertUnwindSafe(f)).unwrap_or(Err("Panic"))
}

impl Game{
    fn metabolic(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        let a=self.actors.get_mut(id).ok_or(UNKNOWN)?;
        if a.lost || a.settled==self.minute{return Ok(());}
        let sleeping=a.activity.as_ref().is_some_and(|x|matches!(x.action,Action::Sleep));
        a.body.settle(self.minute-a.settled,c.day,sleeping);
        a.settled=self.minute;
        if a.body.fatal(){self.terminate(c,id)?;}
        Ok(())
    }

    fn event(&mut self,id:&str,phase:&str,cause:Refusal){
        self.events.push(json!({"seq":self.inputs.len(),"kind":"event","ok":false,"actor":id,"phase":phase,"cause":cause}));
    }

    fn release(&mut self,c:&County,id:&str){
        if self.actors[id].activity.is_none(){return;}
        if let Err(cause)=guarded(||self.metabolic(c,id)){self.event(id,"interrupt",cause);}
        self.actors.get_mut(id).unwrap().activity=None;
    }

    fn individual(&mut self,c:&County,id:&str,phase:&str)->Result<Value,Refusal>{
        self.metabolic(c,id)?;
        if phase=="settle"{
            if self.actors[id].activity.is_none(){return Ok(json!({}));}
            let out=self.settle(c,id);
            if out.is_ok() || matches!(out,Err(DENIED)){
                self.actors.get_mut(id).unwrap().activity=None;
            }
            out
        }else{
            self.actors.get_mut(id).unwrap().wake=None;
            self.decide(c,id)?;
            Ok(Value::Null)
        }
    }

    fn round(&mut self,c:&County,watch:Option<&str>,settled:&mut Option<Result<Value,Refusal>>)->Result<(),Refusal>{
        let now=self.minute;
        let mut ready=BTreeSet::new();
        while self.due.first_key_value().is_some_and(|(&t,_)|t<=now){
            ready.extend(self.due.pop_first().unwrap().1);
        }
        let mut order:Vec<_>=ready.into_iter().collect();
        if order.len()>1{
            order.sort_by_cached_key(|id|digest(format!("{}|activity|{id}|{now}|activity_tie",c.seed)));
        }
        let mut faults=Vec::new();
        let mut ended=BTreeSet::new();
        for phase in ["settle","decide"]{
            for id in &order{
                let a=&self.actors[id];
                if phase=="settle"{
                    if !a.activity.as_ref().is_some_and(|x|x.due<=now){continue;}
                    ended.insert(id.clone());
                }else if a.activity.is_some() || a.lost || a.autonomous.is_none()
                    || !(ended.contains(id)||a.wake.is_some_and(|w|w<=now))
                    || faults.iter().any(|(who,_)|who==id){continue;}
                let out=guarded(||self.individual(c,id,phase));
                match out{
                    Err(cause) if cause!=DENIED=>{
                        self.event(id,phase,cause);
                        if Some(id.as_str())==watch{return Err(cause);}
                        self.release(c,id);
                        faults.push((id.clone(),cause));
                    }
                    _=>{
                        if out.is_err(){self.events.push(json!({"seq":self.inputs.len(),"kind":"event","ok":false,"actor":id,"code":DENIED}));}
                        if Some(id.as_str())==watch{*settled=Some(out);}
                    }
                }
            }
        }
        // 仅撤掉故障者当前唤醒。保留自主起点，之后仍能由交易、消息或复生唤醒，不安排定时重试。
        for (id,_) in &faults {self.actors.get_mut(id).unwrap().wake=None;}
        if let Some((_,cause))=faults.first(){return Err(*cause);}
        Ok(())
    }

    pub fn advance(&mut self,c:&County,end:i64,watch:Option<&str>)->Result<Value,Refusal>{
        let start=self.minute;
        let mut settled=None;
        let result=guarded(||{
            let tick=c.parameters.tick;
            let growth=c.reshape["tickMinutes"].as_i64().ok_or(UNKNOWN)?;
            let mut previous=watch.and_then(|id|self.reshape_watch(c,id));
            let alarm=watch.and_then(|id|{
                let a=&self.actors[id];
                matches!(a.activity.as_ref()?.action,Action::Wait).then(||a.body_at(c,start).alarm(c.day,false,false)).flatten().map(|t|start+t)
            });
            while self.minute<end{
                let now=self.minute;
                let beat=|n:i64|now+n-now%n;
                let next=self.due.keys().next().copied().unwrap_or(end).max(now+1);
                let at=end.min(next).min(beat(tick)).min(beat(growth)).min(beat(c.day)).min(alarm.unwrap_or(end));
                self.minute=at;
                self.expire();
                if at%tick==0 || at%growth==0{
                    let ids:Vec<_>=self.actors.keys().cloned().collect();
                    for id in ids {
                        if at%tick==0{self.metabolic(c,&id)?;}
                        if at%growth==0{self.reshape_tick(c,&id)?;}
                    }
                }
                self.round(c,watch,&mut settled)?;
                if settled.is_some(){break;}
                if let Some(id)=watch{
                    let mut stop=alarm==Some(at) || self.actors[id].activity.is_none()
                        || self.offers.values().any(|o|o.party.as_deref()==Some(id)&&o.hear>start&&o.hear<=at);
                    if let Some((have,stock))=previous {
                        previous=self.reshape_watch(c,id);
                        stop|=previous.is_none_or(|(after,current)|(0..2).any(|i|after[i]<have[i] ||
                            (stock[i]&&!current[i]&&self.actors[id].reshape.as_ref().is_some_and(|r|r.short(i,after[i])))));
                    }
                    if stop{
                        self.stopped=true;
                        self.release(c,id);
                        break;
                    }
                }
            }
            Ok(())
        });
        if let Err(cause)=result{
            if let Some(id)=watch{self.release(c,id);}
            let mut note=json!({"cause":cause,"advancedMinutes":self.minute-start});
            match settled{
                Some(Ok(facts))=>{note["settled"]=json!({"ok":true,"facts":facts});note["facts"]=facts;}
                Some(Err(code))=>note["settled"]=json!({"ok":false,"code":code}),
                None if watch.is_some()=>note["settled"]=json!({"ok":false,"code":cause}),
                _=>{}
            }
            self.halt=Some(note);
            return Err("E-WIRE-REPLY");
        }
        settled.unwrap_or_else(||Ok(json!({})))
    }
}
