# 只在取证副本里用：逐次记下雇主雇工换动作时的决策依据，违约或多段往返的约整笔打印。断言改为记录，好让每局跑满。
p='src/mind/agreements.rs';s=open(p,encoding='utf8').read()
a='#[cfg(test)]\nmod engine_hardening_013a;';assert s.count(a)==1
s=s.replace(a,'''#[cfg(test)]
impl Game{
    pub(crate) fn probe_1791(&self,c:&County,who:&str,key:&str)->serde_json::Value{
        use serde_json::json;
        let id=who.whom(self.actors());
        let mut b=self.projected(c,id).unwrap();
        self.routes(c,id,&mut b);
        let v=&b.view;
        let a=&self.actors()[id];
        let step=match self.agreement_step(c,id,&b){
            None=>json!(null),Some(Step::Commit(op,_))=>json!(["commit",op]),Some(Step::Go(x,t))=>json!(["go",x,t]),
            Some(Step::Submit(_,t))=>json!(["submit",t]),Some(Step::Seek(x,t,_))=>json!(["seek",x,t]),
            Some(Step::Meet(t))=>json!(["meet",t]),Some(Step::Work(x,t,_))=>json!(["work",x,t])};
        let r=b.agreements.iter().copied().find(|r|r.id==key);
        let walk=|dest:&str|c.walk_in(&self.travel,v.site,a.pos(),dest,v.minute,v.motion.speed(&c.parameters.speed,c.scale,b.carried_mass())).ok().map(|x|x.0);
        let needs:Vec<_>=v.body.needs.iter().filter(|n|n.lethal.is_some()||n.severity>=n.feel.unwrap_or(i64::MAX)).map(|n|{
            let worst=n.lethal.map(|end|n.marks.iter().copied().filter(|&m|m<end).next_back().unwrap_or(end));
            json!([n.id,n.severity,n.feel,worst,n.awake])}).collect();
        let there=r.and_then(|r|walk(&r.place));
        let mine:Vec<_>=b.agreements.iter().filter(|r|r.issuer==who||r.counterparty.as_deref()==Some(who)).map(|r|(&r.id,&r.status)).collect();
        json!({"at":self.minute,"site":v.site,"home":b.residence,"step":step,"knows":r.is_some(),"mine":mine,
            "there":there,"thereOk":there.map(|t|b.affords(t.max(1))),"homeWalk":b.residence.and_then(walk),
            "share":r.and_then(|r|r.share_due()),"fits":r.map(|r|self.can_receive_share(c,&id,&r.deliver.resource,r.transfer_qty())),
            "room":b.make_room().is_some(),"mass":b.carried_mass().to_string(),"capacity":v.motion.capacity,"stride":v.motion.stride,"speed":v.speed,
            "meal":b.meal_before_return(None).is_some(),"needs":needs,"job":b.recall.job().is_some(),"able":a.able(c),
            "lots":v.lots.iter().filter(|(_,l)|l.place.is_none()).map(|(k,l)|json!([l.resource,l.qty.to_string(),b.sale_lot(k,l),l.can_put(v.id,self.parameters_1791(c),b.products)])).collect::<Vec<_>>()})
    }
    fn parameters_1791<'a>(&self,c:&'a County)->&'a crate::data::Parameters{&c.parameters}
}

'''+a)
open(p,'w',encoding='utf8',newline='\n').write(s)
p='src/game/obligation/quotes.rs';s=open(p,encoding='utf8').read()
i=s.index('fn residents_vary');j=s.index('#[test]\nfn direct_cash');t=s[i:j]
def r(a,b):
    global t
    assert t.count(a)==1,(a,t.count(a));t=t.replace(a,b)
r('''            for r in g.obligations.live.values(){
                let accepted''','''            for r in g.obligations.live.values(){
                if let Some(worker)=r.counterparty.as_deref().filter(|_|r.deliver.source.is_some()){
                    for (role,who) in [("雇主",r.issuer.as_str()),("雇工",worker)]{
                        let a=&g.actors()[who];
                        let now=json!([a.site(),a.activity().as_ref().map(|x|(&x.action,x.started,x.due)),a.alarm_time(),r.remaining==0]);
                        let old=last.entry((r.id.clone(),role)).or_insert(serde_json::Value::Null);
                        if *old!=now{
                            // 刚起步时记起步后的位置，决策本身看闲下来与约定步。
                            book.entry(r.id.clone()).or_default().push(format!("{role} {now} {}",if a.busy(){serde_json::Value::Null}else{g.probe_1791(&c,who,&r.id)}));
                            *old=now;
                        }
                    }
                }
            }
            for r in g.obligations.history.iter().rev().take_while(|r|r.closed_at_minute==Some(g.minute)){
                let Some(rows)=book.remove(&r.id) else{continue};
                let legs=walks.get(&r.id).map_or(0,Vec::len);
                tally.entry((r.share_due().is_some(),r.status.clone())).or_insert([0i64;3])[0]+=1;
                if legs>6{tally.get_mut(&(r.share_due().is_some(),r.status.clone())).unwrap()[1]+=1;}
                if r.status=="breached"&&legs>0{tally.get_mut(&(r.share_due().is_some(),r.status.clone())).unwrap()[2]+=1;}
                if r.status=="breached"||legs>6{
                    println!("CASE {} {} legs={legs} {}",r.id,r.status,json!(r));
                    for row in rows{println!("CASE {} {row}",r.id);}
                }
            }
            for r in g.obligations.live.values(){
                let accepted''')
r('    for day in 1..=140{\n','    let (mut last,mut book,mut tally)=(BTreeMap::<(String,&str),serde_json::Value>::new(),BTreeMap::<String,Vec<String>>::new(),BTreeMap::new());\n    for day in 1..=140{\n')
r('    let mut split=false;','    println!("TALLY {tally:?}");\n    let mut split=false;')
open(p,'w',encoding='utf8',newline='\n').write(s[:i]+t+s[j:])
