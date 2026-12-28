//! 跨簇往来的收发。一分钟里只记下要发的消息，分钟过完由原主装船入箱，到时在零刻一并送达。
use super::*;
use super::obligation::Agreement;
use crate::cluster::{CrossClusterMsg as Msg,MsgKey};

impl Game{
    pub(super) fn send(&mut self,origin:Site,at:i64,msg:Msg){
        let origin_seq=self.ledger.ids_mut().msg(origin).expect("message number");
        self.outbox.send(self.minute,MsgKey{effective_minute:at,origin_site:origin,origin_seq},msg);
    }
    // 正往别的簇走的人何时到。
    pub(super) fn crossing(&self,c:&County,i:Person)->Option<i64>{
        let a=&self.actors[i];
        let x=a.activity.as_ref()?;
        let Action::Walk{place,..}=&x.action else{return None};
        (c.clusters.of(*c.geo.by_name.get(place)?)!=c.clusters.of(a.location)).then_some(x.due)
    }
    // 跨簇的最后一分钟已在途中，收不回来。
    pub(super) fn committed(&self,c:&County,i:Person)->bool{self.crossing(c,i)==Some(self.minute+1)}
    // 该出件或该送达的最近时刻。
    pub(crate) fn next_crossing(&self)->Option<i64>{
        self.shards.iter().filter_map(|s|s.departures().first()).map(|r|r.0).chain(self.mail.next_due()).min()
    }
    // 下一分钟就到的人，这一分钟末出件。
    pub(crate) fn embark(&mut self,c:&County){
        let now=self.minute;
        let ready:Vec<_>=self.shards.iter().flat_map(|s|s.departures().range((now,Person(0))..(now+1,Person(0)))).map(|r|r.1)
            .filter(|&i|self.actors.nearby(i).is_some()).collect();
        for i in ready{self.set_off(c,i);}
    }
    pub(super) fn set_off(&mut self,c:&County,i:Person){
        let a=&self.actors[i];
        let x=a.activity.as_ref().expect("walker");
        let (due,precise)=(x.due,x.precise);
        let Action::Walk{place,landing}=&x.action else{unreachable!("walker")};
        let landing=if precise.is_some(){landing.clone()}else{c.arrive(self.actors.name(i),place,due).unwrap_or_else(|_|landing.clone())};
        let (from,site)=(a.location,c.geo.by_name[place]);
        let s=self.shard_of(i);
        self.shards.at_mut(s).forget_departure(i,due-1);
        self.send(from,due,Msg::Arrival{who:i,site,landing,precise});
    }
    // 中途停下的地方在别的簇，再走一分钟才算站到那里。
    pub(crate) fn detour(&mut self,c:&County,i:Person,place:String,landing:Cell){
        let now=self.minute;
        let a=&mut self.actors[i];
        // 已走的零头原样带着。
        let precise=Some(a.walk_fraction.unwrap_or(WalkFraction{distance:0,rate:1}));
        a.activity=Some(Activity{started:now,due:now+1,action:Action::Walk{place,landing},obligation:None,extra:vec![],audience:vec![],precise});
        self.track(c,i);
        self.set_off(c,i);
    }

    // 分钟过完，各片都已归位，把这一分钟发出的消息收进邮箱。出发的人连同随身货移进在途槽。
    pub(crate) fn post_mail(&mut self,c:&County){
        #[cfg(test)]
        if self.diary.is_none(){self.complete_death_diagnostics(c);}
        for (owner,corpse) in self.outbox.take_estates(){
            let here=self.actors[owner].location;
            for site in self.ledger.estate_sites(c,self.actors.name(owner)){
                self.send(here,self.minute+1,Msg::EstateReassign{owner,corpse:corpse.clone(),site});
            }
        }
        for (key,msg) in self.outbox.take(){
            if let Msg::Arrival{who,..}=&msg{self.take_terms(c,*who);self.board(*who);}
            self.mail.put(key,msg);
        }
    }
    fn board(&mut self,i:Person){
        self.leave(i);
        let (from,transit)=(self.shard_of(i),self.shards.map().transit());
        self.migrate(i,transit);
        self.actors.move_actor_shard(i,from,transit);
        self.ledger.transfer_carrier_lots(self.actors.name(i),AFLOAT);
    }
    // 读档后按信上所写重新上船。信与人对不上即是坏档。
    pub(super) fn reboard(&mut self,c:&County)->Result<(),Refusal>{
        let riders:Vec<_>=self.mail.iter().filter_map(|(key,m)|match m{Msg::Arrival{who,site,..}=>Some((key.effective_minute,*who,*site)),_=>None}).collect();
        for (due,i,site) in riders{
            if i.0>=self.actors.len()||self.actors.is_afloat(i)||self.actors[i].lost||self.actors[i].outside()||self.crossing(c,i)!=Some(due)
                ||self.actors[i].on_road().is_none_or(|(place,..)|c.geo.by_name[place]!=site){return Err(UNKNOWN);}
            let s=self.shard_of(i);
            self.shards.at_mut(s).forget_departure(i,due-1);
            self.board(i);
        }
        Ok(())
    }

