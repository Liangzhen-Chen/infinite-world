use crate::{body::{curve, ratio, UNIT}, data::{County}};
use serde_json::{json, Value};
use crate::body::Table;
use std::cell::RefCell;

#[derive(Default)]
pub(crate) struct Weather{
    curves:Table<Table<Vec<[i64;2]>>>,
}
// 由世界持有的天气备忘录，县数据只读。
#[derive(Default)]
pub(crate) struct WeatherMemo{
    // 同一气候格的不同起始相位各留最近一天。换档倒回日期也按种子重新推算。
    last:RefCell<Table<std::collections::BTreeMap<(i128,i128),(i64,Value)>>>,
}
impl Weather{
    pub(crate) fn compile(env:&mut Value)->Result<Self,Box<dyn std::error::Error>>{
        let mut weather=Self::default();
        for (key,row) in env["climate"].as_object_mut().ok_or("climate")?{
            let curves:Table<Vec<[i64;2]>>=serde_json::from_value(row["curves"].take())?;
            if curves.values().any(|v|v.is_empty()||v.windows(2).any(|p|p[0][0]>=p[1][0])){
                return Err("invalid climate curve".into());
            }
            weather.curves.insert(key.clone(),curves);
        }
        Ok(weather)
    }
}


fn number(v: &Value) -> i64 { v.as_i64().expect("integer rule") }
// 世界数值转定点的唯一算法。创世读表用可失败的一支，运行期读的是已验过的数据。
pub(crate) fn try_fixed(v: &Value, scale: i64) -> Result<i64,&'static str> {
    const RANGE:&str="number out of fixed point range";
    if !v.is_number(){return Err("expected number");}
    let raw=v.to_string();
    let (mantissa,exponent)=match raw.split_once(['e','E']){
        Some((m,e))=>(m,e.parse::<i32>().map_err(|_|RANGE)?),
        None=>(raw.as_str(),0),
    };
    let (whole,frac)=mantissa.trim_start_matches('-').split_once('.').unwrap_or((mantissa.trim_start_matches('-'),""));
    let n=format!("{whole}{frac}").parse::<i128>().ok().and_then(|n|n.checked_mul(scale as i128)).ok_or(RANGE)?;
    let places=i32::try_from(frac.len()).ok().and_then(|n|n.checked_sub(exponent)).ok_or(RANGE)?;
    let power=10i128.checked_pow(places.unsigned_abs()).ok_or(RANGE)?;
    let magnitude=if places<0{n.checked_mul(power).ok_or(RANGE)?}else{n/power};
    i64::try_from(if raw.starts_with('-'){-magnitude}else{magnitude}).map_err(|_|RANGE)
}
pub(crate) fn fixed(v: &Value, scale: i64) -> i64 {
    try_fixed(v,scale).unwrap_or_else(|e|panic!("numeric world data: {e}, found {v}"))
}
pub(crate) fn quantile(dist:&Value,u:u128,range:u128,scale:i64)->Option<i64>{
    let q = &dist["normalQuantile"];
    let values = q["values"].as_array()?;
    let pos = u * (values.len()-1) as u128;
    let i = (pos / range) as usize;
    let a = number(&values[i]);
    let z = a + ((number(&values[i+1])-a) as i128 * (pos % range) as i128 / range as i128) as i64;
    Some(ratio(z,scale,number(&q["scale"])))
}

fn inside(row: &Value, phase: (i128,i128)) -> bool {
    let below = |k: &str| (phase.0 * number(&row[k]["den"]) as i128) < phase.1 * number(&row[k]["num"]) as i128;
    !below("phaseFrom") && below("phaseTo")
}

fn lookup(table:&Value,x:i64)->Option<i64>{
    let values=table["values"].as_array()?;
    let step=table["step"].as_i64().filter(|&n|n>0)?;
    let offset=x.saturating_sub(table["domainMin"].as_i64()?).max(0);
    let i=(offset/step) as usize;
    if i>=values.len().checked_sub(1)?{return values.last()?.as_i64();}
    let start=values[i].as_i64()?;
    if offset%step==0{return Some(start);}
    let difference=values[i+1].as_i64()?.checked_sub(start)?;
    start.checked_add(ratio(difference,offset%step,step))
}

