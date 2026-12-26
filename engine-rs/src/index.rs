use crate::{body::Table, data::{County,Source},game::Actor,ledger::Refusal,shard::{Seat,ShardActors,ShardId,ShardMap,Shards,CROSS_CLUSTER_VIOLATION}};
use serde::{ser::SerializeMap,Serialize,Serializer};
use std::ops::{Index,IndexMut};
use std::{collections::HashMap,hash::{BuildHasherDefault,Hasher},sync::Arc};

// 按名查找专用的散列。键全是本世界自己的名字，碰撞只会让查找变慢，不会改结果。
// 表只按名取值，要遍历的地方一律先排序，所以换散列不影响任何次序。
#[derive(Copy,Clone,Default)]
pub struct NameHasher(u64);
impl NameHasher{
    fn mix(&mut self,word:u64){
        let n=u128::from(self.0^word^0x9e37_79b9_7f4a_7c15)*0xd6e8_feb8_6659_fd93;
        self.0=n as u64^(n>>64) as u64;
    }
}
impl Hasher for NameHasher{
    fn write(&mut self,bytes:&[u8]){
        let mut words=bytes.chunks_exact(8);
        for word in &mut words{self.mix(u64::from_le_bytes(word.try_into().unwrap()));}
        let rest=words.remainder();
        if rest.is_empty(){return;}
        let mut tail=[0;8];
        tail[..rest.len()].copy_from_slice(rest);
        self.mix(u64::from_le_bytes(tail)^(rest.len() as u64)<<56);
    }
    // 字符串以一个定值字节收尾，长短已由上面的余数分开。
    fn write_u8(&mut self,n:u8){self.0=self.0.rotate_left(5)^u64::from(n);}
    fn finish(&self)->u64{self.0}
}
pub type NameMap<K,V>=HashMap<K,V,BuildHasherDefault<NameHasher>>;

// 静态名册。内容按名字升序，读入后不再增删名字，所以取一行只查一次散列表。
pub struct Roster<T>{
    rows:Vec<(String,T)>,
    lookup:NameMap<String,usize>,
}
impl<T> Default for Roster<T>{
    fn default()->Self{Table::new().into()}
}
impl<T> From<Table<T>> for Roster<T>{
    fn from(rows:Table<T>)->Self{
        let rows:Vec<_>=rows.into_iter().collect();
        let lookup=rows.iter().enumerate().map(|(i,(name,_))|(name.clone(),i)).collect();
        Self{rows,lookup}
    }
}
impl<T> Roster<T>{
    pub fn get_key_value(&self,name:&str)->Option<(&String,&T)>{
        self.lookup.get(name).map(|&i|{let (name,row)=&self.rows[i];(name,row)})
    }
    pub fn get(&self,name:&str)->Option<&T>{self.lookup.get(name).map(|&i|&self.rows[i].1)}
    pub fn get_mut(&mut self,name:&str)->Option<&mut T>{self.lookup.get(name).map(|&i|&mut self.rows[i].1)}
    // 编号按名字升序发出的行，直接按编号取。
    pub(crate) fn at(&self,i:usize)->&T{&self.rows[i].1}
    pub fn contains_key(&self,name:&str)->bool{self.lookup.contains_key(name)}
    pub fn iter(&self)->RosterIter<'_,T>{self.rows.iter().map(|(name,row)|(name,row))}
    pub fn keys(&self)->impl DoubleEndedIterator<Item=&String>+ExactSizeIterator+Clone{self.rows.iter().map(|(name,_)|name)}
    pub fn values(&self)->impl DoubleEndedIterator<Item=&T>+ExactSizeIterator+Clone{self.rows.iter().map(|(_,row)|row)}
    pub fn values_mut(&mut self)->impl DoubleEndedIterator<Item=&mut T>{self.rows.iter_mut().map(|(_,row)|row)}
}
type RosterIter<'a,T>=std::iter::Map<std::slice::Iter<'a,(String,T)>,fn(&'a (String,T))->(&'a String,&'a T)>;
impl<'a,T> IntoIterator for &'a Roster<T>{
    type Item=(&'a String,&'a T);
    type IntoIter=RosterIter<'a,T>;
    fn into_iter(self)->Self::IntoIter{self.iter()}
}
impl<'a,T> IntoIterator for &'a mut Roster<T>{
    type Item=(&'a String,&'a mut T);
    type IntoIter=std::iter::Map<std::slice::IterMut<'a,(String,T)>,fn(&'a mut (String,T))->(&'a String,&'a mut T)>;
    fn into_iter(self)->Self::IntoIter{self.rows.iter_mut().map(|(name,row)|(name,row))}
}
impl<T,Q:AsRef<str>+?Sized> Index<&Q> for Roster<T>{
    type Output=T;
    fn index(&self,name:&Q)->&T{self.get(name.as_ref()).expect("no entry found for key")}
}
impl<'de,T:serde::Deserialize<'de>> serde::Deserialize<'de> for Roster<T>{
    fn deserialize<D:serde::Deserializer<'de>>(input:D)->Result<Self,D::Error>{Table::deserialize(input).map(Self::from)}
}

