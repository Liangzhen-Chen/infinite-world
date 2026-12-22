use crate::{body::{curve,ratio,Body},data::{County,Direction,Source as Point},game::{Action,Activity,Game},ledger::{Leg,Lot,Source,Refusal,DENIED,INVALID,UNKNOWN},view::{Selection,SubjectiveView}};
use serde_json::{json,Value};

impl crate::data::Parameters {
    pub(crate) fn craft_minutes(&self,scale:i64,recipe:&crate::data::Recipe,skill:i64,batches:i64)->Result<i64,Refusal>{
        let k=curve(&self.mastery,skill);
        if k<=0||recipe.minutes<=0||batches<=0{return Err("why_too_long");}
        let duration=(recipe.minutes as i128*batches as i128).checked_mul(k as i128).ok_or("why_too_long")?;
        if duration>self.work_limit as i128*scale as i128{return Err("why_too_long");}
        Ok(((duration-1)/scale as i128+1) as i64)
    }
}

impl crate::data::Recipe {
    // 原件先验过且只有一种必需耗材时，缺料拒因才足以指明该买哪一种。
    pub(crate) fn repair_shortage<'a>(&self,c:&'a County,reason:Refusal)->Option<(&'a str,i64)>{
        if self.mend.is_none()||reason!="why_missing_input"{return None;}
        let (materials,targets)=self.inputs.split_last()?;
        if targets.is_empty()||targets.iter().flatten().any(|i|i.consumed){return None;}
        let [input]=materials.as_slice() else{return None};
        let [item]=input.items.as_slice() else{return None};
        if !input.consumed{return None;}
        Some((c.products.name(*c.products.physical.get(item)?),input.qty))
    }
}

impl County {
    pub fn direction(&self,p:&Value)->Option<Direction>{
        self.parameters.directions.get(p["paramsRX"]["direction"].as_str()?).copied()
    }

    pub(crate) fn wearable(&self,l:&Lot)->Option<&str>{
        let item=self.items.get(&l.resource)?;
        self.parameters.outfit["placement"].as_array()?.iter().find(|row|row["holder"]=="self"&&
            item.classes.iter().any(|k|row["whenClass"]==*k))?["holdingKind"].as_str()
    }

    pub fn can_stow(&self,dir:Direction,l:&Lot,id:&str,site:&str,authorized:bool)->bool{
        if dir==Direction::Put{return l.can_put(id,&self.parameters,&self.products);}
        if !l.spendable||!self.items.contains_key(&l.resource){return false;}
        if dir==Direction::Pick{
            return l.place.as_deref()==Some(site)&&authorized;
        }
        if l.place.is_some()||l.owner!=id{return false;}
        let carry=self.parameters.stow["carryKind"].as_str();
        let simple=l.instance.is_none()||l.holding.as_deref()==carry;
        match dir{
            Direction::Put=>unreachable!(),
            Direction::Wear=>simple&&l.instance.is_some()&&self.wearable(l).is_some(),
            Direction::Doff=>l.instance.is_some()&&l.holding.is_some()&&l.holding.as_deref()==self.wearable(l),
            Direction::Takeout=>l.instance.is_some()&&self.parameters.outfit["placement"].as_array().unwrap().iter()
                .any(|row|row["holder"]=="worn_container"&&row["holdingKind"].as_str()==l.holding.as_deref()),
            Direction::Pick=>false
        }
    }
}

