use crate::{body::{curve,ratio,Body},data::{County,Direction,Source as Point},game::{Action,Activity,Game},ledger::{Leg,Lot,Source,Refusal,DENIED,INVALID,UNKNOWN},view::{Selection,SubjectiveView}};
use serde_json::{json,Value};

impl County {
    pub fn direction(&self,p:&Value)->Option<Direction>{
        self.parameters.directions.get(p["paramsRX"]["direction"].as_str()?).copied()
    }

    fn wearable(&self,l:&Lot)->Option<&str>{
        let item=self.items.get(&l.resource)?;
        self.parameters.outfit["placement"].as_array()?.iter().find(|row|row["holder"]=="self"&&
            item.classes.iter().any(|k|row["whenClass"]==*k))?["holdingKind"].as_str()
    }

    pub fn can_stow(&self,dir:Direction,l:&Lot,id:&str,site:&str,authorized:bool)->bool{
        if !l.spendable||!self.items.contains_key(&l.resource){return false;}
        if dir==Direction::Pick{
            return l.place.as_deref()==Some(site)&&authorized;
        }
        if l.place.is_some()||l.owner!=id{return false;}
        let carry=self.parameters.stow["carryKind"].as_str();
        let simple=l.instance.is_none()||l.holding.as_deref()==carry;
        match dir{
            Direction::Put=>simple&&!self.products.needs_vessel(&l.resource),
            Direction::Wear=>simple&&l.instance.is_some()&&self.wearable(l).is_some(),
            Direction::Doff=>l.instance.is_some()&&l.holding.is_some()&&l.holding.as_deref()==self.wearable(l),
            Direction::Takeout=>l.instance.is_some()&&self.parameters.outfit["placement"].as_array().unwrap().iter()
                .any(|row|row["holder"]=="worn_container"&&row["holdingKind"].as_str()==l.holding.as_deref()),
            Direction::Pick=>false
        }
    }
}

impl SubjectiveView<'_> {
    pub fn portion(&self,c:&County,resource:&str,qty:i64)->Result<i64,Refusal>{
        self.body.intake(c,resource,qty,self.minute)
    }
}
impl Body{
    fn intake(&self,c:&County,resource:&str,qty:i64,minute:i64)->Result<i64,Refusal>{
        let item=c.items.get(resource).ok_or(DENIED)?;
        if qty<=0{return Err("why_not_enough");}
        if item.supply[&self.species].is_empty(){return Err("why_nothing_to_gain");}
        let room=self.room(minute,&c.parameters.emptying);
        let volume=item.portion_volumes(qty).map(|(_,v)|v).sum::<i128>();
        if volume>room as i128 || volume<=0 {return Err("why_stomach_full");}
        let mass=item.mass.checked_mul(qty).ok_or(INVALID)?;
        let pace=c.parameters.pace.get(item.volumes.keys().next().ok_or(UNKNOWN)?).ok_or(UNKNOWN)?;
        Ok((mass-1)/pace+1)
    }
}

pub struct Craft {
    pub skill:i64,
    pub failure:i64,
    pub minutes:i64,
    pub legs:Vec<Leg>,
    pub facts:Value,
}

#[derive(Clone,Copy)]
enum Tools { Required, VerifiedUntilStop }

impl Game {
    // 与 planStow 的 pick 核对相同。开工按请求量，到期按此刻能实际交出的量重查。
    pub(crate) fn pickup_room(&self,c:&County,id:&str,lot:&Lot,qty:i128)->Result<(),Refusal>{
        if c.products.needs_vessel(&lot.resource)&&self.ledger.room(c,id,&lot.resource,None)?<qty{
            return Err("why_no_container");
        }
        Ok(())
    }

    pub(crate) fn check_pickup(&self,c:&County,id:&str,action:&Action)->Result<(),Refusal>{
        let Action::Stow{direction:Direction::Pick,owner,key,qty,..}=action else{return Ok(())};
        let lot=self.ledger.goods.get(owner).and_then(|m|m.get(key)).ok_or("why_not_enough")?;
        if lot.qty<i128::from(*qty){return Err("why_not_enough");}
        if !c.can_stow(Direction::Pick,lot,id,&self.actors[id].site,self.may_take(id,owner)){return Err("why_not_within_reach");}
        self.pickup_room(c,id,lot,i128::from(*qty))
    }

