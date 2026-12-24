use super::{catalog::Catalog,places::Geography,world::*};
use crate::body::{Table,curve,ratio,UNIT};
use serde_json::{Value,json};
use std::collections::BTreeSet;

pub(super) type Stock=Table<i64>;
pub(super) fn add(stock:&mut Stock,key:&str,n:i64){
    *stock.entry(key.to_owned()).or_default()+=n;
}
pub(super) fn totals(lots:&[Value])->Stock{
    let mut amounts=Stock::new();
    for lot in lots{add(&mut amounts,text(&lot["resource"]),text(&lot["qty"]).parse().unwrap());}
    amounts
}

#[derive(Default)]
pub(super) struct Accounts{
    pub serial:i64,pub lots:Vec<Value>,pub abandoned:BTreeSet<String>,
    pub taken:BTreeSet<String>,pub aged:Object,
}
impl Accounts{
    pub fn grant(&mut self,w:&World,owner:&str,purpose:&Value,resource:&str,n:i64,key:Option<String>,place:Option<&str>){
        assert!(n>=0,"negative provision {owner} {resource}");
        let loose=key.is_none();
        let key=key.unwrap_or_else(||{
            let serial=self.serial;
            self.serial+=1;
            format!("{}{serial}",text(&w.get("economyLedger","account")["lotPrefix"]))
        });
        if n==0{return;}
        self.lots.push(json!({"owner":owner,"purpose":purpose,"resource":resource,"key":key,
            "qty":n.to_string(),"place":place,"loose":loose,"holding":null,"instance":null,
            "spendable":w.vocab("purpose")[text(purpose)]["spendable"]==true}));
    }
    pub fn reserve(&mut self,w:&World,unit:&str,key:&str,stock:Stock){
        self.abandoned.insert(unit.into());
        for (resource,n) in stock{
            self.grant(w,unit,&w.get("economyLedger","unmaterialized")["purpose"],&resource,n,Some(key.to_owned()),None);
        }
    }
    pub fn public(w:&World,geo:&Geography,c:&Catalog)->Self{
        let mut book=Self::default();
        for (id,org) in obj(w.table("org")){
            let purpose=org["treasury"].get(0).unwrap_or(&w.get("polity","rolesPurposes")["general"]);
            for (resource,n) in org["genesisFunds"].as_object().into_iter().flatten(){
                if int(n)>0{book.grant(w,id,purpose,resource,int(n),None,None);}
            }
        }
        let mut sources=std::collections::BTreeMap::new();
        for product in obj(&geo.sources).values().flat_map(list){
            let unit=text(&product["unit"]);
            let stock=text(&product["stock"]);
            let count=text(&product["qty"]).parse::<i64>().unwrap();
            let pair=&c.pairs[stock];
            assert_eq!(count%pair.count,0);
            let key=(product["vessel"]!=true,unit,stock);
            if let Some(prev)=sources.insert(key,count/pair.count){assert_eq!(prev,count/pair.count);}
        }
        for ((_,unit,stock),n) in sources{
            book.abandoned.insert(unit.into());
            book.grant(w,unit,&w.get("economyLedger","stockOpening")["purpose"],&c.pairs[stock].resource,n,None,None);
        }
        book
    }
    pub fn kit(&mut self,w:&World,c:&Catalog,holder:&str,goods:&[Value],place:Option<&str>,mut body:Option<&mut Value>,created:&mut Value)->Stock{
        let rule=w.get("social","outfit");
        let prefix=text(&w.dims["item"]["entity"]["idPrefix"][0]);
        let mut bulk=Stock::new();
        let mut serial=0;
        let mut bag=false;
        for good in goods{
            let item=text(&good["item"]);
            let res=&c.resources[item];
            let classes=list(&c.items[res]["classes"]);
            let n=int(&good["n"]);
            if !list(w.get("items","instancedComponents")).iter().any(|k|classes.contains(k)){
                add(&mut bulk,res,n);
                continue;
            }
            for _ in 0..n{
                // 同一个人可能既有穿戴物，也以自己为户主分到落地器物。
                let id=loop{
                    let key=format!("{prefix}{}{}_{serial}",text(&rule["idInfix"]),w.stem(holder));
                    serial+=1;
                    if self.taken.insert(key.clone()){break key;}
                };
                let key=format!("{}{id}",text(&c.usage["prefix"]));
                self.grant(w,holder,&rule["purpose"],res,1,Some(key),place);
                let lot=self.lots.last_mut().unwrap();
                lot["instance"]=json!(id);
                if let Some(b)=body.as_deref_mut(){
                    created[&id]=json!({"kind":"item","props":{},"template":item});
                    let slot=list(&rule["placement"]).iter().find(|r|
                        (r["whenClass"].is_null()||classes.contains(&r["whenClass"]))&&
                        (r["holder"]=="self"||r["holder"]=="worn_container"&&bag)).expect("no outfit slot");
                    lot["holding"]=slot["holdingKind"].clone();
                    if slot["holder"]=="self"{
                        // 随身携带由批次自己的 holding 说明，身上只登记穿戴。
                        if lot["holding"]!=w.get("social","stow")["carryKind"]{
                            b["holdings"].as_array_mut().unwrap().push(json!({"kind":lot["holding"],"subject":id,"template":item}));
                        }
                        bag|=classes.contains(&rule["containerClass"]);
                    }
                }
                if let Some(wear)=c.usage["rules"].get(res).filter(|_|place.is_some()||body.is_some()){
                    self.aged.insert(id.clone(),json!([w.uniform("provision",&id,"worn_durability",int(&wear["per"]),w.scale),w.at/w.day]));
                }
            }
        }
        bulk
    }
}

