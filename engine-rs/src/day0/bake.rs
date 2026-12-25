//! 区域足迹。与开局共用建筑占格、划分输入、几何和定点运算。
//! 显式边界先占格，未画边界的兄弟按代号轮流扩一格，距离相同按 x、y 排序。
use super::{Day0, Context, Error, digest, ensure, load_rules, world::*, grid::XY};
use crate::body::Table;
use serde_json::Value;
use std::{cmp::Reverse, collections::{BTreeSet,BinaryHeap,HashSet,HashMap}, fmt::Write, fs, path::Path};

const DIRECTIONS:[XY;4]=[[1,0],[-1,0],[0,1],[0,-1]];
struct Plan<'a>{
    w:i64, x:i64, y:i64, width:i64, height:i64, span:i64,
    rows:Table<&'a Value>, children:Table<Vec<String>>,
    names:Vec<String>, owner:Vec<u32>,
}
struct Frontier{
    i:u32, seed:XY, target:i64, pending:i64,
    next:BinaryHeap<Reverse<(i64,XY)>>,
}
fn boundary(row:&Value)->Option<&Vec<Value>>{row["boundary"].as_array().filter(|a|!a.is_empty())}

impl Plan<'_>{
    fn index(&self,[x,y]:XY)->Option<usize>{
        let (x,y)=(x.checked_sub(self.x)?,y.checked_sub(self.y)?);
        ((0..self.width).contains(&x)&&(0..self.height).contains(&y)).then(||(y*self.width+x) as usize)
    }
    fn row(&self,id:&str)->Result<&Value,Error>{lookup(&self.rows,"region",id).copied()}
    fn seed(&self,id:&str)->Result<XY,Error>{
        self.row(id)?.field("coord",|c|Ok([c.fixed("x")?.div_euclid(self.span),c.fixed("y")?.div_euclid(self.span)])).at(format_args!("place.{id}"))
    }
    fn occupied(&self,id:&str)->Result<Vec<XY>,Error>{
        self.row(id)?.list("occupied").at(id)?.iter().filter(|a|a[0]==self.w).map(|a|Ok([int(&a[1])?,int(&a[2])?])).collect()
    }
    fn cover(&self,id:&str,required:&mut BTreeSet<XY>)->Result<(),Error>{
        required.extend(self.occupied(id)?);
        for child in self.children.get(id).into_iter().flatten(){
            if boundary(self.row(child)?).is_none(){required.insert(self.seed(child)?);}
            self.cover(child,required)?;
        }
        Ok(())
    }
    fn settle(&mut self,me:u32,size:i64)->Result<(),Error>{
        let id=self.names[me as usize].clone();
        let mut blocked=HashSet::new();
        for p in self.occupied(&id)?{
            let k=self.index(p).ok_or_else(||format!("place.{id}: building outside grid {p:?}"))?;
            ensure(self.owner[k]==me,format_args!("place.{id}: building outside parent {p:?}"))?;
            blocked.insert(k);
        }
        let Some(children)=self.children.get(&id).cloned() else{return Ok(())};
        let base=self.names.len() as u32;
        self.names.extend(children.iter().cloned());
        let mut counts=vec![0i64;children.len()];
        let mut free=size-blocked.len() as i64;
        for (j,child) in children.iter().enumerate(){
            let n=self.enclose(child,base+j as u32,me,&blocked).at(format_args!("place.{child}: boundary"))?;
            counts[j]=n;
            free-=n;
        }
        let area=mul(self.span,self.span)?;
        ensure(area>0,"grid.regionCellM: cell area too small")?;
        let mut fronts=vec![];
        for (j,child) in children.iter().enumerate(){
            if counts[j]!=0{continue;}
            let seed=self.seed(child)?;
            let k=self.index(seed).ok_or_else(||format!("place.{child}: coord: seed outside grid {seed:?}"))?;
            ensure(self.owner[k]==me&&!blocked.contains(&k),format_args!("place.{child}: coord: seed overlap or outside parent {id}"))?;
            let i=base+j as u32;
            self.owner[k]=i;
            counts[j]=1;
            let row=self.row(child)?;
            let target=if row["targetAreaM2"].is_number(){
                row.fixed("targetAreaM2")?.checked_add(area-1).map(|n|(n/area).max(1)).ok_or("out of range").at(format_args!("place.{child}: targetAreaM2"))?
            }else{0};
            free-=target;
            fronts.push(Frontier{i,seed,target,pending:0,next:BinaryHeap::new()});
        }
        let unassigned=fronts.iter().filter(|g|g.target==0).count() as i64;
        let mut reserved=HashMap::new();
        for g in &mut fronts{
            if g.target==0{g.target=(free/unassigned).max(1);}
            let mut cells=BTreeSet::new();
            self.cover(&self.names[g.i as usize],&mut cells)?;
            for p in cells{
                let k=self.index(p).ok_or_else(||format!("place.{id}: descendant outside grid {p:?}"))?;
                if self.owner[k]==g.i{continue;}
                ensure(self.owner[k]==me&&!blocked.contains(&k)&&reserved.insert(k,g.i).is_none(),
                    format_args!("place.{id}: overlapping descendant reservation {p:?}"))?;
                g.pending+=1;
            }
        }
        let open=|p:&Self,k:usize,i:u32|p.owner[k]==me&&!blocked.contains(&k)&&reserved.get(&k).is_none_or(|&v|v==i);
        let enqueue=|p:&Self,g:&mut Frontier,[x,y]:XY|{
            for [dx,dy] in DIRECTIONS{
                let q=[x+dx,y+dy];
                if p.index(q).is_some_and(|k|open(p,k,g.i)){
                    let d=(q[0]-g.seed[0]).pow(2)+(q[1]-g.seed[1]).pow(2);
                    g.next.push(Reverse((d,q)));
                }
            }
        };
        for g in &mut fronts{let seed=g.seed;enqueue(self,g,seed);}
        loop{
            let mut moved=false;
            for g in &mut fronts{
                let n=&mut counts[(g.i-base) as usize];
                if *n>=g.target&&g.pending==0{continue;}
                while let Some(Reverse((_,p)))=g.next.pop(){
                    let Some(k)=self.index(p).filter(|&k|open(self,k,g.i)) else{continue};
                    self.owner[k]=g.i;
                    *n+=1;
                    if reserved.contains_key(&k){g.pending-=1;}
                    enqueue(self,g,p);
                    moved=true;break;
                }
            }
            if !moved{break;}
        }
        ensure(fronts.iter().all(|g|g.pending==0),format_args!("place.{id}: unreachable descendant"))?;
        for (j,n) in counts.into_iter().enumerate(){self.settle(base+j as u32,n)?;}
        Ok(())
    }
    // 把显式边界写进占格，返回占到的格数。没画边界的留待轮流扩格。
    fn enclose(&mut self,child:&str,i:u32,me:u32,blocked:&HashSet<usize>)->Result<i64,Error>{
        let r=*lookup(&self.rows,"region",child)?;
        let Some(entries)=boundary(r) else{return Ok(0)};
        let flowing=r["flowing"]==true;
        let rect=entries.iter().next().is_some_and(|e|e.get("x0").is_some());
        ensure(!flowing||!rect,"flowing water needs ordered cells")?;
        let mut count=0;
        let mut boxes=vec![];
        for e in entries{
            let [l,b,h,t]=if rect{[e.int("x0")?,e.int("y0")?,e.int("x1")?,e.int("y1")?]}
                else{let [x,y]=[e.int("x")?,e.int("y")?];[x,y,x.saturating_add(1),y.saturating_add(1)]};
            ensure(l<h&&b<t,format_args!("expected x0<x1 and y0<y1, found [{l},{b},{h},{t}]"))?;
            ensure(self.index([l,b]).is_some()&&self.index([h-1,t-1]).is_some(),format_args!("outside grid [{l},{b},{h},{t}]"))?;
            if flowing&&!boxes.is_empty(){
                ensure(DIRECTIONS.iter().any(|[dx,dy]|self.index([l+dx,b+dy]).is_some_and(|k|self.owner[k]==i)),
                    format_args!("E-GRID-WATER-BAND {child}"))?;
            }
            boxes.push([l,b,h,t]);
            for y in b..t{for x in l..h{
                let k=self.index([x,y]).ok_or("outside grid")?;
                let owner=&mut self.owner[k];
                if rect&&*owner==i{continue;}
                ensure(*owner==me&&!blocked.contains(&k),format_args!("E-GRID-SIBLING-OVERLAP {child} {x} {y}"))?;
                *owner=i;count+=1;
            }}
        }
        // 矩形并集需共边或重叠，只有共角不连通。逐格写法即一格的矩形。
        let mut stack:Vec<_>=boxes.pop().into_iter().collect();
        while let Some([l,b,h,t])=stack.pop(){
            boxes.retain(|&r|{
                let dx=h.min(r[2])-l.max(r[0]);
                let dy=t.min(r[3])-b.max(r[1]);
                if dx>=0&&dy>=0&&dx+dy>0{stack.push(r);false}else{true}
            });
        }
        ensure(boxes.is_empty(),"disconnected")?;
        Ok(count)
    }
}

