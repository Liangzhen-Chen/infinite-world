//! 取用时只磨损装入量增加的容器。使用前已盛的量和新增量按逐件物、散货顺序落入连续区间。
use crate::{body::Table,data::County,game::Game,ledger::{Ledger,Leg,Source,Refusal,UNKNOWN}};
use serde::Deserialize;
use std::collections::BTreeSet;

#[derive(Deserialize)]
pub struct Usage{
    pub home:Household,
    pub rules:Table<Rule>,
    pub aged:Table<(i64,i64)>,
    stems:Table<String>,
    prefix:String,
    taken:BTreeSet<String>,
}

#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Household{
    pub hearth_types:BTreeSet<String>,
    pub fuels:Table<i64>,pub energy_need:String,pub cold_fraction:f64,pub clothing:f64,pub heat_kj:i64,pub comfort:f64,pub efficiency:f64,
}

#[derive(Deserialize)]
pub struct Rule{
    pub per:i64,#[serde(default)] pub into:String,#[serde(default)] pub qty:i64,infix:String,
    pub salvage:Option<String>,pub mend:Option<String>,#[serde(default)] pub threshold:i64,
    #[serde(default)] pub days:bool,
    #[serde(default)] pub methods:Vec<String>,
}

impl Usage{
    // 新作器物与首次装水拆批共用持有人流水号。仅整笔过账成功才提交游标。
    pub(crate) fn issue(&self,rule:&Rule,id:&str,created:&serde_json::Value,issued:&mut u64)->Result<(String,String),Refusal>{
        let stem=self.stems.get(id).ok_or(UNKNOWN)?;
        loop{
            let name=format!("{}{stem}_{issued}",rule.infix);
            *issued=issued.checked_add(1).ok_or(UNKNOWN)?;
            if !self.taken.contains(&name)&&created.get(&name).is_none(){
                let key=format!("{}{name}",self.prefix);
                return Ok((name,key));
            }
        }
    }
}

// 拆批只由上述磨损规则产生。调用方不能构造任意批次交给账本。
pub(crate) struct Wear{
    issued:u64,
    updates:Vec<(String,i64)>,
    split:Vec<(String,String,crate::ledger::Lot)>,
}

impl Wear{
    pub(crate) fn parts(self)->(u64,Vec<(String,i64)>,Vec<(String,String,crate::ledger::Lot)>){
        (self.issued,self.updates,self.split)
    }
}

