use super::*;

fn shown(step:Option<Step>)->serde_json::Value{
    use serde_json::json;
    let selection=|s:Selection|json!([s.targets,s.numbers,s.lot]);
    match step{
        None=>serde_json::Value::Null,
        Some(Step::Commit(op,s))=>json!(["commit",op,selection(s)]),
        Some(Step::Go(a,t))=>json!(["go",a,t]),
        Some(Step::Submit(s,t))=>json!(["submit",selection(s),t]),
        Some(Step::Seek(a,t,(site,i)))=>json!(["seek",a,t,site.0,i]),
        Some(Step::Meet(t))=>json!(["meet",t]),
        Some(Step::Work(a,t,id))=>json!(["work",a,t,id]),
    }
}

#[test]
fn reused_search_matches_baseline_per_order_and_after_acceptance(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (issuer,point,good)=c.residents.keys().find_map(|id|{
        if !g.actors()[id].able(&c){return None;}
        let (point,goods)=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next()?;
        Some((id,point,goods[0].clone()))
    }).unwrap();
    let mut offer=Selection::default();
    offer.targets.extend([("source".into(),point.clone()),("want".into(),good)]);
    offer.numbers.extend([("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
    let mut ids=Vec::new();
    for qty in [2,3,2,4,2,3,2,4,2,3,2,4]{
        offer.numbers.insert("qty".into(),qty);
        let row=g.mutate_obligation(&c,issuer,"obligation.post",&offer).unwrap();
        ids.push(row["id"].as_str().unwrap().to_owned());
    }
    let (site,pos)=(g.actors()[issuer].site().clone(),g.actors()[issuer].pos().clone());
    let workers=c.residents.keys().filter(|id|*id!=issuer&&g.actors()[*id].able(&c)).take(12).cloned().collect::<Vec<_>>();
    let mut compared=0;
    for id in &workers{
        g.land(&c,id,site.clone(),pos.clone(),None);
        let b=g.projected(&c,id).unwrap();
        assert_eq!(b.agreements.len(),ids.len());
        assert_eq!(shown(g.agreement_step(&c,id,&b)),shown(g.original_agreement_step(&c,id,&b)));
        compared+=1;
    }
    assert!(compared>0);
    let worker=&workers[0];
    let mut accept=Selection::default();
    accept.targets.insert("id".into(),ids[0].clone());
    g.mutate_obligation(&c,worker,"obligation.accept",&accept).unwrap();
    // 承约后的去程和现场分批取用都保留 remaining.min(max) 的行为。
    for at_source in [false,true]{
        if at_source{
            let landing=g.projected(&c,worker).unwrap().outward(&c,g.actors()[worker].pos(),&point).unwrap().1;
            g.land(&c,worker,point.clone(),landing,None);
        }
        let b=g.projected(&c,worker).unwrap();
        let actual=shown(g.agreement_step(&c,worker,&b));
        assert!(!actual.is_null());
        assert_eq!(actual,shown(g.original_agreement_step(&c,worker,&b)));
    }
}

#[test]
fn shared_trip_matches_separate_walks_and_order_ranking(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    for id in c.residents.keys(){
        if !g.actors()[id].able(&c){continue;}
        let b=g.projected(&c,id).unwrap();
        let pos=g.actors()[id].pos();
        for (point,rows) in &c.sources{
            if point==b.view.site||c.places[point].town!=c.places[b.view.site].town{continue;}
            let Some(row)=rows.iter().find(|s|!s.vessel&&!s.facility)else{continue};
            let name=&row.product;
            let good=c.products.id[name];
            let Some(out)=b.outward(&c,pos,point)else{continue};
            let Some(first)=b.assignment_time(&c,pos,point,name,1)else{continue};
            let rate=c.parameters.methods.values().find(|m|m.kinds.contains(&row.kind)).unwrap().rate;
            let larger=(rate/b.items[name].mass+1).max(2);
            assert!(b.draw_time(&c,point,name,larger)>b.draw_time(&c,point,name,1));
            let mut legs=vec![(point.as_str(),Some(out))];
            let mut ranking=Vec::new();
            for (seq,n) in [1,2,larger,1].into_iter().enumerate(){
                let leg=reuse(&mut legs,point.as_str(),||panic!("重复算去程")).as_ref().unwrap();
                let actual=b.assignment_from(&c,point,name,n,leg);
                let original=(||{
                    let speed=b.view.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
                    let (t,cell)=c.walk(b.view.site,pos,point,b.view.minute,speed).ok()?;
                    let dt=t.max(1).checked_add(b.draw_time(&c,point,name,n)?)?;
                    dt.checked_add(b.return_time(&c,point,&cell,b.view.site,dt,i128::from(n)*i128::from(b.items[name].mass))?)
                })();
                assert_eq!(actual,original);
                if n==1{
                    let o=Order{seq:seq as u64,site:b.location,expires:b.view.minute+first+1,
                        give:good,qty:1,want:good,count:n};
                    ranking.push((o,actual.unwrap()));
                }
            }
            assert_eq!(ranking.into_iter().min_by(|(a,x),(z,y)|b.worth(None,*a,*x,*z,*y)).unwrap().0.seq,0);
            for _ in 0..2{
                assert!(reuse(&mut legs,"",||b.outward(&c,pos,"")).is_none());
            }
            assert_eq!(legs.len(),2);
            return;
        }
    }
    panic!("缺少可往返的取用点");
}

// 基线 bfde5ec5f 的逐单决策作为独立对照，保留筛选与排序原序。
impl Game{
    fn original_agreement_step(&self,c:&County,id:&str,b:&Belief<'_>)->Option<Step>{
        let v=&b.view;
        let _span=crate::phases::Phase::Agreements.start();
        let terms=b.agreements.iter().copied();
        let trip=|dest:&str|{
            let speed=v.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
            let (duration,landing)=c.walk(v.site,self.actors()[id].pos(),dest,v.minute,speed).ok()?;
            let dt=duration.max(1);
            b.affords(dt).then(||(Action::Walk{place:dest.to_owned(),landing},dt))
        };
        if let Some((seq,r))=terms.enumerate().find(|(_,r)|r.counterparty.as_deref()==Some(id)){
            let d=&r.deliver;
            if r.remaining==0{
                let Some((key,_))=v.lots.iter().find(|(k,l)|b.sale_lot(k,l)&&self.delivery_lot(c,id,k,r).is_ok()) else{
                    if d.source.is_some(){return None;}
                    let order=b.terms(c,r,seq)?;
                    return b.provision(c,self.actors()[id].pos(),order)?.0;
                };
                let due=r.deadline_minute?;
                if let Some(meal)=b.meal_before_return(Some((key,r.transfer_qty()))){return Some(meal);}
                if v.site!=r.place{
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                    let (a,t)=trip(&r.place)?;
                    return (v.minute+t<due).then_some(Step::Go(a,t));
                }
                let retry=b.revisit_at(due);
                if self.delivery_ready(c,id,r).is_err(){
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                    return b.affords(retry-v.minute).then_some(Step::Meet(retry));
                }
                let mut s=Selection::default();
                s.targets.insert("id".into(),r.id.clone());
                s.lot=Some((id.to_owned(),(*key).clone()));
                return b.affords(retry-v.minute).then_some(Step::Submit(s,retry));
            }
            let point=d.source.as_deref()?;
            if !v.here.iter().any(|x|x.point==point){
                let (a,t)=trip(point)?;
                return Some(Step::Go(a,t));
            }
            let &(mut draw,_,_,max)=b.harvest().unwrap().iter().find(|(a,_,name,_)|a.point==point&&*name==d.resource)?;
            draw.asked=r.remaining.min(max);
            let rate=c.parameters.methods[draw.method].rate;
            let dt=ceiling(i128::from(draw.asked)*i128::from(c.items[&d.resource].mass),rate);
            return (v.minute+dt<r.deadline_minute?).then(||Step::Work(draw.into(),dt,r.id.clone()));
        }
        if let Some(r)=b.agreements.iter().copied().find(|r|r.issuer==id){
            if let Some(due)=r.deadline_minute{
                if let Some(meal)=b.meal_before_return(None){return Some(meal);}
                if r.share_due().is_some_and(|q|!self.can_receive_share(c,id,&r.deliver.resource,q)){
                    let home=b.residence?;
                    if home==v.site{return b.make_room();}
                    let (a,t)=trip(home)?;
                    let Action::Walk{landing,..}=&a else{return None};
                    let ready=v.minute+t+c.parameters.stow_minutes;
                    let back=c.walk(home,landing,&r.place,ready,v.speed).ok()?.0;
                    return (ready+back.max(1)<due).then_some(Step::Go(a,t));
                }
                if v.site!=r.place{
                    let (a,t)=trip(&r.place)?;
                    return (v.minute+t<due).then_some(Step::Go(a,t));
                }
                let worker=&self.actors()[r.counterparty.as_deref()?];
                if worker.site()!=&r.place||worker.away(){
                    if let Some(step)=b.meeting_break(c,&r.place,due){return Some(step);}
                }
                let retry=b.revisit_at(due);
                return b.affords(retry-v.minute).then_some(Step::Meet(retry));
            }
            let due=r.expires_at_minute;
            let dt=b.next_need().unwrap_or(due-v.minute).min(due-v.minute);
            return (v.site==r.place&&dt>0&&b.affords(dt)).then(||Step::Meet(v.minute+dt));
        }
        if b.recall.job().is_some()||c.visitors.contains_key(id){return None;}
        if b.recall.market!=Some(b.location)&&b.residence!=Some(v.site)&&b.agreements.is_empty(){return None;}
        if b.recall.market!=Some(b.location)&&v.body.needs.iter().enumerate().any(|(i,n)|
            n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&b.relief(i,n,b.left(n)).is_some()){return None;}
        let pos=self.actors()[id].pos();
        let mut candidates=Vec::new();
        let mut coin=None;
        for (seq,r) in b.agreements.iter().copied().filter(|r|r.status=="open"&&r.issuer!=id).enumerate(){
            // 户内划拨酬金不能补家户缺口。只约束居民择单，不改变公开约定的可见范围。
            if self.actors()[id].shares_household(&self.actors()[&r.issuer]){continue;}
            let Some(o)=b.terms(c,r,seq) else{continue};
            let dt=if let Some(point)=&r.deliver.source{
                // 分成没有托管，出工前要在现场见到接货人。公开告示仍按原规则展示和受理。
                if r.share_due().is_some()&&!self.people_here(v).any(|who|who==&r.issuer){continue;}
                if point==v.site||b.unslowed(&r.deliver.resource,r.deliver.qty.into())<i128::from(r.deliver.qty){continue;}
                let Some(dt)=b.assignment_time(c,pos,point,&r.deliver.resource,r.deliver.qty) else{continue};
                if dt>=r.duration||!b.affords(dt){continue;}
                // 指定取用点提供原料，承约人出工，不从自家库里卖货。仍按本人缺粮或缺周转金择工。
                if b.needed_share(o.give)<=0&&(!c.products.medium[o.give.0]||b.payer){continue;}
                if r.share_due().is_some()&&b.lasts(o.give,o.qty.into())*i128::from(c.day)<i128::from(dt)*i128::from(UNIT){continue;}
                dt
            }else{
                let Some((_,dt))=b.provision(c,pos,o) else{continue};
                if !b.pays_for_time(o,dt){continue;}
                dt
            };
            if c.products.medium[o.give.0]&&coin.is_none_or(|g|o.give<g){coin=Some(o.give);}
            candidates.push((r,o,dt.max(1)));
        }
        if let Some((r,_,_))=candidates.into_iter().min_by(|(_,a,x),(_,bids,y)|b.worth(coin,*a,*x,*bids,*y)){
            let mut s=Selection::default();
            s.targets.insert("id".into(),r.id.clone());
            return Some(Step::Commit("obligation.accept",s));
        }
        if b.recall.market!=Some(b.location)&&b.residence!=Some(v.site){return None;}
        // 分成只用于填补生理缺口。先从物种补给表排除无法摄入的货种，
        // 可食用时仍按原始时间、本人库存及真实转授权复核。
        let food=c.products.nourishing.get(&v.body.species);
        for fact in b.recall.stock{
            let g=c.products.tap_good[fact.key.0];
            if food.is_some_and(|row|!row[g.0]){continue;}
            if fact.value<=0||!fact.time.fresh(&c.parameters,v.minute){continue;}
            let (point,row)=c.geo.source(fact.key);
            if v.here.iter().any(|x|x.point==point)||!c.items.get(&row.product).is_some_and(|it|it.trade)||
                !self.grantable(c,id,point,&row.product){continue;}
            let daily=i128::from(b.needed_share(g));
            if daily<=0{continue;}
            let Some((missing,urgency))=b.shortage(g) else{continue};
            let cap=b.unslowed(&row.product,fact.value);
            if fact.value<=cap{continue;}
            let target=missing.min(daily);
            let Ok(qty)=i64::try_from(cap.min(target+daily)) else{continue};
            if qty<=1{continue;}
            let Some(dt)=b.assignment_time(c,pos,point,&row.product,qty) else{continue};
            let cycle=c.parameters.market.period_days.checked_mul(c.day)?;
            // 急单至少给一次招募和往返的时间，缺口较小可以等下一集。
            let span=dt+c.parameters.expiry;
            let interval=span+ratio((cycle-span).max(0),UNIT-urgency,UNIT);
            let last_open=b.hours.0-cycle;
            let since=(v.minute-interval).max(last_open).max(fact.time.minute).min(v.minute-1);
            if self.previously_unfilled(id,v.site,point,&row.product,since){continue;}
            let mut s=Selection::default();
            s.targets.extend([("source".into(),point.into()),("want".into(),row.product.clone())]);
            // 铜钱先扣本人挂单已承诺的份额。按本地行情与缺口紧迫度报价，不动最后的周转金。
            let cash=v.lots.iter().find_map(|(key,l)|{
                if !b.sale_lot(key,l)||!c.products.medium[l.good?.0]{return None;}
                let held=v.offers.iter().filter(|o|o.mine&&o.give==l.resource).map(|o|i128::from(o.qty)).sum::<i128>();
                let wallet=l.qty-held;
                if wallet<=1{return None;}
                let price=b.prior(&row.product,&l.resource,qty.into(),false)?;
                let limit=price+i128::from(ceiling(price*i128::from(dt),c.parameters.expiry));
                let amount=exchange::bid_total(wallet,qty.into(),missing.max(qty.into()),Some(price),urgency).min(limit);
                if amount<price||amount>=wallet{return None;}
                Some(((*key).clone(),i64::try_from(amount).ok()?))
            });
            let reward=if let Some((key,pay))=cash{
                s.lot=Some((id.into(),key));
                pay
            }else{
                // 净留份额随缺口增加，劳务份额随搬运耗时、紧迫度和本地价差增加。
                let premium=b.recall.currencies.iter().filter_map(|&currency|{
                    let coin=b.products.name(currency);
                    let bid=b.prior(&row.product,coin,qty.into(),false)?;
                    let ask=b.ask(&row.product,coin,qty.into())?;
                    Some((ask-bid).max(0)*daily/ask.max(1))
                }).max().unwrap_or(0);
                let effort=daily*i128::from(dt)/i128::from(c.day);
                let fee=effort+daily*i128::from(urgency)/i128::from(UNIT)+premium;
                ((i128::from(qty)*fee/(target+fee)) as i64).clamp(1,qty-1)
            };
            let minutes=span+ratio((b.hours.0-v.minute-span).max(0),UNIT-urgency,UNIT);
            let duration=span+ceiling(i128::from(qty)*i128::from(dt),daily as i64);
            s.numbers.extend([("qty".into(),qty),("reward".into(),reward),("minutes".into(),minutes),("duration".into(),duration)]);
            return Some(Step::Commit("obligation.post",s));
        }
        None
    }
}
