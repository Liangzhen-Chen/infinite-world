use super::{json as read_doc, rule, Error};
use crate::body::{Table, UNIT, ratio};
use serde_json::{json, Value, Map};
use std::path::Path;
use std::collections::BTreeSet;

pub(super) type Object=Map<String,Value>;
#[track_caller]
pub(super) fn obj(v:&Value)->&Object {v.as_object().expect("expected world object")}
#[track_caller]
pub(super) fn list(v:&Value)->&[Value]{v.as_array().expect("expected world array")}
#[track_caller]
pub(super) fn text(v:&Value)->&str{v.as_str().expect("expected world identifier")}
#[track_caller]
pub(super) fn int(v:&Value)->i64{v.as_i64().expect("expected world integer")}
pub(super) fn rows(v:&Value,mut map:impl FnMut(&str,&Value)->Value)->Value {
    Value::Object(obj(v).iter().map(|(k,r)|(k.clone(),map(k,r))).collect())
}
#[track_caller]
pub(super) fn fixed(v:&Value)->i64{crate::environment::fixed(v, UNIT.isqrt())}
#[track_caller]
pub(super) fn fine(v:&Value)->i64{crate::environment::fixed(v, UNIT)}
pub(super) fn points(v:&Value)->Vec<[i64;2]>{list(v).iter().map(|p|[fixed(&p[0]),fixed(&p[1])]).collect()}
pub(super) fn mul(a:i64,b:i64)->i64{ratio(a,b,UNIT.isqrt())}

pub(super) struct World<'a>{
    pub rules:&'a Table<Value>,pub dims:Table<Value>,pub units:Table<i64>,
    pub seed:i64,pub at:i64,pub day:i64,pub scale:i64,pub digits:usize,
}
impl<'a> World<'a>{
    pub fn read(root:&Path,rules:&'a Table<Value>)->Result<Self,Error>{
        let mut dims:Table<Value>=Table::new();
        for file in std::fs::read_dir(root.join("ontology/dimensions"))?{
            let p=file?.path();
            if p.extension().is_some_and(|v|v=="json"){
                dims.insert(p.file_stem().unwrap().to_str().ok_or("invalid dimension path")?.to_string(),read_doc(&p)?);
            }
        }
        for doc in dims.values_mut(){
            if let Some(overlays)=doc["generated"].as_object().cloned(){
                for (id,extra) in overlays{
                    let row=doc["rows"][&id].as_object_mut().ok_or("unknown generated entity")?;
                    row.extend(obj(&extra).clone());
                }
            }
        }
        let units:Table<_>=list(&dims["_units"]["units"]).iter().filter_map(|u|
            u["si"].as_i64().map(|n|(text(&u["id"]).to_owned(),n))).collect();
        let day=units["day"]/units["minute"];
        let seed=int(rule(rules,"gen","worldSeed")?);
        let at=int(rule(rules,"gen","genesisMinute")?);
        let digits=int(rule(rules,"kernelConstants","prngHexDigits")?) as usize;
        let scale=int(rule(rules,"kernelConstants","SCALE")?);
        if scale!=UNIT.isqrt()||day<=0||!(1..=16).contains(&digits){return Err("invalid numeric constants".into());}
        Ok(Self{rules,dims,units,seed,at,day,scale,digits})
    }
    pub fn get(&self,table:&str,key:&str)->&Value{rule(self.rules,table,key).unwrap_or_else(|e|panic!("{e}"))}
    pub fn table(&self,kind:&str)->&Value{&self.dims[kind]["rows"]}
    pub fn vocab(&self,name:&str)->&Value{&self.dims["_vocab"]["families"][name]["entries"]}
    pub fn draw(&self,stream:&str,id:&str,site:&str)->(u128,u128){
        super::draw(self.seed,self.digits,stream,id,self.at,site)
    }
    pub fn uniform(&self,stream:&str,id:&str,site:&str,a:i64,b:i64)->i64{
        let (u,d)=self.draw(stream,id,site);
        assert!(b>=a);
        a+((b-a) as i128*u as i128/d as i128) as i64
    }
    pub fn ages(&self,years:i64)->[i64;2]{
        let year=self.get("astro","yearDays");
        let n=int(&year["den"])*UNIT;
        let d=years*int(&year["num"])*self.day;
        let (mut a,mut b)=(n,d);
        while b!=0{(a,b)=(b,a%b);}
        [n/a,d/a]
    }
    pub fn sample(&self,id:&str,dist:&Value)->i64{
        let (u,d)=self.draw("person_instantiate",id,"person_sample");
        let n=match text(&dist["dist"]){
            "normal"=>fixed(&dist["mean"])+mul(fixed(&dist["sd"]),crate::environment::quantile(&self.dims["_distributions"],u,d,self.scale).expect("normal table")),
            "uniform"=>self.uniform("person_instantiate",id,"person_sample",fixed(&dist["min"]),fixed(&dist["max"])),
            "fixed"=>fixed(&dist["value"]),
            kind=>panic!("unrecognized person distribution {kind}"),
        };
        if let Some(bounds)=dist["clamp"].as_array(){n.clamp(fixed(&bounds[0]),fixed(&bounds[1]))}else{n}
    }
    pub fn instantiate(&self,id:&str,base:&Value,species:&str)->Value{
        let mut person=base.clone();
        let sp=&self.table("species")[species];
        let decimal=|n:i64|json!(n as f64/self.scale as f64);
        for field in list(self.get("person","sampleFrom")){
            let key=text(&field["target"]);
            let source=text(&field["source"]);
            let src=&sp[source];
            if !person[key].is_null()||src.is_null(){continue;}
            let subject=format!("{id}|{key}");
            person[key]=if src.get("dist").is_some(){decimal(self.sample(&subject,src))}
            else if self.dims["species"]["dimensions"][source]["value"]["type"]=="integer"{
                let entries:Vec<_>=obj(src).iter().filter(|(_,n)|!n.is_null()).collect();
                let total:u128=entries.iter().map(|(_,n)|n.as_u64().unwrap() as u128).sum();
                let mut pick=self.draw("person_instantiate",&subject,"person_sample").0%total;
                let selected=entries.into_iter().find(|(_,n)|{
                    let w=n.as_u64().unwrap() as u128;
                    if pick<w{return true;}pick-=w;false
                }).unwrap();
                json!(selected.0)
            }else{
                Value::Object(obj(src).iter().filter(|(_,v)|!v.is_null()).map(|(k,d)|
                    (k.clone(),decimal(self.sample(&format!("{subject}|{k}"),d)))).collect())
            };
        }
        if person["birthMinute"].is_null(){
            let adult=list(self.get("life","stages")).iter().find(|row|
                self.vocab("life_stage")[text(&row["stage"])]["adult"]==true).unwrap();
            let years=if base["startAgeYears"].is_number(){fixed(&base["startAgeYears"])}
                else{mul(fixed(&adult["relMaturityMin"]),fixed(&sp["maturityYears"]))};
            let [n,d]=self.ages(years);
            person["birthMinute"]=json!(self.at-((d as i128*self.scale as i128+n as i128-1)/n as i128) as i64);
        }
        person["species"]=json!(species);
        person
    }
    pub fn playable(&self)->BTreeSet<&str>{
        obj(self.table("species")).iter().filter(|(_,v)|v["classes"].as_array().is_some_and(|a|
            a.contains(self.get("chargen","playableClass")))).map(|(k,_)|k.as_str()).collect()
    }
}
