//! 逻辑分片。一片由若干地点组成，片内状态由各门面按片号分槽持有，同一份东西只在一片。
//! 眼下仍由单线程推进，怎么划分都不改变结算与存档。
use crate::{body::Table,data::County,game::{regrowth::Progress,Actor},index::{Good,NameMap,Person,Site},ledger::Refusal};
use std::{collections::{BTreeMap,BTreeSet},iter::Peekable,sync::Arc};

#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Hash,Debug)]
pub(crate) struct ShardId(pub u32);
pub(crate) mod shell;

// 动用了不归自己管的人、片或全县目录。
pub(crate) const CROSS_CLUSTER_VIOLATION:&str="CROSS_CLUSTER_VIOLATION";
// 人物本体在哪片的第几行。
#[derive(Copy,Clone,PartialEq,Debug)]
pub(crate) struct Seat{pub shard:ShardId,pub row:u32}
// 一片里的人，本体紧挨着存放，按行号直取。行号由 Population 登记，行的先后没有意义。
#[derive(Default)]
pub(crate) struct ShardActors{rows:Vec<Actor>,people:Vec<Person>}
impl ShardActors{
    pub(crate) fn len(&self)->usize{self.people.len()}
    pub(crate) fn people(&self)->&[Person]{&self.people}
    #[inline]
    pub(crate) fn at(&self,row:u32)->&Actor{&self.rows[row as usize]}
    #[inline]
    pub(crate) fn at_mut(&mut self,row:u32)->&mut Actor{&mut self.rows[row as usize]}
    pub(crate) fn push(&mut self,i:Person,actor:Actor)->u32{
        self.rows.push(actor);
        self.people.push(i);
        self.people.len() as u32-1
    }
    // 末行补进空出的行。返回取走的人，以及因此换了行的人。
    pub(crate) fn remove(&mut self,row:u32)->(Actor,Option<Person>){
        let actor=self.rows.swap_remove(row as usize);
        self.people.swap_remove(row as usize);
        (actor,self.people.get(row as usize).copied())
    }
    pub(crate) fn drain(self)->impl Iterator<Item=(Person,Actor)>{self.people.into_iter().zip(self.rows)}
}

// 在途的人眼下不在任何地点。随身货的归属记作此处，落在各容器末尾的在途槽。
pub(crate) const AFLOAT:Site=Site(usize::MAX);

// 地点怎样分片。开局编译一次，各门面共用一份。空表只有一片，装下一切。
#[derive(Clone,Default)]
pub(crate) struct ShardMap(Arc<Partition>);
#[derive(Default)]
struct Partition{
    site_to_shard:Vec<ShardId>,
    shard_sites:Vec<Vec<Site>>,
    shard_names:Vec<String>,
    site_names:Vec<String>,
    // 地名，以及县外货仓与聚落户头这些不是地点的户名所挂靠的地点。只查不遍历。
    sites:NameMap<String,Site>,
    anchors:NameMap<String,Site>,
    // 有存量却没有自己地点的水源，随头一处够得着它的地点归片。
    springs:NameMap<String,Site>,
}
impl ShardMap{
    // 分片表写明时照表装载。没有表就同镇归一片，不属于任何镇的地点各自成片。片号按片名升序。
    pub(crate) fn compile(c:&County,table:Option<&serde_json::Value>,anchors:Vec<(String,String)>)->Result<Self,String>{
        let groups=match table{
            Some(doc)=>{
                let mut groups=Table::new();
                for row in doc["rows"].as_array().ok_or("shard rows")?{
                    let name=row["key"].as_str().ok_or("shard name")?;
                    let sites:Vec<String>=serde_json::from_value(row["value"].clone()).map_err(|e|e.to_string())?;
                    if groups.insert(name.to_owned(),sites).is_some(){return Err(format!("duplicate shard {name}"));}
                }
                groups
            }
            None=>{
                let mut groups=Table::<Vec<String>>::new();
                for (name,p) in &c.places{groups.entry(p.town.as_ref().unwrap_or(name).clone()).or_default().push(name.clone());}
                groups
            }
        };
        let mut springs=NameMap::default();
        for site in (0..c.geo.names.len()).map(Site){
            for unit in c.geo.reach(site).map(|s|&s.unit).filter(|&unit|!c.geo.by_name.contains_key(unit)){springs.entry(unit.clone()).or_insert(site);}
        }
        Self::build(&c.geo.names,groups,anchors,springs)
    }
    fn build(names:&[String],groups:Table<Vec<String>>,anchors:Vec<(String,String)>,springs:NameMap<String,Site>)->Result<Self,String>{
        let sites:NameMap<_,_>=names.iter().enumerate().map(|(i,n)|(n.clone(),Site(i))).collect();
        let mut owner=vec![None;names.len()];
        let (mut shard_sites,mut shard_names)=(vec![],vec![]);
        for (k,(shard,places)) in groups.into_iter().enumerate(){
            if places.is_empty(){return Err(format!("empty shard {shard}"));}
            let mut here=Vec::with_capacity(places.len());
            for place in &places{
                let &site=sites.get(place).ok_or_else(||format!("unknown shard place {place}"))?;
                if owner[site.0].replace(ShardId(k as u32)).is_some(){return Err(format!("overlapping shard place {place}"));}
                here.push(site);
            }
            here.sort_unstable();
            shard_sites.push(here);
            shard_names.push(shard);
        }
        let site_to_shard=owner.into_iter().enumerate()
            .map(|(i,s)|s.ok_or_else(||format!("place without shard {}",names[i]))).collect::<Result<_,_>>()?;
        let anchors=anchors.into_iter().map(|(name,place)|{
            let &site=sites.get(&place).ok_or_else(||format!("unknown anchor {name}"))?;
            Ok((name,site))
        }).collect::<Result<_,String>>()?;
        Ok(Self(Arc::new(Partition{site_to_shard,shard_sites,shard_names,site_names:names.to_vec(),sites,anchors,springs})))
    }
    pub(crate) fn len(&self)->usize{self.0.shard_names.len().max(1)}
    // 一片所辖的地点，供按片推进时取用。
    pub(crate) fn sites_in(&self,s:ShardId)->&[Site]{&self.0.shard_sites[s.0 as usize]}
    pub(crate) fn same(&self,other:&Self)->bool{Arc::ptr_eq(&self.0,&other.0)}
    // 在途槽的槽号，紧接在各片之后。它不是一片，不进执行分量，也从不借给局部外壳。
    pub(crate) fn transit(&self)->ShardId{ShardId(self.len() as u32)}
    // 编号或地名坏了归到首片，由整盘核验报出。
    pub(crate) fn at(&self,site:Site)->ShardId{
        self.0.site_to_shard.get(site.0).copied().unwrap_or_else(||if site==AFLOAT{self.transit()}else{ShardId(0)})
    }
    pub(crate) fn site(&self,name:&str)->Option<Site>{self.0.sites.get(name).copied()}
    // 地点或存量单元落在哪处。
    pub(crate) fn spot(&self,name:&str)->Option<Site>{self.site(name).or_else(||self.0.springs.get(name).copied())}
    pub(crate) fn of(&self,name:&str)->ShardId{self.spot(name).map_or(ShardId(0),|site|self.at(site))}
    pub(crate) fn name(&self,site:Site)->&String{&self.0.site_names[site.0]}
    pub(crate) fn anchor(&self,name:&str)->Option<Site>{self.0.anchors.get(name).copied()}
}

