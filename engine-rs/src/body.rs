use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const UNIT: i64 = 100_000_000; // 与 fixedUnits8 相同的十进制定点表示
pub type Table<T> = BTreeMap<String, T>;

pub fn ratio(a: i64, b: i64, c: i64) -> i64 {
    i64::try_from(i128::from(a) * i128::from(b) / i128::from(c)).expect("fixed point range")
}

pub fn curve(points: &[[i64; 2]], x: i64) -> i64 {
    let mut prev = points[0];
    if x <= prev[0] { return prev[1]; }
    for &[end, y] in &points[1..] {
        if x <= end { return prev[1] + ratio(y - prev[1], x - prev[0], end - prev[0]); }
        prev = [end, y];
    }
    prev[1]
}

#[derive(Clone, Serialize, Deserialize,PartialEq,Debug)]
pub struct Need {
    pub id: String,
    pub status: String,
    pub awake: i64,
    pub asleep: i64,
    pub severity: i64,
    pub reserve: i64,
    pub marks: Vec<i64>,
    pub feel: Option<i64>,
    pub lethal: Option<i64>,
    pub revive: Option<i64>,
    pub overflow: Option<String>,
    pub store: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Meal {
    pub at: i64,
    pub matter: String,
    pub liters: i64,
}

// 快照里的比例是八位定点。冻结版 curvePoints 先截到基础标度，
// fixedCurveAt 在该标度内插值，最后才换回八位与摄入升数相乘。
#[derive(Deserialize)]
#[serde(try_from="Table<Vec<[i64;2]>>")]
pub struct Emptying(Table<Vec<[i64;2]>>);

impl TryFrom<Table<Vec<[i64;2]>>> for Emptying {
    type Error = &'static str;
    fn try_from(mut entries: Table<Vec<[i64;2]>>) -> Result<Self, Self::Error> {
        for points in entries.values_mut() {
            if points.is_empty() || points.windows(2).any(|p| p[0][0]>=p[1][0]) {
                return Err("invalid stomach curve");
            }
            for [minute,share] in points {
                if *minute<0 || !(0..=UNIT).contains(share) {return Err("invalid stomach point");}
                *share/=UNIT.isqrt();
            }
        }
        Ok(Self(entries))
    }
}

impl Emptying {
    pub fn knows(&self,matter:&str)->bool { self.0.contains_key(matter) }
    fn remaining(&self, meal:&Meal, now:i64)->Option<i64> {
        let points=&self.0[&meal.matter];
        let age=now-meal.at;
        // mealsOf 按时间过滤，末点值即使非零也不再占胃。
        if age>=points.last().unwrap()[0]{return None;}
        let share=curve(points,age)*UNIT.isqrt();
        Some(ratio(meal.liters,share,UNIT))
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Body {
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub profile:Option<usize>,
    pub species: String,
    pub mass: i64,
    pub needs: Vec<Need>,
    pub capacity: i64,
    pub speed: i64,
    pub stomach: i64,
    pub household: Vec<String>,
    pub grants: Vec<String>,
    pub holdings: Vec<Value>,
    pub skills: Table<crate::practice::Record>,
    pub factors: Table<Option<i64>>,
    #[serde(default)]
    pub meals: Vec<Meal>,
}

fn until(gap: i64, rate: i64, day: i64) -> i64 {
    let n = i128::from(gap) * i128::from(day);
    ((n + i128::from(rate) - 1) / i128::from(rate)) as i64
}

impl crate::data::Item {
    pub fn portion_volumes(&self,qty:i64)->impl Iterator<Item=(&String,i128)>{
        self.volume_parts.iter().map(move |(matter,parts)|{
            let mass=self.mass8 as i128*qty as i128;
            let liters=parts.iter().map(|&[share,density]|
                (mass*share as i128/UNIT as i128)*UNIT as i128/density as i128).sum();
            (matter,liters)
        })
    }
}

impl Body {
    pub fn serving(&self,index:usize,item:&crate::data::Item,have:i128,room:i64)->Option<(i64,i64)>{
        let n=&self.needs[index];
        let supply=*item.supply[&self.species].get(&n.id)?;
        let piece=ratio(supply,UNIT,n.reserve);
        let liters=item.volumes.values().sum::<i64>();
        if piece<=0||liters<=0{return None;}
        let count=have.min((room/liters).min(self.takes(index)/piece) as i128) as i64;
        (count>0&&item.portion_volumes(count).map(|(_,v)|v).sum::<i128>()<=room as i128).then(||(count,count*piece))
    }

    pub fn room(&self, now: i64, emptying: &Emptying) -> i64 {
        let remaining = self.meals.iter().filter_map(|m|emptying.remaining(m,now)).sum::<i64>();
        (self.stomach - remaining).max(0)
    }

    fn pour(&mut self, idx: usize, amount: i64) {
        let n = &mut self.needs[idx];
        let raw = n.severity + amount;
        n.severity = raw.clamp(0, n.lethal.unwrap_or(UNIT));
        if raw <= UNIT { return; }
        let excess = ratio(raw - UNIT, n.reserve, UNIT);
        let Some(target) = &self.needs[idx].overflow else { return };
        if let Some(j) = self.needs.iter().position(|q| &q.id == target) {
            self.pour(j, ratio(excess, UNIT, self.needs[j].reserve));
        }
    }

    pub fn settle(&mut self, elapsed: i64, day: i64, sleeping: bool) {
        let dt = ratio(elapsed, UNIT, day);
        for i in 0..self.needs.len() {
            let n = &self.needs[i];
            let rate = if sleeping { n.asleep } else { n.awake };
            if rate != 0 { self.pour(i, ratio(dt, rate, UNIT)); }
        }
    }

    pub fn fatal(&self) -> bool {
        self.needs.iter().any(|n| n.lethal.is_some_and(|m| n.severity >= m))
    }

    pub fn consume(&mut self, at: i64, qty: i64, supply: &Table<i64>, item: &crate::data::Item, emptying: &Emptying) {
        self.meals.retain(|m| emptying.remaining(m,at).is_some());
        for (matter, liters) in item.portion_volumes(qty) {
            if liters==0 {continue;}
            self.meals.push(Meal { at, matter: matter.clone(), liters: liters as i64 });
        }
        for (key, per) in supply {
            let mut target = Some(key.clone());
            let mut amount = per * qty;
            while let Some(id) = target {
                let Some(n) = self.needs.iter_mut().find(|q| q.id == id) else { break };
                let cut = ratio(amount, UNIT, n.reserve);
                if cut <= n.severity { n.severity -= cut; break; }
                amount = ratio(amount - ratio(n.severity, n.reserve, UNIT), n.store, UNIT);
                n.severity = 0;
                if amount == 0 { break; }
                target = n.overflow.clone();
            }
        }
    }

    // 一个需要达到上限以后才会驱动下一级，闹钟也要算上这段时间。
    pub fn alarm(&self, day: i64, asleep: bool, include_feeling: bool) -> Option<i64> {
        let mut alarm = None;
        for start in &self.needs {
            let mut n = start;
            let mut rate = if asleep { n.asleep } else { n.awake };
            let mut lead = 0;
            while rate > 0 {
                if let Some(mark) = n.marks.iter().copied().chain(n.feel.filter(|_| include_feeling))
                    .filter(|&v| v > n.severity).min() {
                    let delay = lead + until(mark - n.severity, rate, day);
                    alarm = Some(alarm.map_or(delay, |a: i64| a.min(delay)));
                    break;
                }
                let Some(next) = self.needs.iter().find(|v| Some(&v.id) == n.overflow.as_ref()) else { break };
                lead += until(UNIT - n.severity, rate, day);
                rate = ratio(ratio(rate, n.reserve, UNIT), UNIT, next.reserve);
                n = next;
            }
        }
        alarm
    }

    pub fn sleep(&self, day: i64) -> Option<i64> {
        let rest = self.needs.iter().filter(|n| n.asleep < 0 && n.severity > 0)
            .map(|n| until(n.severity, -n.asleep, day)).max()?;
        Some(self.alarm(day, true, false).map_or(rest, |alarm| rest.min(alarm)))
    }
}
