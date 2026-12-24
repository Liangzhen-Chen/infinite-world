use crate::{body::Table, data::{County,Source},game::Actor};
use serde::{ser::SerializeMap,Serialize,Serializer};
use std::ops::{Index,IndexMut};
use std::{collections::HashMap,sync::Arc};

#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub struct Person(pub usize);
// 人物的稳定身份，就是人物 id。编号只在一份世界里有效，跨分片或跨档引用用它。
#[derive(Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub(crate) struct ActorKey(String);
impl ActorKey{
    pub(crate) fn of(id:&str)->Self{Self(id.to_owned())}
    pub(crate) fn names(&self,id:&str)->bool{self.0==id}
}
#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub struct Site(pub usize);
#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub struct Tap(pub usize);

#[derive(Default)]
pub struct Population{
    rows:Vec<Actor>,
    // 全引擎唯一的人名表。调度时整份借出，只加一次引用计数。
    names:Arc<Vec<String>>,
    // 反查表只按名取值。编号和所有遍历顺序仍取自排序后的 names。
    lookup:HashMap<String,Person>,
    recent:std::cell::Cell<Option<Person>>,
    // 读入的编号不是从零起逐一相连。
    misplaced:bool,
}
impl Population{
    pub fn ids(&self)->impl Iterator<Item=Person>+use<> {(0..self.rows.len()).map(Person)}
    pub fn is_empty(&self)->bool{self.rows.is_empty()}
    pub fn len(&self)->usize{self.rows.len()}
    pub fn names(&self)->&Arc<Vec<String>>{&self.names}
    pub fn contains(&self,id:&str)->bool{self.locate(id).is_some()}
    pub(crate) fn append(&mut self,name:String,row:Actor){
        assert!(self.lookup.insert(name.clone(),Person(self.rows.len())).is_none());
        Arc::make_mut(&mut self.names).push(name);
        self.rows.push(row);
    }
    // 同一人结算和开工会连续穿过菜单、账本与观察入口。索引只做名称到行号的映射，不缓存任何可变状态。
    fn locate(&self,name:&str)->Option<Person>{
        if let Some(i)=self.recent.get(){
            if self.names[i.0]==name{return Some(i);}
        }
        let i=*self.lookup.get(name)?;
        self.recent.set(Some(i));
        Some(i)
    }
    pub fn find(&self,id:&str)->Option<&Actor>{self.rows.get(self.locate(id)?.0)}
    pub fn get_mut(&mut self,id:&str)->Option<&mut Actor>{
        let p=self.locate(id)?;
        self.rows.get_mut(p.0)
    }
    pub fn id(&self,id:&str)->Person{self.locate(id).expect("unknown actor")}
    pub fn name(&self,id:Person)->&str{&self.names[id.0]}
}
impl Population{
    // 按存下的编号还原。编号有缺口、重复或重名时照样排好，由整盘核验报出。
    pub(crate) fn from_indexed(mut rows:Vec<(Person,String,Actor)>)->Self{
        rows.sort_by_key(|row|row.0);
        let slots=rows.iter().enumerate().all(|(i,row)|row.0.0==i);
        let (names,rows):(Vec<_>,Vec<_>)=rows.into_iter().map(|(_,name,actor)|(name,actor)).unzip();
        let lookup:HashMap<_,_>=names.iter().enumerate().map(|(i,n)|(n.clone(),Person(i))).collect();
        let misplaced=!slots||lookup.len()!=names.len();
        Self{names:Arc::new(names),rows,lookup,recent:Default::default(),misplaced}
    }
    pub(crate) fn misplaced(&self)->bool{self.misplaced}
}
impl Index<Person> for Population{
    type Output=Actor;
    fn index(&self,i:Person)->&Actor{&self.rows[i.0]}
}
impl IndexMut<Person> for Population{
    fn index_mut(&mut self,i:Person)->&mut Actor{&mut self.rows[i.0]}
}
impl Index<&str> for Population{
    type Output=Actor;
    fn index(&self,id:&str)->&Actor{&self[self.id(id)]}
}
impl Index<&String> for Population{
    type Output=Actor;
    fn index(&self,id:&String)->&Actor{&self[id.as_str()]}
}
// 查档与诊断用的 JSON 以姓名为键，编号另写在各人名下。
impl Serialize for Population{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        let mut rows=s.serialize_map(Some(self.rows.len()))?;
        for i in self.ids(){
            let mut row=serde_json::to_value(&self[i]).map_err(serde::ser::Error::custom)?;
            row[SLOT]=i.0.into();
            rows.serialize_entry(self.name(i),&row)?;
        }
        rows.end()
    }
}
const SLOT:&str="person_slot";

