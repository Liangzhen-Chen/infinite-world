//! 例行层的日结。零点先补结刚过去的一段，再试算新的一天，撑不到底就约好在断档的那一分钟叫醒。
//! 吃喝、采收、制作、取暖都走逐分钟细算用的同一批结算口，这里只管按计划排时刻。
use crate::{body::{afflict::incapacitated,Body,UNIT,ratio},data::{Cell,County},game::{Action,Activity,Game},index::{Person,Site},ledger::{precondition,Leg,Refusal,Source,UNKNOWN}};
use crate::{shard::ShardId,tier::{AuthKind,Hardship,HardshipKind,LegKind,Plan,RoutineLeg,StayKind,Trigger},view::Selection};
use std::collections::{BTreeMap,BTreeSet};

// 某人在某一分钟过不下去了。伤病发作而倒下的没有难处可记。
#[derive(Debug)]
pub(crate) struct Shortfall{pub who:Person,pub minute:i64,pub hardship:Option<Hardship>}
#[derive(Default,Debug)]
pub(crate) struct RoutineReport{pub settled:usize,pub shortfalls:Vec<Shortfall>}

// 结算落在哪里。真账逐笔入账，试算只在副本上扣。名册户接入时另给一种。
trait Desk{
    fn game(&self)->&Game;
    fn body(&self,k:usize)->&Body;
    fn stock(&self,from:&Source)->i128;
    fn pass(&mut self,c:&County,k:usize,from:i64,to:i64,asleep:bool);
    fn eat(&mut self,c:&County,k:usize,at:i64,site:Site,from:Source,resource:&str,n:i64)->Result<bool,Refusal>;
    fn arrive(&mut self,c:&County,k:usize,at:i64,site:Site,landing:Option<Cell>)->Result<(),Refusal>;
    // 这份活从 start 开工会在哪一分钟断料。撑得完或此处看不出则为空。
    fn outlook(&self,c:&County,k:usize,leg:&RoutineLeg,start:i64)->Result<Option<i64>,Refusal>;
    // 做到 at 为止。没做足时给出断档的分钟。
    fn work(&mut self,c:&County,k:usize,leg:&RoutineLeg,start:i64,due:i64,at:i64)->Result<Option<i64>,Refusal>;
}

struct Seat{at:i64,site:Site,done:bool,begun:Option<i64>,levels:Vec<i64>,short:bool}
pub(crate) struct Member<'a>{pub who:Person,pub plan:&'a Plan,pub from:i64}

// 一户几口按时刻先后同步推进，同刻按编号，家里的存粮因此先到先得。
// 每口人只在需要越档、换段或胃里腾出地方的时刻停下，两次停顿之间一步算到底。
fn routine_day_household_core(c:&County,members:&[Member<'_>],until:i64,desk:&mut impl Desk)->Result<Vec<Shortfall>,Refusal>{
    let mut seats:Vec<_>=members.iter().enumerate().map(|(k,m)|Seat{at:m.from,done:m.from>=until||desk.body(k).fatal(),begun:None,short:false,
        site:desk.game().actors()[m.who].location(),levels:desk.body(k).needs.iter().map(|n|n.severity).collect()}).collect();
    let mut found=Vec::new();
    'next: while let Some(k)=(0..seats.len()).filter(|&k|!seats[k].done).min_by_key(|&k|(seats[k].at,members[k].who)){
        let Member{who,plan,..}=members[k];
        let v=seats[k].at;
        let day=v-v%c.day;
        let (span,leg)=plan.span_at(v-day).ok_or(UNKNOWN)?;
        let asleep=span.kind==StayKind::Sleep;
        let end=day+i64::from(span.end_offset);
        let mut miss=|minute,kind,severity_band|found.push(Shortfall{who,minute,hardship:Some(Hardship{day:minute/c.day,kind,severity_band,cause_site:span.site})});
        let trouble=|leg:&RoutineLeg|if leg.kind==LegKind::Work{HardshipKind::Source}else{HardshipKind::Input};
        if seats[k].begun.is_none(){
            // 试算和真账共用落脚判据。恰在换段时被唤醒也要查断档，尚未动身不能用下一站的设施。
            let landing=if seats[k].site==span.site{None}else{
                match c.arrive(desk.game().actors().name(who),c.geo.name(span.site),v){
                    Ok(cell)=>Some(cell),
                    Err(why) if precondition(why)||why=="E-GRID-LAND-UNKNOWN"=>{
                        miss(v,HardshipKind::Source,0);
                        // 若补结时才发现失效，只补原地清醒的身体耗用，升层时不能再结同一段。
                        if v<until{desk.pass(c,k,v,until,false);}
                        seats[k].done=true;
                        continue;
                    }
                    Err(why)=>return Err(why),
                }
            };
            if v==until&&landing.is_some(){seats[k].done=true;continue;}
            if v<until{
                desk.arrive(c,k,v,span.site,landing)?;
                seats[k].site=span.site;
                seats[k].begun=Some(v);
                seats[k].short=false;
                if let Some(leg)=leg{
                    if let Some(at)=desk.outlook(c,k,leg,v)?.filter(|&at|at<=until){miss(at,trouble(leg),0);seats[k].short=true;}
                }
            }
        }
        let mut wait=None;
        for i in 0..seats[k].levels.len(){
            let before=seats[k].levels[i];
            match dine(c,desk,k,who,plan,i,before,v,span.site,asleep)?{
                Meal::Fed=>{}
                Meal::Full(t)=>wait=Some(wait.map_or(t,|w:i64|w.min(t))),
                Meal::Bare=>miss(v,HardshipKind::Need(i as u8),desk.body(k).gravity(i) as u8),
                Meal::Blocked=>{
                    miss(v,HardshipKind::Source,0);
                    if v<until{desk.pass(c,k,v,until,false);}
                    seats[k].done=true;
                    continue 'next;
                }
            }
        }
        if v==until{seats[k].done=true;continue;}
        let body=desk.body(k);
        seats[k].levels=body.needs.iter().map(|n|n.severity).collect();
        let next=[body.alarm(c.day,asleep,!asleep),body.crisis(c.day,asleep),wait].into_iter().flatten().map(|t|v+t.max(1)).chain([end,until]).min().unwrap();
        desk.pass(c,k,v,next,asleep);
        if next==end||next==until{
            let start=seats[k].begun.unwrap();
            if let Some(leg)=leg{
                if let Some(at)=desk.work(c,k,leg,start,end,next)?.filter(|_|!seats[k].short){miss(at,trouble(leg),0);}
            }
            if next==end{seats[k].begun=None;}
        }
        seats[k].at=next;
        // 撑到了致命的档或伤病发作倒下，后面的日子不再替他过，就在这一分钟叫醒，由细算收场。
        let body=desk.body(k);
        if let Some(i)=body.needs.iter().position(|n|n.lethal.is_some_and(|m|n.severity>=m)){
            miss(next,HardshipKind::Need(i as u8),body.gravity(i) as u8);
            seats[k].done=true;
        }else if body.fatal()||incapacitated(c,body){
            found.push(Shortfall{who,minute:next,hardship:None});
            seats[k].done=true;
        }
    }
    Ok(found)
}

enum Meal{Fed,Full(i64),Bare,Blocked}
// 有感觉就吃到没感觉为止，每次挑最顶用的一样。睡着时只在难受得越了档才起来找。
// 手边没有而计划里要去的别处有，只是觉出来就忍到那里再补。难受得越了档，或哪里都没有，才算断档。
#[allow(clippy::too_many_arguments)]
fn dine(c:&County,desk:&mut impl Desk,k:usize,who:Person,plan:&Plan,i:usize,before:i64,v:i64,site:crate::index::Site,asleep:bool)->Result<Meal,Refusal>{
    // 世上没有哪样东西能补的需要，靠睡或靠养，与存粮无关。
    let species=&desk.body(k).species;
    if !c.products.supply.get(species).and_then(|rows|rows.get(i)).is_some_and(|(_,units)|units.iter().any(|&u|u>0)){return Ok(Meal::Fed);}
    let crossed=|m:i64|before<m&&m<=desk.body(k).needs[i].severity;
    let need=&desk.body(k).needs[i];
    let worse=need.marks.iter().any(|&m|crossed(m));
    let newly=worse||!asleep&&need.feel.is_some_and(crossed);
    let felt=|n:&crate::body::Need|n.severity>0&&n.feel.is_some_and(|f|n.severity>=f);
    if !(worse||!asleep&&felt(need)){return Ok(Meal::Fed);}
    let mut ate=false;
    loop{
        let body=desk.body(k);
        let room=body.room(v,&c.parameters.emptying);
        let fare=fare(c,desk,k,who,i,site);
        // 同样顶用的先取现成的，次序见 fare。
        let mut best:Option<(i64,i64,&(Source,String,i128))>=None;
        for row in &fare{
            if let Some((n,relief))=body.serving(i,&c.items[&row.1],row.2,room){
                if best.is_none_or(|b|relief>b.1){best=Some((n,relief,row));}
            }
        }
        if let Some((n,_,(from,resource,_)))=best{
            let ration=plan.crisis().map(|x|x.ration_fraction);
            let n=ration.map_or(n,|share|ratio(n,share,UNIT).max(1));
            if !desk.eat(c,k,v,site,from.clone(),resource,n)?{return Ok(Meal::Blocked);}
            ate=true;
            if ration.is_some()||!felt(&desk.body(k).needs[i]){return Ok(Meal::Fed);}
            continue;
        }
        // 吃得下的都吃了，剩下的等胃里腾出地方或亏空够一份。
        let wait=fare.iter().filter_map(|(_,resource,_)|{
            let supply=c.items[resource].supply[&body.species][&body.needs[i].id];
            body.usable_in(i,ratio(supply,UNIT,body.needs[i].reserve),c.day,v,&c.parameters.emptying)
        }).min();
        if let Some(t)=wait{return Ok(Meal::Full(t));}
        if ate||!fare.is_empty()||!newly{return Ok(Meal::Fed);}
        let later=!worse&&plan.stays().iter().any(|s|s.site!=site&&!self::fare(c,desk,k,who,i,s.site).is_empty());
        return Ok(if later{Meal::Fed}else{Meal::Bare});
    }
}
// 某地能补这一项需要的东西：设施现取的在前，其次是随身的和自家放在此地的。
fn fare(c:&County,desk:&impl Desk,k:usize,who:Person,i:usize,site:crate::index::Site)->Vec<(Source,String,i128)>{
    let (g,body)=(desk.game(),desk.body(k));
    let units=&c.products.supply[&body.species][i].1;
    let mut out=Vec::new();
    let mut add=|from:Source,resource:&String|{
        let have=desk.stock(&from);
        if have>0{out.push((from,resource.clone(),have));}
    };
    for &tap in &c.geo.nearby[site.0]{
        let row=c.geo.source(tap).1;
        if row.facility&&c.products.id.get(&row.product).is_some_and(|p|units[p.0]>0){add(Source::Field(row.unit.clone(),row.stock.clone()),&row.product);}
    }
    for (key,l) in g.ledger().reachable(g.actors().name(who),body,c.geo.name(site),g.actors()[who].home.as_deref()){
        if l.good.is_some_and(|p|units[p.0]>0){add(Source::Lot(l.owner.clone(),key.clone()),&l.resource);}
    }
    out
}