// 换一种划分的唯一入口。各地点随机分到 k 片，每片至少一处，结果总能通过装载核验。
#[cfg(test)]
pub(crate) fn legal_shard_partitions(c:&County,k:u32,seed:u64)->ShardMap{
    use std::hash::{Hash,Hasher};
    let names=&c.geo.names;
    let k=(k as usize).clamp(1,names.len());
    let mut order:Vec<_>=names.iter().map(|name|{
        let mut hash=crate::index::NameHasher::default();
        (seed,name).hash(&mut hash);
        (hash.finish(),name)
    }).collect();
    order.sort_unstable();
    let mut groups=vec![vec![];k];
    for (i,(hash,name)) in order.into_iter().enumerate(){
        groups[if i<k{i}else{(hash>>32) as usize%k}].push(name.clone());
    }
    let groups=groups.into_iter().map(|places|(places.iter().min().unwrap().clone(),places)).collect();
    let anchors=c.shard_map.0.anchors.iter().map(|(name,site)|(name.clone(),names[site.0].clone())).collect();
    ShardMap::build(names,groups,anchors,c.shard_map.0.springs.clone()).expect("legal partition")
}

// 把正式划分的各片并成 k 片，片界只合不拆。
#[cfg(test)]
pub(crate) fn merged_shard_partition(c:&County,k:usize)->ShardMap{
    let names=&c.geo.names;
    let mut groups=Table::<Vec<String>>::new();
    for (i,name) in names.iter().enumerate(){groups.entry(format!("merged_{}",c.shard_map.at(Site(i)).0 as usize%k)).or_default().push(name.clone());}
    let anchors=c.shard_map.0.anchors.iter().map(|(name,site)|(name.clone(),names[site.0].clone())).collect();
    ShardMap::build(names,groups,anchors,c.shard_map.0.springs.clone()).expect("legal partition")
}

// 门面内的分片槽，各片的唯一属主，末尾另有一个在途槽。借走期间槽位为空，此时读写该片即是错误。
pub(crate) struct Shards<T>{
    map:ShardMap,
    slots:Vec<Option<T>>,
    // 外壳里的一份，只装借来的几片。逐片遍历跳过空槽，点名要不在手的片即是越界。
    part:bool,
    // 严格隔离时，手里的片也只许动用当前簇的地点。
    scope:Option<Arc<[bool]>>,
}
impl<T:Default> Default for Shards<T>{
    fn default()->Self{Self::open(ShardMap::default())}
}
impl<T:Default> Shards<T>{
    pub(crate) fn open(map:ShardMap)->Self{
        let slots=(0..=map.len()).map(|_|Some(T::default())).collect();
        Self{map,slots,part:false,scope:None}
    }
}
impl<T> Shards<T>{
    pub(crate) fn map(&self)->&ShardMap{&self.map}
    #[inline]
    pub(crate) fn at(&self,s:ShardId)->&T{
        match &self.slots[s.0 as usize]{Some(shard)=>shard,None=>absent(self.part,s)}
    }
    #[inline]
    pub(crate) fn at_mut(&mut self,s:ShardId)->&mut T{self.with_map(s).1}
    pub(crate) fn iter(&self)->impl Iterator<Item=&T>{
        self.slots.iter().filter_map(|s|{assert!(self.part||s.is_some(),"shard on loan");s.as_ref()})
    }
    pub(crate) fn iter_mut(&mut self)->impl Iterator<Item=&mut T>{
        let part=self.part;
        self.slots.iter_mut().filter_map(move |s|{assert!(part||s.is_some(),"shard on loan");s.as_mut()})
    }
    pub(crate) fn drain(self)->impl Iterator<Item=T>{self.slots.into_iter().map(|s|s.expect("shard on loan"))}
    #[inline]
    pub(crate) fn with_map(&mut self,s:ShardId)->(&ShardMap,&mut T){
        match &mut self.slots[s.0 as usize]{Some(shard)=>(&self.map,shard),None=>absent(self.part,s)}
    }
    // 借走或不存在的片返回空，由调用方拒绝。
    pub(crate) fn get(&self,s:ShardId)->Option<&T>{self.slots.get(s.0 as usize)?.as_ref()}
    pub(crate) fn get_mut(&mut self,s:ShardId)->Option<&mut T>{self.slots.get_mut(s.0 as usize)?.as_mut()}
    pub(crate) fn all_home(&self)->bool{!self.part&&self.slots.iter().all(Option::is_some)}
    pub(crate) fn is_part(&self)->bool{self.part}
    // 在手的片号，升序。
    pub(crate) fn held(&self)->impl Iterator<Item=ShardId>+use<'_,T>{
        self.slots.iter().enumerate().filter(|r|r.1.is_some()).map(|(k,_)|ShardId(k as u32))
    }
    // 整片取走与放回，供按片推进时移交所有权。
    pub(crate) fn take(&mut self,s:ShardId)->T{self.slots[s.0 as usize].take().expect("shard on loan")}
    pub(crate) fn restore(&mut self,s:ShardId,shard:T){
        assert!(self.slots[s.0 as usize].replace(shard).is_none(),"shard already home");
    }
    // 外壳里的空容器，一片也没有。
    pub(crate) fn hollow(map:ShardMap)->Self{Self{slots:(0..=map.len()).map(|_|None).collect(),map,part:true,scope:None}}
    // 把指定几片装进外壳的容器，其余槽位空着。容器收回后留着再用，每分钟不必新建。
    pub(crate) fn lend(&mut self,out:&mut Self,shards:&[ShardId]){
        if !out.part||!out.map.same(&self.map){*out=Self::hollow(self.map.clone());}
        for &s in shards{out.restore(s,self.take(s));}
    }
    pub(crate) fn reclaim(&mut self,out:&mut Self){
        for (k,shard) in out.slots.iter_mut().enumerate(){
            if let Some(shard)=shard.take(){self.restore(ShardId(k as u32),shard);}
        }
        out.scope=None;
    }
    pub(crate) fn confine(&mut self,sites:Option<Arc<[bool]>>){self.scope=sites;}
    pub(crate) fn is_confined(&self)->bool{self.scope.is_some()}
    // 地点在当前簇以内。片在不在手另看槽位。
    pub(crate) fn covers(&self,site:Site)->bool{self.scope.as_ref().is_none_or(|sites|sites.get(site.0).is_some_and(|&inside|inside))}
    // 写入前逐处核对。没有对应地点的归首片，与 of 同口径。
    pub(crate) fn admit(&self,site:Option<Site>)->Result<(),Refusal>{
        let s=site.map_or(ShardId(0),|site|self.map.at(site));
        let ok=self.get(s).is_some()&&site.is_none_or(|site|self.covers(site));
        debug_assert!(ok,"{CROSS_CLUSTER_VIOLATION} {site:?}");
        if ok{Ok(())}else{Err(CROSS_CLUSTER_VIOLATION)}
    }
    // 按地点取片。簇外的地点与不在手的片一样，读了就停下。
    pub(crate) fn here(&self,place:&str)->&T{
        let site=self.map.spot(place);
        assert!(site.is_none_or(|site|self.covers(site)),"{CROSS_CLUSTER_VIOLATION} {place}");
        self.at(site.map_or(ShardId(0),|site|self.map.at(site)))
    }
}
#[cold]
#[inline(never)]
fn absent(part:bool,s:ShardId)->!{panic!("{} {s:?}",if part{CROSS_CLUSTER_VIOLATION}else{"shard on loan"})}