#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Hash,Serialize,Debug,serde::Deserialize)]
pub struct Person(pub usize);
// 人物的稳定身份，就是人物 id。编号只在一份世界里有效，跨分片或跨档引用用它。
#[derive(Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub(crate) struct ActorKey(String);
impl ActorKey{
    pub(crate) fn of(id:&str)->Self{Self(id.to_owned())}
    pub(crate) fn names(&self,id:&str)->bool{self.0==id}
}
#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Hash,Serialize,Debug,serde::Deserialize)]
pub struct Site(pub usize);
#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Serialize,Debug,serde::Deserialize)]
pub struct Tap(pub usize);

#[derive(Default)]
struct PopulationIndex{
    // 反查表只按名取值。编号和所有遍历顺序仍取自排序后的 names。
    lookup:NameMap<String,Person>,
    // 读入的编号不是从零起逐一相连。
    misplaced:bool,
}
#[derive(Default)]
pub struct Population{
    // 全引擎唯一的人名表。调度时整份借出，只加一次引用计数。各外壳也共用这一份与反查表，外壳在外时不许加人。
    names:Arc<Vec<String>>,
    index:Arc<PopulationIndex>,
    // 各人本体所在的片与行。外壳共用原表，壳内有人跨片时先换成自己的一份再改，查人始终只看这里。
    // 表尾按倍数预留空位，加人不必每次整表复制。
    seats:Arc<[Seat]>,
    // 人物本体按所在地点归片。外壳里只有自己那几片。
    shards:Shards<ShardActors>,
    // 外壳里的跨片落位，依次为谁、从哪片、到哪片。归还时据此改原表。
    local_shard_moves:Vec<(Person,ShardId,ShardId)>,
    shell:bool,
    // 开启后，片内也只许动用当前簇所辖地点上的人与物。
    strict_isolation:bool,
    // 只读户籍表，按人物编号排。各外壳共看，只在全员在手的分钟屏障上更新，看不见的人一律以它为准。
    register:Arc<[Residence]>,
    // 外壳出借期间，它自己那份空的人名表与反查表收在这里，归还时换回，不必每分钟新建。
    idle:Option<(Arc<Vec<String>>,Arc<PopulationIndex>)>,
    // 户籍有变、表上还没更新的人。
    moved_house:Vec<Person>,
}
// 一人眼下属于哪些户，是否已故。
#[derive(Clone)]
struct Residence{houses:Vec<String>,lost:bool}
impl Residence{
    fn of(a:&Actor)->Self{Self{houses:a.body.household.clone(),lost:a.lost}}
}
// 还没有人的空位。哪一片都对不上，误取即拒。
const NOWHERE:Seat=Seat{shard:ShardId(u32::MAX),row:0};
impl Population{
    pub(crate) fn open(map:ShardMap)->Self{Self{shards:Shards::open(map),..Self::default()}}
    pub fn ids(&self)->impl Iterator<Item=Person>+use<> {(0..self.len()).map(Person)}
    pub fn is_empty(&self)->bool{self.names.is_empty()}
    pub fn len(&self)->usize{self.names.len()}
    pub fn names(&self)->&Arc<Vec<String>>{&self.names}
    pub fn contains(&self,id:&str)->bool{self.locate(id).is_some()}
    pub(crate) fn append(&mut self,name:String,row:Actor){
        let index=Arc::get_mut(&mut self.index).expect("person added while a shell is out");
        let (i,shard)=(Person(self.names.len()),self.shards.map().at(row.location()));
        assert!(index.lookup.insert(name.clone(),i).is_none());
        Arc::make_mut(&mut self.names).push(name);
        let row=self.shards.at_mut(shard).push(i,row);
        if self.seats.len()==i.0{self.seats=self.seats.iter().copied().chain(std::iter::repeat_n(NOWHERE,i.0.max(8))).collect();}
        Arc::make_mut(&mut self.seats)[i.0]=Seat{shard,row};
    }
    fn locate(&self,name:&str)->Option<Person>{self.index.lookup.get(name).copied()}
    #[track_caller]
    pub fn find(&self,id:&str)->Option<&Actor>{Some(&self[self.locate(id)?])}
    #[track_caller]
    pub fn get_mut(&mut self,id:&str)->Option<&mut Actor>{let i=self.locate(id)?;Some(&mut self[i])}
    pub fn id(&self,id:&str)->Person{self.locate(id).expect("unknown actor")}
    pub fn name(&self,id:Person)->&str{&self.names[id.0]}
}
// 归片、移交与越界核验。
impl Population{
    pub(crate) fn shard_of(&self,i:Person)->ShardId{self.seats[i.0].shard}
    // 一片里的人，按人物编号升序，与本体在片内的先后无关。
    pub(crate) fn in_shard(&self,s:ShardId)->Vec<(Person,&Actor)>{
        let shard=self.shards.at(s);
        let mut rows:Vec<_>=shard.people().iter().enumerate().map(|(row,&i)|(i,shard.at(row as u32))).collect();
        rows.sort_unstable_by_key(|r|r.0);
        rows
    }
    // 在手且在当前簇的人。不在的必在别处，由调用方按看不见处理，不算越界。
    #[inline]
    pub(crate) fn nearby(&self,i:Person)->Option<&Actor>{
        let seat=self.seats[i.0];
        self.shards.get(seat.shard).map(|shard|shard.at(seat.row)).filter(|a|!self.shards.is_confined()||self.shards.covers(a.location()))
    }
    // 在手且在当前簇的人，按编号升序。
    pub(crate) fn aboard(&self)->impl Iterator<Item=Person>+use<>{
        let mut all:Vec<_>=if self.shards.is_part(){self.shards.iter().flat_map(ShardActors::people).copied().collect()}else{self.ids().collect()};
        if self.shards.is_confined(){all.retain(|&i|self.nearby(i).is_some());}
        if self.shards.is_part(){all.sort_unstable();}
        all.into_iter()
    }
    #[inline]
    pub(crate) fn try_actor(&self,i:Person)->Result<&Actor,Refusal>{
        self.nearby(i).ok_or_else(||denied(self.name(i)))
    }
    #[inline]
    pub(crate) fn try_actor_mut(&mut self,i:Person)->Result<&mut Actor,Refusal>{
        if self.shards.is_confined(){self.try_actor(i)?;}
        let seat=self.seats[i.0];
        if let Some(shard)=self.shards.get_mut(seat.shard){return Ok(shard.at_mut(seat.row));}
        Err(denied(&self.names[i.0]))
    }
    // 已离开原地、尚未落脚。本体在在途槽，地点仍记原处。
    pub(crate) fn is_afloat(&self,i:Person)->bool{self.shard_of(i)==self.shards.map().transit()}
    // 人跨片落位的唯一入口。先认准去处，再搬人。
    pub(crate) fn move_actor_shard(&mut self,i:Person,from:ShardId,to:ShardId){
        if from==to{return;}
        assert!(self.shards.get(to).is_some(),"{CROSS_CLUSTER_VIOLATION} {to:?}");
        let seats=Arc::make_mut(&mut self.seats);
        let left=seats[i.0];
        assert_eq!(left.shard,from,"person shard");
        let (actor,shifted)=self.shards.at_mut(from).remove(left.row);
        if let Some(other)=shifted{seats[other.0]=left;}
        seats[i.0]=Seat{shard:to,row:self.shards.at_mut(to).push(i,actor)};
        if self.shell{self.local_shard_moves.push((i,from,to));}
    }
    // 读入的人先都在一片，拿到划分后各归其位。
    pub(crate) fn settle(&mut self,map:ShardMap){
        let old=std::mem::replace(&mut self.shards,Shards::open(map));
        let seats=Arc::make_mut(&mut self.seats);
        for (i,actor) in old.drain().flat_map(ShardActors::drain){
            let shard=self.shards.map().at(actor.location());
            seats[i.0]=Seat{shard,row:self.shards.at_mut(shard).push(i,actor)};
        }
    }
    // 户籍或生死有变。还没有外壳看过户籍表时不必记。
    pub(crate) fn note_house(&mut self,i:Person){if !self.register.is_empty(){self.moved_house.push(i);}}
    fn update_register(&mut self){
        let known=self.register.len();
        if known==self.len()&&self.moved_house.is_empty(){return;}
        let mut rows=std::mem::take(&mut self.register);
        // 新来的人也可能在头一道屏障之前就变了户籍或去世，先添行再改。
        if known<self.len(){rows=rows.iter().cloned().chain((known..self.len()).map(|i|Residence::of(&self[Person(i)]))).collect();}
        let all=Arc::make_mut(&mut rows);
        for i in std::mem::take(&mut self.moved_house){all[i.0]=Residence::of(&self[i]);}
        self.register=rows;
    }
    // 两人是否同户。看得见的读本人，看不见的读户籍表。
    pub(crate) fn share_house(&self,a:Person,b:Person)->bool{
        let houses=|i:Person|self.nearby(i).map_or_else(||self.register[i.0].houses.as_slice(),|a|a.body.household.as_slice());
        houses(a).iter().any(|h|houses(b).contains(h))
    }
    pub(crate) fn is_lost(&self,i:Person)->bool{self.nearby(i).map_or_else(||self.register[i.0].lost,|a|a.lost)}

