use crate::{body::Table,data::County,game::Game,ledger::DENIED,view::{Menu,SubjectiveView}};
use serde_json::{json,Value};
use std::collections::BTreeSet;

// 作坊的工具只决定灰项的说明。真实开工条件和可用配方仍完全由 craft_plan 决定。
#[derive(Default)]
struct CraftReasons {
    first:Option<crate::ledger::Refusal>,
    local:Option<crate::ledger::Refusal>,
    fuel:bool,
}

impl CraftReasons {
    fn record(&mut self,r:&crate::data::Recipe,tools:&[String],reason:crate::ledger::Refusal){
        self.first.get_or_insert(reason);
        self.fuel|=reason=="why_missing_fuel";
        if self.fuel||self.local.is_some()||r.mend.is_some()||tools.is_empty(){return;}
        let mut station=false;
        for group in &r.inputs{
            if group.iter().any(|o|o.consumed){continue;}
            if !group.iter().any(|o|o.qty==1&&o.items.iter().any(|it|tools.contains(it))){return;}
            station=true;
        }
        if station{self.local=Some(reason);}
    }

    fn reason(&self)->Option<crate::ledger::Refusal>{
        if self.fuel{Some("why_missing_fuel")}else{self.local.or(self.first)}
    }
}

#[cfg(test)]
#[test]
fn craft_reason_prefers_present_station_then_falls_back_without_one(){
    use crate::data::{Ingredient,Recipe};
    let recipe=|tool:&str|Recipe{mend:None,outputs:vec![],skill:String::new(),minimum:0,minutes:1,
        inputs:vec![vec![Ingredient{items:vec![tool.into()],qty:1,consumed:false}]]};
    let tools=["here".to_owned()];
    let mut why=CraftReasons::default();
    why.record(&recipe("elsewhere"),&tools,"why_missing_tool");
    assert_eq!(why.reason(),Some("why_missing_tool"));
    why.record(&recipe("here"),&tools,"why_missing_input");
    assert_eq!(why.reason(),Some("why_missing_input"));
    why.record(&recipe("here"),&tools,"why_too_long");
    assert_eq!(why.reason(),Some("why_missing_input"));
    why.record(&recipe("elsewhere"),&tools,"why_missing_fuel");
    assert_eq!(why.reason(),Some("why_missing_fuel"));
    let mut away=CraftReasons::default();
    away.record(&recipe("here"),&[],"why_missing_tool");
    away.record(&recipe("elsewhere"),&[],"why_missing_input");
    assert_eq!(away.reason(),Some("why_missing_tool"));
}

#[cfg(test)]
#[test]
fn mend_shortage_is_visible_but_not_selectable(){
    use std::path::Path;
    let mut d=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let act=c.actions.keys().find(|key|c.primitive(key).is_some_and(|p|p["op"]=="craft")).unwrap();
    let (id,name,material)=c.residents.keys().find_map(|id|g.ledger().held(id).find_map(|(_,lot)|{
        let service=c.usage.rules.get(&lot.resource)?;
        let name=service.mend.as_ref()?;
        if lot.wear?.0>service.threshold{return None;}
        let rule=&c.recipes[name];
        let input=rule.inputs.iter().flatten().find(|i|i.consumed)?;
        let material=c.products.name(c.products.physical[&input.items[0]]);
        (g.known_count(&c,id,material)==0).then_some((id,name,material))
    })).unwrap();
    assert_eq!(g.craft_plan(&c,id,name,1,g.minute,None).err(),Some("why_missing_input"));
    let menu=g.menu(&c,&[],Some(id));
    assert!(menu.unavailable.iter().any(|r|r["act"]==*act&&r["slots"]["recipe"]==*name&&
        r["slots"]["goods"]==material&&r["facts"]["reason"]=="why_missing_input"));
    assert!(menu.choose(act,&json!({"targets":{"recipe":name},"numbers":{"batches":1}})).is_err());
    for (key,_) in c.recipes.iter().filter(|(_,r)|r.mend.is_some()){
        let can=g.craft_plan(&c,id,key,1,g.minute,None).is_ok();
        assert_eq!(can,menu.choose(act,&json!({"targets":{"recipe":key},"numbers":{"batches":1}})).is_ok());
    }
}

