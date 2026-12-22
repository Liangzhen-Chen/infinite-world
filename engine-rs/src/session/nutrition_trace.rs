//! 与县域体检相同的首 45 天。仅本测试线程收集已经算出的买价，不介入决策与交割。
use super::*;
use crate::{body::UNIT,trade::Quote};
use std::{cell::RefCell,collections::{BTreeMap,BTreeSet},path::Path};

const SALT:&str="res_salt";
thread_local!{
    static WATCH:RefCell<Option<BTreeMap<String,Vec<Value>>>>=const{RefCell::new(None)};
}

pub(crate) fn observe(at:i64,id:&str,o:&Quote<'_>,cash:i128,purse:i128,target:i128,bounded:bool,
                      reference:Option<i128>,severity:i64,willing:i128){
    WATCH.with_borrow_mut(|current|{
        let Some(rows)=current else{return};
        if o.give!=SALT||!o.goods.wants_money{return;}
        let price=i128::from(o.want_qty);
        let value=price*target<=willing*i128::from(o.qty);
        let row=json!([at,o.id,o.qty,price,cash,purse,target,bounded,reference,severity,willing,
            o.reply,o.reason,o.cannot,value,!bounded||price<=purse]);
        rows.entry(id.to_owned()).or_default().push(row);
    });
}

#[test]
fn first_45_days_household_nutrition(){
    let d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(d,std::env::temp_dir().join(format!("county-nutrition-{}",std::process::id()))).unwrap();
    let opening=&s.d.initial.opening[0];
    let lodge=opening["cascade"]["lodge"]["allow"][0][0].clone();
    let create=json!({"payload":"act","act":opening["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
    assert_eq!(s.dispatch("act",json!({"route":"menu","body":create})).unwrap()["result"],"ok");
    let c=&s.data;
    let g=&mut s.game;
    let mut members=BTreeMap::<String,Vec<String>>::new();
    let mut children=BTreeSet::new();
    for (id,r) in &c.residents{
        members.entry(r.body.household.first().unwrap_or(id).clone()).or_default().push(id.clone());
        if c.growth.rates(r.body.profile,c.at,None,c.scale,|_,_,_,_,_|{}).unwrap().2.is_none(){
            children.insert(id.clone());
        }
    }
    let mut days=[[0usize;2];3];
    let mut affected=BTreeSet::new();
    let mut history=Vec::new();
    WATCH.with_borrow_mut(|m|*m=Some(BTreeMap::new()));
    for day in 1..=45{
        g.metrics=Default::default();
        assert_eq!(g.step(c,c.day)["result"],"ok");
        assert_eq!(g.minute,c.at+day*c.day);
        let stock=|id:&str|{
            // 与 health 的 funded 相同，另列本人能支付的最大一批、随身盐和放下的盐。
            let mut totals=[0i128;4];
            for (k,l) in g.ledger().held(id).filter(|(_,l)|l.qty>0){
                if c.items.get(&l.resource).is_some_and(|v|v.medium){
                    totals[0]+=l.qty;
                    if g.can_pay(c,id,k,l){totals[1]=totals[1].max(l.qty);}
                }
                if l.resource==SALT{totals[2+usize::from(l.place.is_some())]+=l.qty;}
            }
            totals
        };
        for (house,ids) in &members{
            let common=stock(house);
            let held:Vec<_>=ids.iter().map(|id|stock(id)).collect();
            let funded=common[0]>0||held.iter().any(|s|s[0]>0);
            let mut detail=Vec::new();
            for (id,q) in ids.iter().zip(held){
                let severity=g.actors()[id.as_str()].body_at(c,g.minute).needs.iter()
                    .find(|n|n.status=="status_salt_deficit").unwrap().severity;
                let child=children.contains(id);
                let lack=usize::from(severity>=UNIT/2);
                days[usize::from(child)][lack]+=1;
                if child&&funded{days[2][lack]+=1;}
                if child&&lack==1{affected.insert(house.clone());}
                if !ids.iter().any(|i|children.contains(i)){continue;}
                let meals:Vec<_>=g.metrics.eaten.iter().filter(|(_,i,k,_)|i==id&&k==SALT).map(|(t,_,_,n)|(*t,*n)).collect();
                let sales:Vec<_>=g.metrics.sales.iter().filter(|(_,i,k,_,_)|i==id&&k==SALT)
                    .map(|(seller,_,_,n,cash)|(seller,*n,*cash)).collect();
                detail.push(json!([id,child,severity,g.actors()[id.as_str()].site(),q,meals,sales]));
            }
            if !detail.is_empty(){
                let shared=(ids.first()!=Some(house)).then_some(common);
                history.push((house.clone(),json!([day,house,funded,shared,detail])));
            }
        }
    }
    let offers=WATCH.with_borrow_mut(Option::take).unwrap();
    println!("SALT-SUMMARY {}",json!([days,affected.len()]));
    for (house,row) in history{
        if affected.contains(&house){println!("SALT-HOUSE {row}");}
    }
    for house in affected{
        for id in &members[&house]{
            if let Some(rows)=offers.get(id){
                for part in rows.chunks(24){println!("SALT-ASK {}",json!([id,part]));}
            }
        }
    }
}