// 借出期间共看的底本。原主把可写的一份收在这里，外壳的改动各自另记，全部松手后原主取回再补入。
pub(crate) struct Loan<T>(Option<Arc<T>>);
impl<T> Default for Loan<T>{fn default()->Self{Self(None)}}
impl<T> Loan<T>{
    #[inline]
    pub(crate) fn get(&self)->Option<&T>{self.0.as_deref()}
    pub(crate) fn lend(&mut self,own:impl FnOnce()->T)->Self{
        Self(Some(self.0.get_or_insert_with(||Arc::new(own())).clone()))
    }
    pub(crate) fn drop_copy(&mut self){self.0=None;}
    pub(crate) fn recall(&mut self)->Option<T>{
        Some(Arc::try_unwrap(self.0.take()?).unwrap_or_else(|_|panic!("directory on loan")))
    }
}

// 一户或一人的行分别落在哪几片，各有几行。按片号升序，绝大多数只有一片，首片就地存放，取用不必再跳一次。
#[derive(Clone,Default,PartialEq)]
pub(crate) struct Spread{first:Option<(ShardId,usize)>,rest:Vec<(ShardId,usize)>}
impl Spread{
    pub(crate) const EMPTY:Self=Self{first:None,rest:vec![]};
    pub(crate) fn raise(&mut self,s:ShardId){
        match &mut self.first{
            Some(first) if first.0==s=>first.1+=1,
            Some(first) if first.0<s=>match self.rest.binary_search_by_key(&s,|r|r.0){
                Ok(i)=>self.rest[i].1+=1,
                Err(i)=>self.rest.insert(i,(s,1)),
            },
            first=>if let Some(old)=first.replace((s,1)){self.rest.insert(0,old);},
        }
    }
    pub(crate) fn lower(&mut self,s:ShardId){
        if let Some(first)=self.first.as_mut().filter(|r|r.0==s){
            first.1-=1;
            if first.1==0{self.first=if self.rest.is_empty(){None}else{Some(self.rest.remove(0))};}
        }else if let Ok(i)=self.rest.binary_search_by_key(&s,|r|r.0){
            self.rest[i].1-=1;
            if self.rest[i].1==0{self.rest.remove(i);}
        }
    }
    pub(crate) fn has(&self,s:ShardId)->bool{self.iter().any(|x|x==s)}
    pub(crate) fn is_empty(&self)->bool{self.first.is_none()}
    pub(crate) fn split(&self)->(Option<ShardId>,&[(ShardId,usize)]){(self.first.map(|r|r.0),&self.rest)}
    pub(crate) fn iter(&self)->impl Iterator<Item=ShardId>+use<'_>{self.first.iter().chain(&self.rest).map(|r|r.0)}
}

