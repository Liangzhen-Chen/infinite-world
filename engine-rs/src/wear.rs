//! 取用时只磨损装入量增加的容器。使用前已盛的量和新增量按逐件物、散货顺序落入连续区间。
use crate::{body::{Table,UNIT},data::County,environment::fixed,game::Game,index::Site,ledger::{Ledger,Leg,Source,Refusal,UNKNOWN},shard::{number_of,numbered}};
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

impl Usage{
    // 批次键由件号加前缀而成，两者都带制造地点。
    pub(crate) fn crafted_at(&self,resource:&str,site:Site,serial:u64)->Option<(String,String)>{
        let rule=self.rules.get(resource)?;
        // 采收拆件和创世件以数字结尾，制造件使用独立后缀，共用账本序号。
        let instance=format!("{}{}_piece",rule.infix,numbered("craft",site,serial));
        Some((format!("{}{instance}",self.prefix),instance))
    }
    // 制造件的地点与序号。别的来历的件没有。
    pub(crate) fn crafted_number(&self,resource:&str,instance:&str)->Option<(Site,u64)>{
        number_of("craft",instance.strip_prefix(self.rules.get(resource)?.infix.as_str())?.strip_suffix("_piece")?)
    }
}

#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Household{
    pub fuels:Table<i64>,pub energy_need:String,pub heat_kj:i64,
    // 四项比例按 UNIT 定点，世界表仍写小数。
    #[serde(deserialize_with="share")] pub cold_fraction:i64,
    #[serde(deserialize_with="share")] pub clothing:i64,
    #[serde(deserialize_with="share")] pub comfort:i64,
    #[serde(deserialize_with="share")] pub efficiency:i64,
}
fn share<'de,D:serde::Deserializer<'de>>(d:D)->Result<i64,D::Error>{
    let v=serde_json::Value::deserialize(d)?;
    if v.is_number(){Ok(fixed(&v,UNIT))}else{Err(serde::de::Error::custom("invalid household share"))}
}

#[derive(Deserialize)]
pub struct Rule{
    pub per:i64,#[serde(default)] pub into:String,#[serde(default)] pub qty:i64,infix:String,
    pub salvage:Option<String>,pub mend:Option<String>,#[serde(default)] pub threshold:i64,
    #[serde(default)] pub days:bool,
    #[serde(default)] pub methods:Vec<String>,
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

