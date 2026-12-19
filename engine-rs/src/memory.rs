use crate::{body::{Body,UNIT,ratio},data::{County,Parameters},game::{Game,Actor},index::{Site,Person,Good}};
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
#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Kin{
    pub carried:Vec<(Good,i128)>,
    pub bids:Vec<(Good,i64)>,
    pub asks:Vec<(Good,i64)>,
    pub stall:Vec<(Good,i64)>,
    pub wants:Vec<(Good,i64)>,
    pub id:Person,pub seen:Trace,pub daily:Vec<i64>,
}
#[derive(Serialize,serde::Deserialize)]
pub struct Bargain{
    pub site:Site,pub offered:String,pub wanted:String,pub qty:i64,pub cost:i64,pub minute:i64,
}
#[derive(Serialize,Clone,Copy,serde::Deserialize)]
pub struct Order{
    pub seq:u64,pub site:Site,pub expires:i64,pub give:Good,pub qty:i64,pub want:Good,pub count:i64,
}
#[derive(Serialize,Default,serde::Deserialize)]
pub struct Recall{
    pub wants:Vec<(Good,i64)>,
    pub job:Option<Order>,
    pub orders:Vec<(Good,i64,Trace)>,
    pub stall:Vec<(Good,i64)>,
    pub goal:Option<(Site,usize)>,
    pub deals:Vec<Deal>,
    pub kin:Vec<Kin>,
    pub haggle:Vec<Bargain>,
    pub market:Option<Site>,
    pub buffer:Option<i64>,
}

impl Body{
    pub fn gravity(&self,index:usize)->usize{
        let row=&self.needs[index];
        let next=row.overflow.as_ref().and_then(|k|self.needs.iter().position(|m|&m.id==k));
        row.marks.iter().filter(|&&m|m<=row.severity).count()+next.map_or(0,|i|self.gravity(i))
    }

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
        self.recall.stall.clear();
        self.recall.orders.retain(|(_,_,t)|t.fresh(p,now));
        for e in &mut self.trials{e.stuck=None;}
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
        let Some(k)=a.trials.iter().position(|t|t.site==site&&t.need==need&&t.seen.fresh(&c.parameters,self.minute)) else{return};
        let view=self.perceive(c,id);
        let one=|name:&str|c.items.get(name).is_some_and(|it|it.supply[&view.body.species].get(&view.body.needs[need].id).is_some_and(|v|*v>0));
        let success=view.lots.iter().any(|(_,l)|l.qty>0&&one(&l.resource))||
            view.here.iter().any(|s|s.available>0&&one(&s.row.product));
        let a=&mut self.actors[index];
        let trial=&mut a.trials[k];
        if success{trial.won+=1;trial.stuck=None;}
        else{trial.lost+=1;trial.stuck=Some(a.body.gravity(need));}
        trial.seen.revisit(&c.parameters,self.minute);
    }

    // 当面沟通只投影家人自己知道的存货，不能查询放在别处的货堆。
    fn report(&self,c:&County,listener:Person,speaker:Person)->Kin{
        let b=&self.actors[speaker];
        let name=self.actors.name(speaker);
        let daily=self.actors[listener].body.needs.iter().map(|need|{
            b.body.needs.iter().find(|n|n.id==need.id)
                .map_or(0,|n|ratio(ratio(n.awake,n.reserve,UNIT),UNIT,need.reserve))
        }).collect();
        let mut carried:Vec<_>=self.ledger.held(name).filter(|(_,l)|l.spendable&&l.place.as_ref().is_none_or(|p|p==&b.site))
            .filter_map(|(_,l)|Some((*c.products.id.get(&l.resource)?,l.qty))).collect();
        for o in &b.observations{
            if o.site==b.location||!(Trace{minute:o.minute,repeats:o.encounters}).fresh(&c.parameters,self.minute){continue;}
            carried.extend(o.stored.iter().filter(|l|l.spendable).filter_map(|l|Some((*c.products.id.get(&l.resource)?,l.balance))));
        }
        let mut bids=vec![];
        let mut asks=vec![];
        for o in self.offers.values().filter(|o|o.maker==name&&o.expires>self.minute&&o.party.is_none()){
            bids.push((c.products.id[&o.want],o.want_qty));
            asks.push((c.products.id[&o.give],o.qty));
        }
        Kin{id:speaker,seen:Trace{minute:self.minute,repeats:0},daily,wants:b.recall.wants.clone(),
            carried,bids,asks,stall:b.recall.stall.clone()}
    }

    fn housemates(&self,me:Person)->Vec<Person>{
        let a=&self.actors[me];
        if a.home.as_ref()!=Some(&a.site)||a.body.household.is_empty(){return vec![];}
        self.occupants[&a.site].iter().filter_map(|name|{
            let other=self.actors.id(name);
            let b=&self.actors[other];
            (other!=me&&!b.lost&&b.home.as_ref()==Some(&a.site)&&a.body.household.iter().any(|h|b.body.household.contains(h))).then_some(other)
        }).collect()
    }

    pub fn household<'a>(&'a self,c:&County,id:&str)->Vec<std::borrow::Cow<'a,Kin>>{
        let me=self.actors.id(id);
        let present=self.housemates(me);
        let heard=self.actors[me].recall.kin.iter().filter(|r|!present.contains(&r.id)&&r.seen.fresh(&c.parameters,self.minute));
        heard.map(std::borrow::Cow::Borrowed).chain(present.iter().map(|&peer|
            std::borrow::Cow::Owned(self.report(c,me,peer)))).collect()
    }

    // 离家后只能凭分开时听到的自述。反复听到原话不延长记忆。
    pub fn meet(&mut self,c:&County,id:&str){
        let me=self.actors.id(id);
        for peer in self.housemates(me){
            for (listener,speaker) in [(me,peer),(peer,me)]{
                let next=self.report(c,listener,speaker);
                let reports=&mut self.actors[listener].recall.kin;
                if let Some(entry)=reports.iter_mut().find(|r|r.id==speaker){
                    if !entry.seen.fresh(&c.parameters,self.minute)||entry.wants!=next.wants||entry.daily!=next.daily||
                        entry.carried!=next.carried||entry.bids!=next.bids||entry.asks!=next.asks||entry.stall!=next.stall{
                        *entry=next;
                    }
                }else{reports.push(next);}
            }
        }
    }
}