impl Game{
    // 只据本人所知的实物销账。挂着的求购与未交货的工单均不能填补缺口。
    pub(crate) fn settle_wants(&mut self,c:&County,id:&str){
        if self.actors()[id].recall.wants.is_empty(){return;}
        let mut wants=std::mem::take(&mut self.recall_mut(id).wants);
        // 合并同一时刻的家人自述，逐项与同一份主观库存比较。
        let mut totals=vec![0i128;wants.len()];
        self.known_inventory(c,id,|item,q|{
            for (i,&(g,_)) in wants.iter().enumerate(){if item==g{totals[i]+=q;}}
        });
        #[cfg(test)] {
            let mut check=vec![0i128;wants.len()];
            self.local_goods(c,id).inventory(c,&self.household(c,id),|item,q|{
                for (i,&(g,_)) in wants.iter().enumerate(){if item==g{check[i]+=q;}}
            });
            assert_eq!(totals,check,"stock and live household reports differ");
        }
        let mut counts=totals.into_iter();
        wants.retain(|&(_,n)|counts.next().unwrap()<i128::from(n));
        self.recall_mut(id).wants=wants;
    }

    // 器具碎裂前只问本人知道的数量，家中的旧观察和家人口述均可能失效。
    pub(crate) fn known_count(&self,c:&County,id:&str,resource:&str)->i128{
        let g=c.products.id[resource];
        let mut total=0;
        self.known_inventory(c,id,|k,q|if g==k{total+=q;});
        total
    }

    pub(crate) fn trace_harvest(&self,id:&str,leg:&Leg){
        eprintln!("HARVEST {}",serde_json::json!([self.minute,id,leg.from,leg.resource,leg.qty]));
    }

    pub fn write_take(&mut self,c:&County,id:&str,leg:Leg)->Result<(i128,usize),Refusal>{
        if !c.products.needs_vessel(&leg.resource){
            self.post(c,std::slice::from_ref(&leg))?;
            if self.metrics.trace.is_some()||self.metrics.flow{self.trace_harvest(id,&leg);}
            return Ok((0,0));
        }
        #[cfg(test)]
        let source=match &leg.from{
            Source::Field(unit,stock)=>(unit.clone(),stock.clone(),self.ledger().reserves()[unit][stock],leg.qty,leg.resource.clone()),
            _=>unreachable!()
        };
        let actor=&self.actors()[id];
        let mut used=Vec::new();
        let mut before=0;
        for (key,l) in self.ledger().held(id).filter(|(_,l)|l.place.is_none()){
            if l.resource==leg.resource{before+=l.qty;}
            let cap=Ledger::capacity(c,l,&leg.resource)?;
            if cap>0{used.push((key,l,cap));}
        }
        used.sort_unstable_by(|(k,l,_),(a,b,_)|(l.instance.is_none(),l.instance.as_deref().unwrap_or(k.as_str()))
            .cmp(&(b.instance.is_none(),b.instance.as_deref().unwrap_or(a.as_str()))));
        let after=before+leg.qty;
        let mut capacity=0;
        let mut broken=0;
        let mut issued=self.ledger().issued().get(id).copied().unwrap_or_default();
        let mut updates=Vec::new();
        let mut split=Vec::new();
        let mut losses=Vec::new();
        let mut legs=Vec::new();
        for (key,l,cap) in used{
            let start=capacity;
            capacity+=cap*l.qty;
            let Some(rule)=c.usage.rules.get(&l.resource) else{continue};
            if start>=after||capacity<=before{continue;}
            let lo=(before-start).max(0)/cap;
            let hi=((after-start+cap-1)/cap).min(l.qty);
            for _ in lo..hi{
                let left=l.wear.map_or(c.scale,|w|w.0)-rule.per;
                if left<=0{
                    broken+=cap;
                    let had=i64::try_from(self.known_count(c,id,&l.resource)).map_err(|_|UNKNOWN)?;
                    losses.push((l.instance.clone(),c.products.id[&l.resource],had));
                    legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:l.resource.clone(),qty:1,to:None});
                    legs.push(Leg{from:Source::Craft,resource:rule.into.clone(),qty:rule.qty as i128,to:Some((id.into(),Some(actor.site().clone())))});
                }else if l.loose{
                    let (inst,lot_key)=c.usage.issue(rule,id,&self.created,&mut issued)?;
                    let mut lot=l.clone();
                    lot.qty=1;
                    lot.loose=false;
                    lot.instance=Some(inst);
                    lot.holding=Some(c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?.into());
                    lot.wear=Some((left,self.minute/c.day));
                    lot.key=lot_key;
                    let dest=format!("{}/{}/{}",lot.purpose,lot.resource,lot.key);
                    if self.ledger().goods()[id].contains_key(&dest){return Err(UNKNOWN);}
                    split.push((key.clone(),dest,lot));
                }else{
                    updates.push((key.clone(),left));
                }
            }
        }
        let spill=(after-(capacity-broken)).max(0);
        if spill>0{
            // 先扣随身旧量，再从新增的来源腿分出洒掉的量，总共只扣一次库存。
            let mut rest=spill;
            for (key,l) in self.ledger().held(id).filter(|(_,l)|l.place.is_none()&&l.resource==leg.resource){
                if rest==0{break;}
                let qty=rest.min(l.qty);
                legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:l.resource.clone(),qty,to:None});
                rest-=qty;
            }
            if rest>0{legs.push(Leg{qty:rest,to:None,..leg.clone()});}
            if leg.qty>rest{legs.push(Leg{qty:leg.qty-rest,..leg});}
        }else{legs.push(leg);}
        let worn=updates.len()+split.len()+losses.len();
        let holdings:Vec<_>=split.iter().map(|(_,_,lot)|serde_json::json!({"subject":lot.instance,"kind":lot.holding,"template":c.items[&lot.resource].item})).collect();
        self.post_take(c,id,&legs,Wear{issued,updates,split},holdings,losses.iter_mut().filter_map(|(inst,_,_)|inst.take()))?;
        #[cfg(test)]
        if !losses.is_empty(){eprintln!("BREAK {} {id} {} spilled={spill}",self.minute,losses.len());}
        self.metrics.worn+=worn as u64;
        self.metrics.broken+=losses.len() as u64;
        self.metrics.spilled+=spill as u64;
        let pieces=losses.len();
        for (_,g,had) in losses{
            self.notice(c,id,"notice_broken",c.products.name(g),1);
            #[cfg(test)]
            {*self.metrics.losses.entry(c.products.names[g.0].clone()).or_default()+=1;}
            self.replacement(c,id,c.products.name(g),had.into());
        }
        #[cfg(test)]
        {
            let (unit,stock,was,qty,name)=source;
            assert_eq!(was-self.ledger().reserves()[&unit][&stock],qty);
            let held=self.ledger().carried(id).filter(|l|l.resource==name).map(|l|l.qty).sum::<i128>();
            assert_eq!(held+spill,before+qty);
        }
        Ok((spill,pieces))
    }
}

