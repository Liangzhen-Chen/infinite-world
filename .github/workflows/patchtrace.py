p='engine-rs/src/mind.rs'
s=open(p,encoding='utf8').read()
a='''            match plan{
                Plan::Start(action,dt)=>{
                    let staying='''
assert s.count(a)==1
s=s.replace(a,'''            #[cfg(test)]
            if std::env::var("W28").is_ok_and(|w|w==id.name())&&game.minute>c.at+c.day*30{
                let a=&game.actors()[id];
                let b=a.body_at(c,game.minute);
                let levels:Vec<_>=b.needs.iter().map(|n|(&n.id,n.severity*1000/UNIT)).collect();
                let hand:Vec<_>=game.ledger().held(id.name()).filter(|(_,l)|l.place.is_none()).map(|(_,l)|(&l.resource,l.qty)).collect();
                let step=match &plan{Plan::Start(action,dt)=>serde_json::json!([action,dt]),Plan::Negotiate(op,_)=>serde_json::json!([op]),Plan::Idle(d)=>serde_json::json!(["idle",d])};
                eprintln!("P028ACT {}",serde_json::json!([game.minute,a.site(),step,levels,hand]));
            }
'''+a)
open(p,'w',encoding='utf8').write(s)
p='engine-rs/src/session/health.rs'
s=open(p,encoding='utf8').read()
a='        times.push(elapsed);\n'
assert s.count(a)==1
s=s.replace(a,a+'''        for id in c.residents.keys().filter(|id|g.actors()[id.as_str()].lost){
            println!("P028LOST {day} {id} {} {:?}",g.actors()[id.as_str()].site(),g.actors()[id.as_str()].body.needs.iter().map(|n|(&n.id,n.severity*1000/UNIT)).collect::<Vec<_>>());
        }
''')
open(p,'w',encoding='utf8').write(s)
