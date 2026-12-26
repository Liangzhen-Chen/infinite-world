use crate::{data::{County,Cell},day0::digest,index::Site,ledger::{Refusal,DENIED,UNKNOWN}};
use std::{cell::RefCell,cmp::Reverse,collections::{BinaryHeap,BTreeMap,BTreeSet}};
use sha2::{Digest,Sha256};

#[derive(Default)]
pub struct Ground {
    pub(crate) regions:BTreeMap<[i64;3],Site>,
    // A projected footprint identifies the venue even on a raised floor.
    // Only ground-storey obstructions exclude an outdoor interruption spot.
    pub(crate) footprints:BTreeMap<[i64;3],Site>,
    buildings:BTreeSet<[i64;3]>,
    components:crate::index::NameMap<[i64;3],Vec<u32>>,
    entrances:BTreeMap<Site,BTreeSet<u32>>,
    adjacent:BTreeSet<(Site,Site)>,
    // 地名 → 关联路边在 parameters.roads 中的下标，升序。只查不遍历。
    road_edges:crate::index::NameMap<String,Vec<u32>>,
}

// 由世界持有的行程备忘录，县数据只读。只存可重算的结果，丢掉也不改变任何行程。
#[derive(Default)]
pub(crate) struct TravelMemo{
    distances:RefCell<Distances>,
    // 按起点格、目的地点缓存直线段。不同居民到达同一建筑的落脚格不一定相同。
    segments:RefCell<Vec<Vec<(Site,Vec<Segment>)>>>,
}
impl TravelMemo{
    pub(crate) fn segment_count(&self)->usize{self.segments.borrow().iter().flatten().map(|(_,v)|v.len()).sum()}
}

pub(crate) struct RouteQuery<'a>{
    county:&'a County,
    segments:Option<std::cell::RefMut<'a,Vec<Vec<(Site,Vec<Segment>)>>>>,
    distances:Option<std::cell::RefMut<'a,Distances>>,
    from:Site,pos:&'a Cell,at:i64,speed:i64,
    out_to_gate:Option<Result<i64,Refusal>>,
}
impl TravelMemo{
    pub(crate) fn query<'a>(&'a self,county:&'a County,from:Site,pos:&'a Cell,at:i64,speed:i64)->RouteQuery<'a>{
        RouteQuery{county,segments:Some(self.segments.borrow_mut()),distances:Some(self.distances.borrow_mut()),
            from,pos,at,speed,out_to_gate:None}
    }
}
impl RouteQuery<'_>{
    pub(crate) fn journey(&mut self,to:Site)->Result<(i64,Cell),Refusal>{
        let Self{county:c,from,pos,at,speed,..}=self;
        let (from,pos,at,speed)=(*from,&**pos,*at,*speed);
        if from==to||speed<=0{return Err(DENIED);}
        let origin=c.geo.town[from.0].ok_or(DENIED)?;
        let end=c.geo.town[to.0].ok_or(DENIED)?;
        if origin==end{
            if c.geo.chain[from.0].contains(&to){return Ok((0,pos.clone()));}
            return c.segment_cached(self.segments.as_deref_mut(),from,pos,to,speed);
        }
        let road=c.distance_cached(self.distances.as_deref_mut(),origin,end,at)?;
        let gate=c.geo.gates[end.0].as_ref().ok_or(UNKNOWN)?;
        let (into,landing)=if end==to{(0,gate.clone())}else{
            c.segment_cached(self.segments.as_deref_mut(),end,gate,to,speed)?
        };
        let outgoing=if let Some(result)=self.out_to_gate{result}else{
            let result=c.segment_cached(self.segments.as_deref_mut(),from,pos,origin,speed).map(|r|r.0);
            self.out_to_gate=Some(result);result
        }?;
        let result=(outgoing+(road+speed-1)/speed+into,landing);
        #[cfg(test)]
        if self.segments.is_some(){
            let expected=c.journey(from,pos,to,at,speed)?;
            assert_eq!(result.0,expected.0);
            assert_eq!([result.1.w,result.1.x,result.1.y],[expected.1.w,expected.1.x,expected.1.y]);
        }
        Ok(result)
    }
}

struct Segment{start:[i64;3],landing:Cell,metres_before_end:Option<i64>}

