import sys
E='expired_memories_change_neither_sight_nor_choice'
R='an_expired_row_cannot_refresh_or_erase_live_news'
D='a_delivery_survives_the_death_of_a_waiting_housemate'
O='opening_places_and_attempts_have_one_live_home'
S='saved_households_and_grants_must_name_real_holders'
T='repeats_need_a_later_minute_and_deals_lapse_by_both_windows'
M={
 'orders':('mind/work.rs','if orders.iter().ne(b.recall.orders().iter().filter(|(_,_,t)|t.fresh(&c.parameters,now))){','if orders!=*b.recall.orders(){',R),
 'trials':('mind.rs','&&!a.trials.iter().any(|t|t.site==site&&t.seen.fresh(&c.parameters,v.minute)){continue;}','&&!a.trials.iter().any(|t|t.site==site){continue;}','expired_attempts_open_no_road'),
 'markets':('memory.rs','.filter(|r|r.time.fresh(&c.parameters,now)){\n                Some','{\n                Some',R),
 'read-stock':('memory.rs','fact.time.fresh(p,at).then_some(fact.value)','{let _=(p,at);Some(fact.value)}',T),
 'read-observations':('view.rs','            v.trace().fresh(&c.parameters,self.minute)\n','            true\n',E),
 'read-kin':('memory.rs','!present.contains(&r.id)&&r.seen.fresh(&c.parameters,self.minute)&&','!present.contains(&r.id)&&{let _=c;true}&&',E),
 'read-people':('game/observation/chronicle.rs','        for f in &r.people{\n            if !f.time.fresh(&c.parameters,self.minute){continue;}','        for f in &r.people{',E),
 'read-prices':('game/observation/chronicle.rs','        for f in &r.prices{\n            if !f.time.fresh(&c.parameters,self.minute){continue;}','        for f in &r.prices{',E),
 'read-deals':('mind/exchange.rs','        d.fresh(self.parameters,self.view.minute)\n','        {let _=d;true}\n',E),
 'read-orders':('mind/work.rs','        t.fresh(self.parameters,self.view.minute)&&current(','        current(',E),
 'read-markets':('memory.rs','m.key==market&&m.time.fresh(p,at)','m.key==market',T),
 'read-trials':('mind/exchange.rs','m.need==i&&m.seen.fresh(self.parameters,v.minute)','m.need==i',E),
 'gap':('memory.rs','if now-self.minute<=p.reinforce_gap(){return;}','if now-self.minute<p.reinforce_gap(){return;}',T),
 'deal-window':('memory.rs','age<p.history&&age<=p.stability','age<=p.stability',T),
 'audience':('game/invariants.rs','!self.actors[peer].origin_houses.contains(h)','!self.actors[peer].body.household.contains(h)',D),
 'restore-houses':('game.rs','opening.into_iter().flat_map(|b|&b.household).chain(&a.body.household)','{let _=opening;&a.body.household}',D),
 'abroad':('game/custody.rs','            else{self.known.0.insert(name.clone());}\n','',O),
 'places-check':('game/invariants.rs','            if !a.verify_places(c){return Err(format!("known places {id}"));}\n','',O),
 'memory-kept':('game.rs','std::mem::replace(&mut self.memory,json!({})).as_object()','self.memory.clone().as_object()',O),
 'house-check':('session/checkpoint.rs','||b.household.iter().any(|h|!houses.contains(h))','',S),
 'grant-check':('session/checkpoint.rs','||b.grants.iter().any(|h|!houses.contains(h)&&point.actors().find(h).is_none())','',S),
 'house-twice':('session/checkpoint.rs','||!distinct(&b.household)','',S),
 'opening-bound':('session/checkpoint.rs','||!distinct(&b.household)','||b.household.iter().any(|h|!initial.household.contains(h))||!distinct(&b.household)',S),
}
if __name__=='__main__':
    if sys.argv[1]=='list':print(*M);sys.exit()
    f,a,b,t=M[sys.argv[1]]
    p=(sys.argv[2] if len(sys.argv)>2 else 'engine-rs')+'/src/'+f
    s=open(p,encoding='utf8',newline='').read().replace('\r\n','\n')
    assert s.count(a)==1,(sys.argv[1],s.count(a))
    open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,b))
    print(t)