impl World<'_>{
    pub fn stem<'a>(&self,id:&'a str)->&'a str{
        ["person","org"].iter().flat_map(|&k|list(&self.dims[k]["entity"]["idPrefix"])).find_map(|p|id.strip_prefix(text(p))).expect("missing entity prefix")
    }
    pub fn home_kit(&self)->&Value{&self.vocab("starter_kit")[text(self.get("gen","homeProvision"))]}
    pub fn ceiling(&self,g:&Value,species:&str)->Stock{
        let sp=&self.table("species")[species];
        let top=mul(fixed(&sp["bodyMassKg"]["clamp"][1]),list(&g["curve"]).iter().map(|v|int(&v[1])).max().unwrap());
        let factor=|i:usize|list(&g["stages"]).iter().map(|v|int(&v[i])).max().unwrap();
        let mult=fixed(&sp["metabolismMult"]);
        list(&g["needs"]).iter().map(|v|{
            let rate=text(&v["rate"]);
            let amount=if rate=="sleep"{
                if mult>0{mul(fixed(&sp["sleepHoursPerDay"]),factor(3))}else{0}
            }else{
                let points:Vec<[i64;2]>=serde_json::from_value(g[rate].clone()).unwrap();
                let max=points.iter().filter(|p|p[0]<=top).fold(curve(&points,top),|a,p|a.max(p[1]));
                mul(mul(max,mult),if rate=="water"{self.scale}else{factor(2)})
            };
            (text(&v["id"]).to_owned(),amount*self.scale)
        }).collect()
    }
    pub fn stores(&self,c:&Catalog,owner:&str,kind:Option<&str>,members:&[(&str,&Stock)],max:bool)->Stock{
        let kit=self.home_kit();
        let days=kind.and_then(|k|self.get("gen","homeProvisionDays")[k].as_i64()).unwrap_or_else(||int(&kit["stapleDays"]));
        let count=|item:&str,days:i64|{
            let supply=&c.items[&c.resources[item]]["supply"];
            let per_day:i64=members.iter().map(|&(sp,need)|obj(&supply[sp]).iter().map(|(k,n)|ratio(need[k],UNIT,int(n)))
                .max().unwrap_or_else(||panic!("no supply from {item} to {sp}"))).sum();
            (days*per_day+UNIT-1)/UNIT
        };
        let staple=text(&kit["staple"]);
        let mut out=Stock::new();
        add(&mut out,&c.resources[staple],count(staple,days));
        for p in kit["pantry"].as_array().into_iter().flatten(){
            let item=text(&p["item"]);
            let days=int(&p["days"]);
            let d=days*self.scale;
            let lo=p["daysMin"].as_i64().unwrap_or(days)*self.scale;
            let drawn=if max||lo==d{d}else{self.uniform("provision",&format!("{owner}|{item}"),"pantry_days",lo,d)};
            add(&mut out,&c.resources[item],(count(item,days)*drawn+d-1)/d);
        }
        out
    }
}