#[derive(Default)]
struct Distances{
    // 估算跨日返程时不淘汰全县今天的路网。每条起终点只保存最近两次日期的静态里程。
    pairs:Vec<[Option<(i64,Result<i64,Refusal>)>;2]>,
    index:Vec<usize>,width:usize,
}
impl Ground {
    pub fn compile(c:&mut County)->Self {
        let mut g=Self::default();
        for (name,p) in &mut c.places{
            for cell in &p.cells {
                g.footprints.insert([cell.w,cell.x,cell.y],c.geo.by_name[name]);
            }
            for b in std::mem::take(&mut p.blocked){g.buildings.insert([b.w,b.x,b.y]);}
            for key in std::mem::take(&mut p.dry){g.regions.insert(key,c.geo.by_name[name]);}
        }
        g.index_paths(c);
        g.index_roads(&c.parameters.roads);
        g
    }

    // 路边表改动后须重建。自环只登记一次，与逐条扫描时访问一次相同。
    pub(crate) fn index_roads(&mut self,roads:&[crate::data::Road]){
        self.road_edges.clear();
        for (k,edge) in roads.iter().enumerate(){
            let k=u32::try_from(k).expect("road index");
            self.road_edges.entry(edge.from.clone()).or_default().push(k);
            if edge.to!=edge.from{self.road_edges.entry(edge.to.clone()).or_default().push(k);}
        }
    }

    // 无建筑的整块干地只存一个编号。有建筑时才逐格标注，屋顶不连通两侧街道。
    fn index_paths(&mut self,c:&County){
        let n=c.side();
        let area=(n*n) as usize;
        let walls=u32::MAX;
        for &key in self.regions.keys(){self.components.insert(key,vec![0]);}
        for &[w,x,y] in self.footprints.keys(){
            if let Some(tile)=self.components.get_mut(&[w,x.div_euclid(n),y.div_euclid(n)]){
                tile.resize(area,0);
                tile[(y.rem_euclid(n)*n+x.rem_euclid(n)) as usize]=walls;
            }
        }
        // 先在每个区域内部按行合并，再只比较相邻区域的公共边。
        // 干地内部不必为每一个细格做四次跨表查询。
        fn root(parent:&mut [u32],mut k:u32)->u32{
            while parent[k as usize]!=k{
                let next=parent[k as usize];
                parent[k as usize]=parent[next as usize];
                k=parent[k as usize];
            }
            k
        }
        fn join(parent:&mut [u32],a:u32,b:u32){
            if a==u32::MAX||b==u32::MAX||a==b{return;}
            let (x,y)=(root(parent,a),root(parent,b));
            parent[x.max(y) as usize]=x.min(y);
        }
        let mut parent=Vec::new();
        let side=n as usize;
        for ids in self.components.values_mut(){
            for k in 0..ids.len(){
                if ids[k]==walls{continue;}
                let left=if k%side>0{ids[k-1]}else{walls};
                let above=if k>=side{ids[k-side]}else{walls};
                ids[k]=if left==walls&&above==walls{
                    let id=parent.len() as u32;
                    parent.push(id);
                    id
                }else{
                    join(&mut parent,left,above);
                    left.min(above)
                };
            }
        }
        for (&key,site) in &self.regions{
            let [w,x,y]=key;
            let here=&self.components[&key];
            for (other,across) in [([w,x-1,y],true),([w,x,y-1],false)]{
                let Some(&peer)=self.regions.get(&other) else{continue};
                if c.places[c.geo.name(*site)].town!=c.places[c.geo.name(peer)].town{continue;}
                let there=&self.components[&other];
                if here.len()==1&&there.len()==1{join(&mut parent,here[0],there[0]);continue;}
                for j in 0..side{
                    let (a,b)=if across{(j*side,j*side+side-1)}else{(j,area-side+j)};
                    join(&mut parent,here[a.min(here.len()-1)],there[b.min(there.len()-1)]);
                }
            }
        }
        for ids in self.components.values_mut(){
            for id in ids.iter_mut().filter(|k|**k!=walls){*id=root(&mut parent,*id);}
        }
        for (&[w,x,y],&site) in &self.footprints{
            for [a,b] in [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]{
                if let Some(&other)=self.footprints.get(&[w,a,b]){
                    self.adjacent.insert((site,other));
                }else if let Some(id)=self.component(n,w,[a,b]){
                    self.entrances.entry(site).or_default().insert(id);
                }
            }
        }
    }
    fn component(&self,n:i64,w:i64,[x,y]:[i64;2])->Option<u32>{
        let ids=self.components.get(&[w,x.div_euclid(n),y.div_euclid(n)])?;
        Some(if ids.len()==1{ids[0]}else{ids[(y.rem_euclid(n)*n+x.rem_euclid(n)) as usize]})
    }
    pub(crate) fn connected(&self,n:i64,w:i64,start:[i64;2],goal:[i64;2],origin:Option<Site>,dest:Option<Site>)->bool{
        let touches=|s,p|self.component(n,w,p).is_some_and(|id|self.entrances.get(&s).is_some_and(|set|set.contains(&id)));
        match (origin,dest){
            (None,None)=>self.component(n,w,start).is_some_and(|id|Some(id)==self.component(n,w,goal)),
            (Some(s),None)=>touches(s,goal),
            (None,Some(s))=>touches(s,start),
            (Some(a),Some(b))=>a==b||self.adjacent.contains(&(a,b))||
                self.entrances.get(&a).zip(self.entrances.get(&b)).is_some_and(|(x,y)|!x.is_disjoint(y)),
        }
    }
}

