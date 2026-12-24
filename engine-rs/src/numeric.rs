//! 规则层定点指数。表由创世数据给定，运算全程整数、截断除法。
use crate::{body::{ratio, UNIT}, ledger::{Refusal, INVALID}};
use serde_json::Value;

#[derive(Default)]
pub(crate) struct FixedExp{
    int:Vec<i128>,
    frac:Vec<i64>,
    k_min:i64,
    scale:i64,
    steps:i64,
    dom:(i64,i64),
    dom_scale:i64,
}

/// 摘要按 values.map(String).join(',') 的 UTF-8 字节复算，与造表工具同口径。
fn verified(table:&Value)->Option<Vec<String>>{
    let values=table["values"].as_array()?.iter()
        .map(|v|v.as_str().map(str::to_owned).or_else(||v.as_i64().map(|n|n.to_string()))).collect::<Option<Vec<_>>>()?;
    (table["sha256"].as_str()?==crate::day0::digest(values.join(","))).then_some(values)
}

impl FixedExp{
    pub(crate) fn compile(table:&Value,spec:&Value)->Result<Self,Box<dyn std::error::Error>>{
        Self::parse(table,spec).ok_or_else(||"invalid exp table".into())
    }

    fn parse(table:&Value,spec:&Value)->Option<Self>{
        let (whole,part)=(&table["expInt"],&table["expFrac"]);
        let int=verified(whole)?.iter().map(|s|s.parse().ok()).collect::<Option<Vec<i128>>>()?;
        let frac=verified(part)?.iter().map(|s|s.parse().ok()).collect::<Option<Vec<i64>>>()?;
        let read=|v:&Value,key:&str|v[key].as_i64();
        let (k_min,k_max,steps)=(read(whole,"kMin")?,read(whole,"kMax")?,read(part,"steps")?);
        let (scale,dom_scale)=(read(table,"scale")?,read(spec,"inScale")?);
        let dom=(read(spec,"domainMin")?,read(spec,"domainMax")?);
        let valid=scale==UNIT&&dom_scale==UNIT&&read(spec,"outScale")?==UNIT&&read(spec,"step")?==1
            &&k_min<=0&&k_max>=0&&steps>0
            &&i64::try_from(int.len()).ok()?==k_max.checked_sub(k_min)?.checked_add(1)?
            &&i64::try_from(frac.len()).ok()?==steps.checked_add(1)?
            &&frac[0]==scale&&int[usize::try_from(-k_min).ok()?]==i128::from(scale)
            &&dom==(k_min.checked_mul(dom_scale)?,k_max.checked_mul(dom_scale)?);
        valid.then_some(Self{int,frac,k_min,scale,steps,dom,dom_scale})
    }

