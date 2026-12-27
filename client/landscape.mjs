// 所有坐标都是引擎给的细格。画面只做相机变换、材质与插帧。
const noise = (x,y) => {
  let a = Math.imul(x,374761393) + Math.imul(y,668265263);
  a = Math.imul(a ^ (a >>> 13),1274126177);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
};
const mix = (a,b,f) => a+(b-a)*f;
const blend = (a,b,t) => ({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});

// 点数随世界变大，逐个比较，不把整组点展开成函数参数。
const extent = values => {
  let lo=Infinity, hi=-Infinity;
  for(const v of values){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  return [lo,hi];
};

function fit(points,w,h,pad,ratio,minSpan) {
  const [l,r]=extent(points.map(p=>p.x)), [b,t]=extent(points.map(p=>p.y));
  return {x:(l+r)/2,y:(b+t)/2,z:Math.min((w-pad)/Math.max(r-l,minSpan),(h-pad)/(Math.max(t-b,minSpan)*ratio))};
}

function surface(canvas,dpr) {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const g=canvas.getContext('2d');
  g.setTransform(dpr,0,0,dpr,0,0);
  const rect=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const poly=(c,...pts)=>{
    g.fillStyle=c;g.beginPath();
    for(const p of pts)g.lineTo(p[0],p[1]);
    g.closePath();g.fill();
  };
  const trace=(c,size,pts)=>{
    g.strokeStyle=c;g.lineWidth=size;g.beginPath();
    for(const p of pts)g.lineTo(p[0],p[1]);
    g.stroke();
  };
  const line=(c,size,...pts)=>trace(c,size,pts);
  const oval=(c,x,y,rx,ry=rx)=>{
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();
  };
  return {g,w,h,rect,poly,line,trace,oval};
}

function tree({oval,line},x,y,r) {
  oval('#33362740',x+r*.5,y,r*1.16,r*.41);
  line('#583f25',r*.18,[x,y],[x-r*.1,y-r*1.5]);
  for(let j=0;j<8;j++){
    const u=x+Math.cos(j*2.4)*r*.54,v=y-r*(1.15+j*.126);
    oval(['#475935','#596b3c','#737f42','#89914c'][j>>1],u,v,r*.54,r*.46);
    oval('#e9d68d60',u-r*.14,v-r*.24,r*.29,r*.12);
  }
}

function house(s,b,x,y,w,d,z,open,well,occupied) {
  const {g,rect,poly,line,oval}=s, k=noise(b.x,b.y);
  const h=z*(1.65+b.floors*1.38), r=x+w, t=y-d;
  const e=Math.max(2,z*.45), mid=x+w/2;
  const shadow=h*.62;
  poly('#332b2360',[x,y],[r+shadow,y+shadow*.42],[r+shadow,t+shadow*.42],[x,t]);
  rect('#82745b',x-2,t-2,w+4,d+5);
  if(well){
    rect('#b9a47f',x,t,w,d);
    const a=Math.min(w,d)*.38, cy=y-d/2;
    oval('#504a40',mid,cy,a,a*.65);
    oval('#b8b3a1',mid,cy-a*.28,a,a*.65);
    oval('#234b51',mid,cy-a*.29,a*.71,a*.4);
    line('#543e2c',3,[mid-a,cy],[mid-a,cy-a*1.53],[mid+a,cy-a*1.53],[mid+a,cy]);
    line('#dcc89e',1,[mid,cy-a*1.53],[mid,cy-a*.3]);
    return;
  }
  if(!b.walled||open){
    rect('#c6ad81',x,t,w,d);
    if(!open) {
      for(let j=0;j<w;j+=z)rect('#695739',x+j,t,2,6);
      line('#90734d',3,[x,y],[x,t],[r,t],[r,y]);return;
    }
    for(const a of [x+3,r-3])line('#4d3527',4,[a,y],[a,t-h*.3]);
    rect('#6e4732',x+3,y-z,w-6,z);
    rect('#b38354',x,y-z-4,w,6);
    for(let j=0;j<occupied;j++){
      const u=x+z+(j*z*1.3)%(w-z);
      oval('#b99059',u,y-z-7,z*.51,5);
      oval(['#ac4a2e','#75874e','#e3bc66'][j%3],u,y-z-9,z*.4,4);
    }
    for(let j=0;j<8;j++){
      const a=x+j*w/8, f=t-h*.35;
      rect(j%2?'#b3593c':'#ebcc8e',a,f,w/8+1,d*.56);
      oval(j%2?'#9d402a':'#cba05c',a+w/16,f+d*.56,w/16+1,4);
    }
    return;
  }
  const wall=g.createLinearGradient(0,y-h,0,y);
  wall.addColorStop(0,'#64442f');wall.addColorStop(1,'#ddbf8f');
  rect(wall,x,y-h,w,h);
  rect('#635e50',x,y-5,w,5);
  for(let j=0;j<b.floors;j++){
    const v=y-j*h/b.floors, ht=h/b.floors;
    line('#573d2b',3,[x,v-ht],[r,v-ht]);
    for(let i=0;i<=w-2;i+=Math.max(9,w/Math.max(1,Math.floor(w/(z*1.65))))){
      rect('#603623',x+i,v-ht,3,ht);
      rect('#49392b',x+i+4,v-ht*.76,z*.67,ht*.38);
      for(let a=0;a<3;a++)rect('#ba8d54',x+i+5+a*z*.2,v-ht*.72,1,ht*.31);
    }
  }
  rect('#482e21',mid-z*.57,y-z*1.8,z*1.14,z*1.8);
  rect('#946340',mid-1,y-z*1.8,2,z*1.8);
  for(let j=0;j<3;j++)rect(['#aca18a','#938873','#746954'][j],mid-z-j,y+j*3,2*z+j*2,3);
  const top=t-h, ridge=(t+y)/2-h, front=y-h+e;
  const dark=k>.66?'#74432e':'#34454a', light=k>.66?'#b3724b':'#718085';
  poly(dark,[x-e,top],[r+e,top],[r,ridge],[x,ridge]);
  poly(light,[x,ridge],[r,ridge],[r+e,front],[x-e,front]);
  for(let j=0;j<=w;j+=3.5){
    const u=x+j, f=(j/w-.5)*e*2;
    line('#1e22263d',1.4,[u+f,top],[u,ridge],[u+f,front]);
    line('#f3e7c550',.75,[u+1,ridge],[u+1+f,front]);
  }
  for(let j=0;j<d*.5;j+=5)line('#191d2229',1,[x-e*j/(d*.5),ridge+j],[r+e*j/(d*.5),ridge+j]);
  for(const v of [ridge,front]){
    line('#292d29',4,[x-e-2,v-5],[x,v],[r,v],[r+e+2,v-5]);
    line('#d6ba85',1,[x-e-2,v-7],[x,v-2],[r,v-2],[r+e+2,v-7]);
  }
  if(b.id)for(const u of [x+5,r-5]){
    line('#452918',1,[u,front],[u,front+12]);
    oval('#ab3625',u,front+8,3.6,5);oval('#f28c46',u-1,front+7,1.7,3);
  }
}

function person({line,oval,poly},x,y,color,stride,player) {
  oval('#30281c5e',x+3,y,10,4);
  if(player){
    oval('#ffe690',x,y,11,5);oval('#45554c',x,y,9,3.5);
    poly('#ffe398',[x-5,y-40],[x+5,y-40],[x,y-34]);
  }
  for(const f of [-1,1])line('#2d2520',3,[x,y-12],[x+f*3,y-6+stride*f],[x+f*4,y+stride*f]);
  y-=Math.abs(stride)*.35;
  poly(color,[x-5,y-20],[x+5,y-20],[x+8,y-5],[x-7,y-5]);
  line('#f3d498',2,[x-4,y-20],[x+3,y-12],[x+5,y-12]);
  line('#563522',2,[x-6,y-11],[x+6,y-11]);
  oval('#d6a275',x,y-23,5,6);oval('#322921',x,y-26,6,4);oval('#322921',x+1,y-30,3);
}

export function streetScale(w,h){
  return Math.max(8,Math.min(17,w/80,h/46));
}

export function paintMap(canvas,view,level,pose,theme,dpr) {
  const s=surface(canvas,dpr), {g,w,h,rect,oval,line,trace,poly}=s;
  const {settlement:town,county,side:n}=view.spatial;
  const countyMap=level==='county', street=level==='street', mini=level==='mini';
  const tiles=countyMap?county.tiles:town.tiles;
  const ratio=street?.73:1;
  const core=countyMap?[]:town.districts.map(d=>d.pos).concat(town.buildings.map(b=>b.door));
  const bounds=countyMap?county.towns.map(t=>t.pos):core.flatMap(p=>[{x:p.x-n*.59,y:p.y-n*.6},{x:p.x+n*.59,y:p.y+n*.6}]);
  if(!countyMap&&!town.districts.length)for(const tile of tiles.filter(t=>t.cover.length))bounds.push(tile,{x:tile.x+n,y:tile.y+n});
  if(!countyMap&&pose)bounds.push(pose);
  if(!countyMap)for(const t of tiles)if(t.wet)bounds.push(t);
  if(!bounds.length)bounds.push(pose);
  const cam=street?{...pose,z:streetScale(w,h)}:fit(bounds,w,h,mini?12:135,ratio,n);
  const z=cam.z, sy=z*ratio, hits=[];
  const xy=p=>[w/2+(p.x-cam.x)*z,h/2-(p.y-cam.y)*sy];
  const from=(x,y)=>({x:Math.round(cam.x+(x-w/2)/z),y:Math.round(cam.y-(y-h/2)/sy)});
  const pin=(p,target,caption,kind,dy=0)=>{
    const [x,y]=xy(p);
    if(!mini&&x>4&&x<w-4&&y>4&&y<h-4)hits.push({x,y:y+dy,target,caption,kind});
  };
  rect(countyMap?'#cfbc91':'#acac78',0,0,w,h);
  // Hill shading and ink hatching use neighbouring measured elevations.
  if(countyMap&&county.backdrop){
    const {span,relief,water}=county.backdrop;
    const height=new Map(relief.map(([x,y,a])=>[[x,y].join(),a]));
    const [min,max]=extent(height.values());
    const size=span*z;
    const [west,far]=extent(relief.map(p=>p[0])),[low,top]=extent(relief.map(p=>p[1]));
    const paper=canvas.cloneNode(false);
    paper.width=1+(far-west)/span;
    paper.height=1+(top-low)/span;
    const ink=paper.getContext('2d');
    for(const [u,v,a] of relief){
      const f=(a-min)/(max-min||1),sun=((height.get([u-span,v].join())??a)-a)/(max-min||1);
      ink.fillStyle='hsl('+(95-65*f)+' 30% '+(75-27*f-sun*26)+'%)';
      ink.fillRect((u-west)/span,(top-v)/span,1,1);
    }
    const [left,up]=xy({x:west,y:top});
    g.drawImage(paper,left-size/2,up-size/2,paper.width*size,paper.height*size);
    for(const [u,v,a] of relief){
      const [x,y]=xy({x:u,y:v}),f=(a-min)/(max-min||1);
      const east=height.get([u+span,v].join())??a, north=height.get([u,v+span].join())??a;
      const slope=Math.hypot(east-a,north-a)/(max-min||1);
      if(slope>.09&&f>.46){
        const d=size*.44,up=d*(1+slope);
        poly('#fce8b650',[x-d,y],[x,y-up],[x+d,y]);
        poly('#59482e4f',[x,y-up],[x+d,y],[x+d*.18,y-up*.34]);
        line('#503e2d8a',1,[x-d,y],[x,y-up],[x+d,y]);
      }
    }
    // Draw each measured wet cell. Ink only the perimeter so that wide
    // rivers read as one body even where the survey changes direction.
    const wet=new Set(water.map(pair=>pair.join()));
    const q=n*z;
    for(const [u,v] of water){
      const [x,y]=xy({x:u,y:v});
      rect('#518480',x,y-q,q+.8,q+.8);
    }
    for(const [u,v] of water){
      const [x,y]=xy({x:u+n/2,y:v+n/2});
      if(noise(u,v)<.065)line('#afded371',1,[x-q*.8,y],[x+q*.8,y-.6]);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        if(wet.has([u+dx*n,v+dy*n].join()))continue;
        const a=x+dx*q/2,b=y-dy*q/2;
        line('#b2a474',q*1.2,[a-dy*q*.51,b-dx*q*.51],[a+dy*q*.51,b+dx*q*.51]);
        line('#e3d6a5',q*.52,[a-dy*q*.51,b-dx*q*.51],[a+dy*q*.51,b+dx*q*.51]);
      }
    }
  }
  const heights=new Map(tiles.map(t=>[[t.x,t.y].join(),t.z]));
  const written=new Set();
  for(const t of tiles){
    let [x,y]=xy(t);const a=n*z,b=n*sy;
    if(x>w||x+a<0||y<0||y-b>h)continue;
    const slope=(heights.get([t.x+n,t.y].join())??t.z)-t.z;
    const fill=t.wet?'#648e8d':t.cover.length?theme.biome[t.cover[0]]?.color??'#99a367':
      'hsl('+ (43+Math.floor(noise(t.x,t.y)*13))+' 27% '+(63+Math.max(-7,Math.min(7,slope/6)))+'%)';
    const wash=g.createLinearGradient(x,y-b,x+a,y);
    wash.addColorStop(0,fill);wash.addColorStop(1,t.wet?'#457373':t.cover.length?'#868b56':'#a3a16a');
    rect(wash,x,y-b,a+1,b+1);
    if(t.cover.length&&a>8){
      const tilt=noise(t.x,t.y);
      g.save();g.beginPath();g.rect(x,y-b,a,b);g.clip();
      rect(tilt>.5?'#fdf2a61a':'#83572917',x,y-b,a,b);
      g.translate(x+a/2,y-b/2);g.rotate(tilt*.24-.12);g.translate(-x-a/2,-y+b/2);
      for(let j=-a*.1;j<a*1.1;j+=Math.max(4,z*3)){
        if(theme.biome[t.cover[0]]?.trees) {
          for(let k=0;k<b;k+=Math.max(4,z*3))oval('#455c35',x+j,y-k,Math.max(1,z));
        }else line('#503d2538',Math.max(1,z*.35),[x+j,y+b*.1],[x+j,y-b*1.1]);
      }
      g.restore();
    }
    if(t.wet)for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const shore=tiles.find(r=>r.x===t.x+dx*n&&r.y===t.y+dy*n);
      if(!shore||shore.wet)continue;
      const coast=Array.from({length:25},(_,j)=>{
        const f=j/24-.5,offset=Math.cos(f*Math.PI)*Math.sin(j*.53+t.x)*.012;
        return [x+a*(.5+dx*(.5+offset)+dy*f),y-b*(.5+dy*(.5+offset)+dx*f)];
      });
      trace('#cdb883',Math.max(1,z*.95),coast);
      trace('#f7e8b5',Math.max(.5,z*.18),coast);
    }
    if(t.wet)for(let j=0;j<24;j++){
      const u=x+noise(j,t.x)*a,v=y-noise(j,t.y)*b;
      line('#dbf2eb80',1,[u,v],[u+a*.07,v-1]);
    }
    if(!mini&&a>28&&t.cover.length&&!written.has(t.cover.join())){
      written.add(t.cover.join());
      g.font='13px IF Title';g.fillStyle='#354535';g.fillText(t.cover.map(k=>theme.name(k)).join(' '),x+a*.25,y-b*.4);
    }
  }
  let marker=pose;
  if(countyMap){
    for(const road of county.roads){
      const path=road.points.map(xy);
      trace('#755439',5,path);trace('#f2ddad',2,path);
      if(county.travel?.roadTo===road.to&&county.travel.marker!=null){
        const f=county.travel.marker,j=Math.min(Math.floor(f),path.length-2);
        marker=blend(road.points[j],road.points[j+1],f-j);
      }
    }
    for(const t of county.towns){
      const [x,y]=xy(t.pos);
      oval('#f4d799',x,y,9);oval('#943f29',x,y,6);
      pin(t.pos,{place:t.id},theme.name(t.id),'town',-23);
    }
  }else{
    const district=town.districts;
    if(!street){
      for(const t of tiles){
        if(t.cover.length||t.wet)continue;
        const [x,y]=xy(t);
        const q=Math.max(1,z*2.2);
        for(let j=0;j<36;j++){
          const u=x+noise(j+t.x,t.y)*n*z,v=y-noise(t.y-j,t.x)*n*z;
          oval('#45592e45',u,v,q*1.6,q);
        }
      }
    }
    const buildingAt=(x,y)=>town.buildings.some(b=>x>=b.x-2&&x<b.x+b.width+2&&y>=b.y-2&&y<b.y+b.depth+2);
    const route=(points)=>{
      const path=points.map(xy);
      trace('#60533333',Math.max(2,z*6.8),path);
      trace('#e2c698',Math.max(1,z*6.3),path);
      trace('#d3b58a',Math.max(1,z*4.1),path);
    };
    for(const d of district) {
      const p=d.pos;
      for(const axis of ['x','y']){
        const other=axis==='x'?'y':'x';
        const next=district.filter(q=>q.pos[axis]>p[axis]&&Math.abs(q.pos[other]-p[other])<n).sort((a,b)=>a.pos[axis]-b.pos[axis])[0];
        if(next)route([p,next.pos]);
      }
    }
    // Surface lanes follow actual entrances. Place paving only between
    // laid-out rows, preserving the engine's footprint and orientation.
    for(const b of town.buildings){
      const [x,y]=xy(b.door);
      if(x< -180||x>w+180||y< -180||y>h+180)continue;
      const u=b.width*z*.7;
      line('#81674855',Math.max(2,z*2.1),[x-u,y+sy*.85],[x+u,y+sy*.85]);
      line('#d8bd8c',Math.max(1,z*1.7),[x-u,y+sy*.85],[x+u,y+sy*.85]);
      if(street)for(let j=-u;j<u;j+=8)rect('#e6ce9c',x+j,y+sy*.85+noise(j,b.x)*4,6,3);
    }
    if(street){
      const lo=from(0,h),hi=from(w,0);
      const shores=tiles.filter(t=>t.wet);
      const waterAt=(x,y)=>shores.some(t=>t.wet&&x>=t.x&&x<t.x+n&&y>=t.y&&y<t.y+n);
      for(const vertical of [true,false]){
        const a=vertical?'x':'y',b=vertical?'y':'x';
        for(let i=Math.floor(lo[a]/n)-1;i<=Math.floor(hi[a]/n)+1;i++){
          const path=[];
          for(let j=Math.floor(lo[b]/8)-1;j<=Math.ceil(hi[b]/8)+1;j++){
            const point={[a]:(i+.5)*n+noise(i,j)*1.7,[b]:j*8};
            if(waterAt(point.x,point.y)){route(path);path.length=0;}
            else path.push(point);
          }
          route(path);
        }
      }
      for(let i=Math.floor(lo.x);i<=hi.x;i++)for(let j=lo.y;j<=hi.y;j++){
        const k=noise(i,j),[x,y]=xy({x:i+noise(j+7,i),y:j+noise(i+5,j)});
        if(waterAt(i,j))continue;
        oval(k>.5?'#42703325':'#ffefb62c',x+k*z,y,z*k*.4,1.3);
        if(k<.016&&!buildingAt(i,j)&&Math.abs((i%n+n)%n-n/2)>5&&Math.abs((j%n+n)%n-n/2)>5)
          tree(s,x,y,z*(.6+noise(j,i)*.94));
        else if(k>.95)line('#485d3666',1,[x-3,y-3],[x,y],[x+1,y-4]);
      }
    }
    const here=view.here?.place;
    for(const b of [...town.buildings].sort((u,v)=>v.y-u.y)){
      const [x,y]=xy({x:b.x-.5,y:b.y-.5});
      if(x>w||x+b.width*z<0||y<0||y-(b.depth+10)*sy>h)continue;
      const active=b.id&&b.id===here;
      if(street){
        const market=theme.markets.includes(b.kind),well=theme.wells.includes(b.kind);
        const nearHero=pose.x>=b.x-1&&pose.x<b.x+b.width&&pose.y>b.y&&pose.y<b.y+b.depth+5;
        g.globalAlpha=(active&&!market&&!well)||nearHero&&!active?.35:1;
        const inset=z*(.24+noise(b.x+1,b.y)*.37);
        house(s,b,x+inset,y-2,Math.max(z,b.width*z-2*inset),Math.max(sy,b.depth*sy-3),z,market,well,active?view.offers.length:0);
        g.globalAlpha=1;
      }else rect(active?'#c2492e':b.id?'#644431':'#816951',x,y-b.depth*sy,Math.max(1,b.width*z),Math.max(1,b.depth*sy));
      if(b.id)pin(b.door,{...b.door,place:b.id},theme.name(b.id),street?'door':'plot',street?-b.depth*sy-27:0);
    }
    if(!street)for(const d of district){
      const [x,y]=xy(d.pos);
      oval('#a44328',x,y,mini?1.9:4);
      if(mini){g.font='11px IF Title';g.fillStyle='#382a1b';g.textAlign='center';g.fillText(theme.name(d.id),x,y-5);}
      pin(d.pos,d.pos,theme.name(d.id),'district',-15);
    }
    if(street){
      const present=new Set();
      for(const p of [...view.scene.people].sort((a,b)=>b.listings.length-a.listings.length)){
        const key=[p.pos.x,p.pos.y].join();
        if(present.has(key))continue;
        present.add(key);
        const start=theme.arrivals?.from.get(p.id);
        const f=start?theme.arrivals.f:1;
        const at=start?blend(start,p.pos,f):p.pos;
        const [x,y]=xy(at);
        person(s,x,y,['#762f28','#445775','#735538','#60495f'][Math.floor(noise(p.pos.x,p.pos.y)*4)],start?Math.sin(f*Math.PI*4)*2:0,false);
        pin(at,{...p.pos,person:p.id},theme.name(p.id),p.listings.length?'seller':'resident',-44);
      }
      if(theme.night){
        rect('#0719319c',0,0,w,h);
        g.globalCompositeOperation='screen';
        for(const b of town.buildings.filter(b=>b.id)){
          const [x,y]=xy(b.door),r=z*5;
          if(x<-r||x>w+r||y<-r||y>h+r)continue;
          const lantern=g.createRadialGradient(x,y,0,x,y,r);
          lantern.addColorStop(0,'#ffac42ae');lantern.addColorStop(.37,'#f08b3038');lantern.addColorStop(1,'#ff9f5300');
          rect(lantern,x-r,y-r,r*2,r*2);
        }
        g.globalCompositeOperation='source-over';
      }
    }
  }
  if(marker){
    const [x,y]=xy(marker);
    if(street)person(s,x,y,'#155658',pose.stride,true);
    else {oval('#fff3c0',x,y,mini?4:8);oval('#bb3626',x,y,mini?2.7:5);}
  }
  if(!mini){
    const shade=g.createRadialGradient(w/2,h/2,Math.min(w,h)*.31,w/2,h/2,Math.hypot(w,h)*.54);
    shade.addColorStop(0,'#2d211400');shade.addColorStop(1,'#2d211447');rect(shade,0,0,w,h);
  }
  return {hits,from};
}
