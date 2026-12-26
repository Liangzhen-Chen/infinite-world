mod status;
#[cfg(test)]
mod tests;
pub(crate) mod afflict;
pub(crate) use status::{ArousalPerceptionMod,ConstitutionKey,SymptomBand};
pub use status::Statuses;
#[doc(hidden)]
pub use afflict::Probe;
use status::{Marks,StatusRow};
use crate::game::Sealed;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const UNIT: i64 = 100_000_000; // 与 fixedUnits8 相同的十进制定点表示
pub type Table<T> = BTreeMap<String, T>;

pub fn ratio(a: i64, b: i64, c: i64) -> i64 {
    // 常见的定点乘积可直接做机器字长除法，超出时才走宽乘除。
    if let Some(product)=a.checked_mul(b){return product/c;}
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

// 快照里的比例是八位定点。曲线先截到基础标度，
// 在该标度内插值，最后才换回八位与摄入升数相乘。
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
    pub fn next(&self,meals:&[Meal],now:i64)->Option<i64>{
        meals.iter().filter_map(|meal|{
            let points=&self.0[&meal.matter];
            let i=points.partition_point(|p|p[0]<=now-meal.at);
            points.get(i).map(|p|meal.at+p[0]-now)
        }).min()
    }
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
    pub household: Sealed<Vec<String>>,
    pub grants: Sealed<Vec<String>>,
    pub holdings: Sealed<Vec<Value>>,
    pub skills: Table<crate::practice::Record>,
    // 仅用于装载时核对开局 workInputs。运行时和存档都不保留这份开局读数。
    #[serde(rename="factors",default,skip_serializing)]
    pub(crate) opening_factors: Table<Option<i64>>,
    #[serde(default)]
    pub meals: Vec<Meal>,
    // 只放动态行，按（种类、部位、起始、序号）排，归零即删。写入只在本文件的 settle_statuses 与 body/afflict.rs。
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    statuses: Vec<StatusRow>,
    // 异体种类，出生写一次，全引擎只存这一处。
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub(crate) constitution: Option<ConstitutionKey>,
    // 能力读数的修订号，动态行增减或换档时递增。
    #[serde(skip)]
    pub(crate) ability_rev: u64,
    // 由动态行算出的读数。没有动态行时为空，读档后由 restore_marks 重建。
    #[serde(skip)]
    marks: Option<Box<Marks>>,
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
    // 开局模板与运行期新来的人共用的身体自洽核验。
    pub(crate) fn verify_form(&self)->Result<(),&'static str>{
        if self.mass<=0||self.capacity<=0||self.stomach<=0||self.needs.is_empty(){return Err("invalid body");}
        for n in &self.needs{
            let mut next=Some(n);
            for _ in 0..self.needs.len(){
                let Some(row)=next else{break};
                if row.reserve<=0||!(0..=UNIT).contains(&row.severity){return Err("invalid reserve");}
                next=row.overflow.as_ref().and_then(|key|self.needs.iter().find(|m|&m.id==key));
            }
            if next.is_some(){return Err("need overflow cycle");}
        }
        Ok(())
    }

    // 与 usableAt 相同，收不下一件等亏空增长，否则等胃排空曲线的下个节点。
    pub fn usable_in(&self,index:usize,piece:i64,day:i64,now:i64,emptying:&Emptying)->Option<i64>{
        let gap=piece-self.takes(index);
        if gap<=0{return emptying.next(&self.meals,now);}
        let rate=self.needs[index].awake;
        (rate>0).then(||until(gap,rate,day))
    }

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

    pub fn settle(&mut self, elapsed:i64, day:i64, sleeping:bool){
        settle_needs(&mut self.needs,elapsed,day,sleeping);
    }

    // 没有动态行也不是异体的身体，能力查询与视图走原路。
    pub(crate) fn is_plain(&self)->bool{self.statuses.is_empty()&&self.constitution.is_none()}

    // 动态行从上次结算推进到此刻。速率是每分钟的整数，怎样切分都一样，不需要锚点。
    pub(crate) fn settle_statuses(&mut self,defs:&Statuses,elapsed:i64){
        if self.statuses.is_empty()||elapsed<=0{return;}
        let Some(marks)=&mut self.marks else{panic!("status marks not restored")};
        if marks.fatal{return;}
        if marks.next.is_none_or(|n|elapsed<n){
            marks.elapse(elapsed);
            for r in &mut self.statuses{r.severity=r.severity.saturating_add(r.rate.saturating_mul(elapsed)).clamp(0,UNIT);}
            return;
        }
        let plan=defs.plan(&self.species);
        let mut live=defs.live(&self.statuses);
        defs.advance(plan,&mut live,elapsed);
        self.write_back(&live);
        self.ability_rev=self.ability_rev.wrapping_add(1);
        self.restore_marks(defs);
    }
    fn write_back(&mut self,live:&[status::Live]){
        let mut rows=live.iter();
        self.statuses.retain_mut(|r|{
            let now=rows.next().expect("live row");
            (r.severity,r.rate,r.stage)=(now.severity,now.rate,now.stage as u8);
            !now.gone
        });
    }
    pub(crate) fn restore_marks(&mut self,defs:&Statuses){self.marks=self.foresee(defs);}
    pub(crate) fn try_restore_marks(&mut self,defs:&Statuses,now:i64)->Result<(),&'static str>{
        self.verify_status_rows(defs,now)?;
        self.restore_marks(defs);
        Ok(())
    }
    fn foresee(&self,defs:&Statuses)->Option<Box<Marks>>{
        (!self.statuses.is_empty()).then(||Box::new(defs.foresee(defs.plan(&self.species),&defs.live(&self.statuses))))
    }
    // 动态行与异体键自洽。存在身上的读数须与重算一致。
    pub(crate) fn verify_statuses(&self,defs:&Statuses,now:i64)->Result<(),&'static str>{
        self.verify_status_rows(defs,now)?;
        if self.marks!=self.foresee(defs){return Err("stale status marks");}
        Ok(())
    }
    // 原始行先验；此处不得读取或重建派生提醒。
    pub(crate) fn verify_status_rows(&self,defs:&Statuses,now:i64)->Result<(),&'static str>{
        if self.constitution.as_ref().is_some_and(|k|!defs.constitutions.contains_key(&k.0)){return Err("unknown constitution");}
        if self.statuses.is_empty(){return Ok(());}
        let plan=defs.plans.get(&self.species).ok_or("statuses without a body plan")?;
        if self.statuses.windows(2).any(|w|w[0].order()>=w[1].order()){return Err("status order");}
        for (i,r) in self.statuses.iter().enumerate(){
            let def=defs.defs.get(&r.def.0).ok_or("unknown status")?;
            if def.on_part!=r.part.is_some()||r.part.is_some_and(|p|usize::from(p.0)>=plan.len()){return Err("status part");}
            if r.onset>now{return Err("status onset");}
            if !(0..=def.lethal.unwrap_or(UNIT)).contains(&r.severity)||r.severity==0&&r.rate<=0||usize::from(r.stage)!=def.stage(r.severity){return Err("status severity");}
            // next() 要取绝对值并作向上整除。合法改速率仍可很大，但不能溢出。
            if r.rate.checked_abs().and_then(|n|n.checked_add(UNIT)).is_none(){return Err("status rate");}
            if r.seq==u64::MAX{return Err("status serial");}
            if def.singleton&&self.statuses[..i].last().is_some_and(|p|p.def==r.def){return Err("repeated singleton status");}
            if self.statuses[..i].iter().any(|p|p.seq==r.seq){return Err("status serial");}
        }
        Ok(())
    }
    // 本人对自己身体的认识。动态行、异体键与由它们推出的时刻都去掉，只留觉得出的症状。没有可去的则为空。
    pub(crate) fn subjective(&self)->Option<Self>{
        if self.is_plain(){return None;}
        let mut seen=self.clone();
        seen.statuses.clear();
        seen.constitution=None;
        seen.ability_rev=0;
        seen.marks=self.marks.as_ref().filter(|m|!m.symptoms.is_empty())
            .map(|m|Box::new(Marks{symptoms:m.symptoms.clone(),..Marks::default()}));
        Some(seen)
    }
    pub(crate) fn symptoms(&self)->&[SymptomBand]{self.marks.as_ref().map_or(&[],|m|&m.symptoms)}

    pub fn fatal(&self) -> bool {
        self.needs.iter().any(|n| n.lethal.is_some_and(|m| n.severity >= m))||self.marks.as_ref().is_some_and(|m|m.fatal)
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
        self.next_mark(day,asleep,!include_feeling,|m|m.alarm,|n,v|n.marks.iter().copied().chain(n.feel.filter(|_|include_feeling)).filter(|&m|m>v).min())
    }

    // 共用时钟时，日常作业只因队友进入危险档而停手。沿溢出链继续看守下游的致死线。
    pub(crate) fn crisis(&self,day:i64,asleep:bool)->Option<i64>{
        self.next_mark(day,asleep,true,|m|m.crisis,|n,v|n.revive.into_iter().chain(n.lethal).filter(|&m|m>v).min())
    }

    // 从此刻起不吃不喝，一直醒着或一直睡着，还能活多久。
    pub(crate) fn lifetime(&self,day:i64,asleep:bool)->Option<i64>{
        self.next_mark(day,asleep,true,|m|m.lethal,|n,v|n.lethal.filter(|&m|m>v))
    }

    // follow 时，本条没有要等的线就沿溢出链往下级看。只认本条的感知点与登记档的是自主 nextWake。
    // 动态行的下一处由 own 从已算好的读数里取。
    fn next_mark(&self,day:i64,asleep:bool,follow:bool,own:fn(&Marks)->Option<i64>,mark:impl Fn(&Need,i64)->Option<i64>)->Option<i64>{
        let mut alarm = self.marks.as_deref().and_then(own);
        for start in &self.needs {
            let mut n = start;
            let mut rate = if asleep { n.asleep } else { n.awake };
            let mut lead = 0;
            while rate > 0 {
                if let Some(mark)=mark(n,n.severity){
                    let delay = lead + until(mark - n.severity, rate, day);
                    alarm = Some(alarm.map_or(delay, |a: i64| a.min(delay)));
                    break;
                }
                if !follow{break;}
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

// 现场自报与本人的结算共用溢出顺序。前者只复制会变化的数值，借用需要定义。
pub trait Course{
    fn row(&self)->&Need;
    fn levels(&self)->(i64,i64,i64,i64);
    fn set(&mut self,s:i64);
}
impl Course for Need{
    fn row(&self)->&Need{self}
    fn levels(&self)->(i64,i64,i64,i64){(self.severity,self.reserve,self.awake,self.asleep)}
    fn set(&mut self,s:i64){self.severity=s;}
}
pub fn settle_needs<T:Course>(needs:&mut [T],elapsed:i64,day:i64,sleeping:bool){
    let dt=ratio(elapsed,UNIT,day);
    for start in 0..needs.len(){
        let (_,_,awake,asleep)=needs[start].levels();
        add_need(needs,start,ratio(dt,if sleeping{asleep}else{awake},UNIT));
    }
}
pub(crate) fn add_need<T:Course>(needs:&mut [T],start:usize,mut delta:i64){
        let mut i=start;
        while delta!=0{
            let (s,reserve,_,_)=needs[i].levels();
            let raw=s+delta;
            let cap=needs[i].row().lethal.unwrap_or(UNIT);
            needs[i].set(raw.clamp(0,cap));
            if raw<=UNIT{break;}
            let Some(target)=needs[i].row().overflow.as_ref() else{break};
            let Some(next)=needs.iter().position(|q|&q.row().id==target) else{break};
            delta=ratio(ratio(raw-UNIT,reserve,UNIT),UNIT,needs[next].levels().1);
            i=next;
        }
}
