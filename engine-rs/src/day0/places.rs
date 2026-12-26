use super::{world::*,grid::Grid,catalog::Catalog,Context,Error,ensure};
use crate::body::{Table,UNIT};
use serde_json::{json,Value};
use std::collections::{BTreeSet,BTreeMap};

pub(super) struct Geography {
    pub places:Value,pub terrain:Vec<Value>,pub backdrop:Value,pub homes:Table<Vec<String>>,
    pub sources:Value,pub plots:Value,pub phases:Value,pub orgs:Table<String>,
    pub roads:Vec<Value>,pub climate:Value,
}
impl Geography{
    pub fn place(&self,id:&str)->Result<&Value,Error>{self.places.get(id).ok_or_else(||format!("place {id} is outside the county").into())}
    pub fn org(&self,seat:&str)->Result<&str,Error>{Ok(lookup(&self.orgs,"settlement seat",seat)?)}
}
pub(super) fn land(seed:i64,id:&str,minute:i64,place:&Value)->Result<Value,Error>{
    let targets=place.list("targets")?.iter().map(|p|Ok((&p[0],text(&p[1])?))).collect::<Result<Vec<_>,Error>>().at("targets")?;
    Ok(crate::travel::landing(seed,id,minute,targets.into_iter())
        .cloned().map(|mut p|{p["coarse"]=json!(true);p}).unwrap_or_default())
}
fn fraction(v:&Value)->Result<(i64,i64),Error>{
    let (num,den)=(v.int("num")?,v.int("den")?);
    ensure(den>0,format_args!("den: expected positive number, found {den}"))?;
    Ok((num,den))
}
fn before((a,b):(i64,i64),(x,y):(i64,i64))->bool{
    i128::from(a)*i128::from(y)<i128::from(x)*i128::from(b)
}
// 面积、单产、单件质量同用 UNIT 标度。正数逐次整除与最后一次向下取整等价。
fn crop_capacity(area:i64,yield_kg:i64,kg:i64,count:i64)->Result<i64,Error>{
    ensure(area>0&&yield_kg>=0&&kg>0&&count>0,"invalid crop area, yield or stock mass")?;
    let cap=i128::from(area)*i128::from(yield_kg)/10_000/i128::from(UNIT)/i128::from(kg)/i128::from(count);
    i64::try_from(cap).at("crop capacity")
}
// 保留季长的精确分母。返回各季增长率按季长加权的和，以及一年所含的相位格数。
fn seasonal_sum(seasons:&Value,scheme:&Value)->Result<(i128,i64),Error>{
    let (mut sum,mut ticks)=(0i128,1);
    for (id,s) in obj(seasons)?.iter().filter(|(_,s)|s["scheme"]==*scheme){
        let add=||{
            let (a,b)=s.field("phaseFrom",fraction)?;
            let (x,y)=s.field("phaseTo",fraction)?;
            let next=lcm(ticks,lcm(b,y)?)?;
            let span=i128::from(x)*i128::from(next/y)-i128::from(a)*i128::from(next/b);
            let growth=s.fine("growth")?;
            ensure(span>0&&growth>=0,"invalid season span or growth")?;
            let weight=span.checked_mul(growth.into()).ok_or("season weight overflow")?;
            let total=sum.checked_mul((next/ticks).into()).and_then(|n|n.checked_add(weight)).ok_or("season sum overflow")?;
            Ok::<_,Error>((total,next))
        };
        (sum,ticks)=add().at(format_args!("season.{id}"))?;
    }
    ensure(sum>0,format_args!("season: scheme {scheme} never grows"))?;
    Ok((sum,ticks))
}
// 增长率乘完整个有理系数再四舍五入。比较余数避免给大分子加半个分母溢出。
fn daily_growth(growth:i64,num:i128,den:i128)->Result<i64,Error>{
    ensure(growth>=0&&num>=0&&den>0,"invalid growth rate")?;
    let n=num.checked_mul(growth.into()).ok_or("daily growth overflow")?;
    i64::try_from(n/den+i128::from(n%den>=den-den/2)).at("daily growth")
}
impl World<'_>{
    pub fn chain<'a>(&'a self,id:&'a str)->Result<Vec<&'a str>,Error>{
        let mut path=vec![];
        let mut at=Some(id);
        while let Some(k)=at{
            ensure(!path.contains(&k),format_args!("place cycle {k}"))?;
            path.push(k);
            at=self.row("place",k).at(format_args!("place.{id}: parent"))?["parent"].as_str();
        }
        Ok(path)
    }
    pub fn has(&self,id:&str,role:&str)->Result<bool,Error>{
        let class=self.get("gen",role)?;
        Ok(self.row("place",id)?["classes"].as_array().is_some_and(|a|a.contains(class)))
    }
    // 沿行政上级找最近一处登记了季节的地点。
    fn climate_cell<'a>(&self,chain:&[&'a str])->Result<(&'a str,&Value),Error>{
        for &k in chain{
            let row=self.row("place",k)?;
            if row["seasonScheme"].is_string(){return Ok((k,row));}
        }
        Err("seasonScheme: missing climate".into())
    }
    fn growth_plot(&self,kind:&str,stock:&str,source:&Value,scheme:&Value,catalog:&Catalog,amount:i64)->Result<Option<Value>,Error>{
        let plant=self.get("growth","crop")?;
        let wild=&self.get("growth","wild")?[kind];
        if plant["kind"]!=kind&&wild.is_null(){return Ok(None);}
        let pair=lookup(&catalog.pairs,"stock",stock)?;
        let seasons=self.vocab("season")?;
        let daily=|num,den|rows(seasons,|_,s|Ok(json!(daily_growth(s.fine("growth")?,num,den)?))).at("season");
        let mut plot=json!({"kind":kind,"stock":stock,"ratio":pair.count});
        if plant["kind"]==kind{
            let place=format!("growth.crop.byMaterial.{stock}");
            let spec=&plant["byMaterial"][stock];
            let item=catalog.good(&pair.product)?.text("item")?;
            let kg=self.row("item",item)?.fine("massKg").at(format_args!("item.{item}"))?;
            let cap=crop_capacity(source.fine("targetAreaM2")?,spec.fine("yieldKgPerHa").at(&place)?,kg,pair.count)?;
            ensure(cap>0,format_args!("targetAreaM2: crop plot below one stock unit {source}"))?;
            let milli=|key:&str|spec.int(key).and_then(|n|n.checked_mul(1000).ok_or_else(||format!("{key}: out of range").into())).at(&place);
            let floor=milli("activeMinGdd")?;
            plot["cap"]=json!(cap);
            plot["crop"]=json!({"floor":floor,"ripe":milli("maturityGdd")?});
            let gdd=spec.fine("gddPerGrowth").at(&place)?;
            plot["daily"]=daily(i128::from(gdd)*1000,i128::from(UNIT).pow(2))?;
            let mut phase=None;
            for id in self.chain(source.text("parent")?)?{
                let row=self.row("place",id)?;
                if row["seasonScheme"]==*scheme{phase=Some(row.field("phaseOffset",fraction).at(format_args!("place.{id}"))?);break;}
            }
            let phase=phase.ok_or_else(||format!("parent: no ancestor in season scheme {scheme}"))?;
            let mut today=None;
            for (id,s) in obj(seasons)?{
                let span=||Ok::<_,Error>(!before(phase,s.field("phaseFrom",fraction)?)&&before(phase,s.field("phaseTo",fraction)?));
                if s["scheme"]==*scheme&&span().at(format_args!("season.{id}"))?{today=Some(id);break;}
            }
            let today=today.ok_or_else(||format!("season: scheme {scheme} does not cover phase {phase:?}"))?;
            plot["initial"]=json!({"stage":if plot["daily"].int(today)?>=floor{"growing"}else{"dormant"},"milli":0});
        }else{
            let (sum,ticks)=seasonal_sum(seasons,scheme)?;
            let scale=1_000_000_000i64;
            let (days,years)=self.read_rule("astro","yearDays",fraction)?;
            ensure(days>0,"astro.yearDays: expected positive year length")?;
            let share=wild.fine("yearFraction").at(format_args!("growth.wild.{kind}"))?;
            // 当季增长率与全年均值的 UNIT 约去，年再生比例还须除一次 UNIT。
            let num=(i128::from(share)*i128::from(scale)).checked_mul(ticks.into())
                .and_then(|n|n.checked_mul(years.into())).ok_or("wild growth numerator overflow")?;
            let den=sum.checked_mul(i128::from(days)*i128::from(UNIT)).ok_or("wild growth denominator overflow")?;
            plot["cap"]=json!(amount);
            plot["scale"]=json!(scale);
            plot["daily"]=daily(num,den)?;
            plot["initial"]=json!({"rem":"0"});
        }
        Ok(Some(plot))
    }
    // 一处存量单元在一种取法下的取用行与地块。县内地点与外埠聚落共用。
    fn deposit(&self,kind:&str,spec:&Value,unit:(&str,&Value),scheme:&Value,catalog:&Catalog,facility:bool,owners:&[&str])->Result<Option<(Value,Option<Value>)>,Error>{
        let (id,row)=unit;
        let Some(stock)=row[spec.text("unitField")?].as_str() else{return Ok(None)};
        let Some(pair)=catalog.pairs.get(stock) else{return Ok(None)};
        let vessel=self.needs_vessel(spec)?;
        if vessel&&!facility{return Ok(None);}
        let field=match spec["amountField"].as_str(){
            None if vessel=>Some(self.read_rule("economyLedger","stockOpening",|v|v.text("amountDimension"))?),
            field=>field,
        };
        let amount=match field{
            Some(key)=>{
                let unit_from=self.dim("place")?["dimensions"][key].text("unit").at(format_args!("place.dimensions.{key}"))?;
                ratio(row.int(key)?,self.si(unit_from)?,self.si(&pair.unit)?).at(key)?
            },
            None=>0,
        };
        let plot=self.growth_plot(kind,stock,row,scheme,catalog,amount)?;
        let qty=amount.checked_mul(pair.count).ok_or("stock amount out of range")?;
        Ok(Some((json!({"unit":id,"kind":kind,"owners":owners,"facility":facility,"stock":stock,
            "product":pair.product,"vessel":vessel,"qty":qty.to_string()}),plot)))
    }
    fn needs_vessel(&self,spec:&Value)->Result<bool,Error>{Ok(self.term("matter",spec.text("matter")?)?["needsContainer"]==true)}
    pub fn geography(&self,bake:&Value,biomes:&Value,catalog:&Catalog,avatar:&str)->Result<Geography,Error>{
        let p=self.table("place")?;
        let mut grid=Grid::read(self,bake).at("grid-w0")?;
        let w=grid.w;
        let side=grid.side;
        let mut homes=Table::<Vec<String>>::new();
        let mut orgs=Table::new();
        for (id,o) in obj(self.table("org")?)?{
            let Some(kind)=o["orgKind"].as_str() else{continue};
            if self.term("orgkind",kind).at(format_args!("org.{id}"))?["settlement"]==true{
                let seat=o.text("seat").at(format_args!("org.{id}"))?;
                ensure(orgs.insert(seat.to_owned(),id.clone()).is_none(),format_args!("org.{id}: seat {seat} already governed"))?;
                if self.row("place",seat).at(format_args!("org.{id}: seat"))?["genOpen"]==true{homes.insert(seat.to_owned(),vec![]);}
            }
        }
        let mut places=Object::new();
        let mut sources=json!({});
        let mut plots=json!({});
        let mut phases=json!({});
        let mut climate=json!({});
        let mut cells=BTreeSet::new();
        let mut footprints=BTreeMap::new();
        let mut bounds:Vec<[i64;2]>=vec![];
        // 聚落席位由相应组织管辖，其余地点沿 originSite 追溯。行政父级
        // 仅用于寻找所属的镇，不能据此向下授予地点的经营权。
        let governor=|name:&str|{
            let mut site=Some(name);
            let mut seen=BTreeSet::new();
            while let Some(s)=site{
                ensure(seen.insert(s),format_args!("origin site cycle {s}"))?;
                if let Some((seat,_))=orgs.get_key_value(s){return Ok(Some(seat.as_str()));}
                site=self.row("place",s).at("originSite")?["originSite"].as_str();
            }
            Ok::<_,Error>(None)
        };
        let restricted=self.read_rule("polity","restrictedTenures",list)?.contains(&self.get("polity","rolesKinds")?["governs"]);
        let stock_kinds=obj(self.vocab("stock_kind")?)?;
        for (id,r) in obj(p)?{
            let mut compile=||{
                let chain=self.chain(id)?;
                let mut town=None;
                for &name in &chain{
                    town=governor(name)?;
                    if town.is_some(){break;}
                }
                let Some(town)=town.filter(|s|homes.contains_key(*s)) else{return Ok::<_,Error>(())};
                let (cell,local)=self.climate_cell(&chain)?;
                if climate.get(cell).is_none(){
                    let proto=local.text("climateProto").at(format_args!("place.{cell}"))?;
                    let curves=self.read_rule("climateProto",proto,|v|v.field("seasonCurve",|v|rows(v,|_,v|Ok(json!(points(v)?)))))?;
                    climate[cell]=json!({"common":local["weatherCommonality"],"wind":local["prevailingWindDeg"],
                        "term":local["termScheme"],"lat":local["latitudeDeg"],"curves":curves});
                }
                let mut draw:Vec<_>=chain.iter().copied().filter(|&k|p[k]["accessStock"].is_string()).collect();
                for &k in &chain{
                    if self.has(k,"roleTract")?{
                        if !draw.contains(&k){draw.push(k);}
                        break;
                    }
                }
                let access=r["accessStock"].as_str();
                let unit=access.unwrap_or(id);
                let mut products=vec![];
                let owner=if restricted{governor(unit).at("accessStock")?}else{None};
                let owners=owner.map(|s|lookup(&orgs,"settlement seat",s)).transpose()?.map(String::as_str).into_iter().collect::<Vec<_>>();
                if access.is_some()||self.has(id,"roleTract")?{
                    let row=self.row("place",unit).at("accessStock")?;
                    for (kind,spec) in stock_kinds{
                        let Some((row,plot))=self.deposit(kind,spec,(unit,row),&local["seasonScheme"],catalog,access.is_some(),&owners).at(kind)? else{continue};
                        if let Some(plot)=plot{plots[unit]=plot;}
                        products.push(row);
                    }
                }
                products.sort_by(|a,b|a["stock"].as_str().cmp(&b["stock"].as_str()));
                if !products.is_empty(){sources[id]=json!(products);}
                if homes.contains_key(id)||plots.get(id).is_some(){
                    phases[id]=json!({"known":true,"gaps":[],"value":local["phaseOffset"]});
                }
                let public=match r["accessClass"].as_str(){Some(k)=>self.term("access",k)?["needsGrant"]!=true,None=>true};
                let tools=match r["intendedType"].as_str(){Some(k)=>self.row("facility_type",k)?["tools"].as_array().cloned().unwrap_or_default(),None=>vec![]};
                let mut place=json!({"chain":chain,"town":town,"points":draw,"landmark":public&&(!products.is_empty()||r["intendedType"].is_string()),
                    "facility":r["intendedType"],"tools":tools,"cell":cell,"scheme":local["seasonScheme"],"anchor":null,"landing":null,
                    "structure":null,"cells":[],"targets":[],"dry":[],"blocked":[]});
                if self.has(id,"roleFacility")?{
                    let form=self.term("bform",r.text("form")?)?;
                    let facing=self.turns(r.int("facing")?)?;
                    let floors=r.int("storeys")?;
                    place["structure"]=json!({"floors":floors,"facing":facing,"walled":form["walled"],"roofed":form["roofed"]});
                    if public&&form["roofed"]==true&&chain.iter().skip(1).any(|&k|p[k]["genOpen"]==true){
                        homes.entry(town.to_owned()).or_default().push(id.clone());
                    }
                    let plan=self.plan(id)?;
                    let first=*plan.first().ok_or("planCells: empty building")?;
                    let base=grid.ground(first)?+r.int("groundOffsetStoreys")?+form.int("storeyBase").at("bform")?+1;
                    let top=base.checked_add(floors).ok_or("storeys: out of range")?;
                    for [x,y] in plan{
                        cells.insert([x.div_euclid(side),y.div_euclid(side)]);
                        let ground=grid.ground([x,y])?;
                        for z in base..top{
                            ensure(footprints.insert([x,y,z],id).is_none(),format_args!("building overlap at {:?}",[x,y,z]))?;
                            let pt=json!({"w":w,"x":x,"y":y,"z":z});
                            push(&mut place,"cells",json!({"w":w,"x":x,"y":y}))?;
                            push(&mut place,"targets",json!([pt,format!("[{w},{x},{y},{z}]")]))?;
                            if ground==z{push(&mut place,"blocked",pt)?;}
                        }
                    }
                }
                if let Some(region)=grid.regions.get(id){
                    let [l,b,right,top]:[i64;4]=serde_json::from_value(region["bbox"].clone()).at("bbox")?;
                    for y in b-1..=top{for x in l-1..=right{cells.insert([x,y]);}}
                }
                places.insert(id.clone(),place);
                Ok(())
            };
            compile().at(format_args!("place.{id}"))?;
        }
        let channels=grid.channels()?;
        let mut needed=BTreeSet::new();
        for &[x,y] in &cells{
            for cell in [[x,y],[x+1,y],[x-1,y],[x,y+1],[x,y-1]]{
                if let Some(id)=grid.owner(cell){needed.insert(id.to_owned());}
            }
        }
        grid.beds(&channels,&needed)?;
        let mut terrain=vec![];
        let mut ordered:Vec<_>=cells.into_iter().collect();
        ordered.sort_by_key(|&[x,y]|(y,x));
        for cell in ordered{
            let Some(owner)=grid.owner(cell) else{continue};
            let [x,y]=grid.center(cell);
            let Some(h)=grid.height([x,y])? else{continue};
            let class=grid.class(cell)?;
            let wet=class.is_some_and(|(_,v)|v);
            let [rx,ry]=cell;
            let cover=biomes["locations"][owner]["biome"].as_array().cloned().unwrap_or_default();
            terrain.push(json!({"w":w,"x":rx*side,"y":ry*side,"z":h as f64/self.scale as f64,
                "owner":owner,"class":class.map(|p|p.0),"wet":wet,"cover":cover,"origin":p[owner]["originSite"]}));
            if let Some(place)=places.get_mut(owner){
                // 格心地面被建筑占住时，落到同格内离格心最近、上下都没有建筑的空地。井台与地面是否同层随地形起伏而变。
                let open=if footprints.contains_key(&[x,y,grid.ground([x,y])?]){
                    (0..side*side).map(|k|[rx*side+k%side,ry*side+k/side])
                        .filter(|&[a,b]|footprints.range([a,b,i64::MIN]..=[a,b,i64::MAX]).next().is_none())
                        .min_by_key(|&[a,b]|((a-x).pow(2)+(b-y).pow(2),b,a))
                }else{Some([x,y])};
                if let Some([x,y])=open{
                    let z=grid.ground([x,y])?;
                    push(place,"targets",json!([{"w":w,"x":x,"y":y,"z":z,"coarse":true},format!("[{w},{rx},{ry}]")]))?;
                }
                if class.is_some()&&!wet{push(place,"dry",json!([w,rx,ry]))?;}
            }
        }
        for (id,place) in &mut places{
            place["anchor"]=land(self.seed,id,0,place).at(format_args!("place.{id}"))?;
            if homes.contains_key(id){
                bounds.push(place.field("anchor",|a|Ok([a.int("x")?.div_euclid(side),a.int("y")?.div_euclid(side)])).at(format_args!("place.{id}"))?);
            }
            if homes.values().any(|v|v.contains(id)){place["landing"]=land(self.seed,avatar,self.at,place).at(format_args!("place.{id}"))?;}
        }
        // 外埠聚落的取用点不进县内路网、名册和视野，只借口岸所在格的季节。没有落脚格，谁也走不到。
        for route in self.read_rule("economyLedger","externalMarkets",list)?{
            let mut outpost=||{
                let gate=route.text("gate")?;
                let (_,local)=self.climate_cell(&self.chain(gate).at("gate")?)?;
                let node=route.text("node")?;
                for plot in route["settlement"].list("plots").at("settlement")?{
                    let id=plot.text("id").at("settlement.plots")?;
                    ensure(p.get(id).is_none()&&places.get(id).is_none(),format_args!("duplicate outpost {id}"))?;
                    let mut row=plot.clone();
                    row["parent"]=json!(gate);
                    let mut products=vec![];
                    for (kind,spec) in stock_kinds{
                        let vessel=self.needs_vessel(spec).at(format_args!("stock_kind.{kind}"))?;
                        let Some((source,plot))=self.deposit(kind,spec,(id,&row),&local["seasonScheme"],catalog,vessel,&[node]).at(id)? else{continue};
                        if let Some(plot)=plot{
                            plots[id]=plot;
                            phases[id]=json!({"known":true,"gaps":[],"value":local["phaseOffset"]});
                        }
                        products.push(source);
                    }
                    ensure(!products.is_empty(),format_args!("empty outpost {id}"))?;
                    sources[id]=json!(products);
                    places.insert(id.to_owned(),json!({"chain":[id],"town":null,"points":[id],"landmark":false,"facility":null,"tools":[],"cell":null,
                        "scheme":local["seasonScheme"],"anchor":null,"landing":null,"structure":null,"cells":[],"targets":[],"dry":[],"blocked":[]}));
                }
                Ok::<_,Error>(())
            };
            outpost().at("economyLedger.externalMarkets")?;
        }
        let range=|i:usize|{
            let values=||bounds.iter().map(|p|p[i]);
            values().min().zip(values().max()).ok_or("place: no open settlement (genOpen)")
        };
        let ((left,right),(bottom,top))=(range(0)?,range(1)?);
        let step=((right-left).max(top-bottom)+39).div_euclid(40).max(1);
        let margin=step*3;
        let mut relief=vec![];
        for y in (bottom-margin..=top+margin).step_by(step as usize){
            for x in (left-margin..=right+margin).step_by(step as usize){
                let pos=grid.center([x,y]);
                if let Some(h)=grid.height(pos)?{relief.push(json!([pos[0],pos[1],h as f64/self.scale as f64]));}
            }
        }
        let water:Vec<_>=channels.values().flatten().filter(|[x,y]|(left-margin..=right+margin).contains(x)
            &&(bottom-margin..=top+margin).contains(y)).map(|[x,y]|[x*side,y*side]).collect();
        let backdrop=json!({"span":step*side,"water":water,"relief":relief});
        let mode=self.get("travel","routeMode")?;
        let mut roads=vec![];
        for (i,r) in lookup(self.rules,"table","routes").and_then(list).at("routes")?.iter().enumerate(){
            let mut road=||{
                if r.list("modes")?.contains(mode){
                    let length=r.fixed("lengthKm")?.checked_mul(r.fixed("terrainMultiplier")?).ok_or("lengthKm: out of range")?;
                    roads.push(json!({"from":r["from"],"to":r["to"],"closed":r["closedSeasons"],"length":length}));
                }
                Ok::<_,Error>(())
            };
            road().at(format_args!("routes.{i}"))?;
        }
        Ok(Geography{places:Value::Object(places),terrain,backdrop,homes,sources,plots,phases,orgs,roads,climate})
    }
}

