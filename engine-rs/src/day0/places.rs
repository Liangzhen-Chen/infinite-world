use super::{world::*,grid::Grid,catalog::Catalog};
use crate::body::{Table,ratio};
use serde_json::{json,Value};
use std::collections::{BTreeSet,BTreeMap};

pub(super) struct Geography {
    pub places:Value,pub terrain:Vec<Value>,pub backdrop:Value,pub homes:Table<Vec<String>>,
    pub sources:Value,pub plots:Value,pub phases:Value,pub orgs:Table<String>,
    pub roads:Vec<Value>,pub climate:Value,
}
pub(super) fn land(seed:i64,id:&str,minute:i64,place:&Value)->Value{
    crate::travel::landing(seed,id,minute,list(&place["targets"]).iter().map(|p|(&p[0],text(&p[1]))))
        .cloned().map(|mut p|{p["coarse"]=json!(true);p}).unwrap_or_default()
}
impl World<'_>{
    pub fn chain<'a>(&'a self,id:&'a str)->Vec<&'a str>{
        let mut path=vec![];
        let mut at=Some(id);
        while let Some(k)=at{
            assert!(!path.contains(&k),"place cycle {k}");
            path.push(k);
            at=obj(self.table("place")).get(k).expect("missing place")["parent"].as_str();
        }
        path
    }
    pub fn has(&self,id:&str,role:&str)->bool{
        self.table("place")[id]["classes"].as_array().is_some_and(|a|a.contains(self.get("gen",role)))
    }
    fn growth_plot(&self,kind:&str,stock:&str,source:&Value,scheme:&Value,catalog:&Catalog,amount:i64)->Option<Value>{
        let plant=self.get("growth","crop");
        let wild=&self.get("growth","wild")[kind];
        if plant["kind"]!=kind&&wild.is_null(){return None;}
        let pair=&catalog.pairs[stock];
        let seasons=self.vocab("season");
        let val=|v:&Value|v.as_f64().unwrap();
        let fraction=|v:&Value|val(&v["num"])/val(&v["den"]);
        let daily=|f:&dyn Fn(f64)->i64|rows(seasons,|_,s|json!(f(val(&s["growth"]))));
        let mut plot=json!({"kind":kind,"stock":stock,"ratio":pair.count});
        if plant["kind"]==kind{
            let spec=&plant["byMaterial"][stock];
            let kg=val(&self.table("item")[text(&catalog.items[&pair.product]["item"])]["massKg"]);
            let cap=(val(&source["targetAreaM2"])/10000.*val(&spec["yieldKgPerHa"])/(pair.count as f64*kg)).floor() as i64;
            assert!(cap>0,"crop plot below one stock unit {source}");
            let floor=int(&spec["activeMinGdd"])*1000;
            plot["cap"]=json!(cap);
            plot["crop"]=json!({"floor":floor,"ripe":int(&spec["maturityGdd"])*1000});
            plot["daily"]=daily(&|g|(g*val(&spec["gddPerGrowth"])*1000.).round() as i64);
            let phase=&self.table("place")[self.chain(text(&source["parent"])).into_iter().find(|id|
                self.table("place")[*id]["seasonScheme"]==*scheme).unwrap()]["phaseOffset"];
            let today=obj(seasons).iter().find(|(_,s)|s["scheme"]==*scheme&&fraction(&s["phaseFrom"])<=fraction(phase)
                &&fraction(phase)<fraction(&s["phaseTo"])).unwrap().0;
            plot["initial"]=json!({"stage":if int(&plot["daily"][today])>=floor{"growing"}else{"dormant"},"milli":0});
        }else{
            let mean:f64=obj(seasons).values().filter(|v|v["scheme"]==*scheme)
                .map(|v|val(&v["growth"])*(fraction(&v["phaseTo"])-fraction(&v["phaseFrom"]))).sum();
            let scale=1_000_000_000i64;
            let year=fraction(self.get("astro","yearDays"));
            assert!(mean>0.);
            plot["cap"]=json!(amount);
            plot["scale"]=json!(scale);
            plot["daily"]=daily(&|g|(val(&wild["yearFraction"])*g/mean/year*scale as f64).round() as i64);
            plot["initial"]=json!({"rem":"0"});
        }
        Some(plot)
    }
    // 一处存量单元在一种取法下的取用行与地块。县内地点与外埠聚落共用。
    fn deposit(&self,kind:&str,spec:&Value,unit:(&str,&Value),scheme:&Value,catalog:&Catalog,facility:bool,owners:&[&str])->Option<(Value,Option<Value>)>{
        let (id,row)=unit;
        let stock=row[text(&spec["unitField"])].as_str()?;
        let pair=catalog.pairs.get(stock)?;
        let vessel=self.vocab("matter")[text(&spec["matter"])]["needsContainer"]==true;
        if vessel&&!facility{return None;}
        let field=spec["amountField"].as_str().or_else(||vessel.then(||text(&self.get("economyLedger","stockOpening")["amountDimension"])));
        let amount=field.map_or(0,|key|{
            let unit_from=text(&self.dims["place"]["dimensions"][key]["unit"]);
            ratio(int(&row[key]),self.si(unit_from),self.si(&pair.unit))
        });
        let plot=self.growth_plot(kind,stock,row,scheme,catalog,amount);
        Some((json!({"unit":id,"kind":kind,"owners":owners,"facility":facility,"stock":stock,
            "product":pair.product,"vessel":vessel,"qty":(amount*pair.count).to_string()}),plot))
    }
    pub fn geography(&self,bake:&Value,biomes:&Value,catalog:&Catalog,avatar:&str)->Geography{
        let p=self.table("place");
        let mut grid=Grid::read(self,bake);
        let w=grid.w;
        let side=grid.side;
        let mut homes=Table::<Vec<String>>::new();
        let mut orgs=Table::new();
        for (id,o) in obj(self.table("org")){
            if o["orgKind"].as_str().is_some_and(|k|self.vocab("orgkind")[k]["settlement"]==true){
                let seat=text(&o["seat"]);
                assert!(orgs.insert(seat.to_owned(),id.clone()).is_none());
                if p[seat]["genOpen"]==true{homes.insert(seat.to_owned(),vec![]);}
            }
        }
        let mut places=json!({});
        let mut sources=json!({});
        let mut plots=json!({});
        let mut phases=json!({});
        let mut climate=json!({});
        let mut cells=BTreeSet::new();
        let mut footprints=BTreeMap::new();
        let mut bounds=BTreeSet::new();
        // 聚落席位由相应组织管辖，其余地点沿 originSite 追溯。行政父级
        // 仅用于寻找所属的镇，不能据此向下授予地点的经营权。
        let governor=|name:&str|{
            let mut site=Some(name);
            let mut seen=BTreeSet::new();
            while let Some(s)=site{
                assert!(seen.insert(s),"origin site cycle");
                if let Some((seat,_))=orgs.get_key_value(s){return Some(seat.as_str());}
                site=p[s]["originSite"].as_str();
            }
            None
        };
        let restricted=list(self.get("polity","restrictedTenures")).contains(&self.get("polity","rolesKinds")["governs"]);
        for (id,r) in obj(p){
            let chain=self.chain(id);
            let town=chain.iter().find_map(|&name|governor(name));
            let Some(town)=town.filter(|s|homes.contains_key(*s)) else{continue};
            let cell=chain.iter().copied().find(|&v|p[v]["seasonScheme"].is_string()).expect("missing climate");
            let local=&p[cell];
            if climate.get(cell).is_none(){
                let proto=text(&local["climateProto"]);
                let curves=&self.get("climateProto",proto)["seasonCurve"];
                climate[cell]=json!({"common":local["weatherCommonality"],"wind":local["prevailingWindDeg"],
                    "term":local["termScheme"],"lat":local["latitudeDeg"],"curves":rows(curves,|_,v|json!(points(v)))});
            }
            let mut draw:Vec<_>=chain.iter().copied().filter(|&k|p[k]["accessStock"].is_string()).collect();
            if let Some(unit)=chain.iter().copied().find(|&k|self.has(k,"roleTract")){
                if !draw.contains(&unit){draw.push(unit);}
            }
            let access=r["accessStock"].as_str();
            let unit=access.unwrap_or(id);
            let mut products=vec![];
            let owners:Vec<_>=governor(unit).filter(|_|restricted).map(|s|orgs[s].as_str()).into_iter().collect();
            for (kind,spec) in obj(self.vocab("stock_kind")).iter().filter(|_|access.is_some()||self.has(id,"roleTract")){
                let Some((row,plot))=self.deposit(kind,spec,(unit,&p[unit]),&local["seasonScheme"],catalog,access.is_some(),&owners) else{continue};
                if let Some(plot)=plot{plots[unit]=plot;}
                products.push(row);
            }
            products.sort_by(|a,b|text(&a["stock"]).cmp(text(&b["stock"])));
            if !products.is_empty(){sources[id]=json!(products);}
            if homes.contains_key(id)||plots.get(id).is_some(){
                phases[id]=json!({"known":true,"gaps":[],"value":local["phaseOffset"]});
            }
            let public=!r["accessClass"].as_str().is_some_and(|k|self.vocab("access")[k]["needsGrant"]==true);
            let tools=r["intendedType"].as_str().and_then(|k|self.table("facility_type")[k]["tools"].as_array()).cloned().unwrap_or_default();
            let mut place=json!({"chain":chain,"town":town,"points":draw,"landmark":public&&(!products.is_empty()||r["intendedType"].is_string()),
                "facility":r["intendedType"],"tools":tools,"cell":cell,"scheme":local["seasonScheme"],"anchor":null,"landing":null,
                "structure":null,"cells":[],"targets":[],"dry":[],"blocked":[]});
            if self.has(id,"roleFacility"){
                let form=&self.vocab("bform")[text(&r["form"])];
                let facing=int(&r["facing"])*int(self.get("facility","blueprintRotationSteps"))/int(self.get("grid","facingDirections"));
                let floors=int(&r["storeys"]);
                place["structure"]=json!({"floors":floors,"facing":facing,"walled":form["walled"],"roofed":form["roofed"]});
                if public&&form["roofed"]==true&&chain.iter().skip(1).any(|&k|p[k]["genOpen"]==true){
                    homes.get_mut(town).unwrap().push(id.clone());
                }
                let plan=self.plan(id);
                let base=grid.ground(plan[0])+int(&r["groundOffsetStoreys"])+int(&form["storeyBase"])+1;
                for [x,y] in plan{
                    cells.insert([x.div_euclid(side),y.div_euclid(side)]);
                    let ground=grid.ground([x,y]);
                    for z in base..base+floors{
                        assert!(footprints.insert([x,y,z],id).is_none(),"building overlap {id}");
                        let pt=json!({"w":w,"x":x,"y":y,"z":z});
                        place["cells"].as_array_mut().unwrap().push(json!({"w":w,"x":x,"y":y}));
                        place["targets"].as_array_mut().unwrap().push(json!([pt,format!("[{w},{x},{y},{z}]")]));
                        if ground==z{place["blocked"].as_array_mut().unwrap().push(pt);}
                    }
                }
            }
            if let Some(region)=grid.regions.get(id){
                let [l,b,right,top]:[i64;4]=serde_json::from_value(region["bbox"].clone()).unwrap();
                for y in b-1..=top{for x in l-1..=right{cells.insert([x,y]);}}
            }
            places[id]=place;
        }
        let channels=grid.channels();
        let mut needed=BTreeSet::new();
        for &[x,y] in &cells{
            for cell in [[x,y],[x+1,y],[x-1,y],[x,y+1],[x,y-1]]{
                if let Some(id)=grid.owner(cell){needed.insert(id.to_owned());}
            }
        }
        grid.beds(&channels,&needed);
        let mut terrain=vec![];
        let mut ordered:Vec<_>=cells.into_iter().collect();
        ordered.sort_by_key(|&[x,y]|(y,x));
        for cell in ordered{
            let Some(owner)=grid.owner(cell) else{continue};
            let [x,y]=grid.center(cell);
            let Some(h)=grid.height([x,y]) else{continue};
            let class=grid.class(cell);
            let wet=class.is_some_and(|(_,v)|v);
            let [rx,ry]=cell;
            let cover=biomes["locations"][owner]["biome"].as_array().cloned().unwrap_or_default();
            terrain.push(json!({"w":w,"x":rx*side,"y":ry*side,"z":h as f64/self.scale as f64,
                "owner":owner,"class":class.map(|p|p.0),"wet":wet,"cover":cover,"origin":p[owner]["originSite"]}));
            if let Some(place)=places.get_mut(owner){
                // 格心地面被建筑占住时，落到同格内离格心最近、上下都没有建筑的空地。井台与地面是否同层随地形起伏而变。
                let open=if footprints.contains_key(&[x,y,grid.ground([x,y])]){
                    (0..side*side).map(|k|[rx*side+k%side,ry*side+k/side])
                        .filter(|&[a,b]|footprints.range([a,b,i64::MIN]..=[a,b,i64::MAX]).next().is_none())
                        .min_by_key(|&[a,b]|((a-x).pow(2)+(b-y).pow(2),b,a))
                }else{Some([x,y])};
                if let Some([x,y])=open{
                    let z=grid.ground([x,y]);
                    place["targets"].as_array_mut().unwrap().push(json!([{"w":w,"x":x,"y":y,"z":z,"coarse":true},format!("[{w},{rx},{ry}]")]));
                }
                if class.is_some()&&!wet{place["dry"].as_array_mut().unwrap().push(json!([w,rx,ry]));}
            }
        }
        for (id,place) in places.as_object_mut().unwrap(){
            place["anchor"]=land(self.seed,id,0,place);
            if homes.contains_key(id){
                bounds.insert(["x","y"].map(|key|int(&place["anchor"][key]).div_euclid(side)));
            }
            if homes.values().any(|v|v.contains(id)){place["landing"]=land(self.seed,avatar,self.at,place);}
        }
        // 外埠聚落的取用点不进县内路网、名册和视野，只借口岸所在格的季节。没有落脚格，谁也走不到。
        for route in list(self.get("economyLedger","externalMarkets")){
            let gate=text(&route["gate"]);
            let local=&p[self.chain(gate).into_iter().find(|&v|p[v]["seasonScheme"].is_string()).expect("missing climate")];
            for plot in list(&route["settlement"]["plots"]){
                let id=text(&plot["id"]);
                assert!(p.get(id).is_none()&&places.get(id).is_none(),"duplicate outpost {id}");
                let mut row=plot.clone();
                row["parent"]=json!(gate);
                let mut products=vec![];
                for (kind,spec) in obj(self.vocab("stock_kind")){
                    let vessel=self.vocab("matter")[text(&spec["matter"])]["needsContainer"]==true;
                    let Some((source,plot))=self.deposit(kind,spec,(id,&row),&local["seasonScheme"],catalog,vessel,&[text(&route["node"])]) else{continue};
                    if let Some(plot)=plot{
                        plots[id]=plot;
                        phases[id]=json!({"known":true,"gaps":[],"value":local["phaseOffset"]});
                    }
                    products.push(source);
                }
                assert!(!products.is_empty(),"empty outpost {id}");
                sources[id]=json!(products);
                places[id]=json!({"chain":[id],"town":null,"points":[id],"landmark":false,"facility":null,"tools":[],"cell":null,
                    "scheme":local["seasonScheme"],"anchor":null,"landing":null,"structure":null,"cells":[],"targets":[],"dry":[],"blocked":[]});
            }
        }
        let [left,bottom]=[0,1].map(|i|bounds.iter().map(|p|p[i]).min().unwrap());
        let [right,top]=[0,1].map(|i|bounds.iter().map(|p|p[i]).max().unwrap());
        let step=((right-left).max(top-bottom)+39).div_euclid(40).max(1);
        let margin=step*3;
        let mut relief=vec![];
        for y in (bottom-margin..=top+margin).step_by(step as usize){
            for x in (left-margin..=right+margin).step_by(step as usize){
                let pos=grid.center([x,y]);
                if let Some(h)=grid.height(pos){relief.push(json!([pos[0],pos[1],h as f64/self.scale as f64]));}
            }
        }
        let water:Vec<_>=channels.values().flatten().filter(|[x,y]|(left-margin..=right+margin).contains(x)
            &&(bottom-margin..=top+margin).contains(y)).map(|[x,y]|[x*side,y*side]).collect();
        let backdrop=json!({"span":step*side,"water":water,"relief":relief});
        let roads=list(&self.rules["routes"]).iter().filter(|r|list(&r["modes"]).contains(self.get("travel","routeMode")))
            .map(|r|json!({"from":r["from"],"to":r["to"],"closed":r["closedSeasons"],
                "length":fixed(&r["lengthKm"])*fixed(&r["terrainMultiplier"])})).collect();
        Geography{places,terrain,backdrop,homes,sources,plots,phases,orgs,roads,climate}
    }
}
