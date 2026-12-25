use super::{digest,ensure,radix,Context,Error,world::*};
use serde_json::{Value,json};
use std::collections::{BTreeMap,BTreeSet,HashMap};
use crate::body::Table;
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
    pub fn read(world:&'a World<'a>,doc:&'a Value)->Result<Self,Error>{
        let header=&doc["header"];
        let w=header.field("space",|s|s.int("w")).at("header")?;
        let space=world.dim("place")?.list("gridSpaces").at("place")?.iter().find(|s|s["w"]==w).ok_or_else(||format!("unknown grid space {w}"))?;
        let root=space.text("root").at("place.gridSpaces")?;
        let base=digest(format!("{}|grid|{root}|0|grid_relief",world.seed));
        let cell=world.size("grid","cellM")?;
        let span=world.size("grid","regionCellM")?;
        ensure(span==header.fixed("regionCellM").at("header")?,"header: regionCellM differs from grid.regionCellM")?;
        ensure(span%cell==0,"grid.regionCellM: expected a multiple of grid.cellM")?;
        let names:Vec<String>=serde_json::from_value(doc["rows"].clone()).at("rows")?;
        let runs:Vec<[i64;4]>=serde_json::from_value(doc["runs"].clone()).at("runs")?;
        let regions=&doc["regions"];
        let mut controls=vec![];
        let mut water=Table::new();
        for (id,r) in obj(regions).at("regions")?{
            if id==root{continue;}
            let center=r.field("centroid",|c|Ok([fixed(&c[0])?,fixed(&c[1])?])).at(format_args!("regions.{id}"))?;
            let place=world.row("place",id).at("regions")?;
            let anchor=if place["anchorElevationM"].is_number(){Some(place.fixed("anchorElevationM").at(format_args!("place.{id}"))?)}else{None};
            controls.push((center,anchor));
            for name in world.chain(id)?{
                if world.has(name,"roleWaterbody")?&&regions.get(name).is_some(){water.insert(id.clone(),name.to_owned());break;}
            }
        }
        let grid=Self{w,side:span/cell,world,runs,names,regions,controls,base,span,cell,water,
            beds:Table::new(),columns:RefCell::new(HashMap::new())};
        grid.validate(doc,space)?;
        Ok(grid)
    }

    fn validate(&self,doc:&Value,space:&Value)->Result<(),Error>{
        let world=self.world;
        let input=world.grid_input(space)?;
        ensure(doc["header"]["inputDigest"]==digest(serde_json::to_vec(&input)?),"stale grid：请在云端仓库根目录运行 node tools/bake/build-grid.mjs，再执行 npm run day0")?;
        let sums=world.geometry(space,&self.runs,&self.names)?;
        ensure(sums.len()==obj(self.regions)?.len(),"regions: count differs from runs")?;
        for (id,[n,sx,sy,l,b,r,t]) in sums{
            let row=&self.regions[&id];
            let check=||{
                ensure(row["cells"]==n,format_args!("cells: expected {n}, found {}",row["cells"]))?;
                ensure(row["bbox"]==json!([l,b,r,t]),format_args!("bbox: expected {:?}, found {}",[l,b,r,t],row["bbox"]))?;
                ensure(row.int("areaM2")?==n*(self.span/world.scale).pow(2),"areaM2: differs from cells")?;
                row.field("centroid",|c|{
                    for (i,s) in [sx,sy].into_iter().enumerate(){ensure(fixed(&c[i])?==ratio(s,self.span,2*n)?,"differs from cells")?;}
                    Ok(())
                })
            };
            check().at(format_args!("regions.{id}"))?;
        }
        Ok(())
    }
    pub fn owner(&self,[x,y]:XY)->Option<&str>{
        let i=self.runs.partition_point(|r|(r[0],r[1])<=(y,x)).checked_sub(1)?;
        let &[ry,rx,n,row]=self.runs.get(i)?;
        if y!=ry||x>=rx+n{return None;}
        self.names.get(row as usize).map(String::as_str)
    }
    pub fn center(&self,pos:XY)->XY{pos.map(|x|x*self.side+self.side/2)}
    fn raw(&self,pos:XY)->Result<Option<i64>,Error>{
        if let Some(h)=self.columns.borrow().get(&pos){return Ok(*h);}
        let w=self.world;
        let Some(owner)=self.owner(pos.map(|x|x.div_euclid(self.side))) else{return Ok(None)};
        let kind=w.row("place",owner)?.text("terrain").at(format_args!("place.{owner}"))?;
        let terrain=w.term("terrain",kind).at(format_args!("place.{owner}"))?;
        let [x,y]=pos.map(|v|v*self.cell);
        let k=w.read_rule("grid","heightCtrlK",|v|{
            let n=int(v)?;
            ensure(n>0,format_args!("expected positive integer, found {n}"))?;
            Ok(usize::try_from(n)?.min(self.controls.len()))
        })?;
        let mut near=Vec::with_capacity(k+1);
        for (i,&([a,b],h)) in self.controls.iter().enumerate(){
            let d=i128::from(a-x).pow(2)+i128::from(b-y).pow(2);
            let slot=near.partition_point(|&(dist,_,_)|dist<=d);
            if slot<k{near.insert(slot,(d,i,h));near.truncate(k);}
        }
        let Some(mut height)=elevation(&near) else{return Ok(None)};
        let mut amp=terrain.fixed("reliefM").at(format_args!("terrain.{kind}"))?;
        let octaves=w.read_rule("grid","reliefOctaves",int)?;
        for octave in 0..octaves{
            let step=u32::try_from(octave).ok().and_then(|n|self.span.checked_shr(n)).filter(|&n|n>0)
                .ok_or_else(||format!("grid.reliefOctaves: too many octaves {octaves}"))?;
            let (i,j)=(x.div_euclid(step),y.div_euclid(step));
            let frac=|n:i64|ratio(n.rem_euclid(step),w.scale,step);
            let corner=|a:i64,b:i64|{
                let hash=digest(format!("{}|[{},{a},{b},{octave}]",self.base,self.w));
                ((radix(&hash,w.digits)*2*w.scale as u128)>>(4*w.digits)) as i64-w.scale
            };
            let row=|b|{let a=corner(i,b);Ok::<_,Error>(a+mul(corner(i+1,b)-a,frac(x)?)?)};
            let top=row(j)?;
            height+=mul(amp,top+mul(row(j+1)?-top,frac(y)?)?)?;
            amp=mul(amp,terrain.fixed("reliefRough").at(format_args!("terrain.{kind}"))?)?;
        }
        height=clamp(height,w.read_rule("grid","surfaceElevationMinM",fixed)?,w.read_rule("grid","surfaceElevationMaxM",fixed)?)
            .at("grid.surfaceElevationMinM")?;
        self.columns.borrow_mut().insert(pos,Some(height));
        Ok(Some(height))
    }
    pub fn ground(&self,p:XY)->Result<i64,Error>{
        let height=self.height(p)?.ok_or_else(||format!("no elevation at {p:?}"))?;
        Ok(height.div_euclid(self.world.size("grid","storeyM")?))
    }
    pub fn height(&self,p:XY)->Result<Option<i64>,Error>{
        let Some(raw)=self.raw(p)? else{return Ok(None)};
        let cell=p.map(|x|x.div_euclid(self.side));
        let bed=self.owner(cell).and_then(|id|self.water.get(id)).and_then(|id|self.beds.get(id)).and_then(|m|m.get(&cell));
        let Some(h)=bed else{return Ok(Some(raw))};
        Ok(self.raw(self.center(cell))?.map(|center|raw-center+h))
    }
    pub fn class(&self,p:XY)->Result<Option<(&str,bool)>,Error>{
        let Some(owner)=self.owner(p) else{return Ok(None)};
        let w=self.world;
        let terrain=&w.row("place",owner)?["terrain"];
        let water=match self.water.get(owner){Some(id)=>Some(&w.row("place",id)?["waterKind"]),None=>None};
        let mut best=None;
        for (k,v) in obj(w.vocab("cellclass")?)?{
            let place=format!("cellclass.{k}");
            let kinds=v.list("waterAny").at(&place)?;
            let wet=!kinds.is_empty();
            if !v.list("terrains").at(&place)?.contains(terrain)||wet&&!water.is_some_and(|m|kinds.contains(m)){continue;}
            if v["slopeRange"].is_array(){
                let [lo,hi]=v.field("slopeRange",|r|Ok([fixed(&r[0])?,fixed(&r[1])?])).at(&place)?;
                let [x,y]=p;
                let Some(h)=self.height(self.center(p))? else{return Ok(None)};
                let mut rise=0;
                for n in [[x+1,y],[x-1,y],[x,y-1],[x,y+1]]{
                    if self.owner(n).is_some(){
                        let Some(near)=self.height(self.center(n))? else{return Ok(None)};
                        rise=rise.max((near-h).abs());
                    }
                }
                let slope=ratio(rise,w.scale,self.span)?.min(w.scale);
                if slope<lo||slope>hi{continue;}
            }
            let rank=v.int("priority").at(&place)?;
            if best.is_none_or(|(r,_,_)|rank>r){best=Some((rank,k.as_str(),wet));}
        }
        Ok(best.map(|(_,c,wet)|(c,wet)))
    }
}