impl Lot {
    pub(crate) fn can_put(&self,id:&str,p:&crate::data::Parameters,products:&crate::index::Products)->bool{
        self.spendable&&self.place.is_none()&&self.good.is_some_and(|g|!products.vessel[g.0])&&self.owner==id&&
            (self.instance.is_none()||self.holding.as_deref()==p.stow["carryKind"].as_str())
    }
    // 归户给家人吃用的散货才通知同户。放回工具、容器不改变食物候选。
    pub(crate) fn for_home(&self,id:&str,body:&Body,items:&crate::body::Table<crate::data::Item>,products:&crate::index::Products)->bool{
        if !self.loose||self.place.is_some()||self.owner!=id{return false;}
        if let (Some(g),Some(food))=(self.good,products.nourishing.get(&body.species)){
            return !products.vessel[g.0]&&!products.medium[g.0]&&food[g.0];
        }
        !products.needs_vessel(&self.resource)&&items.get(&self.resource)
            .is_some_and(|it|!it.medium&&it.supply[&body.species].values().any(|&n|n>0))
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
    tools:Vec<(String,String,i64)>,
    pub facts:Value,
}

impl Craft {
    pub(crate) fn repair_target<'a>(&self,g:&'a Game)->Option<(&'a str,&'a str)>{
        let [(owner,key,_)]=self.tools.as_slice() else{return None};
        let lot=g.ledger().goods().get(owner)?.get(key)?;
        Some((&lot.owner,lot.instance.as_deref()?))
    }
}

#[derive(Clone,Copy)]
enum Tools<'a> { Required, VerifiedUntilStop, Repair(&'a (String,String)) }

impl Game {
    // 与 planStow 的 pick 核对相同。开工按请求量，到期按此刻能实际交出的量重查。
    pub(crate) fn pickup_room(&self,c:&County,id:&str,lot:&Lot,qty:i128)->Result<(),Refusal>{
        if c.products.needs_vessel(&lot.resource)&&self.ledger().room(c,id,&lot.resource,None)?<qty{
            return Err("why_no_container");
        }
        Ok(())
    }

    pub(crate) fn recipients(&self,id:&str)->Vec<String>{
        let b=&self.actors()[id].body;
        let mut list=vec![id.to_owned()];
        for group in [&b.household,&b.grants]{
            let mut sorted=group.clone();
            sorted.sort();
            for owner in sorted{
                if !list.contains(&owner)&&self.can_receive(id,Direction::Put,Some(&owner)){list.push(owner);}
            }
        }
        if list.len()==1{list.clear();}
        list
    }

    pub(crate) fn can_receive(&self,id:&str,direction:Direction,to:Option<&str>)->bool{
        let Some(target)=to else{return true};
        // 与 standingWith 一样，允许同户在世个人和授权方；能捡无主物不等于能交给无主账户。
        direction==Direction::Put&&!self.abandoned.contains(target)
            &&!self.actors().find(target).is_some_and(|a|a.lost)&&self.may_take(id,target)
    }

    pub(crate) fn prepare_stow(&self,c:&County,id:&str,action:&Action)->Result<(),Refusal>{
        let Action::Stow{direction,owner,key,qty,to}=action else{return Ok(())};
        if !self.can_receive(id,*direction,to.as_deref()){return Err("why_not_yours");}
        let lot=self.ledger().goods().get(owner).and_then(|m|m.get(key)).ok_or("why_not_enough")?;
        if *qty<=0||lot.qty<i128::from(*qty){return Err("why_not_enough");}
        if !c.can_stow(*direction,lot,id,self.actors()[id].site(),self.may_take(id,owner)){return Err("why_not_within_reach");}
        if *direction==Direction::Pick{self.pickup_room(c,id,lot,i128::from(*qty))?;}
        Ok(())
    }

    // 通用动作允许行使授权、取同户放下的货或无主物。居民自己安排吃饭和备料只看本人以及在家能动的家户库存。
    pub fn may_take(&self,id:&str,owner:&str)->bool{
        if id==owner||self.abandoned.contains(owner){return true;}
        let body=&self.actors()[id].body;
        if body.grants.iter().chain(&body.household).any(|h|h==owner){return true;}
        self.actors().find(owner).is_some_and(|a|a.lost||a.shares_household(&self.actors()[id]))
    }

    pub fn limit(&self,c:&County,id:&str,point:&Point)->Result<i128,Refusal>{
        let max=self.ledger().reserves()[&point.unit][&point.stock];
        self.limit_at(c,id,point,max,||{
            let a=&self.actors()[id];
            let motion=if a.settled==self.minute{a.motion(c,&a.body)}else{a.motion(c,&a.body_at(c,self.minute))};
            (motion,self.ledger().mass(c,id))
        })
    }

