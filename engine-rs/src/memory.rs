use crate::{body::{Body,UNIT,ratio},data::{County,Parameters},game::{Game,Actor},index::{Site,Person}};
use serde::Serialize;

#[derive(Serialize,Clone,Copy,Default,serde::Deserialize)]
pub struct Trace{pub minute:i64,pub repeats:u32}
impl Trace{
    pub fn fresh(&self,p:&Parameters,now:i64)->bool{
        let age=now-self.minute;
        let mut span=p.stability;
        for _ in 0..self.repeats{
            if span>=age{return true;}
            span=ratio(span,p.reinforce,UNIT);
        }
        age<=span
    }
    pub fn revisit(&mut self,p:&Parameters,now:i64){
        if now==self.minute{return;}
        self.repeats=if self.fresh(p,now){self.repeats+1}else{0};
        self.minute=now;
    }
}

#[derive(Serialize,serde::Deserialize)]
pub struct Deal{
    pub site:Site,pub minute:i64,pub sold:bool,pub item:String,pub pieces:i64,pub currency:String,pub amount:i64
}
#[derive(Serialize,serde::Deserialize)]
pub struct Kin{
    pub id:Person,pub seen:Trace,pub daily:Vec<i64>,
}
#[derive(Serialize,serde::Deserialize)]
pub struct Bargain{
    pub site:Site,pub offered:String,pub wanted:String,pub qty:i64,pub cost:i64,pub minute:i64,
}
#[derive(Serialize,Default,serde::Deserialize)]
pub struct Recall{
    pub deals:Vec<Deal>,
    pub kin:Vec<Kin>,
    pub haggle:Vec<Bargain>,
    pub market:Option<Site>,
    pub buffer:Option<i64>,
}

impl Body{
    pub fn takes(&self,n:usize)->i64{
        let row=&self.needs[n];
        let next=row.overflow.as_ref().and_then(|k|self.needs.iter().position(|m|&m.id==k));
        match next{
            Some(i) if row.store>0=>{
                let above=ratio(self.takes(i),self.needs[i].reserve,UNIT);
                row.severity+ratio(ratio(above,UNIT,row.reserve),UNIT,row.store)
            }
            _=>row.severity,
        }
    }
}
impl Actor{
    pub fn sweep(&mut self,p:&Parameters,now:i64){
        self.observations.retain(|o|Trace{minute:o.minute,repeats:o.encounters}.fresh(p,now));
        self.trials.retain(|e|e.seen.fresh(p,now));
        self.recall.kin.retain(|e|e.seen.fresh(p,now));
        self.recall.deals.retain(|e|now-e.minute<=p.history&&now-e.minute<=p.stability);
        self.recall.haggle.clear();
        if let Some(book)=self.memory.as_object_mut(){
            book.retain(|_,facts|{
                let Some(rows)=facts.as_object_mut() else{return false;};
                rows.retain(|_,f|{
                    let Some(got)=f["got"].as_i64() else{return false;};
                    let minute=if f["via"]=="told"{f["at"].as_i64().unwrap_or(got)}else{got};
                    Trace{minute,repeats:f["n"].as_u64().unwrap_or(0) as u32}.fresh(p,now)
                });
                !rows.is_empty()
            });
        }
    }
}

impl Game{
    // 仅同户、同时在家且清醒的双方交换自述。离家后读报告保留的当时耗量。
    pub fn meet(&mut self,c:&County,id:&str){
        let a=&self.actors[id];
        if a.home.as_ref()!=Some(&a.site)||a.body.household.is_empty(){return;}
        let me=self.actors.id(id);
        let people:Vec<_>=self.occupants[&a.site].iter().filter_map(|name|{
            let other=self.actors.id(name);
            let b=&self.actors[other];
            (other!=me&&!b.away()&&a.body.household.iter().any(|h|b.body.household.contains(h))).then_some(other)
        }).collect();
        for peer in people{
            for (listener,speaker) in [(me,peer),(peer,me)]{
                let daily=self.actors[listener].body.needs.iter().map(|need|{
                    self.actors[speaker].body.needs.iter().find(|n|n.id==need.id)
                        .map_or(0,|n|ratio(ratio(n.awake,n.reserve,UNIT),UNIT,need.reserve))
                }).collect();
                let reports=&mut self.actors[listener].recall.kin;
                if let Some(entry)=reports.iter_mut().find(|r|r.id==speaker){
                    entry.seen.revisit(&c.parameters,self.minute);
                    entry.daily=daily;
                }else{reports.push(Kin{id:speaker,daily,seen:Trace{minute:self.minute,repeats:0}});}
            }
        }
    }
}