impl County {
    fn phase(&self, site: &str, day: i64) -> Option<(i128,i128)> {
        let start = &self.phases.get(site)?["value"];
        let yr = &self.parameters.year;
        let d = start["den"].as_i64()? as i128 * number(&yr["num"]) as i128;
        let n = number(&start["num"]) as i128 * number(&yr["num"]) as i128
            + day as i128 * number(&yr["den"]) as i128 * number(&start["den"]) as i128;
        Some((n.rem_euclid(d),d))
    }

    // 气候按所属的镇取。镇外站点沿所在地由近及远，取同一上级之下的镇。
    pub(crate) fn climate_site(&self, site: &str) -> Option<&str> {
        let p = self.places.get(site)?;
        p.town.as_deref().or_else(|| p.chain.iter().find_map(|up| self.places.values()
            .find(|q| q.town.is_some() && q.chain.contains(up))?.town.as_deref()))
    }

    pub(crate) fn season(&self, site: &str, day: i64) -> Option<(&String,&Value)> {
        let phase = self.phase(site, day)?;
        let scheme = self.places.get(site)?.scheme.as_deref()?;
        self.seasons.iter().find(|(_,s)| s["scheme"] == scheme && inside(s, phase))
    }

    fn daylight(&self, day: i64, climate: &Value) -> Option<i64> {
        let env = &self.environment;
        if !climate["lat"].is_number() {return None;}
        let t = &env["tables"];
        let lat = fixed(&climate["lat"],self.scale).clamp(-number(&env["polar"]), number(&env["polar"]));
        let full = number(&env["turn"]);
        let a = &t["atan"];
        let input = number(&a["inScale"]);
        let half_pi = lookup(a,input)? * 2;
        let trig = |k: &str, n: i64, d: i64| lookup(&t[k], ratio(n.rem_euclid(d), 4*half_pi, d));
        let year = &self.parameters.year;
        let decl = ratio(number(&env["tilt"]),trig("sin",day.rem_euclid(number(&year["num"])) * number(&year["den"]),number(&year["num"]))?,UNIT);
        let numerator=trig("sin",lat,full)? as i128*trig("sin",decl,full)? as i128;
        let denominator=trig("cos",lat,full)? as i128*trig("cos",decl,full)? as i128;
        let x=i64::try_from(numerator.checked_mul(i128::from(UNIT))?.checked_div(denominator)?).ok()?;
        if x.unsigned_abs() >= UNIT as u64 { return Some(if x > 0 {self.day} else {0}) }
        let root = ((UNIT - ratio(x,x,UNIT)) * UNIT).isqrt();
        if root == 0 {return Some(if x > 0 {self.day} else {0})}
        let value = ratio(x,input,root);
        let angle = if value >= number(&a["domainMin"]) && value <= number(&a["domainMax"]) {
            lookup(a,value)?
        } else { value.signum()*half_pi - lookup(a,ratio(input,input,value))? };
        Some(ratio(self.day, half_pi + angle, 2 * half_pi))
    }

