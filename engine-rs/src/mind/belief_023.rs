//! 单次决策的派生值；不写入 Game 或存档，覆盖层重建时全部失效。
use super::*;
use crate::phases::Phase;

impl<'a> Belief<'a>{
    pub(super) fn kin(&self)->&Vec<std::borrow::Cow<'a,crate::memory::Kin>>{&self.household().0}
    pub(super) fn pantry(&self)->&Vec<(crate::index::Good,i128)>{&self.household().1}
    fn household(&self)->&(Vec<std::borrow::Cow<'a,crate::memory::Kin>>,Vec<(crate::index::Good,i128)>){
        self.household.get_or_init(||{
            let _span=Phase::Household.start();
            #[cfg(test)]
            self.builds.built(0);
            let mut pantry=Vec::new();
            let kin=if self.household_enabled{
                let kin=self.game.household(self.county,self.view.id);
                pantry.reserve(self.view.lots.len()+kin.iter().map(|k|k.carried.len()).sum::<usize>()+
                    self.view.recalled.iter().map(|(_,o)|o.stored.len()+o.household.len()).sum::<usize>());
                self.view.inventory(self.county,&kin,|g,q|pantry.push((g,q)));
                pantry.sort_unstable_by_key(|(g,_)|*g);
                pantry.dedup_by(|b,a|{
                    if b.0!=a.0{return false;}
                    a.1+=b.1;
                    true
                });
                kin
            }else{vec![]};
            (kin,pantry)
        })
    }
    pub(super) fn daily_values(&self)->&Vec<i64>{
        self.daily.get_or_init(||{
            #[cfg(test)]
            self.builds.built(1);
            self.view.body.needs.iter().enumerate().map(|(i,n)|{
                if n.reserve==0{return n.awake;}
                n.awake+self.kin().iter().map(|k|{
                    let peer=k.courses[i];
                    ratio(ratio(peer.awake,peer.reserve,UNIT),UNIT,n.reserve)
                }).sum::<i64>()
            }).collect()
        })
    }
    pub(super) fn craft(&self)->&Vec<(&'a str,&'a crate::data::Recipe,i64)>{
        self.craft.get_or_init(||{
            let _span=Phase::Skills.start();
            #[cfg(test)]
            self.builds.built(3);
            if self.skills_enabled{self.game.available_crafts(self.county,self.view.id)}else{vec![]}
        })
    }
    pub(super) fn filled(&self)->Result<&Vec<(usize,crate::index::Good)>,Refusal>{
        self.filled.get_or_init(||{
            let _span=Phase::Packing.start();
            #[cfg(test)]
            self.builds.built(2);
            // project_vessels 管理 packed 的唯一借用；这里不另借 packed。
            if self.packing_enabled{self.game.ledger().project_vessels(self.county,&self.view.lots)}else{Ok(vec![])}
        }).as_ref().map_err(|e|*e)
    }
    pub(super) fn harvest(&self)->Result<&Vec<(Draw<'a>,i64,&'a str,i64)>,Refusal>{
        self.harvest.get_or_init(||{
            let _span=Phase::Draws.start();
            #[cfg(test)]
            self.builds.built(4);
            let c=self.county;
            let v=&self.view;
            let id=v.id;
            let recall=&self.recall;
            let food=c.products.nourishing.get(&v.body.species);
            let assigned=self.agreements.iter().any(|r|r.counterparty.as_deref()==Some(id));
            let mut harvest=vec![];
            for s in &v.here{
                let row=s.row;
                let g=c.products.tap_good[s.tap.0];
                if s.available<=0 || !self.orders&&food.is_some_and(|v|!v[g.0])&&
                    !(c.products.fuel[g.0]&&(recall.wants.iter().any(|&(k,_)|g==k)||
                        v.lots.iter().any(|(_,l)|l.good.is_some_and(|k|c.products.made[k.0])&&l.place.is_none())))
                    &&!assigned{continue;}
                if row.vessel&&!v.lots.iter().any(|(_,l)|l.place.is_none()&&l.good.is_some_and(|k|c.products.container[k.0])){continue;}
                let mut qty=match self.game.limit_at(c,id,row,s.available,||(v.motion,
                    *self.mass.get_or_init(||self.game.ledger().mass(c,id)))){
                    Ok(n)=>n,Err(e) if crate::ledger::precondition(e)=>continue,Err(e)=>return Err(e)
                };
                if row.vessel&&self.order_active{
                    qty=qty.min(vessel::free(v,&c.items,recall,&c.products,&c.parameters,&row.product));
                    if qty<=0{continue;}
                }
                for (method,m) in &c.parameters.methods{
                    if !m.kinds.contains(&row.kind){continue;}
                    let mass=c.products.mass[g.0];
                    let qty=qty.min(c.parameters.work_limit as i128*m.rate as i128/mass as i128);
                    if qty<=0{continue;}
                    let time=ceiling(qty*mass as i128,m.rate);
                    let action=Draw{point:s.point,stock:&row.stock,method,asked:qty as i64};
                    harvest.push((action,time,row.product.as_str(),qty as i64));
                    break;
                }
            }
            Ok(harvest)
        }).as_ref().map_err(|e|*e)
    }
    pub(super) fn unavailable(&self)->&Vec<&'a str>{
        self.unavailable.get_or_init(||{
            #[cfg(test)]
            self.builds.built(5);
            let id=self.view.id;
            self.view.lots.iter().filter(|(k,l)|l.owner==id&&l.place.is_none()&&
                (!l.loose||l.good.is_some_and(|g|self.products.container[g.0]))&&
                (!l.loose&&l.holding.as_deref()!=self.parameters.stow["carryKind"].as_str()||
                    !self.game.can_pay(self.county,id,k,l))).map(|(k,_)|k.as_str()).collect()
        })
    }
    // 内层候选函数可提前终止，但 Err 始终留在原 Result 中，绝不替换成空组件。
    // 决策边界在移交感知、采用候选或任何写入前显式传播，不让失败候选落地。
    pub(super) fn check(&self)->Result<(),Refusal>{
        if let Some(Err(e))=self.filled.get(){return Err(*e);}
        if let Some(Err(e))=self.harvest.get(){return Err(*e);}
        Ok(())
    }
}