    // 通用动作允许行使授权、取同户放下的货或无主物。居民自己安排吃饭和备料只看本人以及在家能动的家户库存。
    pub fn may_take(&self,id:&str,owner:&str)->bool{
        if id==owner||self.abandoned.contains(owner){return true;}
        let body=&self.actors[id].body;
        if body.grants.iter().chain(&body.household).any(|h|h==owner){return true;}
        self.actors.find(owner).is_some_and(|a|a.lost||a.body.household.iter().any(|h|body.household.contains(h)))
    }

    pub fn limit(&self,c:&County,id:&str,point:&Point)->Result<i128,Refusal>{
        let max=self.ledger.reserves[&point.unit][&point.stock];
        if max<=0{return Err("why_source_dry");}
        let n=if point.vessel { self.ledger.room(c,id,&point.product,None)?.min(max) }
        else {
            let a=&self.actors[id];
            let motion=if a.settled==self.minute{a.motion(c,&a.body)}else{a.motion(c,&a.body_at(c,self.minute))};
            let piece=c.items[&point.product].mass;
            if piece<=0 {return Err(UNKNOWN);}
            motion.unslowed(&c.parameters.speed,c.scale,self.ledger.mass(c,id),piece,max)
        };
        if n<=0 {return Err(if point.vessel{"why_no_container"}else{"why_too_heavy"});}
        Ok(n)
    }

    pub fn harvest(&self,c:&County,id:&str,point:&str,stock:&str,method:&str,minutes:i64)->Result<Leg,Refusal>{
        let a=&self.actors[id];
        if !c.places[&a.site].points.iter().any(|p|p==point){return Err("why_not_same_place");}
        let row=c.sources.get(point).and_then(|ss|ss.iter().find(|s|s.stock==stock)).ok_or("why_cannot_draw")?;
        let method=c.parameters.methods.get(method).filter(|m|m.kinds.contains(&row.kind)).ok_or("why_method_unfit")?;
        let mass=c.items[&row.product].mass;
        if mass<=0{return Err(UNKNOWN);}
        let qty=self.limit(c,id,row)?.min(minutes as i128*method.rate as i128/mass as i128);
        if qty<=0{return Err("why_effort_too_small");}
        Ok(Leg{from:Source::Field(row.unit.clone(),stock.into()),resource:row.product.clone(),qty,to:Some((id.into(),None))})
    }

    // 开工、持续检查、到期共用替代品选择和扣料次序。持续检查只预核用料和工具。
    pub(crate) fn craft_inputs(&self,c:&County,id:&str,recipe:&crate::data::Recipe,batches:i64)->Result<Vec<Leg>,Refusal>{
        self.inputs_for(c,id,recipe,batches,Tools::Required)
    }

    fn inputs_for(&self,c:&County,id:&str,recipe:&crate::data::Recipe,batches:i64,check:Tools)->Result<Vec<Leg>,Refusal>{
        let actor=&self.actors[id];
        let mut legs=Vec::new();
        let mut pool=self.ledger.reachable(id,&actor.body,&actor.site,actor.home.as_deref());
        pool.sort_by(|(k,a),(l,b)|(&a.owner,k).cmp(&(&b.owner,l)));
        let tools=&c.places[&actor.site].tools;
        let mut rest:Vec<i128>=pool.iter().map(|(_,l)|l.qty).collect();
        for group in &recipe.inputs{
            // 只结算停手前做完的整批。工具不消耗，材料仍按当前余量逐笔扣除。
            if matches!(check,Tools::VerifiedUntilStop)&&!group.is_empty()&&group.iter().all(|o|!o.consumed){continue;}
            let mut found=false;
            'option: for option in group {
                let consume=option.consumed;
                let qty=option.qty as i128 * if consume {batches as i128} else {1};
                for it in &option.items {
                    if !consume && qty==1 && tools.contains(it){found=true;break 'option;}
                    let matches=|i:usize|c.items.get(&pool[i].1.resource).is_some_and(|r|it==&r.item);
                    if (0..pool.len()).filter(|i|matches(*i)).map(|i|if consume{rest[i]}else{pool[i].1.qty}).sum::<i128>()<qty {continue;}
                    if consume {
                        let mut need=qty;
                        for i in (0..pool.len()).filter(|i|matches(*i)) {
                            let (key,l)=pool[i];
                            let n=need.min(rest[i]);
                            if n>0 && l.instance.is_some(){return Err("why_piece_input");}
                            if n>0 {legs.push(Leg{from:Source::Lot(l.owner.clone(),key.clone()),resource:l.resource.clone(),qty:n,to:None});}
                            rest[i]-=n;
                            need-=n;
                            if need==0{break;}
                        }
                    }
                    found=true;
                    break 'option;
                }
            }
            if !found{return Err(if group.first().is_some_and(|x|x.consumed){"why_missing_input"}else{"why_missing_tool"});}
        }
        Ok(legs)
    }