// 真账。每一笔都在自己的那一分钟过账，时刻只借用，做完拨回。
struct Books<'a>{g:&'a mut Game,who:Vec<Person>}
impl Books<'_>{
    fn name(&self,k:usize)->String{self.g.actors().name(self.who[k]).to_owned()}
}
impl Desk for Books<'_>{
    fn game(&self)->&Game{self.g}
    fn body(&self,k:usize)->&Body{&self.g.actors()[self.who[k]].body}
    fn stock(&self,from:&Source)->i128{on_hand(self.g,from)}
    fn pass(&mut self,c:&County,k:usize,_:i64,to:i64,asleep:bool){self.g.pass_routine(c,self.who[k],to,asleep);}
    fn eat(&mut self,c:&County,k:usize,at:i64,site:Site,from:Source,resource:&str,n:i64)->Result<bool,Refusal>{
        if self.g.actors()[self.who[k]].location()!=site{return Ok(false);}
        let id=self.name(k);
        self.g.at_minute(at,|g|{
            if let Source::Field(unit,stock)=&from{
                if !g.directly_available(c,&id,unit,stock,resource){return Ok(false);}
            }
            g.post(c,&[Leg{from,resource:resource.to_owned(),qty:n.into(),to:None}])?;
            g.consume(c,&id,resource,n);
            Ok(true)
        })
    }
    fn arrive(&mut self,c:&County,k:usize,at:i64,site:Site,landing:Option<Cell>)->Result<(),Refusal>{
        let id=self.name(k);
        self.g.at_minute(at,|g|{
            if let Some(cell)=landing{g.land(c,&id,c.geo.name(site).to_owned(),cell,None);}
            g.stash(c,&id)
        })
    }
    fn outlook(&self,c:&County,k:usize,leg:&RoutineLeg,start:i64)->Result<Option<i64>,Refusal>{self.g.runs_out(c,self.who[k],leg,start)}
    fn work(&mut self,c:&County,k:usize,leg:&RoutineLeg,start:i64,due:i64,at:i64)->Result<Option<i64>,Refusal>{
        let i=self.who[k];
        let id=self.name(k);
        self.g.at_minute(at,|g|{
            let (action,due)=match leg.kind{
                LegKind::Sleep=>(Action::Sleep,due),
                LegKind::Work=>match g.harvest(c,&id,&leg.target,&leg.stock,&leg.method_or_recipe,due-start){
                    Ok(row)=>(Action::Work{point:leg.target.clone(),stock:leg.stock.clone(),method:leg.method_or_recipe.clone(),asked:i64::try_from(row.qty).map_err(|_|UNKNOWN)?},due),
                    // 场源还有，只是拿不下或够不上一件，这趟就空手，不算断档。
                    Err(why) if precondition(why)=>return g.runs_out(c,i,leg,start),
                    Err(why)=>return Err(why),
                },
                LegKind::Craft=>{
                    let Some((skill,minutes))=g.craft_pace(c,i,leg,start)? else{return Ok(Some(start))};
                    (Action::Craft{recipe:leg.method_or_recipe.clone(),batches:leg.batches.into(),skill},start+minutes)
                }
            };
            let craft=leg.kind==LegKind::Craft;
            let row=Activity{started:start,due,action,obligation:None,extra:vec![],audience:vec![],precise:None};
            let facts=match g.settle_routine(c,i,row){
                Ok(facts)=>facts,
                Err(why) if precondition(why)=>return Ok(Some(start)),
                Err(why)=>return Err(why),
            };
            // 时刻到了却没做足批数，断在做完最后一批的那一分钟。
            let whole=i64::from(leg.batches)*(at.min(due)-start)/(due-start).max(1);
            let made=facts["batches"].as_i64().unwrap_or(0);
            Ok((craft&&made<whole).then(||start+batch_end(made,due-start,leg.batches)))
        })
    }
}
// 连做几批时，第 n 批做完的那一分钟，与按已过工时折算整批的口径互逆。
fn batch_end(n:i64,minutes:i64,batches:u16)->i64{(n*minutes+i64::from(batches)-1)/i64::from(batches)}
fn on_hand(g:&Game,from:&Source)->i128{
    match from{
        Source::Lot(owner,key)=>g.ledger().lot(owner,key).map_or(0,|l|l.qty),
        Source::Field(unit,stock)=>g.ledger().reserves()[unit][stock],
        Source::Craft=>0,
    }
}

// 试算。身体用副本，吃掉的另记，做出来的不预先算进口粮，宁可早醒。
struct Draft<'a>{g:&'a Game,who:Vec<Person>,bodies:Vec<Body>,used:BTreeMap<(bool,String,String),i128>}
fn slot(from:&Source)->(bool,String,String){
    match from{
        Source::Lot(a,b)=>(true,a.clone(),b.clone()),
        Source::Field(a,b)=>(false,a.clone(),b.clone()),
        Source::Craft=>unreachable!("crafted goods have no store"),
    }
}
impl Desk for Draft<'_>{
    fn game(&self)->&Game{self.g}
    fn body(&self,k:usize)->&Body{&self.bodies[k]}
    fn stock(&self,from:&Source)->i128{on_hand(self.g,from)-self.used.get(&slot(from)).copied().unwrap_or(0)}
    fn pass(&mut self,c:&County,k:usize,from:i64,to:i64,asleep:bool){
        c.growth.apply(&mut self.bodies[k],to,Some(from),c.scale);
        self.bodies[k].settle(to-from,c.day,asleep);
        self.bodies[k].settle_statuses(&c.statuses,to-from);
    }
    fn eat(&mut self,c:&County,k:usize,at:i64,_:Site,from:Source,resource:&str,n:i64)->Result<bool,Refusal>{
        *self.used.entry(slot(&from)).or_default()+=i128::from(n);
        let (body,item)=(&mut self.bodies[k],&c.items[resource]);
        body.consume(at,n,&item.supply[&body.species],item,&c.parameters.emptying);
        Ok(true)
    }
    fn arrive(&mut self,_:&County,_:usize,_:i64,_:Site,_:Option<Cell>)->Result<(),Refusal>{Ok(())}
    // 工具和材料要站在那里才看得清。眼下不在那里的制作不预判，到时没料照样会断。
    fn outlook(&self,c:&County,k:usize,leg:&RoutineLeg,start:i64)->Result<Option<i64>,Refusal>{
        let i=self.who[k];
        if leg.kind==LegKind::Craft&&self.g.actors()[i].location()!=leg.site{return Ok(None);}
        self.g.runs_out(c,i,leg,start)
    }
    fn work(&mut self,_:&County,_:usize,_:&RoutineLeg,_:i64,_:i64,_:i64)->Result<Option<i64>,Refusal>{Ok(None)}
}

