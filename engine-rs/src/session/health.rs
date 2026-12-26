//! 县域长跑。销量取双方过账成功后的成交，使用量取实际进食，破损取移除耐久实例的过账。
use super::*;
use std::{collections::{BTreeMap,BTreeSet},path::Path,time::Instant};
use crate::body::UNIT;

fn check_nutrition_week(days:[[usize;2];3])->Result<(),String>{
    if days[2].iter().sum::<usize>()==0{return Err("funded nutrition sample is empty".into());}
    let [grown,kid,funded]=days.map(|[ok,n]|n as f64/(ok+n) as f64);
    if kid<=0.15&&funded<=0.02{Ok(())}
    else{Err(format!("counts={days:?} rates={grown:.6}/{kid:.6}/{funded:.6}"))}
}

fn check_nutrition_window(days:[[usize;2];3])->Result<(),String>{
    check_nutrition_week(days)?;
    let [grown,kid,funded]=days.map(|[ok,n]|n as f64/(ok+n) as f64);
    if kid<=(grown*1.5).max(grown+0.03){Ok(())}
    else{Err(format!("counts={days:?} rates={grown:.6}/{kid:.6}/{funded:.6}"))}
}

#[test]
fn nutrition_window_rejects_a_single_week_salt_outage(){
    assert_eq!(check_nutrition_window([[7,0],[7,0],[7,0]]),Ok(()));
    assert!(check_nutrition_window([[7,0],[0,7],[0,7]]).is_err());
    assert!(check_nutrition_window([[7,0],[7,0],[0,0]]).is_err());
}

#[test]
fn nutrition_week_rejects_a_child_without_salt_for_a_week(){
    assert!(check_nutrition_week([[14,0],[7,7],[7,0]]).is_err());
    let relative=[[980,20],[940,60],[594,6]];
    assert_eq!(check_nutrition_week(relative),Ok(()));
    assert!(check_nutrition_window(relative).is_err());
}

#[test]
fn nutrition_week_rejects_funded_children_over_the_limit(){
    assert_eq!(check_nutrition_week([[7000,0],[6986,14],[686,14]]),Ok(()));
    assert!(check_nutrition_week([[7000,0],[6985,15],[685,15]]).is_err());
    assert!(check_nutrition_week([[7,0],[7,0],[0,0]]).is_err());
}

type PersonDays=BTreeSet<(usize,String)>;

// 同日同户的成儿对照。率的分母取当日有盐的户，即有人摄盐或日末有存量，不以成人是否吃过来挑户。
fn same_day_salt(houses:&BTreeMap<String,String>,children:&BTreeSet<String>,days:std::ops::RangeInclusive<usize>,
    ate:&PersonDays,lack:&PersonDays,stocked:&PersonDays)->Value{
    let eaters=|child:bool|ate.iter().filter(|(_,id)|children.contains(id)==child)
        .map(|(d,id)|(*d,houses[id].as_str())).collect::<BTreeSet<_>>();
    let (by_adult,by_child)=(eaters(false),eaters(true));
    let mut fed=[[0usize;3];2];
    let mut groups=[0usize;5];
    let mut homes:[BTreeSet<&str>;5]=Default::default();
    for d in days{
        for (id,house) in houses{
            let key=(d,id.clone());
            let at=(d,house.as_str());
            let (child,short,own)=(children.contains(id),lack.contains(&key),ate.contains(&key));
            let (adult,kid)=(by_adult.contains(&at),by_child.contains(&at));
            let left=stocked.contains(&(d,house.clone()));
            if adult||kid||left{
                let row=&mut fed[usize::from(child)];
                row[0]+=1;row[1]+=usize::from(own);row[2]+=usize::from(short);
            }
            if !child||!short{continue;}
            for (i,hit) in [adult,!adult&&!kid,!adult&&kid,adult&&!own,adult&&!own&&left].into_iter().enumerate(){
                if hit{groups[i]+=1;homes[i].insert(house);}
            }
        }
    }
    let row=|i:usize|json!({"person_days":groups[i],"households":homes[i].len()});
    let rate=|[n,ate,short]:[usize;3]|json!({"person_days":n,"ate":ate,"deficit":short});
    json!({"same_day_same_house_adult_ate_child_deficit_days":row(0),
        "same_day_same_house_no_adult_salt_child_deficit_days":row(1),
        "only_children_ate":row(2),"adult_ate_this_child_did_not":row(3),"adult_ate_this_child_did_not_salt_left_at_day_end":row(4),
        "salt_house_days":{"adults":rate(fed[0]),"children":rate(fed[1])}})
}