    // 同一份只读感知已经取得当下余量和能力，开工、结算仍各自重新读取。
    pub(crate) fn limit_at(&self,c:&County,id:&str,point:&Point,max:i128,
        load:impl FnOnce()->(crate::motion::Motion,i128))->Result<i128,Refusal>{
        if max<=0{return Err("why_source_dry");}
        let n=if point.vessel { self.ledger().room(c,id,&point.product,None)?.min(max) }
        else {
            let piece=c.items[&point.product].mass;
            if piece<=0 {return Err(UNKNOWN);}
            let (motion,mass)=load();
            motion.unslowed(&c.parameters.speed,c.scale,mass,piece,max)
        };
        if n<=0 {return Err(if point.vessel{"why_no_container"}else{"why_too_heavy"});}
        Ok(n)
    }

    pub fn harvest(&self,c:&County,id:&str,point:&str,stock:&str,method:&str,minutes:i64)->Result<Leg,Refusal>{
        self.work_yield(c,id,point,stock,method,minutes,None)
    }

    // 只有已开工的整件劳动可落地。开工和菜单仍按当前随身余量，上限由开工时封存的件数决定。
    fn work_yield(&self,c:&County,id:&str,point:&str,stock:&str,method:&str,minutes:i64,done:Option<i64>)->Result<Leg,Refusal>{
        let a=&self.actors()[id];
        if !(1..=c.parameters.work_limit).contains(&minutes){return Err("why_outing_too_long");}
        if !c.places[a.site()].points.iter().any(|p|p==point){return Err("why_not_same_place");}
        let row=c.sources.get(point).and_then(|ss|ss.iter().find(|s|s.stock==stock)).ok_or("why_cannot_draw")?;
        let method=c.parameters.methods.get(method).filter(|m|m.kinds.contains(&row.kind)).ok_or("why_method_unfit")?;
        let mass=c.items[&row.product].mass;
        if mass<=0{return Err(UNKNOWN);}
        let room=self.limit(c,id,row);
        let effort=minutes as i128*method.rate as i128/mass as i128;
        let (qty,place)=if let Some(n)=done.filter(|_|!row.vessel){
            let capacity=match room{Ok(n)=>n,Err("why_too_heavy")=>0,Err(e)=>return Err(e)};
            let made=effort.min(n.into()).min(self.ledger().reserves()[&row.unit][stock]);
            (made,(capacity<made).then(||a.site().clone()))
        }else{(room?.min(effort).min(done.map_or(effort,i128::from)),None)};
        if qty<=0{return Err("why_effort_too_small");}
        Ok(Leg{from:Source::Field(row.unit.clone(),stock.into()),resource:row.product.clone(),qty,to:Some((id.into(),place))})
    }

    // 开工、持续检查、到期共用替代品选择和扣料次序。持续检查只预核用料和工具。
    pub(crate) fn craft_inputs(&self,c:&County,id:&str,recipe:&crate::data::Recipe,batches:i64)->Result<Vec<Leg>,Refusal>{
        let target=self.actors()[id].activity().as_ref().and_then(|a|a.mend_instance.as_ref());
        self.inputs_for(c,id,recipe,batches,target.map_or(Tools::Required,Tools::Repair),&mut Vec::new())
    }