// 各片有序行归并成一个有序序列。只有一片时直接借用，不排队。
pub(crate) trait Keyed{fn key(&self)->&str;}
impl Keyed for &String{fn key(&self)->&str{self}}
impl<V> Keyed for (&String,V){fn key(&self)->&str{self.0}}
pub(crate) enum Merged<I:Iterator>{One(I),Many(Vec<Peekable<I>>)}
impl<I:Iterator> Merged<I>{
    pub(crate) fn of(mut parts:impl Iterator<Item=I>)->Self{
        let Some(first)=parts.next() else{return Self::Many(vec![])};
        let Some(second)=parts.next() else{return Self::One(first)};
        Self::Many([first,second].into_iter().chain(parts).map(Iterator::peekable).collect())
    }
}
impl<I:Iterator> Iterator for Merged<I> where I::Item:Keyed{
    type Item=I::Item;
    #[inline]
    fn next(&mut self)->Option<I::Item>{
        match self{
            Self::One(rows)=>rows.next(),
            Self::Many(parts)=>least(parts),
        }
    }
    fn size_hint(&self)->(usize,Option<usize>){
        match self{Self::One(rows)=>rows.size_hint(),Self::Many(_)=>(0,None)}
    }
}
// 归并单独成函数，免得拖累只有一片的常路。
#[inline(never)]
fn least<I:Iterator>(parts:&mut [Peekable<I>])->Option<I::Item> where I::Item:Keyed{
    let mut best:Option<(usize,&str)>=None;
    for (i,rows) in parts.iter_mut().enumerate(){
        let Some(row)=rows.peek() else{continue};
        if best.is_none_or(|(_,key)|row.key()<key){best=Some((i,row.key()));}
    }
    let i=best?.0;
    parts[i].next()
}

// 片内各地点的修订号，随写入递增，不进存档。供按地点失效的只读投影使用。
#[derive(Default)]
pub(crate) struct SiteRevisions{
    site_rev:Vec<u64>,
    offer_book_rev:Vec<u64>,
    offer_pair_revs:BTreeMap<(Site,Good,Good),u64>,
    obligation_rev:Vec<u64>,
    reserve_revs:Vec<u64>,
}
impl SiteRevisions{
    fn bump(rows:&mut Vec<u64>,site:Option<Site>){
        let Some(Site(i))=site else{return};
        if rows.len()<=i{rows.resize(i+1,0);}
        rows[i]+=1;
    }
    pub(crate) fn goods_revision(&self,site:Site)->u64{self.site_rev.get(site.0).copied().unwrap_or(0)}
    pub(crate) fn goods(&mut self,site:Option<Site>){Self::bump(&mut self.site_rev,site);}
    pub(crate) fn reserve(&mut self,site:Option<Site>){
        Self::bump(&mut self.site_rev,site);
        Self::bump(&mut self.reserve_revs,site);
    }
    // 还价没有公开货对，只动这一处的簿子。
    pub(crate) fn offer(&mut self,site:Option<Site>,pair:Option<(Good,Good)>){
        Self::bump(&mut self.site_rev,site);
        Self::bump(&mut self.offer_book_rev,site);
        if let (Some(site),Some((give,want)))=(site,pair){*self.offer_pair_revs.entry((site,give,want)).or_default()+=1;}
    }
    pub(crate) fn obligation(&mut self,site:Option<Site>){
        Self::bump(&mut self.site_rev,site);
        Self::bump(&mut self.obligation_rev,site);
    }
    #[cfg(test)]
    fn total(&self)->[u64;5]{
        [self.site_rev.iter().sum(),self.offer_book_rev.iter().sum(),self.offer_pair_revs.values().sum(),
         self.obligation_rev.iter().sum(),self.reserve_revs.iter().sum()]
    }
}