impl Game {
    pub fn menu(&self,c:&County,opening:&[Value],subject:Option<&str>)->Menu {
        let mut menu=Menu{optional:Table::new(),causes:Table::new(),blocked_targets:Table::new(),rows:vec![],unavailable:vec![],keys:Table::new()};
        let Some(id)=subject else {menu.rows=opening.to_vec();return menu};
        let actor=&self.actors()[id];
        let blocked=actor.incapacity(c);
        if let Some((place,_,_))=actor.on_road() {
            for (key,rule) in &c.actions {
                if c.primitive(key).is_some_and(|p|p["op"]=="walk") {
                    if let Some(reason)=blocked{
                        menu.causes.insert(key.clone(),"E-ACT-CAPACITY");
                        menu.unavailable.push(json!({"act":key,"actionId":key,"group":rule["menu"]["group"],
                            "op":"walk","slots":{},"code":"E-ACT-CAPACITY","facts":{"reason":reason}}));
                        continue;
                    }
                    menu.rows.push(json!({"act":key,"actionId":key,"op":"walk","group":rule["menu"]["group"],
                        "slots":{"place":[place]},"numbers":{}}));
                }
            }
            return menu;
        }
        let mut v=self.perceive(c,id);
        let sources=self.commission_sources(c,&v);
        let carried:std::collections::BTreeMap<_,_>=self.ledger().held(id).filter(|(_,l)|l.place.is_none()&&c.items.contains_key(&l.resource))
            .enumerate().map(|(i,(key,_))|(key,i)).collect();
        // 本人已看到的条款明示了作业与交付地点，不能据此获知远处库存。
        let mut disclosed=BTreeSet::new();
        for row in self.known_agreements(id){
            for place in std::iter::once(&row.place).chain(&row.deliver.source){
                if let Some(&site)=c.geo.by_name.get(place){v.known.push(site);disclosed.insert(site);}
            }
        }
        if !disclosed.is_empty(){v.known.sort();v.known.dedup();}
        for (key,lot) in self.ledger().ground_at(v.site){
            let owner=&lot.owner;
            if owner==id||actor.home.as_deref()==Some(v.site)&&v.body.household.contains(owner){continue;}
            if lot.spendable&&self.may_take(id,owner){v.lots.push((key,lot));}
        }
        let mut rows:Vec<_>=c.actions.iter().collect();
        rows.sort_by_key(|(_,r)|(r["menu"]["group"].as_str().unwrap_or_default(),r["menu"]["order"].as_i64()));
        for (action,rule) in rows {
            let Some(primitive)=c.primitive(action) else {continue};
            let op=primitive["op"].as_str().unwrap();
            if op=="create" || (op=="await")!=actor.lost || (actor.lost && actor.reshape.is_none()){continue;}
            if let Some(reason)=crate::motion::Phase::Menu(op).refusal(blocked){
                menu.causes.insert(action.clone(),"E-ACT-CAPACITY");
                menu.unavailable.push(json!({"act":action,"actionId":action,"group":rule["menu"]["group"],
                    "op":op,"slots":{},"code":"E-ACT-CAPACITY","facts":{"reason":reason}}));
                continue;
            }
            let mut r=json!({"act":action,"actionId":action,"op":op,"group":rule["menu"]["group"],"slots":{},"numbers":{}});
            if let Some(direction)=c.direction(primitive) {r["direction"]=json!(direction);}
            let mut deliveries=std::collections::BTreeMap::new();
            if op=="obligation.fulfill"{
                // 已截止的旧卡仍按当事人自己的约定簿给出准入拒因，不把历史约定重新挂上菜单。
                for agreement in self.personal_agreements(id){
                    if let Err(reason)=agreement.check_time(self.minute){
                        menu.blocked_targets.entry(action.clone()).or_default().insert(agreement.id.clone(),reason);
                    }
                }
                for agreement in self.known_agreements(id).filter(|a|a.status=="active"&&a.counterparty.as_deref()==Some(id)){
                    let reason=match self.delivery_ready(c,id,agreement){
                        Err(reason)=>reason,
                        Ok(())=>{
                            let lots:BTreeSet<_>=v.lots.iter().filter(|(k,l)|l.owner==id&&l.place.is_none()&&
                                self.delivery_lot(c,id,k,agreement).is_ok()).map(|(k,_)|k.as_str()).collect();
                            if !lots.is_empty(){deliveries.insert(agreement.id.as_str(),lots);continue;}
                            "why_delivery_goods"
                        }
                    };
                    menu.blocked_targets.entry(action.clone()).or_default().insert(agreement.id.clone(),reason);
                    menu.unavailable.push(json!({"act":action,"actionId":action,"group":rule["menu"]["group"],
                        "slots":{"id":agreement.id},"code":DENIED,"facts":{"reason":reason}}));
                }
            }
            let mut usable=true;
            let mut why=None;
            if rule["resumable"]==true {r["resumable"]=json!(true);}
            for (key,def) in rule["slots"].as_object().unwrap() {
                if def["kind"]=="number" {
                    let max=if def["max"].is_string(){c.parameters.max[rule["class"].as_str().unwrap()]}else{def["max"].as_i64().unwrap()};
                    let mut bounds=json!({"min":def["min"],"max":max,"unit":def["unit"]});
                    if def.get("of").is_some(){bounds["of"]=def["of"].clone();}
                    if def.get("default").is_some(){bounds["default"]=json!(def["default"].as_i64().unwrap_or(c.parameters.expiry));}
                    r["numbers"][key]=bounds;
                    continue;
                }
                if def["required"]==false{menu.optional.entry(action.clone()).or_default().insert(key.clone());}
                let list:Vec<String>=match key.as_str() {
                    _ if def["recordKind"]=="holder"=>self.recipients(id),
                    "place"=>v.known.iter().map(|&site|c.geo.name(site)).filter(|&place| {
                        let Some(p)=c.places.get(place) else{return false;};
                        let from=&c.places[v.site];
                        if p.town!=from.town && p.town.as_deref()!=Some(place)&&!disclosed.contains(&c.geo.by_name[place]){return false;}
                        c.walk(v.site,actor.pos(),place,self.minute,v.speed).is_ok()
                    }).map(|s|s.to_string()).collect(),
                    "id"|"obligation"=>self.known_agreements(id).filter(|r|match op{
                        "obligation.accept"=>r.status=="open"&&r.issuer!=id,
                        "obligation.cancel"=>r.status=="open"&&r.issuer==id,
                        "obligation.fulfill"=>deliveries.contains_key(r.id.as_str()),
                        "take"=>r.counterparty.as_deref()==Some(id)&&r.deliver.source.is_some()&&r.remaining>0,
                        _=>false,
                    }).map(|r|r.id.clone()).collect(),
                    "source"=>sources.keys().cloned().collect(),
                    "goods"=>{
                        let mut keys=Vec::new();
                        let mut goods=Vec::new();
                        let mut notes=Vec::new();
                        for (k,l) in &v.lots{
                            let Some(item)=c.items.get(&l.resource) else {continue};
                            let hand=l.place.is_none() && l.owner==id;
                            let ok=match op{
                                "ingest"=>!item.supply[&v.body.species].is_empty() && match v.portion(c,&l.resource,1){
                                    Ok(_)=>true, Err(e)=>{why=Some(e);false}
                                },
                                "stow"=>c.direction(primitive).is_some_and(|dir|c.can_stow(dir,l,id,v.site,self.may_take(id,&l.owner))),
                                "obligation.fulfill"=>hand&&deliveries.values().any(|lots|lots.contains(k.as_str())),
                                "obligation.post"|"offer.post"=>hand&&self.handover(c,id,k,1).is_ok(),
                                "offer.counter"=>hand&&self.handover(c,id,k,1).is_ok()&&v.offers.iter().any(|o|!o.mine&&o.answerable&&o.want==l.resource),
                                _=>false,
                            };
                            if ok {
                                goods.push(l.resource.clone());
                                keys.push((l.owner.clone(),(*k).clone()));
                                notes.push(json!({"qty":l.qty.to_string(),"durability":l.durability(c),"carried":hand,"carriedIndex":if hand{carried.get(*k)}else{None},
                                    "supplies":item.supply.get(&v.body.species).map(|s|s.keys().collect::<Vec<_>>()).unwrap_or_default()}));
                            }
                        }
                        menu.keys.insert(action.clone(),keys);
                        r["notes"]["goods"]=Value::Array(notes);
                        goods
                    }
                    "point"|"stock"|"method"=>{
                        let mut candidates=BTreeSet::new();
                        for source in &v.here{
                            let row=source.row;
                            // 以最近取用点的拒因为准，避免上级地块覆盖眼前设施。
                            if source.available==0 {why.get_or_insert("why_source_dry");continue;}
                            if op=="ingest.stock" {
                                if !row.facility{continue;}
                                if let Err(reason)=v.portion(c,&row.product,1){why.get_or_insert(reason);continue;}
                            }
                            if op=="take" {
                                if let Err(reason)=self.limit(c,id,row){why.get_or_insert(reason);continue;}
                            }
                            if key=="method" {
                                candidates.extend(c.parameters.methods.iter().filter(|(_,m)|m.kinds.contains(&row.kind)).map(|(id,_)|id.clone()));
                            } else {candidates.insert(if key=="point"{source.point.to_owned()}else{row.stock.clone()});}
                        }
                        candidates.into_iter().collect()
                    }
                    "recipe"=>{
                        let mut notes=Vec::new();
                        let mut choices=Vec::new();
                        let mut missing=Vec::new();
                        let mut reasons=CraftReasons::default();
                        for (name,recipe) in &c.recipes{
                            match self.craft_plan(c,id,name,1,self.minute,None){
                              Err(reason)=>{
                                if let Some((good,n))=recipe.repair_shortage(c,reason){
                                    missing.push(json!({"act":action,"actionId":action,"group":rule["menu"]["group"],
                                        "slots":{"recipe":name,"goods":good},"code":DENIED,"facts":{"reason":reason,"want":n}}));
                                }
                                reasons.record(recipe,&c.places[v.site].tools,reason);
                              }
                              Ok(plan)=>{
                                let (_,label)=c.learning.bands.iter().find(|(up,_)|*up>=plan.failure).expect("craft band");
                                notes.push(json!({"minutes":plan.minutes,"sure":label}));
                                choices.push(name.clone());
                              }
                            }
                        }
                        if choices.is_empty(){why=reasons.reason().or(why);}
                        // 只读缺料行不参与可执行槽位，也不能封掉同一动作下能做的配方。
                        if !missing.is_empty(){
                            if choices.is_empty()&&why!=Some("why_missing_fuel"){
                                menu.causes.insert(action.clone(),"why_missing_input");
                                why=None;
                            }
                            menu.unavailable.extend(missing);
                        }
                        r["notes"]["recipe"]=Value::Array(notes);
                        choices
                    },
                    "want"=>{
                        let mut notes=Vec::new();
                        let mut choices=Vec::new();
                        for (name,item) in &c.items{
                            if !item.trade{continue;}
                            let held=v.lots.iter().filter(|(_,l)|l.owner==id&&l.resource==*name).map(|(_,l)|l.qty).sum::<i128>()
                                +v.recalled.iter().flat_map(|(_,o)|&o.stored).filter(|l|l.resource==*name).map(|l|l.balance).sum::<i128>();
                            let pin=if held>0{Some("held")}else if v.offers.iter().any(|o|!o.mine&&o.give==*name){
                                Some("offered")
                            }else{None};
                            notes.push(json!({"qty":held.to_string(),"durability":null,"pin":pin}));
                            choices.push(name.clone());
                        }
                        r["notes"]["want"]=Value::Array(notes);
                        choices
                    },
                    "offer"=>v.offers.iter().filter(|o|match op {
                        "offer.cancel"=>o.mine,
                        "offer.renew"=>o.mine&&o.thread.is_none(),
                        "offer.accept"=>!o.mine&&!o.busy&&o.cannot.is_none(),
                        "offer.counter"=>!o.mine&&o.answerable&&v.lots.iter().any(|(k,l)|l.owner==id&&l.resource==o.want&&self.handover(c,id,k,1).is_ok()),
                        _=>false
                    }).map(|o|o.id.to_owned()).collect(),
                    _=>vec![],
                };
                if list.is_empty(){
                    if def["required"]==false{continue;}
                    usable=false;
                }
                if def["required"]==false&&key!="to"{
                    r["optional"][key]=json!(true);
                }
                r["slots"][key]=json!(list);
            }
            if op=="walk"&&v.speed<=0&&v.motion.load(&c.parameters.speed,c.scale,self.ledger().mass(c,id)).1<=0{
                usable=false;
                why=Some("why_overloaded");
            }
            if op=="sleep" && v.body.sleep(c.day).is_none() {usable=false;why=Some("why_not_tired");}
            if usable {
                for (name,slot) in rule["slots"].as_object().unwrap(){
                    if let Some(leg)=slot["ofLeg"].as_str(){
                        let by=slot["of"].as_str().unwrap();
                        let resources:Vec<_>=r["slots"][by].as_array().unwrap().iter().map(|which|{
                            v.offers.iter().find(|o|which==o.id).map(|o|if leg=="give"{o.give}else{o.want})
                        }).collect();
                        r["numbers"][name]["ofResources"]=json!(resources);
                    }
                }
                v.links(c,&mut r,op);
                if op=="obligation.fulfill"{
                    let allow=r["slots"]["id"].as_array().unwrap().iter().map(|which|{
                        menu.keys[action].iter().enumerate().filter_map(|(i,(_,k))|
                            deliveries[which.as_str().unwrap()].contains(k.as_str()).then_some(i)
                        ).collect::<Vec<_>>()
                    }).collect::<Vec<_>>();
                    r["cascade"]["goods"]=json!({"by":"id","allow":allow});
                }
                if op=="obligation.post"&&!sources.is_empty(){
                    let choices=r["slots"]["want"].as_array().unwrap();
                    let allow=sources.values().map(|goods|choices.iter().enumerate().filter_map(|(i,x)|
                        goods.iter().any(|k|x==k).then_some(i)).collect::<Vec<_>>()).collect::<Vec<_>>();
                    r["cascade"]["want"]=json!({"by":"source","allow":allow});
                }
                self.suggestions(c,&v,&menu,rule,&mut r);
                menu.rows.push(r);
            } else if let Some(reason)=why {
                menu.causes.insert(action.clone(),reason);
                let (code,facts)=if reason.starts_with("why_"){(DENIED,json!({"reason":reason}))}else{(reason,json!({}))};
                menu.unavailable.push(json!({"act":action,"actionId":action,"group":rule["menu"]["group"],
                    "op":op,"slots":{},"code":code,"facts":facts}));
            }
        }
        menu
    }