struct Line<'a>{from:&'a Cell,to:&'a Cell,squared:i128}
impl Line<'_>{
    fn metres(&self)->i128{self.squared.isqrt()}
    fn spot(&self,c:&County,town:&str,dest:&str,walked:i128)->Option<(String,Cell)>{
        let a=self.from;
        let (dx,dy)=(self.to.x-a.x,self.to.y-a.y);
        let steps=dx.abs().max(dy.abs());
        let length=self.metres();
        if steps==0||length==0{return None;}
        let reached=steps as i128*walked.min(length)/length;
        let region=|x:i64|(x*c.parameters.metre).div_euclid(c.parameters.region);
        for k in (1..=reached).rev(){
            let along=|d:i64|(d as i128*k/steps as i128) as i64;
            let (x,y)=(a.x+along(dx),a.y+along(dy));
            if c.outdoors.buildings.contains(&[a.w,x,y]){continue;}
            let Some(&site)=c.outdoors.regions.get(&[a.w,region(x),region(y)]) else{continue};
            let name=c.geo.name(site);
            let p=&c.places[name];
            if p.town.as_deref()==Some(town)&&!p.chain.iter().any(|s|s==dest){
                return Some((name.into(),Cell{w:a.w,x,y}));
            }
        }
        None
    }
}

impl County{
    pub fn arrive(&self,id:&str,place:&str,minute:i64)->Result<Cell,Refusal>{
        let candidates=&self.places.get(place).ok_or(UNKNOWN)?.targets;
        landing(self.seed,id,minute,candidates.iter().map(|(cell,part)|(cell,part.as_str())))
            .cloned().ok_or("E-GRID-LAND-UNKNOWN")
    }

    fn line<'a>(&'a self,a:&'a Cell,dest:&str)->Result<Line<'a>,Refusal>{
        let place=self.places.get(dest).ok_or(DENIED)?;
        let square=|b:&Cell|i128::from(a.x-b.x).pow(2)+i128::from(a.y-b.y).pow(2);
        let b=if place.cells.is_empty(){place.anchor.as_ref()}else{
            place.cells.iter().filter(|b|b.w==a.w).min_by_key(|b|square(b))
        }.filter(|b|b.w==a.w).ok_or(DENIED)?;
        Ok(Line{from:a,to:b,squared:square(b)*i128::from(self.parameters.metre).pow(2)})
    }

