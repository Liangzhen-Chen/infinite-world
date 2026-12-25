//! 三态分层的状态：谁在逐分钟细算，谁按已承诺的例行计划日结。这里只有状态与计划，推进在 routine。
use crate::{body::UNIT,data::County,game::{Action,Activity},index::{Good,Person,Site}};
use serde::{Deserialize,Serialize};

// F 逐分钟细算，D 照例行计划日结，S 只在名册上。在世的人只取前两种。
#[derive(Copy,Clone,PartialEq,Eq,Debug,Default,Serialize,Deserialize)]
pub enum Tier{#[default] F,D,S}
impl Tier{pub(crate) fn is_f(&self)->bool{*self==Self::F}}

// 转回细算的八种缘由，次序即 T1 至 T8，计数按它编号。
#[allow(dead_code)] // 其余缘由由 2A-5b 的触发判据使用。
#[derive(Copy,Clone,PartialEq,Eq,Debug)]
pub(crate) enum Trigger{Directed,Shortfall,Due,Incident,Travel,News,Review,Seat}

#[derive(Copy,Clone,PartialEq,Eq,Debug,Serialize,Deserialize)]
pub(crate) enum StayKind{Sleep,Work,Craft,Market,Home}
// 一天里待在一处的一段。起止是当天的第几分钟。
#[derive(Clone,PartialEq,Debug,Serialize,Deserialize)]
pub(crate) struct StaySpan{pub start_offset:u16,pub end_offset:u16,pub site:Site,pub kind:StayKind}

#[derive(Copy,Clone,PartialEq,Eq,Debug,Serialize,Deserialize)]
pub(crate) enum LegKind{Sleep,Work,Craft}
// 与睡眠、做工、制作三种驻留段依次一一对应。做工记取用点、存量与方法，制作记配方与批数。
#[derive(Clone,PartialEq,Debug,Serialize,Deserialize)]
pub(crate) struct RoutineLeg{
    pub kind:LegKind,pub site:Site,
    #[serde(default,skip_serializing_if="String::is_empty")] pub target:String,
    #[serde(default,skip_serializing_if="String::is_empty")] pub stock:String,
    #[serde(default,skip_serializing_if="String::is_empty")] pub method_or_recipe:String,
    pub minutes:u16,pub batches:u16,
}

#[derive(Copy,Clone,PartialEq,Eq,Debug,Serialize,Deserialize)]
pub(crate) enum AuthKind{Sell,Buy,Discharge}
// 本人事先答应、到时照办的事。只记数量，不记价格，价格由本人当时的见闻现算。
#[derive(Clone,PartialEq,Debug,Serialize,Deserialize)]
pub(crate) struct StandingAuth{
    pub kind:AuthKind,pub good:Good,pub qty_limit:i64,
    #[serde(default,skip_serializing_if="Option::is_none")] pub counter_good:Option<Good>,
    #[serde(default,skip_serializing_if="Option::is_none")] pub obligation_id:Option<String>,
}
// 遇灾时定下的打算。口粮比例是八位定点，一整份为满。
#[derive(Clone,PartialEq,Debug,Serialize,Deserialize)]
pub(crate) struct CrisisPlan{pub ration_fraction:i64,pub sell_assets:bool,pub borrow_allowed:bool,pub created_day:i64}

#[derive(Copy,Clone,PartialEq,Eq,Debug,Serialize,Deserialize)]
pub(crate) enum HardshipKind{
    Need(u8), // 身体第几项需要没有东西可补
    Input,    // 缺料或缺工具
    Source,   // 取用点采不到
    Payment,  // 该交的货或钱拿不出
}
#[derive(Clone,PartialEq,Debug,Serialize,Deserialize)]
pub(crate) struct Hardship{pub day:i64,pub kind:HardshipKind,pub severity_band:u8,pub cause_site:Site}

#[derive(Clone,PartialEq,Debug,Default,Serialize,Deserialize)]
pub(crate) struct Plan{
    stays:Vec<StaySpan>,
    legs:Vec<RoutineLeg>,
    #[serde(default,skip_serializing_if="Option::is_none")] market_runner:Option<Person>,
    #[serde(default,skip_serializing_if="Vec::is_empty")] standing_auths:Vec<StandingAuth>,
    #[serde(default,skip_serializing_if="Option::is_none")] crisis:Option<CrisisPlan>,
    compiled_day:i64,
}
#[allow(dead_code)] // 编译与承诺的写入口、赴集人与编译日由 2A-5b 的升降判据使用。
impl Plan{
    pub(crate) fn stays(&self)->&[StaySpan]{&self.stays}
    pub(crate) fn legs(&self)->&[RoutineLeg]{&self.legs}
    pub(crate) fn market_runner(&self)->Option<Person>{self.market_runner}
    pub(crate) fn standing_auths(&self)->&[StandingAuth]{&self.standing_auths}
    pub(crate) fn crisis(&self)->Option<&CrisisPlan>{self.crisis.as_ref()}
    pub(crate) fn compiled_day(&self)->i64{self.compiled_day}
    pub(crate) fn authorize(mut self,auths:Vec<StandingAuth>,crisis:Option<CrisisPlan>)->Self{
        self.standing_auths=auths;
        self.crisis=crisis;
        self
    }