fn build(w:&World,space:&Value)->Result<String,Error>{
    let input=w.grid_input(space)?;
    let hash=digest(serde_json::to_vec(&input)?);
    let root=space.text("root")?;
    let [x,y,width,height]=w.extent(space)?;
    let mut owner=vec![];
    let cells=usize::try_from(width*height)?;
    owner.try_reserve_exact(cells).at("place.gridSpaces: box")?;
    owner.resize(cells,0);
    let mut p=Plan{w:space.int("w")?,x,y,width,height,span:w.size("grid","regionCellM")?,
        rows:Table::new(),children:Table::new(),names:vec![root.into()],owner};
    for row in input.list("rows")?{
        let id=row.text("id")?;
        ensure(p.rows.insert(id.into(),row).is_none(),format_args!("duplicate region {id}"))?;
        if let Some(parent)=row["parent"].as_str(){p.children.entry(parent.into()).or_default().push(id.into());}
    }
    p.settle(0,width*height)?;
    let mut runs=vec![];
    for (j,line) in p.owner.chunks_exact(width as usize).enumerate(){
        let mut k=0;
        while k<line.len(){
            let i=line[k];
            let start=k;
            while k<line.len()&&line[k]==i{k+=1;}
            runs.push([y+j as i64,x+start as i64,(k-start) as i64,i as i64]);
        }
    }
    let sums=w.geometry(space,&runs,&p.names)?;
    let mut out=format!("{{\n \"header\": {{\"inputDigest\":\"{hash}\",\"algoVersion\":{},\"space\":{{\"w\":{},\"x0\":{x},\"y0\":{y},\"cellsX\":{width},\"cellsY\":{height}}},\"regionCellM\":{}}},\n \"rows\": [\n",input["algoVersion"],p.w,input["regionCellM"]);
    let names=p.names.iter().map(serde_json::to_string).collect::<Result<Vec<_>,_>>()?;
    for (j,id) in names.iter().enumerate(){
        if j>0{out.push_str(",\n");}
        write!(out,"  {id}")?;
    }
    out.push_str("\n ],\n \"runs\": [\n");
    for (j,run) in runs.iter().enumerate(){
        if j>0{out.push_str(",\n");}
        write!(out,"  {}",serde_json::to_string(run)?)?;
    }
    out.push_str("\n ],\n \"regions\": {\n");
    let decimal=|v:i64|(v as f64/w.scale as f64).to_string();
    for (j,(id,name)) in p.names.iter().zip(&names).enumerate(){
        if j>0{out.push_str(",\n");}
        let [n,sx,sy,l,b,r,t]=*lookup(&sums,"region",id)?;
        let [cx,cy]=[decimal(ratio(sx,p.span,2*n)?),decimal(ratio(sy,p.span,2*n)?)];
        let area=decimal(n*mul(p.span,p.span)?);
        write!(out,"  {}: {{\"cells\":{n},\"bbox\":[{l},{b},{r},{t}],\"centroid\":[{cx},{cy}],\"areaM2\":{area}}}",name)?;
    }
    out.push_str("\n }\n}\n");
    Ok(out)
}