    pub fn craft_plan(&self,c:&County,id:&str,name:&str,batches:i64,start:i64,locked:Option<i64>)->Result<Craft,Refusal>{
        self.craft_for(c,id,name,batches,start,locked,Tools::Required)
    }

    fn craft_for(&self,c:&County,id:&str,name:&str,batches:i64,start:i64,locked:Option<i64>,check:Tools)->Result<Craft,Refusal>{
        let actor=&self.actors[id];
        let recipe=c.recipes.get(name).ok_or(DENIED)?;
        let skill=locked.or_else(||actor.body.score(c,&recipe.skill,start).1).ok_or("E-ACT-CAPACITY")?;
        let scaled=skill;
        let time=curve(&c.parameters.mastery,scaled);
        let duration=recipe.minutes as i128*batches as i128*time as i128;
        let minutes=i64::try_from((duration-1)/c.scale as i128+1).map_err(|_| INVALID)?;
        if batches<1 || minutes<=0 || !c.actions.iter().any(|(id,r)|c.primitive(id).is_some_and(|op|op["op"]=="craft") &&
           c.parameters.max.get(r["class"].as_str().unwrap()).is_some_and(|&m|minutes<=m)){return Err("why_too_long");}
        let mut legs=self.inputs_for(c,id,recipe,batches,check)?;
        let failure=curve(&c.parameters.failure,scaled-recipe.minimum);
        let failed=(0..batches).filter(|i|{
            let (u,range)=c.draw("craft",&format!("{id}|{name}"),start+i,"craft_batch");
            (u*c.scale as u128/range) < failure as u128
        }).count() as i64;
        let loss=curve(&c.parameters.spill,scaled);
        let mut produce=|name:&str,qty:i64,ground:bool|{
            if qty>0{legs.push(Leg{from:Source::Craft,resource:name.into(),qty:qty.into(),
                to:Some((id.into(),ground.then(||actor.site.clone())))});}
        };
        for out in &recipe.outputs {
            let made=out.qty*(batches-failed);
            let spilled=ratio(made,loss,c.scale);
            produce(&out.resource,made-spilled,false);
            produce(&out.resource,spilled,true);
            if let Some((residue,n))=&out.broken{produce(residue,out.qty*failed*n,true);}
        }
        Ok(Craft{skill,failure,minutes,legs,facts:json!({"batches":batches,"asked":batches,"failed":failed})})
    }

