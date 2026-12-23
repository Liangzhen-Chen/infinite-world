//! 只编译进单测。只记录实际决策前的投影，旧公式的结果不能进入引擎。
use super::*;
use crate::game::Observation;
use serde_json::{Value,json};
use std::{cell::RefCell,collections::BTreeMap,fs::OpenOptions,io::Write};

thread_local! {
    static SETTLED: RefCell<Table<BTreeMap<Site,Observation>>> = RefCell::new(Table::new());
}

fn describe(plan:&Plan)->Value {
    match plan {
        Plan::Start(action,time)=>json!({"action":action,"time":time}),
        Plan::Idle(time)=>json!({"idle":time}),
        Plan::Negotiate(op,s)=>json!({"trade":op,"lot":s.lot,"numbers":s.numbers,"targets":s.targets}),
    }
}

fn trips(b:&Belief<'_>)->Vec<Value> {
    b.trips.iter().map(|t|{
        let stored=b.view.recalled.iter().find(|(_,o)|o.site==t.site)
            .map(|(_,o)|o.stored.iter().map(|l|l.resource.as_str()).collect::<Vec<_>>()).unwrap_or_default();
        json!([t.site,t.place,t.minutes,t.products,stored])
    }).collect()
}

pub(super) fn record(g:&Game,c:&County,id:&str,actual:&Plan) {
    let Some(path)=std::env::var_os("COUNTY_DECISIONS") else{return};
    if std::thread::current().name()!=Some("accounting::county_day_accounting"){return;}
    let a=&g.actors()[id];
    let mut b=g.projected(c,id).unwrap();
    g.routes(c,id,&mut b);
    let mut intent=work::Intent::default();
    let eager=describe(&b.evaluate(&mut intent).unwrap());
    assert_eq!(eager,describe(actual),"eager route selection differs for {id} at {}",g.minute);
    let v=&b.view;
    let current=trips(&b);
    // 模拟旧观察入口，只保留进入本次决策前已经结清时所见的地点。沿用真实轨迹，不推进第二个世界。
    let previous=SETTLED.with(|cell|{
        let mut all=cell.borrow_mut();
        let sites=all.entry(id.into()).or_default();
        if let Some(o)=a.observations.iter().find(|o|o.site==a.location()&&o.minute==g.minute){
            let encounters=sites.get(&o.site).map_or(0,|old|old.encounters+u32::from(old.minute!=o.minute));
            sites.insert(o.site,Observation{encounters,..o.clone()});
        }
        let mut old=g.projected(c,id).unwrap();
        let view=&mut old.view;
        view.recalled=sites.values().filter(|o|o.site!=a.location())
            .filter(|o|crate::memory::Trace{minute:o.minute,repeats:o.encounters}.fresh(&c.parameters,g.minute))
            .map(|o|(c.geo.name(o.site),o)).collect();
        view.known=a.familiar.clone();
        view.known.extend(c.places[a.site()].chain.iter().filter_map(|k|c.geo.by_name.get(k).copied()));
        for site in view.recalled.iter().map(|(_,o)|o.site).chain(std::iter::once(a.location())){
            view.known.extend_from_slice(&c.geo.adjacent[site.0]);
        }
        view.known.sort_unstable();
        view.known.dedup();
        g.routes(c,id,&mut old);
        trips(&old)
    });
    let needs:Vec<_>=v.body.needs.iter().enumerate().map(|(i,n)|
        json!({"i":i,"id":n.id,"awake":n.awake,"asleep":n.asleep,"s":n.severity,"r":n.reserve,"takes":v.body.takes(i),
            "felt":n.severity>0&&n.feel.is_some_and(|f|n.severity>=f),
            "left":b.left(n),"sleep":n.asleep<0})).collect();
    let mut hand=vec![];
    for (key,l) in &v.lots {
        hand.push(json!([Source::Lot(l.owner.clone(),(*key).clone()),l.resource,l.qty.to_string()]));
    }
    for s in &v.here {
        hand.push(json!([Source::Field(s.row.unit.clone(),s.row.stock.clone()),s.row.product,s.available.to_string()]));
    }
    let recall:Vec<_>=b.memories.iter().map(|e|
        json!([e.site,e.need,e.resource,e.won,e.lost,e.seen.fresh(&c.parameters,g.minute),e.stuck])).collect();
    let home=(v.site!=b.home&&v.lots.iter().any(|(_,l)|l.place.is_none()&&
        c.items.get(&l.resource).is_some_and(|it|!it.supply[&v.body.species].is_empty()))).then_some(b.home);
    let house:Vec<_>=v.recalled.iter().filter(|(p,_)|Some(*p)==b.residence)
        .flat_map(|(_,o)|o.household.iter().map(|(g,_)|c.products.name(*g))).collect();
    let personal:Vec<_>=v.recalled.iter().flat_map(|(_,o)|o.stored.iter().filter(|l|l.spendable).map(|l|&l.resource)).collect();
    let pantry:Vec<_>=b.pantry().iter().map(|(g,q)|(c.products.name(*g),*q)).collect();
    let daily:Vec<_>=(0..needs.len()).map(|i|b.daily(i)).collect();
    let lots:Vec<_>=v.lots.iter().map(|(_,l)|*l).collect();
    let orders:Vec<_>=a.recall.orders.iter().filter(|(_,_,t)|t.fresh(&c.parameters,g.minute)).map(|(k,_,_)|c.products.name(*k)).collect();
    let job=a.recall.job.filter(|_|!intent.drop_job).map(|o|c.products.name(o.want));
    let row=json!({"id":id,"at":g.minute,"site":v.site,"actual":eager,"needs":needs,"hand":hand,"recall":recall,
        "house":house,"personal":personal,"pantry":pantry,"daily":daily,"lots":lots,"picking":b.picking,"orders":orders,"job":job,"extra":intent.extra,
        "sleep":v.body.sleep(c.day),"offers":v.offers.len(),"home":home,"harvest":b.harvest().unwrap(),
        "idle":v.body.alarm(c.day,false,true),"market":a.recall.market.map(|_|c.parameters.market.hours(g.minute,c.day).0-g.minute),
        "room":b.room,"stomach":v.body.stomach,"mass":v.body.mass,"capacity":v.body.capacity,"meals":v.body.meals,
        "trips":current,"previous":(current!=previous).then_some(previous)});
    let mut file=OpenOptions::new().create(true).append(true).open(path).unwrap();
    writeln!(&mut file,"{row}").unwrap();
}