    // 同长时先出队地点编号较小者，后来的等长候选不能覆盖前驱。里程沿路径累积再转定点米。
    pub(crate) fn road<'a>(&'a self,start:&'a str,end:&str,at:i64)->Result<Vec<(&'a str,i128)>,Refusal>{
        let mut best=BTreeMap::from([(start,(0i128,None))]);
        let mut queue=BinaryHeap::from([Reverse((0i128,start))]);
        while let Some(Reverse((length,here)))=queue.pop(){
            if length!=best[here].0{continue;}
            if here==end{
                let mut path=vec![];
                let mut node=Some(here);
                while let Some(h)=node{
                    let (n,parent)=best[h];
                    path.push((h,n*self.parameters.km as i128/self.scale as i128));
                    node=parent;
                }
                path.reverse();
                return Ok(path);
            }
            for &k in self.outdoors.road_edges.get(here).into_iter().flatten(){
                let edge=&self.parameters.roads[k as usize];
                let to=if edge.from==here{edge.to.as_str()}else{edge.from.as_str()};
                let next=length+edge.length as i128;
                if best.get(to).is_some_and(|(d,_)|*d<=next){continue;}
                if !edge.closed.is_empty(){
                    let order=|site|self.season(site,at/self.day).and_then(|(_,row)|row["order"].as_i64());
                    let (Some(a),Some(b))=(order(here),order(to)) else{continue};
                    if edge.closed.contains(&a)||edge.closed.contains(&b){continue;}
                }
                best.insert(to,(next,Some(here)));
                queue.push(Reverse((next,to)));
            }
        }
        Err(DENIED)
    }

    fn town(&self,name:&str)->Result<&str,Refusal>{
        self.places.get(name).and_then(|p|p.town.as_deref()).ok_or(DENIED)
    }

    fn segment_cached(&self,segments:Option<&mut Vec<Vec<(Site,Vec<Segment>)>>>,from:Site,pos:&Cell,to:Site,speed:i64)->Result<(i64,Cell),Refusal>{
        let start=[pos.w,pos.x,pos.y];
        let build=||->Result<Segment,Refusal>{
            let line=self.line(pos,self.geo.name(to))?;
            let metres_before_end=(line.squared>0).then(||(line.squared-1).isqrt() as i64);
            Ok(Segment{start,landing:line.to.clone(),metres_before_end})
        };
        let fresh;
        let s=if let Some(segments)=segments{
            if segments.len()<=from.0{segments.resize_with(from.0+1,Vec::new);}
            let row=&mut segments[from.0];
            let k=match row.binary_search_by_key(&to,|r|r.0){
                Ok(k)=>k,
                Err(k)=>{row.insert(k,(to,Vec::new()));k}
            };
            let starts=&mut row[k].1;
            let i=match starts.binary_search_by_key(&start,|s|s.start){
                Ok(i)=>i,
                Err(i)=>{
                    let s=build()?;
                    // 路上中止可产生任意新格。每对地点至多保留起点可落脚格数加一个路口。
                    let cap=self.places[self.geo.name(from)].targets.len()+1;
                    if starts.len()==cap{starts.pop();}
                    let i=i.min(starts.len());
                    starts.insert(i,s);
                    i
                }
            };
            &starts[i]
        }else{
            fresh=build()?;
            &fresh
        };
        let time=s.metres_before_end.map_or(0,|m|m/speed+1);
        #[cfg(test)] {
            let line=self.line(pos,self.geo.name(to))?;
            assert_eq!(time,if line.squared==0{0}else{(line.squared-1).isqrt() as i64/speed+1});
            assert_eq!([s.landing.w,s.landing.x,s.landing.y],[line.to.w,line.to.x,line.to.y]);
        }
        Ok((time,s.landing.clone()))
    }

    #[cfg(test)]
    fn distance(&self,memo:Option<&TravelMemo>,start:Site,end:Site,at:i64)->Result<i64,Refusal>{
        self.distance_cached(memo.map(|memo|memo.distances.borrow_mut()).as_deref_mut(),start,end,at)
    }
    fn distance_cached(&self,cache:Option<&mut Distances>,start:Site,end:Site,at:i64)->Result<i64,Refusal>{
        let reckon=||self.road(self.geo.name(start),self.geo.name(end),at).and_then(|path|
            i64::try_from(path.last().ok_or(DENIED)?.1).map_err(|_|UNKNOWN));
        let Some(cache)=cache else{return reckon();};
        if cache.index.is_empty(){
            let mut towns:Vec<_>=self.geo.town.iter().flatten().copied().collect();
            towns.sort_unstable();towns.dedup();
            cache.width=towns.len();
            cache.index=vec![usize::MAX;self.geo.names.len()];
            for (i,site) in towns.into_iter().enumerate(){cache.index[site.0]=i;}
            cache.pairs.resize(cache.width*cache.width,[None;2]);
        }
        let day=at/self.day;
        let pair=&mut cache.pairs[cache.index[start.0]*cache.width+cache.index[end.0]];
        if let Some((_,result))=pair.iter().flatten().find(|(date,_)|*date==day){return *result;}
        let result=reckon();
        pair.rotate_right(1);
        pair[0]=Some((day,result));
        result
    }

    // 决策投影已持有地点索引。同镇步行仍用人物当前格和实际负重，跨镇共用当日路网。
    pub fn journey(&self,from:Site,pos:&Cell,to:Site,at:i64,speed:i64)->Result<(i64,Cell),Refusal>{
        self.journey_in(None,from,pos,to,at,speed)
    }
    // 备忘录只省重算，有无备忘录走同一套算式。
    pub(crate) fn journey_in(&self,memo:Option<&TravelMemo>,from:Site,pos:&Cell,to:Site,at:i64,speed:i64)->Result<(i64,Cell),Refusal>{
        if let Some(memo)=memo{return memo.query(self,from,pos,at,speed).journey(to);}
        RouteQuery{county:self,segments:None,distances:None,from,pos,at,speed,out_to_gate:None}.journey(to)
    }

    pub fn walk(&self,from:&str,pos:&Cell,to:&str,at:i64,speed:i64)->Result<(i64,Cell),Refusal>{
        self.walk_with(None,from,pos,to,at,speed)
    }
    pub(crate) fn walk_in(&self,memo:&TravelMemo,from:&str,pos:&Cell,to:&str,at:i64,speed:i64)->Result<(i64,Cell),Refusal>{
        self.walk_with(Some(memo),from,pos,to,at,speed)
    }
    fn walk_with(&self,memo:Option<&TravelMemo>,from:&str,pos:&Cell,to:&str,at:i64,speed:i64)->Result<(i64,Cell),Refusal>{
        self.journey_in(memo,*self.geo.by_name.get(from).ok_or(DENIED)?,pos,*self.geo.by_name.get(to).ok_or(DENIED)?,at,speed)
    }

    // Offset along the public part of a route. Both the map marker and a
    // real interruption account for the walk to and from the town gates.
    fn road_offset(&self,pos:&Cell,home:&str,far:&str,to:&str,road:i128,elapsed:i64,duration:i64)
        ->Result<i128,Refusal>{
        let out=self.line(pos,home)?.metres();
        let gate=self.places[far].anchor.as_ref().ok_or(UNKNOWN)?;
        let into=if to==far{0}else{self.line(gate,to)?.metres()};
        Ok((out+road+into)*elapsed as i128/duration as i128-out)
    }

    pub(crate) fn road_marker(&self,pos:&Cell,path:&[(&str,i128)],to:&str,elapsed:i64,duration:i64)->Option<f64>{
        let &(far,road)=path.last()?;
        let along=self.road_offset(pos,path.first()?.0,far,to,road,elapsed,duration).ok()?.clamp(0,road);
        path.windows(2).enumerate().find_map(|(i,pair)|{
            let (a,b)=(pair[0].1,pair[1].1);
            (along<=b&&b>a).then(||i as f64+(along-a) as f64/(b-a) as f64)
        })
    }

    pub fn interrupted_walk(&self,id:&str,from:&str,pos:&Cell,to:&str,start:i64,now:i64,due:i64)
        ->Result<Option<(String,Cell)>,Refusal>{
        if now<=start||due<=start{return Ok(None);}
        let arrived=|name:&str|self.arrive(id,name,now).map(|p|Some((name.into(),p)));
        if now>=due{return arrived(to);}
        let part=|n:i128|n*(now-start) as i128/(due-start) as i128;
        let (home,far)=(self.town(from)?,self.town(to)?);
        if home==far{
            let local=self.line(pos,to)?;
            return Ok(local.spot(self,home,to,part(local.metres())));
        }
        let path=self.road(home,far,start).map_err(|_|"E-DIM-STRUCT-FIELD")?;
        let road=path.last().ok_or(UNKNOWN)?.1;
        let along=self.road_offset(pos,home,far,to,road,now-start,due-start)?;
        if along<0{
            let out=self.line(pos,home)?;
            return Ok(out.spot(self,home,to,along+out.metres()));
        }
        if along>=road{
            if to!=far{
                let gate=self.places[far].anchor.as_ref().ok_or(UNKNOWN)?;
                if let Some(p)=self.line(gate,to)?.spot(self,far,to,along-road){return Ok(Some(p));}
            }
            return arrived(far);
        }
        let &(node,_)=path.iter().rev().find(|(name,d)|*d<=along&&(*name==home||self.town(name).is_ok())).ok_or(UNKNOWN)?;
        arrived(node)
    }
}


