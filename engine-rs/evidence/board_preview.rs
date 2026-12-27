// Loaded only in the diagnostic runner's disposable test sources.
impl Game {
    pub(crate) fn board_memory(&self,c:&County,people:[&str;3],target:Site,stage:&str) {
        for name in people {
            let i=self.actors().id(name);
            let memory=&self.actors()[i].recall;
            let values:Vec<_>=memory.markets.iter().map(|f|serde_json::json!({
                "key":f.key,"site":c.geo.name(f.key),"value":f.value,"trace":f.time,
                "source":if memory.origins.markets.contains_key(&f.key) {"relay"} else {"firsthand"},
                "path":memory.origins.markets.get(&f.key),
                "departure":memory.origins.left_markets.get(&f.key),
                "fresh":f.time.fresh(&c.parameters,self.minute)
            })).collect();
            println!("MEMORY {}",serde_json::json!({
                "stage":stage,"minute":self.minute,"id":name,"person":i,
                "markets":values,"remembersTargetOffers":memory.remembers_offers(target,&c.parameters,self.minute)
            }));
        }
    }

    fn board_pending(&self,c:&County,a:Person,b:Person,stage:&str) {
        for (from,to) in [(b,a),(a,b)] {
            let pending=self.news(c,from,to);
            println!("PENDING {}",serde_json::json!({
                "stage":stage,"from":self.actors().name(from),"to":self.actors().name(to),"minute":self.minute,
                "markets":pending.markets,"stock":pending.stock,"kin":pending.kin
            }));
        }
    }

    // Called on a separate replay of the prefix. Never receive any pending news here.
    pub(crate) fn board_preview(&mut self,c:&County,people:[&str;3],target:Site,x:&str,y:&str) {
        let (a,b)=(self.actors().id(x),self.actors().id(y));
        let target_site=c.geo.name(target);
        let target_offers:Vec<_>=self.offers().values()
            .filter(|o| o.place == target_site && o.party.is_none()).collect();
        println!("TARGET {}",serde_json::json!({
            "minute":self.minute,"site":target_site,"publicListings":target_offers
        }));
        for name in people {
            let i=self.actors().id(name);
            let actor=&self.actors()[i];
            let here=actor.location();
            let here_name=c.geo.name(here);
            let awake_here=!actor.away();
            let aboard=self.actors().is_afloat(i);
            let able=actor.able(c);
            let speaks=i==a || i==b;
            let visible:Vec<_>=people.iter().map(|&other| {
                let who=&self.actors()[self.actors().id(other)];
                (other,who.visible_at(actor.site()))
            }).collect();
            println!("POSITION {}",serde_json::json!({
                "minute":self.minute,"id":name,"person":i,"location":here,"site":actor.site(),
                "coordinates":actor.pos(),"rememberedMarket":actor.recall.market,"target":target,
                "away":!awake_here,"afloat":aboard,"able":able,"busy":actor.busy(),
                "speaks":speaks,"eligibleToObserve":speaks && awake_here && !aboard && able,
                "visibleAtSite":visible,"visibleAtTarget":actor.visible_at(target_site),
                "hasIndexedLocalOffers":self.has_local_offers(here),
                "standingHere":self.standing(c,name,here_name).collect::<Vec<_>>()
            }));
        }
        self.board_memory(c,people,target,"before-observation");
        self.board_pending(c,a,b,"without-observation");
        self.before_talking(c,&[a,b]);
        self.board_memory(c,people,target,"after-observation");
        self.board_pending(c,a,b,"after-observation");
    }
}