    pub fn prepare(&self,c:&County,id:&str,primitive:&Value,selection:&Selection)->Result<(Action,i64),Refusal>{
        let actor=&self.actors[id];
        let v=self.perceive(c,id);
        let t=&selection.targets;
        let n=&selection.numbers;
        match primitive["op"].as_str().ok_or(UNKNOWN)? {
            "time"=>Ok((Action::Wait,n["minutes"])),
            "await" if actor.reshape.is_some()=>Ok((Action::Await,c.day-self.minute%c.day)),
            "sleep"=>Ok((Action::Sleep,v.body.sleep(c.day).ok_or("why_not_tired")?)),
            "walk"=>{
                let place=&t["place"];
                let (minutes,landing)=c.walk(&actor.site,&actor.pos,place,self.minute,v.speed)?;
                Ok((Action::Walk{place:place.clone(),landing},minutes.max(1)))
            }
            "take"=>{
                let leg=self.harvest(c,id,&t["point"],&t["stock"],&t["method"],n["minutes"])?;
                Ok((Action::Work{point:t["point"].clone(),stock:t["stock"].clone(),method:t["method"].clone(),asked:leg.qty as i64},n["minutes"]))
            }
            "ingest"|"ingest.stock"=>{
                let (from,resource,have)=if let Some((holder,key))=&selection.lot{
                    let lot=&self.ledger.goods[holder][key];
                    if !self.may_take(id,holder){return Err("why_not_yours");}
                    (Source::Lot(holder.clone(),key.clone()),lot.resource.clone(),lot.qty)
                }else{
                    let source=v.here.iter().find(|s|s.point==t["point"]&&s.row.stock==t["stock"]).ok_or("why_cannot_draw")?;
                    (Source::Field(source.row.unit.clone(),source.row.stock.clone()),source.row.product.clone(),source.available)
                };
                let qty=n["qty"];
                if qty as i128>have{return Err(if matches!(from,Source::Field(..)){"why_source_short"}else{"why_not_enough"});}
                let mins=v.portion(c,&resource,qty)?;
                Ok((Action::Ingest{from,resource,qty},mins))
            }
            "craft"=>{
                let plan=self.craft_plan(c,id,&t["recipe"],n["batches"],self.minute,None)?;
                Ok((Action::Craft{recipe:t["recipe"].clone(),batches:n["batches"],skill:plan.skill},plan.minutes))
            }
            "stow"=>{
                let (owner,key)=selection.lot.as_ref().ok_or(DENIED)?;
                let qty=n.get("qty").copied().unwrap_or(1);
                let direction=c.direction(primitive).ok_or(UNKNOWN)?;
                let lot=&self.ledger.goods[owner][key];
                if lot.qty < qty as i128{return Err("why_not_enough");}
                if !c.can_stow(direction,lot,id,v.site,self.may_take(id,owner)){return Err("why_not_within_reach");}
                if direction==Direction::Pick{self.pickup_room(c,id,lot,qty.into())?;}
                Ok((Action::Stow{direction,owner:owner.clone(),key:key.clone(),qty,to:None},c.parameters.stow_minutes))
            }
            _=>Err(DENIED)
        }
    }

    pub fn begin(&mut self,c:&County,id:&str,action:Action,end:i64)->Result<(),Refusal>{
        if self.actors[id].activity.is_some() || end<=self.minute{return Err(DENIED);}
        if self.actors[id].lost&&!matches!(action,Action::Await){return Err(DENIED);}
        self.check_pickup(c,id,&action)?;
        if let Action::Craft{recipe,batches,..}=&action{
            self.craft_inputs(c,id,c.recipes.get(recipe).ok_or(DENIED)?,*batches)?;
        }
        if matches!(action,Action::Walk{..}|Action::Sleep){
            self.observe(c,id,false);
            if matches!(action,Action::Walk{..}){self.meet(c,id);}
        }
        let i=self.actors.id(id);
        let actor=&mut self.actors[i];
        if actor.lost && !matches!(action,Action::Await){return Err(DENIED);}
        if matches!(action,Action::Sleep) {
            actor.sweep(&c.parameters,self.minute);
            actor.project_body(c,self.minute,false,true);
        }
        actor.wake=None;
        let leaving=matches!(action,Action::Sleep|Action::Walk{..});
        match &action {
            Action::Work{point,stock,..}=>{
                self.metrics.work+=1;
                if c.sources[point].iter().any(|s|s.stock==*stock&&s.vessel){self.metrics.take_vessel+=1;}
                else{self.metrics.take_solid+=1;}
            }
            Action::Craft{..}=>{self.dependent.insert(i);self.metrics.craft+=1;}
            _=>{}
        }
        actor.activity=Some(Activity{started:self.minute,due:end,action,extra:vec![]});
        if leaving {self.withdraw(id);}
        self.schedule(id,end);
        Ok(())
    }

    pub fn settle(&mut self,c:&County,id:&str)->Result<Value,Refusal>{
        self.finish(c,id,false)
    }

    pub fn interrupt(&mut self,c:&County,id:&str)->Result<Value,Refusal>{
        if self.actors[id].activity.is_none(){return Ok(Value::Null);}
        match self.finish(c,id,true){
            Err(e) if crate::ledger::precondition(e)=>Ok(Value::Null),
            result=>result,
        }
    }