#[cfg(test)]
mod tests{
    use super::*;
    use crate::day0::Day0;
    use std::path::Path;

    #[test]
    fn subplace_marker_accounts_for_the_walk_beyond_the_gate(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let (pos,path,to,into)=c.parameters.roads.iter().find_map(|edge|{
            let pos=c.places.get(&edge.from)?.anchor.as_ref()?;
            let path=c.road(&edge.from,&edge.to,c.at).ok()?;
            let far=path.last()?.0;
            let road=path.last()?.1;
            c.places.iter().find_map(|(to,p)|{
                if to==far||p.town.as_deref()!=Some(far){return None;}
                let into=c.line(c.places[far].anchor.as_ref()?,to).ok()?.metres();
                (into>0&&into<road).then(||(pos.clone(),path.clone(),to.clone(),into))
            })
        }).unwrap();
        let f=c.road_marker(&pos,&path,&to,1,2).unwrap();
        let k=(f.floor() as usize).min(path.len()-2);
        let (start,end)=(path[k].1,path[k+1].1);
        let distance=start as f64+(end-start) as f64*(f-k as f64);
        let road=path.last().unwrap().1;
        assert!((distance-((road+into)/2) as f64).abs()<1.0);
        assert!(f>c.road_marker(&pos,&path,path.last().unwrap().0,1,2).unwrap());
    }