impl Day0{
    pub fn grid(root:&Path,mode:&Path)->Result<(),Error>{
        let (_,rules)=load_rules(root)?;
        let w=World::read(root,&rules)?;
        let dir=root.join("bake");
        let mut files=Table::new();
        for sp in w.dim("place")?.list("gridSpaces").at("place")?{
            let name=format!("grid-w{}.json",sp.int("w").at("place.gridSpaces")?);
            if files.insert(name,build(&w,sp).at("grid")?).is_some(){return Err("duplicate grid space".into());}
        }
        if files.is_empty(){return Err("missing grid space".into());}
        if mode==Path::new("--write"){fs::create_dir_all(&dir)?;}
        for entry in fs::read_dir(&dir)?{
            let name=entry?.file_name().to_string_lossy().into_owned();
            if name.starts_with("grid-w")&&name.ends_with(".json")&&!files.contains_key(&name){
                return Err(format!("多余的格空间文件 {name}，请核对 world 数据").into());
            }
        }
        for (name,output) in files{
            let path=dir.join(&name);
            if mode==Path::new("--check"){
                let bytes=fs::read(&path)?;
                if bytes!=output.as_bytes(){
                    let at=bytes.iter().zip(output.bytes()).position(|(a,b)|*a!=b).unwrap_or(bytes.len().min(output.len()));
                    return Err(format!("{name} 第 {at} 字节起不一致，请运行 node tools/bake/build-grid.mjs 重建").into());
                }
            }else if mode==Path::new("--write"){fs::write(path,&output)?;}
            else{return Err("expected --check or --write".into());}
            println!("grid {name} {} bytes {}",output.len(),digest(&output));
        }
        Ok(())
    }
}
