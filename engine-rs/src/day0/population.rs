use super::{catalog::Catalog,places::{land,Geography},stock::*,world::*};
use crate::{body::{Table,ratio},growth::Growth};
use serde_json::{Value,json};
use std::collections::BTreeSet;

pub(super) struct Population{
    pub births:Value,pub residents:Value,pub growth:Value,pub motion:Value,
    pub usage:Value,pub visitors:Value,pub book:Accounts,pub menu:Value,pub templates:Value,
}
impl World<'_>{
    pub fn avatar(&self)->String{
        let prefix=text(&self.dims["person"]["entity"]["idPrefix"][0]);
        (1..).map(|i|format!("{prefix}{i}")).find(|k|self.table("person").get(k).is_none()).unwrap()
    }
    fn calendar(&self,person:&Value)->Option<&str>{
        let kind=self.dims["person"]["dimensions"]["culture"]["kind"].as_str()?;
        let row=&self.dims.get(kind)?["rows"][person["culture"].as_str()?];
        let id=row["calendar"].as_str()?;
        self.vocab("calendar").get(id).map(|_|id)
    }
    fn market<'a>(&'a self,geo:&'a Geography,seat:&str)->Option<&'a str>{
        let mut org=geo.orgs.get(seat)?.as_str();
        let mut seen=BTreeSet::new();
        loop{
            assert!(seen.insert(org),"circular polity");
            let row=&self.table("org")[org];
            if let Some((id,_))=obj(&geo.places).iter().find(|(_,v)|v["town"]==row["seat"]&&
                list(self.get("economyLedger","marketFacilityTypes")).contains(&v["facility"])){return Some(id);}
            org=row["parent"].as_str()?;
        }
    }
    fn money(&self,org:&Value)->Option<(String,i64)>{
        let rule=self.get("economyLedger","residentMoney");
        let funds=org[text(&rule["fundsDimension"])].as_object()?;
        let coin=funds.iter().find(|(_,n)|n.as_i64().is_some_and(|v|v>0))?.0;
        let water=&self.table("place")[text(&org["seat"])]["waterAccess"];
        let count=if water.as_array().is_some_and(|v|v.contains(&rule["waterAccess"])){&rule["waterAccessCount"]}
            else{&rule["byOrgKind"][text(&org["orgKind"])]};
        Some((coin.clone(),int(count)))
    }
    fn memory(&self,geo:&Geography,c:&Catalog,home:&str,owner:&str,species:&str,lots:&[Value])->Value{
        let mut memo=json!({});
        let saw=|v:Value|json!({"got":self.at,"v":v,"via":"saw"});
        let mut goods=json!({});
        let mut tries=json!({});
        for (res,n) in totals(lots){
            let it=&c.items[&res];
            goods[&res][text(&self.get("social","outfit")["purpose"])]=json!(n.to_string());
            for need in obj(&it["supply"][species]).keys(){
                tries[need]=json!({"item":it["item"],"won":0,"lost":0});
            }
        }
        memo[home][format!("goods.{owner}")]=saw(goods);
        memo[home]["tries"]=saw(tries);
        for point in list(&geo.places[home]["points"]){
            let site=text(point);
            if let Some(src)=geo.sources[site].as_array(){
                let stock=src.iter().map(|v|(text(&v["stock"]).to_owned(),v["qty"].clone())).collect();
                memo[site]["stock"]=saw(Value::Object(stock));
            }
        }
        memo
    }
    fn knowledge(&self,geo:&Geography,town:&str,home:&str)->BTreeSet<String>{
        let mut known=BTreeSet::from([town.to_owned(),home.to_owned()]);
        for (id,p) in obj(&geo.places){
            if p["town"]==town&&p["landmark"]==true{known.insert(id.clone());}
        }
        for road in &geo.roads{
            for (a,b) in [("from","to"),("to","from")]{
                if road[a]==town&&self.table("place").get(text(&road[b])).is_some(){known.insert(text(&road[b]).into());}
            }
        }
        known
    }
    pub(super) fn adult(&self,p:&Value)->bool{
        let rel=|years:&Value|{
            let [n,d]=self.ages(fixed(years));
            ratio(self.at-int(&p["birthMinute"]),n,d)
        };
        let maturity=rel(&self.table("species")[text(&p["species"])]["maturityYears"]);
        let life=rel(&p["lifespanYears"]);
        let stage=list(self.get("life","stages")).iter().rev().find(|r|
            maturity>=fixed(&r["relMaturityMin"])&&life>=fixed(&r["relAgeMin"])).unwrap();
        self.vocab("life_stage")[text(&stage["stage"])]["adult"]==true
    }
    fn origins(&self)->Vec<&str>{
        obj(self.table("person")).iter().filter_map(|(id,row)|{
            if row["homePlace"].is_string(){return None;}
            let k=row["origin"].as_str()?;
            let origin=&self.vocab("origin")[k];
            if origin["gate"].as_str().is_some_and(|g|self.get("playerOrigins",g)!=true){return None;}
            assert!(origin["placeFilter"].is_null()&&list(&origin["grants"]).is_empty(),"unsupported origin filter or grant");
            Some(id.as_str())
        }).collect()
    }
    // 商队按整份行装雇脚夫。席位上的人背不动，就由同一人群里的下一位应募者顶上，体格仍按人群分布抽取。
    // 一直没有背得动的人时留下首位，由商路校验按原规则拒载。
    fn recruit(&self,id:&str,seat:&Value,load:i128,growth:&Value,motion:&Value)->Value{
        const APPLICANTS:usize=256;
        let sp=text(&seat["species"]);
        let mut trial:Growth=serde_json::from_value(growth.clone()).unwrap();
        let moving=int(&motion[sp]["values"][0][0]);
        let applicant=|n:usize|self.instantiate(&if n==0{id.to_owned()}else{format!("{id}|{n}")},seat,sp);
        (0..APPLICANTS).map(applicant).find(|p|{
            trial.people=vec![serde_json::from_value(self.profile(id,p,growth)).unwrap()];
            let (_,capacity,_)=trial.rates(Some(0),self.at,None,self.scale,|_,_,_,_,_|{}).unwrap();
            load<=i128::from(mul(capacity,moving))
        }).unwrap_or_else(||applicant(0))
    }
    pub fn population(&self,geo:&Geography,c:&Catalog,avatar:&str,species:&BTreeSet<&str>,actions:&Value)->Population{
        let playable=self.playable();
        let origins=self.origins();
        let seats:Vec<_>=geo.homes.keys().collect();
        let mut lodges:Vec<_>=geo.homes.values().flatten().collect();
        lodges.sort();
        let allow:Vec<Vec<_>>=seats.iter().map(|&seat|lodges.iter().enumerate()
            .filter_map(|(i,h)|geo.homes[seat].contains(h).then_some(i)).collect()).collect();
        let (act,action)=obj(actions).iter().find(|(_,r)|r["effects"]["success"].as_array().is_some_and(|a|
            a.iter().any(|e|list(&self.dims["_effects"][text(&e["family"])]["outputs"]).iter().any(|p|p["op"]=="create")))).expect("birth action");
        let menu=json!({"act":act,"actionId":act,"group":action["menu"]["group"],"numbers":{},
            "slots":{"place":seats,"lodge":lodges,"species":playable,"origin":origins},
            "cascade":{"lodge":{"by":"place","allow":allow}}});
        let mut growth=self.growth();
        let mut motion=json!({});
        let mut ceilings=Table::new();
        for &sp in species{
            motion[sp]=self.motion(sp,&growth);
            ceilings.insert(sp.to_owned(),self.ceiling(&growth,sp));
        }
        let mut houses=Table::<Vec<String>>::new();
        let mut people=Table::new();
        let mut profiles=vec![];
        for (id,r) in obj(self.table("person")){
            let Some(home)=r["homePlace"].as_str() else{continue};
            let holder=r["household"].as_str().unwrap_or(id);
            houses.entry(holder.to_owned()).or_default().push(id.clone());
            if geo.places.get(home).is_none(){continue;}
            let p=self.instantiate(id,r,text(&r["species"]));
            profiles.push(self.profile(id,&p,&growth));
            people.insert(id.clone(),p);
        }
        let routes=list(self.get("economyLedger","externalMarkets"));
        let mut outsiders=Table::new();
        for route in routes{
            let spec:crate::game::caravan::Route=serde_json::from_value(route.clone()).expect("external market");
            let load:i128=spec.loadout().expect("cargo quantity").iter()
                .map(|(name,&n)|i128::from(int(&c.items[name]["mass"]))*i128::from(n)).sum();
            for passenger in list(&route["party"]){
                let id=text(&passenger["id"]);
                let p=self.recruit(id,passenger,load,&growth,&motion);
                assert!(self.table("person").get(id).is_none()&&id!=avatar&&self.adult(&p));
                assert!(outsiders.insert(id.to_owned(),p).is_none(),"duplicate traveller");
            }
        }
        for (id,p) in &outsiders{profiles.push(self.profile(id,p,&growth));}
        let mut candidates=vec![];
        for &sp in &playable{
            for &id in &origins{
                let p=self.instantiate(avatar,&self.table("person")[id],sp);
                profiles.push(self.profile(avatar,&p,&growth));
                candidates.push((sp,id,p));
            }
        }
        growth["people"]=json!(profiles);
        let g:Growth=serde_json::from_value(growth.clone()).unwrap();
        // 可选出身不是已经在县内的居民，按模板另存，运行时共用同一套成长计算。
        let roster=growth["people"].as_array_mut().unwrap();
        let avatars=roster.split_off(people.len()+outsiders.len());
        // 来客档案随入境模板保存，装配时按原次序接回在籍居民之后。
        roster.truncate(people.len());
        growth["avatars"]=Value::Array(avatars);
        let mut book=Accounts::public(self,geo,c);
        let mut usage=c.usage.clone();
        usage["stems"][avatar]=json!(self.stem(avatar));
        let mut offers=vec![];
        let mut newcomer=Stock::new();
        let endow=self.get("economyLedger","endowment");
        let outfit=self.get("social","outfit");
        let core=self.get("reshape","core");
        let mut next=book.serial;
        for (i,(sp,id,p)) in candidates.into_iter().enumerate(){
            let index=people.len()+outsiders.len()+i;
            let (mut body,daily,_)=self.anatomy(avatar,&p,&g,index,&profiles[index],&motion[sp]);
            body["profile"]=json!(index);
            let mut props=json!({});
            for k in ["attributes","sex","birthMinute","species","lifespanYears","adultMassKg"]{props[k]=p[k].clone();}
            let mut created=json!({(avatar):{"kind":"person","template":id,"props":props}});
            let origin=&self.vocab("origin")[text(&p[text(&outfit["originDimension"])])];
            let mut own=Accounts{serial:book.serial,..Default::default()};
            if let Some(n)=origin[text(&endow["moneyField"])].as_i64().filter(|&n|n>0){
                own.grant(self,avatar,&endow["purpose"],text(&origin[text(&endow["coinField"])]),n,None,None);
            }
            own.grant(self,avatar,&core["purpose"],text(&core["resource"]),int(&core["count"]),None,None);
            let mut kit=list(&origin[text(&outfit["itemsField"])]).to_vec();
            kit.extend_from_slice(list(&self.vocab("starter_kit")[text(&outfit["baseKit"])]["items"]));
            let bulk=own.kit(self,c,avatar,&kit,None,Some(&mut body),&mut created);
            for (res,n) in bulk{own.grant(self,avatar,&outfit["purpose"],&res,n,None,None);}
            next=next.max(own.serial);
            book.taken.extend(own.taken.iter().cloned());
            let mut max=totals(&own.lots);
            for (k,n) in self.stores(c,avatar,None,&[(sp,&ceilings[sp])],true){add(&mut max,&k,n);}
            for (k,n) in max{let top=newcomer.entry(k).or_default();*top=(*top).max(n);}
            for (res,n) in self.stores(c,avatar,None,&[(sp,&daily)],false){
                own.grant(self,avatar,&outfit["purpose"],&res,n,None,Some(&lodges[0][..]));
            }
            body["holdings"].as_array_mut().unwrap().push(json!({"kind":self.get("control","seatKind"),"subject":avatar,"template":id}));
            offers.push((sp,id,body,created,own));
        }
        book.serial=next;
        let root=text(&self.dims["place"]["gridSpaces"][0]["root"]);
        let unissued=self.get("economyLedger","unmaterialized");
        book.abandoned.insert(root.to_owned());
        let mut births=json!({});
        for (sp,id,body,created,mut own) in offers{
            let mut remaining=newcomer.clone();
            for (res,n) in totals(&own.lots){add(&mut remaining,&res,-n);}
            own.reserve(self,root,&format!("{}{avatar}",text(&unissued["claimPrefix"])),remaining);
            for (seat,homes) in &geo.homes{
                for home in homes{
                    let mut t=json!({"body":body,"created":created,"subject":avatar,"calendar":self.calendar(&self.table("person")[id]),
                        "spot":geo.places[home]["landing"],"lots":own.lots});
                    t["body"]["holdings"].as_array_mut().unwrap().push(json!({"kind":self.get("social","stow")["lodgeKind"],"subject":home,"template":null}));
                    t["created"][avatar]["props"]["birthplace"]=json!(seat);
                    for lot in t["lots"].as_array_mut().unwrap(){if lot["place"].is_string(){lot["place"]=json!(home);}}
                    births[seat][home][sp][id]=t;
                }
            }
        }
        let templates=births[seats[0]][&geo.homes[seats[0]][0]].clone();
        let mut residents=json!({});
        let mut daily=Table::new();
        let mut reserve=Table::<Stock>::new();
        let unit_of=|home:&str|self.chain(home).into_iter().find(|&k|
            self.table("place")[k]["regionLevel"]==*self.get("simTiers","unitAdminLevel")).expect("no reserve jurisdiction").to_owned();
        for (i,(id,p)) in people.iter().enumerate(){
            let sp=text(&p["species"]);
            let home=text(&p["homePlace"]);
            let town=text(&geo.places[home]["town"]);
            let org=&self.table("org")[&geo.orgs[town]];
            let (mut body,rates,wake)=self.anatomy(id,p,&g,i,&profiles[i],&motion[sp]);
            let clothing=list(&c.usage["home"]["apparel"]);
            assert!(book.kit(self,c,id,clothing,None,Some(&mut body),&mut Value::Null).is_empty());
            daily.insert(id.clone(),rates);
            if let Some((coin,n))=self.money(org){
                if self.adult(p){book.grant(self,id,&endow["purpose"],&coin,n,None,None);}
                else{add(reserve.entry(unit_of(home)).or_default(),&coin,n);}
            }
            usage["stems"][id]=json!(self.stem(id));
            residents[id]=json!({"home":home,"place":home,"pos":land(self.seed,id,self.at,&geo.places[home]),
                "calendar":self.calendar(p),"body":body,"market":self.market(geo,town),"known":self.knowledge(geo,town,home),
                "wants":[],"memory":{},"settlement":org["orgKind"],"buffer":self.buffer(p),"since":self.at,"wake":wake});
        }
        let rows=self.table("person");
        for (holder,mut members) in houses{
            members.sort_by_key(|id|(list(self.get("gen","householdOrderDims")).iter()
                .map(|k|int(&rows[id][text(k)])).collect::<Vec<_>>(),id.clone()));
            let head=&members[0];
            let home=text(&rows[head]["homePlace"]);
            let unit=unit_of(home);
            let active=people.contains_key(head);
            let kind=if active{residents[head]["settlement"].as_str()}else{None};
            let upper:Vec<_>=members.iter().map(|id|{
                let sp=text(&rows[id]["species"]);
                (sp,&ceilings[sp])
            }).collect();
            let mut max=self.stores(c,&holder,kind,&upper,true);
            let mut kit=list(&self.home_kit()["items"]).to_vec();
            let farms=active&&obj(&geo.sources).values().flat_map(list).any(|s|
                s["kind"]==self.get("growth","crop")["kind"]&&geo.places[text(&s["unit"])]["town"]==geo.places[home]["town"]);
            if farms{kit.extend_from_slice(list(&c.usage["home"]["implements"]));}
            for item in &kit{add(&mut max,&c.resources[text(&item["item"])],int(&item["n"]));}
            let mut extra=Stock::new();
            for id in &members{
                assert_eq!(active,people.contains_key(id),"household spanning active tier");
                for (res,n) in rows[id]["genesisStock"].as_object().into_iter().flatten(){
                    if n.is_number(){add(&mut extra,res,int(n));add(&mut max,res,int(n));}
                }
            }
            if active{
                let first=book.lots.len();
                let mut stores=book.kit(self,c,&holder,&kit,Some(home),None,&mut Value::Null);
                let actual:Vec<_>=members.iter().map(|id|(text(&rows[id]["species"]),&daily[id])).collect();
                for (res,n) in self.stores(c,&holder,kind,&actual,false).into_iter().chain(extra){add(&mut stores,&res,n);}
                for (res,n) in stores{book.grant(self,&holder,&outfit["purpose"],&res,n,None,Some(home));}
                let lots=&book.lots[first..];
                for (res,n) in totals(lots){add(&mut max,&res,-n);}
                for id in &members{
                    let place=text(&rows[id]["homePlace"]);
                    let held=residents[id]["body"]["holdings"].as_array_mut().unwrap();
                    if rows[id]["household"].is_string(){
                        let role=if id==head{"householdHeadKind"}else{"householdMemberKind"};
                        held.push(json!({"kind":self.get("gen",role),"subject":holder,"template":null}));
                    }
                    held.push(json!({"kind":self.get("gen","residesKind"),"subject":place,"template":null}));
                    residents[id]["memory"]=self.memory(geo,c,place,&holder,text(&rows[id]["species"]),lots);
                }
            }
            let pool=reserve.entry(unit).or_default();
            for (res,n) in max{assert!(n>=0,"underfunded household {holder} {res}");add(pool,&res,n);}
        }
        for (unit,stock) in reserve{book.reserve(self,&unit,text(&unissued["residentLot"]),stock);}
        let mut visitors=json!({});
        let mut rations=Table::<(&str,Stock)>::new();
        for (k,route) in routes.iter().enumerate(){
            let node=text(&route["node"]);
            assert!(self.table("org").get(node).is_none()&&self.table("person").get(node).is_none()&&book.lots.iter().all(|l|l["owner"]!=node));
            let cargo:Vec<_>=obj(&route["warehouse"]).iter().map(|(name,n)|{
                assert!(int(n)>0);
                json!({"item":c.items[name]["item"],"n":n})
            }).collect();
            for (name,qty) in book.kit(self,c,node,&cargo,None,None,&mut Value::Null){
                book.grant(self,node,&outfit["purpose"],&name,qty,None,None);
            }
            let gate=text(&route["gate"]);
            let dest=text(&route["destination"]);
            let market=self.market(geo,dest).expect("unknown destination market");
            assert_eq!(geo.places[market]["town"],dest);
            for passenger in list(&route["party"]){
                let id=text(&passenger["id"]);
                let p=&outsiders[id];
                let sp=text(&p["species"]);
                let i=people.len()+outsiders.keys().position(|key|key==id).unwrap();
                let (body,rates,_)=self.anatomy(id,p,&g,i,&profiles[i],&motion[sp]);
                rations.insert(id.to_owned(),(sp,rates));
                usage["stems"][id]=json!(self.stem(id));
                visitors[id]=json!({"profile":profiles[i],"route":k,"place":gate,"pos":land(self.seed,id,self.at,&geo.places[gate]),"body":body,
                    "market":market,"known":[gate,dest,market],"wants":[],"memory":{},"buffer":self.buffer(p),"since":self.at});
            }
        }
        // 外埠每路按一户村民计开局余粮，与县内农户同一条天数和日需口径。
        for route in routes{
            let home=&route["settlement"];
            let holder=text(&home["household"]);
            assert!(self.table("org").get(holder).is_none()&&self.table("person").get(holder).is_none()&&book.lots.iter().all(|l|l["owner"]!=holder));
            let members:Vec<_>=list(&route["party"]).iter().map(|v|{let (sp,rates)=&rations[text(&v["id"])];(*sp,rates)}).collect();
            for (res,n) in self.stores(c,holder,home["orgKind"].as_str(),&members,false){
                book.grant(self,holder,&outfit["purpose"],&res,n,None,None);
            }
        }
        usage["aged"]=Value::Object(std::mem::take(&mut book.aged));
        usage["taken"]=json!(book.taken);
        Population{residents,visitors,growth,book,menu,motion,usage,templates,births}
    }
}