    fn inputs_for(&self,c:&County,id:&str,recipe:&crate::data::Recipe,batches:i64,check:Tools,used:&mut Vec<(String,String,i64)>)->Result<Vec<Leg>,Refusal>{
        let actor=&self.actors()[id];
        let mut legs=Vec::new();
        if matches!(check,Tools::Repair(_))&&recipe.mend.is_none(){return Err("why_durable");}
        if recipe.mend.is_some()&&batches!=1{return Err("why_too_long");}
        let mut pool=self.ledger().reachable(id,&actor.body,actor.site(),actor.home.as_deref());
        pool.sort_by(|(k,a),(l,b)|(&a.owner,k).cmp(&(&b.owner,l)));
        let tools=&c.places[actor.site()].tools;
        let mut rest:Vec<i128>=pool.iter().map(|(_,l)|l.qty).collect();
        for group in &recipe.inputs{
            // 只结算停手前做完的整批。工具不消耗，材料仍按当前余量逐笔扣除。
            let released=recipe.mend.is_none()&&matches!(check,Tools::VerifiedUntilStop)&&!group.is_empty()&&group.iter().all(|o|!o.consumed);
            let mut found=false;
            'option: for option in group {
                let consume=option.consumed;
                let qty=option.qty as i128 * if consume {batches as i128} else {1};
                for it in &option.items {
                    if !consume&&recipe.mend.is_some(){
                        if let Some(&(key,l))=pool.iter().find(|(_,l)|l.spendable&&l.instance.is_some()&&
                            !matches!(check,Tools::Repair((owner,instance)) if &l.owner!=owner||l.instance.as_ref()!=Some(instance))&&
                            c.items.get(&l.resource).is_some_and(|r|it==&r.item)&&l.wear.is_some_and(|(left,_)|
                            c.usage.rules.get(&l.resource).is_some_and(|r|left<=r.threshold))){
                            used.push((l.owner.clone(),key.clone(),1));
                            found=true;
                            break 'option;
                        }
                        continue;
                    }
                    if !consume && qty==1 && tools.contains(it){found=true;break 'option;}
                    let matches=|i:usize|c.items.get(&pool[i].1.resource).is_some_and(|r|it==&r.item);
                    if (0..pool.len()).filter(|i|matches(*i)).map(|i|if consume{rest[i]}else{pool[i].1.qty}).sum::<i128>()<qty {continue;}
                    if !consume{
                        let mut need=qty;
                        for i in (0..pool.len()).filter(|i|matches(*i)){
                            let (key,l)=pool[i];
                            if l.instance.is_some()&&c.usage.rules.get(&l.resource).is_some_and(|r|!r.days&&r.into.is_empty())
                                &&!used.iter().any(|(o,k,_)|*o==l.owner&&k==key){
                                used.push((l.owner.clone(),key.clone(),batches));
                            }
                            need-=l.qty;
                            if need<=0{break;}
                        }
                    }else{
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
            if !found&&recipe.mend.is_some()&&group.iter().all(|o|!o.consumed){return Err("why_durable");}
            if !found&&!released&&group.iter().any(|o|o.consumed&&o.items.iter().any(|k|c.products.physical.get(k).is_some_and(|g|c.products.fuel[g.0]))){
                return Err("why_missing_fuel");
            }
            if !found&&!released{return Err(if group.first().is_some_and(|x|x.consumed){"why_missing_input"}else{"why_missing_tool"});}
        }
        Ok(legs)
    }

    pub fn craft_plan(&self,c:&County,id:&str,name:&str,batches:i64,start:i64,locked:Option<i64>)->Result<Craft,Refusal>{
        self.craft_for(c,id,name,batches,start,locked,Tools::Required)
    }

    fn craft_for(&self,c:&County,id:&str,name:&str,batches:i64,start:i64,locked:Option<i64>,check:Tools)->Result<Craft,Refusal>{
        let actor=&self.actors()[id];
        let recipe=c.recipes.get(name).ok_or(DENIED)?;
        let skill=locked.or_else(||actor.score(c,&recipe.skill,start).1).ok_or("E-ACT-CAPACITY")?;
        let scaled=skill;
        let minutes=c.parameters.craft_minutes(c.scale,recipe,skill,batches)?;
        let mut tools=Vec::new();
        let mut legs=self.inputs_for(c,id,recipe,batches,check,&mut tools)?;
        let failure=curve(&c.parameters.failure,scaled-recipe.minimum);
        let failed=(0..batches).filter(|i|{
            let (u,range)=c.draw("craft",&format!("{id}|{name}"),start+i,"craft_batch");
            (u*c.scale as u128/range) < failure as u128
        }).count() as i64;
        let loss=curve(&c.parameters.spill,scaled);
        let mut produce=|name:&str,qty:i64,ground:bool|{
            if qty>0{legs.push(Leg{from:Source::Craft,resource:name.into(),qty:qty.into(),
                to:Some((id.into(),ground.then(||actor.site().clone())))});}
        };
        for out in &recipe.outputs {
            let made=out.qty*(batches-failed);
            let spilled=ratio(made,loss,c.scale);
            produce(&out.resource,made-spilled,false);
            produce(&out.resource,spilled,true);
            if let Some((residue,n))=&out.broken{produce(residue,out.qty*failed*n,true);}
        }
        Ok(Craft{skill,failure,minutes,legs,tools,facts:json!({"batches":batches,"asked":batches,"failed":failed})})
    }

    pub(crate) fn directly_available(&self,c:&County,id:&str,unit:&str,stock:&str,resource:&str)->bool{
        c.geo.nearby[self.actors()[id].location().0].iter().any(|&tap|{
            let row=c.geo.source(tap).1;
            row.facility&&row.unit==unit&&row.stock==stock&&row.product==resource
        })
    }

    pub fn prepare(&self,c:&County,id:&str,primitive:&Value,selection:&Selection)->Result<(Action,i64),Refusal>{
        let actor=&self.actors()[id];
        if crate::motion::Phase::Menu(primitive["op"].as_str().ok_or(DENIED)?).refusal(actor.incapacity(c)).is_some(){return Err("E-ACT-CAPACITY");}
        let v=self.perceive(c,id);
        let t=&selection.targets;
        let n=&selection.numbers;
        match primitive["op"].as_str().ok_or(UNKNOWN)? {
            "time"=>Ok((Action::Wait,n["minutes"])),
            "await" if actor.reshape.is_some()=>Ok((Action::Await,c.day-self.minute%c.day)),
            "sleep"=>Ok((Action::Sleep,v.body.sleep(c.day).ok_or("why_not_tired")?)),
            "walk"=>{
                let place=&t["place"];
                let (minutes,landing)=c.walk(actor.site(),actor.pos(),place,self.minute,v.speed)?;
                Ok((Action::Walk{place:place.clone(),landing},minutes.max(1)))
            }
            "take"=>{
                let leg=self.harvest(c,id,&t["point"],&t["stock"],&t["method"],n["minutes"])?;
                Ok((Action::Work{point:t["point"].clone(),stock:t["stock"].clone(),method:t["method"].clone(),asked:leg.qty as i64},n["minutes"]))
            }
            "ingest"|"ingest.stock"=>{
                let (from,resource,have)=if let Some((holder,key))=&selection.lot{
                    let lot=&self.ledger().goods()[holder][key];
                    if !self.may_take(id,holder){return Err("why_not_yours");}
                    (Source::Lot(holder.clone(),key.clone()),lot.resource.clone(),lot.qty)
                }else{
                    let source=v.here.iter().find(|s|s.row.facility&&s.point==t["point"]&&s.row.stock==t["stock"]).ok_or("why_cannot_draw")?;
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
                let action=Action::Stow{direction,owner:owner.clone(),key:key.clone(),qty,to:t.get("to").cloned()};
                self.prepare_stow(c,id,&action)?;
                Ok((action,c.parameters.stow_minutes))
            }
            _=>Err(DENIED)
        }
    }

    pub(crate) fn finish_activity(&mut self,c:&County,id:&str,pending:crate::game::Settlement,interrupted:bool)->Result<Value,Refusal>{
        let Activity{started,due,action,extra,precise,audience,obligation,mend_instance}=pending.into_activity();
        let elapsed=self.minute.min(due)-started;
        if elapsed<=0 && !(precise.is_some()&&started==due&&!interrupted){return Ok(Value::Null);}
        let whole=|qty:i64|((qty as i128*elapsed as i128)/(due-started) as i128) as i64;
        use crate::game::{Event,Use};
        let receipt=self.seats.contains(id);
        let arrived=matches!(action,Action::Walk{..});
        let mut facts=Value::Null;
        match action {
            Action::Walk{place,landing}=>{
                let _arrival=crate::phases::Phase::Arrival.start();
                let a=&self.actors()[id];
                let (place,landing)=if precise.is_some() {
                    if self.minute<due{return Ok(Value::Null);}
                    (place,landing)
                }else if interrupted{
                    let Some(p)=c.interrupted_walk(id,a.site(),a.pos(),&place,started,self.minute,due)? else{return Ok(Value::Null)};
                    p
                }else{
                    let cell=c.arrive(id,&place,self.minute)?;
                    (place,cell)
                };
                self.land(c,id,place,landing,precise);
            }
            Action::Work{point,stock,method,asked}=>{
                let done=whole(asked);
                if done<1{return Ok(Value::Null);}
                let leg=self.work_yield(c,id,&point,&stock,&method,due-started,Some(done))?;
                let made=leg.qty;
                let product=receipt.then(||leg.resource.clone());
                if let Some(key)=&obligation{
                    self.check_commission(c,key,id,&point,&stock,made)?;
                }
                let ground=if matches!(leg.to,Some((_,Some(_)))){made}else{0};
                let tool=self.ledger().held(id).find(|(_,l)|l.place.is_none()&&l.instance.is_some()&&l.spendable&&
                    l.holding.as_deref()==c.parameters.stow["carryKind"].as_str()&&
                    c.usage.rules.get(&l.resource).is_some_and(|r|r.methods.contains(&method)))
                    .map(|(key,_)|(id.to_owned(),key.clone(),1));
                let (spill,broken)=if let Some(tool)=tool.filter(|_|!c.products.needs_vessel(&leg.resource)){
                    self.use_pieces(c,id,vec![leg],&[tool])?;
                    self.metrics.used_tools+=1;
                    (0,0)
                }else{self.write_take(c,id,leg)?};
                if let Some(key)=obligation{self.record_draw(key,made as i64);}
                if receipt{
                    let item=product.unwrap();
                    for (kind,n) in [(Use::Gather,made-ground-spill),(Use::Ground,ground),(Use::Spill,spill)]{
                        if n>0{self.remember(c,id,Event::Goods(kind,item.clone(),n));}
                    }
                    facts=json!({"qty":made-ground-spill,"asked":asked});
                    if ground>0{facts["ground"]=json!(ground);}
                    if broken>0{
                        facts["broken"]=json!(broken);
                        facts["spill"]=json!(spill);
                    }
                }
                self.metrics.take_posted+=1;
            }
            Action::Ingest{from,resource,qty}=>{
                let available=match &from {
                    Source::Field(unit,stock)=>{
                        let balance=self.ledger().reserves()[unit][stock];
                        if !self.directly_available(c,id,unit,stock,&resource){return Err("why_not_same_place");}
                        balance
                    }
                    Source::Lot(owner,key)=>{
                        let l=self.ledger().goods().get(owner).and_then(|r|r.get(key)).ok_or("why_not_enough")?;
                        if !self.may_take(id,owner){return Err("why_not_yours");}
                        if l.place.as_ref().map_or(owner!=id,|p|p!=self.actors()[id].site()){return Err("why_not_same_place");}
                        l.qty
                    }
                    _=>return Err(INVALID)
                };
                let n=available.min(whole(qty) as i128) as i64;
                #[cfg(test)]
                if n!=qty&&!interrupted{eprintln!("PARTIAL {} {id} {resource} actual={n} asked={qty} {}",self.minute,json!(from));}
                if interrupted&&n==0{return Ok(Value::Null);}
                self.actors()[id].body.intake(c,&resource,n,self.minute)?;
                self.post(c,&[Leg{from,resource:resource.clone(),qty:n as i128,to:None}])?;
                if self.metrics.focus.contains(id){
                    eprintln!("MEAL {}",json!([self.minute,id,resource,n,qty]));
                }
                self.consume(c,id,&resource,n);
                if self.metrics.flow&&self.has_assignment(id){
                    eprintln!("ASSIGNMENT-MEAL {}",json!([self.minute,id,self.actors()[id].site(),resource,n,started]));
                }
                if receipt{
                    self.remember(c,id,Event::Goods(Use::Ingest,resource,n.into()));
                    facts=json!({"qty":n,"asked":qty});
                }
            }
            Action::Stow{direction,owner,key,qty:asked,to}=>{
                let _storage=crate::phases::Phase::Storage.start();
                if interrupted{return Ok(Value::Null);}
                let a=&self.actors()[id];
                let lot=self.ledger().goods().get(&owner).and_then(|r|r.get(&key)).ok_or("why_not_enough")?;
                if !c.can_stow(direction,lot,id,a.site(),self.may_take(id,&owner)){return Err("why_not_within_reach");}
                let qty=lot.qty.min(asked.into());
                if direction==Direction::Pick{self.pickup_room(c,id,lot,qty)?;}
                let individual=lot.instance.is_some();
                let item=receipt.then(||lot.resource.clone());
                let carry=c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?;
                let held=match direction{
                    Direction::Put|Direction::Pick=>{
                        let put=direction==Direction::Put;
                        let target=to.as_deref().unwrap_or(id);
                        if !self.can_receive(id,direction,to.as_deref()){return Err("why_not_yours");}
                        let dest=(target.into(),put.then(||a.site().clone()));
                        let mut legs=Vec::new();
                        let mut containers=Vec::new();
                        if lot.good.is_none_or(|g|c.products.container[g.0]){containers.push((key.as_str(),qty));}
                        let mut instances=vec![];
                        for (other,n) in &extra{
                            let l=self.ledger().goods()[id].get(other).ok_or("why_not_enough")?;
                            if !put||!c.can_stow(direction,l,id,a.site(),true){return Err(DENIED);}
                            let count=l.qty.min(*n as i128);
                            if l.good.is_some_and(|g|c.products.container[g.0]){
                                containers.push((other.as_str(),count));
                            }
                            legs.push(Leg{from:Source::Lot(id.into(),other.clone()),resource:l.resource.clone(),qty:count,to:None});
                            if l.instance.is_some(){instances.push(other);}
                        }
                        if !containers.is_empty(){
                            let mut contents=self.ledger().contents_batch(c,&owner,&containers)?;
                            contents.append(&mut legs);
                            legs=contents;
                        }
                        legs.push(Leg{from:Source::Lot(owner,key.clone()),resource:lot.resource.clone(),qty,to:None});
                        for leg in &mut legs{leg.to=Some(dest.clone());}
                        self.post(c,&legs)?;
                        #[cfg(test)]
                        if let Some(leg)=legs.last(){self.metrics.moves.push((id.into(),leg.resource.clone(),leg.qty,put,self.minute));}
                        for k in instances{self.set_holding(c,id,target,k,None)?;}
                        (!put).then(||carry.to_owned())
                    }
                    Direction::Wear=>Some(c.wearable(lot).ok_or(DENIED)?.to_owned()),
                    Direction::Doff|Direction::Takeout=>Some(carry.to_owned()),
                };
                if individual{self.set_holding(c,id,to.as_deref().unwrap_or(id),&key,held)?;}
                if let Some(house)=to.as_deref().filter(|&h|h!=id){
                    self.handed(c,id,house,&audience);
                }
                if let Some(item)=item{
                    let kind=match direction{Direction::Put=>Use::Put,Direction::Pick=>Use::Pick,Direction::Wear=>Use::WearClothes,
                        Direction::Doff=>Use::Doff,Direction::Takeout=>Use::Takeout};
                    self.remember(c,id,Event::Goods(kind,item,qty));
                    facts=json!({"qty":qty as i64,"asked":asked});
                }
            }
            Action::Craft{recipe,batches,skill}=>{
                let check=if let Some(pair)=&mend_instance{Tools::Repair(pair)}
                    else if interrupted{Tools::VerifiedUntilStop}else{Tools::Required};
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
                let (name,record)=self.actors()[id].body.practice(c,&recipe,done,self.minute)?;
                #[cfg(test)]
                let inputs=plan.legs.iter().filter(|l|l.to.is_none()).map(|l|(recipe.clone(),l.resource.clone(),l.qty)).collect::<Vec<_>>();
                let fuel:Vec<_>=plan.legs.iter().filter(|l|l.to.is_none()&&c.usage.home.fuels.contains_key(&l.resource))
                    .map(|l|(l.resource.clone(),l.qty)).collect();
                let output=receipt.then(||plan.legs.iter().filter(|l|matches!(l.from,Source::Craft))
                    .map(|l|(l.resource.clone(),l.qty,l.to.as_ref().is_some_and(|(_,p)|p.is_some()))).collect::<Vec<_>>());
                if let Some(restore)=c.recipes[&recipe].mend{
                    let [piece]=plan.tools.as_slice() else{return Err(UNKNOWN)};
                    if plan.facts["failed"]==0{self.mend(c,id,&plan.legs,piece,restore)?;}
                    else{self.post(c,&plan.legs)?;}
                }else{self.use_pieces(c,id,plan.legs,&plan.tools)?;}
                for (resource,n) in fuel{self.notice(c,id,"notice_firing",&resource,n);}
                if let Some(output)=output{
                    for (item,n,ground) in output{
                        self.remember(c,id,Event::Goods(if ground{Use::Ground}else{Use::Craft},item,n));
                    }
                    if plan.facts["failed"]!=0{self.remember(c,id,Event::Failed(recipe));}
                }
                self.metrics.used_tools+=plan.tools.len() as u64;
                #[cfg(test)]
                self.metrics.transformed.extend(inputs);
                self.metrics.craft_posted+=1;
                self.record_practice(id,name,record);
                facts=plan.facts;
                facts["asked"]=json!(batches);
            }
            Action::Sleep=>{
                self.warm_rest(c,id,started,elapsed)?;
                if receipt&&interrupted{self.remember(c,id,Event::Awaken(elapsed));}
            }
            Action::Wait=>if receipt{self.remember(c,id,Event::Wait{elapsed,interrupted});},
            Action::Await=>{}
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

#[cfg(test)]
#[test]
fn visible_household_repairs_do_not_double_book_a_piece(){
    use crate::day0::Day0;
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let row=&day.initial.opening[0];
    let town=row["slots"]["place"][0].as_str().unwrap();
    let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
    let mut g=Game::new(&c);
    let action=json!({"payload":"act","act":row["act"],"slots":{"place":0,"species":0,"origin":0,"lodge":lodge}});
    assert_eq!(g.act(&c,&day.initial.opening,&action)["result"],"ok");
    let mut active=std::collections::BTreeMap::<String,(String,String,String,i64)>::new();
    let mut clashes=vec![];
    for _ in 0..c.day{
        let now=g.minute;
        for id in c.residents.keys(){
            let a=&g.actors()[id];
            let Some(x)=a.activity().as_ref().filter(|x|x.started==now) else{continue};
            let Action::Craft{recipe,..}=&x.action else{continue};
            if c.recipes[recipe].mend.is_none(){continue;}
            let (owner,instance)=x.mend_instance.clone().unwrap();
            let (key,lot)=g.ledger().held(&owner).find(|(_,l)|l.instance.as_ref()==Some(&instance)).unwrap();
            println!("START {now} {id} site={} home={:?} owner={owner} piece={instance} wear={:?} due={} recipe={recipe}",a.site(),a.home,lot.wear,x.due);
            if let Some((other,_,_,_))=active.values().find(|(_,_,k,_)|k==key){
                println!("SHARED {now} {other} {id} same_site={} household={} visible={}",
                    g.actors()[other].site()==a.site(),a.body.household.contains(&owner),
                    g.perceive(&c,id).lots.iter().any(|(k,l)|*k==key&&l.instance.as_ref()==Some(&instance)));
                clashes.push((now,instance));
            }
            active.insert(id.clone(),(id.clone(),owner.clone(),key.clone(),x.due));
        }
        assert_eq!(g.step(&c,1)["result"],"ok");
        active.retain(|id,(_,owner,key,due)|{
            if *due>g.minute{return true;}
            let after=g.ledger().goods().get(owner).and_then(|m|m.get(key)).map(|l|(&l.instance,l.wear));
            println!("END {} {id} after={after:?} event={:?}",g.minute,g.events.iter().find(|e|e["actor"]==id.as_str()));
            false
        });
    }
    assert!(clashes.is_empty(),"{clashes:?}");
}
