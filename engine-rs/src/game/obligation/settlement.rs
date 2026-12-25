//! 委托与实物采集的接缝。约只决定记不记入约定份额，采出来的货不因约失效而消失。
use super::*;

struct Case{c:County,g:Game,issuer:String,worker:String,point:String,stock:String,good:String,coin:String,key:String,
    end:i64,field:i128,held:i128,money:i128,totals:Table<i128>}

impl Case{
    fn field(&self)->i128{self.g.ledger().reserves()[&self.point][&self.stock]}
    fn held(&self)->i128{self.g.ledger().held(&self.worker).filter(|(_,l)|l.resource==self.good).map(|(_,l)|l.qty).sum()}
    fn money(&self)->i128{self.g.ledger().carried(&self.issuer).filter(|l|l.resource==self.coin&&l.spendable).map(|l|l.qty).sum()}
    fn refusals(&self)->Vec<Value>{
        self.g.events.iter().filter(|e|e["ok"]==false&&e["actor"]==self.worker).map(|e|e["reason"].clone()).collect()
    }
    fn delivered(&self,n:i128){
        assert_eq!((self.field()-self.field,self.held()-self.held),(-n,n));
        assert_eq!(self.refusals().is_empty(),n>0);
        assert!(self.g.actors()[&self.worker].activity().is_none());
        assert_eq!(self.g.ledger().opening_totals(&self.c).unwrap(),self.totals);
        self.g.verify_invariants(&self.c).unwrap();
    }
    fn run(&mut self,to:i64){self.g.advance(&self.c,to,None).unwrap();}
}

// 受托人已在公共采集点开工，要采两件。期限比工时多 spare 分钟，报酬是托管的一枚钱。
fn working(spare:i64)->Case{
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let coin=crate::samples::order()["coin"].as_str().unwrap().to_owned();
    let (issuer,point,src)=c.residents.keys().find_map(|id|{
        g.payment(id,&coin,1)?;
        g.commission_sources(&c,&g.perceive(&c,id)).into_iter().find_map(|(point,goods)|{
            let src=c.sources[&point].iter().find(|s|s.unit==point&&!s.vessel&&!s.facility&&goods.contains(&s.product)&&
                s.qty.parse::<i128>().unwrap()>4)?.clone();
            Some((id.clone(),point,src))
        })
    }).unwrap();
    let method=c.parameters.methods.iter().find(|(_,m)|m.kinds.contains(&src.kind)).unwrap().0.clone();
    let (site,pos)=(g.actors()[&issuer].site().clone(),g.actors()[&issuer].pos().clone());
    let (worker,cell,minutes)=c.residents.iter().filter(|(id,_)|**id!=issuer).find_map(|(id,r)|{
        let (_,cell)=c.walk(&site,&pos,&point,g.minute,r.body.speed).ok()?;
        g.land(&c,id,point.clone(),cell.clone(),None);
        let minutes=(4..=c.parameters.work_limit).find(|&t|g.harvest(&c,id,&point,&src.stock,&method,t).is_ok_and(|l|l.qty>=2))?;
        Some((id.clone(),cell,minutes))
    }).unwrap();
    g.land(&c,&worker,site,pos,None);
    let money=g.ledger().carried(&issuer).filter(|l|l.resource==coin&&l.spendable).map(|l|l.qty).sum();
    let mut terms=Selection::default();
    terms.targets.extend([("source".into(),point.clone()),("want".into(),src.product.clone())]);
    terms.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),minutes+spare)]);
    terms.lot=Some((issuer.clone(),g.payment(&issuer,&coin,1).unwrap()));
    let key=g.mutate_obligation(&c,&issuer,"obligation.post",&terms).unwrap()["id"].as_str().unwrap().to_owned();
    let mut which=Selection::default();
    which.targets.insert("id".into(),key.clone());
    g.mutate_obligation(&c,&worker,"obligation.accept",&which).unwrap();
    g.land(&c,&worker,point.clone(),cell,None);
    let end=g.minute+minutes;
    let work=Action::Work{point:point.clone(),stock:src.stock.clone(),method,asked:2};
    g.begin_commission(&c,&worker,work,end,&key).unwrap();
    let totals=g.ledger().opening_totals(&c).unwrap();
    let mut case=Case{c,g,issuer,worker,point,stock:src.stock,good:src.product,coin,key,end,field:0,held:0,money,totals};
    (case.field,case.held)=(case.field(),case.held());
    assert_eq!(case.money(),money-1);
    case
}

#[test]
fn work_finished_on_the_deadline_is_credited_before_the_agreement_closes(){
    // 早一分钟做完，约还在，份额已记满。
    let mut early=working(1);
    early.run(early.end);
    early.delivered(2);
    assert_eq!(early.g.obligations.find(&early.key).unwrap().remaining,0);

    // 恰在截止分钟结算，仍记入约定份额。同一刻不能再凭此约开工。
    let mut exact=working(0);
    exact.g.minute=exact.end;
    assert!(exact.g.check_commission(&exact.c,&exact.key,&exact.worker,&exact.point,&exact.stock,1).is_err());
    exact.g.settle(&exact.c,&exact.worker).unwrap();
    assert_eq!(exact.g.obligations.find(&exact.key).unwrap().remaining,0);

    // 正常推进到同一分钟：货归本人。采完已来不及当面交付，约仍按未交付关闭并退回报酬。
    let mut whole=working(0);
    whole.run(whole.end);
    whole.delivered(2);
    assert!(whole.g.obligations.find(&whole.key).is_none());
    assert_eq!(whole.g.obligations.history_by_id(&whole.key).unwrap().status,"breached");
    assert_eq!(whole.money(),whole.money);
}

#[test]
fn goods_gathered_under_a_lapsed_agreement_stay_with_the_worker(){
    // 期限在完工前就到了。
    let mut late=working(-1);
    late.run(late.end);
    late.delivered(2);
    assert_eq!(late.money(),late.money);

    // 雇主中途死亡。
    let mut orphan=working(1000);
    orphan.run(orphan.end-1);
    orphan.g.terminate(&orphan.c,&orphan.issuer).unwrap();
    assert!(orphan.g.obligations.find(&orphan.key).is_none());
    orphan.run(orphan.end);
    orphan.delivered(2);

    // 约被撤销，双方都还在。
    let mut cancelled=working(1000);
    cancelled.run(cancelled.end-1);
    cancelled.g.terminate_agreements(&cancelled.c,&cancelled.issuer).unwrap();
    assert_eq!(cancelled.g.obligations.history_by_id(&cancelled.key).unwrap().status,"cancelled");
    cancelled.run(cancelled.end);
    cancelled.delivered(2);
    assert_eq!(cancelled.money(),cancelled.money);
}

#[test]
fn a_lapsed_agreement_gives_no_right_to_private_ground(){
    for own in [false,true]{
        let mut case=working(1000);
        case.run(case.end-1);
        case.g.terminate(&case.c,&case.issuer).unwrap();
        let owner=if own{case.worker.clone()}else{case.issuer.clone()+"_estate"};
        let source=case.c.sources.get_mut(&case.point).unwrap().iter_mut().find(|s|s.stock==case.stock).unwrap();
        source.owners.push(owner);
        case.run(case.end);
        // 无权采的一件不少地留在原处，本人有权的照常到手。
        case.delivered(if own{2}else{0});
        if !own{assert_eq!(case.refusals(),[json!("why_not_yours")]);}
    }
}