// 批次、挂单、约定与跨簇消息的唯一发号处，各地自编，号里带地点。一地四本号，依次如上。
#[cfg_attr(test,derive(Clone))]
pub(crate) struct IdAuthority{
    // 全县的一本。没列出的地点尚未发过号，局部的一本则无权替它发。
    whole:bool,
    // 全县的一本，按地点编号排。借出的地点为空。
    sites:Vec<Option<Issued>>,
    // 局部的一本，只列归自己发号的地点，按编号升序。
    slice:Vec<(Site,Issued)>,
}
pub(crate) type Issued=[u64;4];
const LOT:usize=0;
const OFFER:usize=1;
const OBLIGATION:usize=2;
const MSG:usize=3;
impl Default for IdAuthority{
    fn default()->Self{Self{whole:true,sites:vec![],slice:vec![]}}
}
impl IdAuthority{
    // 按读入的各地计数续编。同一地点出现两次即是坏档。
    pub(crate) fn resume(rows:impl IntoIterator<Item=(Site,Issued)>)->Option<Self>{
        let mut out=Self::default();
        let mut seen=BTreeSet::new();
        for (site,row) in rows{
            if !seen.insert(site){return None;}
            *out.slot(site)=Some(row);
        }
        Some(out)
    }
    // 发过号的地点，按编号升序。借出期间账不全，不许读。
    pub(crate) fn rows(&self)->impl Iterator<Item=(Site,Issued)>+use<'_>{
        assert!(self.whole,"partial numbers");
        self.sites.iter().enumerate().map(|(i,row)|(Site(i),row.expect("numbers on loan"))).filter(|(_,row)|*row!=Issued::default())
    }
    // 诊断用 JSON 把批次号随账本写，其余三本另写一处，挂单与立约因此不改动账本。读回时先批次后其余。
    pub(crate) fn lots(&self)->Vec<(Site,u64)>{self.rows().map(|(site,row)|(site,row[LOT])).filter(|r|r.1>0).collect()}
    pub(crate) fn deals(&self)->Vec<(Site,[u64;3])>{self.rows().map(|(site,row)|(site,[row[OFFER],row[OBLIGATION],row[MSG]])).filter(|r|r.1!=[0;3]).collect()}
    pub(crate) fn resume_lots(rows:Vec<(Site,u64)>)->Option<Self>{Self::resume(rows.into_iter().map(|(site,n)|(site,[n,0,0,0])))}
    pub(crate) fn resume_deals(&mut self,rows:Vec<(Site,[u64;3])>)->Option<()>{
        for (site,[offer,obligation,msg]) in rows{
            let row=self.slot(site).as_mut()?;
            if row[OFFER..]!=[0;3]{return None;}
            *row=[row[LOT],offer,obligation,msg];
        }
        Some(())
    }
    // 全县那本里的一格。
    fn slot(&mut self,site:Site)->&mut Option<Issued>{
        if self.sites.len()<=site.0{self.sites.resize(site.0+1,Some(Issued::default()));}
        &mut self.sites[site.0]
    }
    fn get(&self,site:Site)->Option<Issued>{
        if self.whole{return self.sites.get(site.0).copied().unwrap_or(Some(Issued::default()));}
        self.slice.binary_search_by_key(&site,|r|r.0).ok().map(|i|self.slice[i].1)
    }
    fn get_mut(&mut self,site:Site)->Option<&mut Issued>{
        if self.whole{return self.slot(site).as_mut();}
        self.slice.binary_search_by_key(&site,|r|r.0).ok().map(|i|&mut self.slice[i].1)
    }

    // 借出一批地点的发号权与归还。互不相交的几批可以同时借出，同一地点不能借两次。
    pub(crate) fn take_local_slice(&mut self,owned:&[Site])->Self{
        let mut slice:Vec<_>=owned.iter().map(|&site|(site,self.slot(site).take().expect("numbers on loan"))).collect();
        slice.sort_unstable_by_key(|r|r.0);
        Self{whole:false,sites:vec![],slice}
    }
    pub(crate) fn merge_local_slice(&mut self,local:Self){
        assert!(!local.whole,"not a local slice");
        for (site,row) in local.slice{assert!(self.slot(site).replace(row).is_none(),"numbers already home");}
    }
    pub(crate) fn all_home(&self)->bool{self.whole&&self.sites.iter().all(Option::is_some)}
    pub(crate) fn is_fresh(&self)->bool{self.all_home()&&self.rows().next().is_none()}

    // 下一个将发的号，只看不取。无权代发的地点为空。
    fn peek(&self,site:Site,book:usize)->Option<u64>{self.get(site)?[book].checked_add(1)}
    pub(crate) fn peek_offer(&self,site:Site)->Option<u64>{self.peek(site,OFFER)}
    pub(crate) fn peek_obligation(&self,site:Site)->Option<u64>{self.peek(site,OBLIGATION)}
    fn draw(&mut self,site:Site,book:usize)->Option<u64>{
        let next=self.peek(site,book)?;
        self.get_mut(site)?[book]=next;
        Some(next)
    }
    pub(crate) fn offer(&mut self,site:Site)->Option<u64>{self.draw(site,OFFER)}
    pub(crate) fn obligation(&mut self,site:Site)->Option<u64>{self.draw(site,OBLIGATION)}
    pub(crate) fn msg(&mut self,site:Site)->Option<u64>{self.draw(site,MSG)}
    // 一笔过账先在草稿上取批次号，整笔成立才入册，被拒时不耗号。
    pub(crate) fn draft_lot(&self,site:Site,draft:&mut LotDraft)->Option<u64>{
        if let Some((_,last))=draft.0.iter_mut().find(|r|r.0==site){*last=last.checked_add(1)?;return Some(*last);}
        let next=self.peek(site,LOT)?;
        draft.0.push((site,next));
        Some(next)
    }
    pub(crate) fn settle_lots(&mut self,draft:LotDraft){
        for (site,last) in draft.0{self.get_mut(site).expect("numbers on loan")[LOT]=last;}
    }

    fn site(&self,site:Site,book:usize)->u64{self.get(site).expect("numbers on loan")[book]}
    pub(crate) fn site_ledger_next(&self,site:Site)->u64{self.site(site,LOT)}
    pub(crate) fn site_offer_seq(&self,site:Site)->u64{self.site(site,OFFER)}
    pub(crate) fn site_obligation_next(&self,site:Site)->u64{self.site(site,OBLIGATION)}
    pub(crate) fn site_msg_seq(&self,site:Site)->u64{self.site(site,MSG)}
    fn total(&self,book:usize)->u64{self.rows().map(|(_,row)|row[book]).fold(0,u64::saturating_add)}
    pub(crate) fn total_offer_seq(&self)->u64{self.total(OFFER)}
    pub(crate) fn total_obligation_next(&self)->u64{self.total(OBLIGATION)}
}
// 号的唯一写法与读法。各类只差前缀，不同地点的同一序号因此不会重。
pub(crate) fn numbered(kind:&str,site:Site,n:u64)->String{format!("{kind}_{}_{n}",site.0)}
pub(crate) fn number_of(kind:&str,text:&str)->Option<(Site,u64)>{
    let (site,n)=text.strip_prefix(kind)?.strip_prefix('_')?.split_once('_')?;
    let (site,n)=(Site(site.parse().ok()?),n.parse().ok()?);
    (numbered(kind,site,n)==text).then_some((site,n))
}
// 本笔过账取过号的地点与各自的末号。
#[derive(Default)]
pub(crate) struct LotDraft(Vec<(Site,u64)>);