    // 由本人上一个细算日真正做过的事编出，不写任何固定作息。acts 是当天依次做完的事与动身或开工的地点。
    // 当天没睡或没吃、前后重叠、走出了住处所在的簇，都编不出可执行的计划。
    // 赴集人取本户最近一次真的去了集市的人，这天没人去就沿用 runner。
    pub(crate) fn compile_from_f_day(c:&County,who:Person,market:Option<Site>,day_start:i64,acts:&[(Site,Activity)],runner:Option<Person>)->Option<Self>{
        let end=day_start+c.day;
        let mut plan=Self{market_runner:runner,compiled_day:day_start/c.day,..Self::default()};
        let idle=|site|if market==Some(site){StayKind::Market}else{StayKind::Home};
        let (mut at,mut here,mut ate)=(day_start,acts.first()?.0,false);
        for (site,x) in acts{
            let (from,to)=(x.started.max(day_start),x.due.min(end));
            if to<=from{continue;}
            if from<at{return None;}
            plan.stay(at-day_start,from-day_start,*site,idle(*site))?;
            let minutes=u16::try_from(to-from).ok()?;
            let leg=|kind,target:&str,stock:&str,how:&str,batches|RoutineLeg{kind,site:*site,target:target.into(),stock:stock.into(),method_or_recipe:how.into(),minutes,batches};
            here=*site;
            let (kind,leg)=match &x.action{
                Action::Sleep=>(StayKind::Sleep,Some(leg(LegKind::Sleep,"","","",0))),
                Action::Work{point,stock,method,..}=>(StayKind::Work,Some(leg(LegKind::Work,point,stock,method,0))),
                // 跨零点的只算落在当天的整批。
                Action::Craft{recipe,batches,..}=>match u16::try_from(i128::from(*batches)*i128::from(to-from)/i128::from(x.due-x.started)).ok()?{
                    0=>(idle(*site),None),
                    n=>(StayKind::Craft,Some(leg(LegKind::Craft,"","",recipe,n))),
                },
                Action::Walk{place,..}=>{
                    here=*c.geo.by_name.get(place)?;
                    if market==Some(here){plan.market_runner=Some(who);}
                    (idle(*site),None)
                }
                other=>{ate|=matches!(other,Action::Ingest{..});(idle(*site),None)}
            };
            plan.stay(from-day_start,to-day_start,*site,kind)?;
            plan.legs.extend(leg);
            at=to;
        }
        plan.stay(at-day_start,c.day,here,idle(here))?;
        (ate&&plan.verify(c).is_ok()).then_some(plan)
    }
    // 没有活计的相邻两段并成一段。
    fn stay(&mut self,from:i64,to:i64,site:Site,kind:StayKind)->Option<()>{
        if from==to{return Some(());}
        let (start_offset,end_offset)=(u16::try_from(from).ok()?,u16::try_from(to).ok()?);
        match self.stays.last_mut(){
            Some(last) if last.site==site&&last.kind==kind&&matches!(kind,StayKind::Market|StayKind::Home)=>last.end_offset=end_offset,
            _=>self.stays.push(StaySpan{start_offset,end_offset,site,kind}),
        }
        Some(())
    }