    // 零刻送达，先于零点事务与节拍。
    pub(crate) fn deliver_mail(&mut self,c:&County,watch:Option<&str>,settled:&mut Option<crate::scheduler::Outcome>)->Result<(),Refusal>{
        if self.mail.next_due().is_none_or(|t|t>self.minute){return Ok(());}
        let version=self.ledger.revision_total();
        for msg in self.mail.take_due(self.minute){self.receive(c,msg)?;}
        if self.ledger.revision_total()!=version{self.check_dependencies(c,watch,settled)?;}
        self.post_mail(c);
        Ok(())
    }
    fn receive(&mut self,c:&County,msg:Msg)->Result<(),Refusal>{
        let names=self.names().clone();
        match msg{
            Msg::Arrival{who,site,landing,precise}=>{
                let place=c.geo.name(site).to_owned();
                let x=self.actors[who].activity.as_mut().ok_or(UNKNOWN)?;
                x.action=Action::Walk{place:place.clone(),landing:landing.clone()};
                x.precise=precise;
                // 人与货先落到地头，见闻、寒暄与决策仍随同刻的结算次序。
                self.land(c,&names[who.0],place,landing,None);
            }
            Msg::EscrowUnlock{agreement:_,issuer,reward}=>self.unlock(c,&names[issuer.0],&reward)?,
            Msg::CommissionDraw{agreement,n}=>self.draw_share(c,&agreement,n),
            Msg::PartyLost{agreement,who}=>self.party_lost(c,&agreement,who)?,
            Msg::EstateReassign{owner,corpse,site}=>{self.ledger.move_estate(c,&names[owner.0],&corpse,c.geo.name(site));}
            Msg::AgreementWake{who}=>self.wake(&names[who.0],self.minute),
            Msg::RecallTermsNotify{to,row,change,told}=>self.learn_terms(c,to,row,change,told),
            Msg::AgreementCancel{agreement}=>self.cancel_from_afar(c,&agreement)?,
        }
        Ok(())
    }

    // 身在别处或正在途中的当事人，对约的改动一律经消息往来。
    pub(super) fn remote(&self,c:&County,i:Person,r:&Agreement)->bool{
        self.actors.is_afloat(i)||self.actors.nearby(i).is_none_or(|a|!Self::made_here(c,a.location,r))
    }
    fn made_here(c:&County,here:Site,r:&Agreement)->bool{c.geo.by_name.get(&r.place).is_some_and(|&home|c.clusters.of(home)==c.clusters.of(here))}
    // 离开时带上当地各约的条款，回来后以当地的约为准。
    pub(super) fn take_terms(&mut self,c:&County,i:Person){
        let here=self.actors[i].location;
        let rows:Vec<_>=self.obligations.live_of(self.actors.name(i)).filter(|r|Self::made_here(c,here,r)).cloned().collect();
        for r in rows{self.actors[i].recall.contracts.insert(r.id.clone(),r);}
    }
    pub(super) fn drop_terms(&mut self,c:&County,i:Person){
        let here=self.actors[i].location;
        self.actors[i].recall.contracts.retain(|_,r|!Self::made_here(c,here,r));
    }

