use super::{digest,world::*};
use serde_json::{Value,json};
use std::collections::{BTreeMap,BTreeSet,HashMap};
use crate::body::{Table,ratio};
use std::cell::RefCell;
pub(super) type XY=[i64;2];

pub(super) struct Grid<'a>{
    pub w:i64,pub side:i64,pub regions:&'a Value,
    world:&'a World<'a>, runs:Vec<[i64;4]>,names:Vec<String>,
    controls:Vec<(XY,Option<i64>)>,base:String,cell:i64,span:i64,
    beds:Table<BTreeMap<XY,i64>>, water:Table<String>,
    columns:RefCell<HashMap<XY,Option<i64>>>,
}

// 对距离平方的倒数加权。交叉相乘的中间结果可能超过 i128。
// 以 2^32 为基数累加分子和分母，在控制点的高程区间内取向零整除值。
fn elevation(points:&[(i128,usize,Option<i64>)])->Option<i64>{
    if points.first()?.0==0{return points[0].2;}
    let lo=points.iter().filter_map(|p|p.2).min()?;
    let hi=points.iter().filter_map(|p|p.2).max()?;
    let times=|digits:&[u32],v:i128|{
        let mut out=vec![];
        let mut carry=0;
        for &n in digits{
            let n=v*i128::from(n)+carry;
            out.push(n as u32);
            carry=n>>32;
        }
        while carry>0{out.push(carry as u32);carry>>=32;}
        while out.last()==Some(&0){out.pop();}
        out
    };
    let add=|out:&mut Vec<u32>,v:&[u32]|{
        out.resize(out.len().max(v.len()),0);
        let mut carry=0;
        for (i,n) in out.iter_mut().enumerate(){
            let sum=u64::from(*n)+u64::from(v.get(i).copied().unwrap_or(0))+carry;
            *n=sum as u32;carry=sum>>32;
        }
        if carry>0{out.push(carry as u32);}
    };
    let (mut num,mut den)=(vec![],vec![]);
    for (i,p) in points.iter().enumerate(){
        let mut weight=vec![1];
        for (j,q) in points.iter().enumerate(){if i!=j{weight=times(&weight,q.0);}}
        add(&mut den,&weight);
        add(&mut num,&times(&weight,i128::from(p.2?-lo)));
    }
    let compare=|n:i64|{
        let t=times(&den,i128::from(n-lo));
        t.len().cmp(&num.len()).then_with(||t.iter().rev().cmp(num.iter().rev()))
    };
    let (mut a,mut b)=(lo,hi);
    while a<b{
        let n=a+(b-a+1)/2;
        if compare(n).is_gt(){b=n-1;}else{a=n;}
    }
    Some(a+i64::from(a<0&&!compare(a).is_eq()))
}
impl<'a> Grid<'a>{
    pub fn read(world:&'a World<'a>,doc:&'a Value)->Self{
        let header=&doc["header"];
        let w=int(&header["space"]["w"]);
        let space=list(&world.dims["place"]["gridSpaces"]).iter().find(|s|s["w"]==w).unwrap();
        let root=text(&space["root"]);
        let base=digest(format!("{}|grid|{root}|0|grid_relief",world.seed));
        let cell=fixed(world.get("grid","cellM"));
        let span=fixed(world.get("grid","regionCellM"));
        assert_eq!(span,fixed(&header["regionCellM"]));
        assert_eq!(span%cell,0);
        let names:Vec<String>=serde_json::from_value(doc["rows"].clone()).unwrap();
        let runs:Vec<[i64;4]>=serde_json::from_value(doc["runs"].clone()).unwrap();
        let places=world.table("place");
        let regions=&doc["regions"];
        let mut controls=vec![];
        let mut water=Table::new();
        for (id,r) in obj(regions){
            if id==root{continue;}
            let center=&r["centroid"];
            controls.push(([fixed(&center[0]),fixed(&center[1])],places[id]["anchorElevationM"].is_number().then(||fixed(&places[id]["anchorElevationM"]))));
            if let Some(k)=world.chain(id).into_iter().find(|&name|world.has(name,"roleWaterbody")&&regions.get(name).is_some()){
                water.insert(id.clone(),k.to_owned());
            }
        }
        let grid=Self{w,side:span/cell,world,runs,names,regions,controls,base,span,cell,water,
            beds:Table::new(),columns:RefCell::new(HashMap::new())};
        grid.validate(doc,space);
        grid
    }

