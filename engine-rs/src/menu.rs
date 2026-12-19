use crate::{body::Table,data::County,game::Game,ledger::DENIED,view::{Menu,SubjectiveView}};
use serde_json::{json,Value};
use std::collections::BTreeSet;

impl Game {
    pub fn menu(&self,c:&County,opening:&[Value],subject:Option<&str>)->Menu {
        let mut menu=Menu{rows:vec![],unavailable:vec![],keys:Table::new()};
        let Some(id)=subject else {menu.rows=opening.to_vec();return menu};
        let actor=&self.actors[id];
        let v=self.perceive(c,id);
        let mut rows:Vec<_>=c.actions.iter().collect();
        rows.sort_by_key(|(_,r)|(r["menu"]["group"].as_str().unwrap_or_default(),r["menu"]["order"].as_i64()));
        for (action,rule) in rows {
            let Some(primitive)=c.primitive(action) else {continue};
            let op=primitive["op"].as_str().unwrap();
            if op=="create" || (op=="await")!=actor.lost || (actor.lost && actor.reshape.is_none()){continue;}
            let mut r=json!({"act":action,"actionId":action,"group":rule["menu"]["group"],"slots":{},"numbers":{}});
            let mut usable=true;
            let mut why=None;
            if rule["resumable"]==true {r["resumable"]=json!(true);}
            for (key,def) in rule["slots"].as_object().unwrap() {
                if def["kind"]=="number" {
                    let max=if def["max"].is_string(){c.parameters.max[rule["class"].as_str().unwrap()]}else{def["max"].as_i64().unwrap()};
                    let mut bounds=json!({"min":def["min"],"max":max,"unit":def["unit"]});
                    if def.get("of").is_some(){bounds["of"]=def["of"].clone();}
                    if def.get("default").is_some(){bounds["default"]=json!(c.parameters.expiry);}
                    r["numbers"][key]=bounds;
                    continue;
                }
                let list:Vec<String>=match key.as_str() {
                    "place"=>v.known.iter().map(|&site|c.geo.name(site)).filter(|&place| {
                        let Some(p)=c.places.get(place) else{return false;};
                        let from=&c.places[v.site];
                        if p.town!=from.town && p.town.as_deref()!=Some(place){return false;}
                        c.walk(v.site,&actor.pos,place,self.minute,v.speed).is_ok()
                    }).map(|s|s.to_string()).collect(),
                    "goods"=>{
                        let mut keys=Vec::new();
                        let mut goods=Vec::new();
                        let mut notes=Vec::new();
                        for (k,l) in &v.lots{
                            let Some(item)=c.items.get(&l.resource) else {continue};
                            let hand=l.place.is_none() && l.owner==id;
                            let ok=match op{
                                "ingest"=>!item.supply[&v.body.species].is_empty() && v.portion(c,&l.resource,1).is_ok(),
                                "stow"=>match primitive["paramsRX"]["direction"].as_str(){
                                    Some("stowdir_put")=>hand && c.can_put(l),
                                    Some("stowdir_pick")=>l.place.is_some()&&l.owner==id,
                                    Some("stowdir_wear")=>hand && c.can_wear(l),
                                    Some("stowdir_doff")=>hand && c.worn(l),
                                    Some("stowdir_takeout")=>hand && c.contained(l),
                                    _=>false
                                },
                                "offer.post"=>hand && l.loose && item.trade,
                                "offer.counter"=>hand && l.loose && item.trade && v.offers.iter().any(|o|o.maker!=id && o.want==l.resource),
                                _=>false,
                            };
                            if ok {
                                goods.push(l.resource.clone());
                                keys.push((l.owner.clone(),(*k).clone()));
                                notes.push(json!({"qty":l.qty.to_string(),"durability":null}));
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
                            if source.available==0 {why=Some("why_source_dry");continue;}
                            if op=="ingest.stock" && v.portion(c,&row.product,1).is_err(){continue;}
                            if op=="take" && self.limit(c,id,row).is_err(){why=Some("why_no_container");continue;}
                            if key=="method" {
                                candidates.extend(c.parameters.methods.iter().filter(|(_,m)|m.kinds.contains(&row.kind)).map(|(id,_)|id.clone()));
                            } else {candidates.insert(if key=="point"{source.point.to_owned()}else{row.stock.clone()});}
                        }
                        candidates.into_iter().collect()
                    }
                    "recipe"=>c.recipes.keys().filter(|name|self.craft_plan(c,id,name,1,self.minute,None).is_ok()).cloned().collect(),
                    "want"=>c.items.iter().filter(|(_,item)|item.trade).map(|(name,_)|name.clone()).collect(),
                    "offer"=>v.offers.iter().filter(|o|match op {
                        "offer.cancel"=>o.maker==id,
                        "offer.renew"=>o.maker==id&&o.thread.is_none(),
                        "offer.accept"=>o.maker!=id && self.payment(id,&o.want,o.want_qty).is_some(),
                        "offer.counter"=>o.maker!=id && v.lots.iter().any(|(_,l)|l.owner==id && l.place.is_none() && l.resource==o.want),
                        _=>false
                    }).map(|o|o.id.clone()).collect(),
                    _=>vec![],
                };
                if list.is_empty() {usable=false;}
                r["slots"][key]=json!(list);
            }
            if op=="sleep" && v.body.sleep(c.day).is_none() {usable=false;why=Some("why_not_tired");}
            if usable {
                v.links(&mut r,op);
                menu.rows.push(r);
            } else if let Some(reason)=why {
                menu.unavailable.push(json!({"act":action,"actionId":action,"group":rule["menu"]["group"],
                    "slots":{},"code":DENIED,"facts":{"reason":reason}}));
            }
        }
        menu
    }
}

impl SubjectiveView<'_> {
    fn links(&self,r:&mut Value,op:&str) {
        let mut bind=|name:&str,by:&str,f:&dyn Fn(&str,&str)->bool| {
            let a=r["slots"][by].as_array().unwrap();
            let b=r["slots"][name].as_array().unwrap();
            let allow:Vec<Vec<usize>>=a.iter().map(|key|b.iter().enumerate().filter_map(|(i,value)|
                f(key.as_str().unwrap(),value.as_str().unwrap()).then_some(i)).collect()).collect();
            r["cascade"][name]=json!({"by":by,"allow":allow});
        };
        match op {
            "take"|"ingest.stock"=>bind("stock","point",&|point,stock|self.here.iter().any(|s|s.point==point&&s.row.stock==stock)),
            "offer.post"=>bind("want","goods",&|a,b|a!=b),
            "offer.counter"=>bind("goods","offer",&|id,resource|self.offers.iter().any(|o|o.id==id && o.want==resource)),
            _=>{}
        }
    }
}