impl Grid<'_>{
    pub fn channels(&self)->Result<Table<Vec<XY>>,Error>{
        let mut channels=Table::new();
        for k in self.water.values(){
            let place=self.world.row("place",k)?;
            let read=||{
                if self.world.term("water",place.text("waterKind")?)?["flowing"]!=true{return Ok(None);}
                place.list("boundary")?.iter().map(|p|Ok([p.int("x")?,p.int("y")?])).collect::<Result<Vec<_>,Error>>().at("boundary").map(Some)
            };
            if let Some(path)=read().at(format_args!("place.{k}"))?{channels.insert(k.clone(),path);}
        }
        Ok(channels)
    }
    pub fn beds(&mut self,channels:&Table<Vec<XY>>,needed:&BTreeSet<String>)->Result<(),Error>{
        let places=self.world.table("place")?;
        let mut remaining=needed.clone();
        loop{
            let prev=remaining.len();
            for id in channels.keys(){
                if places[id]["downstream"].as_str().is_some_and(|s|remaining.contains(s)){
                    remaining.insert(id.clone());
                }
            }
            if remaining.len()==prev{break;}
        }
        while !remaining.is_empty(){
            let upstream=|id:&str|channels.iter().filter(|(k,_)|places[*k]["downstream"]==id).collect::<Vec<_>>();
            let id=remaining.iter().find(|k|upstream(k).iter().all(|(p,_)|!remaining.contains(*p)))
                .ok_or_else(||format!("place: downstream cycle {remaining:?}"))?.clone();
            remaining.remove(&id);
            let Some(path)=channels.get(&id) else{continue};
            let mut height=path.iter().map(|&p|self.raw(self.center(p))?.ok_or_else(||format!("place.{id}: missing channel elevation {p:?}").into()))
                .collect::<Result<Vec<_>,Error>>()?;
            for (source,cells) in upstream(&id){
                let points:BTreeSet<_>=cells.iter().copied().collect();
                let j=path.iter().position(|&[x,y]|[[x+1,y],[x-1,y],[x,y+1],[x,y-1]].iter().any(|p|points.contains(p)))
                    .or_else(||path.iter().enumerate().min_by_key(|(_,p)|points.iter()
                        .map(|q|(p[0]-q[0]).abs()+(p[1]-q[1]).abs()).min()).map(|(j,_)|j));
                let bottom=self.beds.get(source).and_then(|bed|bed.values().min());
                let (Some(h),Some(bottom))=(j.and_then(|j|height.get_mut(j)),bottom)
                    else{return Err(format!("place.{id}: boundary: no channel cells to join {source}").into())};
                *h=(*h).min(*bottom);
            }
            let mut bed=BTreeMap::new();
            let mut bottom=i64::MAX;
            for (&p,h) in path.iter().zip(height){
                bottom=bottom.min(h);
                bed.entry(p).or_insert(bottom);
            }
            self.beds.insert(id,bed);
        }
        Ok(())
    }
}