#[cfg(test)]
mod tests{
    use super::*;

    #[test]
    fn plot_capacity_and_growth_boundaries()->Result<(),Error>{
        // 每个存量单位两件、每件半公斤，单产一公斤。恰好一公顷才足一整份。
        for (area,cap) in [(9999.9999,0),(10000.,1),(10000.0001,1),(20000.,2)]{
            assert_eq!(crop_capacity(fine(&json!(area))?,UNIT,UNIT/2,2)?,cap);
            assert_eq!((area/10000_f64).floor() as i64,cap);
        }
        for (rate,want) in [(0.,0),(0.1249,62),(0.125,63),(0.1251,63)]{
            let got=daily_growth(fine(&json!(rate))?,i128::from(UNIT/2)*1000,i128::from(UNIT).pow(2))?;
            assert_eq!(got,want);
            assert_eq!((rate*0.5_f64*1000.).round() as i64,want);
        }
        assert_eq!(daily_growth(1,1,3)?,0);
        assert_eq!(daily_growth(1,2,3)?,1);
        assert!(daily_growth(1,1,0).is_err());
        assert!(daily_growth(2,i128::MAX,1).is_err());
        assert!(daily_growth(1,i128::MAX,1).is_err());
        assert!(crop_capacity(UNIT,UNIT,0,1).is_err());
        assert!(crop_capacity(i64::MAX,i64::MAX,1,1).is_err());
        Ok(())
    }

