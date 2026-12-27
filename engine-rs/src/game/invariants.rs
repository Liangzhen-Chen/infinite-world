use super::*;
use crate::body::UNIT;
use crate::shard::number_of;

impl Actor{
    pub(crate) fn verify_body(&self,c:&County,initial:&Body,now:i64)->Result<(),String>{
        let b=&self.body;
        let mut aged=initial.starting_body();
        c.growth.apply(&mut aged,self.settled,None,c.scale);
        if self.settled<c.at||self.settled>now||b.profile!=aged.profile
            ||b.species!=aged.species||b.speed!=aged.speed||b.mass!=aged.mass
            ||b.capacity!=aged.capacity||b.stomach!=aged.stomach||!b.opening_factors.is_empty()
            ||b.needs.len()!=aged.needs.len()
            ||b.needs.iter().zip(&aged.needs).any(|(need,base)|{
                let mut expected=base.clone();
                expected.severity=need.severity;
                *need!=expected||!(0..=UNIT).contains(&need.severity)
            }){return Err("invalid body projection".into());}
        self.verify_course(c,now)
    }

    // 运行期新来的人没有开局模板可比，只核身体自身说得通。生长档案按开局名册逐人登记，不得借用。
    fn verify_form(&self,c:&County,now:i64)->Result<(),String>{
        let b=&self.body;
        b.verify_form()?;
        if b.profile.is_some()||b.speed<=0||!b.opening_factors.is_empty()||self.settled<c.at||self.settled>now
            ||b.needs.iter().any(|n|n.awake<0)
            ||!c.parameters.motion.get(&b.species).is_some_and(|m|m.aligned(b))
            ||!c.products.supply.get(&b.species).is_some_and(|rows|rows.iter().map(|(need,_)|need).eq(b.needs.iter().map(|n|&n.id))){
            return Err("invalid body form".into());
        }
        self.verify_course(c,now)
    }

    fn verify_course(&self,c:&County,now:i64)->Result<(),String>{
        let b=&self.body;
        if b.meals.iter().any(|m|!c.parameters.emptying.knows(&m.matter)||m.liters<=0
                ||m.liters>b.stomach||m.at<c.at||m.at>now){return Err("invalid body projection".into());}
        if let Some((start,values))=&self.anchor{
            if *start<c.at||*start>=self.settled||self.lost||values.len()!=b.needs.len()
                ||values.iter().any(|s|!(0..=UNIT).contains(s))
                ||self.body_at(c,self.settled).needs!=b.needs{return Err("invalid body anchor".into());}
        }
        Ok(())
    }
}

pub(crate) fn verify_actor_body(c:&County,a:&Actor,initial:Option<&Body>,now:i64)->Result<(),String>{
    match initial{
        Some(initial)=>a.verify_body(c,initial,now),
        None=>a.verify_form(c,now),
    }?;
    a.body.verify_statuses(&c.statuses,now).map_err(str::to_owned)
}