    // 外壳里的空表，一个人也没有。
    pub(crate) fn berth(&self)->Self{Self{shards:Shards::hollow(self.shards.map().clone()),shell:true,..Self::default()}}
    // 把几片的人装进备好的空表。表在一次推进里反复用，每分钟不必新建。
    pub(crate) fn dispatch(&mut self,out:&mut Self,shards:&[ShardId],strict:bool){
        // 头一只外壳借走之前全员还在手，此刻即分钟屏障。
        if self.all_home(){self.update_register();}
        self.shards.lend(&mut out.shards,shards);
        out.idle=Some((std::mem::replace(&mut out.names,self.names.clone()),std::mem::replace(&mut out.index,self.index.clone())));
        (out.seats,out.register,out.strict_isolation)=(self.seats.clone(),self.register.clone(),strict);
    }
    // 收回几片的人，表留空待用。共看的各表随即松手，两分钟之间原主照样可以加人、改表。只有换过人的片需要重新登记行号。
    pub(crate) fn recover(&mut self,shell:&mut Self){
        (shell.names,shell.index)=shell.idle.take().expect("shell is out");
        (shell.seats,shell.register)=Default::default();
        self.shards.reclaim(&mut shell.shards);
        self.moved_house.append(&mut shell.moved_house);
        if shell.local_shard_moves.is_empty(){return;}
        let seats=Arc::make_mut(&mut self.seats);
        for shard in shell.local_shard_moves.drain(..).flat_map(|m|[m.1,m.2]).collect::<std::collections::BTreeSet<_>>(){
            for (row,i) in self.shards.at(shard).people().iter().enumerate(){seats[i.0]=Seat{shard,row:row as u32};}
        }
    }
    pub(crate) fn all_home(&self)->bool{self.shards.all_home()}
    pub(crate) fn is_strict(&self)->bool{self.strict_isolation}
    pub(crate) fn confine(&mut self,sites:Option<Arc<[bool]>>){self.shards.confine(sites);}
    #[cfg(test)]
    pub(crate) fn lend(&mut self,shards:&[ShardId],strict:bool)->Self{
        let mut out=self.berth();
        self.dispatch(&mut out,shards,strict);
        out
    }
    #[cfg(test)]
    pub(crate) fn reclaim(&mut self,mut shell:Self,shards:&[ShardId]){
        assert!(shell.shards.held().eq(shards.iter().copied()));
        self.recover(&mut shell);
    }
    #[cfg(test)]
    pub(crate) fn moves(&self)->&[(Person,ShardId,ShardId)]{&self.local_shard_moves}
}
#[cold]
#[inline(never)]
fn denied(name:&str)->Refusal{
    debug_assert!(false,"{CROSS_CLUSTER_VIOLATION} {name}");
    CROSS_CLUSTER_VIOLATION
}
#[cold]
#[inline(never)]
#[track_caller]
fn foreign(why:Refusal,i:Person)->!{panic!("{why} {i:?}")}
// 已经认定的一个人。编号与名字一起传，后面取本人记录不再按名反查。只由人员表发出。
#[derive(Copy,Clone)]
pub struct Who<'a>{i:Person,name:&'a str}
impl<'a> Who<'a>{
    // 由已借出的人名表取，不占用人员表。
    pub(crate) fn of(names:&'a [String],i:Person)->Self{Self{i,name:&names[i.0]}}
    pub(crate) fn i(self)->Person{self.i}
    pub(crate) fn name(self)->&'a str{self.name}
}
impl std::fmt::Display for Who<'_>{
    fn fmt(&self,f:&mut std::fmt::Formatter<'_>)->std::fmt::Result{f.write_str(self.name)}
}
impl Serialize for Who<'_>{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.serialize_str(self.name)}
}
impl std::ops::Deref for Who<'_>{
    type Target=str;
    fn deref(&self)->&str{self.name}
}
// 指明一个人的凭据。只有名字时查一次散列表，已经认定的人直接沿用。
pub trait Whom:Copy{
    fn seek<'a>(self,people:&Population)->Option<Who<'a>> where Self:'a;
    fn whom<'a>(self,people:&Population)->Who<'a> where Self:'a{self.seek(people).expect("unknown actor")}
}
impl Whom for Who<'_>{
    fn seek<'a>(self,_:&Population)->Option<Who<'a>> where Self:'a{Some(self)}
}
impl Whom for &str{
    fn seek<'a>(self,people:&Population)->Option<Who<'a>> where Self:'a{people.locate(self).map(|i|Who{i,name:self})}
}
impl Whom for &String{
    fn seek<'a>(self,people:&Population)->Option<Who<'a>> where Self:'a{self.as_str().seek(people)}
}
impl Whom for &&str{
    fn seek<'a>(self,people:&Population)->Option<Who<'a>> where Self:'a{(*self).seek(people)}
}
impl Whom for &&String{
    fn seek<'a>(self,people:&Population)->Option<Who<'a>> where Self:'a{self.as_str().seek(people)}
}
impl Population{
    // 按存下的编号还原。编号有缺口、重复或重名时照样排好，由整盘核验报出。
    pub(crate) fn from_indexed(mut rows:Vec<(Person,String,Actor)>)->Self{
        rows.sort_by_key(|row|row.0);
        let slots=rows.iter().enumerate().all(|(i,row)|row.0.0==i);
        let (names,actors):(Vec<_>,Vec<_>)=rows.into_iter().map(|(_,name,actor)|(name,actor)).unzip();
        let lookup:NameMap<_,_>=names.iter().enumerate().map(|(i,n)|(n.clone(),Person(i))).collect();
        let misplaced=!slots||lookup.len()!=names.len();
        let mut out=Self{names:Arc::new(names),index:Arc::new(PopulationIndex{lookup,misplaced}),..Self::default()};
        let shard=ShardId(0);
        let seats=actors.into_iter().enumerate().map(|(i,a)|Seat{shard,row:out.shards.at_mut(shard).push(Person(i),a)}).collect();
        out.seats=seats;
        out
    }
    // 编号错乱，或有人不在所在地点的那一片，或名册与本体对不上。
    pub(crate) fn misplaced(&self)->bool{
        self.index.misplaced||self.shards.iter().map(ShardActors::len).sum::<usize>()!=self.len()||
            self.shards.iter().enumerate().any(|(k,s)|s.people().iter().enumerate().any(|(row,&i)|{
                let here=Seat{shard:ShardId(k as u32),row:row as u32};
                self.seats[i.0]!=here||!self.is_afloat(i)&&self.shards.map().at(s.at(here.row).location())!=here.shard
            }))
    }
}
// 分片线程共读人员表。混入单线程缓存时，这里编不过。
const _:fn()=||{fn assert_sync<T:Sync>(){} assert_sync::<Population>();};
impl Index<Person> for Population{
    type Output=Actor;
    #[inline]
    #[track_caller]
    fn index(&self,i:Person)->&Actor{match self.try_actor(i){Ok(a)=>a,Err(why)=>foreign(why,i)}}
}
impl IndexMut<Person> for Population{
    #[inline]
    #[track_caller]
    fn index_mut(&mut self,i:Person)->&mut Actor{match self.try_actor_mut(i){Ok(a)=>a,Err(why)=>foreign(why,i)}}
}
impl Index<Who<'_>> for Population{
    type Output=Actor;
    #[inline]
    #[track_caller]
    fn index(&self,who:Who<'_>)->&Actor{&self[who.i]}
}
impl IndexMut<Who<'_>> for Population{
    #[inline]
    #[track_caller]
    fn index_mut(&mut self,who:Who<'_>)->&mut Actor{&mut self[who.i]}
}
impl Index<&str> for Population{
    type Output=Actor;
    #[track_caller]
    fn index(&self,id:&str)->&Actor{&self[self.id(id)]}
}
impl Index<&String> for Population{
    type Output=Actor;
    #[track_caller]
    fn index(&self,id:&String)->&Actor{&self[id.as_str()]}
}
// 查档与诊断用的 JSON 以姓名为键，编号另写在各人名下。
impl Serialize for Population{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        let mut rows=s.serialize_map(Some(self.len()))?;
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
    pub by_name:NameMap<String,Site>,
    pub adjacent:Vec<Vec<Site>>,
    pub nearby:Vec<Vec<Tap>>,
    pub direct:Vec<Vec<Tap>>,
    pub town:Vec<Option<Site>>,
    pub town_storable_taps:Vec<Vec<Tap>>,
    pub public_facility:Vec<bool>,
    pub equipped:Vec<bool>,
    // 各地供跨镇路线进出的落脚格。
    pub gates:Vec<Option<crate::data::Cell>>,
    pub tools:Vec<Vec<String>>,
    pub chain:Vec<Vec<Site>>,
    pub sources:Vec<(Site,Source)>,
    // 存量单元 → 各存量在取用点表中首次出现的一行。多个取用点共用一份存量，只查不遍历。
    stocks:NameMap<String,Vec<(String,Tap)>>,
}