// 一片的日程、在场名单、地块进度和做工者。货物、挂单与约定各由自己的门面持有，不在这里另留一份。
#[derive(Default)]
pub(crate) struct ShardState{
    due:BTreeMap<i64,Vec<Person>>,
    // 正往别的簇走的人，按该出件的时刻排，即到点前一分钟。
    departures:BTreeSet<(i64,Person)>,
    // 日程里最早的时刻，没有日程即空。
    soonest:Option<i64>,
    // 腾空的名单留着，下个时刻接着用，省去反复申请。
    spare:Vec<Vec<Person>>,
    occupants:BTreeMap<Site,BTreeSet<String>>,
    fields:Table<Progress>,
    dependent_dirty:BTreeSet<Person>,
}
impl ShardState{
    pub(crate) fn due(&self)->&BTreeMap<i64,Vec<Person>>{&self.due}
    pub(crate) fn schedule(&mut self,i:Person,at:i64){
        if self.soonest.is_none_or(|t|at<t){self.soonest=Some(at);}
        let spare=&mut self.spare;
        self.due.entry(at).or_insert_with(||spare.pop().unwrap_or_default()).push(i);
    }
    pub(crate) fn unschedule(&mut self,i:Person,at:i64){
        let batch=self.due.get_mut(&at).expect("scheduled time");
        let k=batch.iter().position(|&other|other==i).expect("scheduled actor");
        batch.swap_remove(k);
        if batch.is_empty(){
            self.spare.extend(self.due.remove(&at));
            if self.soonest==Some(at){self.soonest=self.due.keys().next().copied();}
        }
    }
    pub(crate) fn soonest(&self)->Option<i64>{self.soonest}
    pub(crate) fn departures(&self)->&BTreeSet<(i64,Person)>{&self.departures}
    pub(crate) fn depart_at(&mut self,i:Person,at:i64){self.departures.insert((at,i));}
    pub(crate) fn forget_departure(&mut self,i:Person,at:i64){self.departures.remove(&(at,i));}
    // 在场名单按人名升序，不按人物编号。
    pub(crate) fn occupants(&self)->&BTreeMap<Site,BTreeSet<String>>{&self.occupants}
    pub(crate) fn enter(&mut self,site:Site,name:&str){
        let here=self.occupants.entry(site).or_default();
        if !here.contains(name){here.insert(name.to_owned());}
    }
    pub(crate) fn leave(&mut self,site:Site,name:&str){
        let here=self.occupants.get_mut(&site).unwrap();
        here.remove(name);
        if here.is_empty(){self.occupants.remove(&site);}
    }
    pub(crate) fn dependent(&self)->&BTreeSet<Person>{&self.dependent_dirty}
    pub(crate) fn depend(&mut self,i:Person){self.dependent_dirty.insert(i);}
    pub(crate) fn release(&mut self,i:Person)->bool{self.dependent_dirty.remove(&i)}
    pub(crate) fn fields(&self)->&Table<Progress>{&self.fields}
    pub(crate) fn field_mut(&mut self,unit:&str)->Option<&mut Progress>{self.fields.get_mut(unit)}
    pub(crate) fn plant(&mut self,unit:String,state:Progress){self.fields.insert(unit,state);}
    // 重建人物索引时只清派生的三张表，地块进度是权威状态，原样留下。
    pub(crate) fn clear_people(&mut self){
        self.due.clear();
        self.departures.clear();
        self.soonest=None;
        self.occupants.clear();
        self.dependent_dirty.clear();
    }
    #[cfg(test)]
    pub(crate) fn corrupt_due(&mut self,at:i64)->&mut Vec<Person>{self.due.get_mut(&at).unwrap()}
    #[cfg(test)]
    pub(crate) fn uproot(&mut self,unit:&str)->Option<Progress>{self.fields.remove(unit)}
}
const _:fn()=||{fn assert_sync<T:Sync+Send>(){} assert_sync::<ShardState>();assert_sync::<ShardActors>();};

#[cfg(test)]
pub(crate) mod tests{
    use super::*;
    use crate::{day0::Day0,game::{Action,Game},ledger::{Leg,Source},view::Selection};
    use std::path::Path;

    // k 为零用正式划分，否则随机分成 k 片。
    pub(crate) fn world(k:u32,seed:u64)->(County,Game){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        if k>0{c.shard_map=legal_shard_partitions(&c,k,seed);}
        let mut g=Game::new(&c);
        g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
        (c,g)
    }
    fn shards(c:&County)->impl Iterator<Item=ShardId>{(0..c.shard_map.len() as u32).map(ShardId)}
    fn carried(g:&Game,s:ShardId,id:&str)->BTreeSet<String>{
        g.ledger().stored(s).into_iter().filter(|r|r.0==id&&r.2).map(|r|r.1).collect()
    }
    // 带着东西的人，以及另一片里可去的地点。
    fn walker(c:&County,g:&Game)->(String,ShardId,String,ShardId){
        c.residents.keys().find_map(|id|{
            let from=c.shard_map.of(g.actors()[id].site());
            let peer=c.residents.keys().find(|p|c.shard_map.of(g.actors()[*p].site())!=from)?;
            (!carried(g,from,id).is_empty()).then(||(id.clone(),from,peer.clone(),c.shard_map.of(g.actors()[peer].site())))
        }).expect("carrier with another shard to visit")
    }
    fn go(c:&County,g:&mut Game,id:&str,to:&str){
        let a=&g.actors()[to];
        let (site,pos)=(a.site().clone(),a.pos().clone());
        g.land(c,id,site,pos,None);
    }
    fn reload(c:&County,g:&Game)->Game{
        let mut loaded=Game::from_blocks(c,&g.blocks(c).unwrap()).unwrap();
        loaded.restore_indexes(c).unwrap();
        loaded.verify_invariants(c).unwrap();
        loaded
    }

    #[test]
    fn shard_state_is_sync_and_send(){
        fn shared<T:Sync+Send>(){}
        fn owned<T:Send>(){}
        shared::<ShardState>();shared::<crate::ledger::ShardLedger>();shared::<crate::trade::ShardOffers>();
        shared::<crate::game::ShardObligations>();shared::<crate::index::Population>();shared::<crate::trade::Offers>();shared::<County>();
        owned::<Game>();
    }

    #[test]
    fn partitions_cover_every_place_once(){
        let (c,_)=world(0,0);
        let whole=|m:&ShardMap|{
            let mut all=vec![];
            for s in (0..m.len() as u32).map(ShardId){
                assert!(!m.sites_in(s).is_empty());
                for &site in m.sites_in(s){assert_eq!(m.at(site),s);all.push(site);}
            }
            all.sort_unstable();
            assert_eq!(all,(0..c.geo.names.len()).map(Site).collect::<Vec<_>>());
        };
        whole(&c.shard_map);
        for (name,p) in &c.places{
            if let Some(town)=&p.town{assert_eq!(c.shard_map.of(name),c.shard_map.of(town),"{name}");}
        }
        for (k,seed) in [(1,0),(3,1),(7,2),(u32::MAX,3)]{whole(&legal_shard_partitions(&c,k,seed));}
        // 每条商路的县外货仓与聚落户头都挂在一处真实地点上，本身不是地点。
        assert_eq!(c.shard_map.0.anchors.len(),2*c.routes.len());
        assert!(c.shard_map.0.anchors.iter().all(|(node,&gate)|c.shard_map.site(node).is_none()&&gate.0<c.geo.names.len()));

        // 分片表写漏、写重、写错地名都在装载时报出。
        let row=|key:&str,value:&[String]|serde_json::json!({"key":key,"value":value});
        let names=&c.geo.names;
        let load=|rows:Vec<serde_json::Value>|ShardMap::compile(&c,Some(&serde_json::json!({"rows":rows})),vec![]).map(|m|m.len());
        assert_eq!(load(vec![row("b",&names[1..]),row("a",&names[..1])]),Ok(2));
        assert!(load(vec![row("a",&names[1..])]).unwrap_err().starts_with("place without shard"));
        assert!(load(vec![row("a",names),row("b",&names[..1])]).unwrap_err().starts_with("overlapping"));
        assert!(load(vec![row("a",names),row("b",&["nowhere".into()])]).unwrap_err().starts_with("unknown shard place"));
        assert!(load(vec![row("a",names),row("b",&[])]).unwrap_err().starts_with("empty shard"));
        assert!(load(vec![row("a",names),row("a",names)]).unwrap_err().starts_with("duplicate"));
    }

