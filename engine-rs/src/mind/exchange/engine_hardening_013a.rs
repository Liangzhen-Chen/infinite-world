use super::*;
use crate::{data::County,game::Game,ledger::Source};

impl Belief<'_>{
    fn original_sell(&self,talk:Option<(bool,i64)>)->Option<Plan>{
        let v=&self.view;
        // 应卖只接求物单，且必须从本人手上的散货中交割。
        if !v.lots.iter().any(|(k,l)|self.sale_lot(k,l)&&
            l.good.is_some_and(|g|!self.products.medium[g.0])){return None;}
        let mut answer=None;
        let mut offers=Vec::new();
        let mut coin=None;
        for o in v.offers.iter().filter(|o|!o.mine&&!o.busy&&!o.goods.wants_money&&match talk{
            None=>!o.reply,
            // 未还过价的公开易物单已在首次应卖时核过，不参与现金还价。
            Some((heard,_))=>o.reply==heard&&(o.reply||o.goods.gives_money)&&self.can_reply(o),
        }){
            // 按完整候选集取最小计价货币，只为本人有可交割货批的候选分配排序空间。
            if o.goods.gives_money&&coin.is_none_or(|g|o.goods.give<g){coin=Some(o.goods.give);}
            // 交割已被本轮投影拒绝的单只可能走货币还价。实物公开单已在首次应卖时核过。
            if o.cannot().is_some()&&(talk.is_none()||!o.goods.gives_money){continue;}
            if self.recall.job().is_some_and(|j|j.want!=o.goods.want&&self.job_uses(o.goods.want)){continue;}
            if let Some((key,_))=v.lots.iter().filter(|(k,l)|l.good==Some(o.goods.want)&&self.sale_lot(k,l)&&l.qty>=o.want_qty as i128)
                .max_by(|(ka,a),(kb,b)|a.qty.cmp(&b.qty).then(kb.cmp(ka))){
                if o.goods.gives_money&&!self.can_sell_amount(o.goods.want,o.want_qty.into()){continue;}
                offers.push((o,key));
            }
        }
        offers.sort_unstable_by(|(a,_),(b,_)|b.reply.cmp(&a.reply).then_with(||self.worth(coin,Order::seen(self,a),a.want_qty,Order::seen(self,b),b.want_qty)));
        for (o,key) in offers{
            let qty=o.want_qty as i128;
            let order=Order::seen(self,o);
            let delta=[(order.want,-qty)];
            if !o.goods.gives_money{
                if o.cannot().is_none()&&self.may_sell(order,&delta,0){return self.selection(o,None);}
                continue;
            }
            let Some((reserve,opening,floor))=self.reserve(o.want,o.give,qty) else{continue;};
            let Some((_,pressure))=talk else{
                if o.qty as i128>=reserve&&o.cannot().is_none(){return self.selection(o,None);}
                continue;
            };
            let ask=opening-(opening-floor)*self.concede(o,pressure) as i128/UNIT as i128;
            let last=o.replied.map(|(goods,cost)|ceil(cost as i128*qty,goods.into()));
            let price=last.map_or(ask,|n|ask.min(n));
            let moved=last.is_none_or(|n|price<n);
            let they_moved=o.previous.is_none_or(|(coins,goods)|o.qty as i128*goods as i128>coins as i128*qty);
            if o.qty as i128>=price || (!moved||!they_moved)&&o.qty as i128>=floor{
                if o.reply&&o.cannot().is_none(){return self.selection(o,None);}
                continue;
            }
            if moved && o.answerable && answer.is_none(){answer=self.selection(o,Some((key,qty,price)));}
        }
        answer
    }

}

fn shown(plan:Option<Plan>)->serde_json::Value{
    match plan{
        None=>serde_json::Value::Null,
        Some(Plan::Start(a,t))=>serde_json::json!(["start",a,t]),
        Some(Plan::Negotiate(op,s))=>serde_json::json!([op,s.targets,s.numbers,s.lot]),
        Some(Plan::Idle(t))=>serde_json::json!(["idle",t]),
    }
}

#[test]
fn cached_quotes_match_the_original_search_for_real_listings(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    // 逐个真实可用的钱袋发同货异量求购，不注入 Quote 或假成交。
    let coin=c.items.iter().find(|(_,it)|it.medium&&it.trade).unwrap().0;
    let food=&c.inventory.iter().find(|l|l.qty>=4&&c.items.get(&l.resource).is_some_and(|it|
        it.trade&&it.supply.values().any(|s|s.values().any(|&n|n>0)))).unwrap().resource;
    let (maker,key)=c.residents.keys().find_map(|id|{
        if !g.actors()[id].able(&c){return None;}
        g.payment(id,coin,4).map(|key|(id,key))
    }).unwrap();
    for qty in [1,2,5,1]{
        let mut s=Selection::default();
        s.lot=Some((maker.clone(),key.clone()));
        s.targets.insert("want".into(),food.clone());
        s.numbers.extend([("qty".into(),1),("wantQty".into(),qty),("minutes".into(),c.day)]);
        g.trade(&c,maker,"offer.post",&s).unwrap();
    }
    let home=g.actors()[maker].site().clone();
    let pos=g.actors()[maker].pos().clone();
    let mut checked=0;
    let mut refused=0;
    for id in c.residents.keys().filter(|id|*id!=maker).take(12){
        let a=&g.actors()[id];
        let supply=g.ledger().reachable(id,&a.body,a.site(),a.home.as_deref()).into_iter()
            .find(|(_,l)|l.resource==*food&&l.place.is_some()&&l.qty>=4)
            .map(|(key,l)|(key.clone(),l.owner.clone()));
        if let Some((key,owner))=supply{
            g.post(&c,&[crate::ledger::Leg{from:Source::Lot(owner,key),resource:food.clone(),qty:4,to:Some((id.clone(),None))}]).unwrap();
            checked+=1;
        }
        g.land(&c,id,home.clone(),pos.clone(),None);
        let b=g.projected(&c,id).unwrap();
        for talk in [None,Some((false,UNIT)),Some((true,UNIT))]{
            assert_eq!(shown(b.sell(talk)),shown(b.original_sell(talk)));
        }
        let denied=b.view.offers.iter().find(|o|!o.mine&&o.cannot().is_some()).map(|o|o.id.to_owned());
        drop(b);
        if let Some(offer)=denied{
            let mut accept=Selection::default();
            accept.targets.insert("offer".into(),offer);
            let before=serde_json::to_vec(&g).unwrap();
            assert!(g.trade(&c,id,"offer.accept",&accept).is_err());
            assert_eq!(serde_json::to_vec(&g).unwrap(),before);
            refused+=1;
        }
    }
    assert!(checked>0);
    assert!(refused>0);
}