impl Geography{
    pub fn name(&self,site:Site)->&str{&self.names[site.0]}
    pub fn source(&self,id:Tap)->(&str,&Source){
        let (site,s)=&self.sources[id.0];
        (self.name(*site),s)
    }
    // 在某地伸手可及或亲见的各份存量。
    pub(crate) fn reach(&self,site:Site)->impl Iterator<Item=&Source>{
        self.nearby[site.0].iter().chain(&self.direct[site.0]).map(|&tap|self.source(tap).1)
    }
    pub fn stock_source(&self,unit:&str,stock:&str)->Option<&Source>{
        self.stocks.get(unit)?.iter().find(|(k,_)|k==stock).map(|&(_,tap)|self.source(tap).1)
    }
    pub fn compile(c:&County)->Self{
        let names:Vec<_>=c.places.keys().cloned().collect();
        let by_name:NameMap<_,_>=names.iter().enumerate().map(|(i,n)|(n.clone(),Site(i))).collect();
        let mut direct=vec![vec![];names.len()];
        let mut sources=Vec::new();
        let mut stocks=NameMap::<String,Vec<(String,Tap)>>::default();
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
        let town:Vec<_>=c.places.values().map(|p|p.town.as_ref().and_then(|k|by_name.get(k).copied())).collect();
        let mut town_storable_taps=vec![vec![];names.len()];
        let mut public_facility=vec![false;names.len()];
        // 地点升序、同地点沿 direct 原序，与 familiar 的有序遍历相同。
        for (i,taps) in direct.iter().enumerate(){
            let Some(t)=town[i] else{continue};
            for &tap in taps{
                let row=&sources[tap.0].1;
                if !row.vessel&&c.items.get(&row.product).is_some_and(|it|it.trade){
                    town_storable_taps[t.0].push(tap);
                }
                public_facility[i]|=row.facility&&adjacent[t.0][1..].contains(&Site(i));
            }
        }
        let equipped=c.places.values().map(|p|!p.tools.is_empty()).collect();
        let gates=c.places.values().map(|p|p.anchor.clone()).collect();
        let tools=c.places.values().map(|p|p.tools.clone()).collect();
        let chain=c.places.values().map(|p|p.chain.iter().filter_map(|k|by_name.get(k).copied()).collect()).collect();
        Self{names,by_name,adjacent,nearby,direct,sources,town,town_storable_taps,public_facility,equipped,gates,tools,chain,stocks}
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
    pub id:NameMap<String,Good>,
    pub made:Vec<bool>,
    pub solid:Vec<bool>,
    pub storable:Vec<bool>,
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
    pub physical:Roster<Good>,
    pub item:Vec<String>,
    // 配方按名字升序，各取所需手艺在手艺名单中的位置。
    pub(crate) skills:usize,
    pub(crate) recipe_skill:Vec<usize>,
}

impl Products{
    pub fn compile(c:&County)->Self{
        let names:Vec<_>=c.items.keys().cloned().collect();
        let id:NameMap<_,_>=names.iter().enumerate().map(|(k,n)|(n.clone(),Good(k))).collect();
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
        let storable=names.iter().enumerate().map(|(i,name)|solid[i]&&c.items[name].trade).collect();
        let fuel=names.iter().map(|name|c.usage.home.fuels.contains_key(name)).collect();
        let tap_good=c.geo.sources.iter().map(|(_,row)|id[&row.product]).collect();
        let item=c.items.values().map(|v|v.item.clone()).collect();
        let physical=names.iter().enumerate().map(|(k,n)|(c.items[n].item.clone(),Good(k))).collect::<Table<_>>().into();
        let mut skills=Vec::new();
        let recipe_skill=c.recipes.values().map(|r|skills.iter().position(|name|*name==&r.skill).unwrap_or_else(||{
            skills.push(&r.skill);
            skills.len()-1
        })).collect();
        let skills=skills.len();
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
        Self{names,id,solid,storable,fuel,tap_good,made,vessel,physical,item,medium,mass,container,packing_input,contents,fits,supply,nourishing,plain,skills,recipe_skill}
    }
    pub fn needs_vessel(&self,name:&str)->bool{
        self.id.get(name).is_some_and(|g|self.vessel[g.0])
    }
    pub fn name(&self,g:Good)->&str{&self.names[g.0]}
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::day0::Day0;
    use std::{path::Path,ptr::eq};