impl World<'_>{
    pub(super) fn grid_input(&self,space:&Value)->Result<Value,Error>{
        let world=self;
        let side=self.size("grid","regionCellM")?/self.size("grid","cellM")?;
        ensure(side>0,"grid.regionCellM: smaller than grid.cellM")?;
        let [left,low,width,height]=self.extent(space)?;
        let mut children:Table<Vec<&str>>=Table::new();
        let mut occupied:Table<BTreeSet<[i64;3]>>=Table::new();
        for (id,r) in obj(world.table("place")?)?{
            let Some(parent)=r["parent"].as_str() else{continue};
            if world.has(id,"roleFacility")?{
                let w=r.field("anchor",|a|a.int("w")).at(format_args!("place.{id}"))?;
                for [x,y] in self.plan(id)?{
                    let (rx,ry)=(x.div_euclid(side),y.div_euclid(side));
                    ensure(space["w"]!=w||(left..left+width).contains(&rx)&&(low..low+height).contains(&ry),
                        format_args!("place.{id}: anchor: building outside grid at region [{rx},{ry}]"))?;
                    occupied.entry(parent.to_owned()).or_default().insert([w,rx,ry]);
                }
            }else if !world.has(id,"roleVolume")?{children.entry(parent.to_owned()).or_default().push(id);}
        }
        let mut stack=vec![space.text("root").at("place.gridSpaces")?];
        let mut rows=vec![];
        while let Some(id)=stack.pop(){
            let r=world.row("place",id)?;
            let flowing=match r["waterKind"].as_str(){Some(k)=>world.term("water",k).at(format_args!("place.{id}"))?["flowing"]==true,None=>false};
            rows.push(json!({"id":id,"parent":r["parent"],"coord":r["coord"],"targetAreaM2":r["targetAreaM2"],
                "boundary":r["boundary"],"flowing":flowing,"occupied":occupied.remove(id).unwrap_or_default()}));
            if let Some(cs)=children.get(id){stack.extend(cs.iter().rev().copied());}
        }
        Ok(json!({"algoVersion":2,"regionCellM":world.get("grid","regionCellM")?,"spaces":[space],"rows":rows}))
    }
    // 格空间的左下角与宽高。宽高须为正，边界不得越出整数范围。
    pub(super) fn extent(&self,space:&Value)->Result<[i64;4],Error>{
        space.field("box",|b|{
            let [x,y,w,h]=[b.int("x0")?,b.int("y0")?,b.int("cellsX")?,b.int("cellsY")?];
            ensure(w>0&&h>0,format_args!("expected positive cellsX and cellsY, found {w} and {h}"))?;
            ensure(x.checked_add(w).is_some()&&y.checked_add(h).is_some()&&w.checked_mul(h).is_some(),"extent out of range")?;
            Ok([x,y,w,h])
        }).at("place.gridSpaces")
    }
    pub(super) fn geometry(&self,space:&Value,runs:&[[i64;4]],names:&[String])->Result<Table<[i64;7]>,Error>{
        let world=self;
        let [left,low,width,height]=self.extent(space)?;
        let right=left+width;
        let (mut x,mut y)=(left,low);
        let mut sums:Table<[i64;7]>=Table::new();
        for (at,&[ry,rx,len,i]) in runs.iter().enumerate(){
            ensure(rx==x&&ry==y&&len>0&&len<=right-x,format_args!("runs.{at}: expected a run from [{y},{x}] within {right}, found [{ry},{rx},{len}]"))?;
            let name=usize::try_from(i).ok().and_then(|i|names.get(i)).ok_or_else(||format!("runs.{at}: unknown region index {i}"))?;
            for k in world.chain(name)?{
                let t=sums.entry(k.to_owned()).or_insert([0,0,0,x,y,x,y]);
                t[0]+=len;t[1]+=len*(2*x+len);t[2]+=len*(2*y+1);
                t[3]=t[3].min(x);t[4]=t[4].min(y);t[5]=t[5].max(x+len);t[6]=t[6].max(y+1);
            }
            x+=len;
            if x==right{x=left;y+=1;}
        }
        ensure((x,y)==(left,low+height),format_args!("runs: stop at [{y},{x}] before filling the grid"))?;
        Ok(sums)
    }
    // 蓝图朝向换算成旋转步数。
    pub fn turns(&self,facing:i64)->Result<i64,Error>{
        ratio(facing,self.read_rule("facility","blueprintRotationSteps",int)?,self.read_rule("grid","facingDirections",int)?).at("grid.facingDirections")
    }
    pub fn plan(&self,id:&str)->Result<Vec<XY>,Error>{self.footprint(self.row("place",id)?).at(format_args!("place.{id}"))}
    fn footprint(&self,r:&Value)->Result<Vec<XY>,Error>{
        let turns=self.turns(r.int("facing")?)?;
        let [ax,ay]=r.field("anchor",|a|Ok([a.int("x")?,a.int("y")?]))?;
        let [width,depth]=r.field("planCells",|p|Ok([p.int("widthCells")?,p.int("depthCells")?]))?;
        ensure(width>0&&depth>0,format_args!("planCells: expected positive size, found {width}x{depth}"))?;
        let mut cells=vec![];
        for u in 0..width{
            for v in 0..depth{
                let (mut x,mut y)=(u,-v);
                for _ in 0..turns{(x,y)=(y,-x);}
                cells.push([ax.checked_add(x).ok_or("anchor: x out of range")?,ay.checked_add(y).ok_or("anchor: y out of range")?]);
            }
        }
        Ok(cells)
    }
}