// 静态拓扑只编译一次。这里只保存取用点与商品类型，余量必须在观察现场时从账本取得。
#[derive(Default)]
pub struct Geography{
    pub names:Vec<String>,
    pub by_name:HashMap<String,Site>,
    pub adjacent:Vec<Vec<Site>>,
    pub nearby:Vec<Vec<Tap>>,
    pub direct:Vec<Vec<Tap>>,
    pub town:Vec<Option<Site>>,
    pub equipped:Vec<bool>,
    pub tools:Vec<Vec<String>>,
    pub chain:Vec<Vec<Site>>,
    pub sources:Vec<(Site,Source)>,
    // 存量单元 → 各存量在取用点表中首次出现的一行。多个取用点共用一份存量，只查不遍历。
    stocks:HashMap<String,Vec<(String,Tap)>>,
}

impl Geography{
    pub fn name(&self,site:Site)->&str{&self.names[site.0]}
    pub fn source(&self,id:Tap)->(&str,&Source){
        let (site,s)=&self.sources[id.0];
        (self.name(*site),s)
    }
    pub fn stock_source(&self,unit:&str,stock:&str)->Option<&Source>{
        self.stocks.get(unit)?.iter().find(|(k,_)|k==stock).map(|&(_,tap)|self.source(tap).1)
    }
    pub fn compile(c:&County)->Self{
        let names:Vec<_>=c.places.keys().cloned().collect();
        let by_name:HashMap<_,_>=names.iter().enumerate().map(|(i,n)|(n.clone(),Site(i))).collect();
        let mut direct=vec![vec![];names.len()];
        let mut sources=Vec::new();
        let mut stocks=HashMap::<String,Vec<(String,Tap)>>::new();
        for (place,rows) in &c.sources{
            let site=by_name[place];
            for row in rows{
                direct[site.0].push(Tap(sources.len()));
                let known=stocks.entry(row.unit.clone()).or_default();
                if known.iter().all(|(k,_)|*k!=row.stock){known.push((row.stock.clone(),Tap(sources.len())));}
                sources.push((site,row.clone()));
            }
        }
        let mut adjacent=vec![];
        let mut nearby=vec![];
        for (k,p) in &c.places{
            let mut access=vec![by_name[k]];
            if let Some(town)=p.town.as_ref().filter(|t|p.landmark||*t==k){
                access.extend(c.public[town].iter().filter_map(|n|by_name.get(n).copied()));
            }
            adjacent.push(access);
            nearby.push(p.points.iter().filter_map(|n|by_name.get(n)).flat_map(|site|direct[site.0].iter().copied()).collect());
        }
        let town=c.places.values().map(|p|p.town.as_ref().and_then(|k|by_name.get(k).copied())).collect();
        let equipped=c.places.values().map(|p|!p.tools.is_empty()).collect();
        let tools=c.places.values().map(|p|p.tools.clone()).collect();
        let chain=c.places.values().map(|p|p.chain.iter().filter_map(|k|by_name.get(k).copied()).collect()).collect();
        Self{names,by_name,adjacent,nearby,direct,sources,town,equipped,tools,chain,stocks}
    }
}
impl<'de> serde::Deserialize<'de> for Population{
    fn deserialize<D:serde::Deserializer<'de>>(input:D)->Result<Self,D::Error>{
        let people:Table<serde_json::Value>=serde::Deserialize::deserialize(input)?;
        let rows=people.into_iter().map(|(name,row)|{
            let slot=row[SLOT].as_u64().map_or(usize::MAX,|n|n as usize);
            Ok((Person(slot),name,serde_json::from_value(row)?))
        }).collect::<Result<_,serde_json::Error>>().map_err(serde::de::Error::custom)?;
        Ok(Self::from_indexed(rows))
    }
}


#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub struct Good(pub usize);

