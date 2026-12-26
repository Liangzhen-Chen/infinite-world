import { paintMap } from './landscape.mjs';
import { assertDay, formatGameTime, formatGameDuration, formatObservation, formatRefusal, personLabel, formatAgreement, formatTools, formatTradeLoad } from './chronicle.mjs';
import { projectMemoryBook, renderMemoryBook } from './memory-book.mjs';
import copy from './chronicle.zh.json' with { type: 'json' };

// A module receives read-only presentation data and the same menu submitter
// as every other panel. No module owns a clock, inventory or position.
export function desktop({root,main,el,labels,amountNode,amountOf,layout,viewport,trace,notice,perform,show}) {
  const spec=layout.atlas;
  const name=(key,fallback='')=>{
    const label=labels.labelOf(key);
    return label.translated?label.text:fallback;
  };
  const t=(key,...args)=>name('atlas_'+key).replace(/\{(\d+)\}/g,(_,i)=>args[i]);
  const interruption=r=>r.watchSeat?t('peerStop',labels.labelOf(r.watchSeat).text):name(layout.notices.interrupted);
  const refused=(r,walking=false)=>{
    if(r.code==='E-ACT-STALE')return name(layout.notices.stale);
    const fallback=walking&&r.code==='E-ACT-PRECONDITION'?t('unreachable'):name(r.code,t('failed'));
    if(!r.facts?.reason&&walking&&r.code==='E-ACT-PRECONDITION')return fallback;
    return r.refusalText??formatRefusal(labels,r,view)??(r.facts?.reason?name(r.facts.reason,fallback):fallback);
  };
  const node=(tag,cls,text='')=>{
    const e=el(tag,{cls});e.textContent=text;return e;
  };
  const button=(text,fn,cls='')=>{
    const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;
  };
  const section=(cls,key)=>{
    const panel=node('section',cls);
    panel.append(node('h2','',t(key)));
    return panel;
  };
  const dock=node('nav','dock'), stage=node('div','desktop'), field=node('div','field');
  const bar=node('div','vitals'), sidebar=node('aside','rail'), grip=node('div','split');
  const bag=section('pack','pack'), list=node('div','kit'), news=section('news','news');
  const journal=section('journal','journal'), entries=node('ol','entries');
  const stowAll=button(t('stowAll'),()=>unload(),'use');
  bag.querySelector('h2').append(stowAll);
  bag.append(list);journal.append(entries);sidebar.append(bag,news,journal);
  const canvas=node('canvas','world'), pins=node('div','pins'), tabs=node('div','levels');
  const corner=button('',()=>switchTo('settlement'),'compass'), mini=node('canvas','mini');
  const title=node('b','map-title'), hint=node('div','hint'), nearby=node('div','nearby');
  const dialogue=node('article','dialogue'), road=node('div','journey');
  const tools=node('div','tools');
  corner.append(mini,title);corner.setAttribute('aria-label',t('settlement'));
  field.append(canvas,pins,tabs,corner,hint,nearby,dialogue,road);
  stage.append(bar,field,grip,sidebar,dock);
  root.insertBefore(stage,main);
  main.before(tools);
  tools.append(button(t('back'),()=>stage.scrollIntoView(),'return'));
  const splitKey='atlas.rail';
  function width(n){
    n=Math.min(Math.max(250,n),Math.max(250,viewport.innerWidth*.61));
    stage.style.setProperty('--rail',n+'px');
    grip.setAttribute('aria-valuenow',String(Math.round(n)));
    return n;
  }
  grip.setAttribute('role','separator');grip.tabIndex=0;
  grip.setAttribute('aria-label',t('resize'));grip.setAttribute('aria-orientation','vertical');
  const remember=n=>{const size=width(n);try{viewport.localStorage.setItem(splitKey,String(size));}catch{}};
  try{width(Number(viewport.localStorage.getItem(splitKey))||viewport.innerWidth*.247);}catch{width(335);}
  grip.onpointerdown=e=>grip.setPointerCapture(e.pointerId);
  grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))remember(viewport.innerWidth-e.clientX);};
  grip.onkeydown=e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    e.preventDefault();e.stopPropagation();
    remember(sidebar.clientWidth+(e.key==='ArrowLeft'?24:-24));
  };

  const guide=node('aside','operation-guide'), guideBody=node('div','guide-body');
  const guideToggle=button('',()=>{
    guideBody.hidden=!guideBody.hidden;
    syncGuide();
    try{viewport.localStorage.setItem('atlas.guide',guideBody.hidden?'closed':'open');}catch{}
  });
  function syncGuide(){
    guideToggle.textContent=guideBody.hidden?copy.guide.show:copy.guide.hide;
    guideToggle.setAttribute('aria-expanded',String(!guideBody.hidden));
  }
  guideBody.append(node('b','',copy.guide.title),node('p','',copy.guide.text));
  try{guideBody.hidden=viewport.localStorage.getItem('atlas.guide')==='closed';}catch{}
  syncGuide();guide.append(guideToggle,guideBody);sidebar.prepend(guide);

  let view, level='street', cursor, focus, lastReply, trail, moving=false, destination;
  let arrivals,running=false,travelling=false,stopRequested=false, rendering=false, lastSite, lastTown, traded, pendingTrade;
  const held=new Map(), addOns=new Map();
  const panel=code=>main.querySelector('#uitok_blk_'+code);
  const scroll=el=>el?.scrollIntoView({block:'start'});
  const register=(key,open,render)=>{
    const slot=spec.dock.find(d=>d.key===key);
    if(!slot||addOns.has(key))throw Error(key);
    addOns.set(key,{open,render});
    const choice=button((slot.icon??'')+' '+t(key),()=>open({view,submit}));
    choice.dataset.module=key;dock.append(choice);
  };
  register('pack',()=>{list.scrollTop=0;bag.focus();});
  register('news',()=>scroll(panel('scene')));
  register('stats',()=>scroll(panel('self')));
  register('actions',()=>scroll(panel('menu')));
  register('county',()=>switchTo('county'));
  const notebook=node('dialog','notebook'), pages=node('div','pages'), nav=node('nav','bookmarks');
  notebook.setAttribute('aria-label',copy.memory.title);
  const close=button('×',()=>notebook.close(),'close');
  close.setAttribute('aria-label',copy.memory.close);
  notebook.append(close,nav,pages);
  const batches=node('dialog','unload');
  stage.append(notebook,batches);
  function turn(index){
    Array.from(nav.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
    pages.querySelectorAll('section').forEach((page,i)=>{page.hidden=index!==i;});
    pages.scrollTop=0;
  }
  copy.memory.tabs.forEach((caption,i)=>nav.append(button(caption,()=>turn(i))));
  register('memory',()=>{
    held.clear();destination=null;running=false;
    notebook.showModal();
    showMemory();
  });
  register('save',()=>scroll(panel('save')));
  bag.tabIndex=-1;
  const details=()=>view?.spatial;
  const row=op=>view.menu.find(a=>a.op===op);

  const night=()=>view.now.daylightMinutes==null?null:
    Math.abs(view.now.minuteOfDay-details().day/2)>view.now.daylightMinutes/2;
  const fmt=(key,n)=>amountNode(key,n).textContent;
  const wear=l=>l.durability==null?'':` ${Math.round(l.durability*100)}%`;
  const lot=l=>name(l.resource)+' '+fmt(l.resource,l.qty??l.balance);
  function showMemory(){
    const id=view.self.subject;
    const words={amountOf,labelOf:key=>key===id?{text:personLabel(labels,key,view),translated:true}:labels.labelOf(key,'chronicle')};
    try{
      let incomplete=false;
      const book=projectMemoryBook(id,view.memory,error=>{
        incomplete=true;
        console.warn('memory',{observerId:id,code:error.code,field:error.field,id:error.id,error});
      });
      const keep=layout.blocks.find(b=>b.kind==='log').keep;
      const latest=book.recent.flatMap(group=>group.events).slice(0,keep);
      const lines=latest.map(row=>node('li','',formatGameTime(row.at)+'  '+formatObservation(row,words).text));
      if(incomplete)lines.unshift(node('li','',copy.memory.partial));
      entries.replaceChildren(...lines);
      if(notebook.open){
        renderPages(book,words);
        if(incomplete)pages.prepend(node('p','',copy.memory.partial));
      }
    }catch(error){
      console.warn('memory', {observerId:id,code:error.code,field:error.field,id:error.id,error});
      entries.replaceChildren(node('li','',copy.memory.invalid));
      pages.replaceChildren(node('p','',copy.memory.invalid));
      nav.hidden=true;
    }
  }
  function renderPages(book,words){
    const selected=Array.from(nav.children).findIndex(b=>b.getAttribute('aria-pressed')==='true');
    const filter=pages.querySelector('select')?.value;
    const issues=renderMemoryBook(pages,book,words,{filter,withTime:true,context:view,onFocus:target=>{
      notebook.close();
      if(target.person){
        const person=view.scene?.people.find(p=>p.id===target.person);
        if(person){switchTo('street');focus={person:person.id};conversation();scroll(stage);}
      }else if(target.place===view.here?.place){
        switchTo('street');focus={place:target.place};conversation();scroll(stage);
      }else if(target.agreement){
        const a=view.menu.find(a=>a.slots.id?.includes(target.agreement));
        if(a)submit(a,{id:a.slots.id.indexOf(target.agreement)},true);
        else {
          const item=Array.from(panel('unavailable')?.querySelectorAll('[data-agreement]')??[])
            .find(item=>item.dataset.agreement===target.agreement);
          if(item){scroll(item);item.tabIndex=-1;item.focus({preventScroll:true});}
        }
      }
    }});
    if(issues.length)console.warn('memory',issues);
    nav.hidden=false;
    turn(Math.max(0,selected));
  }
  function submit(a,selected={},edit=false) {
    const form=Array.from(main.querySelectorAll('form')).find(f=>f.dataset.action===a.actionId);
    if(!form)return;
    for(const [key,index] of Object.entries(selected)){
      const select=form.querySelector('select[data-code="'+key+'"]');
      const choice=Array.from(select.options).find(o=>o.value===String(index));
      if(!choice||choice.disabled)return;
      select.value=String(index);select.dispatchEvent(new viewport.Event('change'));
    }
    if(edit){scroll(form);form.tabIndex=-1;form.focus({preventScroll:true});return;}
    if(a.op==='offer.accept')pendingTrade=view.offers.find(o=>o.id===a.slots.offer[selected.offer]);
    form.requestSubmit();
  }
  // 可放下的随身批次。钱币不算货，穿在身上的不在候选里。
  function stowable(){
    const a=view.menu.find(a=>a.direction==='put');
    return (a?.slots.goods??[]).map((resource,goods)=>({a,goods,resource,...a.notes.goods[goods]}))
      .filter(l=>!details().currencies.includes(l.resource));
  }
  function unload(resource){
    const queue=stowable().filter(l=>resource===undefined||l.resource===resource);
    if(!queue.length)return;
    held.clear();destination=null;running=false;
    const title=t(resource===undefined?'stowAll':'stowSame'), rows=node('ul','');
    rows.append(...queue.map(l=>node('li','',lot(l)+wear(l))));
    const confirm=button(name(queue[0].a.act),async()=>{
      confirm.disabled=true;
      try{
        // 每放一批都换了序号，须到最新菜单里重找同一批。关掉窗口即停手。
        while(batches.open&&queue.length){
          const next=queue.shift();
          const l=stowable().find(l=>l.resource===next.resource&&l.durability===next.durability&&l.qty===next.qty);
          if(!l)break;
          const done=await perform(l.a,{targets:{goods:l.resource},slots:{goods:l.goods},numbers:{qty:Number(l.qty)}});
          if(!done?.view||done.reply.result!=='ok'||done.reply.code||done.reply.stoppedByWatch)break;
          rows.firstElementChild.remove();
        }
      }finally{batches.close();}
    },'use');
    const cancel=button('×',()=>batches.close(),'close');
    cancel.setAttribute('aria-label',t('close'));
    batches.setAttribute('aria-label',title);
    batches.replaceChildren(cancel,node('h2','',title+' · '+name(view.here?.place)),rows,confirm);
    batches.showModal();
  }
  function status(){
    const {self,now,here}=view, data=details();
    const weather=name(now.weather?.state,night()?t('moon'):t('sun'));
    const at=node('div','where');
    const district=here?.chain.find(id=>data.settlement?.districts.some(d=>d.id===id));
    const placeName=here?.place!==district&&district?t('position',name(district),name(here.place)):name(here?.place,t('continuing'));
    at.append(node('b','',placeName),node('small','',formatGameTime(now)+'  ·  '+weather));
    bar.replaceChildren(at);
    // 储备一动用就算告急，不等引擎的体感阈值。
    const pressing=n=>data.urgent.includes(n.need)||spec.meters[n.status]?.reserve&&n.severity>0;
    for(const need of self.needs){
      const meter=spec.meters[need.status];
      if(!meter)continue;
      const {key}=meter, act=meter.op&&row(meter.op), goods=act?.notes?.goods;
      const i=goods?goods.findIndex(l=>l.carried&&l.supplies.includes(need.need)):-1;
      const ready=!!act&&(!goods||i>=0);
      const m=button('',()=>submit(act,goods?{goods:i}:{}),'meter '+key+(pressing(need)?' low':'')+(meter.reserve?' reserve':''));
      m.disabled=!ready;
      const percent=Math.round((1-need.severity)*100);
      m.append(node('span','',t(key)+'  '+percent+'%'),node('i',''));
      m.style.setProperty('--fill',percent+'%');
      if(ready)m.title=t('quick')+' · '+name(goods?act.slots.goods[i]:act.act);
      bar.append(m);
    }
    const load=node('div',now.loadRatio>1?'load low':'load');
    load.append(node('b','',t('load')+' '+Math.round(now.loadRatio*100)+'%'),node('small','',Math.round(data.speed)+' '+t('speed')));
    const coins=self.carried.filter(l=>data.currencies.includes(l.resource));
    bar.append(load,node('strong','coins',coins.map(l=>name(l.resource)+' '+l.balance).join(' · ')||t('money')+' 0'),notice);
    trace?.place(bar);
    list.replaceChildren();
    const puts=stowable(), seen=new Map();
    stowAll.hidden=puts.length<2;
    for(const [index,item] of self.carried.entries()){
      const line=node('div','item'), batch=(seen.get(item.resource)??0)+1;
      seen.set(item.resource,batch);
      if(batch===1){
        const same=puts.filter(l=>l.resource===item.resource).length;
        if(same>1){
          const head=node('div','same');
          head.append(button(t('stowSame')+' ('+same+')',()=>unload(item.resource),'use'));
          list.append(head);
        }
      }
      const many=self.carried.filter(l=>l.resource===item.resource).length>1;
      line.append(node('span','',name(item.resource)+(many?' #'+batch:'')+wear(item)),amountNode(item.resource,item.balance));
      for(const a of view.menu){
        if(!(a.op==='ingest'||a.direction==='wear'||a.direction==='doff'||a.direction==='put'))continue;
        const i=a.slots.goods.findIndex((r,j)=>r===item.resource&&a.notes.goods[j].carriedIndex===index);
        if(i>=0)line.append(button(name(a.act),()=>submit(a,{goods:i},a.direction==='put'),'use'));
      }
      list.append(line);
    }
    if(!list.childElementCount)list.append(t('noBag'));
    news.replaceChildren(node('h2','',t('news')));
    const warnings=self.needs.filter(pressing).sort((a,b)=>b.severity-a.severity).map(n=>name(n.status)+' '+Math.round(n.severity*100)+'%');

    if(now.loadRatio>1)warnings.unshift(load.textContent);
    if(data.county.travel)warnings.unshift(t('onRoad',name(data.county.travel.to)));
    if(lastReply?.stoppedByWatch)warnings.unshift(interruption(lastReply));
    if(lastReply?.result==='rejected')warnings.unshift(refused(lastReply));
    for(const warning of warnings.slice(0,3))news.append(node('p','',warning));
    if(!warnings.length)news.append(node('small','',t('quiet')));
  }

  function conversation(){
    dialogue.hidden=!focus;
    if(!focus)return;
    const person=view.scene?.people.find(p=>p.id===focus.person);
    if(!view.scene||focus.person&&!person||focus.place&&focus.place!==view.here.place){
      focus=null;dialogue.hidden=true;return;
    }
    const speech=node('blockquote','speech'), facts=section('facts','surroundings'), choices=section('choices','options');
    const offers=view.offers.filter(o=>person?person.listings.includes(o.id):o.place===view.here.place);
    const light=night()===null?'':t(night()?'nightGreeting':'dayGreeting');
    const lead=[light,view.now.weather?.precipMm>0?t('weather',name(view.now.weather.state)):null].filter(Boolean).join(' · ');
    const reply=traded&&person?.id===traded?'deal':offers.length?'selling':person?.activity==='idle'?'greet':'busy';
    const talk=addOns.get('narrator')?.render;
    speech.textContent=person?talk?.({person,offers,now:view.now})??
      (person.activity==='sleeping'?t('silent'):t('tale',lead,t(reply))):[lead,name(view.scene.facility),name(view.here.place)].filter(Boolean).join(' · ');
    if(person)facts.append(node('p','',copy.activity[person.activity]??copy.unknown.action));
    if(focus.crowd){
      const crowd=node('div','crowd');
      for(const p of [...view.scene.people].sort((a,b)=>b.listings.length-a.listings.length)){
        const b=button(name(p.id,t('unseen')),()=>go({...p.pos,person:p.id}),p.listings.length?'stall':'visitor');
        b.dataset.place=p.id;crowd.append(b);
      }
      facts.append(crowd);
    }
    if(spec.markets.includes(view.scene.facility))facts.append(node('p','',t(view.scene.marketDay.open?'marketOpen':'marketShut')));
    const fixtures=person?'':formatTools(labels,view.scene.tools);
    if(fixtures)facts.append(node('p','',fixtures));
    const add=(a,selected,caption,edit=false)=>{
      const b=button(caption,()=>submit(a,selected,edit));b.dataset.op=a.op;choices.append(b);
    };
    for(const r of view.obligations??[]){
      if(person&&person.id!==r.issuer&&person.id!==r.counterparty)continue;
      facts.append(node('p','',formatAgreement(r,{...labels,amountOf},view)));
      const blocked=view.unavailable?.find(a=>a.slots?.id===r.id);
      if(blocked)facts.append(node('p','refusal',name(blocked.act)+' · '+refused(blocked)));
      for(const a of view.menu){
        const i=a.slots.id?.indexOf(r.id)??-1;
        if(i>=0)add(a,{id:i},name(a.act)+' · '+name(r.deliver.resource),true);
        const n=a.slots.obligation?.indexOf(r.id)??-1;
        if(n>=0)add(a,{obligation:n},name('obligation')+' · '+name(r.deliver.resource),true);
      }
    }
    for(const o of offers){
      const text=t('offer',lot(o.give),lot(o.want));
      facts.append(node('p','',text));
      for(const [key,caption] of [['makerCannot',o.mine?'uitok_fld_own_cannot':'uitok_fld_maker_cannot'],['cannot','uitok_fld_cannot']]){
        if(o[key])facts.append(node('p','refusal',name(caption)+' · '+refused(o[key])));
      }
      const loadWarning=formatTradeLoad(o.afterTrade);
      if(loadWarning)facts.append(node('p','refusal',loadWarning));
      for(const a of view.menu){
        const i=a.slots.offer?.indexOf(o.id)??-1;
        if(i>=0)add(a,{offer:i},name(a.act)+' · '+name(o.give.resource),Object.keys(a.numbers).length>0);
      }
    }
    for(const source of view.scene.sources){
      if(person)continue;
      facts.append(node('p','',name(source.place)+' · '+t('remaining',lot({...source,resource:source.product}))));
      for(const a of view.menu){
        const point=a.slots.point?.indexOf(source.place)??-1, stock=a.slots.stock?.indexOf(source.stock)??-1;
        if(point>=0&&stock>=0&&a.cascade.stock.allow[point].includes(stock))
          add(a,{point,stock},name(a.act)+' · '+name(source.product));
      }
    }
    for(const r of view.scene.goods)facts.append(node('p','',t('groundNote',lot(r))));
    if(!offers.length&&person)facts.append(node('p','',t('none')));
    for(const a of view.menu){
      if(['time','sleep','offer.post','obligation.post','craft'].includes(a.op)||a.direction==='pick')
        add(a,{},name(a.act),Object.keys(a.numbers).length>0);
    }
    dialogue.replaceChildren(button('×',()=>{focus=null;conversation();},'close'),
      node('h2','',name(person?.id??view.here.place,t('unseen'))),speech,facts,choices);
  }
  function switchTo(next){
    if(!details()||(!details().scene&&next!=='county'))return;
    if(next!==level)trace?.ui(copy.trace.map + ' · '+t(next));
    destination=null;held.clear();level=next;focus=null;conversation();controls();draw();
    if(next==='county'&&!details().county.backdrop)show();
  }
  function controls(){
    const s=details(), travel=s.county.travel;
    tabs.replaceChildren();
    for(const key of ['street','settlement','county']){
      const b=button(key==='settlement'?name(s.settlement?.id,t(key)):t(key),()=>switchTo(key),key===level?'selected':'');
      b.dataset.level=key;b.disabled=!!travel&&key!=='county';tabs.append(b);
    }
    hint.textContent=t(level==='street'?'hint':level==='county'?'mapHint':'localHint');
    corner.hidden=level!=='street';
    title.textContent=name(s.settlement?.id);
    nearby.replaceChildren();
    if(level==='street'){
      nearby.append(button(t('inspect'),()=>{focus={};conversation();},'inspect'));
      for(const exit of s.scene.exits) {
        const glyph=exit.dx>0?'→':exit.dx<0?'←':exit.dy>0?'↑':'↓';
        const b=button(glyph+' '+(exit.id===s.settlement.id?t(s.settlement.districts.length?'out':'outskirts'):name(exit.id)),()=>go(exit),'exit');
        b.dataset.place=exit.id;nearby.append(b);
      }
      if(view.scene.people.length)nearby.append(button(t('crowd',view.scene.people.length),()=>{
        focus={crowd:true};conversation();dialogue.scrollTop=0;
      },'company'));
    }
    road.hidden=!travel;
    if(travel){
      const progress=node('progress','');progress.max=travel.duration;progress.value=travel.elapsed;
      road.replaceChildren(node('b','',t('onRoad',name(travel.to))),progress,
        node('small','',t('roadTime',formatGameDuration(travel.elapsed),formatGameDuration(travel.duration))),
        button(t(running?'pause':'resume'),()=>{if(running){running=false;controls();}else journey(travel.to);}),
        button(t('stop'),()=>{running=false;if(travelling)stopRequested=true;else advance(travel.to,true);}),node('small','',t('travelNote')));
    }
  }
  function draw(){
    const s=details();if(!s||!canvas.clientWidth)return;
    const now=viewport.performance.now(), pose=s.scene?{...s.scene.pos,stride:0}:null;
    if(trail&&pose){
      const at=Math.min((now-trail.start)/trail.dt,trail.points.length-1);
      const p=trail.points[Math.floor(at)],q=trail.points[Math.ceil(at)],f=at%1;
      pose.x=p.x+(q.x-p.x)*f;pose.y=p.y+(q.y-p.y)*f;pose.stride=3*Math.sin(at*Math.PI);
      if(at>=trail.points.length-1)trail=null;
    }
    if(arrivals){arrivals.f=Math.min(1,(now-arrivals.start)/450);if(arrivals.f===1)arrivals=null;}
    const theme={...spec,name,night:night(),arrivals}, dpr=Math.min(2,viewport.devicePixelRatio);
    cursor=paintMap(canvas,view,level,pose,theme,dpr);
    if(level==='street')paintMap(mini,view,'mini',pose,theme,dpr);
    const markers=[], spaced=[];
    // Keep labels close to their owners. The complete local roster remains
    // available in the crowd drawer, even at a packed market.
    for(const h of cursor.hits.sort((a,b)=>Number(b.kind==='seller')-Number(a.kind==='seller'))){
      const marker=button(h.caption,()=>go(h.target),'pin '+h.kind);
      if(['seller','resident','door'].includes(h.kind)){
        const size=Math.max(42,h.caption.length*15+17);
        const shift=[0,1,2,3].find(i=>h.y-i*26>14&&!spaced.some(o=>Math.abs(o.x-h.x)<(o.size+size)/2&&Math.abs(o.y-h.y+i*26)<25));
        if(shift===undefined)continue;
        h.y-=shift*26;
        spaced.push({...h,size});
      }
      marker.style.left=h.x+'px';marker.style.top=h.y+'px';
      const key=h.target.place??h.target.person;
      if(key)marker.dataset.place=key;
      marker.title=[h.caption,...(view.recalled?.sources??[]).filter(r=>r.place===key).map(r=>t('fromNow',formatGameDuration(r.seenAgo),lot({...r,resource:r.product})))].join('\n');
      markers.push(marker);
    }
    pins.replaceChildren(...markers);
    if((trail||arrivals)&&!rendering){
      rendering=true;
      viewport.requestAnimationFrame(()=>{rendering=false;draw();});
    }
  }
  function blockedWalk(){
    const reason=view.unavailable?.find(r=>r.op==='walk');
    hint.textContent=reason?refused(reason,true):t('unreachable');
  }
  function go(target){
    // 赶路途中停下时没有街景，也没有所在聚落，县图仍须能点镇子继续或改道。
    if(level==='county'){
      if(!details()?.county)return;
      if(row('walk')?.slots.place.includes(target.place))journey(target.place);
      else if(target.place===details().settlement?.id)switchTo('street');
      else blockedWalk();
      return;
    }
    if(!details()?.scene)return;
    if(level!=='street')switchTo('street');
    focus=null;conversation();
    held.clear();destination=target;
    move();
  }
  const delay=ms=>new Promise(done=>viewport.setTimeout(done,ms));
  async function advance(place,stop=false){
    const a=row('walk');
    if(!a?.slots.place.includes(place)){blockedWalk();return;}
    return perform(a,{targets:{place},...(stop?{stop:true}:{leg:15})});
  }
  async function journey(place){
    if(travelling)return;
    travelling=running=true;
    let reply;
    try{
      do{
        const next=await advance(place);
        reply=next?.reply;
        if(!running||next?.reply.result!=='ok'||next.reply.stoppedByWatch||!next.view?.spatial?.county.travel)break;
        await delay(310);
      }while(running);
    }finally{
      running=false;
      try{
        if(stopRequested&&details()?.county.travel?.to===place)await advance(place,true);
      }finally{
        stopRequested=travelling=false;
        if(details())controls();
        if(reply?.stoppedByWatch)hint.textContent=interruption(reply);
        else if(reply&&reply.result!=='ok')hint.textContent=refused(reply,true);
      }
    }
  }
  async function move(){
    if(moving)return;
    moving=true;
    try{
      while(details()?.scene&&level==='street'&&(destination||held.size)){
        const pos=details().scene.pos, dir=Array.from(held.values()).at(-1);
        const goal=destination??{x:pos.x+dir[0]*3,y:pos.y+dir[1]*3};
        if(goal.x===pos.x&&goal.y===pos.y){
          destination=null;
          if(goal.place||goal.person){focus=goal;conversation();dialogue.scrollTop=0;}
          break;
        }
        const action=row('walk');
        if(!action){
          blockedWalk();
          destination=null;held.clear();break;
        }
        const {view:next,reply}=await perform(action,{cell:{x:goal.x,y:goal.y}})??{};
        if(!next?.spatial?.scene||reply?.result!=='ok'||reply.stoppedByWatch){
          destination=null;held.clear();
          if(reply?.stoppedByWatch)hint.textContent=interruption(reply);
          else if(reply)hint.textContent=refused(reply,true);
          break;
        }
        if(destination===goal&&next.spatial.scene.pos.x===pos.x&&next.spatial.scene.pos.y===pos.y){
          destination=null;break;
        }
        if(destination===goal&&lastReply?.pathDone&&!goal.place&&!goal.person)destination=null;
        const segment=trail;
        if(segment)await delay(Math.max(0,segment.dt*(segment.points.length-1)-30));
      }
    }finally{moving=false;}
  }
  canvas.onclick=e=>{
    const p=cursor?.from(e.offsetX,e.offsetY);
    if(p)trace?.ui(copy.trace.cell + ' · '+t(level)+' · '+p.x+','+p.y);
    if(p&&level!=='county')go(p);
  };
  canvas.onpointermove=e=>{
    const p=cursor?.from(e.offsetX,e.offsetY),s=details();
    if(!p||!s)return;
    const tile=(level==='county'?s.county:s.settlement).tiles.find(a=>p.x>=a.x&&p.x<a.x+s.side&&p.y>=a.y&&p.y<a.y+s.side);
    canvas.title=tile?t('terrain',tile.z):'';
  };
  const keys={KeyW:[0,1],ArrowUp:[0,1],KeyS:[0,-1],ArrowDown:[0,-1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
  viewport.addEventListener('keydown',e=>{
    if(notebook.open||batches.open||!details()||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select,textarea'))return;
    if(stage.getBoundingClientRect().bottom<viewport.innerHeight/2&&e.code!=='Escape')return;
    if(e.code==='Escape'){running=false;switchTo('street');scroll(stage);return;}
    if(!keys[e.code]||level!=='street')return;
    e.preventDefault();if(e.repeat)return;
    trace?.ui(copy.trace.move + ' · '+e.code);
    held.set(e.code,keys[e.code]);destination=null;focus=null;conversation();move();
  });
  viewport.addEventListener('keyup',e=>held.delete(e.code));
  viewport.addEventListener('blur',()=>{held.clear();destination=null;running=false;});
  new viewport.ResizeObserver(()=>{if(details())draw();}).observe(canvas);
  function receipt(op,reply){
    lastReply=reply;
    if(!details())return;
    if(reply.save&&reply.result==='ok'){
      held.clear();destination=trail=focus=null;running=false;
      if(op===layout.enumKeys.save+'.load'){
        lastTown=lastSite=undefined;
        entries.replaceChildren();
        pages.replaceChildren();
        turn(0);
        notebook.close();
      }
    }
    traded=null;
    if(reply.result!=='ok'){pendingTrade=null;return;}
    if(reply.trail){
      const points=[details().scene.pos,...reply.trail];
      trail={points,start:viewport.performance.now(),dt:Math.min(83,640/points.length)};
    }
    if(pendingTrade&&row('offer.accept')?.act===op){
      traded=view.scene.people.find(p=>p.listings.includes(pendingTrade.id))?.id;
    }
    pendingTrade=null;
  }
  function update(next){
    // Interpolate only witnessed movement within the current scene.
    // Newly visible arrivals start at this building's own threshold.
    arrivals=null;
    if(view?.self?.subject!==next.self?.subject){
      if(view?.self)panel('log')?.querySelector('ul')?.replaceChildren();
      notebook.close();batches.close();pages.replaceChildren();turn(0);
      lastReply=focus=traded=pendingTrade=lastTown=lastSite=trail=destination=null;
      running=false;held.clear();
    }else if(view?.scene&&next.scene&&view.here.place===next.here.place&&view.now.minute<next.now.minute){
      const prior=new Map(view.scene.people.map(p=>[p.id,p.pos]));
      const door=next.spatial.settlement.buildings.find(b=>b.id===next.here.place)?.door;
      const from=new Map();
      for(const p of next.scene.people){
        const old=prior.get(p.id)??door;
        if(old&&(old.x!==p.pos.x||old.y!==p.pos.y))from.set(p.id,old);
      }
      if(from.size)arrivals={from,start:viewport.performance.now()};
    }

    if(next.spatial)assertDay(next.spatial.day);
    view=next;
    root.classList.add('visual');
    root.classList.toggle('opening',!view.self);
    root.classList.toggle('inworld',!!details());
    stage.hidden=tools.hidden=!details();
    if(!details()){trace?.place(root.querySelector('header'));running=false;held.clear();destination=null;lastSite=lastTown=undefined;trail=focus=null;entries.replaceChildren();return;}
    showMemory();
    if(!lastTown)scroll(stage);
    if(!lastTown||lastTown!==details().county.from){
      level='street';focus=null;trail=null;
    }
    if(details().county.travel)level='county';
    else if(lastSite===null)level='street';

    lastTown=details().county.from;lastSite=view.here?.place??null;
    status();controls();conversation();draw();
  }
  return {update,receipt,register,panel:()=>level==='county'?{panel:level}:{}};
}