    fn validate(&self,doc:&Value,space:&Value){
        let world=self.world;
        let input=world.grid_input(space);
        assert_eq!(doc["header"]["inputDigest"],digest(serde_json::to_vec(&input).unwrap()),"stale grid：请在云端仓库根目录运行 node tools/bake/build-grid.mjs，再执行 npm run day0");
        let sums=world.geometry(space,&self.runs,&self.names);
        assert_eq!(sums.len(),obj(self.regions).len());
        for (id,[n,sx,sy,l,b,r,t]) in sums{
            let row=&self.regions[id];
            assert_eq!(row["cells"],n);
            assert_eq!(row["bbox"],json!([l,b,r,t]));
            assert_eq!(int(&row["areaM2"]),n*(self.span/world.scale).pow(2));
            for (i,s) in [sx,sy].into_iter().enumerate(){assert_eq!(fixed(&row["centroid"][i]),ratio(s,self.span,2*n));}
        }
    }
    pub fn owner(&self,[x,y]:XY)->Option<&str>{
        let i=self.runs.partition_point(|r|(r[0],r[1])<=(y,x)).checked_sub(1)?;
        let [ry,rx,n,row]=self.runs[i];
        (y==ry&&x<rx+n).then(||self.names[row as usize].as_str())
    }
    pub fn center(&self,pos:XY)->XY{pos.map(|x|x*self.side+self.side/2)}
    fn raw(&self,pos:XY)->Option<i64>{
        if let Some(h)=self.columns.borrow().get(&pos){return *h;}
        let w=self.world;
        let owner=self.owner(pos.map(|x|x.div_euclid(self.side)))?;
        let terrain=&w.vocab("terrain")[text(&w.table("place")[owner]["terrain"])];
        let [x,y]=pos.map(|v|v*self.cell);
        let k=int(w.get("grid","heightCtrlK")) as usize;
        let mut near=Vec::with_capacity(k+1);
        for (i,&([a,b],h)) in self.controls.iter().enumerate(){
            let d=i128::from(a-x).pow(2)+i128::from(b-y).pow(2);
            let slot=near.partition_point(|&(dist,_,_)|dist<=d);
            if slot<k{near.insert(slot,(d,i,h));near.truncate(k);}
        }
        let mut height=elevation(&near)?;
        let mut amp=fixed(&terrain["reliefM"]);
        for octave in 0..int(w.get("grid","reliefOctaves")){
            let step=self.span>>octave;
            let (i,j)=(x.div_euclid(step),y.div_euclid(step));
            let frac=|n:i64|ratio(n.rem_euclid(step),w.scale,step);
            let corner=|a:i64,b:i64|{
                let hash=digest(format!("{}|[{},{a},{b},{octave}]",self.base,self.w));
                let u=u128::from_str_radix(&hash[..w.digits],16).unwrap();
                ((u*2*w.scale as u128)>>(4*w.digits)) as i64-w.scale
            };
            let row=|b|{let a=corner(i,b);a+mul(corner(i+1,b)-a,frac(x))};
            let top=row(j);
            height+=mul(amp,top+mul(row(j+1)-top,frac(y)));
            amp=mul(amp,fixed(&terrain["reliefRough"]));
        }
        height=height.clamp(fixed(w.get("grid","surfaceElevationMinM")),fixed(w.get("grid","surfaceElevationMaxM")));
        self.columns.borrow_mut().insert(pos,Some(height));
        Some(height)
    }
    pub fn ground(&self,p:XY)->i64{self.height(p).unwrap().div_euclid(fixed(self.world.get("grid","storeyM")))}
    pub fn height(&self,p:XY)->Option<i64>{
        let raw=self.raw(p)?;
        let cell=p.map(|x|x.div_euclid(self.side));
        let Some(id)=self.water.get(self.owner(cell)?) else{return Some(raw)};
        let Some(h)=self.beds.get(id).and_then(|m|m.get(&cell)) else{return Some(raw)};
        Some(raw-self.raw(self.center(cell))?+h)
    }
    pub fn class(&self,p:XY)->Option<(&str,bool)>{
        let owner=self.owner(p)?;
        let w=self.world;
        let terrain=&w.table("place")[owner]["terrain"];
        let water=self.water.get(owner).map(|id|&w.table("place")[id]["waterKind"]);
        let mut best=None;
        for (k,v) in obj(w.vocab("cellclass")){
            let wet=!list(&v["waterAny"]).is_empty();
            if !list(&v["terrains"]).contains(terrain)||wet&&!water.is_some_and(|m|list(&v["waterAny"]).contains(m)){continue;}
            if let Some(range)=v["slopeRange"].as_array(){
                let [x,y]=p;
                let h=self.height(self.center(p))?;
                let mut rise=0;
                for n in [[x+1,y],[x-1,y],[x,y-1],[x,y+1]]{
                    if self.owner(n).is_some(){rise=rise.max((self.height(self.center(n))?-h).abs());}
                }
                let slope=ratio(rise,w.scale,self.span).min(w.scale);
                if slope<fixed(&range[0])||slope>fixed(&range[1]){continue;}
            }
            let rank=int(&v["priority"]);
            if best.is_none_or(|(r,_,_)|rank>r){best=Some((rank,k.as_str(),wet));}
        }
        best.map(|(_,c,wet)|(c,wet))
    }
}