    fn weather(&self, memo:Option<&WeatherMemo>, site: &str, cell: &str, day: i64) -> Option<Value> {
        let phase=self.phase(site,0)?;
        if let Some(value)=memo.and_then(|m|m.last.borrow().get(cell)?.get(&phase).filter(|(date,_)|*date==day).map(|(_,v)|v.clone())){
            return Some(value);
        }
        let curves=self.weather.curves.get(cell)?;
        let e = &self.environment;
        let local = &e["climate"][cell];
        let rows = e["weather"].as_object()?;
        let first = day - day.rem_euclid(number(&e["anchorDays"]));
        let mut previous = "";
        for k in first..=day {
            let (n,d) = self.phase(site,k)?;
            let phase = (n * self.scale as i128 / d) as i64;
            let mut weights = Vec::new();
            let mut total = 0u128;
            for (key, row) in rows {
                let common = local["common"][key].as_i64().unwrap_or(0);
                if common == 0 {continue;}
                let points=curves.get(key)?;
                let mut w = common * curve(points, phase) * number(&e["weightScale"]) / self.scale;
                if k > first { w *= if key == previous { number(&row["persistence"]) } else { number(&e["persistBase"]) }; }
                total += u128::try_from(w).ok()?;
                weights.push((total,key));
            }
            if total == 0 {return None;}
            let pick = self.draw("weather",cell,k*self.day,"weather_state").0 % total;
            previous = weights.into_iter().find(|(sum,_)| *sum > pick)?.1;
        }
        let r = &rows[previous];
        let qty = |dist: &Value, key: &str| -> Option<f64> {
            if dist.is_null() {return None;}
            let (u,range) = self.draw("weather",cell,day*self.day,key);
            let z = quantile(&e["dist"],u,range,self.scale)?;
            let x = fixed(&dist["mu"],self.scale) + ratio(fixed(&dist["sigma"],self.scale),z,self.scale);
            let raw=i64::try_from(self.exp.exp(x,self.scale,self.scale).ok()?).ok()?;
            let clamped = raw.clamp(fixed(&dist["clamp"][0],self.scale), fixed(&dist["clamp"][1],self.scale));
            Some(clamped as f64 / self.scale as f64)
        };
        let spread = fixed(&r["windDirSpreadDeg"],self.scale);
        let (u, range) = self.draw("weather",cell,day*self.day,"weather_windDir");
        let offset = (2*spread as i128*u as i128/range as i128) as i64 - spread;
        let wind = (fixed(&local["wind"],self.scale)+offset).rem_euclid(number(&e["turn"]));
        let value=json!({"state":previous,"cloud":r["cloud"],"humidity":r["humidity"],
          "precipMm":if r["precipPhaseFrom"]=="none" {Some(0.0)} else {qty(&r["precipMm"],"weather_precip")},
          "windMps":qty(&r["windMps"],"weather_windSpeed"),"windDirDeg":wind as f64/self.scale as f64});
        if let Some(m)=memo{m.last.borrow_mut().entry(cell.to_owned()).or_default().insert(phase,(day,value.clone()));}
        Some(value)
    }