#[test]
fn same_day_salt_separates_houses_days_and_children(){
    let houses=[("a1","a"),("a2","a"),("b1","b"),("b2","b"),("c1","c"),("c2","c"),("c3","c")]
        .map(|(id,h)|(id.to_owned(),h.to_owned())).into();
    let children=["a2","b2","c2","c3"].map(str::to_owned).into();
    let set=|rows:&[(usize,&str)]|rows.iter().map(|(d,id)|(*d,id.to_string())).collect::<PersonDays>();
    // 第 1 日 a 户成人吃盐、孩子没吃且户里有余盐；b 户无人吃；c 户只有一个孩子吃。第 2 日 a 户成人没吃。
    let got=same_day_salt(&houses,&children,1..=2,&set(&[(1,"a1"),(1,"c2"),(2,"b1"),(2,"b2")]),
        &set(&[(1,"a2"),(1,"b2"),(1,"c3"),(2,"a2"),(2,"b2"),(2,"a1")]),&set(&[(1,"a"),(2,"b")]));
    let row=|n:usize,h:usize|json!({"person_days":n,"households":h});
    assert_eq!(got["same_day_same_house_adult_ate_child_deficit_days"],row(2,2));
    assert_eq!(got["same_day_same_house_no_adult_salt_child_deficit_days"],row(2,2));
    assert_eq!(got["only_children_ate"],row(1,1));
    assert_eq!(got["adult_ate_this_child_did_not"],row(1,1));
    assert_eq!(got["adult_ate_this_child_did_not_salt_left_at_day_end"],row(1,1));
    assert_eq!(got["salt_house_days"],json!({"adults":{"person_days":3,"ate":2,"deficit":0},
        "children":{"person_days":4,"ate":2,"deficit":3}}));
}

// 与天气抽取同一自变量算式，越界与否只问定点指数本身。
fn climate_outside_domain(c:&County,rows:&Value)->(usize,Vec<String>){
    let fixed=|v:&Value|crate::environment::fixed(v,c.scale);
    let (mut seen,mut bad)=(0,vec![]);
    for (state,row) in rows.as_object().unwrap(){
        for (field,dist) in row.as_object().unwrap().iter().filter(|(_,v)|v.get("dist").is_some()){
            assert_eq!(dist["dist"],"lognormal","{state}.{field}");
            seen+=1;
            for z in [-4,4]{
                let x=fixed(&dist["mu"])+crate::body::ratio(fixed(&dist["sigma"]),z*c.scale,c.scale);
                if let Err(why)=c.exp.exp(x,c.scale,c.scale){bad.push(format!("{state}.{field} z={z} x={x}/{} {why}",c.scale));}
            }
        }
    }
    (seen,bad)
}

