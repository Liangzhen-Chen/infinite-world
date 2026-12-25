use super::{json as read_doc, rule, ensure, Context, Error};
use crate::{body::{Table, UNIT}, environment::try_fixed};
use serde_json::{json, Value, Map};
use std::path::Path;
use std::collections::BTreeSet;

pub(super) type Object=Map<String,Value>;
fn want<T>(v:&Value,got:Option<T>,kind:&str)->Result<T,Error>{
    got.ok_or_else(||format!("expected {kind}, found {}",v.to_string().chars().take(60).collect::<String>()).into())
}
pub(super) fn obj(v:&Value)->Result<&Object,Error>{want(v,v.as_object(),"object")}
pub(super) fn list(v:&Value)->Result<&[Value],Error>{want(v,v.as_array().map(Vec::as_slice),"array")}
pub(super) fn text(v:&Value)->Result<&str,Error>{want(v,v.as_str(),"identifier")}
// 读入的数留足整数上限的余量，数十项相加仍不溢出。乘除另由 ratio 逐次核对。
const LIMIT:i64=100_000_000_000_000_000;
fn bounded(n:i64)->Option<i64>{(-LIMIT..=LIMIT).contains(&n).then_some(n)}
pub(super) fn int(v:&Value)->Result<i64,Error>{
    want(v,v.as_i64(),"integer").and_then(|n|want(v,bounded(n),"integer within range"))
}
fn decimal(v:&Value,scale:i64)->Result<i64,Error>{
    try_fixed(v,scale).and_then(|n|bounded(n).ok_or("number out of fixed point range"))
        .map_err(|e|format!("{e}, found {}",v.to_string().chars().take(60).collect::<String>()).into())
}
pub(super) fn fixed(v:&Value)->Result<i64,Error>{decimal(v,UNIT.isqrt())}
pub(super) fn fine(v:&Value)->Result<i64,Error>{decimal(v,UNIT)}
pub(super) fn points(v:&Value)->Result<Vec<[i64;2]>,Error>{
    let rows=list(v)?;
    ensure(!rows.is_empty(),"expected at least one point")?;
    rows.iter().enumerate().map(|(i,p)|Ok([fixed(&p[0]).at(i)?,fixed(&p[1]).at(i)?])).collect()
}
pub(super) fn rows(v:&Value,mut map:impl FnMut(&str,&Value)->Result<Value,Error>)->Result<Value,Error>{
    Ok(Value::Object(obj(v)?.iter().map(|(k,r)|Ok((k.clone(),map(k,r).at(k)?))).collect::<Result<_,Error>>()?))
}

// 按字段名读取，坏值报错时带上字段名。
pub(super) trait Fields{
    fn field<'a,T>(&'a self,key:&str,read:impl FnOnce(&'a Value)->Result<T,Error>)->Result<T,Error>;
    fn obj(&self,key:&str)->Result<&Object,Error>{self.field(key,obj)}
    fn list(&self,key:&str)->Result<&[Value],Error>{self.field(key,list)}
    fn text(&self,key:&str)->Result<&str,Error>{self.field(key,text)}
    fn int(&self,key:&str)->Result<i64,Error>{self.field(key,int)}
    fn fixed(&self,key:&str)->Result<i64,Error>{self.field(key,fixed)}
    fn fine(&self,key:&str)->Result<i64,Error>{self.field(key,fine)}
    fn points(&self,key:&str)->Result<Vec<[i64;2]>,Error>{self.field(key,points)}
}
impl Fields for Value{
    fn field<'a,T>(&'a self,key:&str,read:impl FnOnce(&'a Value)->Result<T,Error>)->Result<T,Error>{read(&self[key]).at(key)}
}

pub(super) fn ratio(a:i64,b:i64,c:i64)->Result<i64,Error>{
    ensure(c!=0,"division by zero")?;
    ensure(i64::try_from(i128::from(a)*i128::from(b)/i128::from(c)).is_ok(),format_args!("fixed point overflow {a}*{b}/{c}"))?;
    Ok(crate::body::ratio(a,b,c))
}
pub(super) fn mul(a:i64,b:i64)->Result<i64,Error>{ratio(a,b,UNIT.isqrt())}
pub(super) fn clamp(n:i64,lo:i64,hi:i64)->Result<i64,Error>{
    ensure(lo<=hi,format_args!("empty range {lo}..{hi}"))?;
    Ok(n.clamp(lo,hi))
}
pub(super) fn lookup<'a,T>(table:&'a Table<T>,kind:&str,key:&str)->Result<&'a T,Error>{
    table.get(key).ok_or_else(||format!("unknown {kind} {key}").into())
}
pub(super) fn push(row:&mut Value,key:&str,value:Value)->Result<(),Error>{
    row.get_mut(key).and_then(Value::as_array_mut).ok_or_else(||format!("{key}: expected array"))?.push(value);
    Ok(())
}
fn gcd(mut a:i64,mut b:i64)->i64{
    while b!=0{(a,b)=(b,a%b);}
    a
}
pub(super) fn lcm(a:i64,b:i64)->Result<i64,Error>{
    ensure(a>0&&b>0,format_args!("expected positive period, found {a} and {b}"))?;
    Ok((a/gcd(a,b)).checked_mul(b).ok_or("period out of range")?)
}