impl Game{
    // 零点的例行日结，在全县串行段里按片号、户名依次做。没有例行的人立即返回。
    pub(crate) fn routine_day(&mut self,c:&County)->Result<(),Refusal>{
        if self.actors().ids().all(|i|self.actors()[i].routine().is_none()){return Ok(());}
        for s in (0..c.shard_map.len() as u32).map(ShardId){self.routine_day_shard(c,s)?;}
        Ok(())
    }
    pub(crate) fn routine_day_shard(&mut self,c:&County,s:ShardId)->Result<RoutineReport,Refusal>{
        let mut houses=BTreeMap::<String,Vec<Person>>::new();
        for (i,a) in self.actors().in_shard(s){
            if a.routine().is_some(){houses.entry(a.body.household.first().map_or(self.actors().name(i),String::as_str).to_owned()).or_default().push(i);}
        }
        let mut report=RoutineReport::default();
        for members in houses.into_values(){
            report.settled+=members.len();
            let mut short=self.catch_up_routine(c,&members)?;
            let mut woken:BTreeMap<_,_>=short.iter().map(|x|(x.who,Trigger::Incident)).collect();
            for &i in &members{
                if woken.contains_key(&i){continue;}
                // 没断过档也可能熬倒了，倒下的人不能照计划过下去。
                if !self.actors()[i].able(c)||self.actors()[i].body.fatal(){woken.insert(i,Trigger::Incident);continue;}
                if let Some(x)=self.keep_promises(c,i)?{
                    self.metrics.routine_leg_failures+=1;
                    self.suffer(i,x.hardship.clone().expect("unpaid promise"));
                    short.push(x);
                    woken.insert(i,Trigger::Shortfall);
                }
            }
            for x in short.iter().filter(|x|x.hardship.is_some()){woken.insert(x.who,Trigger::Shortfall);}
            for (&i,&why) in &woken{self.promote_to_f(c,i,why)?;}
            let rest:Vec<_>=members.into_iter().filter(|i|!woken.contains_key(i)).collect();
            self.foresee(c,&rest)?;
            report.shortfalls.append(&mut short);
        }
        Ok(report)
    }
    // 把几口人从各自上次结清的时刻补到此刻。断过档的记下难处，由调用者决定怎么叫醒。
    pub(crate) fn catch_up_routine(&mut self,c:&County,who:&[Person])->Result<Vec<Shortfall>,Refusal>{
        let until=self.minute;
        let plans:Vec<_>=who.iter().map(|&i|self.actors()[i].routine().cloned().ok_or(UNKNOWN)).collect::<Result<_,_>>()?;
        let members:Vec<_>=who.iter().zip(&plans).map(|(&i,plan)|Member{who:i,plan,from:self.actors()[i].settled}).collect();
        let short=routine_day_household_core(c,&members,until,&mut Books{g:self,who:who.to_vec()})?;
        for x in &short{
            let Some(h)=x.hardship.clone() else{continue};
            self.metrics.routine_leg_failures+=1;
            self.suffer(x.who,h);
        }
        Ok(short)
    }
    // 与某人同吃一份家底、此刻看得见的例行者，连他自己在内。
    pub(crate) fn routine_house(&self,i:Person)->Vec<Person>{
        let a=&self.actors()[i];
        self.actors().aboard().filter(|&j|{
            let b=&self.actors()[j];
            b.routine().is_some()&&(i==j||a.shares_household(b))
        }).collect()
    }
    // 同户一起从各自结清的时刻试算到下一个零点，家底不重复指望。谁先断档就约谁在那一分钟醒来。
    // 家里又有人转入例行就重排。有人醒了不重排，他照样要吃家里的。只试算，不入账，做到一半的活不打断。
    pub(crate) fn foresee(&mut self,c:&County,who:&[Person])->Result<(),Refusal>{
        self.schedule_shortfalls(c,who,true)
    }
    // 2A-5b：细算者动用家底后，在过账成功的当前分钟通知。同户合算，只提前叫醒，不能撤掉别的唤醒。
    pub(crate) fn routine_stock_changed(&mut self,c:&County,by:Person)->Result<(),Refusal>{
        let who=self.routine_house(by);
        if who.is_empty(){return Ok(());}
        self.schedule_shortfalls(c,&who,false)
    }
    fn schedule_shortfalls(&mut self,c:&County,who:&[Person],replace:bool)->Result<(),Refusal>{
        let now=self.minute;
        let members=who.iter().map(|&i|{let a=&self.actors()[i];Ok(Member{who:i,plan:a.routine().ok_or(UNKNOWN)?,from:a.settled})}).collect::<Result<Vec<_>,Refusal>>()?;
        let mut desk=Draft{g:self,who:who.to_vec(),bodies:who.iter().map(|&i|self.actors()[i].body.clone()).collect(),used:BTreeMap::new()};
        let end=now-now%c.day+c.day;
        let mut first=BTreeMap::new();
        for x in routine_day_household_core(c,&members,end,&mut desk)?.into_iter().filter(|x|x.minute<end){
            let at=first.entry(x.who).or_insert(x.minute);
            *at=x.minute.min(*at);
        }
        let names=self.names().clone();
        if replace{for &i in who{self.cancel_wake(i);}}
        for (i,at) in first{
            // 重排后才发现早该断档的，下一分钟就醒。
            let soonest=if self.actors()[i].settled==now{now}else{now+1};
            self.wake(&names[i.0],at.max(soonest));
        }
        Ok(())
    }