#[test]
fn climate_exponents_within_four_sigma_stay_inside_the_table(){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let rows=&c.environment["weather"];
    let vocab:Value=serde_json::from_slice(&fs::read("../world/ontology/dimensions/_vocab.json").unwrap()).unwrap();
    let entries=vocab["families"]["weather"]["entries"].as_object().unwrap();
    assert!(!entries.is_empty()&&entries.keys().all(|k|k.starts_with("wx_")&&rows.get(k).is_some()));
    let declared=entries.values().flat_map(|r|r.as_object().unwrap().values()).filter(|v|v.get("dist").is_some()).count();
    let (seen,bad)=climate_outside_domain(&c,rows);
    assert_eq!(seen,declared);
    assert!(bad.is_empty(),"{bad:?}");
    // 正态分位表抽得到的最大偏离也在 4σ 以内，两端都过即全段都过。
    let q=&c.environment["dist"]["normalQuantile"];
    let limit=4*q["scale"].as_i64().unwrap();
    assert!(q["values"].as_array().unwrap().iter().all(|z|z.as_i64().unwrap().abs()<=limit));

    // 反证：刚出界必拒；把任一分布改到界外，点名的正是那一项。
    let edge=40*c.scale;
    for x in [edge,-edge]{assert!(c.exp.exp(x,c.scale,c.scale).is_ok());}
    for x in [edge+1,-edge-1]{assert_eq!(c.exp.exp(x,c.scale,c.scale),Err("E-DET-DOMAIN"));}
    let mut broken=rows.clone();
    let (state,_)=entries.iter().next().unwrap();
    broken[state]["windMps"]["mu"]=json!(41);
    let (_,bad)=climate_outside_domain(&c,&broken);
    assert!(!bad.is_empty()&&bad.iter().all(|b|b.starts_with(&format!("{state}.windMps "))&&b.ends_with("E-DET-DOMAIN")),"{bad:?}");
}

fn snapshot(s:&mut Session,day:usize)->usize{
    let slot=0;
    let expected=s.encode(&s.game,slot).unwrap();
    let save=|op:&str|json!({"payload":"act","save":op,"saveSlot":slot});
    assert_eq!(s.storage("menu",&save("save")).unwrap()["result"],"ok");
    let exported=s.storage("save_export",&json!({"slot":slot})).unwrap();
    assert_eq!(exported["bytes"],expected);
    for _ in 0..if day==45{2}else{1}{
        assert_eq!(s.storage("menu",&save("load")).unwrap()["result"],"ok");
        assert!(s.encode(&s.game,slot).unwrap()==expected);
    }
    if day==140{
        let imported=s.storage("save_import",&json!({"slot":1,"bytes":expected})).unwrap();
        assert_eq!(imported["save"]["slot"],1);
        s.storage("menu",&json!({"payload":"act","save":"load","saveSlot":1})).unwrap();
        assert!(s.encode(&s.game,slot).unwrap()==expected);
    }
    println!("SAVE day={day} bytes={} digest={}",expected.len(),digest(&expected));
    expected.len()
}