impl Game{
    pub fn verify_invariants(&self,c:&County)->Result<(),String>{
        self.verify_routes(c)?;
        if !self.hearths.is_empty(){
            let homes:BTreeSet<_>=self.actors.ids().map(|i|self.actors[i].origin_houses.first().unwrap_or(&self.names()[i.0])).collect();
            if self.hearths.iter().any(|(h,&(from,to))|!homes.contains(h)||from<c.at||from>self.minute||to<=from||to>self.minute+c.usage.home.max_burn(c)){
                return Err("invalid hearth interval".into());
            }
        }
        self.verify_fields(c)?;
        self.obligations.verify_index()?;
        self.verify_agreements(c)?;
        self.verify_memory(c)?;
        if self.actors.is_empty(){
            if self.birth.is_some()||!self.seats.is_empty()
                ||!self.ledger.is_pristine(){
                return Err("nonempty genesis".into());
            }
        }else{
            let starting=match &self.birth{
                Some(choice)=>Some(c.birth(choice).ok_or("unknown birth")?),
                None=>None,
            };
            self.ledger.verify(c,starting)?;
            let mut instances=BTreeSet::new();
            let carry=c.parameters.stow["carryKind"].as_str().ok_or("missing carry kind")?;
            // 随身携带只记在账本批次上，身上不许再有一份。
            if let Some(i)=self.actors.ids().find(|&i|self.actors[i].body.holdings.iter().any(|e|e["kind"]==carry)){
                return Err(format!("carry edge on body {}",self.actors.name(i)));
            }
            for lot in self.ledger.lots(){
                let Some(instance)=&lot.instance else{continue};
                if lot.loose||lot.qty!=1||!instances.insert(instance){return Err(format!("duplicate instance {instance}"));}
                if lot.holding.as_deref()==Some(carry)&&(lot.place.is_some()||!self.actors.contains(&lot.owner)){
                    return Err(format!("carried piece without a carrier {instance}"));
                }
            }
        }

        let mut occupants=Table::<BTreeSet<String>>::new();
        let mut dependent=BTreeSet::new();
        let mut agenda=BTreeMap::new();
        let mut families=Table::<BTreeSet<Person>>::new();
        for i in self.actors.ids(){
            for house in &self.actors[i].origin_houses{families.entry(house.clone()).or_default().insert(i);}
        }
        if self.names().len()!=self.actors.len(){return Err("population size".into());}
        // 居民在创世时定号，清晨入场的人与其他后来者都接在尾部。
        let residents=if self.actors.is_empty(){0}else{c.residents.len()};
        if self.actors.misplaced()||self.names().len()<residents
            ||self.names()[..residents].iter().ne(c.residents.keys().take(residents)){
            return Err("person slots".into());
        }
        let birth_subject=match &self.birth{
            Some(choice)=>{
                let subject=c.birth(choice).ok_or("unknown birth")?.subject.as_str();
                if c.residents.contains_key(subject)||c.visitors.contains_key(subject)
                    ||!self.actors.contains(subject)||self.actors.id(subject).0<residents{
                    return Err(format!("entry slot {subject}"));
                }
                Some(subject)
            }
            None=>None,
        };
        for i in self.actors.ids(){
            let id=self.actors.name(i);
            let a=&self.actors[i];
            let initial=self.opening_body(c,id);
            verify_actor_body(c,a,initial,self.minute).map_err(|e|format!("{e} {id}"))?;
            let resident=c.residents.contains_key(id);
            let visitor=c.visitors.contains_key(id);
            let in_prefix=i.0<residents;
            if resident!=in_prefix||a.visiting()!=visitor||visitor&&in_prefix
                ||initial.is_some()&&!resident&&!visitor&&birth_subject!=Some(id){
                return Err(format!("entry slot {id}"));
            }
            if self.ledger.owner(id).is_none(){return Err(format!("unopened account {id}"));}
            if self.actors.id(id)!=i||c.geo.by_name.get(&a.site)!=Some(&a.location){
                return Err(format!("location or identity {id}"));
            }
            if !a.verify_places(c){return Err(format!("known places {id}"));}
            if a.memory!=json!({}){return Err(format!("opening memory {id}"));}
            // 换人物实例时漏带曾属的户，或绕开写口改户籍，都在这里报出。
            if a.body.household.iter().any(|h|!a.origin_houses.contains(h)){return Err(format!("unrecorded household {id}"));}
            if a.walk_fraction.is_some_and(|f|a.lost||f.distance<=0||f.distance>=f.rate){
                return Err(format!("invalid walk fraction {id}"));
            }
            let family:BTreeSet<_>=a.origin_houses.iter().flat_map(|h|families[h].iter().copied()).collect();
            if family.into_iter().ne(a.family.iter().copied()){return Err(format!("household index {id}"));}
            let afloat=self.actors.is_afloat(i);
            if !a.lost&&!a.outside()&&!afloat{occupants.entry(a.site.clone()).or_default().insert(id.to_owned());}
            // 倒在两簇之间的人，落脚后才了结。
            if (a.lost||a.body.fatal()&&!afloat)&&(a.activity.is_some()||a.wake.is_some()){
                return Err(format!("inactive actor scheduled {id}"));
            }
            if let Some(x)=&a.activity{
                if a.wake.is_some()||matches!(x.action,Action::Await){return Err(format!("invalid activity {id}"));}
                let duration=x.due.checked_sub(x.started).ok_or("invalid duration")?;
                if !x.audience.is_empty(){
                    let Action::Stow{direction:crate::data::Direction::Put,to:Some(h),owner,..}=&x.action
                        else{return Err(format!("unexpected delivery audience {id}"));};
                    if owner!=id||!a.body.household.contains(h)||!x.audience.windows(2).all(|w|w[0].0<w[1].0)
                        ||x.audience.iter().any(|&(peer,wake)|peer==i||!a.family.contains(&peer)
                            ||!self.actors[peer].origin_houses.contains(h)||wake.is_some_and(|t|t<x.started)){
                        return Err(format!("invalid delivery audience {id}"));
                    }
                }
                if let Action::Stow{direction,to,..}=&x.action{
                    if !self.can_receive(id,*direction,to.as_deref()){return Err(format!("invalid stow recipient {id}"));}
                }
                if let Action::Work{asked,..}=&x.action{
                    if *asked<=0||!(1..=c.parameters.work_limit).contains(&duration){return Err(format!("invalid harvest {id}"));}
                }
                if let Action::Craft{recipe,batches,skill}=&x.action{
                    if !c.recipes.get(recipe).is_some_and(|r|c.parameters.craft_minutes(c.scale,r,*skill,*batches)==Ok(duration)
                        &&self.craft_inputs(c,id,r,*batches).is_ok()){
                        return Err(format!("invalid craft inputs {id}"));
                    }
                    dependent.insert(i);
                }
                agenda.insert(i,x.due);
            }else if let Some(t)=a.wake{
                if a.autonomous.is_none(){return Err(format!("invalid wake {id}"));}
                agenda.insert(i,t);
            }
        }
        if self.shards.iter().enumerate().any(|(k,s)|{
            let away=|site:Option<Site>|site.is_none_or(|site|self.shards.map().at(site)!=ShardId(k as u32));
            s.soonest()!=s.due().keys().next().copied()||s.occupants().keys().any(|&site|away(Some(site)))
                ||s.fields().keys().any(|name|away(self.shards.map().site(name)))
                ||s.due().values().flatten().chain(s.dependent()).any(|&i|self.shard_of(i)!=ShardId(k as u32))
        }){return Err("state shards".into());}
        if let Some(i)=self.actors.ids().find(|&i|!self.ledger.stands_at(self.actors.name(i),if self.actors.is_afloat(i){AFLOAT}else{self.actors[i].location})){
            return Err(format!("carrier shard {}",self.actors.name(i)));
        }
        if !occupants.iter().eq(self.presence()){return Err("occupants".into());}
        if !dependent.iter().eq(self.dependent()){return Err("dependent crafts".into());}
        // 登记的户必须等于当刻取料的户，做工期间同户关系、住处或地点一旦改变就在这里报出。
        if !self.ledger.watches(dependent.iter().map(|&i|(i,self.craft_accounts(i))).collect()){return Err("craft watchers".into());}
        for (at,ids) in self.agenda(){
            if ids.is_empty(){return Err(format!("empty due time {at}"));}
            for i in ids{
                if agenda.remove(i)!=Some(at){return Err(format!("unexpected due {i:?} at {at}"));}
            }
        }
        if !agenda.is_empty(){return Err(format!("missing due {agenda:?}"));}
        self.verify_mail(c)?;
        self.verify_lot_numbers(c)?;
        self.verify_tier_invariants(c)?;
        self.offers.verify(c,&self.actors,self.ledger.ids(),self.minute)
    }
    // 例行层的人手头没有活动，计划铺满一天且可执行。细算的人不留计划。过账守恒由账本核验一并管着。
    fn verify_tier_invariants(&self,c:&County)->Result<(),String>{
        for i in self.actors.ids(){
            let a=&self.actors[i];
            let bad=|why:&str|Err(format!("{why} {}",self.actors.name(i)));
            if !(0..=self.minute).contains(&a.last_f_minute){return bad("tier minute");}
            match (a.tier,&a.plan){
                (Tier::F,None)=>{}
                (Tier::D,Some(plan))=>{
                    if a.activity.is_some()||a.lost||a.outside()||a.autonomous.is_none()||self.actors.is_afloat(i)||a.anchor.is_some(){return bad("routine actor engaged");}
                    if let Err(why)=plan.verify(c){return bad(why);}
                    if plan.compiled_day()>self.minute/c.day||plan.market_runner().is_some_and(|who|who.0>=self.actors.len())
                        ||c.clusters.of(plan.stays()[0].site)!=c.clusters.of(a.location){return bad("routine plan");}
                }
                _=>return bad("tier"),
            }
            if a.hardships.iter().any(|h|h.day<c.at/c.day||h.day>self.minute/c.day||h.cause_site.0>=c.geo.names.len()
                ||matches!(h.kind,HardshipKind::Need(k) if usize::from(k)>=a.body.needs.len())){return bad("hardship");}
        }
        Ok(())
    }
    // 散货批次与制造件的号都在当地计数以内，否则日后会重发。挂单与约定的号由各自的门面核对。
    fn verify_lot_numbers(&self,c:&County)->Result<(),String>{
        let ids=self.ledger.ids();
        let within=|number:Option<(Site,u64)>|number.is_none_or(|(site,n)|(1..=ids.site_ledger_next(site)).contains(&n));
        for lot in self.ledger.lots(){
            if !within(number_of("b",&lot.key))||!within(lot.instance.as_ref().and_then(|x|c.usage.crafted_number(&lot.resource,x))){
                return Err(format!("unissued lot {}",lot.key));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::day0::Day0;
    use std::path::Path;

    #[test]
    fn changing_load_preserves_time_not_old_metres(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let body=&c.residents.values().next().unwrap().body;
        let motion=body.motion(&c,None);
        let speed=|mass|motion.speed(&c.parameters.speed,c.scale,mass);
        let fast=speed(0);
        let slow=c.parameters.speed.iter().map(|p|speed((p[0] as i128*motion.capacity as i128)/c.scale as i128))
            .find(|&v|v>0&&v<fast).unwrap();
        let metre=c.parameters.metre;
        let mut part=WalkFraction::at_rate(None,fast).unwrap();
        let first=(fast/metre/2) as usize;
        assert_eq!(part.charge(first,metre).unwrap(),0);
        let mut loaded=WalkFraction::at_rate(Some(part),slow).unwrap();
        let mut count=0;
        while loaded.charge(1,metre).unwrap()==0{count+=1;}
        // Independent comparison of elapsed time against one full minute.
        let elapsed=|n:i128|metre as i128*(first as i128*slow as i128+n*fast as i128);
        let minute=fast as i128*slow as i128;
        assert!(elapsed(count)<minute&&elapsed(count+1)>=minute);
        assert!(WalkFraction::at_rate(Some(part),0).is_err());
    }

    #[test]
    fn walk_fraction_is_committed_only_on_landing(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut game=Game::new(&c);
        let id=c.residents.keys().find(|id|{
            let person=&c.residents[*id];
            c.places[&person.place].targets.iter().any(|(p,_)|
                (p.x-person.pos.x).abs()+(p.y-person.pos.y).abs()==1)
        }).unwrap();
        game.resident_start(&c,BTreeSet::from([id.clone()])).unwrap();
        let i=game.actors.id(id);
        let a=&game.actors[i];
        let original=serde_json::to_value(a).unwrap();
        assert!(original.get("walk_fraction").is_none());
        let landing=c.places[&a.site].targets.iter().map(|(p,_)|p)
            .find(|p|(p.x-a.pos.x).abs()+(p.y-a.pos.y).abs()==1).unwrap();
        let walk=Action::Walk{place:a.site.clone(),landing:landing.clone()};
        let speed=game.perceive(&c,id).speed;
        let mut f=WalkFraction::at_rate(None,speed).unwrap();
        assert_eq!(f.charge(1,c.parameters.metre).unwrap(),0);
        game.begin_route(&c,id,walk.clone(),game.minute,vec![],Some(f)).unwrap();
        game.settle(&c,id).unwrap();
        let before=serde_json::to_value(&game.actors[i]).unwrap();
        assert_eq!(before["walk_fraction"]["distance"],c.parameters.metre);
        let minutes=f.charge(f.cells_until_tick(c.parameters.metre),c.parameters.metre).unwrap();
        game.begin_route(&c,id,walk,game.minute+minutes,vec![],Some(f)).unwrap();
        game.interrupt(&c,id).unwrap();
        assert_eq!(serde_json::to_value(&game.actors[i]).unwrap()["walk_fraction"],before["walk_fraction"]);
        game.verify_invariants(&c).unwrap();
        game.actors[i].walk_fraction=Some(WalkFraction{distance:speed,rate:speed});
        assert!(game.verify_invariants(&c).unwrap_err().contains("invalid walk fraction"));
    }

    #[test]
    fn world_audit_detects_divergence_without_repairing_it(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut game=Game::new(&c);
        let sample:Value=crate::samples::order();
        let buyer=sample["buyer"].as_str().unwrap();
        game.resident_start(&c,BTreeSet::from([buyer.to_owned()])).unwrap();
        let i=game.actors.id(buyer);
        let site=game.actors[i].site.clone();
        let due=game.minute+c.parameters.turn;
        game.begin(&c,buyer,Action::Wait,due).unwrap();
        game.verify_invariants(&c).unwrap();
        game.home_shard(i).corrupt_due(due).push(i);
        assert!(game.verify_invariants(&c).unwrap_err().contains("unexpected due"));
        assert_eq!(game.home_shard(i).corrupt_due(due).pop(),Some(i));
        game.home_shard(i).depend(i);
        assert_eq!(game.verify_invariants(&c).unwrap_err(),"dependent crafts");
        assert!(game.home_shard(i).release(i));
        game.home_shard(i).leave(c.shard_map.site(&site).unwrap(),buyer);
        assert_eq!(game.verify_invariants(&c).unwrap_err(),"occupants");
        game.home_shard(i).enter(c.shard_map.site(&site).unwrap(),buyer);
        game.actors[i].lost=true;
        assert!(game.verify_invariants(&c).unwrap_err().contains("inactive actor"));
        game.actors[i].lost=false;
        game.interrupt(&c,buyer).unwrap();
        game.verify_invariants(&c).unwrap();

        let mut bid=Selection::default();
        bid.lot=Some((buyer.into(),game.payment(buyer,sample["coin"].as_str().unwrap(),1).unwrap()));
        bid.targets.insert("want".into(),sample["want"].as_str().unwrap().into());
        bid.numbers.insert("qty".into(),sample["qty"].as_i64().unwrap());
        bid.numbers.insert("wantQty".into(),1);
        game.reconcile(&c,buyer,vec![(false,bid)],Some(due)).unwrap();
        game.verify_invariants(&c).unwrap();
        game.offers.corrupt_deadline();
        assert!(game.verify_invariants(&c).unwrap_err().contains("listing index"));
        game.restore_indexes(&c).unwrap();
        game.verify_invariants(&c).unwrap();
        let kin=game.actors[i].family.clone();
        game.terminate(&c,buyer).unwrap();
        assert!(game.family_here(i).next().is_none());
        assert_eq!(game.actors[i].family,kin);
        let bytes=serde_json::to_vec(&game).unwrap();
        let mut restored:Game=serde_json::from_slice(&bytes).unwrap();
        restored.restore_indexes(&c).unwrap();
        restored.verify_invariants(&c).unwrap();
        assert_eq!(restored.actors[i].family,kin);
        assert_eq!(serde_json::to_vec(&restored).unwrap(),bytes);
        assert!(game.offers.is_empty());
        game.verify_invariants(&c).unwrap();
        game.corrupt_quantity();
        assert!(game.verify_invariants(&c).unwrap_err().contains("balance"));
    }
}