    fn suggestions(&self,c:&County,v:&SubjectiveView<'_>,menu:&Menu,rule:&Value,r:&mut Value){
        for (name,def) in rule["slots"].as_object().unwrap(){
            let Some(by)=def["suggest"]["from"].as_array() else{continue;};
            let a=by[0].as_str().unwrap();
            let b=by.get(1).and_then(Value::as_str);
            let bounds=&r["numbers"][name];
            let min=bounds["min"].as_i64().unwrap();
            let max=bounds["max"].as_i64().unwrap();
            let first=r["slots"][a].as_array().unwrap();
            let second=b.map(|key|r["slots"][key].as_array().unwrap());
            let mut needs:Vec<_>=v.body.needs.iter().enumerate().filter(|(_,n)|n.severity>0).collect();
            needs.sort_by_key(|(_,n)|std::cmp::Reverse(n.severity));
            let room=v.body.room(v.minute,&c.parameters.emptying);
            let serving=|resource:&str,stock:i128|{
                let item=c.items.get(resource)?;
                needs.iter().find_map(|(i,_)|v.body.serving(*i,item,stock,room).map(|s|s.0))
            };
            let cell=|i:usize,j:usize|->Option<i64>{
                let x=first[i].as_str()?;
                let y=second.and_then(|list|list[j].as_str());
                match def["suggest"]["kind"].as_str()?{
                    "serving"=>if let Some(stock)=y{
                        let source=v.here.iter().find(|s|s.row.facility&&s.point==x&&s.row.stock==stock)?;
                        serving(&source.row.product,source.available)
                    }else{
                        let (holder,key)=&menu.keys[r["act"].as_str()?][i];
                        let lot=&self.ledger().goods()[holder][key];
                        serving(&lot.resource,lot.qty)
                    },
                    "effort"=>v.here.iter().filter(|s|s.row.stock==x).find_map(|s|{
                        let method=y?;
                        let leg=self.harvest(c,v.id,s.point,x,method,max).ok()?;
                        let rate=c.parameters.methods[method].rate as i128;
                        Some(((leg.qty*c.items[&leg.resource].mass as i128+rate-1)/rate) as i64)
                    }),
                    _=>None
                }
            };
            let values:Vec<Vec<_>>=(0..first.len()).map(|i|(0..second.map_or(1,Vec::len))
                .map(|j|cell(i,j).map(|n|n.clamp(min,max))).collect()).collect();
            r["suggest"][name]=json!({"by":by,"values":values});
        }
    }
}