    #[test]
    fn equal_roads_keep_the_smaller_predecessor(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        // 两条等长路。乙先出队，丙后到的等长候选不能改掉丁的前驱，与路边登记先后和朝向无关。
        let edges=[("c","d"),("d","b"),("b","b"),("a","c"),("b","a")];
        for flip in [false,true]{
            let mut roads:Vec<_>=edges.iter().map(|&(from,to)|crate::data::Road{from:from.into(),to:to.into(),length:c.scale,closed:vec![]}).collect();
            if flip{roads.reverse();}
            c.parameters.roads=roads;
            c.outdoors.index_roads(&c.parameters.roads);
            let km=i128::from(c.parameters.km);
            assert_eq!(c.road("a","d",c.at).unwrap(),[("a",0),("b",km),("d",2*km)]);
            assert_eq!(c.road("a","e",c.at),Err(DENIED));
        }
    }

    #[test]
    fn road_closing_at_midnight_does_not_rewrite_departure(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        let edge=c.parameters.roads.iter().find(|edge|{
            [&edge.from,&edge.to].iter().all(|&name|c.town(name)==Ok(name.as_str())
                &&c.phases.contains_key(name)&&!c.places[name].targets.is_empty())
        }).unwrap();
        let (a,b)=(edge.from.clone(),edge.to.clone());
        let year=&c.parameters.year;
        let den=year["num"].as_i64().unwrap();
        let num=den-year["den"].as_i64().unwrap();
        for name in [&a,&b]{
            c.phases.get_mut(name).unwrap()["value"]=serde_json::json!({"num":num,"den":den});
        }
        let closed=c.season(&a,1).unwrap().1["order"].as_i64().unwrap();
        assert_ne!(c.season(&a,0).unwrap().1["order"],closed);
        c.parameters.roads.retain(|r|(r.from==a&&r.to==b)||(r.from==b&&r.to==a));
        for r in &mut c.parameters.roads{r.closed=vec![closed];}
        c.outdoors.index_roads(&c.parameters.roads);
        let now=c.day;
        let start=now-1;
        let pos=c.arrive(&c.avatar,&a,start).unwrap();
        let speed=c.residents.values().next().unwrap().body.speed;
        let (duration,_)=c.walk(&a,&pos,&b,start,speed).unwrap();
        assert!(duration>1);
        assert!(c.walk(&a,&pos,&b,now,speed).is_err());
        let spot=|at|c.interrupted_walk(&c.avatar,&a,&pos,&b,start,at,start+duration).unwrap();
        assert!(spot(start).is_none());
        assert_eq!(spot(now).unwrap().0,a);
        assert_eq!(spot(start+duration).unwrap().0,b);
        println!("ROAD {a} {b} departure={start} interruption={now} duration={duration} closed for new travel");
    }