pub(super) struct World<'a>{
    pub rules:&'a Table<Value>,pub dims:Table<Value>,pub units:Table<i64>,
    pub seed:i64,pub at:i64,pub day:i64,pub scale:i64,pub digits:usize,
}
impl<'a> World<'a>{
    pub fn read(root:&Path,rules:&'a Table<Value>)->Result<Self,Error>{
        let mut dims:Table<Value>=Table::new();
        for p in super::json_files(&root.join("ontology/dimensions"))?{
            let name=p.file_stem().and_then(|s|s.to_str()).ok_or("invalid dimension path")?;
            dims.insert(name.to_owned(),read_doc(&p)?);
        }
        for (kind,doc) in &mut dims{
            if let Some(overlays)=doc["generated"].as_object().cloned(){
                obj(&doc["rows"]).at(format_args!("{kind}.rows"))?;
                for (id,extra) in overlays{
                    let row=doc.get_mut("rows").and_then(|r|r.get_mut(&id)).and_then(Value::as_object_mut)
                        .ok_or_else(||format!("{kind}.{id}: unknown generated entity"))?;
                    row.extend(obj(&extra).at(format_args!("{kind}.generated.{id}"))?.clone());
                }
            }
        }
        let units=lookup(&dims,"table","_units")?.list("units").and_then(|us|us.iter().filter_map(|u|
            u["si"].as_i64().map(|n|Ok((u.text("id")?.to_owned(),n)))).collect::<Result<Table<_>,Error>>()).at("_units")?;
        let (day,minute)=(*lookup(&units,"unit","day")?,*lookup(&units,"unit","minute")?);
        ensure(minute>0,"_units.minute: expected positive integer")?;
        let day=day/minute;
        let read=|table:&str,key:&str|int(rule(rules,table,key)?).at(format_args!("{table}.{key}"));
        // 种子只进摘要，不参与运算，任何整数都可用。
        let seed=rule(rules,"gen","worldSeed")?;
        let seed=want(seed,seed.as_i64(),"integer").at("gen.worldSeed")?;
        let at=read("gen","genesisMinute")?;
        let digits=read("kernelConstants","prngHexDigits")? as usize;
        let scale=read("kernelConstants","SCALE")?;
        if scale!=UNIT.isqrt()||day<=0||!(1..=16).contains(&digits){return Err("invalid numeric constants".into());}
        // 正态分位表按相邻两格插值，须在抽样前验明整张表。
        lookup(&dims,"table","_distributions")?.field("normalQuantile",|q|{
            let values=q.list("values")?;
            ensure(values.len()>1,"values: expected at least two entries")?;
            for (i,v) in values.iter().enumerate(){int(v).at(i).at("values")?;}
            ensure(q.int("scale")?>0,"scale: expected positive integer")
        }).at("_distributions")?;
        Ok(Self{rules,dims,units,seed,at,day,scale,digits})
    }
    pub fn get(&self,table:&str,key:&str)->Result<&Value,Error>{rule(self.rules,table,key)}
    // 读规则并在坏值上注明规则名。
    pub fn read_rule<'b,T>(&'b self,table:&str,key:&str,read:impl FnOnce(&'b Value)->Result<T,Error>)->Result<T,Error>{
        read(self.get(table,key)?).at(format_args!("{table}.{key}"))
    }
    pub fn size(&self,table:&str,key:&str)->Result<i64,Error>{
        self.read_rule(table,key,|v|{
            let n=fixed(v)?;
            ensure(n>0,format_args!("expected positive number, found {v}"))?;
            Ok(n)
        })
    }
    pub fn dim(&self,kind:&str)->Result<&Value,Error>{lookup(&self.dims,"table",kind)}
    pub fn table(&self,kind:&str)->Result<&Value,Error>{
        let rows=&self.dim(kind)?["rows"];
        obj(rows).at(format_args!("{kind}.rows"))?;
        Ok(rows)
    }
    pub fn row(&self,kind:&str,id:&str)->Result<&Value,Error>{
        self.table(kind)?.get(id).ok_or_else(||format!("unknown {kind} {id}").into())
    }
    pub fn vocab(&self,name:&str)->Result<&Value,Error>{
        let entries=&self.dim("_vocab")?["families"][name]["entries"];
        obj(entries).at(format_args!("_vocab.{name}"))?;
        Ok(entries)
    }
    pub fn term(&self,name:&str,id:&str)->Result<&Value,Error>{
        self.vocab(name)?.get(id).ok_or_else(||format!("unknown {name} {id}").into())
    }
    pub fn draw(&self,stream:&str,id:&str,site:&str)->(u128,u128){
        super::draw(self.seed,self.digits,stream,id,self.at,site)
    }
    pub fn uniform(&self,stream:&str,id:&str,site:&str,a:i64,b:i64)->Result<i64,Error>{
        let (u,d)=self.draw(stream,id,site);
        ensure(b>=a,format_args!("{id}: empty range {a}..{b}"))?;
        Ok(a+((b-a) as i128*u as i128/d as i128) as i64)
    }
    pub fn ages(&self,years:i64)->Result<[i64;2],Error>{
        let (num,den)=self.read_rule("astro","yearDays",|v|Ok((v.int("num")?,v.int("den")?)))?;
        ensure(num>0&&den>0,"astro.yearDays: expected positive fraction")?;
        ensure(years>=0,format_args!("expected nonnegative years, found {years}"))?;
        let n=den.checked_mul(UNIT).ok_or("astro.yearDays: out of range")?;
        let d=years.checked_mul(num).and_then(|v|v.checked_mul(self.day)).ok_or_else(||format!("years out of range {years}"))?;
        let a=gcd(n,d);
        Ok([n/a,d/a])
    }
    pub fn sample(&self,id:&str,dist:&Value)->Result<i64,Error>{
        let (u,d)=self.draw("person_instantiate",id,"person_sample");
        let n=match dist.text("dist")?{
            "normal"=>{
                let z=crate::environment::quantile(self.dim("_distributions")?,u,d,self.scale).ok_or("missing normal table")?;
                dist.fixed("mean")?+mul(dist.fixed("sd")?,z)?
            },
            "uniform"=>self.uniform("person_instantiate",id,"person_sample",dist.fixed("min")?,dist.fixed("max")?)?,
            "fixed"=>dist.fixed("value")?,
            kind=>return Err(format!("unrecognized person distribution {kind}").into()),
        };
        if dist["clamp"].is_array(){dist.field("clamp",|v|clamp(n,fixed(&v[0])?,fixed(&v[1])?))}else{Ok(n)}
    }
    fn trait_value(&self,subject:&str,source:&str,src:&Value)->Result<Value,Error>{
        let decimal=|n:i64|json!(n as f64/self.scale as f64);
        if src.get("dist").is_some(){return Ok(decimal(self.sample(subject,src)?));}
        if self.dim("species")?["dimensions"][source]["value"]["type"]!="integer"{
            return Ok(Value::Object(obj(src)?.iter().filter(|(_,v)|!v.is_null()).map(|(k,d)|
                Ok((k.clone(),decimal(self.sample(&format!("{subject}|{k}"),d).at(k)?)))).collect::<Result<_,Error>>()?));
        }
        let entries=obj(src)?.iter().filter(|(_,n)|!n.is_null()).map(|(k,n)|
            Ok((k,u128::from(want(n,n.as_u64(),"nonnegative integer weight").at(k)?)))).collect::<Result<Vec<_>,Error>>()?;
        let total:u128=entries.iter().map(|(_,n)|n).sum();
        ensure(total>0,"expected positive total weight")?;
        let mut pick=self.draw("person_instantiate",subject,"person_sample").0%total;
        for (k,w) in entries{
            if pick<w{return Ok(json!(k));}
            pick-=w;
        }
        Err("weights do not cover the draw".into())
    }
    pub fn instantiate(&self,id:&str,base:&Value,species:&str)->Result<Value,Error>{
        self.person(id,base,species).at(format_args!("person.{id}"))
    }
    fn person(&self,id:&str,base:&Value,species:&str)->Result<Value,Error>{
        obj(base)?;
        let mut person=base.clone();
        let sp=self.row("species",species)?;
        for field in self.read_rule("person","sampleFrom",list)?{
            let key=field.text("target").at("person.sampleFrom")?;
            let source=field.text("source").at("person.sampleFrom")?;
            let src=&sp[source];
            if !person[key].is_null()||src.is_null(){continue;}
            person[key]=self.trait_value(&format!("{id}|{key}"),source,src).at(format_args!("species.{species}: {source}"))?;
        }
        if person["birthMinute"].is_null(){
            let years=if base["startAgeYears"].is_number(){base.fixed("startAgeYears")?}
                else{
                    let mut adult=None;
                    for row in self.read_rule("life","stages",list)?{
                        if self.term("life_stage",row.text("stage")?).at("life.stages")?["adult"]==true{adult=Some(row);break;}
                    }
                    mul(adult.ok_or("life.stages: missing adult stage")?.fixed("relMaturityMin").at("life.stages")?,
                        sp.fixed("maturityYears").at(format_args!("species.{species}"))?)?
                };
            let [n,d]=self.ages(years)?;
            let age=i64::try_from((d as i128*self.scale as i128+n as i128-1)/n as i128).at("startAgeYears")?;
            person["birthMinute"]=json!(self.at.checked_sub(age).ok_or("startAgeYears: out of range")?);
        }
        person["species"]=json!(species);
        Ok(person)
    }
    pub fn playable(&self)->Result<BTreeSet<&str>,Error>{
        let class=self.get("chargen","playableClass")?;
        Ok(obj(self.table("species")?)?.iter().filter(|(_,v)|v["classes"].as_array().is_some_and(|a|
            a.contains(class))).map(|(k,_)|k.as_str()).collect())
    }
}