    pub fn write_take(&mut self,c:&County,id:&str,leg:Leg)->Result<(i128,usize),Refusal>{
        if !c.products.needs_vessel(&leg.resource){
            self.post(c,std::slice::from_ref(&leg))?;
            if self.metrics.trace.is_some()||self.metrics.flow{eprintln!("HARVEST {}",serde_json::json!([self.minute,id,leg.from,leg.resource,leg.qty]));}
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
        for (key,l) in self.ledger().in_hand(id){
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
                    // 开局名册里的人用登记的词干，件号以数字结尾。新来的人用全名并加后缀，三类件号天然不重。
                    let stem=c.usage.stems.get(id);
                    let inst=loop{
                        let name=match stem{
                            Some(stem)=>format!("{}{stem}_{issued}",rule.infix),
                            None=>format!("{}{id}_{issued}_drawn",rule.infix),
                        };
                        issued+=1;
                        if !c.usage.taken.contains(&name)&&self.created.get(&name).is_none(){break name;}
                    };
                    let mut lot=l.clone();
                    lot.qty=1;
                    lot.loose=false;
                    lot.instance=Some(inst);
                    lot.holding=Some(c.parameters.stow["carryKind"].as_str().ok_or(UNKNOWN)?.into());
                    lot.wear=Some((left,self.minute/c.day));
                    lot.key=format!("{}{}",c.usage.prefix,lot.instance.as_ref().unwrap());
                    let dest=format!("{}/{}/{}",lot.purpose,lot.resource,lot.key);
                    if self.ledger().lot(id,&dest).is_some(){return Err(UNKNOWN);}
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
            for (key,l) in self.ledger().in_hand(id).filter(|(_,l)|l.resource==leg.resource){
                if rest==0{break;}
                let qty=rest.min(l.qty);
                legs.push(Leg{from:Source::Lot(id.into(),key.clone()),resource:l.resource.clone(),qty,to:None});
                rest-=qty;
            }
            if rest>0{legs.push(Leg{qty:rest,to:None,..leg.clone()});}
            if leg.qty>rest{legs.push(Leg{qty:leg.qty-rest,..leg});}
        }else{legs.push(leg);}
        let worn=updates.len()+split.len()+losses.len();
        self.post_take(c,id,&legs,Wear{issued,updates,split},losses.iter_mut().filter_map(|(inst,_,_)|inst.take()))?;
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
        if self.actors()[id].autonomous.is_none(){return;}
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
    // 日界与调度器同步，按穿着边计日，取暖只结算住处实际睡过的时间。
    pub(crate) fn domestic(&mut self,c:&County)->Result<(),Refusal>{
        let day=self.minute/c.day;
        let names=self.names().clone();
        for i in self.actors().ids(){
            let a=&self.actors()[i];
            if a.lost||a.outside(){continue;}
            let id=&names[i.0];
            let worn:Vec<_>=self.ledger().in_hand(id).filter(|(_,l)|l.holding.is_some()&&
                c.usage.rules.get(&l.resource).is_some_and(|r|r.days)&&l.holding.as_deref()==c.wearable(l)&&
                l.wear.is_none_or(|(_,d)|d<day)).map(|(key,_)|(id.clone(),key.clone(),1)).collect();
            if !worn.is_empty(){
                self.use_pieces(c,id,vec![],&worn)?;
                self.metrics.dressed+=worn.len() as u64;
            }
        }
        Ok(())
    }

    // 只由取走待结算活动的写口调用。在低温处入睡都会受寒，睡在自家才能用炉火抵消。
    // 家中按实际睡眠与炉火区间的交集共享余热。
    pub(crate) fn warm_rest(&mut self,c:&County,id:&str,start:i64,elapsed:i64)->Result<crate::body::afflict::AfflictOutcome,Refusal>{
        use crate::body::afflict::AfflictOutcome::Settled;
        let a=&self.actors()[id];
        if a.outside()||a.on_road().is_some()||elapsed<=0{return Ok(Settled);}
        let town=c.climate_site(a.site()).ok_or(UNKNOWN)?;
        let h=&c.usage.home;
        let warmth=c.season(town,start/c.day).map(|(_,s)|&s["warmth"]).filter(|w|w.is_number()).ok_or(UNKNOWN)?;
        let warmth=fixed(warmth,UNIT);
        if warmth>=h.comfort{return Ok(Settled);}
        let Some(index)=a.body.needs.iter().position(|n|n.id==h.energy_need) else{return Ok(Settled)};
        let rate=a.body.needs[index].asleep;
        let dressed=self.ledger().carried(id).any(|l|l.holding.is_some()&&l.holding.as_deref()==c.wearable(l)
            &&c.usage.rules.get(&l.resource).is_some_and(|r|r.days));
        let extra=h.extra(rate,warmth,dressed,elapsed,c.day).ok_or(UNKNOWN)?;
        if extra<=0{return Ok(Settled);}
        if a.home.as_ref()!=Some(a.site()){
            let outcome=self.chill(c,id,index,extra)?;
            self.notice(c,id,"notice_cold","",0);
            return Ok(outcome);
        }
        let owner=a.body.household.first().map_or(id,String::as_str).to_owned();
        let end=start+elapsed;
        let (from,until)=self.hearth(&owner).unwrap_or((start,start));
        let shared=(until.min(end)-from.max(start)).max(0);
        if shared==elapsed{return Ok(Settled);}
        // 已经有家人点过火时，不为此前的冷时段补烧，也不把余火倒推至入睡时。
        let prior=(from.min(end)-start).max(0);
        let mut left=elapsed-shared-prior;
        let mut fire=Vec::new();
        let mut coverage=Vec::new();
        for (key,l) in self.ledger().within(&owner,a.site()){
            if left<=0{break;}
            if !l.spendable||l.place.is_none(){continue;}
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
            let outcome=self.chill(c,id,index,extra-offset)?;
            self.notice(c,id,"notice_cold","",0);
            return Ok(outcome);
        }
        Ok(Settled)
    }
}
impl Household{
    pub(crate) fn max_burn(&self,c:&County)->i64{
        self.fuels.keys().filter_map(|name|self.minutes(c,name)).max().unwrap_or_default()
    }
    fn minutes(&self,c:&County,name:&str)->Option<i64>{
        let time=self.energy(c,name)?*i128::from(self.efficiency)*i128::from(c.day)/(i128::from(self.heat_kj)*i128::from(UNIT));
        i64::try_from(time).ok().filter(|t|*t>0)
    }
    // 睡眠额外耗能与低于舒适线的幅度成正比，衣物按比例减免。末位四舍五入。
    fn extra(&self,rate:i64,warmth:i64,dressed:bool,elapsed:i64,day:i64)->Option<i64>{
        let lack=(self.comfort-warmth).clamp(0,self.comfort);
        let bare=if dressed{UNIT-self.clothing}else{UNIT};
        let num=[self.cold_fraction,lack,bare,elapsed].iter().try_fold(i128::from(rate),|n,&k|n.checked_mul(k.into()))?;
        let den=[UNIT,UNIT,day].iter().try_fold(i128::from(self.comfort),|n,&k|n.checked_mul(k.into()))?;
        i64::try_from(num.checked_add(den/2)?/den).ok()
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
    let ambient=fixed(&c.season(town,c.at/c.day).unwrap().1["warmth"],UNIT);
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let fuel=src.product.clone();
    let field=Source::Field(src.unit.clone(),src.stock.clone());
    // 将对照副本的一根燃料热量折合两小时，以便在同一时段覆盖半程或全程。
    c.usage.home.heat_kj=i64::try_from((c.usage.home.energy(&c,&fuel).unwrap()*i128::from(c.usage.home.efficiency)*12+i128::from(UNIT/2))/i128::from(UNIT)).unwrap();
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
    c.usage.home.comfort=UNIT;
    let none=run(&c,0,false);
    let part=run(&c,1,false);
    let full=run(&c,2,false);
    let interrupted=run(&c,2,true);
    println!("THERMAL base={baseline:?} no_fuel={none:?} partial={part:?} full={full:?} interrupted={interrupted:?}");
    assert_eq!((none.1,part.1,full.1,interrupted.1),(0,1,2,1));
    assert!(none.0>part.0&&part.0>full.0&&full.0==baseline.0);
}

#[cfg(test)]
#[test]
fn heating_is_exact_at_half_units_and_refuses_bad_shares(){
    let row=serde_json::json!({"fuels":{"res_wood":16000},"energyNeed":"bneed_satiety","heatKj":24000,
        "coldFraction":0.25,"clothing":0.5,"comfort":0.8,"efficiency":0.22});
    let h:Household=serde_json::from_value(row.clone()).unwrap();
    assert_eq!([h.cold_fraction,h.clothing,h.comfort,h.efficiency],[UNIT/4,UNIT/2,UNIT/5*4,UNIT/50*11]);
    // 1497600×0.25×(1−0.1123/0.8)×0.5×400÷1440＝44700.5，恰在半值。二进制浮点会落到 44700。
    let warmth=fixed(&serde_json::json!(0.1123),UNIT);
    assert_eq!(h.extra(1497600,warmth,true,400,1440),Some(44701));
    assert_eq!(h.extra(1497600,warmth,false,400,1440),Some(89401));
    // 不低于舒适线不耗能。再冷也只计到全额。
    assert_eq!(h.extra(1497600,h.comfort,false,400,1440),Some(0));
    assert_eq!(h.extra(1440,-UNIT,false,400,1440),Some(100));
    assert_eq!(h.extra(i64::MAX,0,false,i64::MAX,1),None);
    for value in [serde_json::json!("0.5"),serde_json::json!(null)]{
        let mut bad=row.clone();
        bad["comfort"]=value;
        assert!(serde_json::from_value::<Household>(bad).is_err());
    }
}

#[cfg(test)]
#[test]
fn sleeping_without_a_hearth_is_never_warmer_than_a_cold_home(){
    use crate::{day0::Day0,game::Action};
    use std::path::Path;
    #[derive(Clone,Copy,PartialEq,Debug)]
    enum Bed{Home,Outdoors,Homeless}
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    // 只有玩家的身体会重塑，三种睡处都用同一个玩家开局。
    let row=&day.initial.opening[0];
    let (place,lodge)=(row["slots"]["place"][0].as_str().unwrap(),&row["slots"]["lodge"]);
    let slot=lodge.as_array().unwrap().iter().position(|v|*v==c.homes[place][0]).unwrap();
    let birth=serde_json::json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":slot,"species":0,"origin":0}});
    let id=c.avatar.clone();
    let open=|c:&County|{
        let mut g=Game::new(c);
        assert_eq!(g.act(c,&day.initial.opening,&birth)["result"],"ok");
        g
    };
    let a=open(&c);
    let a=&a.actors()[&id];
    let home=a.home.clone().unwrap();
    assert_eq!(a.site(),&home);
    let holder=a.body.household.first().unwrap_or(&id).clone();
    let town=c.places[&home].town.clone().unwrap();
    let (out,cell)=c.places.iter().filter(|(k,p)|**k!=home&&p.structure.is_none()&&p.town.as_ref()==Some(&town))
        .find_map(|(k,_)|Some((k.clone(),c.walk(&home,a.pos(),k,c.at,a.body.speed).ok()?.1))).unwrap();
    let ambient=fixed(&c.season(&town,c.at/c.day).unwrap().1["warmth"],UNIT);
    let src=c.sources.values().flatten().find(|s|c.usage.home.fuels.contains_key(&s.product)).unwrap();
    let fuel=src.product.clone();
    let field=Source::Field(src.unit.clone(),src.stock.clone());
    let run=|c:&County,bed:Bed,wood:i128|{
        let mut g=open(c);
        if wood>0{
            g.post(c,&[Leg{from:field.clone(),resource:fuel.clone(),qty:wood,to:Some((holder.clone(),Some(home.clone())))}]).unwrap();
        }
        match bed{
            Bed::Home=>{}
            Bed::Outdoors=>g.land(c,&id,out.clone(),cell.clone(),None),
            Bed::Homeless=>{
                g.terminate(c,&id).unwrap();
                let r=g.actors()[&id].reshape.clone().unwrap();
                let parts=r.shown(c,&g,&home);
                let full=std::array::from_fn(|i|parts["parts"][i]["need"].as_str().unwrap().parse().unwrap());
                g.minute+=1;
                g.apply_reshape(c,&id,&[],r,full,true,false).unwrap();
                assert!(g.actors()[&id].home.is_none());
            }
        }
        let end=g.minute+480;
        g.begin(c,&id,Action::Sleep,end).unwrap();
        g.advance(c,end,None).unwrap();
        assert!(!g.actors()[&id].lost);
        // 饿到头的部分会溢入下一级亏空，沿溢出链合计实际欠下的能量。
        let needs=&g.actors()[&id].body.needs;
        let mut link=Some(&c.usage.home.energy_need);
        let mut debt=0;
        while let Some(n)=link.and_then(|k|needs.iter().find(|n|n.id==*k)){
            debt+=i128::from(n.severity)*i128::from(n.reserve)/i128::from(UNIT);
            link=n.overflow.as_ref();
        }
        let cold=g.events.iter().filter(|e|e["code"]=="notice_cold"&&e["actor"]==id).count();
        let burned=g.metrics.combustion.iter().filter(|x|x.1==holder||x.1==id).map(|x|x.3).sum::<i128>();
        let orders=g.actors()[&id].recall.wants.iter().filter(|(k,_)|c.products.fuel[k.0]).count();
        (debt,burned,cold,orders)
    };
    let wood=480/c.usage.home.minutes(&c,&fuel).unwrap()+1;
    let nights=[(Bed::Home,0),(Bed::Home,wood.into()),(Bed::Outdoors,wood.into()),(Bed::Homeless,wood.into())];
    c.usage.home.comfort=ambient;
    let mild=nights.map(|(bed,n)|run(&c,bed,n));
    assert!(mild.iter().all(|r|(r.1,r.2,r.3)==(0,0,0)),"{mild:?}");
    c.usage.home.comfort=UNIT;
    let winter=nights.map(|(bed,n)|run(&c,bed,n));
    println!("COLD-SLEEP mild={mild:?} winter={winter:?}");
    // 同一张床只改舒适线，差额就是受寒多耗的能量。
    let [bare,heated,outdoors,homeless]:[i128;4]=std::array::from_fn(|i|winter[i].0-mild[i].0);
    assert!(bare>0&&heated==0);
    assert!(outdoors>=bare&&homeless>=bare,"{outdoors} {homeless} {bare}");
    assert_eq!((winter[0].1,winter[0].2,winter[0].3),(0,1,0));
    assert!(winter[1].1>0&&winter[1].2==0);
    // 屋里有柴也不替外宿的人烧，也不替他挂补柴单。
    for night in &winter[2..]{assert_eq!((night.1,night.2,night.3),(0,1,0));}
    // 站点不属任何镇时取邻近镇的气候，不能因此免寒。
    c.places.get_mut(&out).unwrap().town=None;
    assert_eq!(c.climate_site(&out),Some(town.as_str()));
    assert_eq!(run(&c,Bed::Outdoors,0),winter[2]);
}

#[cfg(test)]
#[test]
fn only_autonomous_residents_request_replacements_after_cold_and_breakage(){
    use crate::{day0::Day0,game::Action};
    use std::path::Path;
    let mut c=County::take(&mut Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()).unwrap();
    c.usage.home.comfort=UNIT;
    let id=c.residents.iter().filter(|(_,r)|!r.body.household.is_empty())
        .max_by_key(|(_,r)|r.body.capacity).unwrap().0;
    for autonomous in [false,true]{
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().filter(|k|!autonomous||*k!=id).cloned().collect()).unwrap();
        let actor=&g.actors()[id];
        assert_eq!(actor.autonomous.is_some(),autonomous);
        assert_eq!(actor.home.as_ref(),Some(actor.site()));
        assert!(!g.ledger().within(&actor.body.household[0],actor.site()).any(|(_,l)|c.usage.home.fuels.contains_key(&l.resource)));
        let orders=|g:&Game|g.actors()[id].recall.wants.iter().filter(|(k,_)|c.products.fuel[k.0]).count();
        assert_eq!(orders(&g),0);
        let end=g.minute+60;
        g.begin(&c,id,Action::Sleep,end+1).unwrap();
        g.advance(&c,end,None).unwrap();
        // 自主居民的私人体感不向玩家广播，用同段睡眠多耗的能量核验受寒。
        let energy=|b:&crate::body::Body|b.needs.iter().find(|n|n.id==c.usage.home.energy_need).unwrap().severity;
        let baseline=energy(&g.actors()[id].body_at(&c,end));
        g.interrupt(&c,id).unwrap();
        let cold=usize::from(energy(&g.actors()[id].body)>baseline);
        let burned=g.metrics.combustion.len();
        if autonomous{assert_eq!((burned,cold,orders(&g)),(0,1,1));}
        else{assert_eq!((burned,cold,orders(&g)),(0,1,0));}

        let (key,l)=g.ledger().in_hand(id).find(|(_,l)|c.usage.rules.get(&l.resource).is_some_and(|r|r.days)
            &&l.holding.is_some()&&l.holding.as_deref()==c.wearable(l)).unwrap();
        let good=c.products.id[&l.resource];
        let requested=|g:&Game|g.actors()[id].recall.wants.iter().any(|(k,_)|*k==good);
        assert!(!requested(&g));
        let per=c.usage.rules[&l.resource].per;
        let days=(l.wear.map_or(c.scale,|w|w.0)+per-1)/per;
        let piece=[(id.clone(),key.clone(),1)];
        for _ in 0..days{
            g.minute+=c.day;
            g.use_pieces(&c,id,vec![],&piece).unwrap();
        }
        assert!(g.ledger().lot(id,&piece[0].1).is_none());
        assert_eq!(requested(&g),autonomous);
    }
}