impl Grid<'_>{
    pub fn channels(&self)->Table<Vec<XY>>{
        self.water.values().filter_map(|k|{
            let place=&self.world.table("place")[k];
            if self.world.vocab("water")[text(&place["waterKind"])]["flowing"]!=true{return None;}
            let path=list(&place["boundary"]).iter().map(|p|[int(&p["x"]),int(&p["y"])]).collect();
            Some((k.clone(),path))
        }).collect()
    }
    pub fn beds(&mut self,channels:&Table<Vec<XY>>,needed:&BTreeSet<String>){
        let mut remaining=needed.clone();
        loop{
            let prev=remaining.len();
            for id in channels.keys(){
                if self.world.table("place")[id]["downstream"].as_str().is_some_and(|s|remaining.contains(s)){
                    remaining.insert(id.clone());
                }
            }
            if remaining.len()==prev{break;}
        }
        while !remaining.is_empty(){
            let upstream=|id:&str|channels.keys().filter(|k|self.world.table("place")[*k]["downstream"]==id).cloned().collect::<Vec<_>>();
            let id=remaining.iter().find(|k|upstream(k).iter().all(|p|!remaining.contains(p))).expect("downstream cycle").clone();
            remaining.remove(&id);
            let Some(path)=channels.get(&id) else{continue};
            let mut height:Vec<_>=path.iter().map(|&p|self.raw(self.center(p)).expect("missing channel elevation")).collect();
            for source in upstream(&id){
                let points:BTreeSet<_>=channels[&source].iter().copied().collect();
                let j=path.iter().position(|&[x,y]|[[x+1,y],[x-1,y],[x,y+1],[x,y-1]].iter().any(|p|points.contains(p)))
                    .unwrap_or_else(||path.iter().enumerate().min_by_key(|(_,p)|points.iter()
                        .map(|q|(p[0]-q[0]).abs()+(p[1]-q[1]).abs()).min()).unwrap().0);
                height[j]=height[j].min(*self.beds[&source].values().min().unwrap());
            }
            let mut bed=BTreeMap::new();
            let mut bottom=i64::MAX;
            for (&p,h) in path.iter().zip(height){
                bottom=bottom.min(h);
                bed.entry(p).or_insert(bottom);
            }
            self.beds.insert(id,bed);
        }
    }
}

impl World<'_>{
    pub(super) fn grid_input(&self,space:&Value)->Value{
        let world=self;
        let side=fixed(self.get("grid","regionCellM"))/fixed(self.get("grid","cellM"));
        let p=world.table("place");
        let mut children:Table<Vec<&str>>=Table::new();
        let mut occupied:Table<BTreeSet<[i64;3]>>=Table::new();
        for (id,r) in obj(p){
            let Some(parent)=r["parent"].as_str() else{continue};
            if world.has(id,"roleFacility"){
                for [x,y] in self.plan(id){
                    occupied.entry(parent.to_owned()).or_default().insert([int(&r["anchor"]["w"]),x.div_euclid(side),y.div_euclid(side)]);
                }
            }else if !world.has(id,"roleVolume"){children.entry(parent.to_owned()).or_default().push(id);}
        }
        let mut stack=vec![text(&space["root"])];
        let mut rows=vec![];
        while let Some(id)=stack.pop(){
            let r=&p[id];
            let flowing=r["waterKind"].as_str().is_some_and(|k|world.vocab("water")[k]["flowing"]==true);
            rows.push(json!({"id":id,"parent":r["parent"],"coord":r["coord"],"targetAreaM2":r["targetAreaM2"],
                "boundary":r["boundary"],"flowing":flowing,"occupied":occupied.remove(id).unwrap_or_default()}));
            if let Some(cs)=children.get(id){stack.extend(cs.iter().rev().copied());}
        }
        let input=json!({"algoVersion":2,"regionCellM":world.get("grid","regionCellM"),"spaces":[space],"rows":rows});
        input
    }
    pub(super) fn geometry(&self,space:&Value,runs:&[[i64;4]],names:&[String])->Table<[i64;7]>{
        let world=self;
        let b=&space["box"];
        let (left,low)=(int(&b["x0"]),int(&b["y0"]));
        let right=left+int(&b["cellsX"]);
        let (mut x,mut y)=(left,low);
        let mut sums:Table<[i64;7]>=Table::new();
        for &[ry,rx,len,i] in runs{
            assert!(len>0&&rx==x&&ry==y&&rx+len<=right);
            for k in world.chain(&names[i as usize]){
                let t=sums.entry(k.to_owned()).or_insert([0,0,0,x,y,x,y]);
                t[0]+=len;t[1]+=len*(2*x+len);t[2]+=len*(2*y+1);
                t[3]=t[3].min(x);t[4]=t[4].min(y);t[5]=t[5].max(x+len);t[6]=t[6].max(y+1);
            }
            x+=len;
            if x==right{x=left;y+=1;}
        }
        assert_eq!((x,y),(left,low+int(&b["cellsY"])));
        sums
    }
    pub fn plan(&self,id:&str)->Vec<XY>{
        let r=&self.table("place")[id];
        let a=&r["anchor"];
        let steps=int(self.get("facility","blueprintRotationSteps"));
        let turns=int(&r["facing"])*steps/int(self.get("grid","facingDirections"));
        let mut cells=vec![];
        for u in 0..int(&r["planCells"]["widthCells"]){
            for v in 0..int(&r["planCells"]["depthCells"]){
                let (mut x,mut y)=(u,-v);
                for _ in 0..turns{(x,y)=(y,-x);}
                cells.push([int(&a["x"])+x,int(&a["y"])+y]);
            }
        }
        cells
    }
}