    // 人、货、约三处与在途的信逐一对上。
    pub(super) fn verify_mail(&self,c:&County)->Result<(),String>{
        let bad=|what:&str,key:&MsgKey|Err(format!("{what} {key:?}"));
        if !self.outbox.is_empty(){return Err("unposted cluster messages".into());}
        let person=|i:&Person|i.0<self.actors.len();
        let mut riders=BTreeSet::new();
        for (key,m) in self.mail.iter(){
            if key.effective_minute!=self.minute+1||key.origin_site.0>=c.geo.names.len()||!(1..=self.ledger.ids().site_msg_seq(key.origin_site)).contains(&key.origin_seq){
                return bad("unissued message",key);
            }
            let good=match m{
                Msg::Arrival{who,site,precise,..}=>person(who)&&riders.insert(*who)&&self.actors.is_afloat(*who)&&self.crossing(c,*who)==Some(key.effective_minute)
                    &&self.actors[*who].on_road().is_some_and(|(place,..)|c.geo.by_name[place]==*site)&&self.actors[*who].location==key.origin_site
                    &&precise.is_none_or(|f|f.rate>0&&(0..f.rate).contains(&f.distance)),
                Msg::EscrowUnlock{agreement,issuer,reward}=>person(issuer)&&self.obligations.history_by_id(agreement)
                    .is_some_and(|r|r.issuer==self.names()[issuer.0]&&r.reward==*reward&&reward.locked()&&r.status!="fulfilled"),
                Msg::CommissionDraw{agreement,n}=>*n>0&&self.obligations.any(agreement).is_some_and(|r|r.deliver.source.is_some()),
                Msg::PartyLost{agreement,who}=>person(who)&&self.actors[*who].lost&&self.obligations.any(agreement).is_some_and(|r|r.party(self.actors.name(*who))),
                Msg::EstateReassign{owner,corpse,site}=>person(owner)&&self.actors[*owner].lost&&self.abandoned.contains(corpse)&&site.0<c.geo.names.len(),
                Msg::AgreementWake{who}=>person(who),
                Msg::RecallTermsNotify{to,row,..}=>person(to)&&row.party(self.actors.name(*to))&&self.obligations.any(&row.id).is_some(),
                Msg::AgreementCancel{agreement}=>self.obligations.any(agreement).is_some(),
            };
            if !good{return bad("invalid message",key);}
        }
        if self.actors.ids().any(|i|self.actors.is_afloat(i)!=riders.contains(&i)){return Err("riders".into());}
        // 亡者名下还有货，必有一封归并遗物的信正往那里去。
        let bound=|i:Person,p:&String|self.mail.iter().any(|(_,m)|matches!(m,Msg::EstateReassign{owner,site,..} if *owner==i&&self.ledger.same_cluster(c,p,c.geo.name(*site))));
        for i in self.actors.ids().filter(|&i|self.actors[i].lost){
            let name=self.actors.name(i);
            if self.ledger.held(name).any(|(_,l)|c.items.contains_key(&l.resource)&&!l.place.as_ref().is_some_and(|p|bound(i,p))){return Err(format!("unclaimed estate of {name}"));}
        }
        // 走在路上还没出件的，恰好都在出件表上。下一分钟就到的，此刻应已出件。
        let mut waiting:BTreeSet<_>=self.actors.ids().filter(|i|!riders.contains(i)).filter_map(|i|self.crossing(c,i).map(|due|(due-1,i))).collect();
        for (k,s) in self.shards.iter().enumerate(){
            for &(at,i) in s.departures(){
                if at<=self.minute||self.shard_of(i).0 as usize!=k||!waiting.remove(&(at,i)){return Err(format!("departure of {}",self.actors.name(i)));}
            }
        }
        if let Some((_,i))=waiting.first(){return Err(format!("missing departure of {}",self.actors.name(*i)));}
        self.verify_terms(c)
    }
    // 外出的当事人各持一份副本，除去在途的知会与交工，与当地的约逐项相同。在当地的人不留副本。
    fn verify_terms(&self,c:&County)->Result<(),String>{
        let (mut told,mut drawn)=(BTreeMap::<_,&Agreement>::new(),BTreeMap::<&String,i64>::new());
        for (_,m) in self.mail.iter(){
            match m{
                Msg::RecallTermsNotify{to,row,..}=>{told.insert((*to,&row.id),row);}
                Msg::CommissionDraw{agreement,n}=>*drawn.entry(agreement).or_default()+=n,
                _=>{}
            }
        }
        let mut held=BTreeSet::new();
        for i in self.actors.ids(){
            let name=self.actors.name(i);
            for (key,copy) in &self.actors[i].recall.contracts{
                let bad=||Err(format!("agreement copy {key} of {name}"));
                let Some(home)=self.obligations.any(key).filter(|r|r.id==copy.id&&*key==copy.id&&copy.party(name)&&self.remote(c,i,r)) else{return bad()};
                held.insert((i,key));
                let mut want=told.get(&(i,key)).copied().unwrap_or(copy).clone();
                // 承约人自己交的工先记在副本上。
                if copy.counterparty.as_deref()==Some(name)&&!told.contains_key(&(i,key)){want.remaining+=drawn.get(key).copied().unwrap_or(0);}
                if want!=*home{return bad();}
            }
        }
        for r in self.obligations.live(){
            for who in r.parties().map(|who|self.actors.id(who)){
                if !self.actors[who].lost&&self.remote(c,who,r)&&!held.contains(&(who,&r.id)){return Err(format!("missing agreement copy {} of {}",r.id,self.actors.name(who)));}
            }
        }
        Ok(())
    }
}
#[cfg(test)]
mod tests;