    // 按此刻手艺做这份活要多久。能力不足时为空。
    fn craft_pace(&self,c:&County,i:Person,leg:&RoutineLeg,start:i64)->Result<Option<(i64,i64)>,Refusal>{
        let recipe=c.recipes.get(&leg.method_or_recipe).ok_or(UNKNOWN)?;
        let Some(skill)=self.actors()[i].score(c,&recipe.skill,start).1 else{return Ok(None)};
        match c.parameters.craft_minutes(c.scale,recipe,skill,leg.batches.into()){
            Ok(minutes)=>Ok(Some((skill,minutes))),
            Err(why) if precondition(why)=>Ok(None),
            Err(why)=>Err(why),
        }
    }
    // 做工看场源还有没有，制作看材料够做几批，断在最后一批做完的那一分钟。
    fn runs_out(&self,c:&County,i:Person,leg:&RoutineLeg,start:i64)->Result<Option<i64>,Refusal>{
        match leg.kind{
            LegKind::Sleep=>Ok(None),
            LegKind::Work=>{
                let row=c.sources[&leg.target].iter().find(|r|r.stock==leg.stock).ok_or(UNKNOWN)?;
                Ok((self.ledger().reserves()[&row.unit][&row.stock]<=0).then_some(start))
            }
            LegKind::Craft=>{
                let Some((_,minutes))=self.craft_pace(c,i,leg,start)? else{return Ok(Some(start))};
                let id=self.actors().name(i);
                let (mut lo,mut hi)=(0,i64::from(leg.batches)+1);
                while lo+1<hi{
                    // 头一次就试整份，平常一次便知。
                    let n=if hi>i64::from(leg.batches){hi-1}else{(lo+hi)/2};
                    match self.craft_plan(c,id,&leg.method_or_recipe,n,start,None){
                        Ok(_)=>lo=n,
                        Err(why) if precondition(why)=>hi=n,
                        Err(why)=>return Err(why),
                    }
                }
                Ok((lo<i64::from(leg.batches)).then(||start+batch_end(lo,minutes,leg.batches)))
            }
        }
    }
    // 回到家，把例行采来的口粮和柴放进家仓。路上要吃的和答应要卖的留在身上。
    fn stash(&mut self,c:&County,id:&str)->Result<(),Refusal>{
        let a=&self.actors()[id];
        let (Some(home),Some(house))=(a.home.as_ref().filter(|h|*h==a.site()),a.body.household.first()) else{return Ok(())};
        let Some(plan)=a.routine() else{return Ok(())};
        let gathered:BTreeSet<_>=plan.legs().iter().filter(|x|x.kind==LegKind::Work).filter_map(|x|Some(&c.sources[&x.target].iter().find(|r|r.stock==x.stock)?.product)).collect();
        let selling=|g|plan.standing_auths().iter().any(|x|x.kind==AuthKind::Sell&&Some(x.good)==g);
        let legs:Vec<_>=self.ledger().in_hand(id).filter(|(_,l)|l.loose&&l.spendable&&gathered.contains(&l.resource)&&!selling(l.good)
            &&(l.for_home(id,&a.body,&c.items,&c.products)||c.usage.home.fuels.contains_key(&l.resource)))
            .map(|(key,l)|Leg{from:Source::Lot(id.to_owned(),key.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((house.clone(),Some(home.clone())))}).collect();
        if legs.is_empty(){return Ok(());}
        self.post(c,&legs)
    }

    // 照先前答应的买卖和约定办事。价格只凭本人记得的行情现算，交不出该交的就算断档。
    fn keep_promises(&mut self,c:&County,i:Person)->Result<Option<Shortfall>,Refusal>{
        let names=self.names().clone();
        let id=&names[i.0];
        let plan=self.actors()[i].routine().ok_or(UNKNOWN)?;
        let (auths,hold)=(plan.standing_auths().to_vec(),plan.crisis().is_some_and(|x|!x.sell_assets));
        for auth in auths{
            let good=c.products.name(auth.good);
            let done=match auth.kind{
                AuthKind::Discharge=>self.discharge(c,id,auth.obligation_id.as_deref().ok_or(UNKNOWN)?)?,
                AuthKind::Sell if hold=>continue,
                AuthKind::Sell|AuthKind::Buy=>{
                    let coin=c.products.name(auth.counter_good.ok_or(UNKNOWN)?);
                    let (give,want)=if auth.kind==AuthKind::Sell{(good,coin)}else{(coin,good)};
                    // 昨天的单不沿用旧价，先撤再按今天的见闻挂。
                    let stale:Vec<_>=self.posted(i).filter(|o|o.party.is_none()&&o.expires>self.minute&&o.give==give&&o.want==want).map(|o|o.id.clone()).collect();
                    for key in stale{
                        let mut s=Selection::default();
                        s.targets.insert("offer".into(),key);
                        self.trade(c,id,"offer.cancel",&s)?;
                    }
                    self.list_standing(c,id,good,coin,auth.qty_limit,auth.kind==AuthKind::Sell)?
                }
            };
            match done{
                Some(true)=>self.metrics.standing_auth_execs+=1,
                Some(false)=>{}
                None=>return Ok(Some(Shortfall{who:i,minute:self.minute,hardship:Some(Hardship{day:self.minute/c.day,kind:HardshipKind::Payment,
                    severity_band:0,cause_site:self.actors()[i].location()})})),
            }
        }
        Ok(None)
    }
    // 办成为真，今天没有可办的为假，拿不出来则为空。
    fn list_standing(&mut self,c:&County,id:&str,good:&str,coin:&str,limit:i64,selling:bool)->Result<Option<bool>,Refusal>{
        let hand=|name:&str|self.ledger().in_hand(id).filter(|(_,l)|l.resource==name&&l.loose&&l.spendable).max_by_key(|(_,l)|l.qty)
            .map(|(key,l)|(key.clone(),i64::try_from(l.qty).unwrap_or(i64::MAX)));
        let (key,qty,want,want_qty)=if selling{
            let Some((key,have))=hand(good) else{return Ok(Some(false))};
            let qty=have.min(limit);
            let Some(price)=self.standing_price(c,id,good,coin,qty.into(),None)? else{return Ok(Some(false))};
            (key,qty,coin,price)
        }else{
            let lack=i128::from(limit)-self.known_count(c,id,good);
            if lack<=0{return Ok(Some(false));}
            let Some((key,_))=hand(coin) else{return Ok(None)};
            let Some(price)=self.standing_price(c,id,good,coin,lack,Some(limit.into()))? else{return Ok(Some(false))};
            (key,i64::try_from(price).map_err(|_|UNKNOWN)?,good,lack)
        };
        let mut s=Selection{lot:Some((id.to_owned(),key)),..Selection::default()};
        s.targets.insert("want".into(),want.to_owned());
        s.numbers.extend([("qty".into(),qty),("wantQty".into(),i64::try_from(want_qty).map_err(|_|UNKNOWN)?),("minutes".into(),c.day)]);
        match self.trade(c,id,"offer.post",&s){
            Ok(_)=>Ok(Some(true)),
            Err(why) if precondition(why)=>Ok(Some(false)),
            Err(why)=>Err(why),
        }
    }
    // 对方在场、约已可交时当面交清，随身不够就从家仓取。
    fn discharge(&mut self,c:&County,id:&str,key:&str)->Result<Option<bool>,Refusal>{
        let Some(r)=self.personal_agreements(id).find(|r|r.id==key).cloned() else{return Ok(Some(false))};
        if self.delivery_ready(c,id,&r).is_err(){return Ok(Some(false));}
        let (good,n)=(r.deliver.resource.clone(),i128::from(r.transfer_qty()));
        let ready=|g:&Self|g.ledger().in_hand(id).filter(|(_,l)|l.resource==good).map(|(k,_)|k.clone()).find(|k|g.delivery_lot(c,id,k,&r).is_ok());
        if ready(self).is_none(){
            let a=&self.actors()[id];
            let mut left=n-self.ledger().in_hand(id).filter(|(_,l)|l.resource==good&&l.loose&&l.spendable).map(|(_,l)|l.qty).sum::<i128>();
            let mut legs=vec![];
            for (from,l) in self.ledger().reachable(id,&a.body,a.site(),a.home.as_deref()){
                if left<=0{break;}
                if l.place.is_none()||l.resource!=good||!l.loose{continue;}
                let qty=l.qty.min(left);
                // 盛不下的拿不过来，也算交不出。
                if self.pickup_room(c,id,l,qty).is_err(){return Ok(None);}
                legs.push(Leg{from:Source::Lot(l.owner.clone(),from.clone()),resource:good.clone(),qty,to:Some((id.to_owned(),None))});
                left-=qty;
            }
            if left>0{return Ok(None);}
            if !legs.is_empty(){self.post(c,&legs)?;}
        }
        let Some(lot)=ready(self) else{return Ok(None)};
        let mut s=Selection{lot:Some((id.to_owned(),lot)),..Selection::default()};
        s.targets.insert("id".into(),key.to_owned());
        match self.mutate_obligation(c,id,"obligation.fulfill",&s){
            Ok(_)=>Ok(Some(true)),
            Err(why) if precondition(why)=>Ok(None),
            Err(why)=>Err(why),
        }
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::{index::Site,tier::{CrisisPlan,StandingAuth,Tier}};
    use std::sync::OnceLock;

    // 真实县情只读一次，各测试各开一局。
    fn county()->&'static County{
        static COUNTY:OnceLock<County>=OnceLock::new();
        COUNTY.get_or_init(||crate::shard::tests::world(0,0).0)
    }
    fn opening(seat:&str)->(&'static County,Game){
        let c=county();
        let mut g=Game::new(c);
        g.resident_start(c,[seat.to_owned()].into()).unwrap();
        (c,g)
    }
    fn first()->&'static str{county().residents.keys().next().unwrap()}

    // 本县住户的家仓，钱则连各人身上的也算。商队和铺面的货另有来路账，不去动。
    fn donors(c:&County,g:&Game,purses:bool)->BTreeSet<String>{
        g.actors().ids().filter(|&i|!c.visitors.contains_key(g.actors().name(i)))
            .flat_map(|i|purses.then(||g.actors().name(i).to_owned()).into_iter().chain(g.actors()[i].body.household.iter().cloned())).collect()
    }
    // 从各家匀来，账上有出有入，不凭空添货。
    fn give(c:&County,g:&mut Game,to:(&str,Option<&str>),resource:&str,mut qty:i128){
        let mut legs=vec![];
        let donors=donors(c,g,c.items[resource].medium);
        for (owner,row) in g.ledger().goods(){
            if owner.as_str()==to.0||!donors.contains(owner.as_str()){continue;}
            for (key,l) in row.iter().filter(|(_,l)|l.resource==resource&&l.spendable&&l.loose){
                let n=l.qty.min(qty);
                if n>0{legs.push(Leg{from:Source::Lot(owner.to_owned(),key.clone()),resource:resource.into(),qty:n,to:Some((to.0.into(),to.1.map(str::to_owned)))});qty-=n;}
            }
        }
        assert_eq!(qty,0,"county lacks {resource}");
        g.post(c,&legs).unwrap();
    }
    // 从井里打来，井里少多少手里多多少。
    fn fetch(c:&County,g:&mut Game,id:&str,from:&(String,String,String,String),qty:i128){
        let unit=c.sources[&from.0].iter().find(|s|s.stock==from.1).unwrap().unit.clone();
        g.post(c,&[Leg{from:Source::Field(unit,from.1.clone()),resource:from.3.clone(),qty,to:Some((id.into(),None))}]).unwrap();
    }
    // 向各家借来器皿带在身上，直到装得下这么多。
    fn carry_vessels(c:&County,g:&mut Game,id:&str,liquid:&str,qty:i128){
        let mut qty=qty;
        let donors=donors(c,g,false);
        let found:Vec<_>=g.ledger().goods().into_iter().filter(|(o,_)|donors.contains(o.as_str())).flat_map(|(o,r)|r.iter().map(move |(k,l)|(o,k,l)))
            .filter(|(_,_,l)|l.instance.is_some()&&l.spendable).filter_map(|(o,k,l)|{
                let n=crate::ledger::Ledger::capacity(c,l,liquid).unwrap();
                if n<=0||qty<=0{return None;}
                qty-=n;
                Some((o.clone(),k.clone(),l.resource.clone()))
            }).collect();
        for (owner,key,resource) in found{
            g.post(c,&[Leg{from:Source::Lot(owner,key.clone()),resource,qty:1,to:Some((id.into(),None))}]).unwrap();
            g.set_holding(c,id,id,&key,c.parameters.stow["carryKind"].as_str().map(str::to_owned)).unwrap();
        }
    }
    // 独立清点：手里的、地里的，减去凭空产出、加上消耗掉的，每样货一个数。钱也在内。
    fn totals(c:&County,g:&Game)->BTreeMap<String,i128>{
        let mut all=BTreeMap::<String,i128>::new();
        for (_,row) in g.ledger().goods(){for (_,l) in row.iter(){assert!(l.qty>0);*all.entry(l.resource.clone()).or_default()+=l.qty;}}
        for s in c.sources.values().flatten().map(|s|(&s.unit,&s.stock,&s.product)).collect::<BTreeSet<_>>(){
            let n=g.ledger().reserves()[s.0][s.1];
            assert!(n>=0);
            *all.entry(s.2.clone()).or_default()+=n;
        }
        for (k,n) in g.ledger().production(){*all.entry(k.clone()).or_default()-=n;}
        for (k,n) in g.ledger().outflow(){*all.entry(k.clone()).or_default()+=n;}
        all.retain(|_,n|*n!=0);
        all
    }
    fn used(g:&Game,resource:&str)->i128{g.ledger().outflow().get(resource).copied().unwrap_or(0)}
    fn made(g:&Game,resource:&str)->i128{g.ledger().production().get(resource).copied().unwrap_or(0)}

    fn act(site:Site,started:i64,due:i64,action:Action)->(Site,Activity){
        (site,Activity{started,due,action,obligation:None,extra:vec![],audience:vec![],precise:None})
    }
    fn walk(c:&County,id:&str,from:Site,to:Site,start:i64,due:i64)->(Site,Activity){
        let place=c.geo.name(to).to_owned();
        let landing=c.arrive(id,&place,start).unwrap();
        act(from,start,due,Action::Walk{place,landing})
    }
    fn meal(site:Site,start:i64)->(Site,Activity){
        act(site,start,start+5,Action::Ingest{from:Source::Field(String::new(),String::new()),resource:String::new(),qty:1})
    }
    // 其余人原地不动，只让零点的地力与例行日结一天天过，用的是调度器零点依次调用的同两个入口。
    fn night(c:&County,g:&mut Game){
        g.minute+=c.day;
        g.grow_fields(c).unwrap();
        g.routine_day(c).unwrap();
    }
    fn need(g:&Game,i:Person,supplier:&str)->(usize,i64){
        let b=&g.actors()[i].body;
        b.needs.iter().enumerate().find_map(|(k,n)|county().items[supplier].supply[&b.species].get(&n.id).map(|&s|(k,ratio(s,UNIT,n.reserve)))).unwrap()
    }

    // 一户两口以上的人家，家里就有某样活的料，工具和取水处都在同一簇。
    struct Home{id:String,i:Person,mate:Person,home:Site,well:Site,shop:Site,recipe:String,water:(String,String,String,String),wood:(String,String,String,String)}
    fn homestead(c:&County,g:&Game)->Home{
        let tap=|site:Site,wet:bool|c.places[c.geo.name(site)].points.iter().flat_map(|p|c.sources.get(p).into_iter().flatten().map(move |s|(p,s)))
            .filter(|(_,s)|s.vessel==wet&&s.facility==wet&&(wet||c.usage.home.fuels.contains_key(&s.product))).find_map(|(p,s)|{
                let how=c.parameters.methods.iter().filter(|(_,m)|m.kinds.contains(&s.kind)).max_by_key(|(_,m)|m.rate)?.0;
                Some((p.clone(),s.stock.clone(),how.clone(),s.product.clone()))
            });
        g.actors().ids().find_map(|i|{
            let a=&g.actors()[i];
            let home=a.location();
            if a.home.as_deref()!=Some(a.site())||a.autonomous.is_none()||a.activity().is_some(){return None;}
            let near=||(0..c.geo.names.len()).map(Site).filter(|&s|c.clusters.of(s)==c.clusters.of(home));
            let mate=g.actors().ids().find(|&j|j!=i&&g.actors()[j].body.household.first()==a.body.household.first()&&g.actors()[j].home==a.home&&g.actors()[j].autonomous.is_some())?;
            let house=a.body.household.first()?;
            let larder:BTreeSet<_>=g.ledger().goods().into_iter().filter(|(o,_)|*o==house).flat_map(|(_,r)|r.iter()).map(|(_,l)|&c.items[&l.resource].item).collect();
            let (recipe,shop)=c.recipes.iter().filter(|(_,r)|r.mend.is_none()&&r.inputs.iter().all(|x|x.iter().any(|o|!o.consumed||o.items.iter().any(|k|larder.contains(k))))
                &&a.score(c,&r.skill,g.minute).1.is_some_and(|s|s>=r.minimum)).find_map(|(k,r)|{
                    let tools:Vec<_>=r.inputs.iter().flatten().filter(|o|!o.consumed).flat_map(|o|&o.items).collect();
                    Some((k.clone(),near().find(|s|!tools.is_empty()&&tools.iter().all(|t|c.places[c.geo.name(*s)].tools.contains(*t)))?))
                })?;
            let (well,water,wood)=near().find_map(|s|Some((s,tap(s,true)?,tap(s,false)?)))?;
            Some(Home{id:g.actors().name(i).to_owned(),i,mate,home,well,shop,recipe,water,wood})
        }).expect("craft household near a well")
    }
    fn draw(site:Site,from:&(String,String,String,String),start:i64,due:i64)->(Site,Activity){
        act(site,start,due,Action::Work{point:from.0.clone(),stock:from.1.clone(),method:from.2.clone(),asked:1})
    }

    fn material(c:&County,recipe:&str)->(String,i128){
        let o=c.recipes[recipe].inputs.iter().flatten().find(|o|o.consumed).unwrap();
        (c.items.iter().find(|(_,it)|o.items.contains(&it.item)).unwrap().0.clone(),o.qty.into())
    }

    #[test]
    fn routine_recheck_blocked_well_wakes_without_remote_intake(){
        let (mut c,mut g)=crate::shard::tests::world(0,0);
        let h=homestead(&c,&g);
        let tap=c.sources[&h.water.0].iter().find(|s|s.stock==h.water.1).unwrap();
        let source=Source::Field(tap.unit.clone(),tap.stock.clone());
        let water=&h.water.3;
        assert!(!g.directly_available(&c,&h.id,&tap.unit,&tap.stock,water));
        let mut body=g.actors()[h.i].body.clone();
        let (k,_)=need(&g,h.i,water);
        let n=&body.needs[k];
        let at=(1..c.day-5).find(|&t|n.severity+n.asleep*t/c.day>=n.feel.unwrap()).unwrap()+1;
        body.settle(at,c.day,true);
        assert!(body.serving(k,&c.items[water],on_hand(&g,&source),body.room(at,&c.parameters.emptying)).is_some());
        let acts=[act(h.home,0,at,Action::Sleep),meal(h.well,at)];
        let plan=Plan::compile_from_f_day(&c,h.i,None,0,&acts,None).unwrap();
        let before=(on_hand(&g,&source),used(&g,water));
        // 一人站在井边但选择记的是家中，另一人在家但水井不在手边。两道检查单独生效。
        let mate=g.actors().name(h.mate).to_owned();
        g.land(&c,&mate,c.geo.name(h.well).into(),c.arrive(&mate,c.geo.name(h.well),0).unwrap(),None);
        assert!(g.directly_available(&c,&mate,&tap.unit,&tap.stock,water));
        let mut desk=Books{g:&mut g,who:vec![h.i,h.mate]};
        for i in 0..2{assert!(!desk.eat(&c,i,0,h.home,source.clone(),water,1).unwrap());}
        // 落脚格可用时，真账会在到达时饮水。
        let mut open=Game::new(&c);
        open.resident_start(&c,[first().to_owned()].into()).unwrap();
        open.demote_to_d(&c,h.i,plan.clone()).unwrap();
        open.minute=at+1;
        open.promote_to_f(&c,h.i,Trigger::Directed).unwrap();
        assert_eq!(open.actors()[h.i].location(),h.well);
        assert!(open.metrics.eaten.iter().any(|r|r.0==at&&r.1==h.id&&r.2==*water));
        // 编好计划后，井仍有水但落脚格全部失效。
        c.places.get_mut(c.geo.name(h.well)).unwrap().targets.clear();
        g.demote_to_d(&c,h.i,plan).unwrap();
        assert_eq!(g.actors()[h.i].alarm_time(),Some(at));
        g.minute=at;
        assert!(g.due_at(at).contains(&h.i));
        g.promote_to_f(&c,h.i,Trigger::Due).unwrap();
        let a=&g.actors()[h.i];
        assert_eq!((a.tier(),a.location()),((Tier::F,at),h.home));
        assert_eq!(a.hardships(),[Hardship{day:0,kind:HardshipKind::Source,severity_band:0,cause_site:h.well}]);
        assert_eq!(g.metrics.trigger_counts[Trigger::Shortfall as usize],1);
        assert_eq!((on_hand(&g,&source),used(&g,water)),before);
        assert!(!g.metrics.eaten.iter().any(|r|r.1==h.id));
    }

    #[test]
    fn routine_recheck_household_withdrawal_advances_alarm(){
        let (c,mut g)=opening(first());
        let h=homestead(c,&g);
        let mate=g.actors().name(h.mate).to_owned();
        let house=g.actors()[h.i].body.household[0].clone();
        let home=c.geo.name(h.home);
        carry_vessels(c,&mut g,&h.id,&h.water.3,6000);
        fetch(c,&mut g,&h.id,&h.water,6000);
        let acts=[act(h.home,0,1,Action::Sleep),meal(h.home,1)];
        g.demote_to_d(c,h.i,Plan::compile_from_f_day(c,h.i,None,0,&acts,None).unwrap()).unwrap();
        let a=&g.actors()[h.i];
        assert_eq!(a.alarm_time(),None);
        let take:Vec<_>=g.ledger().reachable(&h.id,&a.body,home,a.home.as_deref()).into_iter()
            .filter(|(_,l)|l.owner==house&&l.loose&&c.items[&l.resource].supply[&a.body.species].values().any(|&n|n>0))
            .map(|(key,l)|Leg{from:Source::Lot(house.clone(),key.clone()),resource:l.resource.clone(),qty:l.qty,to:Some((mate.clone(),Some(home.into())))}).collect();
        assert!(!take.is_empty());
        let before=totals(c,&g);
        g.minute=1;
        g.routine_stock_changed(c,h.mate).unwrap();
        assert_eq!(g.actors()[h.i].alarm_time(),None);
        g.post(c,&take).unwrap();
        assert_eq!(g.actors()[h.i].alarm_time(),None);
        g.routine_stock_changed(c,h.mate).unwrap();
        let at=g.actors()[h.i].alarm_time().unwrap();
        assert!(g.minute<at&&at<c.day&&g.due_at(at).contains(&h.i));
        assert_eq!(totals(c,&g),before);
        assert_eq!(g.actors()[h.i].settled,0);
        // 别的事件已约好更早唤醒时，重复通知不能把它推迟。
        g.wake(&h.id,at-1);
        g.routine_stock_changed(c,h.mate).unwrap();
        assert_eq!(g.actors()[h.i].alarm_time(),Some(at-1));
        g.cancel_wake(h.i);
        g.routine_stock_changed(c,h.mate).unwrap();
        assert_eq!(g.actors()[h.i].alarm_time(),Some(at));
        g.minute=at;
        g.promote_to_f(c,h.i,Trigger::Due).unwrap();
        let a=&g.actors()[h.i];
        assert_eq!(a.tier(),(Tier::F,at));
        assert!(a.hardships().iter().any(|h|matches!(h.kind,HardshipKind::Need(_))));
        assert_eq!(g.metrics.trigger_counts[Trigger::Shortfall as usize],1);
        assert_eq!(totals(c,&g),before);
    }

    #[test]
    fn routine_day_i1_i2_conservation_zero_residual(){
        let (c,mut g)=opening(first());
        let h=homestead(c,&g);
        let mate=g.actors().name(h.mate).to_owned();
        let house=g.actors()[h.i].body.household.first().unwrap().clone();
        let (input,per)=material(c,&h.recipe);
        for id in [&h.id,&mate]{carry_vessels(c,&mut g,id,&h.water.3,6000);}
        give(c,&mut g,(&h.id,None),&input,2*per);
        give(c,&mut g,(&house,Some(c.geo.name(h.home))),"res_salt",3000);
        let minutes=c.parameters.craft_minutes(c.scale,&c.recipes[&h.recipe],g.actors()[h.i].score(c,&c.recipes[&h.recipe].skill,0).1.unwrap(),1).unwrap();
        for (i,id,crafts) in [(h.i,&h.id,true),(h.mate,&mate,false)]{
            let mut acts=vec![act(h.home,0,270,Action::Sleep),meal(h.home,270),walk(c,id,h.home,h.well,280,290),
                draw(h.well,&h.water,290,300)];
            // 一个去做活，一个打柴。
            if crafts{acts.extend([walk(c,id,h.well,h.shop,360,370),act(h.shop,400,400+minutes,Action::Craft{recipe:h.recipe.clone(),batches:1,skill:0}),walk(c,id,h.shop,h.home,700,710)]);}
            else{acts.extend([draw(h.well,&h.wood,300,360),walk(c,id,h.well,h.home,360,370)]);}
            acts.push(act(h.home,1290,1440,Action::Sleep));
            let plan=Plan::compile_from_f_day(c,i,None,0,&acts,None).expect("executable day");
            g.demote_to_d(c,i,plan).unwrap();
        }
        let out=&c.recipes[&h.recipe].outputs[0];
        let base=totals(c,&g);
        let k=need(&g,h.i,&h.water.3).0;
        let thirst=|g:&Game,i:Person|g.actors()[i].body.needs[k].severity;
        let before=([h.i,h.mate].map(|i|thirst(&g,i)),used(&g,&h.water.3),used(&g,&input));
        for day in 1..=30{
            night(c,&mut g);
            assert_eq!(totals(c,&g),base,"residual on day {day}");
            for i in [h.i,h.mate]{assert!(g.actors()[i].routine().is_some(),"day {day} woke {:?}",g.actors()[i].hardships());}
            // 做得的交回家里，再领一份当天的料。
            let done:Vec<_>=g.ledger().in_hand(&h.id).filter(|(_,l)|l.resource==out.resource&&l.qty>per)
                .map(|(k,l)|Leg{from:Source::Lot(h.id.clone(),k.clone()),resource:l.resource.clone(),qty:l.qty-per,to:Some((house.clone(),Some(c.geo.name(h.home).into())))}).collect();
            if !done.is_empty(){g.post(c,&done).unwrap();}
            give(c,&mut g,(&h.id,None),&input,per);
        }
        g.verify_invariants(c).unwrap();
        // 身体一侧的水账：一个月渴掉多少，就喝回多少。睡着的时辰按计划是每天四百二十分。
        for (i,was) in [h.i,h.mate].into_iter().zip(before.0){
            let n=&g.actors()[i].body.needs[k];
            let lost=30*(n.awake*(c.day-420)+n.asleep*420)/c.day;
            let drunk=g.metrics.eaten.iter().filter(|r|r.1==g.actors().name(i)).filter_map(|r|Some(ratio(c.items[&r.2].supply[&g.actors()[i].body.species].get(&n.id)?*r.3,UNIT,n.reserve))).sum::<i64>();
            // 一个月里身量略变，出入不得到一毫升。
            assert!((was+lost-drunk-thirst(&g,i)).abs()<need(&g,i,&h.water.3).1,"lost {lost} drunk {drunk}");
        }
        assert_eq!(g.metrics.eaten.iter().filter(|r|r.2==h.water.3).map(|r|i128::from(r.3)).sum::<i128>(),used(&g,&h.water.3)-before.1);
        assert!(used(&g,&input)-before.2>=30*per);
        assert_eq!((made(&g,&out.resource),g.metrics.craft_posted),(30*i128::from(out.qty),30));
        assert!(g.metrics.fires>=30&&used(&g,&h.wood.3)>0,"fires {} wood {}",g.metrics.fires,used(&g,&h.wood.3));
        assert_eq!((g.metrics.trigger_counts,g.metrics.routine_leg_failures),([0;8],0));
    }

    #[test]
    fn routine_day_leg_failure_wakes_at_exact_shortfall_minute(){
        let (c,mut g)=opening(first());
        let h=homestead(c,&g);
        let id=h.id.clone();
        g.wake(&id,1);
        // 整天待在没有水的作坊里，全靠随身带的水。
        g.land(c,&id,c.geo.name(h.shop).to_owned(),c.arrive(&id,c.geo.name(h.shop),0).unwrap(),None);
        give(c,&mut g,(&id,None),"res_oats",20_000);
        give(c,&mut g,(&id,None),"res_salt",500);
        let (k,piece)=need(&g,h.i,&h.water.3);
        let (sleep,noon)=(480,4*c.day+c.day/2);
        let lost=|b:&Body,t:i64|{
            let n=&b.needs[k];
            let asleep=t/c.day*sleep+(t%c.day).min(sleep);
            (n.asleep*asleep+n.awake*(t-asleep))/c.day
        };
        let b=g.actors()[h.i].body.clone();
        // 白天醒着，觉出渴又无处可喝就算断档。
        let mark=b.needs[k].feel.unwrap();
        let water=(b.needs[k].severity+lost(&b,noon)-mark)/piece;
        // 闭式：起初的渴加上逐分钟的耗，减去带的水全喝下，恰好满一档的头一分钟。
        let bare=(noon-60..noon+60).find(|&t|b.needs[k].severity+lost(&b,t)-water*piece>=mark).unwrap();
        carry_vessels(c,&mut g,&id,&h.water.3,water.into());
        fetch(c,&mut g,&id,&h.water,water.into());
        let acts=[act(h.shop,0,sleep,Action::Sleep),meal(h.shop,sleep)];
        g.demote_to_d(c,h.i,Plan::compile_from_f_day(c,h.i,None,0,&acts,None).unwrap()).unwrap();
        g.advance(c,bare-1,None).unwrap();
        assert!(g.actors()[h.i].routine().is_some(),"woke early {:?} {:?} want {bare}",g.actors()[h.i].tier(),g.actors()[h.i].hardships());
        assert_eq!(g.actors()[h.i].alarm_time(),Some(bare));
        g.advance(c,bare,None).unwrap();
        assert_eq!(g.actors()[h.i].tier(),(Tier::F,bare));
        assert_eq!(g.actors()[h.i].hardships(),[Hardship{day:4,kind:HardshipKind::Need(k as u8),severity_band:0,cause_site:h.shop}]);
        assert_eq!((g.metrics.trigger_counts,g.metrics.routine_leg_failures),([0,1,0,0,0,0,0,0],1));
        g.verify_invariants(c).unwrap();
    }

    // 家底不缺，只是口粮定得太紧，每次只抿一点，迟早渴死。死在哪一分钟就在哪一分钟转回细算收场。
    #[test]
    fn starving_ration_ends_at_the_lethal_minute(){
        let (c,mut g)=opening(first());
        let h=homestead(c,&g);
        provision(c,&mut g,&h,h.shop,12);
        let acts=[act(h.shop,0,480,Action::Sleep),meal(h.shop,480)];
        let plan=Plan::compile_from_f_day(c,h.i,None,0,&acts,None).unwrap().authorize(vec![],Some(CrisisPlan{ration_fraction:1,sell_assets:false,borrow_allowed:false,created_day:0}));
        g.demote_to_d(c,h.i,plan).unwrap();
        let (k,_)=need(&g,h.i,&h.water.3);
        let n=g.actors()[h.i].body.needs[k].clone();
        let mut at=None;
        while at.is_none(){
            assert!(g.minute<9*c.day,"never booked");
            let next=g.minute+c.day;
            g.advance(c,next,None).unwrap();
            at=g.actors()[h.i].alarm_time();
        }
        let at=at.unwrap();
        g.advance(c,at-1,None).unwrap();
        assert!(!g.actors()[h.i].lost&&g.actors()[h.i].routine().is_some());
        g.advance(c,at,None).unwrap();
        let a=&g.actors()[h.i];
        assert!(a.lost&&a.routine().is_none());
        assert_eq!((a.tier(),a.hardships().last().unwrap().kind),((Tier::F,at),HardshipKind::Need(k as u8)));
        assert_eq!(g.metrics.trigger_counts,[0,1,0,0,0,0,0,0]);
        // 闭式：起初的渴加一路的耗，减去抿进去的，恰在这一分钟头一次满到致命。
        let sipped=g.metrics.eaten.iter().filter(|r|r.1==h.id).filter_map(|r|Some(ratio(c.items[&r.2].supply[&a.body.species].get(&n.id)?*r.3,UNIT,n.reserve))).sum::<i64>();
        let level=|t:i64|n.severity+n.awake*t/c.day-sipped;
        assert!(level(at)>=n.lethal.unwrap()&&level(at-1)<n.lethal.unwrap(),"{} {}",level(at-1),level(at));
        g.verify_invariants(c).unwrap();
    }

    // 大出血的人照例行过，倒下的那一分钟就得转回细算。吃喝不缺，不算断档。
    #[test]
    fn bleeding_routine_actor_wakes_when_he_falls(){
        use crate::body::afflict::{afflict,StatusDelta};
        let (c,mut g)=opening(first());
        let h=homestead(c,&g);
        provision(c,&mut g,&h,h.shop,3);
        let named=|v:&str|serde_json::json!(v);
        let wound=StatusDelta::Open{def:serde_json::from_value(named("status_bleeding")).unwrap(),part:Some(serde_json::from_value(0.into()).unwrap()),
            severity:UNIT/100*99,cause:serde_json::from_value(named("test")).unwrap()};
        afflict(c,&mut g,h.i,0,&[wound],false).unwrap();
        // 逐分钟推进同一副身体，找出头一个倒下的分钟。
        let mut b=g.actors()[h.i].body.clone();
        let falls=(1..c.day).find(|_|{b.settle_statuses(&c.statuses,1);incapacitated(c,&b)||b.fatal()}).expect("bleeding out");
        g.demote_to_d(c,h.i,Plan::compile_from_f_day(c,h.i,None,0,&[act(h.shop,0,480,Action::Sleep),meal(h.shop,480)],None).unwrap()).unwrap();
        assert_eq!(g.actors()[h.i].alarm_time(),Some(falls));
        g.advance(c,falls-1,None).unwrap();
        assert!(g.actors()[h.i].routine().is_some());
        g.advance(c,falls,None).unwrap();
        assert_eq!((g.actors()[h.i].tier(),g.actors()[h.i].hardships()),((Tier::F,falls),&[][..]));
        assert_eq!((g.metrics.trigger_counts,g.metrics.routine_leg_failures),([0,0,0,1,0,0,0,0],0));
        g.verify_invariants(c).unwrap();
    }

    #[test]
    fn metabolic_tick_skips_d_tier_actors(){
        let (c,mut g)=opening(first());
        let h=homestead(c,&g);
        let id=h.id.clone();
        g.land(c,&id,c.geo.name(h.well).to_owned(),c.arrive(&id,c.geo.name(h.well),0).unwrap(),None);
        give(c,&mut g,(&id,None),"res_oats",20_000);
        give(c,&mut g,(&id,None),"res_salt",500);
        g.demote_to_d(c,h.i,Plan::compile_from_f_day(c,h.i,None,0,&[act(h.well,0,480,Action::Sleep),meal(h.well,480)],None).unwrap()).unwrap();
        let mut people=0;
        for day in 0..3{
            let start=g.minute;
            let row=serde_json::to_string(&g.actors()[h.i].body).unwrap();
            for part in 1..4{
                g.advance(c,start+part*c.day/4,None).unwrap();
                assert_eq!(serde_json::to_string(&g.actors()[h.i].body).unwrap(),row,"touched on day {day}");
                assert_eq!(g.actors()[h.i].settled,start);
                assert!(g.actors()[h.mate].settled>start);
            }
            assert_eq!(g.metabolic(c,h.i).unwrap(),serde_json::Value::Null);
            assert_eq!(serde_json::to_string(&g.actors()[h.i].body).unwrap(),row);
            g.advance(c,start+c.day-1,None).unwrap();
            people+=g.actors().ids().filter(|&i|{let a=&g.actors()[i];!a.lost&&!a.outside()&&i!=h.i}).count() as u64;
            g.advance(c,start+c.day,None).unwrap();
            assert_eq!(g.actors()[h.i].settled,start+c.day);
            assert_eq!((g.metrics.d_actor_days,g.metrics.f_actor_days),(day as u64+1,people));
        }
    }

    // 站在一处能吃能喝十来天，工料放在手边。
    fn provision(c:&County,g:&mut Game,h:&Home,site:Site,days:i128){
        g.land(c,&h.id,c.geo.name(site).to_owned(),c.arrive(&h.id,c.geo.name(site),0).unwrap(),None);
        carry_vessels(c,g,&h.id,&h.water.3,days*3500);
        fetch(c,g,&h.id,&h.water,days*3500);
        give(c,g,(&h.id,None),"res_oats",days*1500);
        give(c,g,(&h.id,None),"res_salt",days*30);
    }
    fn skills(g:&Game,i:Person)->String{serde_json::to_string(&g.actors()[i].body.skills).unwrap()}

    #[test]
    fn routine_day_craft_practice_matches_f_layer_skill_gain(){
        let (c,mut d)=opening(first());
        let h=homestead(c,&d);
        let (_,mut f)=opening(&h.id);
        let (input,per)=material(c,&h.recipe);
        for g in [&mut d,&mut f]{
            provision(c,g,&h,h.shop,11);
            give(c,g,(&h.id,None),&input,20*per);
        }
        // 逐分钟的一边由人下令：睡、做两批、渴了饿了就吃，全走调度器。第一天真做过的事编成例行的一边。
        let mut acts=vec![];
        let run=|g:&mut Game,acts:&mut Vec<(Site,Activity)>,action:Action,due:i64|{
            g.begin(c,&h.id,action,due).unwrap();
            if due<=c.day{acts.push((g.actors()[h.i].location(),g.actors()[h.i].activity().as_ref().unwrap().clone()));}
            g.advance(c,due,None).unwrap();
        };
        let feed=|g:&mut Game,acts:&mut Vec<(Site,Activity)>|{
            for k in 0..g.actors()[h.i].body.needs.len(){
                if !c.products.supply[&g.actors()[h.i].body.species][k].1.iter().any(|&u|u>0){continue;}
                let body=g.actors()[h.i].body_at(c,g.minute);
                if body.needs[k].feel.is_none_or(|n|body.needs[k].severity<n){continue;}
                let desk=Draft{g,who:vec![h.i],bodies:vec![body.clone()],used:BTreeMap::new()};
                let meal=fare(c,&desk,0,h.i,k,h.shop).into_iter().find_map(|(from,resource,have)|{
                    let (qty,_)=body.serving(k,&c.items[&resource],have,body.room(g.minute,&c.parameters.emptying))?;
                    Some(Action::Ingest{from,resource,qty})
                });
                if let Some(meal)=meal{let due=g.minute+10;run(g,acts,meal,due);}
            }
        };
        let fresh=skills(&f,h.i);
        let mut learned=vec![];
        for day in 0..10{
            let start=day*c.day;
            run(&mut f,&mut acts,Action::Sleep,start+400);
            feed(&mut f,&mut acts);
            f.advance(c,start+500,None).unwrap();
            let plan=f.craft_plan(c,&h.id,&h.recipe,2,f.minute,None).unwrap();
            run(&mut f,&mut acts,Action::Craft{recipe:h.recipe.clone(),batches:2,skill:plan.skill},start+500+plan.minutes);
            while f.minute<start+1200{feed(&mut f,&mut acts);let next=(f.minute/60+1)*60;f.advance(c,next,None).unwrap();}
            feed(&mut f,&mut acts);
            f.advance(c,start+c.day,None).unwrap();
            learned.push(skills(&f,h.i));
        }
        assert!(learned[0]!=fresh&&learned[9]!=learned[0]);
        d.demote_to_d(c,h.i,Plan::compile_from_f_day(c,h.i,None,0,&acts,None).unwrap()).unwrap();
        for (day,want) in learned.iter().enumerate(){
            night(c,&mut d);
            assert_eq!(skills(&d,h.i),*want,"day {day} {:?}",d.actors()[h.i].hardships());
        }
        assert!(d.actors()[h.i].routine().is_some());

        // 采收不长手艺，两边都一样。
        let (_,mut d)=opening(first());
        for g in [&mut d,&mut f]{
            let place=c.geo.name(h.well).to_owned();
            let at=c.arrive(&h.id,&place,g.minute).unwrap();
            g.land(c,&h.id,place,at,None);
        }
        give(c,&mut d,(&h.id,None),"res_oats",5_000);
        give(c,&mut d,(&h.id,None),"res_salt",500);
        let before=(skills(&f,h.i),skills(&d,h.i));
        // 拿不下的放在脚边，也算采到。
        let wood=|g:&Game|g.ledger().goods().into_iter().filter(|(o,_)|**o==h.id).flat_map(|(_,r)|r.iter()).filter(|(_,l)|l.resource==h.wood.3).map(|(_,l)|l.qty).sum::<i128>();
        let had=wood(&f);
        let leg=f.harvest(c,&h.id,&h.wood.0,&h.wood.1,&h.wood.2,60).unwrap();
        let due=f.minute+60;
        f.begin(c,&h.id,Action::Work{point:h.wood.0.clone(),stock:h.wood.1.clone(),method:h.wood.2.clone(),asked:leg.qty as i64},due).unwrap();
        f.advance(c,due,None).unwrap();
        let acts=[act(h.well,0,480,Action::Sleep),meal(h.well,480),draw(h.well,&h.wood,500,560)];
        d.demote_to_d(c,h.i,Plan::compile_from_f_day(c,h.i,None,0,&acts,None).unwrap()).unwrap();
        for _ in 0..3{night(c,&mut d);}
        assert!(wood(&f)>had&&wood(&d)>0,"{} {} {:?}",wood(&f),wood(&d),d.actors()[h.i].hardships());
        assert_eq!((skills(&f,h.i),skills(&d,h.i)),before);
    }

    // 卖家挂一件、买家当面照价买下，双方各记一笔成交。
    fn sell(c:&County,g:&mut Game,maker:&str,buyer:&str,good:&str,coin:&str,price:i64){
        let key=list(c,g,maker,good,coin,price);
        let mut s=Selection::default();
        s.targets.insert("offer".into(),key);
        g.trade(c,buyer,"offer.accept",&s).unwrap();
    }
    fn list(c:&County,g:&mut Game,maker:&str,good:&str,coin:&str,price:i64)->String{
        let lot=g.ledger().in_hand(maker).find(|(_,l)|l.resource==good).unwrap().0.clone();
        let mut s=Selection{lot:Some((maker.into(),lot)),..Selection::default()};
        s.targets.insert("want".into(),coin.into());
        s.numbers.extend([("qty".into(),1),("wantQty".into(),price),("minutes".into(),3*c.day)]);
        g.trade(c,maker,"offer.post",&s).unwrap();
        g.posted(g.actors().id(maker)).last().unwrap().id.clone()
    }

    #[test]
    fn standing_auth_pricing_reads_household_memory_only(){
        let coin=crate::samples::order()["coin"].as_str().unwrap().to_owned();
        let good="res_oats";
        let run=|rumour:bool|{
            let (c,mut g)=opening(first());
            let h=homestead(c,&g);
            let mate=g.actors().name(h.mate).to_owned();
            let buyer=g.actors().ids().find(|&j|j!=h.i&&j!=h.mate&&g.actors()[j].autonomous.is_some()&&c.clusters.of(g.actors()[j].location())==c.clusters.of(h.shop)).unwrap();
            let buyer=g.actors().name(buyer).to_owned();
            provision(c,&mut g,&h,h.shop,4);
            for id in [&mate,&buyer]{
                let place=c.geo.name(h.shop).to_owned();
                let at=c.arrive(id,&place,0).unwrap();
                g.land(c,id,place,at,None);
            }
            give(c,&mut g,(&mate,None),good,5);
            give(c,&mut g,(&buyer,None),&coin,100);
            let routine=||Plan::compile_from_f_day(c,h.i,Some(h.shop),0,&[act(h.shop,0,480,Action::Sleep),meal(h.shop,480)],Some(h.i)).unwrap()
                .authorize(vec![StandingAuth{kind:AuthKind::Sell,good:c.products.id[good],qty_limit:1,counter_good:Some(c.products.id[&coin]),obligation_id:None}],None);
            let asked=|g:&Game|g.posted(h.i).filter(|o|o.give==good&&o.want==coin).map(|o|(o.qty,o.want_qty)).collect::<Vec<_>>();
            sell(c,&mut g,&h.id,&buyer,good,&coin,40);
            g.demote_to_d(c,h.i,routine()).unwrap();
            // 集市行情大跌，当场还挂着便宜货，可是没有人把消息带给他。
            if rumour{sell(c,&mut g,&mate,&buyer,good,&coin,5);list(c,&mut g,&mate,good,&coin,5);}
            night(c,&mut g);
            let first=asked(&g);
            assert_eq!(g.metrics.standing_auth_execs,1);
            // 本人赴集亲手低价卖过一件，次日照新见闻定价。
            g.promote_to_f(c,h.i,Trigger::Directed).unwrap();
            sell(c,&mut g,&h.id,&buyer,good,&coin,10);
            g.demote_to_d(c,h.i,routine()).unwrap();
            night(c,&mut g);
            assert_eq!(g.metrics.standing_auth_execs,2);
            g.verify_invariants(c).unwrap();
            (first,asked(&g))
        };
        // 卖过的均价按隔了几天打折，向上取整：四十隔一天，再是五十分两件又隔一天。
        let want=(vec![(1,(40+1)/2)],vec![(1,(50+3)/4)]);
        assert_eq!(run(false),want);
        assert_eq!(run(true),want);
    }

    #[test]
    fn d_tier_plan_save_load_bitwise_roundtrip(){
        let (c,mut g)=opening(first());
        // 全员细算时，存档里没有一个新字段。
        for i in g.actors().ids(){
            let row=serde_json::to_value(&g.actors()[i]).unwrap();
            for key in ["tier","last_f_minute","plan","hardships"]{assert!(row.get(key).is_none(),"{key}");}
        }
        let h=homestead(c,&g);
        provision(c,&mut g,&h,h.shop,4);
        let (good,coin)=(c.products.id["res_oats"],c.products.id[crate::samples::order()["coin"].as_str().unwrap()]);
        let auth=|kind,good,counter_good,obligation_id|StandingAuth{kind,good,qty_limit:2,counter_good,obligation_id};
        let plan=Plan::compile_from_f_day(c,h.i,None,0,&[act(h.shop,0,480,Action::Sleep),meal(h.shop,480),walk(c,&h.id,h.shop,h.well,600,610),draw(h.well,&h.wood,610,670)],Some(h.mate)).unwrap()
            .authorize(vec![auth(AuthKind::Sell,good,Some(coin),None),auth(AuthKind::Discharge,good,None,Some("gone".into()))],
                Some(CrisisPlan{ration_fraction:UNIT/2,sell_assets:true,borrow_allowed:false,created_day:0}));
        g.cancel_wake(h.i);
        g.advance(c,7,None).unwrap();
        g.demote_to_d(c,h.i,plan.clone()).unwrap();
        for (k,kind) in [HardshipKind::Need(4),HardshipKind::Input,HardshipKind::Source,HardshipKind::Payment].into_iter().enumerate(){
            g.suffer(h.i,Hardship{day:0,kind,severity_band:k as u8,cause_site:h.well});
        }
        g.suffer(h.mate,Hardship{day:0,kind:HardshipKind::Payment,severity_band:0,cause_site:h.shop});
        g.verify_invariants(c).unwrap();
        let blocks=g.blocks(c).unwrap();
        let mut back=Game::from_blocks(c,&blocks).unwrap();
        back.restore_indexes(c).unwrap();
        back.verify_invariants(c).unwrap();
        assert_eq!(back.blocks(c).unwrap(),blocks);
        assert_eq!(back.actors()[h.i].routine(),Some(&plan));
        assert_eq!(back.actors()[h.i].tier(),(Tier::D,7));
        for i in [h.i,h.mate]{assert_eq!(back.actors()[i].hardships(),g.actors()[i].hardships());}
        assert_eq!(back.actors()[h.i].hardships().len(),4);
        // 读回来的一局接着过，与没存过的一局逐字节相同。
        for g in [&mut g,&mut back]{g.advance(c,c.day+60,None).unwrap();}
        assert!(g.actors()[h.i].settled>7);
        assert_eq!(back.blocks(c).unwrap(),g.blocks(c).unwrap());
    }

    // 全县真人真过的一天编成计划，凡编得出又得闲的都转入例行，再由真调度器推进一天。
    #[test]
    fn plans_from_real_days_run_in_the_real_county(){
        let (c,mut g)=opening(first());
        g.advance(c,3*c.day,None).unwrap();
        let start=g.minute;
        let mut acts=BTreeMap::<Person,Vec<(Site,Activity)>>::new();
        for now in start..start+c.day{
            for i in g.actors().ids(){
                let a=&g.actors()[i];
                if let Some(x)=a.activity().as_ref().filter(|x|x.started==now||now==start){acts.entry(i).or_default().push((a.location(),x.clone()));}
            }
            g.advance(c,now+1,None).unwrap();
        }
        let before=totals(c,&g);
        let mut routine=vec![];
        for (i,acts) in acts{
            let Some(plan)=Plan::compile_from_f_day(c,i,None,start,&acts,None) else{continue};
            if g.actors()[i].activity().is_none()&&g.demote_to_d(c,i,plan).is_ok(){routine.push(i);}
        }
        g.verify_invariants(c).unwrap();
        let now=g.minute;
        let booked:Vec<_>=routine.iter().map(|&i|g.actors()[i].alarm_time()).collect();
        g.advance(c,now+c.day,None).unwrap();
        g.verify_invariants(c).unwrap();
        assert_eq!(totals(c,&g),before);
        let (mut kept,mut woken,mut late)=(0,0,0);
        for (i,at) in routine.into_iter().zip(booked){
            let a=&g.actors()[i];
            if a.routine().is_some(){kept+=1;assert_eq!((at,a.settled),(None,now+c.day));}
            // 约好的一分不差，没约的是家底被醒着的家人先用了，零点才查出来。
            else{let t=a.tier().1;if at==Some(t){woken+=1;}else{late+=1;assert_eq!((at,t),(None,now+c.day),"{}",g.actors().name(i));}}
        }
        assert!(kept>0&&woken>2*late,"kept {kept} woken {woken} late {late} {:?}",g.metrics.trigger_counts);
        println!("ROUTINE kept {kept} woken {woken} late {late}");
    }
}
