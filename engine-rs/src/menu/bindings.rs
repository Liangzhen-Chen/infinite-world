//! Optional presentation projection. Only references already present on this
//! screen cross the wire. A binding cannot grant an action or change its slots.
use crate::{action::ChosenTool,game::Game};
use serde_json::{json,Value};
use std::collections::BTreeMap;

fn rows(v:&Value)->&[Value]{v.as_array().map(Vec::as_slice).unwrap_or_default()}

fn binding(kind:&str,key:&Value,slots:Value)->Value{
    json!({"target":{"kind":kind,"key":key},"slots":slots})
}

pub(super) fn single(row:&mut Value,kind:&str){
    row["bindings"]=json!([binding(kind,&Value::Null,json!({}))]);
}

impl Game {
    pub(super) fn bind_menu_row(&self,screen:&Value,id:&str,row:&mut Value,
        keys:Option<&Vec<(String,String)>>,carried:&BTreeMap<&String,usize>,tools:&[Vec<ChosenTool>]){
        let scene=&screen["scene"];
        let people=rows(&scene["people"]);
        let slots=&row["slots"];
        let mut links=Vec::new();
        let lot_target=|owner:&String,key:&String,choice:Value|{
            let lot=self.ledger().lot(owner,key)?;
            if lot.place.is_none(){
                if owner!=id{return None;}
                let index=*carried.get(key)?;
                Some(binding("carried",&json!(index),choice))
            }else{
                let index=rows(&scene["goods"]).iter().position(|g|
                    g["resource"]==lot.resource && g["mine"]==(owner==id))?;
                Some(binding("ground",&json!(index),choice))
            }
        };
        match row["op"].as_str().unwrap_or_default(){
            "time"|"sleep"=>return single(row,"time"),
            "await"=>return single(row,"reshape"),
            "walk"=>for (i,place) in rows(&slots["place"]).iter().enumerate(){
                links.push(binding("place",place,json!({"place":i})));
            },
            "ingest"|"stow"|"offer.post"=>for (i,(owner,key)) in keys.into_iter().flatten().enumerate(){
                if let Some(link)=lot_target(owner,key,json!({"goods":i})){links.push(link);}
            },
            "craft"=>for (i,choices) in tools.iter().enumerate(){
                let choice=json!({"recipe":i});
                if choices.is_empty(){links.push(binding("self",&Value::Null,choice));continue;}
                for tool in choices{
                    let target=match tool{
                        ChosenTool::Fixed(name)=>rows(&scene["tools"]).iter().find(|t|*t==name)
                            .map(|key|binding("tool",key,choice.clone())),
                        ChosenTool::Lot(owner,key)=>lot_target(owner,key,choice.clone()),
                    };
                    if let Some(link)=target{
                        if !links.contains(&link){links.push(link);}
                    }
                }
            },
            "take"|"ingest.stock"=>{
                for (point,allowed) in rows(&row["cascade"]["stock"]["allow"]).iter().enumerate(){
                    for stock in rows(allowed){
                        let i=stock.as_u64().expect("menu stock index") as usize;
                        if let Some(index)=rows(&scene["sources"]).iter().position(|s|
                            s["place"]==slots["point"][point]&&s["stock"]==slots["stock"][i]){
                            links.push(binding("source",&json!(index),json!({"point":point,"stock":i})));
                        }
                    }
                }
            },
            "offer.accept"|"offer.counter"|"offer.renew"|"offer.cancel"=>{
                for (i,key) in rows(&slots["offer"]).iter().enumerate(){
                    let Some(offer)=rows(&screen["offers"]).iter().find(|o|o["id"]==*key) else{continue};
                    let choice=json!({"offer":i});
                    if offer["mine"]==true{
                        links.push(binding("self",&Value::Null,choice));
                    }else if let Some(person)=people.iter().find(|p|rows(&p["listings"]).contains(key)){
                        links.push(binding("person",&person["id"],choice));
                    }else{
                        // Only the terms may be visible, without the speaker.
                        links.push(binding("offer",key,choice));
                    }
                }
            },
            "obligation.post"=>return single(row,"self"),
            "obligation.accept"|"obligation.cancel"|"obligation.fulfill"=>{
                for (i,key) in rows(&slots["id"]).iter().enumerate(){
                    let Some(entry)=rows(&screen["obligations"]).iter().find(|a|a["id"]==*key) else{continue};
                    let choice=json!({"id":i});
                    links.push(binding("agreement",key,choice.clone()));
                    for person in people.iter().filter(|p|p["id"]==entry["issuer"]||p["id"]==entry["counterparty"]){
                        links.push(binding("person",&person["id"],choice.clone()));
                    }
                }
            },
            _=>{}
        }
        row["bindings"]=Value::Array(links);
    }
}
