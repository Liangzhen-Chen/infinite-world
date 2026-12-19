use crate::{body::UNIT, data::County, game::Game, ledger::{Leg,Lot,Source,Refusal,UNKNOWN}};
use serde::Serialize;
use serde_json::{Value,json};

#[derive(Clone,Serialize,serde::Deserialize)]
pub struct Reshape {
    since:i64, settled:i64, target:[i64;2], rem:[i64;2], floor_rem:[i64;2],
    credit:[i64;2], owners:Vec<String>, key:String,
}

fn resources(c:&County)->[&str;2] {
    let row=&c.reshape["matter"];
    [row["water"].as_str().unwrap(),row["tissue"].as_str().unwrap()]
}

impl Reshape {
    pub fn short(&self,i:usize,have:i64)->bool{have<self.target[i]}
    fn have(&self,c:&County,g:&Game)->[i64;2]{
        resources(c).map(|r|g.ledger.held(c.reshape["root"].as_str().unwrap())
          .find(|(_,l)|l.key==self.key && l.resource==r).map_or(0,|(_,l)|l.qty as i64))
    }
    pub fn shown(&self,c:&County,g:&Game,place:&str)->Value{
        let have=self.have(c,g);
        let parts:Vec<_>=resources(c).iter().enumerate().map(|(i,r)|json!({
            "resource":r,"have":have[i].to_string(),"need":self.target[i].to_string(),"place":place})).collect();
        json!({"since":self.since,"place":place,"parts":parts})
    }
    fn accrue(rate:&Value,rem:&mut[i64;2],minutes:i64,day:i64)->[i64;2]{
        std::array::from_fn(|i|{
            let n=rate[["water","dry"][i]].as_i64().unwrap()*minutes+rem[i];
            rem[i]=n%day;
            n/day
        })
    }
}

struct Material{leg:Leg,grams:i128,water:i128}
impl Material {
    fn per(&self)->[i128;2]{[self.water,self.grams*UNIT as i128-self.water]}
    fn split(&self,count:i128)->[i128;2]{
        let wet=count*self.water/UNIT as i128;
        [wet,count*self.grams-wet]
    }
    fn convert(mut self,credit:&mut[i64;2],need:&mut[i64;2])->Option<Leg>{
        let mut n=self.leg.qty;
        let mut useful=0;
        let unit=UNIT as i128;
        for (i,y) in self.per().into_iter().enumerate(){
            if y==0 || need[i]==0 {continue;}
            let lack=need[i] as i128;
            let cap=credit[i] as i128;
            if lack>cap {
                n=n.min(if i==0 {((cap+1)*unit-1)/y} else {cap*unit/y});
            }
            useful=useful.max(if i==0 {(lack*unit-1)/y+1}else{(lack-1)*unit/y+1});
        }
        n=n.min(useful);
        let mut used=0;
        for (i,got) in self.split(n).into_iter().enumerate(){
            let take=got.min(need[i] as i128) as i64;
            credit[i]-=take;
            need[i]-=take;
            used+=take;
        }
        self.leg.qty=n;
        (used>0).then_some(self.leg)
    }
}

impl Game{
    pub fn terminate(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        let r=&c.reshape;
        let rules=&r["records"];
        let cognition=&rules[r["cognition"].as_str().ok_or(UNKNOWN)?];
        let disposition=cognition["atTerminate"].as_str().ok_or(UNKNOWN)?;
        if rules[r["activity"].as_str().ok_or(UNKNOWN)?]["atTerminate"]!="clear"{return Err(UNKNOWN);}
        let core=&r["core"];
        let immortal=self.ledger.held(id).any(|(_,l)|l.resource==core["resource"] && l.purpose==core["purpose"] && l.qty>0);
        self.interrupt(c,id)?;
        let actor=&self.actors[id];
        let corpse=format!("{}@{}",id,self.minute);
        let m=&r["matter"];
        let grams=(actor.body.mass*m["gramsPerKg"].as_i64().ok_or(UNKNOWN)?+c.scale/2)/c.scale;
        let water=(grams*r["water"].as_i64().ok_or(UNKNOWN)?+UNIT/2)/UNIT;
        let mut owners=actor.body.household.clone();
        owners.push(corpse.clone());
        owners.sort();
        owners.dedup();
        let rec=Reshape{since:self.minute,settled:self.minute,target:[water,grams-water],owners,
            rem:[0;2],floor_rem:[0;2],credit:[0;2],key:format!("{}{}",m["lotPrefix"].as_str().ok_or(UNKNOWN)?,id)};
        self.ledger.index_owner(id,false);
        let mut goods=self.ledger.goods.remove(id).unwrap_or_default();
        let keep:Vec<_>=goods.iter().filter(|(_,l)|!c.items.contains_key(&l.resource)).map(|(k,_)|k.clone()).collect();
        for k in keep {
            self.ledger.goods.entry(id.into()).or_default().insert(k.clone(),goods.remove(&k).unwrap());
        }
        for lot in goods.values_mut(){
            lot.owner=corpse.clone();
            lot.holding=None;
            lot.place.get_or_insert_with(||actor.site.clone());
        }
        self.abandoned.insert(corpse.clone());
        self.ledger.goods.insert(corpse.clone(),goods);
        self.ledger.index_owner(id,true);
        self.ledger.index_owner(&corpse,true);
        let a=self.actors.get_mut(id).unwrap();
        a.reshape=immortal.then_some(rec);
        a.lost=true;
        a.anchor=None;
        a.wake=None;
        a.activity=None;
        a.body.meals.clear();
        a.body.household.clear();
        a.body.grants.clear();
        a.body.holdings.retain(|e|e["kind"]==c.parameters.seat);
        a.home=None;
        if disposition=="clear" || disposition=="hold" && !immortal {
            a.autonomous=None;
            a.observations.clear();
            a.memory=json!({});
            a.known.clear();
            a.trials.clear();
            a.recall=Default::default();
            a.familiar.clear();
        }
        self.withdraw(id);
        Ok(())
    }

