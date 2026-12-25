//! 耦合簇。地点只要共用一份现场存量就须同刻结算，归为一簇；步行至少占一分钟，不并簇。
//! 簇只看静态地理，与怎样分片、谁在哪里无关。
//! 一簇要改动别簇的人、货、约，只能发消息。消息最早下一分钟零刻送达，同刻各簇的先后因此互不相干。
use crate::{data::{Cell,County},game::{Agreement,Change,Reward,WalkFraction},index::{Person,Site},shard::{shell::{ExecComponent,ExecComponentId},ShardId,ShardMap}};
use serde::{de::Error,Deserialize,Deserializer,Serialize,Serializer};
use std::{collections::{BTreeMap,HashMap},sync::Arc};

#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Hash,Debug)]
pub(crate) struct ClusterId(pub u32);
#[derive(Default)]
pub(crate) struct ClusterGraph{
    site_to_cluster:Vec<ClusterId>,
    // 簇号按簇内最小的地点编号排，簇内地点升序。
    cluster_sites:Vec<Vec<Site>>,
    // 严格隔离时交给外壳的界限，每簇一份，按地点编号排。
    masks:Vec<Arc<[bool]>>,
}

// 并查集，根总是组内最小的编号。
struct Groups(Vec<usize>);
impl Groups{
    fn new(n:usize)->Self{Self((0..n).collect())}
    fn root(&mut self,mut i:usize)->usize{
        while self.0[i]!=i{self.0[i]=self.0[self.0[i]];i=self.0[i];}
        i
    }
    fn join(&mut self,a:usize,b:usize){
        let (a,b)=(self.root(a),self.root(b));
        self.0[a.max(b)]=a.min(b);
    }
    // 各组成员升序，组按首个成员升序。
    fn members(mut self)->impl Iterator<Item=Vec<usize>>{
        let mut out=BTreeMap::<usize,Vec<usize>>::new();
        for i in 0..self.0.len(){let root=self.root(i);out.entry(root).or_default().push(i);}
        out.into_values()
    }
}

impl ClusterGraph{
    // 在某地伸手可及或亲见的取用点，由底层存量单元认定是不是同一份。
    pub(crate) fn compile(c:&County)->Self{
        let n=c.geo.names.len();
        let mut groups=Groups::new(n);
        let mut first=HashMap::new();
        for site in 0..n{
            for source in c.geo.reach(Site(site)){
                // 取用者都与存量所在的地点同簇。没有自己地点的水源，记在头一处够得着它的地点。
                let home=c.geo.by_name.get(&source.unit).map_or_else(||*first.entry(source.unit.as_str()).or_insert(site),|home|home.0);
                groups.join(site,home);
            }
        }
        let mut out=Self{site_to_cluster:vec![ClusterId(0);n],cluster_sites:vec![],masks:vec![]};
        for sites in groups.members(){
            let id=ClusterId(out.cluster_sites.len() as u32);
            for &site in &sites{out.site_to_cluster[site]=id;}
            out.cluster_sites.push(sites.into_iter().map(Site).collect());
        }
        out.masks=(0..out.cluster_sites.len()).map(|k|out.site_to_cluster.iter().map(|x|x.0 as usize==k).collect()).collect();
        out
    }
    pub(crate) fn len(&self)->usize{self.cluster_sites.len()}
    pub(crate) fn of(&self,site:Site)->ClusterId{self.site_to_cluster[site.0]}
    pub(crate) fn mask(&self,id:ClusterId)->Arc<[bool]>{self.masks[id.0 as usize].clone()}
}

// 同片的各簇、同簇的各片都须由同一只外壳推进。返回互不相交的各组片，按组内最小片号排。
pub(crate) fn compute_exec_components(graph:&ClusterGraph,map:&ShardMap)->Vec<ExecComponent>{
    let mut groups=Groups::new(map.len());
    for sites in &graph.cluster_sites{
        for &site in sites{groups.join(map.at(sites[0]).0 as usize,map.at(site).0 as usize);}
    }
    groups.members().enumerate().map(|(k,shards)|{
        let shards:Vec<_>=shards.into_iter().map(|s|ShardId(s as u32)).collect();
        let mut clusters:Vec<_>=shards.iter().flat_map(|&s|map.sites_in(s)).map(|&site|graph.of(site).0).collect();
        clusters.sort_unstable();
        clusters.dedup();
        ExecComponent{id:ExecComponentId(k as u32),shards,clusters}
    }).collect()
}

