//! 耦合簇。地点只要共用一份现场存量就须同刻结算，归为一簇；步行至少占一分钟，不并簇。
//! 簇只看静态地理，与怎样分片、谁在哪里无关。
use crate::{data::County,index::Site,shard::{shell::{ExecComponent,ExecComponentId},ShardId,ShardMap}};
use std::collections::{BTreeMap,HashMap};

#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Hash,Debug)]
pub(crate) struct ClusterId(pub u32);
#[derive(Default)]
pub(crate) struct ClusterGraph{
    site_to_cluster:Vec<ClusterId>,
    // 簇号按簇内最小的地点编号排，簇内地点升序。
    cluster_sites:Vec<Vec<Site>>,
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
                groups.join(site,*first.entry((source.unit.as_str(),source.stock.as_str())).or_insert(site));
                // 存量记在它自己的地点，取用者与那里同簇。
                if let Some(home)=c.geo.by_name.get(&source.unit){groups.join(site,home.0);}
            }
        }
        let mut out=Self{site_to_cluster:vec![ClusterId(0);n],cluster_sites:vec![]};
        for sites in groups.members(){
            let id=ClusterId(out.cluster_sites.len() as u32);
            for &site in &sites{out.site_to_cluster[site]=id;}
            out.cluster_sites.push(sites.into_iter().map(Site).collect());
        }
        out
    }
    pub(crate) fn of(&self,site:Site)->ClusterId{self.site_to_cluster[site.0]}
    // 严格隔离时交给外壳的界限，按地点编号排。
    #[allow(dead_code)]
    pub(crate) fn mask(&self,id:ClusterId)->std::sync::Arc<[bool]>{self.site_to_cluster.iter().map(|&x|x==id).collect()}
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

#[cfg(test)]
mod tests;