    #[test]
    fn season_weights_keep_fractional_phase_boundaries()->Result<(),Error>{
        // 同一分界写成 1/3 和 2/6。按相位加权为 1/4 × 1/3 + 1 × 2/3 = 3/4。
        let scheme=json!("test");
        let mut seasons=json!({
            "first":{"scheme":scheme,"growth":0.25,"phaseFrom":{"num":0,"den":1},"phaseTo":{"num":1,"den":3}},
            "last":{"scheme":scheme,"growth":1,"phaseFrom":{"num":2,"den":6},"phaseTo":{"num":1,"den":1}}
        });
        let (sum,ticks)=seasonal_sum(&seasons,&scheme)?;
        assert_eq!(sum*4,i128::from(ticks)*i128::from(UNIT)*3);
        assert!(!before((1,3),(2,6))&&!before((2,6),(1,3)));
        assert!(before((1,3),(2,5)));
        seasons["last"]["phaseTo"]["den"]=json!(0);
        assert!(seasonal_sum(&seasons,&scheme).is_err());
        Ok(())
    }

    // 逐地块对照迁移前的公式，含外埠地块。旧浮点口径只用于核对现行世界资料。
    #[test]
    fn opening_plots_match_previous_arithmetic()->Result<(),Error>{
        let root=std::path::Path::new("../world");
        let day=crate::day0::Day0::read(root,None)?;
        let w=World::read(root,&day.rules)?;
        let catalog=w.catalog(&w.playable()?)?;
        let county=&day.initial.county;
        let plots=county["regrowth"].obj("plots")?;
        let seasons=obj(w.vocab("season")?)?;
        let real=|v:&Value|v.as_f64().unwrap();
        let frac=|v:&Value|real(&v["num"])/real(&v["den"]);
        let year=frac(w.get("astro","yearDays")?);
        let mut crops=0;
        for (id,p) in plots{
            let scheme=&county["places"][id]["scheme"];
            let local=||seasons.iter().filter(|(_,s)|s["scheme"]==*scheme);
            let daily=|f:&dyn Fn(f64)->f64|for (key,s) in seasons{
                assert_eq!(p["daily"][key],f(real(&s["growth"])).round() as i64,"{id} {key}");
            };
            if let Some(crop)=p.get("crop"){
                crops+=1;
                let stock=p.text("stock")?;
                let spec=&w.get("growth","crop")?["byMaterial"][stock];
                let pair=&catalog.pairs[stock];
                let item=catalog.good(&pair.product)?.text("item")?;
                let kg=real(&w.row("item",item)?["massKg"]);
                let area=w.table("place")?.get(id).or_else(||w.get("economyLedger","externalMarkets").ok()?.as_array()?.iter()
                    .flat_map(|r|r["settlement"]["plots"].as_array().into_iter().flatten()).find(|r|r["id"]==*id)).unwrap();
                let cap=real(&area["targetAreaM2"])/10000.*real(&spec["yieldKgPerHa"])/(pair.count as f64*kg);
                assert_eq!(p["cap"],cap.floor() as i64,"{id}");
                daily(&|g|g*real(&spec["gddPerGrowth"])*1000.);
                let phase=frac(&county["phases"][id]["value"]);
                let (today,_)=local().find(|(_,s)|frac(&s["phaseFrom"])<=phase&&phase<frac(&s["phaseTo"])).unwrap();
                let stage=if p["daily"].int(today)?>=crop.int("floor")?{"growing"}else{"dormant"};
                assert_eq!(p["initial"],json!({"stage":stage,"milli":0}),"{id}");
            }else{
                let source=county.obj("sources")?.values().flat_map(|v|v.as_array().unwrap())
                    .find(|r|r["unit"]==*id&&r["stock"]==p["stock"]).unwrap();
                assert_eq!(p.int("cap")?*catalog.pairs[p.text("stock")?].count,source.text("qty")?.parse::<i64>()?,"{id}");
                let mean:f64=local().map(|(_,s)|real(&s["growth"])*(frac(&s["phaseTo"])-frac(&s["phaseFrom"]))).sum();
                let share=real(&w.get("growth","wild")?[p.text("kind")?]["yearFraction"]);
                daily(&|g|share*g/mean/year*1_000_000_000.);
            }
        }
        assert!(crops>0&&crops<plots.len());
        println!("seed {} plots {} crops {crops} seasons {} digest {}",w.seed,plots.len(),seasons.len(),day.manifest.state_digest);
        Ok(())
    }
}