// 消息按送达时刻、发出地点、当地序号排，序号由发号处按地点发放，全县不重。
#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Debug,Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct MsgKey{pub effective_minute:i64,pub origin_site:Site,pub origin_seq:u64}

#[derive(Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) enum CrossClusterMsg{
    // 走进别的簇。消息在途时本人与随身货在在途槽，不属于任何一簇。
    Arrival{who:Person,site:Site,landing:Cell,precise:Option<WalkFraction>},
    // 约已了结，托管的报酬还锁在外出的发约人身上。
    EscrowUnlock{agreement:String,issuer:Person,reward:Reward},
    // 承约人凭手里的条款副本在别处交了工。
    CommissionDraw{agreement:String,n:i64},
    // 当事人死在别处。
    PartyLost{agreement:String,who:Person},
    // 死者留在这一簇的遗物，归到同一个遗产户名下。
    EstateReassign{owner:Person,corpse:String,site:Site},
    // 约有了进展，叫醒外出的发约人。
    AgreementWake{who:Person},
    // 条款有变，知会外出的当事人。told 为假时只更新副本，不算一桩见闻。
    RecallTermsNotify{to:Person,row:Agreement,change:Option<Change>,told:bool},
    // 发约人在别处撤约。
    AgreementCancel{agreement:String},
}

// 本分钟发出的消息。分钟过完才交进邮箱。
#[derive(Default)]
pub(crate) struct ClusterOutbox{
    mail:Vec<(MsgKey,CrossClusterMsg)>,
    // 本分钟的死者与其遗产户。遗物散在哪几簇，外壳里看不全，由原主在分钟过完时查明再发信。
    estates:Vec<(Person,String)>,
}
impl ClusterOutbox{
    pub(crate) fn send(&mut self,now:i64,key:MsgKey,msg:CrossClusterMsg){
        assert!(key.effective_minute>now,"cluster message within the same minute {key:?}");
        self.mail.push((key,msg));
    }
    pub(crate) fn bequeath(&mut self,who:Person,corpse:String){self.estates.push((who,corpse));}
    pub(crate) fn append(&mut self,other:&mut Self){
        self.mail.append(&mut other.mail);
        self.estates.append(&mut other.estates);
    }
    pub(crate) fn take(&mut self)->Vec<(MsgKey,CrossClusterMsg)>{std::mem::take(&mut self.mail)}
    pub(crate) fn take_estates(&mut self)->Vec<(Person,String)>{std::mem::take(&mut self.estates)}
    pub(crate) fn is_empty(&self)->bool{self.mail.is_empty()&&self.estates.is_empty()}
}

// 未送达的消息，按键升序。
#[derive(Default)]
pub(crate) struct Mailbox(BTreeMap<MsgKey,CrossClusterMsg>);
impl Mailbox{
    pub(crate) fn put(&mut self,key:MsgKey,msg:CrossClusterMsg){assert!(self.0.insert(key,msg).is_none(),"repeated cluster message {key:?}");}
    pub(crate) fn next_due(&self)->Option<i64>{self.0.first_key_value().map(|(key,_)|key.effective_minute)}
    // 取走到时的消息。到齐的人先落脚，其余的事才有着落，两批各按键升序。
    pub(crate) fn take_due(&mut self,now:i64)->impl Iterator<Item=CrossClusterMsg>+use<>{
        let later=self.0.split_off(&MsgKey{effective_minute:now+1,origin_site:Site(0),origin_seq:0});
        let (people,rest):(Vec<_>,Vec<_>)=std::mem::replace(&mut self.0,later).into_values().partition(|m|matches!(m,CrossClusterMsg::Arrival{..}));
        people.into_iter().chain(rest)
    }
    pub(crate) fn iter(&self)->impl Iterator<Item=(&MsgKey,&CrossClusterMsg)>{self.0.iter()}
    pub(crate) fn is_empty(&self)->bool{self.0.is_empty()}
}
impl Serialize for Mailbox{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{s.collect_seq(&self.0)}
}
impl<'de> Deserialize<'de> for Mailbox{
    fn deserialize<D:Deserializer<'de>>(d:D)->Result<Self,D::Error>{
        let rows=Vec::<(MsgKey,CrossClusterMsg)>::deserialize(d)?;
        if !rows.is_sorted_by(|a,b|a.0<b.0){return Err(D::Error::custom("disordered mailbox"));}
        Ok(Self(rows.into_iter().collect()))
    }
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod isolation;