impl Game{
    pub(crate) fn replacement(&mut self,c:&County,id:&str,name:&str,count:i128){
        let g=c.products.id[name];
        let n=i64::try_from(count).expect("inventory quantity");
        let wants=&mut self.recall_mut(id).wants;
        if let Some((_,target))=wants.iter_mut().find(|(k,_)|*k==g){*target=(*target).max(n);}
        else{wants.push((g,n));}
    }
    fn burn(&mut self,c:&County,owner:&str,fire:&[Leg])->Result<(),Refusal>{
        if fire.is_empty()||fire.iter().any(|leg|leg.to.is_some()||!c.usage.home.fuels.contains_key(&leg.resource)
            ||!matches!(&leg.from,Source::Lot(holder,_) if holder==owner)){return Err(crate::ledger::DENIED);}
        self.post(c,fire)?;
        self.metrics.fires+=1;
        #[cfg(test)]
        {
            let mut loads=Table::new();
            for leg in fire{*loads.entry(leg.resource.clone()).or_insert(0i128)+=leg.qty;}
            for (res,qty) in loads{self.metrics.combustion.push((self.minute,owner.to_owned(),res,qty));}
        }
        Ok(())
    }
    // 日界与调度器同步，按穿着边计日。
    pub(crate) fn domestic(&mut self,c:&County)->Result<(),Refusal>{
        let day=self.minute/c.day;
        let names=self.names().clone();
        for i in self.actors().ids(){
            let a=&self.actors()[i];
            if a.lost||a.outside(){continue;}
            let id=&names[i.0];
            let worn:Vec<_>=self.ledger().held(id).filter(|(_,l)|l.holding.is_some()&&l.place.is_none()&&
                c.usage.rules.get(&l.resource).is_some_and(|r|r.days)&&l.holding.as_deref()==c.wearable(l)&&
                l.wear.is_none_or(|(_,d)|d<day)).map(|(key,_)|(id.clone(),key.clone(),1)).collect();
            if !worn.is_empty(){
                self.use_pieces(c,id,vec![],&worn)?;
                self.metrics.dressed+=worn.len() as u64;
            }
        }
        Ok(())
    }