    #[test]
    fn lot_single_shard_ownership_after_cross_shard_walk(){
        for (k,seed) in [(0,0),(5,1)]{
            let (c,mut g)=world(k,seed);
            let (id,from,peer,to)=walker(&c,&g);
            let bag=carried(&g,from,&id);
            // 手上有事的人跨片，日程也要跟着走。
            let due=g.minute+c.parameters.turn;
            g.begin(&c,&id,Action::Wait,due).unwrap();
            let me=g.actors().id(&id);
            let (goods,totals)=(serde_json::to_vec(g.ledger()).unwrap(),g.ledger().opening_totals(&c));
            for (dest,at) in [(peer.as_str(),to),(c.residents.keys().find(|p|**p!=id&&c.shard_map.of(g.actors()[*p].site())==from).unwrap(),from)]{
                go(&c,&mut g,&id,dest);
                for s in shards(&c){
                    assert_eq!(carried(&g,s,&id),if s==at{bag.clone()}else{BTreeSet::new()},"{id} {s:?}");
                    assert_eq!(g.shard(s).due().get(&due).is_some_and(|batch|batch.contains(&me)),s==at,"{id} {s:?} due");
                }
                assert_eq!(serde_json::to_vec(g.ledger()).unwrap(),goods);
                assert_eq!(g.ledger().opening_totals(&c),totals);
                g.verify_invariants(&c).unwrap();
            }
        }
    }