impl SubjectiveView<'_> {
    fn links(&self,c:&County,r:&mut Value,op:&str) {
        let mut bind=|name:&str,by:&str,f:&dyn Fn(&str,&str)->bool| {
            let a=r["slots"][by].as_array().unwrap();
            let b=r["slots"][name].as_array().unwrap();
            let allow:Vec<Vec<usize>>=a.iter().map(|key|b.iter().enumerate().filter_map(|(i,value)|
                f(key.as_str().unwrap(),value.as_str().unwrap()).then_some(i)).collect()).collect();
            r["cascade"][name]=json!({"by":by,"allow":allow});
        };
        match op {
            "take"|"ingest.stock"=>{
                bind("stock","point",&|point,stock|self.here.iter().any(|s|(op=="take"||s.row.facility)&&s.point==point&&s.row.stock==stock&&s.available>0));
                if op=="take"{
                    bind("method","stock",&|stock,method|self.here.iter().any(|s|s.row.stock==stock&&
                        c.parameters.methods[method].kinds.contains(&s.row.kind)));
                }
            }
            "offer.post"=>bind("want","goods",&|a,b|a!=b),
            "offer.counter"=>bind("goods","offer",&|id,resource|self.offers.iter().any(|o|o.id==id && o.want==resource)),
            _=>{}
        }
    }
}

