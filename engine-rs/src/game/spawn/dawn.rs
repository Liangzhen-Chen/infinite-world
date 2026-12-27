//! 新局先交给普通调度器。入场前只持有候选世界，失败时不替换会话中的世界。
use super::*;
use serde::{Deserialize,Serialize};
use std::cmp::Reverse;

#[cfg(test)]
mod tests;

// 只在创建事务内存活，消费一次即失效。存档和已有席位不经过这一步。
pub(in crate::game) struct Dawn<'a>{
    game:Game,
    county:&'a County,
}

#[derive(Clone,Copy,PartialEq,Eq,Deserialize,Serialize)]
#[serde(rename_all="snake_case")]
enum Source{Default,Chosen}

#[derive(Deserialize,Serialize)]
#[serde(deny_unknown_fields)]
struct Arrival{
    at:i64,
    site:String,
    pos:Cell,
    source:Source,
    generation:u64,
    // 请求只记录开局真正应答的槽。默认的住处由当刻的街面另行决定。
    requested:Table<String>,
}

pub(in crate::game) fn lineages(c:&County)->Vec<(&str,&str)>{
    c.births.values().flat_map(|homes|homes.values()).flat_map(|species|species.iter())
        .flat_map(|(sp,origins)|origins.keys().map(move |origin|(sp.as_str(),origin.as_str())))
        .collect::<BTreeSet<_>>().into_iter().collect()
}

fn dawn_minute(c:&County)->Option<i64>{
    let hour=c.minutes_per_hour;
    hour.checked_mul(7).filter(|&t|t>0&&t<c.day&&c.day%hour==0&&(0..=t).contains(&c.at))
}

impl Game{
    // 小时长度由挂载的时间单位提供。G7 的 07:00 是首日绝对时刻，不是从当前再过七小时。
    pub(in crate::game) fn prepare_dawn(mut self,c:&County,minutes_per_hour:i64)->Result<Dawn<'_>,Refusal>{
        let at=dawn_minute(c).filter(|_|minutes_per_hour==c.minutes_per_hour).ok_or(UNKNOWN)?;
        if !self.actors.is_empty()||self.birth.is_some()||!self.seats.is_empty()||!self.ledger.is_pristine()
            ||self.minute!=c.at||!(0..=at).contains(&c.at)||self.panicked||self.halt.is_some(){
            return Err(DENIED);
        }
        self.install(c,Self::residents(c)?,Ledger::open(c)?,BTreeSet::new(),Value::Null)?;
        self.advance(c,at,None)?;
        if self.minute!=at||self.stopped||self.panicked||self.halt.is_some(){return Err("E-WIRE-REPLY");}
        Ok(Dawn{game:self,county:c})
    }
}

struct Street<'a>{
    choice:Table<String>,
    site:&'a str,
    pos:Cell,
    distance:u128,
    visible:usize,
    awake:usize,
}

impl Game{
    // 与逐格行走共用干地连通分量和建筑入口。只比较能走回所选住处的同镇街面，
    // 按到模板住宿格的曼哈顿距离择近，同距沿用地形落格的行、列顺序。
    fn landing<'a>(c:&County,site:&'a str,choices:&[Table<String>])->Option<Street<'a>>{
        let p=c.places.get(site)?;
        if p.structure.is_some(){return None;}
        let town=p.town.as_ref()?;
        let side=c.side();
        let cells=p.targets.iter().map(|(cell,_)|cell).filter(|&&Cell{w,x,y}|{
            !c.outdoors.footprints.contains_key(&[w,x,y])
                &&c.outdoors.regions.get(&[w,x.div_euclid(side),y.div_euclid(side)])==Some(&c.geo.by_name[site])
        });
        let (distance,_,_,_,choice,pos)=choices.iter().filter_map(|choice|{
            if choice.get("place")?!=town{return None;}
            let template=c.birth(choice)?;
            let home=choice.get("lodge")?;
            let goal=&template.spot;
            let dest=*c.geo.by_name.get(home)?;
            if c.places.get(home)?.town!=p.town||c.outdoors.footprints.get(&[goal.w,goal.x,goal.y])!=Some(&dest){return None;}
            let (distance,y,x,pos)=cells.clone().filter_map(|cell|{
                let Cell{w,x,y}=*cell;
                (w==goal.w&&c.outdoors.connected(side,w,[x,y],[goal.x,goal.y],None,Some(dest)))
                    .then(||(u128::from(x.abs_diff(goal.x))+u128::from(y.abs_diff(goal.y)),y,x,cell))
            }).min_by_key(|&(d,y,x,_)|(d,y,x))?;
            Some((distance,y,x,home,choice,pos))
        }).min_by_key(|&(d,y,x,home,..)|(d,y,x,home))?;
        Some(Street{choice:choice.clone(),site,pos:pos.clone(),distance,visible:0,awake:0})
    }

    fn street<'a>(&self,c:&County,site:&'a str,choices:&[Table<String>])->Option<Street<'a>>{
        let mut landing=Self::landing(c,site,choices)?;
        let template=c.birth(&landing.choice)?;
        for name in self.visible_people(&template.subject,site){
            let other=&self.actors[name];
            landing.visible+=1;
            if !other.away()&&other.able(c)&&!other.body_at(c,self.minute).fatal(){landing.awake+=1;}
        }
        Some(landing)
    }

    fn choices(c:&County,requested:&Table<String>)->Result<Table<Vec<Table<String>>>,Refusal>{
        if requested.len()!=2{return Err("E-ACT-SLOT");}
        let mut choices:Table<Vec<Table<String>>>=Table::new();
        for (town,homes) in &c.births{
            let mut choice=requested.clone();
            choice.insert("place".into(),town.clone());
            for home in homes.keys(){
                choice.insert("lodge".into(),home.clone());
                if c.birth(&choice).is_some(){choices.entry(town.clone()).or_default().push(choice.clone());}
            }
        }
        if choices.is_empty(){return Err("E-ACT-SLOT");}
        Ok(choices)
    }

    fn chosen<'a>(c:&'a County,requested:&Table<String>)->Result<Street<'a>,Refusal>{
        if requested.len()!=4||c.birth(requested).is_none(){return Err("E-ACT-SLOT");}
        c.places.keys().filter_map(|site|Self::landing(c,site,std::slice::from_ref(requested)))
            .min_by_key(|s|(s.distance,s.site,s.pos.y,s.pos.x)).ok_or("E-GRID-LAND-UNKNOWN")
    }

    fn arrival<'a>(&self,c:&'a County,requested:&Table<String>)->Result<Street<'a>,Refusal>{
        if requested.contains_key("lodge")||requested.contains_key("place"){
            let chosen=Self::chosen(c,requested)?;
            return self.street(c,chosen.site,std::slice::from_ref(requested)).ok_or("E-GRID-LAND-UNKNOWN");
        }
        let choices=Self::choices(c,requested)?;
        let streets=c.places.iter().filter_map(|(site,p)|{
            self.street(c,site,choices.get(p.town.as_ref()?)?)
        });
        Self::busiest(streets)
    }

    fn busiest<'a>(streets:impl Iterator<Item=Street<'a>>)->Result<Street<'a>,Refusal>{
        streets.min_by_key(|s|(Reverse(s.awake),s.site)).ok_or("E-GRID-LAND-UNKNOWN")
    }
}