    #[test]
    fn grounded_lot_and_fields_stay_in_place_shard(){
        let (c,mut g)=world(5,1);
        let (id,from,peer,to)=walker(&c,&g);
        let site=g.actors()[&id].site().clone();
        let src=c.sources.values().flatten().find(|x|c.shard_map.of(&x.unit)==from&&x.qty.parse::<i128>().unwrap()>4&&!c.products.needs_vessel(&x.product)).unwrap();
        let before:BTreeSet<_>=g.ledger().stored(from);
        g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,to:Some((id.clone(),Some(site)))}]).unwrap();
        let dropped:Vec<_>=g.ledger().stored(from).difference(&before).cloned().collect();
        assert_eq!(dropped.len(),1);
        assert!(!dropped[0].2);
        let bag=carried(&g,from,&id);
        let grown=|g:&Game,s|serde_json::to_vec(g.shard(s).fields()).unwrap();
        let old=grown(&g,from);
        g.minute+=c.day;
        g.grow_fields(&c).unwrap();
        assert_ne!(grown(&g,from),old,"本片地块须真的推进过");
        let old=grown(&g,from);
        go(&c,&mut g,&id,&peer);
        assert!(g.ledger().stored(from).contains(&dropped[0]));
        assert!(carried(&g,from,&id).is_empty());
        assert_eq!(carried(&g,to,&id),bag);
        assert_eq!(grown(&g,from),old);
        for s in shards(&c){assert!(g.shard(s).fields().keys().all(|unit|c.shard_map.of(unit)==s));}
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn occupants_order_preserved_with_visitors(){
        let (c,mut g)=world(4,2);
        let arrival=c.routes.iter().map(|r|r.arrival(&c,c.at)).min().unwrap();
        g.advance(&c,arrival,None).unwrap();
        let visitor=c.visitors.keys().find(|v|g.actors().find(v).is_some_and(|a|!a.outside())).unwrap().clone();
        let host=c.residents.keys().find(|id|**id>visitor&&!g.actors()[*id].outside()).unwrap().clone();
        go(&c,&mut g,&visitor,&host);
        let site=g.actors()[&visitor].site().clone();
        let here:Vec<_>=g.people_at(&site).cloned().collect();
        assert!(here.contains(&visitor)&&here.contains(&host)&&here.is_sorted());
        assert!(!here.iter().map(|id|g.actors().id(id)).is_sorted(),"需有编号与名字次序相反的人在场");
        assert_eq!(here,reload(&c,&g).people_at(&site).cloned().collect::<Vec<_>>());
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn grounded_order_stable_across_save_reload_after_new_owner(){
        let (c,mut g)=world(5,3);
        // 户名排在所有户之前，户号却是最后发的。
        let house="a_new_household";
        assert!(g.ledger().accounts().all(|o|house<o.as_str()));
        let site=c.places.keys().find(|p|g.ledger().ground_at(p).next().is_some()).unwrap().clone();
        let src=c.sources.values().flatten().find(|x|x.qty.parse::<i128>().unwrap()>4).unwrap();
        g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,to:Some((house.into(),Some(site.clone())))}]).unwrap();
        let order=|g:&Game|c.places.keys().map(|p|g.ledger().ground_at(p).map(|(k,l)|(l.owner.clone(),k.clone())).collect::<Vec<_>>()).collect::<Vec<_>>();
        let before=order(&g);
        assert!(before.iter().all(|row|row.is_sorted()));
        assert_eq!(g.ledger().ground_at(&site).next().unwrap().1.owner,house);
        let loaded=reload(&c,&g);
        assert_ne!(loaded.ledger().owner(house),g.ledger().owner(house),"户号须真的重发过");
        assert_eq!(order(&loaded),before);
    }

    #[test]
    fn site_revision_bumps_only_local_shard(){
        let (c,mut g)=world(5,1);
        let read=|g:&Game|shards(&c).map(|s|g.revisions(s).map(SiteRevisions::total)).collect::<Vec<_>>();
        // 依次为账本、挂单、约定。只有本片的这一列往前走。
        let moved=|before:&[[[u64;5];3]],g:&Game,s:ShardId,facade:usize|{
            let after=read(g);
            for i in shards(&c){assert_eq!(after[i.0 as usize]!=before[i.0 as usize],i==s,"{i:?} {:?} {:?}",before[i.0 as usize],after[i.0 as usize]);}
            assert!(after[s.0 as usize][facade][0]>before[s.0 as usize][facade][0]);
            after
        };
        let mut seen=read(&g);
        let (mut posted,mut tried)=(BTreeSet::new(),0);
        for src in c.sources.values().flatten().filter(|x|x.qty.parse::<i128>().unwrap()>4&&!c.products.needs_vessel(&x.product)){
            let s=c.shard_map.of(&src.unit);
            if !posted.insert(s){continue;}
            g.post(&c,&[Leg{from:Source::Field(src.unit.clone(),src.stock.clone()),resource:src.product.clone(),qty:1,to:Some(("a_new_household".into(),Some(src.unit.clone())))}]).unwrap();
            seen=moved(&seen,&g,s,0);
        }
        assert!(posted.len()>1);
        for id in c.residents.keys().filter(|id|g.actors()[*id].able(&c)).cloned().collect::<Vec<_>>(){
            let s=c.shard_map.of(g.actors()[&id].site());
            let Some((key,have))=g.ledger().held(&id).find(|(k,l)|c.items[&l.resource].medium&&g.can_pay(&c,&id,k,l)).map(|(k,l)|(k.clone(),l.resource.clone())) else{continue};
            let want=c.items.iter().find(|(k,it)|it.trade&&!it.medium&&**k!=have).unwrap().0.clone();
            let mut offer=Selection{lot:Some((id.clone(),key)),..Default::default()};
            offer.targets.insert("want".into(),want);
            offer.numbers.extend([("qty".into(),1),("wantQty".into(),1),("minutes".into(),c.parameters.expiry)]);
            g.trade(&c,&id,"offer.post",&offer).unwrap();
            seen=moved(&seen,&g,s,1);
            tried+=1;
            if tried==5{break;}
        }
        assert_eq!(tried,5);
        let (id,point,good)=c.residents.keys().filter(|id|g.actors()[*id].able(&c)).find_map(|id|{
            let (point,goods)=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next()?;
            Some((id.clone(),point,goods[0].clone()))
        }).unwrap();
        let s=c.shard_map.of(g.actors()[&id].site());
        let mut deal=Selection::default();
        deal.targets.extend([("source".into(),point),("want".into(),good)]);
        deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
        g.mutate_obligation(&c,&id,"obligation.post",&deal).unwrap();
        moved(&seen,&g,s,2);
        g.verify_invariants(&c).unwrap();
    }

    // 存档块一片一块，随划分变化。局面与行为不随划分变化：旧布局的写法看不出分片，各种划分须逐字节相同。
    #[test]
    fn p1g_block_layout_frozen_byte_for_byte(){
        use crate::{day0::digest,save::{assert_f0_state_and_behavior_equivalent,IdentityCodec,ManifestV2,Package}};
        let run=|k,seed|{
            let (c,mut g)=world(k,seed);
            let mut out=vec![];
            for _ in 0..4{
                out.push((g.p1g_blocks(&c),serde_json::to_vec(&g).unwrap()));
                assert_eq!(g.step(&c,c.day/4)["result"],"ok");
            }
            // 读档续跑与不停机一致。
            let mut loaded=reload(&c,&g);
            let blocks=g.blocks(&c).unwrap();
            assert!(loaded.blocks(&c).unwrap()==blocks);
            // 每片恰有一块，此外只有公共块。
            let names:BTreeSet<_>=["core","dict","encounter","mailbox","writings"].map(String::from).into_iter()
                .chain(shards(&c).map(|s|format!("sigma_{}",s.0))).collect();
            assert_eq!(blocks.keys().cloned().collect::<BTreeSet<_>>(),names);
            assert!(["encounter","writings"].iter().all(|name|blocks[*name].is_empty()));
            for g in [&mut g,&mut loaded]{assert_eq!(g.step(&c,c.day/4)["result"],"ok");}
            assert!(loaded.blocks(&c).unwrap()==g.blocks(&c).unwrap());
            g.verify_invariants(&c).unwrap();
            out.push((g.p1g_blocks(&c),serde_json::to_vec(&g).unwrap()));
            (c,g,out)
        };
        let (c,first,whole)=run(1,0);
        let one=c.shard_map.len();
        assert_eq!(one,1);
        for (blocks,_) in &whole{
            assert_eq!(blocks.keys().map(String::as_str).collect::<Vec<_>>(),
                ["actors","agreements_offers","core","dict","encounter","fields_hearths","ledger","mailbox"]);
            assert!(blocks["encounter"].is_empty()&&blocks["mailbox"].is_empty());
            let head=ManifestV2{format:String::new(),slot:0,clock_minute:0,engine_version:String::new(),engine_rules_digest:String::new(),
                data_packs_digest:String::new(),day0:String::new(),seed:0,blocks:Default::default(),merkle_root:String::new(),save_digest:String::new()};
            let m=Package::seal(head,blocks,&IdentityCodec).manifest;
            assert_eq!(m.merkle_root,digest(blocks.values().map(digest).collect::<String>()));
            let all:Vec<u8>=blocks.iter().flat_map(|(name,b)|[name.as_bytes(),&[0],&(b.len() as u64).to_le_bytes(),b].concat()).collect();
            assert_eq!(m.save_digest,digest(all));
        }
        for (k,seed) in [(0,0),(3,7),(u32::MAX,9)]{
            let (other,g,rows)=run(k,seed);
            let n=other.shard_map.len();
            println!("SHARDS k={k} seed={seed} count={n}");
            for (i,(a,b)) in whole.iter().zip(&rows).enumerate(){
                for (name,bytes) in &a.0{assert!(*bytes==b.0[name],"{n} shards, window {i}, block {name}");}
                assert!(a.1==b.1,"{n} shards, window {i}, json");
            }
            assert_f0_state_and_behavior_equivalent(&first,&g,&c);
        }
    }
}