#[cfg(test)]
#[test]
fn available_material_without_a_station_still_needs_a_tool(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,name,station)=c.residents.iter().find_map(|(id,r)|{
        if !g.actors()[id].able(&c){return None;}
        c.recipes.iter().find_map(|(name,recipe)|{
            if recipe.mend.is_some()||!recipe.inputs.first()?.iter().all(|o|o.consumed)
                ||recipe.inputs.iter().flatten().filter(|o|o.consumed).count()!=1
                ||g.craft_plan(&c,id,name,1,g.minute,None).err()!=Some("why_missing_tool"){return None;}
            let shop=r.known.iter().find(|p|recipe.inputs.iter().flatten().filter(|o|!o.consumed)
                .all(|o|o.items.iter().any(|i|c.places[*p].tools.contains(i))))?;
            Some((id,name,shop))
        })
    }).unwrap();
    // 家中有料但缺工具。空手到齐备的作坊后才改为缺原料。
    assert_eq!(g.craft_plan(&c,id,name,1,g.minute,None).err(),Some("why_missing_tool"));
    g.land(&c,id,station.clone(),c.arrive(id,station,g.minute).unwrap(),None);
    assert_eq!(g.craft_plan(&c,id,name,1,g.minute,None).err(),Some("why_missing_input"));
}