    // 只由取走待结算活动的写口调用。按实际睡眠与炉火区间的交集共享余热。
    pub(crate) fn warm_rest(&mut self,c:&County,id:&str,start:i64,elapsed:i64)->Result<(),Refusal>{
        let a=&self.actors()[id];
        if elapsed<=0{return Ok(());}
        let place=&c.places[a.site()];
        let town=place.town.as_deref().ok_or(UNKNOWN)?;
        let h=&c.usage.home;
        let warmth=c.season(town,start/c.day).and_then(|(_,s)|s["warmth"].as_f64()).ok_or(UNKNOWN)?;
        let cold=(1.-warmth/h.comfort).clamp(0.,1.);
        if cold<=0.{return Ok(());}
        let Some(index)=a.body.needs.iter().position(|n|n.id==h.energy_need) else{return Ok(())};
        let rate=a.body.needs[index].asleep;
        let dressed=self.ledger().carried(id).any(|l|l.holding.is_some()&&l.holding.as_deref()==c.wearable(l)
            &&c.usage.rules.get(&l.resource).is_some_and(|r|r.days));
        let extra=(rate as f64*h.cold_fraction*cold*if dressed{1.-h.clothing}else{1.}*elapsed as f64/c.day as f64).round() as i64;
        if extra<=0{return Ok(());}
        // 离家时不能借用自家余火，也不能消耗借宿处的柴或替主人派采买。
        if a.home.as_ref()!=Some(a.site())||a.on_road().is_some()
            ||!place.facility.as_ref().is_some_and(|kind|h.hearth_types.contains(kind)){
            self.chill(c,id,index,extra);
            self.notice(c,id,"notice_cold","",0);
            return Ok(());
        }
        let owner=a.body.household.first().map_or(id,String::as_str).to_owned();
        let end=start+elapsed;
        let (from,until)=self.hearth(&owner).unwrap_or((start,start));
        let shared=(until.min(end)-from.max(start)).max(0);
        if shared==elapsed{return Ok(());}
        // 已经有家人点过火时，不为此前的冷时段补烧，也不把余火倒推至入睡时。
        let prior=(from.min(end)-start).max(0);
        let mut left=elapsed-shared-prior;
        let mut fire=Vec::new();
        let mut coverage=Vec::new();
        for (key,l) in self.ledger().held(&owner){
            if left<=0{break;}
            if !l.spendable||l.place.as_ref()!=Some(a.site()){continue;}
            let Some(unit)=h.minutes(c,&l.resource) else{continue};
            let qty=l.qty.min(i128::from((left+unit-1)/unit));
            fire.push(Leg{from:Source::Lot(owner.clone(),key.clone()),resource:l.resource.clone(),qty,to:None});
            let span=qty as i64*unit;
            coverage.push((end-left,span.min(left)));
            left-=span;
            if left<=0{break;}
        }
        if !fire.is_empty(){
            self.burn(c,&owner,&fire)?;
            let origin=if shared>0{from}else{start};
            self.heated(owner,(origin,end-left));
            // 本次补烧接在原有余火之后。结算时刻与每批柴实际覆盖的休息时段分开记录。
            for (l,interval) in fire.into_iter().zip(coverage){
                self.notice_during(c,id,"notice_heating",&l.resource,l.qty,Some(interval));
            }
        }
        left=prior+left.max(0);
        if left>0{
            let name=h.fuels.keys().max_by_key(|k|h.fuels[*k]).ok_or(UNKNOWN)?;
            let unit=h.minutes(c,name).ok_or(UNKNOWN)?;
            // 一灶只备一份柴。由同住且在家的负重能力最高者记下缺口，离家者不会隔空接单。
            let me=self.actors().id(id);
            let a=&self.actors()[me];
            let buyer=self.family_here(me).filter(|&i|{
                let b=&self.actors()[i];
                !b.lost&&!b.outside()&&b.on_road().is_none()&&b.home==a.home&&
                    b.body.household.first()==a.body.household.first()
            }).max_by_key(|&i|(self.actors()[i].body.capacity,i)).unwrap_or(me);
            let names=self.names().clone();
            self.replacement(c,&names[buyer.0],name,i128::from((elapsed*c.parameters.market.period_days+unit-1)/unit));
            let offset=crate::body::ratio(extra,elapsed-left,elapsed).clamp(0,extra);
            self.chill(c,id,index,extra-offset);
            self.notice(c,id,"notice_cold","",0);
        }
        Ok(())
    }
}
impl Household{
    pub(crate) fn max_burn(&self,c:&County)->i64{
        self.fuels.keys().filter_map(|name|self.minutes(c,name)).max().unwrap_or_default()
    }
    fn minutes(&self,c:&County,name:&str)->Option<i64>{
        let time=(self.energy(c,name)? as f64*self.efficiency*c.day as f64/self.heat_kj as f64).floor() as i64;
        (time>0).then_some(time)
    }
    pub(crate) fn heat(&self,name:&str,mass:i64,scale:i64)->Option<i128>{
        let kj=i128::from(*self.fuels.get(name)?)*i128::from(mass)/i128::from(scale);
        (kj>0).then_some(kj)
    }
    fn energy(&self,c:&County,name:&str)->Option<i128>{
        self.heat(name,c.items[name].mass,c.scale)
    }
}