#[test]
fn real_county_140_days(){
    let d=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let window=rule(&d.rules,"saveLayout","logWindowEntries").unwrap().as_u64().unwrap() as usize;
    let nodes=d.initial.county["routes"].as_array().unwrap().iter().map(|r|r["node"].as_str().unwrap().to_owned()).collect::<Vec<_>>();
    let root=std::env::temp_dir().join(format!("county-long-{}",std::process::id()));
    let mut s=Session::open(d,root).unwrap();
    let opening=&s.d.initial.opening[0];
    let lodge=opening["cascade"]["lodge"]["allow"][0][0].clone();
    let create=json!({"payload":"act","act":opening["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
    let reply=s.dispatch("act",json!({"route":"menu","body":create})).unwrap();
    assert_eq!(reply["result"],"ok","{reply}");
    let c=&s.data;
    let salt="res_salt";
    let pot="res_clay_pot";
    let mut salt_routes=c.routes.iter().filter(|r|r.supply.contains_key(salt));
    let route=salt_routes.next().expect("one native salt supply route");
    assert!(salt_routes.next().is_none(),"salt supply route is unique");
    let first=route.arrival(c,c.at);
    let period_min=route.arrival(c,first+1)-first;
    assert!(c.day>0&&period_min>0&&period_min%c.day==0,"salt arrivals have a positive whole-day period");
    let period_days=usize::try_from(period_min/c.day).unwrap();
    let first_day=usize::try_from((first-c.at)/c.day).unwrap()+1;
    let start_day=first_day+period_days;
    assert!(start_day+3*period_days-1<=45);
    let end_day=start_day+3*period_days;
    let people:Value=serde_json::from_slice(&fs::read("../world/ontology/dimensions/person.json").unwrap()).unwrap();
    let orgs:Value=serde_json::from_slice(&fs::read("../world/ontology/dimensions/org.json").unwrap()).unwrap();
    let houses:BTreeMap<_,_>=c.residents.iter().map(|(id,r)|(id.clone(),r.body.household.first().unwrap_or(id).clone())).collect();
    let homes=houses.values().collect::<BTreeSet<_>>().len();
    let merchants:BTreeSet<_>=houses.iter().filter(|(id,_)|people["rows"][*id]["genesisStock"][salt].as_i64().unwrap_or(0)>0)
        .map(|(_,h)|h.clone()).collect();
    assert!(!merchants.is_empty());
    let towns:BTreeMap<_,_>=c.residents.iter().map(|(id,r)|{
        let town=c.places[&r.place].town.as_ref().unwrap();
        let org=orgs["rows"].as_object().unwrap().iter().find(|(_,o)|o["seat"]==*town&&o["genesisFunds"].is_object()).unwrap().0;
        (id.clone(),org.clone())
    }).collect();
    let children:BTreeSet<_>=c.residents.iter().filter_map(|(id,r)|
        c.growth.rates(r.body.profile,c.at,None,c.scale,|_,_,_,_,_|{}).unwrap().2.is_none().then(||id.clone())).collect();
    // 从权威人员表和开放聚落独立核对开局名单，不能只数成功生成者。
    let (roster,minors)=s.d.opening_roster(Path::new("../world"));
    assert_eq!(c.residents.keys().cloned().collect::<BTreeSet<_>>(),roster);
    assert_eq!(children,minors);
    let count=roster.len();
    assert!(!children.is_empty()&&children.len()<count);
    let before=s.game.ledger().opening_totals(c).unwrap();
    let mut days=[[0usize;2];3];
    let mut weekly=[[[0usize;2];3];20];
    // 只读各路线外仓的实际存量。
    let warehouses=|g:&Game,day:usize|for node in &nodes{
        let stock=[salt,"res_coin_civic","res_clothes","res_iron"].map(|good|{
            let n=g.ledger().held(node).filter(|(_,l)|l.resource==good).map(|(_,l)|l.qty).sum::<i128>();
            format!("{good}={n}")
        });
        println!("WAREHOUSE day={day} node={node} {}",stock.join(" "));
    };
    warehouses(&s.game,0);
    let (mut w6_lack,mut w6_stocked)=(PersonDays::new(),PersonDays::new());
    let mut w6_children=BTreeSet::new();
    let mut w6_houses=BTreeSet::new();
    let mut w6_empty_children=BTreeSet::new();
    let mut w6_empty_houses=BTreeSet::new();
    let mut w6_salt=PersonDays::new();
    let mut sold=[0i64;3];
    let mut merch=[0i64;3];
    let mut caravan=[0i64;3];
    let mut res_resale=[0i64;3];
    let mut eaten=[0i64;3];
    let mut broken=0;
    let mut worst=0;
    let mut household=0;
    let mut cooking=0;
    let mut repairs=0;
    let mut charges=Vec::new();
    let mut previous=std::collections::BTreeMap::new();
    let mut peak=0;
    let mut missing_clothes=BTreeSet::new();
    let mut replaced=BTreeSet::new();
    let mut kiln=0;
    let mut fires=BTreeSet::new();
    let (mut inward,mut outward,mut fuel,mut garments,mut tools,mut worn,mut cloth_lost)=(0,0,0,0,0,0,0);
    let mut pot_sales=0;
    let mut salt_sales=0;
    let mut market=0;
    let mut deals=0;
    let mut first_salt=None;
    let mut first_break=None;
    let mut replacement=false;
    let mut pot_export=false;
    let mut salt_export=false;
    let mut max_day=0;
    let mut times=vec![];
    let mut bytes_45=0;
    let mut deaths=Vec::new();
    let food:BTreeSet<_>=c.products.id.iter().filter(|(_,g)|c.products.solid[g.0]
        &&c.products.nourishing.values().any(|row|row[g.0])).map(|(name,_)|name.clone()).collect();
    for day in 1..=140usize{
        let c=&s.data;
        let g=&mut s.game;
        g.metrics=Default::default();
        g.metrics.deaths=Some(vec![]);
        let start=Instant::now();
        let result=g.step(c,c.day);
        let elapsed=start.elapsed().as_secs_f64();
        assert_eq!(result["result"],"ok","day {day} {result}");
        assert_eq!(g.minute,c.at+day as i64*c.day);
        g.verify_invariants(c).unwrap_or_else(|e|panic!("day {day}: {e}"));
        g.complete_death_diagnostics(c);
        deaths.extend(g.metrics.deaths.as_deref().unwrap_or(&[]).iter().cloned());
        if day>=110{
            let mut bought=BTreeMap::<String,BTreeMap<String,i128>>::new();
            for (_,buyer,good,n,money) in &g.metrics.sales{
                if *money&&food.contains(good){
                    if let Some(house)=houses.get(buyer){*bought.entry(house.clone()).or_default().entry(good.clone()).or_default()+=i128::from(*n)*i128::from(c.items[good].mass);}
                }
            }
            println!("MARKET-030C day={day} post={} accept={} renew={}",g.metrics.post,g.metrics.accept,g.metrics.renew);
            println!("CROP-BUY-030C {}",json!({"day":day,"mass_units_per_kg":c.scale,"households":bought,"salt_merchants":merchants,"resident_towns":towns}));
        }
        if day==140{
            let mut groups=BTreeMap::<String,usize>::new();
            for row in &deaths{
                let asks=row["food_asks"].as_array().unwrap();
                let key=format!("funded={} personal_funded={} skilled={} food_asks={} affordable={} at_market={}",row["funded"],row["personal_funded"],row["skilled"],!asks.is_empty(),
                    asks.iter().any(|o|o["affordable"]==true),row["at_market"]);
                *groups.entry(key).or_default()+=1;
            }
            println!("DEATH-030C {}",json!({"groups":groups,"deaths":deaths,
                "basis":"personal cash before estate transfer; shared household cash and public supply after same-minute shell merge"}));
        }
        assert_eq!(g.ledger().opening_totals(c).unwrap(),before);
        let alive=c.residents.keys().filter(|id|!g.actors()[id.as_str()].lost).count();
        times.push(elapsed);
        let losses=g.metrics.losses.get(pot).copied().unwrap_or_default();
        if losses>0{first_break.get_or_insert(day);}
        if day<=45{
            assert_eq!(alive,count,"day {day}");
            worst=worst.max(losses);
        }
        // 45 日后有人离世，逐周观测只数在世者。
        {
            let funded:BTreeSet<_>=houses.iter().filter_map(|(id,h)|[h,id].iter().any(|k|
                g.ledger().held(k).any(|(_,l)|l.qty>0&&c.items.get(&l.resource).is_some_and(|v|v.medium))).then_some(h)).collect();
            // 只读日末全户及各成员实际持有的盐；现钱沿用同一 funded 观测。
            let salted:BTreeSet<_>=if (36..=42).contains(&day){
                houses.iter().filter_map(|(id,h)|[h,id].iter().any(|k|
                    g.ledger().held(k).any(|(_,l)|l.qty>0&&l.resource==salt)).then_some(h)).collect()
            }else{BTreeSet::new()};
            w6_stocked.extend(salted.iter().map(|h|(day,h.to_string())));
            for (id,house) in houses.iter().filter(|(id,_)|!g.actors()[id.as_str()].lost){
                let body=g.actors()[id].body_at(c,g.minute);
                let lack=body.needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity>=UNIT/2;
                let child=children.contains(id);
                for counts in [Some(&mut weekly[(day-1)/7]),(day<=45).then_some(&mut days)].into_iter().flatten(){
                    counts[usize::from(child)][usize::from(lack)]+=1;
                    if child&&funded.contains(house){counts[2][usize::from(lack)]+=1;}
                }
                if (36..=42).contains(&day)&&lack{w6_lack.insert((day,id.clone()));}
                if (36..=42).contains(&day)&&child&&lack{
                    w6_children.insert((day,id.clone()));w6_houses.insert(house.clone());
                    if !salted.contains(house)&&!funded.contains(house){
                        w6_empty_children.insert((day,id.clone()));w6_empty_houses.insert(house.clone());
                    }
                }
            }
        }
        for (id,good,n,put,at) in &g.metrics.moves{
            let key=(id.clone(),good.clone(),*n);
            let row=previous.entry(key).or_insert((*put,*at,0));
            let consecutive=*put!=row.0&&*at-row.1==c.parameters.stow_minutes;
            *row=(*put,*at,if consecutive{row.2+1}else{1});
            peak=peak.max(row.2);
            assert!(row.2<=6,"alternating storage {id} {good} {n} at {at}");
        }
        for (date,owner,res,n) in &g.metrics.combustion{
            assert!(c.usage.home.fuels.contains_key(res)&&*n>0);
            assert!(fires.insert((*date,owner.clone(),res.clone())),"duplicate household charge");
            if res=="res_wood"{household+=*n;charges.push(*n);}
        }
        for (recipe,resource,qty) in &g.metrics.transformed{
            if resource=="res_wood"{
                let out=&c.recipes[recipe].outputs;
                assert!(*qty>0);
                if out.iter().any(|o|o.resource==pot){kiln+=qty;}
                else{
                    assert!(out.iter().any(|o|c.items[&o.resource].supply.values().any(|s|s.contains_key(&c.usage.home.energy_need))),"unclassified wood use {recipe}");
                    cooking+=qty;
                }
            }
        }
        broken+=losses;
        deals+=g.metrics.accept;
        market+=g.metrics.market_deals;
        assert!(market<=deals);
        let (entries,exits)=g.caravan_audit(c);
        // 真实开局物资充足，本局没有顺延，到期的访客须全部入境。
        assert_eq!(c.visitors.keys().filter(|id|g.actors().find(id.as_str()).is_some()).count(),c.expected_visitors(g.minute));
        tools+=g.metrics.used_tools;
        worn+=g.metrics.dressed;
        repairs+=g.metrics.repairs;
        cloth_lost+=g.metrics.losses.iter().filter(|(name,_)|c.usage.rules[*name].days).map(|(_,q)|*q).sum::<usize>();
        for (id,res) in &g.metrics.lost_pieces{
            if c.usage.rules[res].days{missing_clothes.insert((id.clone(),res.clone()));}
        }
        for (seller,buyer,res,n,cash) in &g.metrics.sales{
            if c.visitors.contains_key(seller){inward+=1;}
            if c.visitors.contains_key(buyer){outward+=1;}
            if c.usage.home.fuels.contains_key(res){fuel+=1;}
            if c.usage.rules.get(res).is_some_and(|r|r.days){
                garments+=1;
                let key=(buyer.clone(),res.clone());
                if missing_clothes.contains(&key)&&g.ledger().carried(buyer).any(|l|
                    l.resource==*res&&l.instance.is_some()&&l.holding.is_some()&&l.holding.as_deref()==c.wearable(l)){
                    missing_clothes.remove(&key);
                    replaced.insert(key);
                }
            }
            let export=*cash&&towns.get(buyer).zip(towns.get(seller)).is_some_and(|(v,t)|orgs["rows"][v]["parent"]==*t);
            if res==salt{
                first_salt.get_or_insert(day);
                salt_sales+=1;
                salt_export|=export;
                if (start_day..end_day).contains(&day)&&!houses.get(buyer).is_some_and(|k|merchants.contains(k))&&!c.visitors.contains_key(buyer){
                    let week=(day-start_day)/period_days;
                    if houses.get(seller).is_some_and(|k|merchants.contains(k)){merch[week]+=n;sold[week]+=n;}
                    else if c.visitors.contains_key(seller){caravan[week]+=n;sold[week]+=n;}
                    else{res_resale[week]+=n;}
                }
            }
            if res==pot{
                replacement|=first_break.is_some();
                pot_sales+=1;
                pot_export|=export;
            }
        }
        for (at,id,res,n) in &g.metrics.eaten{
            let d=((at-c.at)/c.day+1) as usize;
            if res==salt&&(start_day..end_day).contains(&d)&&!houses.get(id).is_some_and(|k|merchants.contains(k)){eaten[(d-start_day)/period_days]+=n;}
            // 实际摄盐按记录日期和人去重，周末再按成人、儿童与家户拆分。
            if res==salt&&*n>0&&(36..=42).contains(&d)&&houses.contains_key(id){w6_salt.insert((d,id.clone()));}
        }
        let size=g.footprint(c);
        assert_eq!(size["groundLots"],size["groundIndex"]);
        assert!(size["packedIndex"].as_u64().unwrap()<=size["groundLots"].as_u64().unwrap());
        for k in ["staleGoods","stalePacked"]{assert_eq!(size[k],0);}
        for k in ["byPlace","byMaker","until"]{assert_eq!(size[k],size["offers"]);}
        max_day=max_day.max(1+g.metrics.event_count as usize);
        let bound=window+2*max_day;
        assert!(g.inputs.len()+g.events.len()<=bound);
        assert!(serde_json::to_vec(&(&g.inputs,&g.events)).unwrap().len()<bound*1024+8*1024*1024);
        if matches!(day,10|30|45|90|140){
            let mut census=BTreeMap::new();
            for (id,town) in &towns{
                let kind=orgs["rows"][town]["orgKind"].as_str().unwrap();
                let row=census.entry(kind).or_insert([0usize;2]);
                row[0]+=usize::from(!g.actors()[id].lost);
                row[1]+=1;
            }
            assert_eq!(census.values().map(|p|p[0]).sum::<usize>(),alive);
            println!("CENSUS day={day} {}",json!(census));
            let mean=times.iter().sum::<f64>()/day as f64;
            println!("HEALTH day={day} alive={alive}/{count} trades={deals} market={market} salt={salt_sales} pots={pot_sales} broken={broken} mean_s={mean:.6} person_day_us={:.2} size={size}",mean*1e6/count as f64);
        }
        if day%7==0{
            let counts=weekly[day/7-1];
            let [grown,kid,funded]=counts.map(|[ok,n]|n as f64/(ok+n) as f64);
            println!("WEEKLY_NUTRITION week={} days={}-{day} counts={counts:?} rates={grown:.6}/{kid:.6}/{funded:.6}",day/7,day-6);
        }
        if day==15{assert!(first_salt.is_some()&&first_break.is_some());}
        if day==45{
            let [grown,kid,funded]=days.map(|[ok,n]|n as f64/(ok+n) as f64);
            let mean=broken as f64/45.;
            println!("SALT_BUCKETS merch={merch:?} caravan={caravan:?} res_resale={res_resale:?} start_day={start_day} period_days={period_days}");
            println!("NUTRITION {days:?} rates={grown:.6}/{kid:.6}/{funded:.6} sold={sold:?} eaten={eaten:?} pots={mean:.4} peak={worst} homes={homes} first={first_salt:?}/{first_break:?}");
            let adult_days=w6_salt.iter().filter(|(_,id)|!children.contains(id)&&w6_houses.contains(&houses[id])).collect::<Vec<_>>();
            let adult_houses=adult_days.iter().map(|(_,id)|&houses[id]).collect::<BTreeSet<_>>();
            println!("W6_CHILD_DEFICIT {}",json!({"days":[36,42],"child_person_days":w6_children.len(),"child_households":w6_houses.len(),
                "no_salt_no_cash_child_person_days":w6_empty_children.len(),"no_salt_no_cash_households":w6_empty_houses.len(),
                "adult_salt_person_days":adult_days.len(),"adult_salt_households":adult_houses.len(),
                "adult_scope":"all_week6_deficit_child_households","stock_snapshot":"end_of_day_all_household_owners","adult_day":"eaten_timestamp"}));
            println!("W6_SAME_DAY {}",same_day_salt(&houses,&children,36..=42,&w6_salt,&w6_lack,&w6_stocked));
            for (week,counts) in weekly.into_iter().take(6).enumerate(){
                check_nutrition_week(counts).unwrap_or_else(|why|panic!("nutrition week {} days {}-{}: {why}",week+1,week*7+1,(week+1)*7));
            }
            assert!((0.6..=1.3).contains(&mean)&&worst*20<=homes);
            for (n,m) in sold.into_iter().zip(eaten){assert!(m>0&&n*5>=3*m&&n*5<=7*m);}
            let made=g.ledger().production();
            let used=g.ledger().outflow();
            assert!(made["res_potsherd"]>0&&made["res_potsherd"]%12==0);
            assert!(made[pot]>0);
            assert_eq!(used["res_clay"],made[pot]/5*4);
            assert_eq!(kiln,made[pot]/5);
            assert!(household>0);
            assert_eq!(used["res_wood"],kiln+cooking+household);
            let reconciles=|rows:&[i128]|used["res_wood"]==kiln+cooking+rows.iter().sum::<i128>();
            assert!(reconciles(&charges));
            let mut duplicate=charges.clone();
            duplicate.push(charges[0]);
            assert!(!reconciles(&duplicate));
            assert!(!reconciles(&charges[1..]));
            println!("FUEL heating={household} cooking={cooking} kiln={kiln} outflow={}",used["res_wood"]);
            assert!(pot_export);
        }
        if day==90{assert!(replacement&&salt_export&&market>0);}
        if matches!(day,10|45|90|140){
            warehouses(g,day);
            println!("ECONOMY day={day} trips={entries}/{exits} imports={inward} exports={outward} fires={household} fuelSales={fuel} wearDays={worn} clothingLost={cloth_lost} clothingSales={garments} toolUses={tools} peakStow={peak}");
        }
        if day==140{
            println!("REPAIR total={repairs}");
            assert!(repairs>0);
            println!("REPLACED lost, bought and wearing at day's end {}",replaced.len());
            assert!(!replaced.is_empty());
            assert!(entries>0&&exits>0&&inward>0&&outward>0);
            assert!(household>0&&fuel>0&&cloth_lost>0&&garments>0&&tools>0);
        }
        // #162 实证下限：保留绝对人数并防止扩县时存活比例低于 465/752。
        if day==140{assert!(alive>=465&&alive*752>=count*465);}
        if day%35==0||matches!(day,45|90){
            let bytes=snapshot(&mut s,day);
            if day==45{bytes_45=bytes;}
            if day==140{assert!(bytes*10<=bytes_45*11,"day 140 save {bytes} exceeded 110% of day 45 {bytes_45}");}
        }
    }
    // 第 45 天之后不再累加缺盐人日，先完成所有存读与存活观测再核该窗口。
    check_nutrition_window(days).unwrap();
    crate::phases::report();
}
