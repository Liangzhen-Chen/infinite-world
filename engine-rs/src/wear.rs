//! 取用时只磨损装入量增加的容器。使用前已盛的量和新增量按逐件物、散货顺序落入连续区间。
use crate::{body::Table,data::County,game::Game,ledger::{Ledger,Leg,Source,Refusal,UNKNOWN}};
use serde::Deserialize;
use std::collections::BTreeSet;

#[derive(Deserialize)]
pub struct Usage{
    pub rules:Table<Rule>,
    pub aged:Table<(i64,i64)>,
    stems:Table<String>,
    prefix:String,
    taken:BTreeSet<String>,
}

#[derive(Deserialize)]
pub struct Rule{
    pub per:i64,pub into:String,pub qty:i64,infix:String,
}

impl Game{
    // 器具碎裂前只问本人知道的数量，家中的旧观察和家人口述均可能失效。
    fn known_count(&self,c:&County,id:&str,resource:&str)->i128{
        let v=self.local_goods(c,id);
        let g=c.products.id[resource];
        let own=v.lots.iter().filter(|(_,l)|l.resource==resource).map(|(_,l)|l.qty).sum::<i128>();
        let stored=v.recalled.iter().map(|(_,o)|{
            o.stored.iter().filter(|l|l.spendable&&l.resource==resource).map(|l|l.balance).sum::<i128>()+
                o.household.iter().filter(|(k,_)|*k==g).map(|(_,q)|q).sum::<i128>()
        }).sum::<i128>();
        own+stored+self.household(c,id).iter().flat_map(|r|&r.carried).filter(|(k,_)|*k==g).map(|(_,q)|q).sum::<i128>()
    }

    pub fn write_take(&mut self,c:&County,id:&str,leg:Leg)->Result<(),Refusal>{
        if !c.products.needs_vessel(&leg.resource){return self.ledger.post(c,&[leg]);}
        #[cfg(test)]
        let source=match &leg.from{
            Source::Field(unit,stock)=>(unit.clone(),stock.clone(),self.ledger.reserves[unit][stock],leg.qty,leg.resource.clone()),
            _=>unreachable!()
        };
        let actor=&self.actors[id];
        let mut used=Vec::new();
        let mut before=0;
        for (key,l) in self.ledger.held(id).filter(|(_,l)|l.place.is_none()){
            if l.resource==leg.resource{before+=l.qty;}
            let cap=Ledger::capacity(c,l,&leg.resource)?;
            if cap>0{used.push((key,l,cap));}
        }
        used.sort_unstable_by(|(k,l,_),(a,b,_)|(l.instance.is_none(),l.instance.as_deref().unwrap_or(k.as_str()))
            .cmp(&(b.instance.is_none(),b.instance.as_deref().unwrap_or(a.as_str()))));
        let after=before+leg.qty;
        let mut capacity=0;
        let mut broken=0;
        let mut issued=self.ledger.issued.get(id).copied().unwrap_or_default();
        let mut updates=Vec::new();
        let mut split=Vec::new();
        let mut losses=Vec::new();
        let mut legs=Vec::new();
        for (key,l,cap) in used{
            let start=capacity;
            capacity+=cap*l.qty;
            let Some(rule)=c.usage.rules.get(&l.resource) else{continue};
            if start>=after||capacity<=before{continue;}
            let lo=(before-start).max(0)/cap;
            let hi=((after-start+cap-1)/cap).min(l.qty);
            for _ in lo..hi{
                let left=l.wear.map_or(c.scale,|w|w.0)-rule.per;
                if left<=0{
                    broken+=cap;
                    let had=i64::try_from(self.known_count(c,id,&l.resource)).map_err(|_|UNKNOWN)?;
                    losses.push((l.instance.clone(),c.products.id[&l.resource],had));
                    legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:l.resource.clone(),qty:1,to:None});
                    legs.push(Leg{from:Source::Craft,resource:rule.into.clone(),qty:rule.qty as i128,to:Some((id.into(),Some(actor.site.clone())))});
                }else if l.loose{
                    let stem=c.usage.stems.get(id).ok_or(UNKNOWN)?;
                    let inst=loop{
                        let name=format!("{}{stem}_{issued}",rule.infix);
                        issued+=1;
                        if !c.usage.taken.contains(&name)&&self.created.get(&name).is_none(){break name;}
                    };
                    let mut lot=l.clone();
                    lot.qty=1;
                    lot.loose=false;
                    lot.instance=Some(inst);
                    lot.holding=Some(c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?.into());
                    lot.wear=Some((left,self.minute/c.day));
                    lot.key=format!("{}{}",c.usage.prefix,lot.instance.as_ref().unwrap());
                    let dest=format!("{}/{}/{}",lot.purpose,lot.resource,lot.key);
                    if self.ledger.goods[id].contains_key(&dest){return Err(UNKNOWN);}
                    split.push((key.clone(),dest,lot));
                }else{
                    updates.push((key.clone(),left));
                }
            }
        }
        let spill=(after-(capacity-broken)).max(0);
        if spill>0{
            // 先扣随身旧量，再从新增的来源腿分出洒掉的量，总共只扣一次库存。
            let mut rest=spill;
            for (key,l) in self.ledger.held(id).filter(|(_,l)|l.place.is_none()&&l.resource==leg.resource){
                if rest==0{break;}
                let qty=rest.min(l.qty);
                legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:l.resource.clone(),qty,to:None});
                rest-=qty;
            }
            if rest>0{legs.push(Leg{qty:rest,to:None,..leg.clone()});}
            if leg.qty>rest{legs.push(Leg{qty:leg.qty-rest,..leg});}
        }else{legs.push(leg);}
        self.ledger.post(c,&legs)?;
        #[cfg(test)]
        if !losses.is_empty(){eprintln!("BREAK {} {id} {} spilled={spill}",self.minute,losses.len());}
        let actor=self.actors.get_mut(id).unwrap();
        let row=self.ledger.goods.get_mut(id).unwrap();
        self.metrics.worn+=(updates.len()+split.len()+losses.len()) as u64;
        self.metrics.broken+=losses.len() as u64;
        self.metrics.spilled+=spill as u64;
        for (key,left) in updates{row.get_mut(&key).unwrap().wear=Some((left,self.minute/c.day));}
        if !split.is_empty(){self.ledger.issued.insert(id.into(),issued);}
        for (key,dest,lot) in split{
            let source=row.get_mut(&key).unwrap();
            source.qty-=1;
            if source.qty==0{row.remove(&key);}
            actor.body.holdings.push(serde_json::json!({"subject":lot.instance,"kind":lot.holding,"template":c.items[&lot.resource].item}));
            row.insert(dest,lot);
        }
        for (inst,g,had) in losses{
            if let Some(inst)=inst{actor.body.holdings.retain(|e|e["subject"]!=inst);}
            if let Some((_,n))=actor.recall.wants.iter_mut().find(|(k,_)|*k==g){*n=(*n).max(had);}
            else{actor.recall.wants.push((g,had));}
        }
        #[cfg(test)]
        {
            let (unit,stock,was,qty,name)=source;
            assert_eq!(was-self.ledger.reserves[&unit][&stock],qty);
            let held=self.ledger.carried(id).filter(|l|l.resource==name).map(|l|l.qty).sum::<i128>();
            assert_eq!(held+spill,before+qty);
        }
        Ok(())
    }
}
