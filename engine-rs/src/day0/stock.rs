use super::{catalog::Catalog,places::Geography,world::*,Context,Error,ensure};
use crate::body::{Table,curve,UNIT};
use serde_json::{Value,json};
use std::collections::BTreeSet;

pub(super) type Stock=Table<i64>;
pub(super) fn add(stock:&mut Stock,key:&str,n:i64){
    *stock.entry(key.to_owned()).or_default()+=n;
}
pub(super) fn totals(lots:&[Value])->Result<Stock,Error>{
    let mut amounts=Stock::new();
    for lot in lots{add(&mut amounts,lot.text("resource").at("lot")?,lot.text("qty").and_then(|n|Ok(n.parse()?)).at("lot")?);}
    Ok(amounts)
}

#[derive(Default)]
pub(super) struct Accounts{
    pub serial:i64,pub lots:Vec<Value>,pub abandoned:BTreeSet<String>,
    pub taken:BTreeSet<String>,pub aged:Object,
}
impl Accounts{
    pub fn grant(&mut self,w:&World,owner:&str,purpose:&Value,resource:&str,n:i64,key:Option<String>,place:Option<&str>)->Result<(),Error>{
        ensure(n>=0,format_args!("negative provision {owner} {resource}"))?;
        let loose=key.is_none();
        let key=match key{
            Some(key)=>key,
            None=>{
                let serial=self.serial;
                self.serial+=1;
                format!("{}{serial}",w.read_rule("economyLedger","account",|v|v.text("lotPrefix"))?)
            }
        };
        if n==0{return Ok(());}
        let spendable=text(purpose).and_then(|p|w.term("purpose",p)).at(format_args!("purpose of {resource} for {owner}"))?["spendable"]==true;
        self.lots.push(json!({"owner":owner,"purpose":purpose,"resource":resource,"key":key,
            "qty":n.to_string(),"place":place,"loose":loose,"holding":null,"instance":null,"spendable":spendable}));
        Ok(())
    }
    pub fn reserve(&mut self,w:&World,unit:&str,key:&str,stock:Stock)->Result<(),Error>{
        self.abandoned.insert(unit.into());
        let purpose=&w.get("economyLedger","unmaterialized")?["purpose"];
        for (resource,n) in stock{self.grant(w,unit,purpose,&resource,n,Some(key.to_owned()),None)?;}
        Ok(())
    }
    pub fn public(w:&World,geo:&Geography,c:&Catalog)->Result<Self,Error>{
        let mut book=Self::default();
        let general=&w.get("polity","rolesPurposes")?["general"];
        for (id,org) in obj(w.table("org")?)?{
            let purpose=org["treasury"].get(0).unwrap_or(general);
            for (resource,n) in org["genesisFunds"].as_object().into_iter().flatten(){
                let n=int(n).at(resource).at(format_args!("org.{id}: genesisFunds"))?;
                if n>0{book.grant(w,id,purpose,resource,n,None,None).at(format_args!("org.{id}"))?;}
            }
        }
        let mut sources=std::collections::BTreeMap::new();
        for (site,products) in obj(&geo.sources)?{
            for product in list(products).at(site)?{
                let (unit,stock)=(product.text("unit")?,product.text("stock")?);
                let count=product.text("qty")?.parse::<i64>().at(format_args!("place.{unit}: stock {stock}"))?;
                let pair=lookup(&c.pairs,"stock",stock)?;
                ensure(count.checked_rem(pair.count)==Some(0),format_args!("place.{unit}: stock {stock}: {count} is not a multiple of {}",pair.count))?;
                let n=count/pair.count;
                let prev=sources.insert((product["vessel"]!=true,unit,stock),n);
                ensure(prev.is_none_or(|v|v==n),format_args!("place.{unit}: stock {stock}: {prev:?} differs from {n}"))?;
            }
        }
        let opening=&w.get("economyLedger","stockOpening")?["purpose"];
        for ((_,unit,stock),n) in sources{
            book.abandoned.insert(unit.into());
            book.grant(w,unit,opening,&lookup(&c.pairs,"stock",stock)?.resource,n,None,None).at(format_args!("place.{unit}"))?;
        }
        Ok(book)
    }
    pub fn kit(&mut self,w:&World,c:&Catalog,holder:&str,goods:&[Value],place:Option<&str>,mut body:Option<&mut Value>,created:&mut Value)->Result<Stock,Error>{
        let rule=w.get("social","outfit")?;
        let placement=rule.list("placement").at("social.outfit")?;
        let infix=rule.text("idInfix").at("social.outfit")?;
        let prefix=w.dim("item")?["entity"].field("idPrefix",|v|text(&v[0])).at("item.entity")?;
        let instanced=w.read_rule("items","instancedComponents",list)?;
        let mut bulk=Stock::new();
        let mut serial=0;
        let mut bag=false;
        for good in goods{
            let item=good.text("item").at(format_args!("kit of {holder}"))?;
            let res=c.resource(item).at(format_args!("kit of {holder}"))?;
            let classes=c.good(res)?.list("classes").at(format_args!("item.{item}"))?;
            let n=good.int("n").at(format_args!("kit of {holder}: {item}"))?;
            if !instanced.iter().any(|k|classes.contains(k)){
                add(&mut bulk,res,n);
                continue;
            }
            for _ in 0..n{
                // 同一个人可能既有穿戴物，也以自己为户主分到落地器物。
                let id=loop{
                    let key=format!("{prefix}{infix}{}_{serial}",w.stem(holder)?);
                    serial+=1;
                    if self.taken.insert(key.clone()){break key;}
                };
                let key=format!("{}{id}",c.usage.text("prefix").at("economyLedger.account.instanceLotPrefix")?);
                self.grant(w,holder,&rule["purpose"],res,1,Some(key),place)?;
                let lot=self.lots.last_mut().ok_or("ungranted instance")?;
                lot["instance"]=json!(id);
                if let Some(b)=body.as_deref_mut(){
                    created[&id]=json!({"kind":"item","props":{},"template":item});
                    let slot=placement.iter().find(|r|
                        (r["whenClass"].is_null()||classes.contains(&r["whenClass"]))&&
                        (r["holder"]=="self"||r["holder"]=="worn_container"&&bag))
                        .ok_or_else(||format!("social.outfit.placement: no slot for {item} of {holder}"))?;
                    lot["holding"]=slot["holdingKind"].clone();
                    if slot["holder"]=="self"{
                        // 随身携带由批次自己的 holding 说明，身上只登记穿戴。
                        if lot["holding"]!=w.get("social","stow")?["carryKind"]{
                            push(b,"holdings",json!({"kind":lot["holding"],"subject":id,"template":item}))?;
                        }
                        bag|=classes.contains(&rule["containerClass"]);
                    }
                }
                if let Some(wear)=c.usage["rules"].get(res).filter(|_|place.is_some()||body.is_some()){
                    let worn=w.uniform("provision",&id,"worn_durability",wear.int("per")?,w.scale).at(format_args!("item.{item}: wearPerUse"))?;
                    self.aged.insert(id.clone(),json!([worn,w.at/w.day]));
                }
            }
        }
        Ok(bulk)
    }
}

