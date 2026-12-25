# 只在取证副本里用：每人留最近 160 条行动记录，去世时打印死因；渴死者连同轨迹一起打印。不改任何规则。
import sys
def edit(p,rows):
    s=open(p,encoding='utf8').read()
    for a,b in rows:
        assert s.count(a)==1,(p,a,s.count(a)); s=s.replace(a,b)
    open(p,'w',encoding='utf8',newline='\n').write(s)
edit('src/game.rs',[
('''        actor.activity=Some(Activity{started:self.minute,due:end,action,extra,precise,audience,obligation:None});
''','''        let probe_action=json!(&action);
        actor.activity=Some(Activity{started:self.minute,due:end,action,extra,precise,audience,obligation:None});
        self.probe(c,&id,"ACT",json!([probe_action,end]));
'''),
('''        if self.actors[id].lost{return Err(DENIED);}
        let facts=self.interrupt(c,id)?;
''','''        if self.actors[id].lost{return Err(DENIED);}
        self.probe_death(c,id);
        let facts=self.interrupt(c,id)?;
'''),
('''    pub fn step(&mut self,c:&County,minutes:i64) -> Value {
''','''    pub(crate) fn probe(&self,c:&County,id:&str,kind:&str,extra:Value){
        let a=&self.actors[id];
        let b=a.body_at(c,self.minute);
        let levels:Vec<_>=b.needs.iter().map(|n|n.severity*1000/crate::body::UNIT).collect();
        let row=format!("{} {} {kind} {levels:?} {}",self.minute,a.site(),extra);
        PROBE.with(|p|{let mut p=p.borrow_mut();let q=p.entry(id.to_owned()).or_default();q.push_back(row);if q.len()>160{q.pop_front();}});
    }
    fn probe_death(&self,c:&County,id:&str){
        let a=&self.actors[id];
        let b=a.body_at(c,self.minute);
        let causes:Vec<_>=b.needs.iter().filter(|n|n.lethal.is_some_and(|l|n.severity>=l)).map(|n|n.status.as_str()).collect();
        let levels:Vec<_>=b.needs.iter().map(|n|n.severity*1000/crate::body::UNIT).collect();
        println!("DEATH {} {} {id} {} {causes:?} {levels:?} home={:?}",(self.minute-c.at)/c.day+1,self.minute,a.site(),a.home);
        if causes.iter().any(|x|*x!="status_starving"){
            PROBE.with(|p|for row in p.borrow().get(id).into_iter().flatten(){println!("TRACE {id} {row}");});
        }
    }

    pub fn step(&mut self,c:&County,minutes:i64) -> Value {
'''),
])
s=open('src/game.rs',encoding='utf8').read()
s+='''
thread_local!{static PROBE:std::cell::RefCell<BTreeMap<String,std::collections::VecDeque<String>>> =Default::default();}
'''
open('src/game.rs','w',encoding='utf8',newline='\n').write(s)
edit('src/mind.rs',[
('''        if !game.actors()[id].able(c){
            let a=&game.actors()[id];
''','''        if !game.actors()[id].able(c){
            game.probe(c,&id,"UNABLE",serde_json::json!(game.actors()[id].incapacity(c)));
            let a=&game.actors()[id];
'''),
('''            let local_rows=belief.view.offers.len();
            let trips=belief.trips.len();
''','''            {
                let v=&belief.view;
                let here:Vec<_>=v.here.iter().map(|s|serde_json::json!([s.row.product,s.available,s.row.facility])).collect();
                let hand:Vec<_>=v.lots.iter().filter(|(_,l)|l.place.is_none()).map(|(_,l)|(&l.resource,l.qty)).collect();
                let what=match &plan{Plan::Start(a,dt)=>serde_json::json!([a,dt]),Plan::Negotiate(op,_)=>serde_json::json!(op),Plan::Idle(d)=>serde_json::json!(["idle",d])};
                let trips:Vec<_>=belief.trips.iter().map(|t|(t.place,t.minutes)).collect();
                game.probe(c,&id,"SEE",serde_json::json!({"plan":what,"here":here,"room":belief.room,"mass":belief.carried_mass() as i64,"cap":v.motion.capacity,
                    "stride":v.motion.stride,"speed":v.speed,"ready":belief.routes_ready,"trips":trips,"waiting":game.waiting(&id),
                    "job":intent.job.is_some(),"offers":v.offers.len(),"hand":hand,"left":v.body.needs.iter().map(|n|belief.left(n)).collect::<Vec<_>>(),"home":belief.home,
                    "tried":belief.memories.iter().map(|t|(c.geo.name(t.site),t.need,t.won,t.lost,t.stuck)).collect::<Vec<_>>()}));
            }
            let local_rows=belief.view.offers.len();
            let trips=belief.trips.len();
'''),
])