    /// e^(x / x_scale)，以 out_scale 定点返回。
    pub(crate) fn exp(&self,x:i64,x_scale:i64,out_scale:i64)->Result<i128,Refusal>{
        if x_scale<=0||out_scale<=0||self.scale%out_scale!=0{return Err(INVALID);}
        let (at,unit)=(i128::from(x)*i128::from(self.dom_scale),i128::from(x_scale));
        if at<i128::from(self.dom.0)*unit||at>i128::from(self.dom.1)*unit{return Err("E-DET-DOMAIN");}
        let k=x.div_euclid(x_scale);
        let off=i128::from(x.rem_euclid(x_scale))*i128::from(self.steps);
        // 余数小于 x_scale，所以下标小于 steps，i+1 总在表内。
        let i=(off/unit) as usize;
        let f=self.frac[i]+ratio(self.frac[i+1]-self.frac[i],(off%unit) as i64,x_scale);
        Ok(self.int[(k-self.k_min) as usize]*i128::from(f)/i128::from(self.scale)/i128::from(self.scale/out_scale))
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::{data::County,day0::Day0};
    use std::{collections::BTreeMap,path::Path};

    fn tables()->(Value,Value){
        let read=|p:&str|serde_json::from_slice::<Value>(&std::fs::read(Path::new("../world").join(p)).unwrap()).unwrap();
        let mut dist=read("ontology/dimensions/_distributions.json");
        let rules=read("rules/tables/det-numeric.json");
        let functions=rules["rows"].as_array().unwrap().iter().find(|r|r["key"]=="fnTables").unwrap();
        (dist["expTable"].take(),functions["value"]["exp"].clone())
    }

    fn compiled()->FixedExp{let (table,spec)=tables();FixedExp::compile(&table,&spec).unwrap()}

    #[test]
    fn exponent_hits_table_anchors(){
        let (table,_)=tables();
        let e=compiled();
        let whole:Vec<i128>=table["expInt"]["values"].as_array().unwrap().iter().map(|v|v.as_str().unwrap().parse().unwrap()).collect();
        let part=table["expFrac"]["values"].as_array().unwrap();
        assert_eq!(whole.len(),81);
        for (k,&want) in (-40..=40).zip(&whole){
            assert_eq!(e.exp(k*UNIT,UNIT,UNIT),Ok(want),"k={k}");
            if k==40{continue;}
            // 1/256 恰落在 4096 等分的第 16m 格，不经插值。
            for m in [1i64,128,255]{
                let f=i128::from(part[16*m as usize].as_i64().unwrap());
                assert_eq!(e.exp(k*UNIT+m*UNIT/256,UNIT,UNIT),Ok(want*f/i128::from(UNIT)),"k={k} m={m}");
            }
        }
        assert_eq!(e.exp(UNIT,UNIT,UNIT),Ok(271_828_182));
        assert_eq!(e.exp(-UNIT,UNIT,UNIT),Ok(36_787_944));
        // 同一自变量换标度，e=2.71828182 截到四位。
        assert_eq!(e.exp(10_000,10_000,10_000),Ok(27_182));
        // e^1.5=4.48168907…，须先乘完再降标度，提前降标度会得 44815。
        assert_eq!(e.exp(15_000,10_000,10_000),Ok(44_816));
        // 1/8192 在首格正中，差值 24417 的一半 12208.5 向零截断。
        assert_eq!(e.exp(1,8192,UNIT),Ok(100_012_208));
    }

    #[test]
    fn exponent_is_monotone_and_within_derived_error(){
        // 表值向零截断，误差小于 1 单位。4096 等分弦线高出曲线至多 e/(8·4096²)·10⁸≈2.03 单位。
        // x<0：整数段 1×e、分数段 2.03×e⁻¹、末次截断 1，合计约 4.47 单位。
        // x≥0：分数段两次截断 2×10⁻⁸、整数段 0.37×10⁻⁸、末次截断 10⁻⁸，合计约 3.4×10⁻⁸。
        let e=compiled();
        let mut last=0;
        for x in (-40*UNIT..=40*UNIT).step_by(1_000_000){
            let got=e.exp(x,UNIT,UNIT).unwrap();
            assert!(got>=last,"x={x}");
            last=got;
            let want=(x as f64/UNIT as f64).exp()*UNIT as f64;
            let error=(got as f64-want).abs();
            if x<0{assert!(error<=5.,"x={x} error={error}");}
            else{assert!(error/want<=5e-8,"x={x} relative={}",error/want);}
        }
    }

    #[test]
    fn exponent_domain_is_closed_and_parameters_are_checked(){
        let e=compiled();
        for scale in [1,10_000,UNIT]{
            for end in [-40,40]{assert!(e.exp(end*scale,scale,UNIT).is_ok(),"{end}/{scale}");}
            for x in [40*scale+1,-40*scale-1,i64::MAX,i64::MIN]{
                assert_eq!(e.exp(x,scale,UNIT),Err("E-DET-DOMAIN"),"{x}/{scale}");
            }
        }
        // 极大标度下 x/x_scale 仍在定义域内，中间积不得溢出。
        assert_eq!(e.exp(i64::MAX,i64::MAX,UNIT),Ok(271_828_182));
        for (from,to) in [(0,UNIT),(-1,UNIT),(UNIT,0),(UNIT,-1),(UNIT,3),(UNIT,2*UNIT)]{
            assert_eq!(e.exp(0,from,to),Err("E-EFF-PARAM"),"{from}/{to}");
        }
    }

    #[test]
    fn exponent_table_rejects_tampering(){
        let (table,spec)=tables();
        let broken=|edit:&dyn Fn(&mut Value,&mut Value)|{
            let (mut t,mut s)=(table.clone(),spec.clone());
            edit(&mut t,&mut s);
            FixedExp::compile(&t,&s).err().map(|e|e.to_string())
        };
        assert_eq!(broken(&|_,_|{}),None);
        let refused=Some("invalid exp table".to_owned());
        assert_eq!(broken(&|t,_|t["expInt"]["values"][41]="271828183".into()),refused);
        assert_eq!(broken(&|t,_|t["expFrac"]["values"][1]=100_024_418.into()),refused);
        assert_eq!(broken(&|t,_|t["expInt"]["kMin"]=(-39).into()),refused);
        assert_eq!(broken(&|t,_|t["expFrac"]["steps"]=4095.into()),refused);
        assert_eq!(broken(&|t,_|t["scale"]=10_000.into()),refused);
        for key in ["inScale","outScale","domainMin","domainMax","step"]{
            assert_eq!(broken(&|_,s|s[key]=2.into()),refused,"{key}");
            assert_eq!(broken(&|_,s|s[key]=Value::Null),refused,"{key}");
        }
    }

    // 只用迁移前已有的入口，可连同本文件放到基线提交上打印，再逐字节对比。
    #[test]
    #[ignore = "跨提交天气对比时手动运行"]
    fn weather_listing(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut sites=BTreeMap::new();
        for (id,p) in &c.places{
            if let (Some(town),Some(cell))=(&p.town,&p.cell){sites.entry((cell,town)).or_insert(id);}
        }
        for cell in c.environment["climate"].as_object().unwrap().keys(){
            assert!(sites.keys().any(|(k,_)|*k==cell),"uncovered climate {cell}");
        }
        let tile=&c.terrain[0];
        let pos=crate::data::Cell{w:tile.w,x:tile.x,y:tile.y};
        for ((cell,town),place) in sites{
            for d in 0..=400{
                let weather=&c.now(place,&pos,None,d*c.day,(0,c.scale))["weather"];
                assert!(weather.is_object(),"{cell} {town} {d}");
                println!("WEATHER {cell} {town} {d} {weather}");
            }
        }
    }
}
