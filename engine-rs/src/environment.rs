use crate::{body::{curve, ratio, UNIT}, data::{County, Cell}, ledger::{Refusal, DENIED, UNKNOWN}};
use serde_json::{json, Value};
use std::{cmp::Reverse, collections::{BinaryHeap, BTreeMap}};

fn number(v: &Value) -> i64 { v.as_i64().expect("integer rule") }
fn fixed(v: &Value, scale: i64) -> i64 {
    let text = v.to_string();
    let (whole, frac) = text.trim_start_matches('-').split_once('.').unwrap_or((text.trim_start_matches('-'), ""));
    let mut n = whole.parse::<i64>().unwrap() * scale;
    let mut digit = scale;
    for b in frac.bytes() {
        digit /= 10;
        n += (b - b'0') as i64 * digit;
    }
    if text.starts_with('-') { -n } else { n }
}
fn inside(row: &Value, phase: (i128,i128)) -> bool {
    let below = |k: &str| (phase.0 * number(&row[k]["den"]) as i128) < phase.1 * number(&row[k]["num"]) as i128;
    !below("phaseFrom") && below("phaseTo")
}

fn lookup(table: &Value, x: i64) -> i64 {
    let offset = x - number(&table["domainMin"]);
    let step = number(&table["step"]);
    let i = (offset / step) as usize;
    let start = number(&table["values"][i]);
    if offset % step == 0 { return start; }
    start + ratio(number(&table["values"][i+1]) - start, offset % step, step)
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

    fn season(&self, site: &str, day: i64) -> Option<(&String,&Value)> {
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
        let half_pi = lookup(a,input) * 2;
        let trig = |k: &str, n: i64, d: i64| lookup(&t[k], ratio(n.rem_euclid(d), 4*half_pi, d));
        let year = &self.parameters.year;
        let decl = ratio(number(&env["tilt"]),trig("sin",day * number(&year["den"]),number(&year["num"])),UNIT);
        let x = (trig("sin",lat,full) as i128 * trig("sin",decl,full) as i128 * UNIT as i128 /
            (trig("cos",lat,full) as i128 * trig("cos",decl,full) as i128)) as i64;
        if x.abs() >= UNIT { return Some(if x > 0 {self.day} else {0}) }
        let root = ((UNIT - ratio(x,x,UNIT)) * UNIT).isqrt();
        if root == 0 {return Some(if x > 0 {self.day} else {0})}
        let value = ratio(x,input,root);
        let angle = if value >= number(&a["domainMin"]) && value <= number(&a["domainMax"]) {
            lookup(a,value)
        } else { value.signum()*half_pi - lookup(a,ratio(input,input,value)) };
        Some(ratio(self.day, half_pi + angle, 2 * half_pi))
    }

    fn weather(&self, site: &str, cell: &str, day: i64) -> Option<Value> {
        let e = &self.environment;
        let local = &e["climate"][cell];
        let rows = e["weather"].as_object()?;
        let first = day - day % number(&e["anchorDays"]);
        let mut previous = "";
        for k in first..=day {
            let (n,d) = self.phase(site,k)?;
            let phase = (n * self.scale as i128 / d) as i64;
            let mut weights = Vec::new();
            let mut total = 0u128;
            for (key, row) in rows {
                let common = local["common"][key].as_i64().unwrap_or(0);
                if common == 0 {continue;}
                let points: Vec<[i64;2]> = serde_json::from_value(local["curves"][key].clone()).ok()?;
                let mut w = common * curve(&points, phase) * number(&e["weightScale"]) / self.scale;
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
            let q = &e["dist"]["normalQuantile"];
            let values = q["values"].as_array()?;
            let pos = u * (values.len()-1) as u128;
            let i = (pos / range) as usize;
            let a = number(&values[i]);
            let z = a + ((number(&values[i+1])-a) as i128 * (pos % range) as i128 / range as i128) as i64;
            let z = ratio(z,self.scale,number(&q["scale"]));
            let x = fixed(&dist["mu"],self.scale) + ratio(fixed(&dist["sigma"],self.scale),z,self.scale);
            let table = &e["dist"]["expTable"];
            let whole = &table["expInt"]["values"][(x.div_euclid(self.scale)-number(&table["expInt"]["kMin"])) as usize];
            let int = whole.as_str().and_then(|s| s.parse::<i128>().ok()).or_else(|| whole.as_i64().map(i128::from))?;
            let frac = table["expFrac"]["values"].as_array()?;
            let off = x.rem_euclid(self.scale) * (frac.len()-1) as i64;
            let i = (off / self.scale) as usize;
            let f = number(&frac[i]) + ratio(number(&frac[i+1])-number(&frac[i]), off%self.scale,self.scale);
            let raw = (int*f as i128/UNIT as i128/self.scale as i128) as i64;
            let clamped = raw.clamp(fixed(&dist["clamp"][0],self.scale), fixed(&dist["clamp"][1],self.scale));
            Some(clamped as f64 / self.scale as f64)
        };
        let spread = fixed(&r["windDirSpreadDeg"],self.scale);
        let (u, range) = self.draw("weather",cell,day*self.day,"weather_windDir");
        let offset = (2*spread as i128*u as i128/range as i128) as i64 - spread;
        let wind = (fixed(&local["wind"],self.scale)+offset).rem_euclid(number(&e["turn"]));
        Some(json!({"state":previous,"cloud":r["cloud"],"humidity":r["humidity"],
          "precipMm":if r["precipPhaseFrom"]=="none" {Some(0.0)} else {qty(&r["precipMm"],"weather_precip")},
          "windMps":qty(&r["windMps"],"weather_windSpeed"),"windDirDeg":wind as f64/self.scale as f64}))
    }

    pub fn now(&self, place: &str, minute: i64, load: (i64,i64)) -> Value {
        let p = &self.places[place];
        let day = minute / self.day;
        let mut now = json!({"minute":minute,"day":day,"minuteOfDay":minute%self.day,"gaps":["calendar_from"],
            "calendar":null,"dayPart":null,"loadRatio":load.0 as f64/self.scale as f64,"speedFactor":load.1 as f64/self.scale as f64});
        if let (Some(site), Some(cell)) = (&p.town, &p.cell) {
            let climate = &self.environment["climate"][cell];
            now["season"] = self.season(site,day).map(|(id,row)| json!({"id":id,"growth":row["growth"],
                "wetness":row["wetness"],"warmth":row["warmth"]})).unwrap_or_default();
            now["weather"] = self.weather(site,cell,day).unwrap_or_default();
            now["daylightMinutes"] = json!(self.daylight(day,climate));
            if let Some(phase) = self.phase(site,day) {
                now["solarTerm"] = self.environment["terms"].as_object().unwrap().iter()
                    .find(|(_,r)| r["scheme"] == climate["term"] && inside(r,phase)).map(|(k,_)| json!(k)).unwrap_or_default();
            }
        }
        now
    }

    fn road(&self, start: &str, end: &str, at: i64) -> Result<i64,Refusal> {
        let mut distances = BTreeMap::new();
        let mut queue = BinaryHeap::from([Reverse((0i128,start))]);
        while let Some(Reverse((length,here))) = queue.pop() {
            if here == end {return Ok((length * self.parameters.km as i128 / (self.scale*self.scale) as i128) as i64);}
            if distances.contains_key(here) {continue;}
            distances.insert(here,length);
            for edge in &self.parameters.roads {
                let to = if edge.from==here {&edge.to} else if edge.to==here {&edge.from} else {continue};
                if distances.contains_key(to.as_str()) {continue;}
                if !edge.closed.is_empty() {
                    let order = |site| self.season(site,at/self.day).and_then(|(_,row)| row["order"].as_i64());
                    let (Some(a),Some(b)) = (order(here),order(to)) else {continue};
                    if edge.closed.contains(&a) || edge.closed.contains(&b) {continue;}
                }
                queue.push(Reverse((length + edge.length as i128,to)));
            }
        }
        Err(DENIED)
    }

    pub fn walk(&self, from: &str, pos: &Cell, to: &str, at: i64, speed: i64) -> Result<(i64,Cell),Refusal> {
        if from == to || speed <= 0 { return Err(DENIED); }
        let start = self.places.get(from).and_then(|p| p.town.as_deref()).ok_or(DENIED)?;
        let end = self.places.get(to).and_then(|p| p.town.as_deref()).ok_or(DENIED)?;
        let line = |a: &Cell, dest: &str| -> Result<(i64,Cell),Refusal> {
            let place = &self.places[dest];
            let square = |b: &Cell| (i128::from(a.x-b.x)).pow(2)+(i128::from(a.y-b.y)).pow(2);
            let b = place.cells.iter().filter(|b| b.w == a.w).min_by_key(|b| square(b))
                .or(place.anchor.as_ref()).filter(|b| b.w==a.w).ok_or(DENIED)?;
            let n = square(b)*i128::from(self.parameters.metre).pow(2);
            let minutes = if n == 0 {0} else {(n-1).isqrt() as i64 / speed + 1};
            Ok((minutes,b.clone()))
        };
        if start==end {
            if self.places[from].chain.iter().any(|x| x==to) {return Ok((0,pos.clone()));}
            return line(pos,to);
        }
        let road = self.road(start,end,at)?;
        let gate = self.places.get(end).and_then(|p| p.anchor.as_ref()).ok_or(UNKNOWN)?;
        let (into,landing) = if end == to {(0,gate.clone())} else {line(gate,to)?};
        Ok((line(pos,start)?.0 + (road*self.scale+speed-1)/speed + into,landing))
    }
}