#[derive(Default)]
pub struct Products{
    pub plain:Vec<bool>,
    pub names:Vec<String>,
    pub id:HashMap<String,Good>,
    pub made:Vec<bool>,
    pub solid:Vec<bool>,
    pub fuel:Vec<bool>,
    pub tap_good:Vec<Good>,
    pub medium:Vec<bool>,
    pub mass:Vec<i64>,
    pub container:Vec<bool>,
    pub packing_input:Vec<bool>,
    pub fits:Vec<Vec<(Good,Option<i64>)>>,
    pub contents:Vec<bool>,
    // 原始补给量只由物种和物品决定。本人当刻储备仍参与每次定点除法。
    pub supply:Table<Vec<(String,Vec<i64>)>>,
    pub nourishing:Table<Vec<bool>>,
    pub vessel:Vec<bool>,
    pub physical:Table<Good>,
    pub item:Vec<String>,
}

impl Products{
    pub fn compile(c:&County)->Self{
        let names:Vec<_>=c.items.keys().cloned().collect();
        let id:HashMap<_,_>=names.iter().enumerate().map(|(k,n)|(n.clone(),Good(k))).collect();
        let mut vessel=vec![false;names.len()];
        let mut made=vessel.clone();
        let mut solid=vessel.clone();
        for out in c.recipes.values().flat_map(|r|&r.outputs){
            if let Some(g)=id.get(&out.resource){made[g.0]=true;}
        }
        for source in c.sources.values().flatten(){
            let Some(g)=id.get(&source.product) else{continue};
            vessel[g.0]|=source.vessel;
            solid[g.0]|=!source.vessel;
        }
        let fuel=names.iter().map(|name|c.usage.home.fuels.contains_key(name)).collect();
        let tap_good=c.geo.sources.iter().map(|(_,row)|id[&row.product]).collect();
        let item=c.items.values().map(|v|v.item.clone()).collect();
        let physical=names.iter().enumerate().map(|(k,n)|(c.items[n].item.clone(),Good(k))).collect();
        let medium=c.items.values().map(|it|it.medium).collect();
        let mass=c.items.values().map(|it|it.mass).collect();
        let container:Vec<_>=c.items.values().map(|it|!it.fits.is_empty()).collect();
        // 任何一种容器或它可能盛的货变动，都使所属户的装载分配失效。未知容量也保留。
        let mut contents=vec![false;names.len()];
        let fits=c.items.values().map(|it|it.fits.iter().filter_map(|(key,fit)|{
            let &g=id.get(key)?;
            let capacity=match fit{
                crate::data::Fit::Count(0)=>return None,
                crate::data::Fit::Count(n)=>Some(*n),
                crate::data::Fit::Missing(_)=>None,
            };
            contents[g.0]=true;
            Some((g,capacity))
        }).collect()).collect();
        let packing_input=container.iter().zip(&contents).map(|(a,b)|*a||*b).collect();
        let mut supply=Table::new();
        let mut nourishing=Table::new();
        let mut species_needs=Table::new();
        for b in c.residents.values().chain(c.visitors.values()).map(|r|&r.body)
            .chain(c.births.values().flat_map(|h|h.values()).flat_map(|b|b.values()).flat_map(|o|o.values().map(|t|&t.body))){
            species_needs.entry(b.species.clone()).or_insert_with(||b.needs.iter().map(|n|n.id.clone()).collect::<Vec<_>>());
        }
        for it in c.items.values(){
            for species in it.supply.keys(){
                if !species_needs.contains_key(species){
                    let keys=c.items.values().filter_map(|it|it.supply.get(species))
                        .flat_map(|row|row.keys().cloned()).collect::<std::collections::BTreeSet<_>>();
                    species_needs.insert(species.clone(),keys.into_iter().collect());
                }
            }
        }
        for (species,needs) in species_needs{
            nourishing.insert(species.clone(),c.items.values().map(|it|it.supply.get(&species).is_some_and(|row|row.values().any(|&q|q>0))).collect());
            let rows=needs.into_iter().map(|need|{
                let qty=c.items.values().map(|it|it.supply.get(&species).and_then(|row|row.get(&need)).copied().unwrap_or(0)).collect();
                (need,qty)
            }).collect();
            supply.insert(species,rows);
        }
        let plain=c.items.values().map(|it|it.trade&&it.fits.is_empty()).collect();
        Self{names,id,solid,fuel,tap_good,made,vessel,physical,item,medium,mass,container,packing_input,contents,fits,supply,nourishing,plain}
    }
    pub fn needs_vessel(&self,name:&str)->bool{
        self.id.get(name).is_some_and(|g|self.vessel[g.0])
    }
    pub fn name(&self,g:Good)->&str{&self.names[g.0]}
}
