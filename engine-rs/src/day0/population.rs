use super::{catalog::Catalog,places::{land,Geography},stock::*,world::*,Context,Error,ensure};
use crate::{body::Table,growth::Growth};
use serde_json::{Value,json};
use std::collections::BTreeSet;

pub(super) struct Population{
    pub births:Value,pub residents:Value,pub growth:Value,pub motion:Value,
    pub usage:Value,pub visitors:Value,pub book:Accounts,pub menu:Value,pub templates:Value,
    pub opening_stock:Vec<Value>,
}
impl World<'_>{
    pub fn avatar(&self)->Result<String,Error>{
        let prefix=self.dim("person")?["entity"].field("idPrefix",|v|text(&v[0])).at("person.entity")?;
        let people=self.table("person")?;
        let mut i=1;
        loop{
            let id=format!("{prefix}{i}");
            if people.get(&id).is_none(){return Ok(id);}
            i+=1;
        }
    }
    fn calendar(&self,person:&Value)->Result<Option<&str>,Error>{
        let Some(kind)=self.dim("person")?["dimensions"]["culture"]["kind"].as_str() else{return Ok(None)};
        let (Some(doc),Some(culture))=(self.dims.get(kind),person["culture"].as_str()) else{return Ok(None)};
        let Some(id)=doc["rows"][culture]["calendar"].as_str() else{return Ok(None)};
        Ok(self.vocab("calendar")?.get(id).map(|_|id))
    }
    fn market<'a>(&'a self,geo:&'a Geography,seat:&str)->Result<Option<&'a str>,Error>{
        let Some(mut org)=geo.orgs.get(seat).map(String::as_str) else{return Ok(None)};
        let kinds=self.read_rule("economyLedger","marketFacilityTypes",list)?;
        let mut seen=BTreeSet::new();
        loop{
            ensure(seen.insert(org),format_args!("org.{org}: circular polity"))?;
            let row=self.row("org",org)?;
            if let Some((id,_))=obj(&geo.places)?.iter().find(|(_,v)|v["town"]==row["seat"]&&kinds.contains(&v["facility"])){return Ok(Some(id));}
            let Some(parent)=row["parent"].as_str() else{return Ok(None)};
            org=parent;
        }
    }
    fn money(&self,org:&Value)->Result<Option<(String,i64)>,Error>{
        self.read_rule("economyLedger","residentMoney",|rule|{
            let Some(funds)=org[rule.text("fundsDimension")?].as_object() else{return Ok(None)};
            let Some((coin,_))=funds.iter().find(|(_,n)|n.as_i64().is_some_and(|v|v>0)) else{return Ok(None)};
            let seat=org.text("seat")?;
            let water=&self.row("place",seat)?["waterAccess"];
            let count=if water.as_array().is_some_and(|v|v.contains(&rule["waterAccess"])){rule.int("waterAccessCount")?}
                else{org.text("orgKind").and_then(|kind|rule["byOrgKind"].int(kind)).at("byOrgKind")?};
            Ok(Some((coin.clone(),count)))
        })
    }
    fn memory(&self,geo:&Geography,c:&Catalog,home:&str,owner:&str,species:&str,lots:&[Value])->Result<Value,Error>{
        let mut memo=json!({});
        let saw=|v:Value|json!({"got":self.at,"v":v,"via":"saw"});
        let purpose=self.read_rule("social","outfit",|v|v.text("purpose"))?;
        let mut goods=json!({});
        let mut tries=json!({});
        for (res,n) in totals(lots)?{
            let it=c.good(&res)?;
            goods[&res][purpose]=json!(n.to_string());
            for need in it["supply"].obj(species).at(format_args!("{res}: supply"))?.keys(){
                tries[need]=json!({"item":it["item"],"won":0,"lost":0});
            }
        }
        memo[home][format!("goods.{owner}")]=saw(goods);
        memo[home]["tries"]=saw(tries);
        for point in geo.place(home)?.list("points")?{
            let site=text(point)?;
            if let Some(src)=geo.sources[site].as_array(){
                let stock=src.iter().map(|v|Ok((v.text("stock")?.to_owned(),v["qty"].clone()))).collect::<Result<_,Error>>()?;
                memo[site]["stock"]=saw(Value::Object(stock));
            }
        }
        Ok(memo)
    }
    fn knowledge(&self,geo:&Geography,town:&str,home:&str)->Result<BTreeSet<String>,Error>{
        let places=self.table("place")?;
        let mut known=BTreeSet::from([town.to_owned(),home.to_owned()]);
        for (id,p) in obj(&geo.places)?{
            if p["town"]==town&&p["landmark"]==true{known.insert(id.clone());}
        }
        for road in &geo.roads{
            for (a,b) in [("from","to"),("to","from")]{
                if road[a]!=town{continue;}
                let other=road.text(b).at("routes")?;
                if places.get(other).is_some(){known.insert(other.into());}
            }
        }
        Ok(known)
    }
    pub(super) fn adult(&self,p:&Value)->Result<bool,Error>{
        Ok(self.term("life_stage",self.stage(p)?.text("stage").at("life.stages")?)?["adult"]==true)
    }
    fn origins(&self)->Result<Vec<&str>,Error>{
        let mut origins=vec![];
        for (id,row) in obj(self.table("person")?)?{
            if row["homePlace"].is_string(){continue;}
            let Some(k)=row["origin"].as_str() else{continue};
            let origin=self.term("origin",k).at(format_args!("person.{id}"))?;
            if let Some(gate)=origin["gate"].as_str(){
                if self.get("playerOrigins",gate)?!=true{continue;}
            }
            ensure(origin["placeFilter"].is_null()&&origin.list("grants").at(format_args!("origin.{k}"))?.is_empty(),
                format_args!("origin.{k}: unsupported origin filter or grant"))?;
            origins.push(id.as_str());
        }
        Ok(origins)
    }
    // 商队按整份行装雇脚夫。席位上的人背不动，就由同一人群里的下一位应募者顶上，体格仍按人群分布抽取。
    // 一直没有背得动的人时留下首位，由商路校验按原规则拒载。
    fn recruit(&self,id:&str,seat:&Value,load:i128,growth:&Value,motion:&Value)->Result<Value,Error>{
        const APPLICANTS:usize=256;
        let sp=seat.text("species")?;
        let mut trial:Growth=serde_json::from_value(growth.clone()).at("growth")?;
        let moving=int(&motion[sp]["values"][0][0]).at(format_args!("species.{sp}: motion"))?;
        let applicant=|n:usize|self.instantiate(&if n==0{id.to_owned()}else{format!("{id}|{n}")},seat,sp);
        for n in 0..APPLICANTS{
            let p=applicant(n)?;
            trial.people=vec![serde_json::from_value(self.profile(id,&p,growth)?).at("growth profile")?];
            let (_,capacity,_)=trial.rates(Some(0),self.at,None,self.scale,|_,_,_,_,_|{}).ok_or("missing growth profile")?;
            if load<=i128::from(mul(capacity,moving)?){return Ok(p);}
        }
        applicant(0)
    }
    // 新人开局的动作，即成效中含有 create 原语的那一条。
    fn birth<'a>(&self,actions:&'a Value)->Result<(&'a String,&'a Value),Error>{
        for (id,r) in obj(actions)?{
            for e in r["effects"]["success"].as_array().into_iter().flatten(){
                let family=e.text("family").at(format_args!("action {id}"))?;
                if self.dim("_effects")?[family].list("outputs").at(format_args!("_effects.{family}"))?.iter().any(|p|p["op"]=="create"){return Ok((id,r));}
            }
        }
        Err("actions: missing birth action with create output".into())
    }
    // 住家所属的最近一级备用物资辖区。
    fn unit_of(&self,home:&str)->Result<String,Error>{
        let level=self.get("simTiers","unitAdminLevel")?;
        for k in self.chain(home)?{
            if self.row("place",k)?["regionLevel"]==*level{return Ok(k.to_owned());}
        }
        Err(format!("place.{home}: no reserve jurisdiction").into())
    }
    pub fn population(&self,geo:&Geography,c:&Catalog,avatar:&str,species:&BTreeSet<&str>,actions:&Value)->Result<Population,Error>{
        let playable=self.playable()?;
        let origins=self.origins()?;
        let rows=self.table("person")?;
        let seats:Vec<_>=geo.homes.keys().collect();
        let mut lodges:Vec<_>=geo.homes.values().flatten().collect();
        lodges.sort();
        let lodge=lodges.first().ok_or("place: no open lodging")?.as_str();
        let allow:Vec<Vec<_>>=geo.homes.values().map(|homes|lodges.iter().enumerate()
            .filter_map(|(i,h)|homes.contains(h).then_some(i)).collect()).collect();
        let (act,action)=self.birth(actions)?;
        let menu=json!({"act":act,"actionId":act,"group":action["menu"]["group"],"numbers":{},
            "slots":{"place":seats,"lodge":lodges,"species":playable,"origin":origins},
            "cascade":{"lodge":{"by":"place","allow":allow}}});
        let mut growth=self.growth()?;
        let mut motion=json!({});
        let mut ceilings=Table::new();
        for &sp in species{
            motion[sp]=self.motion(sp,&growth)?;
            ceilings.insert(sp.to_owned(),self.ceiling(&growth,sp)?);
        }
        let ceiling=|sp:&str|lookup(&ceilings,"species",sp);
        let mut houses=Table::<Vec<String>>::new();
        let mut people=Table::new();
        let mut profiles=vec![];
        for (id,r) in obj(rows)?{
            let Some(home)=r["homePlace"].as_str() else{continue};
            let holder=r["household"].as_str().unwrap_or(id);
            houses.entry(holder.to_owned()).or_default().push(id.clone());
            if geo.places.get(home).is_none(){self.row("place",home).at(format_args!("person.{id}: homePlace"))?;continue;}
            let p=self.instantiate(id,r,r.text("species").at(format_args!("person.{id}"))?)?;
            profiles.push(self.profile(id,&p,&growth)?);
            people.insert(id.clone(),p);
        }
        let routes=self.read_rule("economyLedger","externalMarkets",list)?;
        let mut outsiders=Table::new();
        for route in routes{
            let mut enlist=||{
                let spec:crate::game::caravan::Route=serde_json::from_value(route.clone())?;
                let mut load=0i128;
                for (name,&n) in &spec.loadout().ok_or("invalid cargo quantity")?{load+=i128::from(c.good(name)?.int("mass").at(name)?)*i128::from(n);}
                for passenger in route.list("party")?{
                    let id=passenger.text("id").at("party")?;
                    let p=self.recruit(id,passenger,load,&growth,&motion).at(format_args!("party.{id}"))?;
                    ensure(rows.get(id).is_none()&&id!=avatar,format_args!("party.{id}: already a county person"))?;
                    ensure(self.adult(&p)?,format_args!("party.{id}: not an adult"))?;
                    ensure(outsiders.insert(id.to_owned(),p).is_none(),format_args!("party.{id}: duplicate traveller"))?;
                }
                Ok::<_,Error>(())
            };
            enlist().at("economyLedger.externalMarkets")?;
        }
        for (id,p) in &outsiders{profiles.push(self.profile(id,p,&growth)?);}
        let mut candidates=vec![];
        for &sp in &playable{
            for &id in &origins{
                let p=self.instantiate(avatar,self.row("person",id)?,sp)?;
                profiles.push(self.profile(avatar,&p,&growth)?);
                candidates.push((sp,id,p));
            }
        }
        // 可选出身不是已经在县内的居民，按模板另存，运行时共用同一套成长计算。
        let (residents_end,outsiders_end)=(people.len(),people.len()+outsiders.len());
        growth["people"]=json!(profiles);
        let g:Growth=serde_json::from_value(growth.clone()).at("growth")?;
        // 来客档案随入境模板保存，装配时按原次序接回在籍居民之后。
        growth["people"]=json!(profiles[..residents_end]);
        growth["avatars"]=json!(profiles[outsiders_end..]);
        let mut book=Accounts::public(self,geo,c)?;
        let mut usage=c.usage.clone();
        usage["stems"][avatar]=json!(self.stem(avatar)?);
        let mut offers=vec![];
        let mut newcomer=Stock::new();
        let endow=self.get("economyLedger","endowment")?;
        let outfit=self.get("social","outfit")?;
        let core=self.get("reshape","core")?;
        let core_count=self.read_rule("reshape","core",|v|v.int("count"))?;
        let core_resource=self.read_rule("reshape","core",|v|v.text("resource"))?;
        let mut next=book.serial;
        for ((sp,id,p),(index,profile)) in candidates.into_iter().zip(profiles.iter().enumerate().skip(outsiders_end)){
            let mut offer=||{
                let (mut body,daily,_)=self.anatomy(avatar,&p,&g,index,profile,&motion[sp])?;
                body["profile"]=json!(index);
                let mut props=json!({});
                for k in ["attributes","sex","birthMinute","species","lifespanYears","adultMassKg"]{props[k]=p[k].clone();}
                let mut created=json!({(avatar):{"kind":"person","template":id,"props":props}});
                let key=outfit.text("originDimension").at("social.outfit")?;
                let origin=self.term("origin",p.text(key)?)?;
                let mut own=Accounts{serial:book.serial,..Default::default()};
                if let Some(n)=origin[endow.text("moneyField").at("economyLedger.endowment")?].as_i64().filter(|&n|n>0){
                    let coin=endow.text("coinField").at("economyLedger.endowment").and_then(|k|origin.text(k))?;
                    own.grant(self,avatar,&endow["purpose"],coin,n,None,None)?;
                }
                own.grant(self,avatar,&core["purpose"],core_resource,core_count,None,None)?;
                let mut kit=outfit.text("itemsField").at("social.outfit").and_then(|k|origin.list(k))?.to_vec();
                kit.extend_from_slice(self.term("starter_kit",outfit.text("baseKit").at("social.outfit")?)?.list("items").at("starter_kit")?);
                let bulk=own.kit(self,c,avatar,&kit,None,Some(&mut body),&mut created)?;
                for (res,n) in bulk{own.grant(self,avatar,&outfit["purpose"],&res,n,None,None)?;}
                next=next.max(own.serial);
                book.taken.extend(own.taken.iter().cloned());
                let mut max=totals(&own.lots)?;
                for (k,n) in self.stores(c,avatar,None,&[(sp,ceiling(sp)?)],true)?{add(&mut max,&k,n);}
                for (k,n) in max{let top=newcomer.entry(k).or_default();*top=(*top).max(n);}
                for (res,n) in self.stores(c,avatar,None,&[(sp,&daily)],false)?{
                    own.grant(self,avatar,&outfit["purpose"],&res,n,None,Some(lodge))?;
                }
                push(&mut body,"holdings",json!({"kind":self.get("control","seatKind")?,"subject":avatar,"template":id}))?;
                offers.push((sp,id,body,created,own));
                Ok::<_,Error>(())
            };
            offer().at(format_args!("opening person.{id} as species.{sp}"))?;
        }
        book.serial=next;
        let root=text(&self.dim("place")?["gridSpaces"][0]["root"]).at("place.gridSpaces.0.root")?;
        let unissued=self.get("economyLedger","unmaterialized")?;
        let claim=unissued.text("claimPrefix").at("economyLedger.unmaterialized")?;
        let lodge_kind=&self.get("social","stow")?["lodgeKind"];
        book.abandoned.insert(root.to_owned());
        let mut opening_reserve=Accounts::default();
        opening_reserve.reserve(self,root,unissued.text("openLot").at("economyLedger.unmaterialized")?,newcomer.clone())?;
        let mut births=json!({});
        for (sp,id,body,created,mut own) in offers{
            let mut remaining=newcomer.clone();
            for (res,n) in totals(&own.lots)?{add(&mut remaining,&res,-n);}
            own.reserve(self,root,&format!("{claim}{avatar}"),remaining)?;
            let calendar=self.calendar(self.row("person",id)?)?;
            for (seat,homes) in &geo.homes{
                for home in homes{
                    let mut body=body.clone();
                    push(&mut body,"holdings",json!({"kind":lodge_kind,"subject":home,"template":null}))?;
                    let mut created=created.clone();
                    created[avatar]["props"]["birthplace"]=json!(seat);
                    let mut lots=own.lots.clone();
                    for lot in &mut lots{if lot["place"].is_string(){lot["place"]=json!(home);}}
                    births[seat][home][sp][id]=json!({"body":body,"created":created,"subject":avatar,"calendar":calendar,
                        "spot":geo.place(home)?["landing"],"lots":lots});
                }
            }
        }
        let (seat,homes)=geo.homes.iter().next().ok_or("place: no open settlement (genOpen)")?;
        let home=homes.first().ok_or_else(||format!("place.{seat}: open settlement without lodging"))?;
        let templates=births[seat][home].clone();
        let mut residents=json!({});
        let mut daily=Table::new();
        let mut reserve=Table::<Stock>::new();
        let clothing=c.usage["home"].list("apparel").at("economyLedger.householdUse")?;
        for ((i,(id,p)),profile) in people.iter().enumerate().zip(&profiles){
            let mut settle=||{
                let sp=p.text("species")?;
                let home=p.text("homePlace")?;
                let site=geo.place(home).at("homePlace")?;
                let town=site.text("town").at(format_args!("place.{home}"))?;
                let org=self.row("org",geo.org(town)?)?;
                let (mut body,rates,wake)=self.anatomy(id,p,&g,i,profile,&motion[sp])?;
                let loose=book.kit(self,c,id,clothing,None,Some(&mut body),&mut Value::Null)?;
                ensure(loose.is_empty(),format_args!("economyLedger.householdUse.apparel: not wearable {:?}",loose.keys()))?;
                daily.insert(id.clone(),rates);
                if let Some((coin,n))=self.money(org)?{
                    if self.adult(p)?{book.grant(self,id,&endow["purpose"],&coin,n,None,None)?;}
                    else{add(reserve.entry(self.unit_of(home)?).or_default(),&coin,n);}
                }
                usage["stems"][id]=json!(self.stem(id)?);
                residents[id]=json!({"home":home,"place":home,"pos":land(self.seed,id,self.at,site)?,
                    "calendar":self.calendar(p)?,"body":body,"market":self.market(geo,town)?,"known":self.knowledge(geo,town,home)?,
                    "wants":[],"memory":{},"settlement":org["orgKind"],"buffer":self.buffer(p)?,"since":self.at,"wake":wake});
                Ok::<_,Error>(())
            };
            settle().at(format_args!("person.{id}"))?;
        }
        let order=self.read_rule("gen","householdOrderDims",|v|list(v)?.iter().map(text).collect::<Result<Vec<_>,Error>>())?;
        let home_items=self.home_kit()?.list("items").at("starter_kit")?;
        let crop=&self.get("growth","crop")?["kind"];
        for (holder,members) in houses{
            let household=||{
                let mut ranked=vec![];
                for id in members{
                    let row=self.row("person",&id)?;
                    let rank=order.iter().map(|k|row.int(k)).collect::<Result<Vec<_>,Error>>().at(format_args!("person.{id}"))?;
                    ranked.push((rank,id,row));
                }
                ranked.sort_by(|a,b|(&a.0,&a.1).cmp(&(&b.0,&b.1)));
                let (_,head,first)=ranked.first().ok_or("empty household")?;
                let home=first.text("homePlace").at(format_args!("person.{head}"))?;
                let unit=self.unit_of(home)?;
                let active=people.contains_key(head);
                let kind=if active{residents[head]["settlement"].as_str()}else{None};
                let mut upper=vec![];
                for (_,id,row) in &ranked{
                    let sp=row.text("species").at(format_args!("person.{id}"))?;
                    upper.push((sp,ceiling(sp)?));
                }
                let mut max=self.stores(c,&holder,kind,&upper,true)?;
                let mut kit=home_items.to_vec();
                let mut farms=false;
                if active{
                    let town=&geo.place(home)?["town"];
                    for s in obj(&geo.sources)?.values().filter_map(Value::as_array).flatten().filter(|s|s["kind"]==*crop){
                        if geo.places[s.text("unit")?]["town"]==*town{farms=true;break;}
                    }
                }
                if farms{kit.extend_from_slice(c.usage["home"].list("implements").at("economyLedger.householdUse")?);}
                for item in &kit{add(&mut max,item.text("item").and_then(|id|c.resource(id)).at("household kit")?,item.int("n").at("household kit")?);}
                let mut extra=Stock::new();
                for (_,id,row) in &ranked{
                    ensure(active==people.contains_key(id),format_args!("person.{id}: household spanning active tier"))?;
                    for (res,n) in row["genesisStock"].as_object().into_iter().flatten(){
                        if n.is_number(){
                            let n=int(n).at(res).at(format_args!("person.{id}: genesisStock"))?;
                            add(&mut extra,res,n);add(&mut max,res,n);
                        }
                    }
                }
                if active{
                    let first=book.lots.len();
                    let mut stores=book.kit(self,c,&holder,&kit,Some(home),None,&mut Value::Null)?;
                    let mut actual=vec![];
                    for (_,id,row) in &ranked{actual.push((row.text("species")?,lookup(&daily,"resident",id)?));}
                    for (res,n) in self.stores(c,&holder,kind,&actual,false)?.into_iter().chain(extra){add(&mut stores,&res,n);}
                    for (res,n) in stores{book.grant(self,&holder,&outfit["purpose"],&res,n,None,Some(home))?;}
                    let lots=&book.lots[first..];
                    for (res,n) in totals(lots)?{add(&mut max,&res,-n);}
                    for (_,id,row) in &ranked{
                        let place=row.text("homePlace").at(format_args!("person.{id}"))?;
                        let body=&mut residents[id]["body"];
                        if row["household"].is_string(){
                            let role=if id==head{"householdHeadKind"}else{"householdMemberKind"};
                            push(body,"holdings",json!({"kind":self.get("gen",role)?,"subject":holder,"template":null}))?;
                        }
                        push(body,"holdings",json!({"kind":self.get("gen","residesKind")?,"subject":place,"template":null}))?;
                        residents[id]["memory"]=self.memory(geo,c,place,&holder,row.text("species")?,lots)?;
                    }
                }
                let pool=reserve.entry(unit).or_default();
                for (res,n) in max{ensure(n>=0,format_args!("underfunded {res}"))?;add(pool,&res,n);}
                Ok::<_,Error>(())
            };
            household().at(format_args!("household {holder}"))?;
        }
        let resident_lot=unissued.text("residentLot").at("economyLedger.unmaterialized")?;
        for (unit,stock) in reserve{book.reserve(self,&unit,resident_lot,stock)?;}
        let mut visitors=json!({});
        let mut rations=Table::<(&str,Stock)>::new();
        // 商路上的名号不得与在册组织、人物或已有物主相同。
        let vacant=|book:&Accounts,id:&str|Ok::<_,Error>(self.table("org")?.get(id).is_none()&&rows.get(id).is_none()&&book.lots.iter().all(|l|l["owner"]!=id));
        for (k,route) in routes.iter().enumerate(){
            let mut admit=||{
                let node=route.text("node")?;
                ensure(vacant(&book,node)?,format_args!("node: {node} already in use"))?;
                let mut cargo=vec![];
                for (name,n) in route.obj("warehouse")?{
                    ensure(int(n).at(name).at("warehouse")?>0,format_args!("warehouse: {name}: expected positive quantity, found {n}"))?;
                    cargo.push(json!({"item":c.good(name).at("warehouse")?["item"],"n":n}));
                }
                for (name,qty) in book.kit(self,c,node,&cargo,None,None,&mut Value::Null)?{
                    book.grant(self,node,&outfit["purpose"],&name,qty,None,None)?;
                }
                let gate=route.text("gate")?;
                let dest=route.text("destination")?;
                let market=self.market(geo,dest)?.ok_or_else(||format!("destination: unknown destination market {dest}"))?;
                ensure(geo.place(market)?["town"]==dest,format_args!("destination: {dest} has no market of its own"))?;
                for passenger in route.list("party")?{
                    let id=passenger.text("id").at("party")?;
                    let p=lookup(&outsiders,"traveller",id)?;
                    let sp=p.text("species").at(id)?;
                    let i=residents_end+outsiders.keys().take_while(|key|key.as_str()!=id).count();
                    let profile=profiles.get(i).ok_or("missing growth profile")?;
                    let (body,rates,_)=self.anatomy(id,p,&g,i,profile,&motion[sp])?;
                    rations.insert(id.to_owned(),(sp,rates));
                    usage["stems"][id]=json!(self.stem(id)?);
                    visitors[id]=json!({"profile":profile,"route":k,"place":gate,"pos":land(self.seed,id,self.at,geo.place(gate).at("gate")?)?,"body":body,
                        "market":market,"known":[gate,dest,market],"wants":[],"memory":{},"buffer":self.buffer(p)?,"since":self.at});
                }
                Ok::<_,Error>(())
            };
            admit().at("economyLedger.externalMarkets")?;
        }
        // 外埠每路按一户村民计开局余粮，与县内农户同一条天数和日需口径。
        for route in routes{
            let mut settle=||{
                let home=&route["settlement"];
                let holder=home.text("household").at("settlement")?;
                ensure(vacant(&book,holder)?,format_args!("settlement: household: {holder} already in use"))?;
                let mut members=vec![];
                for v in route.list("party")?{
                    let (sp,rates)=lookup(&rations,"traveller",v.text("id")?)?;
                    members.push((*sp,rates));
                }
                for (res,n) in self.stores(c,holder,home["orgKind"].as_str(),&members,false)?{
                    book.grant(self,holder,&outfit["purpose"],&res,n,None,None)?;
                }
                Ok::<_,Error>(())
            };
            settle().at("economyLedger.externalMarkets")?;
        }
        usage["aged"]=Value::Object(std::mem::take(&mut book.aged));
        usage["taken"]=json!(book.taken);
        Ok(Population{residents,visitors,growth,book,menu,motion,usage,templates,births,opening_stock:opening_reserve.lots})
    }
}