    fn raw_material(&self,c:&County,id:&str,r:&Reshape)->Vec<Material>{
        let a=&self.actors[id];
        let mut rows=vec![];
        let unit=c.reshape["matter"]["gramsPerKg"].as_i64().unwrap();
        let mut collect=|from:Source,resource:&str,qty:i128,water_only:bool|{
            let Some(item)=c.items.get(resource) else{return;};
            let Some(wet)=item.wet else{return;};
            if qty<=0 || (water_only && wet!=UNIT) || item.supply[&a.body.species].is_empty(){return;}
            let grams=(item.mass*unit/c.scale) as i128;
            rows.push(Material{leg:Leg{from,resource:resource.into(),qty,to:None},grams,water:grams*wet as i128});
        };
        for owner in &r.owners {
            for (k,l) in self.ledger.held(owner).filter(|(_,l)|l.spendable&&l.place.as_ref()==Some(&a.site)){
                collect(Source::Lot(owner.clone(),k.clone()),&l.resource,l.qty,false);
            }
        }
        for s in c.sources.get(&a.site).into_iter().flatten(){
            collect(Source::Field(s.unit.clone(),s.stock.clone()),&s.product,self.ledger.reserves[&s.unit][&s.stock],true);
        }
        rows
    }

    pub fn reshape_watch(&self,c:&County,id:&str)->Option<([i64;2],[bool;2])>{
        let r=self.actors[id].reshape.as_ref()?;
        let have=r.have(c,self);
        let sources=self.raw_material(c,id,r);
        Some((have,std::array::from_fn(|i|have[i]<r.target[i] && sources.iter().any(|s|s.per()[i]>0))))
    }

    pub fn reshape_tick(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        let a=&self.actors[id];
        let Some(mut r)=a.reshape.clone() else{return Ok(())};
        let dt=self.minute-r.settled;
        if dt<=0{return Ok(());}
        let fast=Reshape::accrue(&c.reshape["stockGramsPerDay"],&mut r.rem,dt,c.day);
        let floor=Reshape::accrue(&c.reshape["ambientGramsPerDay"],&mut r.floor_rem,dt,c.day);
        let have=r.have(c,self);
        let mut need=std::array::from_fn(|i|(r.target[i]-have[i]).max(0));
        let supplies=self.raw_material(c,id,&r);
        for i in 0..2{
            r.credit[i]=if need[i]>0 && supplies.iter().any(|x|x.per()[i]>0){r.credit[i]+fast[i]-floor[i]}else{0};
        }
        let legs:Vec<_>=supplies.into_iter().filter_map(|s|s.convert(&mut r.credit,&mut need)).collect();
        for i in 0..2{need[i]=(need[i]-floor[i]).max(0);}
        let matter=&c.reshape["matter"];
        let owner=c.reshape["root"].as_str().ok_or(UNKNOWN)?;
        let purpose=matter["purpose"].as_str().ok_or(UNKNOWN)?;
        let revived=need==[0;2];
        let rule=&c.reshape["records"][c.reshape["cognition"].as_str().ok_or(UNKNOWN)?];
        if revived && rule["atTerminate"]=="hold" && rule["atRevive"].as_str().is_none(){return Err(UNKNOWN);}
        self.ledger.post(c,&legs)?;
        self.ledger.index_owner(owner,false);
        for (i,resource) in resources(c).into_iter().enumerate(){
            let balance=r.target[i]-need[i];
            *self.ledger.production.entry(resource.into()).or_default()+=(balance-have[i]) as i128;
            let batches=self.ledger.goods.entry(owner.into()).or_default();
            let key=format!("{purpose}/{resource}/{}",r.key);
            if revived {
                *self.ledger.outflow.entry(resource.into()).or_default()+=balance as i128;
                batches.remove(&key);
            }else if balance>0 {
                batches.insert(key,Lot{key:r.key.clone(),owner:owner.into(),purpose:purpose.into(),resource:resource.into(),
                    good:c.products.id.get(resource).copied(),
                    qty:balance.into(),instance:None,holding:None,wear:None,spendable:true,loose:true,place:Some(a.site.clone())});
            }
        }
        let a=self.actors.get_mut(id).unwrap();
        self.ledger.index_owner(owner,true);
        r.settled=self.minute;
        if !revived {a.reshape=Some(r);return Ok(());}
        if rule["atTerminate"]=="hold" && rule["atRevive"]=="clear"{
            a.autonomous=None;
            a.observations.clear();
            a.memory=json!({});
            a.known.clear();
            a.trials.clear();
            a.recall=Default::default();
            a.familiar.clear();
        }
        a.reshape=None;
        a.lost=false;
        a.activity=None;
        a.settled=self.minute;
        for n in &mut a.body.needs{n.severity=n.revive.unwrap_or(0);}
        self.wake(id,self.minute);
        Ok(())
    }
}