#[cfg(test)]
#[test]
fn recipe_mass_and_service_intervals(){
    use serde_json::Value;
    let read=|path:&str|serde_json::from_slice::<Value>(&std::fs::read(path).unwrap()).unwrap();
    let items=read("../world/ontology/dimensions/item.json");
    let recipes=read("../world/ontology/dimensions/recipe.json");
    let rules=read("../world/rules/tables/economy/ledger.json");
    let usage=&rules["rows"].as_array().unwrap().iter().find(|r|r["key"]=="householdUse").unwrap()["value"];
    let mass=|item:&Value|items["rows"][item.as_str().unwrap()]["massKg"].as_f64().unwrap();
    for (key,r) in recipes["rows"].as_object().unwrap(){
        let mut raw=0.;
        for group in r["inputs"]["groups"].as_array().unwrap(){
            let input=&group[0];
            if input["consumed"]==true{raw+=mass(&input["items"][0])*input["qty"].as_f64().unwrap();}
        }
        let made=r["outputs"].as_array().unwrap().iter().map(|p|mass(&p["item"])*p["qty"]["value"].as_f64().unwrap()).sum::<f64>();
        assert!(raw>0.&&made<=raw+1e-9&&(raw*r["yield"].as_f64().unwrap()-made).abs()<1e-9,"{key}");
    }
    for (key,r) in usage["service"].as_object().unwrap(){
        let life=1./items["rows"][key]["wearPerUse"].as_f64().unwrap();
        assert!(life>=180.,"{key}");
        if let Some(name)=r["mend"].as_str(){
            let repair=&recipes["rows"][name];
            assert!(repair["outputs"].as_array().unwrap().is_empty());
            assert!(repair["inputs"]["groups"].as_array().unwrap().iter().any(|g|
                g[0]["consumed"]==false&&g[0]["items"][0]==*key));
            assert!(r["restore"].as_f64().unwrap()+r["threshold"].as_f64().unwrap()<=1.);
        }
    }
}