    fn finish(&mut self,c:&County,id:&str,interrupted:bool)->Result<Value,Refusal>{
        let Activity{started,due,action,extra}=self.actors.get_mut(id).ok_or(UNKNOWN)?.activity.take().ok_or(UNKNOWN)?;
        let tracked=matches!(action,Action::Craft{..})&&self.dependent.remove(&self.actors.id(id));
        let elapsed=self.minute.min(due)-started;
        if elapsed<=0{return Ok(Value::Null);}
        let whole=|qty:i64|((qty as i128*elapsed as i128)/(due-started) as i128) as i64;
        let receipt=self.seats.contains(id);
        let arrived=matches!(action,Action::Walk{..});
        let mut facts=Value::Null;
        match action {
            Action::Walk{place,..}=>{
                let _arrival=crate::phases::Phase::Arrival.start();
                let a=self.actors.get_mut(id).unwrap();
                let (place,landing)=if interrupted{
                    let Some(p)=c.interrupted_walk(id,&a.site,&a.pos,&place,started,self.minute,due)? else{return Ok(Value::Null)};
                    p
                }else{
                    let cell=c.arrive(id,&place,self.minute)?;
                    (place,cell)
                };
                self.occupants.get_mut(&a.site).unwrap().remove(id);
                a.location=c.geo.by_name[&place];
                a.site=place;
                a.pos=landing;
                self.occupants.entry(a.site.clone()).or_default().insert(id.into());
            }
            Action::Work{point,stock,method,asked}=>{
                let done=whole(asked);
                if done<1{return Ok(Value::Null);}
                let mut leg=self.harvest(c,id,&point,&stock,&method,due-started)?;
                leg.qty=leg.qty.min(done.into());
                if receipt{facts=json!({"qty":leg.qty as i64,"asked":asked});}
                self.write_take(c,id,leg)?;
                self.metrics.take_posted+=1;
            }
            Action::Ingest{from,resource,qty}=>{
                let available=match &from {
                    Source::Field(unit,stock)=>self.ledger.reserves[unit][stock],
                    Source::Lot(owner,key)=>{
                        let l=self.ledger.goods.get(owner).and_then(|r|r.get(key)).ok_or("why_not_enough")?;
                        if !self.may_take(id,owner){return Err("why_not_yours");}
                        if l.place.as_ref().map_or(owner!=id,|p|p!=&self.actors[id].site){return Err("why_not_same_place");}
                        l.qty
                    }
                    _=>return Err(INVALID)
                };
                let n=available.min(whole(qty) as i128) as i64;
                #[cfg(test)]
                if n!=qty&&!interrupted{eprintln!("PARTIAL {} {id} {resource} actual={n} asked={qty} {}",self.minute,json!(from));}
                if interrupted&&n==0{return Ok(Value::Null);}
                self.actors[id].body.intake(c,&resource,n,self.minute)?;
                self.ledger.post(c,&[Leg{from,resource:resource.clone(),qty:n as i128,to:None}])?;
                if self.metrics.focus.contains(id){
                    eprintln!("MEAL {}",json!([self.minute,id,resource,n,qty]));
                }
                let a=self.actors.get_mut(id).unwrap();
                let item=&c.items[&resource];
                a.project_body(c,self.minute,false,true);
                a.body.consume(self.minute,n,&item.supply[&a.body.species],item,&c.parameters.emptying);
                if receipt{facts=json!({"qty":n,"asked":qty});}
            }
            Action::Stow{direction,owner,key,qty:asked,to}=>{
                let _storage=crate::phases::Phase::Storage.start();
                if interrupted{return Ok(Value::Null);}
                let a=&self.actors[id];
                let lot=self.ledger.goods.get(&owner).and_then(|r|r.get(&key)).ok_or("why_not_enough")?;
                if !c.can_stow(direction,lot,id,&a.site,self.may_take(id,&owner)){return Err("why_not_within_reach");}
                let qty=lot.qty.min(asked.into());
                if direction==Direction::Pick{self.pickup_room(c,id,lot,qty)?;}
                let instance=lot.instance.clone();
                let carry=c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?;
                let held=match direction{
                    Direction::Put|Direction::Pick=>{
                        let put=direction==Direction::Put;
                        let target=to.as_deref().unwrap_or(id);
                        if target!=id&&(!put||!a.body.household.iter().any(|h|h==target)||
                            a.home.as_ref()!=Some(&a.site)){return Err(DENIED);}
                        let dest=(target.into(),put.then(||a.site.clone()));
                        let mut legs=if lot.good.is_some_and(|g|!c.products.container[g.0]){Vec::new()}
                            else{self.ledger.contents(c,&owner,&key,qty)?};
                        let mut instances=vec![];
                        for (other,n) in &extra{
                            let l=self.ledger.goods[id].get(other).ok_or("why_not_enough")?;
                            if !put||!c.can_stow(direction,l,id,&a.site,true)||c.items[&l.resource].fits.is_empty(){return Err(DENIED);}
                            let count=l.qty.min(*n as i128);
                            legs.extend(self.ledger.contents(c,id,other,count)?);
                            legs.push(Leg{from:Source::Lot(id.into(),other.clone()),resource:l.resource.clone(),qty:count,to:None});
                            if let Some(inst)=&l.instance{instances.push((other,inst.clone()));}
                        }
                        legs.push(Leg{from:Source::Lot(owner,key.clone()),resource:lot.resource.clone(),qty,to:None});
                        for leg in &mut legs{leg.to=Some(dest.clone());}
                        self.ledger.post(c,&legs)?;
                        for (k,inst) in instances{
                            self.ledger.goods.get_mut(target).unwrap().get_mut(k).unwrap().holding=None;
                            self.actors.get_mut(id).unwrap().body.holdings.retain(|e|e["subject"]!=inst);
                        }
                        (!put).then(||carry.to_owned())
                    }
                    Direction::Wear=>Some(c.wearable(lot).ok_or(DENIED)?.to_owned()),
                    Direction::Doff|Direction::Takeout=>Some(carry.to_owned()),
                };
                if let Some(instance)=instance{
                    let recipient=to.as_deref().unwrap_or(id);
                    let lot=self.ledger.goods.get_mut(recipient).unwrap().get_mut(&key).ok_or(UNKNOWN)?;
                    lot.holding=held.clone();
                    let a=self.actors.get_mut(id).unwrap();
                    a.body.holdings.retain(|e|e["subject"]!=instance);
                    if let Some(kind)=held{
                        let template=self.created.get(&instance).and_then(|r|r.get("template")).cloned()
                            .unwrap_or_else(||json!(c.items[&lot.resource].item));
                        a.body.holdings.push(json!({"subject":instance,"kind":kind,"template":template}));
                    }
                }
                if let Some(house)=to.as_deref().filter(|&h|h!=id){
                    self.handed(c,id,house);
                }
                if receipt{facts=json!({"qty":qty as i64,"asked":asked});}
            }
            Action::Craft{recipe,batches,skill}=>{
                let check=if interrupted&&tracked{Tools::VerifiedUntilStop}else{Tools::Required};
                let achievable=|n|self.craft_for(c,id,&recipe,n,started,Some(skill),check);
                let mut done=whole(batches);
                if done==0{return Ok(Value::Null);}
                let plan=match achievable(done){
                    Err(reason) if done>1&&crate::ledger::precondition(reason)=>{
                        let mut hi=done;
                        done=0;
                        while done+1<hi{
                            let mid=(done+hi)/2;
                            match achievable(mid){
                                Ok(_)=>done=mid,
                                Err(e) if crate::ledger::precondition(e)=>hi=mid,
                                Err(e)=>return Err(e)
                            }
                        }
                        if done==0{return Err(reason);}
                        achievable(done)?
                    }
                    result=>result?
                };
                let (name,record)=self.actors[id].body.practice(c,&recipe,done,self.minute)?;
                self.ledger.post(c,&plan.legs)?;
                self.metrics.craft_posted+=1;
                let maker=self.actors.get_mut(id).unwrap();
                maker.body.skills.insert(name,record);
                *maker.skill_day.get_mut()=None;
                facts=plan.facts;
                facts["asked"]=json!(batches);
            }
            Action::Wait|Action::Sleep|Action::Await=>{}
        }
        let observation=crate::phases::Phase::Observation.start();
        // 原版 observer.onPlaced / onAway 才写取用点和市场记忆。
        // 原地做完事仍观察货物，眼前的单在下一次感知时现读。
        if arrived{self.observe(c,id,true);}else{self.observe_goods(c,id,false);}
        drop(observation);
        if arrived{
            let _welcome=crate::phases::Phase::Welcome.start();
            self.welcome(c,id);
        }
        Ok(if receipt && facts.is_null(){json!({})}else{facts})
    }
}
