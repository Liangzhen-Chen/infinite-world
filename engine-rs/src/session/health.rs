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
    let mut weekly=[[[0usize;2];3];6];
    let mut w6_children=BTreeSet::new();
    let mut w6_houses=BTreeSet::new();
    let mut w6_empty_children=BTreeSet::new();
    let mut w6_empty_houses=BTreeSet::new();
    let mut w6_adult_salt=BTreeSet::new();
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
    for day in 1..=140usize{
        let c=&s.data;
        let g=&mut s.game;
        g.metrics=Default::default();
        let start=Instant::now();
        let result=g.step(c,c.day);
        let elapsed=start.elapsed().as_secs_f64();
        assert_eq!(result["result"],"ok","day {day} {result}");
        assert_eq!(g.minute,c.at+day as i64*c.day);
        g.verify_invariants(c).unwrap_or_else(|e|panic!("day {day}: {e}"));
        assert_eq!(g.ledger().opening_totals(c).unwrap(),before);
        let alive=c.residents.keys().filter(|id|!g.actors()[id.as_str()].lost).count();
        times.push(elapsed);
        let losses=g.metrics.losses.get(pot).copied().unwrap_or_default();
        if losses>0{first_break.get_or_insert(day);}
        if day<=45{
            assert_eq!(alive,count,"day {day}");
            worst=worst.max(losses);
            let funded:BTreeSet<_>=houses.iter().filter_map(|(id,h)|[h,id].iter().any(|k|
                g.ledger().held(k).any(|(_,l)|l.qty>0&&c.items.get(&l.resource).is_some_and(|v|v.medium))).then_some(h)).collect();
            // 只读日末全户及各成员实际持有的盐；现钱沿用同一 funded 观测。
            let salted:BTreeSet<_>=if (36..=42).contains(&day){
                houses.iter().filter_map(|(id,h)|[h,id].iter().any(|k|
                    g.ledger().held(k).any(|(_,l)|l.qty>0&&l.resource==salt)).then_some(h)).collect()
            }else{BTreeSet::new()};
            for (id,house) in &houses{
                let body=g.actors()[id].body_at(c,g.minute);
                let lack=body.needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity>=UNIT/2;
                let child=children.contains(id);
                days[usize::from(child)][usize::from(lack)]+=1;
                if child&&funded.contains(house){days[2][usize::from(lack)]+=1;}
                if day<=42{
                    let week=&mut weekly[(day-1)/7];
                    week[usize::from(child)][usize::from(lack)]+=1;
                    if child&&funded.contains(house){week[2][usize::from(lack)]+=1;}
                }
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
            // 成人实际摄盐按记录日期和人去重，周末再筛出本周曾有缺盐儿童的全部家户。
            if res==salt&&*n>0&&(36..=42).contains(&d)&&houses.contains_key(id)&&!children.contains(id){
                w6_adult_salt.insert((d,id.clone()));
            }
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
        if day==15{assert!(first_salt.is_some()&&first_break.is_some());}
        if day==45{
            let [grown,kid,funded]=days.map(|[ok,n]|n as f64/(ok+n) as f64);
            let mean=broken as f64/45.;
            println!("SALT_BUCKETS merch={merch:?} caravan={caravan:?} res_resale={res_resale:?} start_day={start_day} period_days={period_days}");
            for (week,counts) in weekly.iter().enumerate(){
                let [grown,kid,funded]=counts.map(|[ok,n]|n as f64/(ok+n) as f64);
                println!("WEEKLY_NUTRITION week={} days={}-{} counts={counts:?} rates={grown:.6}/{kid:.6}/{funded:.6}",week+1,week*7+1,(week+1)*7);
            }
            println!("NUTRITION {days:?} rates={grown:.6}/{kid:.6}/{funded:.6} sold={sold:?} eaten={eaten:?} pots={mean:.4} peak={worst} homes={homes} first={first_salt:?}/{first_break:?}");
            let adult_days=w6_adult_salt.iter().filter(|(_,id)|w6_houses.contains(&houses[id])).collect::<Vec<_>>();
            let adult_houses=adult_days.iter().map(|(_,id)|&houses[id]).collect::<BTreeSet<_>>();
            println!("W6_CHILD_DEFICIT {}",json!({"days":[36,42],"child_person_days":w6_children.len(),"child_households":w6_houses.len(),
                "no_salt_no_cash_child_person_days":w6_empty_children.len(),"no_salt_no_cash_households":w6_empty_houses.len(),
                "adult_salt_person_days":adult_days.len(),"adult_salt_households":adult_houses.len(),
                "adult_scope":"all_week6_deficit_child_households","stock_snapshot":"end_of_day_all_household_owners","adult_day":"eaten_timestamp"}));
            for (week,counts) in weekly.into_iter().enumerate(){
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
            if day==140{assert!(bytes<=bytes_45);}
        }
    }
    // 第 45 天之后不再累加缺盐人日，先完成所有存读与存活观测再核该窗口。
    check_nutrition_window(days).unwrap();
    crate::phases::report();
}