    fn date(&self,now:&mut Value,calendar:Option<&str>,minute:i64)->Option<&'static str>{
        let Some(id)=calendar else{return Some("calendar_from")};
        let rule=&self.environment["calendars"][id];
        if rule["dayStart"]!="midnight"{return Some("day_start");}
        let elapsed=i128::from(minute)-i128::from(number(&rule["epochMinute"]));
        let cycle=rule["cycle"].as_array().unwrap();
        let length=number(&rule["length"]);
        let date=elapsed.div_euclid(self.day.into());
        let mut rest=date.rem_euclid(length.into()) as i64;
        let first_year=date.div_euclid(length.into())*cycle.len() as i128+1;
        for (index,months) in cycle.iter().enumerate(){
            for m in months.as_array().unwrap(){
                let days=number(&m["days"]);
                if rest>=days{rest-=days;continue;}
                now["calendar"]=json!({"id":id,"year":first_year+index as i128,"month":m["month"],
                    "day":rest+1,"leap":m["leap"],"weekOfMonth":1+rest/number(&rule["weekDays"])});
                let parts=&rule["dayParts"];
                let (Some(count),Some(offset))=(parts["count"].as_i64().filter(|n|*n>0),parts["offsetMinutes"].as_i64())
                    else{return Some("day_parts")};
                now["dayPart"]=json!((elapsed-i128::from(offset)).rem_euclid(self.day.into())*i128::from(count)/i128::from(self.day));
                return None;
            }
        }
        Some("day_start")
    }

    pub fn now(&self, place: &str, pos:&crate::data::Cell, calendar:Option<&str>, minute: i64, load: (i64,i64)) -> Value {
        self.now_in(None,place,pos,calendar,minute,load)
    }
    pub(crate) fn now_in(&self, memo:Option<&WeatherMemo>, place: &str, pos:&crate::data::Cell, calendar:Option<&str>, minute: i64, load: (i64,i64)) -> Value {
        let p = &self.places[place];
        let day = minute.div_euclid(self.day);
        let mut now = json!({"minute":minute,"day":day,"minuteOfDay":minute.rem_euclid(self.day),"gaps":[] ,
            "calendar":null,"dayPart":null,"loadRatio":load.0 as f64/self.scale as f64,"speedFactor":load.1 as f64/self.scale as f64});
        let mut gaps=Vec::new();
        if let Some(gap)=self.date(&mut now,calendar,minute){gaps.push(gap);}
        let side=self.side();
        let tile=self.terrain.iter().find(|t|t.w==pos.w&&t.x==pos.x.div_euclid(side)*side&&t.y==pos.y.div_euclid(side)*side);
        now["cellClass"]=json!(tile.and_then(|t|t.class.as_ref()));
        now["elevationM"]=json!(tile.map(|t|t.z));
        if now["cellClass"].is_null(){gaps.push("cellclass_unknown");}
        if tile.is_none(){gaps.push("surface_unknown");}
        gaps.sort_unstable();
        now["gaps"]=json!(gaps);
        if let (Some(site), Some(cell)) = (&p.town, &p.cell) {
            let climate = &self.environment["climate"][cell];
            now["season"] = self.season(site,day).map(|(id,row)| json!({"id":id,"growth":row["growth"],
                "wetness":row["wetness"],"warmth":row["warmth"]})).unwrap_or_default();
            now["weather"] = self.weather(memo,site,cell,day).unwrap_or_default();
            now["daylightMinutes"] = json!(self.daylight(day,climate));
            if let Some(phase) = self.phase(site,day) {
                now["solarTerm"] = self.environment["terms"].as_object().unwrap().iter()
                    .find(|(_,r)| r["scheme"] == climate["term"] && inside(r,phase)).map(|(k,_)| json!(k)).unwrap_or_default();
            }
        }
        now
    }

}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::day0::Day0;
    use std::{collections::BTreeMap,path::Path};

    // 同一气候格的两个镇季节相位不同，轮流问天气也各答各的。
    #[test]
    fn remembered_weather_equals_fresh_weather(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        let mut towns=BTreeMap::<String,BTreeMap<String,String>>::new();
        for (name,p) in &c.places{
            if let (Some(town),Some(cell))=(&p.town,&p.cell){
                if c.phases.contains_key(town){towns.entry(cell.clone()).or_default().entry(town.clone()).or_insert(name.clone());}
            }
        }
        let pair:Vec<_>=towns.into_values().max_by_key(BTreeMap::len).unwrap().into_iter().take(2).collect();
        for (k,(town,_)) in pair.iter().enumerate(){c.phases.get_mut(town).unwrap()["value"]=json!({"num":k,"den":2});}
        let places:[&str;2]=[&pair[0].1,&pair[1].1];
        let pos=&c.residents.values().next().unwrap().pos;
        let memo=WeatherMemo::default();
        let year=&c.parameters.year;
        let mut differs=false;
        for d in 0..number(&year["num"])/number(&year["den"]){
            let fresh=places.map(|p|c.now(p,pos,None,d*c.day,(0,c.scale)));
            assert!(fresh.iter().all(|v|v["weather"].is_object()));
            for _ in 0..2{
                for (p,expected) in places.iter().zip(&fresh){
                    assert_eq!(c.now_in(Some(&memo),p,pos,None,d*c.day,(0,c.scale)),*expected,"{p} day {d}");
                }
            }
            differs|=fresh[0]["weather"]!=fresh[1]["weather"];
            if differs&&d>=30{return;}
        }
        panic!("no phase-sensitive day sampled");
    }
}
