use super::*;

impl Game{
    pub fn verify_invariants(&self,c:&County)->Result<(),String>{
        if self.actors.is_empty(){
            if !self.names.is_empty()||self.birth.is_some()||!self.seats.is_empty()
                ||!self.ledger.is_pristine(){
                return Err("nonempty genesis".into());
            }
        }else{
            let starting=match &self.birth{
                Some(choice)=>c.birth(choice).ok_or("unknown birth")?.lots.as_slice(),
                None=>&[],
            };
            self.ledger.verify(c,starting)?;
        }

        let mut occupants=Table::<BTreeSet<String>>::new();
        let mut dependent=BTreeSet::new();
        let mut agenda=BTreeMap::new();
        let mut families=Table::<BTreeSet<Person>>::new();
        for i in self.actors.ids(){
            for house in self.initial_household(c,i){families.entry(house.clone()).or_default().insert(i);}
        }
        if self.names.len()!=self.actors.ids().count(){return Err("population size".into());}
        for i in self.actors.ids(){
            let id=self.actors.name(i);
            let a=&self.actors[i];
            if self.names[i.0]!=id||c.geo.by_name.get(&a.site)!=Some(&a.location){
                return Err(format!("location or identity {id}"));
            }
            let family:BTreeSet<_>=self.initial_household(c,i).iter().flat_map(|h|families[h].iter().copied()).collect();
            if family.into_iter().ne(a.family.iter().copied()){return Err(format!("household index {id}"));}
            if !a.lost{occupants.entry(a.site.clone()).or_default().insert(id.to_owned());}
            if (a.lost||a.body.fatal())&&(a.activity.is_some()||a.wake.is_some()){
                return Err(format!("inactive actor scheduled {id}"));
            }
            if let Some(x)=&a.activity{
                if a.wake.is_some()||matches!(x.action,Action::Await){return Err(format!("invalid activity {id}"));}
                if matches!(x.action,Action::Craft{..}){dependent.insert(i);}
                agenda.insert(i,x.due);
            }else if let Some(t)=a.wake{
                if a.autonomous.is_none(){return Err(format!("invalid wake {id}"));}
                agenda.insert(i,t);
            }
        }
        if occupants!=self.occupants{return Err("occupants".into());}
        if dependent!=self.dependent{return Err("dependent crafts".into());}
        for (&at,ids) in &self.due{
            if ids.is_empty(){return Err(format!("empty due time {at}"));}
            for i in ids{
                if agenda.remove(i)!=Some(at){return Err(format!("unexpected due {i:?} at {at}"));}
            }
        }
        if !agenda.is_empty(){return Err(format!("missing due {agenda:?}"));}
        self.offers.verify(c,&self.actors,self.offer_seq,self.minute)
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::day0::Day0;
    use std::path::Path;

    #[test]
    fn world_audit_detects_divergence_without_repairing_it(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut game=Game::new(&c);
        let sample:Value=serde_json::from_slice(&std::fs::read("target/day0/order.json").unwrap()).unwrap();
        let buyer=sample["buyer"].as_str().unwrap();
        game.resident_start(&c,BTreeSet::from([buyer.to_owned()])).unwrap();
        let i=game.actors.id(buyer);
        let site=game.actors[i].site.clone();
        let due=game.minute+c.parameters.turn;
        game.begin(&c,buyer,Action::Wait,due).unwrap();
        game.verify_invariants(&c).unwrap();
        game.due.get_mut(&due).unwrap().push(i);
        assert!(game.verify_invariants(&c).unwrap_err().contains("unexpected due"));
        assert_eq!(game.due.get_mut(&due).unwrap().pop(),Some(i));
        game.dependent.insert(i);
        assert_eq!(game.verify_invariants(&c).unwrap_err(),"dependent crafts");
        assert!(game.dependent.remove(&i));
        game.occupants.get_mut(&site).unwrap().remove(buyer);
        assert_eq!(game.verify_invariants(&c).unwrap_err(),"occupants");
        game.occupants.get_mut(&site).unwrap().insert(buyer.into());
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