    // 热路径按编号取行，不再按名查。编号若与名字错位，会悄悄取到别的货、别处的路口或别门手艺。
    #[test]
    fn a_numbered_row_is_the_row_of_that_name(){
        let c=County::take(&mut Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()).unwrap();
        for (name,item) in &c.items{
            assert!(eq(c.items.at(c.products.id[name].0),item)&&eq(&c.items[name],item),"{name}");
        }
        let cell=|at:&Option<crate::data::Cell>|serde_json::to_value(at).unwrap();
        for (name,place) in &c.places{assert_eq!(cell(&c.geo.gates[c.geo.by_name[name].0]),cell(&place.anchor),"{name}");}
        let crafts:Vec<_>=c.recipes.values().zip(&c.products.recipe_skill).collect();
        assert_eq!(crafts.len(),c.recipes.iter().count());
        for (a,i) in &crafts{
            assert!(**i<c.products.skills);
            for (b,k) in &crafts{assert_eq!(a.skill==b.skill,i==k,"{} {}",a.skill,b.skill);}
        }
        let mut world=crate::game::Game::new(&c);
        world.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        for name in c.residents.keys(){
            let who=name.whom(world.actors());
            assert_eq!((who.name(),world.actors().name(who.i())),(name.as_str(),name.as_str()));
        }
        assert!("nobody".seek(world.actors()).is_none());
    }
}