    type Trip=(Site,Cell,Site,i64,i64);
    fn half_year(c:&County)->i64{c.parameters.year["num"].as_i64().unwrap()/c.parameters.year["den"].as_i64().unwrap()/2}
    // 真实居民从当前位置去全县各处。次日与半年后各问一遍，再倒回第一天。
    fn trips(c:&County)->Vec<Trip>{
        let towns=c.geo.town.iter().flatten().copied().collect::<BTreeSet<_>>();
        let sites:Vec<_>=(0..c.geo.names.len()).step_by(c.geo.names.len()/40+1).map(Site).chain(towns).collect();
        let people:Vec<_>=c.residents.values().step_by(c.residents.len()/8).collect();
        let mut out=vec![];
        for day in [0,1,half_year(c),0]{
            for r in &people{
                for &to in &sites{
                    for speed in [r.body.speed,r.body.speed/2]{
                        out.push((c.geo.by_name[&r.place],r.pos.clone(),to,c.at+day*c.day,speed));
                    }
                }
            }
        }
        out
    }
    fn plain(r:Result<(i64,Cell),Refusal>)->Result<(i64,[i64;3]),Refusal>{r.map(|(t,p)|(t,[p.w,p.x,p.y]))}

    #[test]
    fn remembered_journeys_equal_fresh_ones(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut c=County::take(&mut day).unwrap();
        // 两头都有节气的路改为半年后那一季封闭，同一段路隔季的答案才不同。
        let order=|c:&County,site:&str,at:i64|c.season(site,at/c.day).and_then(|(_,row)|row["order"].as_i64());
        let later=c.at+half_year(&c)*c.day;
        let closed:Vec<_>=c.parameters.roads.iter().map(|r|order(&c,&r.from,later).filter(|_|order(&c,&r.to,later).is_some())).collect();
        for (road,season) in c.parameters.roads.iter_mut().zip(closed){road.closed=season.into_iter().collect();}
        let memo=TravelMemo::default();
        let (mut local,mut far,mut shut)=(0,0,0);
        for (from,pos,to,at,speed) in trips(&c){
            let fresh=plain(c.journey_in(None,from,&pos,to,at,speed));
            for _ in 0..2{assert_eq!(plain(c.journey_in(Some(&memo),from,&pos,to,at,speed)),fresh,"{from:?} {to:?} {at} {speed}");}
            if fresh.is_ok(){if c.geo.town[from.0]==c.geo.town[to.0]{local+=1;}else{far+=1;}}
            else if at==later&&c.journey_in(None,from,&pos,to,c.at,speed).is_ok(){shut+=1;}
        }
        // 差几米会被整分钟盖住，记得的里程要逐条对上重算。
        let kept:Vec<_>={
            let cache=memo.distances.borrow();
            let mut towns=vec![Site(0);cache.width];
            for (site,&i) in cache.index.iter().enumerate(){if i!=usize::MAX{towns[i]=Site(site);}}
            cache.pairs.iter().enumerate().flat_map(|(i,days)|{
                let pair=(towns[i/cache.width],towns[i%cache.width]);
                days.iter().flatten().map(move |&(day,_)|(pair,day))
            }).collect()
        };
        for ((start,end),day) in kept{
            let at=day*c.day;
            assert_eq!(c.distance(Some(&memo),start,end,at),c.distance(None,start,end,at),"{start:?} {end:?} {at}");
        }
        assert!(local>0&&far>0&&shut>0&&memo.segment_count()>0&&!memo.distances.borrow().pairs.is_empty());
    }

    #[test]
    fn threads_share_one_county(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let trips=trips(&c);
        let survey=||(trips.iter().map(|(from,pos,to,at,speed)|plain(c.walk(c.geo.name(*from),pos,c.geo.name(*to),*at,*speed))).collect::<Vec<_>>(),
            c.residents.values().step_by(40).map(|r|c.now(&r.place,&r.pos,r.calendar.as_deref(),c.at,(0,c.scale))).collect::<Vec<_>>());
        let alone=survey();
        std::thread::scope(|s|{
            let both=[s.spawn(survey),s.spawn(survey)];
            for run in both{assert!(run.join().unwrap()==alone);}
        });
    }
}

pub(crate) fn landing<'a,T:'a>(seed:i64,id:&str,minute:i64,candidates:impl Iterator<Item=(&'a T,&'a str)>)->Option<&'a T>{
    let seed=digest(format!("{seed}|travel|{id}|{minute}|pos_land"));
    let key=Sha256::new().chain_update(seed).chain_update("|");
    candidates.min_by_key(|(_,part)|key.clone().chain_update(part).finalize()).map(|(p,_)|p)
}

// 各线程共读同一份县数据。县内再混入单线程缓存时，这里编不过。
const _:fn()=||{fn assert_sync<T:Sync>(){} assert_sync::<County>();};