#[cfg(test)]
#[test]
fn crafted_pieces_keep_identity_through_use_and_sale(){
    use crate::{day0::Day0,game::Action,view::Selection,data::Direction};
    use std::path::Path;
    let mut d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut d).unwrap();
    let mut tested=BTreeSet::new();
    for (name,r) in &c.recipes{
        let Some((out,rule))=r.outputs.iter().find_map(|o|{
            let service=c.usage.rules.get(&o.resource)?;
            (o.qty>1&&service.mend.is_some()).then_some((o,service))
        }) else{continue};
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        let totals=g.ledger().opening_totals(&c).unwrap();
        let (id,person)=c.residents.iter().filter(|(id,p)|{
            p.body.skills.contains_key(&r.skill)&&g.actors()[*id].able(&c)&&r.inputs.iter().flatten().filter(|o|o.consumed)
                .all(|o|g.known_count(&c,id,c.products.name(c.products.physical[&o.items[0]]))>=o.qty.into())
        }).max_by_key(|(_,p)|p.body.capacity).unwrap();
        let shop=person.known.iter().find(|p|r.inputs.iter().flatten().filter(|o|!o.consumed)
            .all(|o|o.items.iter().any(|k|c.places[*p].tools.contains(k)))).unwrap();
        let home=&person.body.household[0];
        for input in r.inputs.iter().flatten().filter(|o|o.consumed){
            let good=c.products.name(c.products.physical[&input.items[0]]);
            let key=g.ledger().held(home).find(|(_,l)|l.resource==good&&l.qty>=input.qty.into()).unwrap().0.clone();
            g.post(&c,&[Leg{from:Source::Lot(home.clone(),key),resource:good.into(),qty:input.qty.into(),to:Some((id.clone(),None))}]).unwrap();
        }
        g.land(&c,id,shop.clone(),c.arrive(id,shop,g.minute).unwrap(),None);
        let plan=g.craft_plan(&c,id,name,1,g.minute,None).unwrap();
        assert_eq!(plan.failure,0);
        let mut invalid=plan.legs.clone();
        invalid.extend(plan.legs.iter().filter(|l|l.to.is_none()).cloned());
        let before=serde_json::to_vec(&g).unwrap();
        assert!(g.use_pieces(&c,id,invalid,&[]).is_err());
        assert_eq!(serde_json::to_vec(&g).unwrap(),before);
        let end=g.minute+plan.minutes;
        g.begin(&c,id,Action::Craft{recipe:name.clone(),batches:1,skill:plan.skill},end).unwrap();
        g.advance(&c,end,Some(id)).unwrap();
        let made:Vec<_>=g.ledger().held(id).filter(|(_,l)|l.resource==out.resource&&l.wear==Some((c.scale,g.minute/c.day)))
            .map(|(k,l)|(k.clone(),l.instance.clone().unwrap())).collect();
        assert_eq!(made.len(),out.qty as usize);
        assert_eq!(made.iter().map(|(_,i)|i).collect::<BTreeSet<_>>().len(),made.len());
        g.verify_invariants(&c).unwrap();
        let (key,instance)=&made[0];
        if rule.days{
            let lot=&g.ledger().goods()[id][key];
            assert!(c.can_stow(Direction::Wear,lot,id,shop,true));
            let worn=c.wearable(lot).unwrap().to_owned();
            let carry=lot.holding.clone();
            g.set_holding(&c,id,id,key,Some(worn)).unwrap();
            g.advance(&c,(g.minute/c.day+1)*c.day,None).unwrap();
            assert_eq!(g.ledger().goods()[id][key].wear.unwrap().0,c.scale-rule.per);
            g.set_holding(&c,id,id,key,carry).unwrap();
        }else{
            let uses=(c.scale-rule.threshold+rule.per-1)/rule.per;
            g.use_pieces(&c,id,vec![],&[(id.clone(),key.clone(),uses)]).unwrap();
            assert_eq!(g.ledger().goods()[id][key].wear.unwrap().0,c.scale-uses*rule.per);
        }
        let wear=g.ledger().goods()[id][key].wear;
        let recipe=rule.mend.as_ref().unwrap();
        let input=c.recipes[recipe].inputs.iter().flatten().find(|i|i.consumed).unwrap();
        let mat=c.products.name(c.products.physical[&input.items[0]]);
        let coin=c.items.iter().find(|(_,it)|it.medium&&it.trade).unwrap().0;
        let (buyer,b)=c.residents.iter().find(|(who,b)|*who!=id&&g.actors()[*who].able(&c)&&
            c.places[&b.place].town==c.places[shop].town&&g.payment(who,coin,1).is_some()&&g.known_count(&c,who,mat)>=input.qty.into()).unwrap();
        g.land(&c,buyer,shop.clone(),c.arrive(buyer,shop,g.minute).unwrap(),None);
        let mut offer=Selection::default();
        offer.lot=Some((id.clone(),key.clone()));
        offer.targets.insert("want".into(),coin.clone());
        offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.day)]);
        g.trade(&c,id,"offer.post",&offer).unwrap();
        let mut take=Selection::default();
        take.targets.insert("offer".into(),g.offers().values().find(|o|o.maker==*id).unwrap().id.clone());
        g.trade(&c,buyer,"offer.accept",&take).unwrap();
        assert_eq!(g.ledger().goods()[buyer][key].wear,wear);
        if !rule.days{
            g.land(&c,buyer,b.place.clone(),b.pos.clone(),None);
            let repair=g.craft_plan(&c,buyer,recipe,1,g.minute,None).unwrap();
            let end=g.minute+repair.minutes;
            g.begin(&c,buyer,Action::Craft{recipe:recipe.clone(),batches:1,skill:repair.skill},end).unwrap();
            g.advance(&c,end,Some(buyer)).unwrap();
            assert_eq!(g.ledger().goods()[buyer][key].wear.unwrap().0,wear.unwrap().0+c.recipes[recipe].mend.unwrap());
        }
        assert_eq!(g.ledger().goods()[buyer][key].instance.as_ref(),Some(instance));
        assert_eq!(g.ledger().opening_totals(&c).unwrap(),totals);
        g.verify_invariants(&c).unwrap();
        tested.insert(rule.days);
    }
    assert_eq!(tested,BTreeSet::from([true,false]));
}