    // 各段首尾相接恰好铺满一天，活计与驻留段对得上，所去各处同在一簇。
    pub(crate) fn verify(&self,c:&County)->Result<(),&'static str>{
        let (Some(first),Some(last))=(self.stays.first(),self.stays.last()) else{return Err("empty plan")};
        if first.start_offset!=0||i64::from(last.end_offset)!=c.day||self.stays.iter().any(|s|s.start_offset>=s.end_offset)
            ||self.stays.windows(2).any(|w|w[0].end_offset!=w[1].start_offset){return Err("plan coverage");}
        let known=|site:Site|site.0<c.geo.names.len();
        if self.stays.iter().any(|s|!known(s.site)||c.clusters.of(s.site)!=c.clusters.of(first.site)){return Err("plan sites");}
        let mut legs=self.legs.iter();
        for (s,kind) in self.stays.iter().filter_map(|s|Some((s,leg_of(s.kind)?))){
            let l=legs.next().ok_or("plan legs")?;
            if l.kind!=kind||l.site!=s.site||l.minutes!=s.end_offset-s.start_offset{return Err("plan legs");}
            let fit=match kind{
                LegKind::Sleep=>true,
                LegKind::Work=>i64::from(l.minutes)<=c.parameters.work_limit&&c.places[c.geo.name(l.site)].points.contains(&l.target)
                    &&c.sources.get(&l.target).and_then(|rows|rows.iter().find(|r|r.stock==l.stock))
                        .is_some_and(|r|c.parameters.methods.get(&l.method_or_recipe).is_some_and(|m|m.kinds.contains(&r.kind))),
                LegKind::Craft=>l.batches>0&&c.recipes.contains_key(&l.method_or_recipe),
            };
            if !fit{return Err("plan leg target");}
        }
        if legs.next().is_some()||!self.legs.iter().any(|l|l.kind==LegKind::Sleep){return Err("plan legs");}
        let good=|g:Good|g.0<c.products.names.len();
        if self.standing_auths.iter().any(|a|!good(a.good)||a.qty_limit<=0||match a.kind{
            AuthKind::Discharge=>a.obligation_id.is_none()||a.counter_good.is_some(),
            AuthKind::Sell|AuthKind::Buy=>a.obligation_id.is_some()||a.counter_good.is_none_or(|g|!good(g)||g==a.good),
        }){return Err("standing authority");}
        if self.crisis.as_ref().is_some_and(|x|!(1..=UNIT).contains(&x.ration_fraction)){return Err("crisis plan");}
        Ok(())
    }
    // 某一分钟所在的驻留段，以及它的活计。
    pub(crate) fn span_at(&self,offset:i64)->Option<(&StaySpan,Option<&RoutineLeg>)>{
        let k=self.stays.iter().position(|s|(i64::from(s.start_offset)..i64::from(s.end_offset)).contains(&offset))?;
        let nth=self.stays[..k].iter().filter(|s|leg_of(s.kind).is_some()).count();
        Some((&self.stays[k],leg_of(self.stays[k].kind).and_then(|_|self.legs.get(nth))))
    }
}
fn leg_of(kind:StayKind)->Option<LegKind>{
    match kind{StayKind::Sleep=>Some(LegKind::Sleep),StayKind::Work=>Some(LegKind::Work),StayKind::Craft=>Some(LegKind::Craft),_=>None}
}