impl World<'_>{
    pub fn stem<'a>(&self,id:&'a str)->Result<&'a str,Error>{
        for k in ["person","org"]{
            for p in self.dim(k)?["entity"].list("idPrefix").at(format_args!("{k}.entity"))?{
                if let Some(stem)=id.strip_prefix(text(p).at(format_args!("{k}.entity.idPrefix"))?){return Ok(stem);}
            }
        }
        Err(format!("missing entity prefix {id}").into())
    }
    pub fn home_kit(&self)->Result<&Value,Error>{self.term("starter_kit",self.read_rule("gen","homeProvision",text)?)}
    pub fn ceiling(&self,g:&Value,species:&str)->Result<Stock,Error>{
        let sp=self.row("species",species)?;
        let place=format!("species.{species}");
        let peak=|key:&str,i:usize|g.list(key)?.iter().map(|v|int(&v[i])).collect::<Result<Vec<_>,Error>>()?.into_iter().max()
            .ok_or_else(||Error::from(format!("{key}: expected at least one row")));
        let heaviest=sp["bodyMassKg"].field("clamp",|v|fixed(&v[1])).at("bodyMassKg").at(&place)?;
        let top=mul(heaviest,peak("curve",1)?)?;
        let mult=sp.fixed("metabolismMult").at(&place)?;
        g.list("needs")?.iter().map(|v|{
            let rate=v.text("rate")?;
            let amount=if rate=="sleep"{
                if mult>0{mul(sp.fixed("sleepHoursPerDay").at(&place)?,peak("stages",3)?)?}else{0}
            }else{
                let points:Vec<[i64;2]>=serde_json::from_value(g[rate].clone()).at(rate)?;
                ensure(!points.is_empty(),format_args!("{rate}: expected at least one point"))?;
                let max=points.iter().filter(|p|p[0]<=top).fold(curve(&points,top),|a,p|a.max(p[1]));
                mul(mul(max,mult)?,if rate=="water"{self.scale}else{peak("stages",2)?})?
            };
            Ok((v.text("id")?.to_owned(),amount.checked_mul(self.scale).ok_or("daily need out of range")?))
        }).collect()
    }
    pub fn stores(&self,c:&Catalog,owner:&str,kind:Option<&str>,members:&[(&str,&Stock)],max:bool)->Result<Stock,Error>{
        self.provisions(c,owner,kind,members,max).at(format_args!("provisions of {owner}"))
    }
    fn provisions(&self,c:&Catalog,owner:&str,kind:Option<&str>,members:&[(&str,&Stock)],max:bool)->Result<Stock,Error>{
        let kit=self.home_kit()?;
        let by_kind=self.get("gen","homeProvisionDays")?;
        let days=match kind.and_then(|k|by_kind[k].as_i64()){Some(n)=>n,None=>kit.int("stapleDays")?};
        let count=|item:&str,days:i64|{
            let supply=&c.good(c.resource(item)?)?["supply"];
            let mut per_day=0i64;
            for &(sp,need) in members{
                let mut most=None;
                for (k,n) in supply.obj(sp).at(format_args!("item.{item}: supply"))?{
                    most=most.max(Some(ratio(*lookup(need,"need",k)?,UNIT,int(n)?)?));
                }
                per_day+=most.ok_or_else(||format!("no supply from {item} to {sp}"))?;
            }
            Ok::<_,Error>((days.checked_mul(per_day).ok_or_else(||format!("{item}: days out of range {days}"))?+UNIT-1)/UNIT)
        };
        let staple=kit.text("staple")?;
        let mut out=Stock::new();
        add(&mut out,c.resource(staple)?,count(staple,days)?);
        for p in kit["pantry"].as_array().into_iter().flatten(){
            let item=p.text("item").at("pantry")?;
            let days=p.int("days").at("pantry")?;
            ensure(days>0,format_args!("pantry.{item}: days: expected positive integer, found {days}"))?;
            let d=days.checked_mul(self.scale).ok_or_else(||format!("pantry.{item}: days out of range"))?;
            let lo=p["daysMin"].as_i64().unwrap_or(days).checked_mul(self.scale).ok_or_else(||format!("pantry.{item}: daysMin out of range"))?;
            let drawn=if max||lo==d{d}else{self.uniform("provision",&format!("{owner}|{item}"),"pantry_days",lo,d).at(format_args!("pantry.{item}: daysMin"))?};
            let full=count(item,days)?.checked_mul(drawn).and_then(|n|n.checked_add(d-1)).ok_or_else(||format!("pantry.{item}: days out of range"))?;
            add(&mut out,c.resource(item)?,full/d);
        }
        Ok(out)
    }
}