impl Arrival{
    fn document(&self,template:&crate::data::Template)->Value{
        let mut created=template.created.clone();
        created[&template.subject]["props"]["pos"]=json!(self.pos);
        created[&template.subject]["arrival"]=json!(self);
        created
    }
}

pub(crate) fn valid_birth(c:&County,choice:&Table<String>,created:&Value,now:i64)->bool{
    let Some(t)=c.birth(choice).filter(|_|choice.len()==4) else{return false;};
    let Ok(arrival)=serde_json::from_value::<Arrival>(created[&t.subject]["arrival"].clone()) else{return false;};
    if Some(arrival.at)!=dawn_minute(c)||now<arrival.at||arrival.generation>=(1u64<<53)
        ||*created!=arrival.document(t){return false;}
    let expected=match arrival.source{
        Source::Chosen=>Game::chosen(c,&arrival.requested).ok(),
        Source::Default=>{
            let Some(town)=c.places.get(&arrival.site).and_then(|p|p.town.as_ref()) else{return false;};
            let Ok(choices)=Game::choices(c,&arrival.requested) else{return false;};
            let Some(homes)=choices.get(town) else{return false;};
            Game::landing(c,&arrival.site,homes)
        }
    };
    expected.is_some_and(|p|p.choice==*choice&&p.site==arrival.site&&p.pos==arrival.pos)
}

pub(crate) fn generation(created:&Value,id:&str)->Option<u64>{
    created[id]["arrival"]["generation"].as_u64()
}

impl Dawn<'_>{
    pub(in crate::game) fn enter(self,selected:&Selection,generation:u64)->Result<(Game,bool),Refusal>{
        let c=self.county;
        let Street{choice,site,pos,visible,awake,..}=self.game.arrival(c,&selected.targets)?;
        let mut game=self.game;
        let template=c.birth(&choice).ok_or("E-ACT-SLOT")?;
        let subject=&template.subject;
        let body=template.body.starting_body();
        if !body.holdings.iter().any(|h|h["kind"]==c.parameters.seat&&h["subject"]==*subject)
            ||game.actors.contains(subject){return Err(DENIED);}
        let home=&choice["lodge"];
        let mut actor=Actor::blank(c,body,site,pos.clone(),Some(home.clone()))?;
        actor.learn_names(c,&c.public[&choice["place"]]);
        actor.learn_names(c,[home]);
        actor.learn_place(c,c.geo.by_name[site]);
        let source=if selected.targets.contains_key("lodge"){Source::Chosen}else{Source::Default};
        let arrival=Arrival{at:game.minute,site:site.into(),pos,source,generation,requested:selected.targets.clone()};
        let created=arrival.document(template);
        game.birth=Some(choice);
        game.ledger.admit_template(c,template)?;
        game.instantiate(c,ActorSpec{id:subject.clone(),actor})?;
        game.meet(c,subject);
        game.seats.insert(subject.clone());
        game.created=created.into();
        game.observe(c,subject,true);
        let actor=game.actors.get_mut(subject).ok_or(UNKNOWN)?;
        if let Some(o)=actor.observations.iter_mut().find(|o|o.site==actor.location){o.opening=o.sequence;}
        if awake==0{
            eprintln!("DAWN {}",json!({"minute":game.minute,"place":site,"visible":visible,"awake":0}));
        }
        Ok((game,awake==0))
    }
}
