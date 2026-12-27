//! Static geography is baked once. Only the observer's existing bearings, local
//! occupants and visible quotes can add names or live information to the map.
use crate::{capability::LocalActorView,data::{Cell,County,Place},game::Game,index::Site,
    ledger::{Refusal,DENIED},view::SubjectiveView};
use serde_json::{json,Value};
use std::{cmp::Reverse,collections::{BinaryHeap,BTreeMap,BTreeSet,HashMap}};

type Point=[i64;2];

// (报价所在地, 报价号, 仍有效挂单的挂单人)。只收本地的，按挂单人归拢，各自保持原次序。
fn listings_by_maker<'m,'q>(site:&str,quotes:impl Iterator<Item=(&'q str,&'q str,Option<&'m str>)>)->BTreeMap<&'m str,Vec<&'q str>>{
    let mut by:BTreeMap<&str,Vec<&str>>=BTreeMap::new();
    for (place,id,maker) in quotes{
        if let Some(maker)=maker.filter(|_|place==site){by.entry(maker).or_default().push(id);}
    }
    by
}

#[cfg(test)]
thread_local!{static EXPANDED:std::cell::Cell<usize>=const{std::cell::Cell::new(0)};}

#[test]
fn separated_dry_banks_do_not_expand(){
    use std::path::Path;
    let mut day=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    let id=c.residents.keys().next().unwrap().clone();
    g.resident_start(&c,BTreeSet::from([id.clone()])).unwrap();
    let town=&c.places[g.actors()[&id].site()].town;
    let n=c.side();
    let banks:Vec<_>=c.outdoors.regions.iter().filter(|(_,i)|&c.places[c.geo.name(**i)].town==town)
        .filter(|([w,x,y],_)|!c.outdoors.footprints.keys().any(|[a,b,d]|a==w&&b.div_euclid(n)==*x&&d.div_euclid(n)==*y))
        .map(|(p,i)|(*p,c.geo.name(*i).to_owned())).collect();
    let ([w,x,y],site)=&banks[0];
    let (other,dest)=banks.iter().find(|([a,b,d],_)|a==w&&(b-x).abs()+(d-y).abs()>1).unwrap();
    // 只保留同一聚落两岸的真实干格，中间地带不可用。
    c.places.get_mut(site).unwrap().dry.push([*w,*x,*y]);
    c.places.get_mut(dest).unwrap().dry.push(*other);
    c.outdoors=crate::travel::Ground::compile(&mut c);
    let pos=Cell{w:*w,x:x*n,y:y*n};
    let v=g.perceive(&c,&id);
    let target=json!({"x":other[1]*n,"y":other[2]*n});
    EXPANDED.set(0);
    assert!(c.footpath(&v,&pos,&target,1).is_err());
    assert_eq!(EXPANDED.get(),0);
    assert!(c.footpath(&v,&pos,&json!({"x":pos.x+1,"y":pos.y}),1).is_ok());
    assert!(EXPANDED.get()>0);
    let centre=Cell{w:*w,x:x*n+n/2,y:y*n+n/2};
    let (land,trail,done)=c.approach(&v,&centre,&target,usize::MAX).unwrap();
    let edge=trail.last().unwrap();
    assert_eq!(land,*site);
    assert!(done);
    assert_eq!(edge.x,(other[1]*n).clamp(x*n,x*n+n-1));
    assert_eq!(edge.y,(other[2]*n).clamp(y*n,y*n+n-1));
    assert!(c.approach(&v,edge,&target,1).is_err());
}

#[test]
fn remote_bridge_and_real_town_pairs(){
    use std::path::Path;
    let mut day=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let n=c.side();
    let mut g=Game::new(&c);
    let ids:Vec<_>=c.residents.keys().cloned().collect();
    g.resident_start(&c,ids.iter().cloned().collect()).unwrap();
    let mut towns=BTreeSet::new();
    let mut rejected=0;
    for id in &ids{
        let v=g.perceive(&c,id);
        let Some(town)=&c.places[v.site].town else{continue};
        if !towns.insert(town.clone()){continue;}
        let mut cells=vec![];
        for (&[w,x,y],&site) in &c.outdoors.regions{
            if c.places[c.geo.name(site)].town.as_ref()!=Some(town){continue;}
            let [x,y]=[x*n+n/2,y*n+n/2];
            if !c.outdoors.footprints.contains_key(&[w,x,y]){cells.push(Cell{w,x,y});}
        }
        let (mut pairs,mut peak)=(0,0);
        for p in &cells{
            if pairs==3{break;}
            let Some(q)=cells.iter().rev().find(|q|p.w==q.w&&(p.x!=q.x||p.y!=q.y)&&
                c.outdoors.connected(n,p.w,[p.x,p.y],[q.x,q.y],None,None)) else{continue};
            EXPANDED.set(0);
            pairs+=1;
            rejected+=usize::from(c.footpath(&v,p,&json!({"x":q.x,"y":q.y}),1).is_err());
            peak=peak.max(EXPANDED.get());
        }
        assert!(pairs>0);
        println!("PATH {town} regions={} pairs={pairs} peak={peak}",cells.len());
    }
    // 取县界外的空白格铺两条长岸，只在北端接一座桥。
    let id=&ids[0];
    let site=g.actors()[id].site().clone();
    let w=g.actors()[id].pos().w;
    let x=c.outdoors.regions.keys().map(|p|p[1]).max().unwrap()+n;
    let p=c.places.get_mut(&site).unwrap();
    for y in 0..=3{p.dry.extend([[w,x,y],[w,x+2,y]]);}
    p.dry.push([w,x+1,3]);
    c.outdoors=crate::travel::Ground::compile(&mut c);
    let v=g.perceive(&c,id);
    let from=Cell{w,x:x*n,y:0};
    let goal=[(x+2)*n,0];
    assert!(c.outdoors.connected(n,w,[from.x,0],goal,None,None));
    EXPANDED.set(0);
    let result=c.footpath(&v,&from,&json!({"x":goal[0],"y":0}),usize::MAX);
    println!("BRIDGE expanded={} other_rejections={rejected}",EXPANDED.get());
    let (_,path,done)=result.unwrap();
    assert!(done&&path.iter().any(|p|p.y==3*n));
    assert_eq!(path.len(),(8*n) as usize);
    assert!(EXPANDED.get()<=c.outdoors.regions.len()*(n*n) as usize);
    assert_eq!(rejected,0);
}

#[test]
fn stall_preview_checks_an_intermediate_site_even_when_the_two_banks_belong_to_the_same_place(){
    use std::path::Path;
    let mut day=crate::day0::Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let id=c.residents.keys().find(|i|c.places[g.actors()[*i].site()].town.is_some()).unwrap().clone();
    let site=g.actors()[&id].site().clone();
    let other=c.places.keys().find(|p|**p!=site&&c.places[*p].town==c.places[&site].town).unwrap().clone();
    let w=g.actors()[&id].pos().w;
    let n=c.side();
    let x=c.outdoors.regions.keys().map(|p|p[1]).max().unwrap()+n;
    c.places.get_mut(&site).unwrap().dry.extend([[w,x,0],[w,x+2,0]]);
    c.places.get_mut(&other).unwrap().dry.push([w,x+1,0]);
    c.outdoors=crate::travel::Ground::compile(&mut c);
    let v=g.perceive(&c,&id);
    let from=Cell{w,x:x*n,y:0};
    let goal=json!({"x":(x+2)*n,"y":0});
    let (end,_,done)=c.footpath(&v,&from,&goal,usize::MAX).unwrap();
    assert!(done&&end==site);
    assert!(c.leaves_by_cell(&v,&from,&goal));
    assert!(!c.leaves_by_cell(&v,&from,&json!({"x":x*n+1,"y":0})));
}

impl County {
    pub(crate) fn side(&self)->i64 {self.parameters.region/self.parameters.metre}

    fn outside(&self,w:i64,[x,y]:Point)->Option<Site>{
        let n=self.side();
        self.outdoors.regions.get(&[w,x.div_euclid(n),y.div_euclid(n)]).copied()
    }

    // Footprints have a facing, no room portals. Use a real perimeter cell
    // facing an open approach. Prefer the centre of the front wall.
    fn facade(&self,p:&Place)->Option<(Point,Point,Point)> {
        let b=p.structure.as_ref()?;
        let w=p.cells.first()?.w;
        let mut lo=[i64::MAX;2];
        let mut hi=[i64::MIN;2];
        for a in &p.cells {
            lo=[lo[0].min(a.x),lo[1].min(a.y)];
            hi=[hi[0].max(a.x),hi[1].max(a.y)];
        }
        let mut doors=vec![];
        for (i,[dx,dy]) in [[0,1],[1,0],[0,-1],[-1,0]].into_iter().enumerate() {
            for a in &p.cells {
                let (x,y)=(a.x+dx,a.y+dy);
                if self.outdoors.footprints.contains_key(&[w,x,y]) || self.outside(w,[x,y]).is_none(){continue;}
                let off=(2*a.x-lo[0]-hi[0]).abs()+(2*a.y-lo[1]-hi[1]).abs();
                doors.push((Some(i as i64)!=b.facing,off,[a.x,a.y]));
            }
        }
        Some((lo,hi,doors.into_iter().min().map_or(lo,|d|d.2)))
    }

    // A* stays in the current jurisdiction. Never cross another house or
    // enter a private dwelling just because its outline is visible.
    pub(crate) fn footpath(&self,v:&SubjectiveView<'_>,pos:&Cell,target:&Value,stride:usize)
        ->Result<(String,Vec<Cell>,bool),Refusal>{
        self.route_to_cell(v,pos,target,stride,false).map(|(id,path,done,_)|(id,path,done))
    }
    pub(crate) fn approach(&self,v:&SubjectiveView<'_>,pos:&Cell,target:&Value,stride:usize)
        ->Result<(String,Vec<Cell>,bool),Refusal>{
        self.route_to_cell(v,pos,target,stride,true).map(|(id,path,done,_)|(id,path,done))
    }
    // 预览复用实际寻路，只报告沿途是否离开，不泄露途经的地点。
    pub(crate) fn leaves_by_cell(&self,v:&SubjectiveView<'_>,pos:&Cell,target:&Value)->bool{
        self.route_to_cell(v,pos,target,0,true).is_ok_and(|(_,_,_,leaves)|leaves)
    }
    fn route_to_cell(&self,v:&SubjectiveView<'_>,pos:&Cell,target:&Value,stride:usize,approach:bool)
        ->Result<(String,Vec<Cell>,bool,bool),Refusal>{
        let town=self.places[v.site].town.as_deref().ok_or(DENIED)?;
        let start=[pos.x,pos.y];
        let mut goal=[target["x"].as_i64().ok_or(DENIED)?,target["y"].as_i64().ok_or(DENIED)?];
        if start==goal{return Err(DENIED);}
        let building=|[x,y]:Point|self.outdoors.footprints.get(&[pos.w,x,y]).copied();
        let origin=building(start);
        if let Some(s)=building(goal).filter(|s|!v.known.contains(s)){
            // A click on an anonymous roof can only lead to the public street.
            // Never resolve its name, interior, or residents for the observer.
            let p=&self.places[self.geo.name(s)];
            if p.town.as_deref()!=Some(town) {return Err(DENIED);}
            let edge=p.cells.iter().flat_map(|p|[[p.x+1,p.y],[p.x-1,p.y],[p.x,p.y+1],[p.x,p.y-1]]);
            goal=edge.filter(|q|building(*q).is_none()&&self.outside(pos.w,*q).is_some())
                .min_by_key(|[x,y]|((x-goal[0]).abs()+(y-goal[1]).abs(),(x-pos.x).abs()+(y-pos.y).abs())).ok_or(DENIED)?;
        }
        let dest=building(goal);
        let site=|p| {
            let s=if let Some(b)=building(p) {
                if Some(b)!=origin && Some(b)!=dest{return None;}
                b
            }else{self.outside(pos.w,p)?};
            (self.places[self.geo.name(s)].town.as_deref()==Some(town)).then_some(s)
        };
        let side=self.side();
        let connected=site(goal).is_some()&&self.outdoors.connected(side,pos.w,start,goal,origin,dest);
        if !connected&&!approach{return Err(DENIED);}
        // 短程仍按米展开。超过一块区域的细格数，改在通行性变化的坐标线上走加权边。
        // 起终点和每条边界两侧都保留，空白矩形内的转角可平移到这些线上，不穿墙或跨水。
        let distance=|[x,y]:Point|i128::from(x.abs_diff(goal[0]))+i128::from(y.abs_diff(goal[1]));
        let mut axes:[Vec<i64>;2]=Default::default();
        for compressed in [false,true]{
            if !connected&&!compressed{continue;}
            let mut budget=(side*side) as usize;
            if compressed{
                for i in 0..2{axes[i].extend([start[i],goal[i]]);}
                for (&[w,x,y],&s) in &self.outdoors.regions{
                    if w!=pos.w||self.places[self.geo.name(s)].town.as_deref()!=Some(town){continue;}
                    for (axis,k) in axes.iter_mut().zip([x*side,y*side]){
                        axis.extend([k-1,k,k+side-1,k+side]);
                    }
                }
                for (&[w,x,y],&s) in &self.outdoors.footprints{
                    if w!=pos.w{continue;}
                    if Some(s)!=origin&&Some(s)!=dest&&self.outside(w,[x,y]).is_none_or(|r|
                        self.places[self.geo.name(r)].town.as_deref()!=Some(town)){continue;}
                    for (axis,k) in axes.iter_mut().zip([x,y]){axis.extend([k-1,k,k+1]);}
                }
                for axis in &mut axes{axis.sort_unstable();axis.dedup();}
                // 曼哈顿启发式一致，过期队列项不计费，每个交点至多展开一次。
                budget=axes[0].len()*axes[1].len();
            }
            let mut queue=BinaryHeap::from([Reverse((distance(start),distance(start),start))]);
            let mut best=HashMap::from([(start,(0i128,start))]);
            let mut closest=(distance(start),0,start);
            while let Some(Reverse((f,h,here)))=queue.pop(){
                let cost=best[&here].0;
                if cost+h!=f {continue;}
                if budget==0{break;}
                budget-=1;
                #[cfg(test)] EXPANDED.set(EXPANDED.get()+1);
                closest=closest.min((h,cost,here));
                if here==goal{break;}
                for (i,delta) in [(1,1),(0,1),(1,-1),(0,-1)]{
                    let mut next=here;
                    next[i]=if compressed{
                        let axis=&axes[i];
                        let index=axis.binary_search(&here[i]).expect("route coordinate");
                        let Some(&step)=axis.get(index.wrapping_add_signed(delta)) else{continue};
                        step
                    }else{here[i]+delta as i64};
                    let spent=cost+i128::from(next[i].abs_diff(here[i]));
                    if best.get(&next).is_some_and(|r|r.0<=spent)||site(next).is_none(){continue;}
                    best.insert(next,(spent,here));
                    let d=distance(next);
                    queue.push(Reverse((spent+d,d,next)));
                }
            }
            // Only a complete search can select a reachable stopping point.
            // A truncated fine search must still try the compressed graph.
            let end=closest.2;
            if end!=goal&&!(approach&&compressed){continue;}
            if end==start{return Err(DENIED);}
            let mut turns=vec![];
            let mut point=end;
            while point!=start {
                turns.push(point);
                point=best[&point].1;
            }
            // 细搜每格有节点，压缩图在区域边界两侧及屋舍格都有节点。
            // 预览的 stride 为零，须在截取本步之前核完整路径，含绕出后又返回的路。
            let leaves=stride==0&&turns.iter().any(|&p|site(p).is_some_and(|s|
                crate::game::Action::changes_site(v.site,self.geo.name(s))));
            let mut path=vec![];
            for corner in turns.into_iter().rev(){
                while point!=corner&&path.len()<stride{
                    for i in 0..2{point[i]+=(corner[i]-point[i]).signum();}
                    path.push(Cell{w:pos.w,x:point[0],y:point[1]});
                }
                if path.len()==stride{break;}
            }
            let id=self.geo.name(site(point).ok_or(DENIED)?);
            return Ok((id.into(),path,point==end,leaves));
        }
        Err(DENIED)
    }
}

impl Game {
    // 菜单、挂单与执行回执共用同一份拒因投影，只披露本人或此刻同处可见者。
    pub(crate) fn explain_refusal(&self,c:&County,observer:&str,reply:&mut Value,targets:&Value){
        let reason=reply["facts"]["reason"].as_str().or_else(||reply["code"].as_str()).unwrap_or_default();
        let person=match reason{
            "E-ACT-BUSY"|"why_asleep"=>Some(observer),
            "why_delivery_busy"|"why_delivery_asleep"=>targets["id"].as_str().and_then(|id|
                self.known_agreements(observer).find(|r|r.id==id).map(|r|r.issuer.as_str())),
            "why_maker_busy"=>targets["offer"].as_str().and_then(|key|self.offers().get(key))
                .filter(|o|o.visible(observer,self.actors()[observer].site(),self.minute)).map(|o|o.maker.as_str()),
            _=>None,
        };
        let Some(person)=person else{return};
        let a=&self.actors()[person];
        if person!=observer&&!self.visible_people(observer,self.actors()[observer].site()).any(|id|id==person){return;}
        let Some(activity)=a.activity().as_ref().filter(|_|a.busy()) else{return};
        if !reply["facts"].is_object(){reply["facts"]=json!({});}
        let facts=reply["facts"].as_object_mut().unwrap();
        facts.insert("busySubject".into(),json!(person));
        facts.insert("busyActivity".into(),json!(activity.action.activity()));
        facts.insert("busyUntilDay".into(),json!(activity.due/c.day));
        facts.insert("busyUntilMinuteOfDay".into(),json!(activity.due%c.day));
        facts.insert("busyMine".into(),json!(person==observer));
        // wire 的 stop 只接在在途步行入口；其它活动由调度器实际结算后释放。
        facts.insert("busyCanStop".into(),json!(person==observer&&a.on_road().is_some()&&a.able(c)));
    }

    // 脚下可见的挂单按挂单人归拢，只扫一遍；各人取自己那一份，次序同可见报价。
    pub(crate) fn listings_here<'s,'v>(&'s self,v:&SubjectiveView<'v>)->BTreeMap<&'s str,Vec<&'v str>>{
        listings_by_maker(v.site,v.offers.iter().map(|q|(q.place,q.id,self.offers().get(q.id).map(|o|o.maker.as_str()))))
    }

    pub(crate) fn visible_person(&self,other:&LocalActorView<'_>,listings:&BTreeMap<&str,Vec<&str>>)->Value{
        let listings=listings.get(other.id()).map_or(&[][..],Vec::as_slice);
        json!({"id":other.id(),"kind":"person","template":null,"pos":other.pos(),"activity":other.activity(),"listings":listings})
    }

    pub(crate) fn spatial(&self,c:&County,v:&SubjectiveView<'_>)->Value{
        let a=&self.actors()[v.id];
        let pos=a.pos();
        let town=c.places[v.site].town.as_deref().unwrap_or(v.site);
        let known:BTreeSet<_>=v.known.iter().map(|&s|c.geo.name(s)).collect();
        let mut settlements=vec![];
        let mut roads=vec![];
        let mut buildings=vec![];
        let mut districts=vec![];
        let mut exits=vec![];
        let n=c.side();
        let region=|x:i64|x.div_euclid(n)*n;
        let (x,y)=(region(pos.x),region(pos.y));
        let travel=a.on_road();
        let mut marker=None;
        let mut road_to=None;
        let available=|name:&str|known.contains(name) && c.places.get(name).is_some_and(|p|p.town.as_deref()==Some(name));
        for (name,p) in &c.places {
            if available(name) {
                if let Some(gate)=&p.anchor{
                    settlements.push(json!({"id":name,"pos":gate}));
                    if name!=town {
                        if let Ok(path)=c.road(town,name,travel.map_or(v.minute,|x|x.1)){
                            let points:Vec<_>=path.iter().filter_map(|(k,_)|
                                c.places.get(*k)?.anchor.as_ref()).collect();
                            if points.len()==path.len() {
                                if let Some((to,start,due))=travel.filter(|t|
                                    c.places.get(t.0).and_then(|p|p.town.as_deref())==Some(name.as_str())){
                                    marker=c.road_marker(pos,&path,to,v.minute-start,due-start);
                                    road_to=Some(name);
                                }
                                roads.push(json!({"to":name,"points":points}));
                            }
                        }
                    }
                }
            }
            if p.town.as_deref()!=Some(town)||travel.is_some(){continue;}
            if let Some(b)=&p.structure{
                let Some((lo,hi,door))=c.facade(p) else {continue};
                let public=known.contains(name.as_str());
                buildings.push(json!({"id":public.then_some(name),"kind":public.then_some(&p.facility),"x":lo[0],"y":lo[1],
                    "width":hi[0]-lo[0]+1,"depth":hi[1]-lo[1]+1,"floors":b.floors,"walled":b.walled,
                    "roofed":b.roofed,"door":{"x":door[0],"y":door[1]}}));
            }else if p.chain.get(1).is_some_and(|parent|parent==town) {
                if let Some(anchor)=&p.anchor {districts.push(json!({"id":name,"pos":anchor}));}
            }
        }
        for [dx,dy] in [[0,1],[1,0],[0,-1],[-1,0]] {
            let mut last=None;
            for i in 1..=c.outdoors.regions.len() as i64 {
                let p=[x+dx*i*n+n/2,y+dy*i*n+n/2];
                let Some(s)=c.outside(pos.w,p) else {break};
                let name=c.geo.name(s);
                if c.places[name].town.as_deref()!=Some(town){break;}
                last=Some(json!({"id":name,"x":p[0],"y":p[1],"dx":dx,"dy":dy}));
                if name!=town{break;}
            }
            if let Some(exit)=last{exits.push(exit);}
        }
        let shore=|t:&crate::data::Tile|t.wet&&[[n,0],[0,n],[-n,0],[0,-n]].into_iter().any(|[dx,dy]|{
            c.outside(t.w,[t.x+dx,t.y+dy]).is_some_and(|s|c.places[c.geo.name(s)].town.as_deref()==Some(town))
        });
        let mut tiles=vec![];
        let mut country=vec![];
        for t in &c.terrain {
            if t.w!=pos.w {continue;}
            let home=c.places.get(&t.owner).and_then(|p|p.town.as_deref())
                .or_else(||(!t.cover.is_empty()).then_some(t.origin.as_deref()).flatten());
            let nearby=(t.x-x).abs()<=n && (t.y-y).abs()<=n;
            if !nearby && !home.is_some_and(available) && !t.wet {continue;}
            let tile=json!({"x":t.x,"y":t.y,"z":t.z,"wet":t.wet,"cover":t.cover});
            if travel.is_none()&&(home==Some(town)||nearby||shore(t)) {tiles.push(tile.clone());}
            if home.is_some_and(available)&&!t.cover.is_empty(){country.push(tile);}
        }
        let journey=travel.map(|(dest,start,due)|json!({"to":dest,"roadTo":road_to,"marker":marker,"elapsed":v.minute-start,"duration":due-start}));
        let local=travel.is_none().then(||json!({"pos":pos,"x":x,"y":y,"exits":exits}));
        let settlement=travel.is_none().then(||json!({"id":town,"buildings":buildings,"districts":districts,"tiles":tiles}));
        let currencies:Vec<_>=c.items.iter().filter_map(|(k,item)|item.medium.then_some(k)).collect();
        let urgent:Vec<_>=v.body.needs.iter().filter(|n|n.feel.is_some_and(|x|n.severity>=x)).map(|n|&n.id).collect();
        let impaired=a.impairments(c,&v.body);
        json!({"urgent":urgent,"impaired":impaired,"scene":local,"settlement":settlement,"county":{"from":town,"towns":settlements,"roads":roads,"travel":journey,"tiles":country},
            "side":n,"day":c.day,"speed":v.speed as f64/c.parameters.metre as f64,"currencies":currencies})
    }
}

#[cfg(test)]
mod listing_tests{
    use super::listings_by_maker;

    // 同地多人、多挂单，夹着异地挂单与已失效报价：各人只得本地自己的，次序同报价次序。
    #[test]
    fn each_person_gets_only_their_own_local_listings_in_quote_order(){
        let quotes=[("s","q1",Some("a")),("t","q2",Some("a")),("s","q3",Some("b")),("s","q4",None),
            ("s","q5",Some("a")),("t","q6",Some("c")),("s","q7",Some("b")),("s","q8",Some("a"))];
        let by=listings_by_maker("s",quotes.iter().copied());
        // 期望值按原来的定义逐人重扫一遍得出。
        for who in ["a","b","c","d"]{
            let direct:Vec<_>=quotes.iter().filter(|(p,_,m)|*p=="s"&&*m==Some(who)).map(|(_,q,_)|*q).collect();
            assert_eq!(by.get(who).cloned().unwrap_or_default(),direct,"{who}");
        }
        assert_eq!(by["a"],["q1","q5","q8"]);
        assert_eq!(by["b"],["q3","q7"]);
        assert!(!by.contains_key("c"));
        assert_eq!(by.len(),2);
    }
}