#[cfg(test)]
#[test]
fn refused_fuel_and_duplicate_wear_leave_real_inventory_untouched(){
    use crate::day0::Day0;
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,r)=c.residents.iter().find(|(_,r)|!r.body.household.is_empty()).unwrap();
    let h=&r.body.household[0];
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let res=&src.product;
    g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:res.clone(),qty:1,to:Some((h.clone(),Some(r.place.clone())))}]).unwrap();
    let (key,lot)=g.ledger().held(h).find(|(_,l)|l.resource==*res).unwrap();
    let charge=Leg{from:Source::Lot(h.clone(),key.clone()),resource:res.clone(),qty:lot.qty,to:None};
    let (key,l)=g.ledger().held(id).find(|(_,l)|c.usage.rules.get(&l.resource).is_some_and(|r|r.days)).unwrap();
    let wear=(id.clone(),key.clone(),1);
    let rule=&c.usage.rules[&l.resource];
    assert!((180..=365).contains(&((c.scale+rule.per-1)/rule.per)));
    let before=serde_json::to_vec(g.ledger()).unwrap();
    assert!(g.burn(&c,h,&[charge.clone(),charge.clone()]).is_err());
    assert!(g.metrics.combustion.is_empty());
    assert!(g.use_pieces(&c,id,vec![],&[wear.clone(),wear]).is_err());
    assert_eq!(serde_json::to_vec(g.ledger()).unwrap(),before);
    g.burn(&c,h,&[charge.clone()]).unwrap();
    assert!(g.burn(&c,h,&[charge]).is_err());
    assert_eq!(g.metrics.combustion.len(),1);
    g.verify_invariants(&c).unwrap();
}

#[cfg(test)]
#[test]
fn actual_fire_must_reconcile_with_county_outflow(){
    use crate::day0::Day0;
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (_,r)=c.residents.iter().find(|(_,r)|!r.body.household.is_empty()).unwrap();
    let h=&r.body.household[0];
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let res=&src.product;
    g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:res.clone(),qty:2,to:Some((h.clone(),Some(r.place.clone())))}]).unwrap();
    let (key,lot)=g.ledger().held(h).find(|(_,l)|l.resource==*res&&l.qty>=2).unwrap();
    let (key,stock)=(key.clone(),lot.qty);
    let before=g.ledger().outflow().get(res).copied().unwrap_or(0);
    let use_one=Leg{from:Source::Lot(h.clone(),key.clone()),resource:res.clone(),qty:1,to:None};
    g.burn(&c,h,&[use_one]).unwrap();
    assert_eq!(stock-g.ledger().goods()[h][&key].qty,1);
    assert_eq!(g.metrics.combustion,[(g.minute,h.clone(),res.clone(),1)]);
    let actual=g.ledger().outflow().get(res).copied().unwrap_or(0)-before;
    assert_eq!(actual,g.metrics.combustion.iter().map(|x|x.3).sum::<i128>(),"fire versus outflow");
    g.verify_invariants(&c).unwrap();
}

#[cfg(test)]
#[test]
fn cold_sleep_away_cannot_draw_from_the_home_fire(){
    use crate::{day0::Day0,game::Action};
    use std::path::Path;
    let mut d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut d).unwrap();
    let (id,r)=c.residents.iter().find(|(_,r)|!r.body.household.is_empty()&&
        c.places[&r.place].facility.as_ref().is_some_and(|f|c.usage.home.hearth_types.contains(f))).unwrap();
    let home=&r.place;
    let owner=&r.body.household[0];
    let outdoors=c.places[home].town.as_ref().unwrap();
    let guest=&c.residents.values().find(|other|other.place!=*home&&c.places[&other.place].town.as_ref()==Some(outdoors)
        &&c.places[&other.place].structure.as_ref().is_some_and(|s|s.roofed)).unwrap().place;
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let span=c.usage.home.minutes(&c,&src.product).unwrap();
    let night=|c:&County,site:&str,fuel:bool|{
        let mut g=Game::new(c);
        g.resident_start(c,c.residents.keys().cloned().collect()).unwrap();
        if fuel{
            g.post(c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),
                qty:1,to:Some((owner.clone(),Some(home.clone())))}]).unwrap();
        }
        if site!=home{g.land(c,id,site.into(),c.arrive(id,site,g.minute).unwrap(),None);}
        let end=g.minute+span;
        g.begin(c,id,Action::Sleep,end).unwrap();
        g.advance(c,end,Some(id)).unwrap();
        g.verify_invariants(c).unwrap();
        let debt=g.actors()[id].body.needs.iter().find(|n|n.id==c.usage.home.energy_need).unwrap().severity;
        let burnt=g.ledger().outflow().get(&src.product).copied().unwrap_or(0);
        assert_eq!(g.ledger().held(owner).filter(|(_,l)|l.resource==src.product).map(|(_,l)|l.qty).sum::<i128>()+burnt,i128::from(fuel));
        (debt,burnt)
    };
    c.usage.home.comfort=c.season(outdoors,c.at/c.day).unwrap().1["warmth"].as_f64().unwrap();
    let warm=night(&c,home,true);
    c.usage.home.comfort=1.;
    let unheated=night(&c,home,false);
    assert_eq!(night(&c,outdoors,true),unheated);
    assert_eq!(night(&c,guest,true),unheated);
    assert_eq!((warm.1,unheated.1),(0,0));
    assert!(unheated.0>warm.0);
    assert_eq!(night(&c,home,true),(warm.0,1));
}

#[cfg(test)]
#[test]
fn sleep_uses_real_hearth_and_only_offsets_cold(){
    use crate::{day0::Day0,game::Action};
    use std::path::Path;
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let (id,r)=c.residents.iter().filter(|(_,r)|!r.body.household.is_empty()).max_by_key(|(_,r)|r.body.capacity).unwrap();
    let holder=r.body.household[0].clone();
    let id=id.clone();
    let at=r.place.clone();
    let town=c.places[&at].town.as_deref().unwrap();
    let ambient=c.season(town,c.at/c.day).unwrap().1["warmth"].as_f64().unwrap();
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let fuel=src.product.clone();
    let field=Source::Field(src.unit.clone(),src.stock.clone());
    // 将对照副本的一根燃料热量折合两小时，以便在同一时段覆盖半程或全程。
    c.usage.home.heat_kj=(c.usage.home.energy(&c,&fuel).unwrap() as f64*c.usage.home.efficiency*12.).round() as i64;
    let span=c.usage.home.minutes(&c,&fuel).unwrap();
    let run=|c:&County,count:i128,stop:bool|{
        let mut g=Game::new(c);
        g.resident_start(c,c.residents.keys().cloned().collect()).unwrap();
        assert!(!g.ledger().held(&holder).any(|(_,l)|l.resource==fuel));
        if count>0{
            g.post(c,&[Leg{from:field.clone(),resource:fuel.clone(),qty:count,to:Some((holder.clone(),Some(at.clone())))}]).unwrap();
        }
        let initial=g.ledger().opening_totals(c).unwrap();
        let end=g.minute+2*span;
        g.begin(c,&id,Action::Sleep,end).unwrap();
        if stop{
            let early=g.minute+span/2;
            g.advance(c,early,None).unwrap();
            g.release(c,&id,None,&mut None).unwrap();
            assert!(g.actors()[&id].activity().is_none());
            g.interrupt(c,&id).unwrap();
            assert_eq!(g.metrics.fires,1);
            let until=g.minute+span/2;
            g.begin(c,&id,Action::Sleep,until).unwrap();
            g.advance(c,until,Some(&id)).unwrap();
            assert_eq!(g.metrics.fires,1);
        }else{g.advance(c,end,Some(&id)).unwrap();}
        let used=g.ledger().outflow().get(&fuel).copied().unwrap_or(0);
        assert_eq!(g.events.iter().filter(|e|e["code"]=="notice_heating"&&e["actor"]==id).map(|e|i128::from(e["qty"].as_i64().unwrap())).sum::<i128>(),used);
        assert_eq!(initial,g.ledger().opening_totals(c).unwrap());
        g.verify_invariants(c).unwrap();
        let debt=g.actors()[&id].body.needs.iter().find(|n|n.id==c.usage.home.energy_need).unwrap().severity;
        (debt,used)
    };
    c.usage.home.comfort=ambient;
    let baseline=run(&c,2,false);
    assert_eq!(baseline.1,0);
    c.usage.home.comfort=1.;
    let none=run(&c,0,false);
    let part=run(&c,1,false);
    let full=run(&c,2,false);
    let interrupted=run(&c,2,true);
    println!("THERMAL base={baseline:?} no_fuel={none:?} partial={part:?} full={full:?} interrupted={interrupted:?}");
    assert_eq!((none.1,part.1,full.1,interrupted.1),(0,1,2,1));
    assert!(none.0>part.0&&part.0>full.0&&full.0==baseline.0);
}
