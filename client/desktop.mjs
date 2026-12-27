import {surfaces,alerts as makeAlerts} from './surfaces.mjs';
import {actionCards} from './target-card.mjs';
import { paintMap } from './landscape.mjs';
import { assertDay, fillCopy, formatGameTime, formatGameDuration, formatInstant, formatChronicle, formatRefusal, personLabel, formatAgreement, formatTools, formatTradeLoad } from './chronicle.mjs';
import { projectMemoryBook, renderMemoryBook } from './memory-book.mjs';
import copy from './chronicle.zh.json' with { type: 'json' };

// A module receives read-only presentation data and the same menu submitter
// as every other panel. No module owns a clock, inventory or position.
export function desktop({root,main,el,labels,amountNode,amountOf,layout,viewport,trace,notice,perform,preview,show,feedback,saveInfo,startGame,busy=()=>false}) {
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
  const dock=node('nav','dock'),stage=node('div','desktop'),field=node('div','field');
  const bar=node('div','vitals'),sidebar=node('aside','rail sheet'),grip=node('div','split');
  const bag=section('pack','pack'),list=node('div','kit sheet-list'),pager=node('nav','pager');
  const stowAll=button(t('stowAll'),()=>unload(),'use');
  bag.querySelector('h2').append(stowAll);
  bag.append(list,pager);sidebar.append(grip,bag);
  const canvas=node('canvas','world'),pins=node('div','pins'),tabs=node('div','levels');
  const corner=button('',()=>switchTo('settlement'),'compass'),mini=node('canvas','mini');
  const title=node('b','map-title');
  const dialogue=node('article','dialogue sheet'),road=node('div','journey');
  const drawer=node('aside','sheet drawer');
  corner.append(mini,title);corner.setAttribute('aria-label',t('settlement'));
  field.append(canvas,pins,tabs,corner,road);
  stage.append(field,bar,sidebar,drawer,dialogue,dock);
  root.insertBefore(stage,main);
  const words=copy.screen;
  let view,level='street',cursor,focus,lastReply,trail,moving=false,destination,loaded=false;
  let arrivals,running=false,travelling=false,stopRequested=false,rendering=false,lastSite,lastTown,traded,pendingTrade;
  const held=new Map(),addOns=new Map();
  const panel=code=>{
    const block=root.querySelector('#uitok_blk_'+code);
    if(block&&main.contains(block))root.append(block);
    return block;
  };
  let trip,step;
  let moveGeneration=0;
  const stop=()=>{moveGeneration++;held.clear();destination=null;running=false;if(!step)finishWalk();};
  const layers=surfaces({viewport,root,node,button,dock,stop});
  const alerts=makeAlerts({viewport,root,node,button,trace,feedback,notice});
  const positionNotice=()=>{
    const [left,right,levels]=[bar,corner,tabs].map(box=>box.getBoundingClientRect());
    const gap=right.left-left.right;
    const fits=!levels.width&&gap>=alerts.toast.offsetWidth+8;
    const lower=Math.max(left.bottom,right.bottom,levels.bottom);
    alerts.toast.style.setProperty('--notice-top',fits?'var(--pad)':Math.ceil(lower+4)+'px');
    alerts.toast.style.setProperty('--notice-center',fits?(left.right+gap/2)+'px':'50%');
  };
  const statusSize=new viewport.ResizeObserver(positionNotice);
  for(const box of [bar,corner,tabs,canvas,alerts.toast])statusSize.observe(box);
  const clock=()=>view?.now&&formatGameTime(view.now);
  const say=(text,kind)=>alerts.say(text,kind,clock());
  function reselect(reason){
    layers.close();
    dialogue.replaceChildren(layers.dismiss(),node('h2','',words.reselect),node('p','refusal',reason));
    layers.open(dialogue,'reselect',()=>pins.querySelector('.self'));
  }
  panel('menu');
  const cards=actionCards({root,node,button,surfaces:layers,viewport,name,trace,getView:()=>view,reselect});
  const batches=node('dialog','unload');
  const notebook=node('dialog','notebook sheet'),pages=node('div','pages entries'),nav=node('nav','bookmarks');
  notebook.setAttribute('aria-label',copy.memory.title);
  const close=layers.dismiss();close.setAttribute('aria-label',copy.memory.close);
  notebook.append(close,nav,pages);
  stage.append(notebook,batches);
  sidebar.append(layers.dismiss());
  sidebar.hidden=drawer.hidden=dialogue.hidden=notebook.hidden=true;
  const details=()=>view?.spatial;
  const row=op=>view?.menu?.find(a=>a.op===op);
  const register=(key,open,render)=>{
    if(addOns.has(key))throw Error(key);
    addOns.set(key,{open,render});
    if(!words[key])return;
    const b=button(words[key],()=>toggle(key));b.dataset.module=key;
    dock.append(b);
  };
  function toggle(key){
    if(layers.current()===key){layers.close();return;}
    addOns.get(key)?.open({view,submit:cards.edit});
  }
  function sheet(key,title,rows){
    const list=node('div','sheet-list'),nav=node('nav','pager');
    list.append(...rows);
    layers.close();
    drawer.replaceChildren(layers.dismiss(),node('h2','',title),list,nav);
    layers.open(drawer,key);
    layers.pages(list,nav);
  }
  function info(key){
    const block=panel(key);
    if(!block)return;
    layers.open(block,'info',null,()=>block.classList.remove('reading'));
    block.classList.add('reading');
    if(!block.querySelector('.close'))block.prepend(layers.dismiss());
  }
  function infoButton(key,caption){
    const b=button(caption,()=>info(key));b.dataset.info=key;return b;
  }
  function bodyToggle(){if(layers.current()==='body')layers.close();else body();}
  function body(){
    const rows=[];
    if(view.opening?.identity){
      const {species,origin,lodge,storedAtEntry}=view.opening.identity;
      rows.push(node('p','',t('opening_identity',name(species),name(origin),name(lodge))));
      if(storedAtEntry.length){
        const goods=node('p','',t('opening_stored'));
        for(const [i,lot] of storedAtEntry.entries()){
          goods.append(i?'、':' ',name(lot.resource),' ',amountNode(lot.resource,lot.qty));
        }
        rows.push(goods);
      }
    }
    for(const n of view.self.needs){
      const meter=spec.meters[n.status];
      if(!meter)continue;
      const line=node('div','line'),a=row(meter.op);
      line.append(node('span','',name(n.status)+' · '+Math.round((1-n.severity)*100)+'%'));
      if(a){
        const i=a.notes?.goods?.findIndex(l=>l.carried&&l.supplies.includes(n.need));
        if(i===undefined||i>=0){
          const b=button(i===undefined?name(a.act):name(a.slots.goods[i]),()=>cards.prepare(a,i===undefined?{}:{goods:i})?.requestSubmit(),'use');
          cards.warnButton(b,a,view);
          b.dataset.remedy=a.op;line.append(b);
        }
      }
      rows.push(line);
    }
    rows.push(infoButton('now',words.now),infoButton('self',words.possessions),infoButton('unavailable',words.unavailable));
    sheet('body',words.body,rows);
  }
  function time(){
    const rows=cards.links('time').map(({a,link})=>cards.command(a,link,name(a.act)));
    sheet('time',words.time,rows);
    const quick=panel('quick');
    if(quick){
      quick.hidden=false;quick.classList.add('shortcuts');
      drawer.append(quick);
      layers.open(drawer,'time',null,()=>{quick.hidden=true;root.append(quick);});
      layers.pages(drawer.querySelector('.sheet-list'),drawer.querySelector('.pager'));
    }
  }
  function map(){
    const rows=view.menu.flatMap(a=>(a.bindings??[]).filter(b=>b.target.kind==='place').map(link=>cards.command(a,link,name(link.target.key,words.unknown))));
    sheet('map',words.map,rows);
    const controls=node('div','map-tabs');
    for(const k of ['street','settlement','county']){
      const b=button(t(k),()=>switchTo(k));b.dataset.mapLevel=k;controls.append(b);
    }
    drawer.insertBefore(controls,drawer.querySelector('.sheet-list'));
    layers.pages(drawer.querySelector('.sheet-list'),drawer.querySelector('.pager'));
  }
  function turn(index){
    Array.from(nav.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
    pages.querySelectorAll('section').forEach((page,i)=>{page.hidden=index!==i;});
    pages.scrollTop=0;
  }
  copy.memory.tabs.forEach((caption,i)=>nav.append(button(caption,()=>turn(i))));
  function memory(){
    layers.open(notebook,'memory');showMemory();
  }
  const historyPanel=panel('log'),historyPager=node('nav','pager'),empty=node('p','',words.noMessages);
  if(historyPanel)historyPanel.replaceChildren(layers.dismiss(),node('h2','',words.messages),empty,alerts.messages,historyPager);
  function messages(){
    if(!historyPanel)return;
    empty.hidden=!!alerts.messages.childElementCount;
    layers.open(historyPanel,'messages',null,()=>historyPanel.classList.remove('reading'));
    historyPanel.classList.add('reading');
    layers.pages(alerts.messages,historyPager);
  }
  const history=button(words.messages,messages,'messages');
  notebook.append(history);
  register('pack',()=>{layers.open(sidebar,'pack');layers.pages(list,pager);});
  register('memory',memory);
  register('map',map);
  register('time',time);
  register('save',storage);
  let savePanel;
  function syncStorage(){
    if(!savePanel)return;
    for(const control of savePanel.controls)control.disabled=busy()||!!savePanel.pending;
  }
  function readStorage(){
    const opened=savePanel;
    if(!opened?.render)return;
    const pending={};
    opened.pending=pending;
    syncStorage();
    return rows=>{
      if(savePanel!==opened||opened.pending!==pending)return false;
      opened.pending=undefined;
      if(rows)opened.rows=rows;
      opened.render(opened.rows);
      syncStorage();
      return true;
    };
  }
  function storage(){
    const block=panel('save');
    if(!block)return;
    const select=block.querySelector('select');
    const options=Array.from(select?.options??[]);
    let slots=block.querySelector('.save-list');
    if(!slots){
      slots=node('div','save-list sheet-list');
      block.prepend(layers.dismiss(),slots,node('nav','pager'));
      trace?.place(block);
      block.append(node('small','trace-missing',words.logFailed));
    }
    if(select)select.parentElement.hidden=true;
    for(const b of block.querySelectorAll('[data-storage]'))b.hidden=!view.self&&b.dataset.storage==='save';
    layers.open(block,'save',null,()=>{
      savePanel=undefined;
      block.classList.remove('reading');
      if(!view.self)viewport.queueMicrotask(()=>{if(!view.self&&!layers.current())cards.refresh();});
    });
    block.classList.add('reading');
    const opened={selection:{},rows:undefined,pending:undefined,render:undefined,controls:[]};
    savePanel=opened;
    const pick=i=>{
      if(select.value!==String(i))opened.selection={};
      select.value=String(i);
      block.querySelector('h2').textContent=words.save+' '+(i+1);
      Array.from(slots.children).forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
      locate(i);
    };
    slots.replaceChildren(...options.map((o,i)=>{
      const b=button(words.save+' '+(i+1),()=>pick(i));
      b.dataset.saveSlot=i;b.disabled=true;return b;
    }));
    if(!select)return;
    const locate=layers.pages(slots,block.querySelector('.pager'),0,Number(select.value));
    pick(Number(select.value));
    const items=Array.from(slots.children);
    const actions=Array.from(block.querySelectorAll('[data-storage]'));
    opened.controls=[...actions,...items];
    for(const action of actions)action.disabled=true;
    const load=actions.find(b=>b.dataset.storage==='load');
    if(load)load.setAttribute('aria-haspopup',view.self?'dialog':'false');
    opened.render=rows=>{
      if(load)load.setAttribute('aria-haspopup',view.self&&!rows?.some(r=>r.current)?'dialog':'false');
      for(const [i,item] of items.entries()){
        const r=rows?.[i];
        const reason=r?.reason??r?.code;
        const progress=!r?words.unreadable:reason?(reason==='E-SAVE-EMPTY'?words.noSave:name(reason,words.unreadable)):
          formatGameTime(r)+(r.previous?' · '+words.old:'');
        item.textContent=words.save+' '+(i+1)+' · '+progress;
        item.title=item.textContent;
      }
    };
    const render=readStorage();
    saveInfo().then(render);
  }
  const departure=node('dialog','departure');
  stage.append(departure);
  function confirmDeparture(count){
    return new Promise(resolve=>{
      const cancel=button(copy.contact.stay,()=>departure.close('cancel'));
      const accept=button(copy.contact.close,()=>departure.close('accept'),'use');
      accept.dataset.confirm='departure';
      departure.replaceChildren(node('p','',fillCopy(copy.contact.leave,{count})),cancel,accept);
      departure.returnValue='';
      departure.onclose=()=>{
        const accepted=departure.returnValue==='accept';
        if(!accepted)stop();
        resolve(accepted);
      };
      departure.showModal();
    });
  }
  async function confirmLoad(){
    if(!view.self||savePanel?.rows?.some(r=>r.current))return true;
    if(!savePanel?.rows){say(words.failed,'error');return false;}
    return new Promise(resolve=>{
      let accepted=false;
      const confirm=button(words.read,()=>{accepted=true;layers.close();},'use');
      confirm.dataset.confirm='load';
      drawer.replaceChildren(node('h2','',words.load),confirm,button(words.cancel,()=>{layers.close();storage();}));
      layers.open(drawer,'confirm',null,()=>resolve(accepted));
    });
  }
  const start=button(t('open_world'),()=>startGame(false));
  const choose=button(t('choose_origin'),()=>{
    const action=view.menu.find(a=>a.act===view.opening.act);
    if(action)cards.edit(action);
  });
  start.dataset.opening='start';
  choose.dataset.opening='choose';
  const openSave=button(words.read,storage,'opening-save');
  const entry=node('nav','opening-actions');
  const restart=button(name(layout.recovery.restart),()=>startGame(true));
  restart.dataset.module='restart';
  entry.append(start,choose,openSave);
  root.append(entry);
  dock.append(restart);
  trace?.onMark(ok=>{if(ok)say(copy.trace.saved);else root.dataset.logFailed='';});
  const splitKey='atlas.rail';
  function width(n){
    n=Math.min(Math.max(250,n),Math.max(250,viewport.innerWidth*.61));
    sidebar.style.setProperty('--rail',n+'px');
    grip.setAttribute('aria-valuenow',String(Math.round(n)));
    return n;
  }
  grip.setAttribute('role','separator');grip.tabIndex=0;
  grip.setAttribute('aria-label',t('resize'));grip.setAttribute('aria-orientation','vertical');
  const remember=n=>{const size=width(n);try{viewport.localStorage.setItem(splitKey,String(size));}catch{}};
  try{const stored=Number(viewport.localStorage.getItem(splitKey));if(stored)width(stored);}catch{}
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

  const night=()=>view.now.daylightMinutes==null?null:
    Math.abs(view.now.minuteOfDay-details().day/2)>view.now.daylightMinutes/2;
  const fmt=(key,n)=>amountNode(key,n).textContent;
  const wear=l=>l.durability==null?'':` ${Math.round(l.durability*100)}%`;
  const lot=l=>name(l.resource)+' '+fmt(l.resource,l.qty??l.balance);
  const contact=copy.contact;
  const notices=new Set(['closedBeforeSleep','closedOnDeparture','declined']);
  const personal=()=>view.memory?.observerId===view.self.subject
    ?view.memory.records.filter(r=>r.kind==='event'&&(r.contact||notices.has(r.event?.type))):[];
  const dictionary=()=>({amountOf,labelOf:key=>key===view.self.subject?
    {text:personLabel(labels,key,view),translated:true}:labels.labelOf(key,'chronicle')});
  const describe=(resource,qty)=>{
    const amount=fmt(resource,qty),item=name(resource,copy.unknown.item);
    return amount.endsWith(item)?amount:amount+' '+item;
  };
  function report(r){
    const e=r.event;
    if(e.type==='trade'&&r.currency===e.wanted||e.type==='negotiate'&&r.currency===e.item){
      return fillCopy(e.type==='trade'?contact.sale:contact.bid,{
        peer:personLabel(labels,e.type==='trade'?e.counterparty:e.actor,view)??copy.unknown.person,
        item:describe(e.item,e.itemQuantity.qty),wanted:describe(e.wanted,e.wantedQuantity.qty)});
    }
    return formatChronicle(e,dictionary()).text;
  }
  const deadline=r=>fillCopy(contact.limit,{time:formatInstant(r.until,details().day)});
  const entryFor=r=>view.offers?.find(o=>o.id===r.reference);
  const answer=(a,sale)=>({'offer.accept':contact.accept,'offer.counter':contact.counter,
    'offer.cancel':sale?contact.decline:contact.reject})[a.op];
  let shown=[],lastSequence=0,interruptedBy;
  function showContacts(rows){
    const list=node('div','matters'),nav=node('nav','pager');
    for(const r of rows){
      const e=r.event,box=node('section','matter'),actions=node('div','answers');
      box.dataset.event=r.id;
      box.append(node('strong','',report(r)));
      if(e.type==='negotiate'){
        if(r.priorGive&&r.priorWant)box.append(node('p','',fillCopy(contact.prior,{
          give:describe(e.wanted,r.priorGive),want:describe(e.item,r.priorWant)})));
        const offer=entryFor(r);
        if(r.until!=null){
          const time=r.until<=view.now.minute?contact.expired:!offer?contact.ended:
            fillCopy(contact.left,{duration:formatGameDuration(offer.expiresIn)});
          box.append(node('p','',deadline(r)+' · '+time));
        }
        if(offer){
          const reason=offer.makerCannot??offer.cannot;
          if(reason)box.append(node('p','refusal',refused(reason)));
          const warning=formatTradeLoad(offer.afterTrade);
          if(warning)box.append(node('p','refusal',warning));
          for(const a of view.menu){
            const caption=answer(a,r.currency===e.item);
            if(!caption)continue;
            const link=a.bindings?.find(b=>a.slots.offer[b.slots.offer]===offer.id);
            if(link)actions.append(cards.command(a,link,caption,a.op==='offer.accept'?'use':''));
          }
        }
      }else if(e.type==='acceptAgreement'||e.type==='fulfillAgreement'){
        const agreement=view.obligations?.find(a=>a.id===r.reference);
        if(agreement){
          box.append(node('p','',formatAgreement(agreement,dictionary(),view)));
          for(const {a,link} of cards.links('agreement',agreement.id))actions.append(cards.command(a,link,caption(a,link)));
        }
        actions.append(button(contact.review,()=>{memory();turn(3);}));
      }else if(view.scene?.people.some(p=>p.id===e.actor)){
        actions.append(targetButton('person',e.actor));
      }
      if(error)box.append(node('p','refusal',error));
      box.append(actions);
      list.append(box);
    }
    layers.close();
    drawer.replaceChildren(layers.dismiss(),node('h2','',contact.title),list,nav);
    layers.open(drawer,'contacts',null,()=>{shown=[];});
    shown=rows.map(r=>r.id);
    layers.pages(list,nav,1);
  }
  function receive(restored){
    const records=personal().sort((a,b)=>a.at.sequence-b.at.sequence);
    const fresh=records.filter(r=>r.at.sequence>lastSequence);
    if(records.length)lastSequence=Math.max(lastSequence,records.at(-1).at.sequence);
    if(restored){
      for(const li of alerts.messages.querySelectorAll('[data-event]'))li.remove();
    }
    const incoming=fresh.filter(r=>r.contact&&r.event.type!=='trade'&&
      (!restored||r.event.type==='negotiate'&&entryFor(r)));
    const active=records.filter(r=>shown.includes(r.id)&&
      (r.event.type!=='negotiate'||entryFor(r)||error||view.now.minute>=r.until));
    const important=fresh.findLast(r=>r.event.type==='trade'&&r.currency===r.event.wanted)??fresh.at(-1);
    for(const r of restored?records.slice(-20):fresh){
      const text=report(r)+(r.until==null?'':' '+deadline(r)),at=formatGameTime(r.at);
      const li=!restored&&r===important&&!error?
        alerts.say(text,interruptedBy?'bad':'ok',at,false,interruptedBy??r.event.type):
        alerts.archive(text,'ok',at,r.event.type,undefined,undefined,restored);
      li.dataset.event=r.id;
      if(r.contact&&r.event.type!=='trade'){
        const open=button(li.textContent,()=>{
          const current=personal().find(f=>f.id===r.id);
          if(current)showContacts([current]);
        },'read-event');
        li.replaceChildren(open);
      }
    }
    interruptedBy=null;
    if(incoming.length||active.length)showContacts([...incoming,...active]);
    else if(layers.current()==='contacts')layers.close();
  }
  function showMemory(){
    const id=view.self.subject;
    const words=dictionary();
    try{
      let incomplete=false;
      const book=projectMemoryBook(id,view.memory,error=>{
        incomplete=true;
        console.warn('memory',{observerId:id,code:error.code,field:error.field,id:error.id,error});
      });
      if(notebook.open)renderPages(book,words);
      else pages.replaceChildren();
      if(incomplete)pages.prepend(node('p','',copy.memory.partial));
    }catch(error){
      console.warn('memory', {observerId:id,code:error.code,field:error.field,id:error.id,error});
      pages.replaceChildren(node('p','',copy.memory.invalid));
      nav.hidden=true;
    }
  }
  function renderPages(book,words){
    const selected=Array.from(nav.children).findIndex(b=>b.getAttribute('aria-pressed')==='true');
    const filter=pages.querySelector('select')?.value;
    const issues=renderMemoryBook(pages,book,words,{filter,withTime:true,context:view,onFocus:target=>{
      layers.close();
      if(target.person){
        const person=view.scene?.people.find(p=>p.id===target.person);
        if(person){switchTo('street');inspect('person',person.id);}
      }else if(target.place===view.here?.place){
        switchTo('street');inspect('here');
      }else if(target.agreement){
        const options=cards.links('agreement',target.agreement);
        if(options.length>1)inspect('agreement',target.agreement);
        else if(options.length)cards.edit(options[0].a,options[0].link.slots);
        else info('unavailable');
      }
    }});
    if(issues.length)console.warn('memory',issues);
    nav.hidden=false;
    turn(Math.max(0,selected));
  }
  // 可放下的随身批次。钱币不算货，穿在身上的不在候选里。
  function stowable(){
    const a=view.menu.find(a=>a.direction==='put');
    return (a?.slots.goods??[]).map((resource,goods)=>({a,goods,resource,...a.notes.goods[goods]}))
      .filter(l=>!details().currencies.includes(l.resource));
  }
  let unloading=false;
  function unload(resource){
    const queue=stowable().filter(l=>resource===undefined||l.resource===resource);
    if(!queue.length)return;
    held.clear();destination=null;running=false;
    const title=t(resource===undefined?'stowAll':'stowSame'), rows=node('ul','');
    rows.append(...queue.map(l=>node('li','',lot(l)+wear(l))));
    const confirm=button(name(queue[0].a.act),async()=>{
      confirm.disabled=unloading=true;
      const total=queue.length,op=queue[0].a.act;
      let placed=0;
      try{
        // 每放一批都换了序号，须到最新菜单里重找同一批。关掉窗口即停手。
        while(batches.open&&queue.length){
          const next=queue.shift();
          const l=stowable().find(l=>l.resource===next.resource&&l.durability===next.durability&&l.qty===next.qty);
          if(!l){
            alerts.say(words.reselect,'bad',clock(),false,op);
            return;
          }
          const done=await perform(l.a,{targets:{goods:l.resource},slots:{goods:l.goods},numbers:{qty:Number(l.qty)}});
          if(!done?.view||done.reply.result!=='ok'||done.reply.code||done.reply.stoppedByWatch)return;
          placed++;
          rows.firstElementChild.remove();
        }
        if(placed){
          alerts.say(fillCopy(words.unloaded,{placed,total}),placed===total?'ok':'bad',clock(),false,op);
        }
      }finally{unloading=false;batches.close();if(details())toggle('pack');}
    },'use');
    const cancel=button('×',()=>batches.close(),'close');
    cancel.setAttribute('aria-label',t('close'));
    batches.setAttribute('aria-label',title);
    batches.replaceChildren(cancel,node('h2','',title+' · '+name(view.here?.place)),rows,confirm);
    layers.close();batches.showModal();
  }
  function status(){
    const {self,now,here}=view, data=details();
    const weather=name(now.weather?.state,night()?t('moon'):t('sun'));
    const at=button('',bodyToggle,'where');
    const district=here?.chain.find(id=>data.settlement?.districts.some(d=>d.id===id));
    const placeName=here?.place!==district&&district?t('position',name(district),name(here.place)):name(here?.place,t('continuing'));
    at.append(node('b','',placeName),node('small','',formatGameTime(now)+'  ·  '+weather));
    bar.replaceChildren(at);
    const pressing=n=>data.impaired.includes(n.need);
    for(const need of self.needs){
      const meter=spec.meters[need.status];
      if(!meter)continue;
      const {key}=meter;
      const m=button('',bodyToggle,'meter '+key+(pressing(need)?' low':'')+(meter.reserve?' reserve':''));
      const percent=Math.round((1-need.severity)*100);
      m.append(node('span','',t(key)),node('em','',' '+percent+'%'),node('i',''));
      m.style.setProperty('--fill',percent+'%');
      m.title=name(need.status)+' '+percent+'%';
      bar.append(m);
    }
    const load=node('div',now.loadRatio>1?'load low':'load');
    load.append(node('b','',t('load')+' '+Math.round(now.loadRatio*100)+'%'),node('small','',Math.round(data.speed)+' '+t('speed')));
    corner.querySelectorAll('.load,.coins').forEach(e=>e.remove());
    const coins=self.carried.filter(l=>data.currencies.includes(l.resource));
    const funds=node('strong','coins',coins.map(l=>name(l.resource)+' '+l.balance).join(' · ')||t('money')+' 0');
    corner.append(funds,load);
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
      const label=name(item.resource,words.unknown)+(many?' #'+batch:'')+wear(item);
      const hit=targetButton('carried',index,label);
      line.append(hit,amountNode(item.resource,item.balance));
      const links=cards.links('carried',index);
      const first=links.find(({a})=>a.op==='ingest')??links.find(({a})=>a.direction==='wear'||a.direction==='doff')??links[0];
      if(first)line.append(cards.command(first.a,first.link,name(first.a.act),'use'));
      if(links.length>1)line.append(button(words.more,()=>inspect('carried',index),'more'));
      list.append(line);
    }
    if(!list.childElementCount)list.append(t('noBag'));
    if(layers.current()==='pack')layers.pages(list,pager);
  }

  function targetName(kind,key){
    switch(kind){
      case 'self':return words.self;
      case 'ground':{
        const item=view.scene?.goods[key];
        return item&&[item.mine?words.mine:words.other,lot(item)].join(' · ');
      }
      case 'carried':{
        const item=view.self.carried[key];return item&&lot(item)+wear(item);
      }
      case 'tool':return view.scene?.tools.includes(key)&&name(key,words.unknown);
      case 'source':{
        const s=view.scene?.sources[key];return s&&name(s.place)+' · '+name(s.product);
      }
      case 'person':return view.scene?.people.some(p=>p.id===key)&&name(key,t('unseen'));
      case 'offer':{
        const offer=view.offers?.find(o=>o.id===key);return offer&&t('offer',lot(offer.give),lot(offer.want));
      }
      case 'agreement':{
        const a=view.obligations?.find(r=>r.id===key);return a&&formatAgreement(a,{...labels,amountOf},view);
      }
      default:return name(view.here?.place,words.here);
    }
  }
  function targetButton(kind,key,label=targetName(kind,key)){
    const b=button(label,()=>inspect(kind,key),'target');
    b.dataset.target=kind;b.dataset.key=key;b.title=label;return b;
  }
  function inspect(kind,key=null){
    const caption=targetName(kind,key);
    if(!caption)return layers.close();
    focus={kind,key,snapshot:view.stateSeq};
    conversation();
  }
  function crowd(){
    const items=[...view.scene.people].sort((a,b)=>b.listings.length-a.listings.length).map(p=>{
      const b=button(name(p.id,t('unseen')),()=>go({...p.pos,person:p.id}),p.listings.length?'stall':'visitor');
      b.dataset.place=p.id;return b;
    });
    sheet('crowd',t('crowd',items.length),items);drawer.querySelector('.sheet-list').classList.add('crowd');
  }
  function caption(a,link){
    const {offer,recipe,id,goods,stock}=link.slots;
    let extra='';
    if(offer!==undefined){
      const o=view.offers.find(o=>o.id===a.slots.offer[offer]);
      extra=t('offer',lot(o.give),lot(o.want));
    }else if(recipe!==undefined)extra=name(a.slots.recipe[recipe]);
    else if(id!==undefined)extra=name(view.obligations.find(r=>r.id===a.slots.id[id]).deliver.resource);
    else if(goods!==undefined){
      const siblings=a.bindings.filter(b=>b.target.kind===link.target.kind&&b.target.key===link.target.key);
      const batch=siblings.length>1?' #'+(siblings.indexOf(link)+1):'';
      extra=fmt(a.slots.goods[goods],a.notes.goods[goods].qty)+wear(a.notes.goods[goods])+batch;
    }
    else if(stock!==undefined)extra=name(view.scene.sources[link.target.key].product);
    const label=a.op==='offer.cancel'&&link.target.kind!=='self'?contact.reject:
      a.op==='offer.post'?words.sell:a.op==='obligation.post'?words.hire:name(a.act);
    return [label,extra].filter(Boolean).join(' · ');
  }
  function conversation(error=''){
    if(!focus)return;
    const {kind,key}=focus;
    const person=kind==='person'?view.scene?.people.find(p=>p.id===key):null;
    const heading=targetName(kind,key);
    if(!view.scene||!heading){focus=null;layers.close();if(error)reselect(error);return;}
    const speech=node('blockquote','speech'),facts=node('div','facts'),choices=node('div','choices sheet-list'),nav=node('nav','pager');
    const offers=view.offers.filter(o=>person?person.listings.includes(o.id):kind==='offer'?key===o.id:kind==='self'?o.mine:kind==='here'&&o.place===view.here.place);
    const light=night()===null?'':t(night()?'nightGreeting':'dayGreeting');
    const lead=[light,view.now.weather?.precipMm>0?t('weather',name(view.now.weather.state)):null].filter(Boolean).join(' · ');
    const reply=traded&&person?.id===traded?'deal':offers.length?'selling':person?.activity==='idle'?'greet':'busy';
    const talk=addOns.get('narrator')?.render;
    speech.textContent=person?talk?.({person,offers,now:view.now})??
      (person.activity==='sleeping'?t('silent'):t('tale',lead,t(reply))):[lead,name(view.scene.facility)].filter(Boolean).join(' · ');
    if(person)facts.append(node('p','',copy.activity[person.activity]??copy.unknown.action));
    if(kind==='here'){
      const fixtures=formatTools(labels,view.scene.tools);
      if(fixtures)facts.append(node('p','',fixtures));
      if(spec.markets.includes(view.scene.facility))facts.append(node('p','',t(view.scene.marketDay.open?'marketOpen':'marketShut')));
    }
    if(kind==='source'){
      const source=view.scene.sources[key];
      facts.append(node('p','',t('remaining',lot({...source,resource:source.product}))));
    }
    for(const o of offers){
      facts.append(node('p','',t('offer',lot(o.give),lot(o.want))));
      for(const [k,label] of [['makerCannot',o.mine?'uitok_fld_own_cannot':'uitok_fld_maker_cannot'],['cannot','uitok_fld_cannot']]){
        if(!o[k])continue;
        if(k==='makerCannot'&&o.mine){
          const reason=o[k].facts?.reason??o[k].code;
          facts.append(node('p','refusal',o[k].facts?.ownerReason?refused(o[k]):copy.ownListing[reason]??refused(o[k])));
        }else facts.append(node('p','refusal',name(label)+' · '+refused(o[k])));
      }
      const warning=formatTradeLoad(o.afterTrade);
      if(warning)facts.append(node('p','refusal',warning));
    }
    if(error)facts.prepend(node('p','refusal',error));
    const links=cards.links(kind,key);
    const add=({a,link})=>choices.append(cards.command(a,link,caption(a,link)));
    links.forEach(add);
    if(kind==='here'){
      view.scene.sources.forEach((s,i)=>cards.links('source',i).forEach(add));
      view.scene.tools.forEach(tool=>cards.links('tool',tool).forEach(add));
      for(const [type,items] of [['ground',view.scene.goods],['source',view.scene.sources],['tool',view.scene.tools]]){
        items.forEach((value,i)=>choices.append(targetButton(type,type==='tool'?value:i)));
      }
      for(const entry of view.obligations??[])choices.append(targetButton('agreement',entry.id));
      for(const o of view.offers)if(cards.links('offer',o.id).length)choices.append(targetButton('offer',o.id));
      for(const p of view.scene.people)if(cards.links('person',p.id).length)choices.append(targetButton('person',p.id));
      choices.append(infoButton('here',words.here),infoButton('scene',words.near),infoButton('offers',t('selling')));
    }
    if(kind==='self'){
      choices.prepend(...nearbyButtons());
      choices.append(infoButton('self',words.possessions),infoButton('unavailable',words.unavailable));
      for(const a of view.menu.filter(a=>!a.bindings?.length)){
        trace?.ui(words.unmapped+' · '+a.op);
        choices.append(button(words.more+' · '+name(a.act),()=>cards.edit(a)));
      }
    }
    if(person){
      choices.append(button(words.morePeople,()=>{memory();turn(1);}));
    }
    if(!choices.children.length)facts.append(node('p','',words.noAction));
    if(!facts.textContent)facts.textContent=heading;
    const h=node('h2','',heading);h.title=heading;facts.title=facts.textContent;
    dialogue.replaceChildren(layers.dismiss(),h,speech,facts,choices,nav);
    const anchor=()=>kind==='person'?Array.from(pins.children).find(b=>b.dataset.place===key):
      pins.querySelector(kind==='here'?'.inspect':'.self');
    const selected=focus;
    layers.open(dialogue,'target',anchor,()=>{if(focus===selected)focus=null;});
    focus=selected;
    layers.pages(choices,nav,5);
  }
  function switchTo(next){
    if(!details()||(!details().scene&&next!=='county'))return;
    if(next!==level)trace?.ui(copy.trace.map + ' · '+t(next));
    layers.close();destination=null;held.clear();level=next;focus=null;controls();draw();
    if(next==='county'&&!details().county.backdrop)show();
  }
  function nearbyButtons(){
    if(level!=='street')return [];
    const s=details(),buttons=[];
    if(view.scene.people.length)buttons.push(button(t('crowd',view.scene.people.length),crowd,'company'));
    for(const exit of s.scene.exits) {
      const glyph=exit.dx>0?'→':exit.dx<0?'←':exit.dy>0?'↑':'↓';
      const b=button(glyph+' '+(exit.id===s.settlement.id?t(s.settlement.districts.length?'out':'outskirts'):name(exit.id)),
        ()=>go({...exit,warned:!!b.dataset.withdraw}),'exit');
      cards.warnButton(b,{op:'walk'},view,{target:{kind:'exit',key:exit.id}});
      b.dataset.place=exit.id;buttons.push(b);
    }
    return buttons;
  }
  function controls(){
    const s=details(), travel=s.county.travel;
    tabs.replaceChildren();
    for(const key of ['street','settlement','county']){
      const b=button(key==='settlement'?name(s.settlement?.id,t(key)):t(key),()=>switchTo(key),key===level?'selected':'');
      b.dataset.level=key;b.disabled=!!travel&&key!=='county';tabs.append(b);
    }
    tabs.hidden=level==='street';
    corner.hidden=level!=='street';
    title.textContent=name(s.settlement?.id);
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
    if(level==='street'&&mini.clientWidth)paintMap(mini,view,'mini',pose,theme,dpr);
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
    if(level==='street'){
      const me=button(words.self,()=>inspect('self'),'pin self');
      const here=button(words.here,()=>inspect('here'),'pin inspect');
      me.title=words.self;here.title=name(view.here?.place,words.here);
      markers.push(me,here);
      // No world coordinates are exposed for site inventory. Keep these
      // targets at the location label instead of inventing map positions.
      const shelf=node('div','site-items');
      for(const [kind,values] of [['source',view.scene.sources],['tool',view.scene.tools],['ground',view.scene.goods]]){
        if(!values.length)continue;
        const key=kind==='tool'?values[0]:0;
        const label=targetName(kind,key);
        if(values.length===1)shelf.append(targetButton(kind,key,label));
        else{
          const b=button(label+' +'+(values.length-1),()=>sheet('objects',words.local,
            values.map((value,i)=>targetButton(kind,kind==='tool'?value:i))));
          b.title=label;b.dataset.objects=kind;shelf.append(b);
        }
      }
      if(shelf.childElementCount)markers.push(shelf);
    }
    pins.replaceChildren(...markers);
    layers.place();
    if((trail||arrivals)&&!rendering){
      rendering=true;
      viewport.requestAnimationFrame(()=>{rendering=false;draw();});
    }
  }
  // A trip owns only presentation data. Count motion once the matching
  // snapshot arrives, never from the intended destination or animation.
  function finishWalk(reason='',kind='bad'){
    if(!trip||trip.pending)return;
    const done=trip;trip=null;
    const {op,source,at,summary,arrival,overloaded,onRoad}=done;
    if(!summary&&!reason)return;
    const warning=reason||(onRoad?words.paused:overloaded?words.loadedWalk:'');
    const text=[warning,summary].filter(Boolean).join(' ');
    if(warning||arrival)alerts.say(text,warning?kind:'ok',at,false,op,null,source,done.seq);
    else alerts.archive(text,'ok',at,op,source,done.seq);
  }
  function settleWalk(next){
    if(!trip?.pending)return;
    const {reply,params}=trip.pending;
    trip.pending=null;
    const scene=next.spatial?.scene,pos=scene?.pos,road=next.spatial?.county.travel;
    const prior=step?.before??view,before=prior.spatial?.scene?.pos;
    const moved=pos&&(pos.x!==before?.x||pos.y!==before?.y||next.here?.place!==prior.here?.place)
      ||road&&road.elapsed!==(prior.spatial?.county.travel?.elapsed??0);
    const arrived=next.spatial?.settlement?.id&&next.spatial.settlement.id!==trip.from;
    if(moved){
      const elapsed=next.now.minute-trip.start;
      const time=elapsed?formatGameDuration(elapsed):words.shortWalk;
      const place=road?name(road.to):[...new Set([arrived&&name(next.spatial.settlement.id),name(next.here?.place)].filter(Boolean))].join(' · ');
      const template=road?words.alongRoad:params?.stop||reply.stoppedByWatch?words.stoppedAt:words.walked;
      trip.summary=fillCopy(template,{place:place||words.here,time});
      trip.at=formatGameTime(next.now);
      trip.arrival=arrived;
      trip.onRoad=!!road;
      trip.overloaded||=next.now.loadRatio>1;
    }
    if(reply.stoppedByWatch)return finishWalk(interruption(reply));
    if(params?.stop)return finishWalk(words.halted);
    if(params?.cell){
      if(!moved||reply.pathDone&&(params.cell.x!==pos?.x||params.cell.y!==pos?.y)){
        destination=null;held.clear();finishWalk(words.blocked);
      }else if(!held.size&&(!destination||reply.pathDone&&destination.x===pos.x&&destination.y===pos.y))finishWalk();
    }else if(!road||!params?.leg||!running&&!stopRequested)finishWalk();
  }
  function blockedWalk(){
    const reason=view.unavailable?.find(r=>r.op==='walk');
    const text=reason?refused(reason,true):words.blocked;
    if(trip)finishWalk(text);
    else alerts.say(text,'bad',clock(),false,reason?.act??row('walk')?.act);
  }
  async function walkStep(action,params){
    step={params,source:alerts.source(),before:view};
    try{
      const next=await perform(action,params);
      // Some embedders return the snapshot instead of driving receipt/update.
      if(next?.reply&&!step.recorded){
        receipt(action.act,next.reply);
        if(next.view)settleWalk(next.view);
      }
      return next;
    }finally{step=null;}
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
    layers.close();focus=null;
    // The engine only projects visible people at the actor's current site.
    if(target.person&&view.scene.people.some(p=>p.id===target.person))return inspect('person',target.person);
    if(target.place&&view.here?.place===target.place)return inspect('here');
    held.clear();destination=target;
    move();
  }
  const delay=ms=>new Promise(done=>viewport.setTimeout(done,ms));
  async function advance(place,stop=false){
    const a=row('walk');
    if(!a?.slots.place.includes(place)){blockedWalk();return;}
    return walkStep(a,{targets:{place},...(stop?{stop:true}:{leg:15})});
  }
  async function journey(place){
    if(travelling)return;
    travelling=running=true;
    try{
      if(view.stall?.places.includes(place)&&!await confirmDeparture(view.stall.count))return;
      do{
        const next=await advance(place);
        if(!running||next?.reply.result!=='ok'||next.reply.stoppedByWatch||!next.view?.spatial?.county.travel)break;
        await delay(310);
      }while(running);
    }finally{
      running=false;
      try{
        if(stopRequested&&details()?.county.travel?.to===place)await advance(place,true);
        finishWalk();
      }finally{
        stopRequested=travelling=false;
        if(details())controls();
      }
    }
  }
  function heldOffset(){
    const dir=Array.from(held.values()).at(-1);
    return dir?{x:dir[0]*3,y:dir[1]*3}:null;
  }
  function viewOptions(){
    if(level==='county')return {panel:level};
    const offset=view?.stall&&moving&&!destination&&heldOffset();
    return offset?{previewOffset:offset}:{};
  }
  async function move(){
    if(moving)return;
    moving=true;
    let checked=null;
    try{
      while(details()?.scene&&level==='street'&&(destination||held.size)){
        const pos=details().scene.pos, dir=Array.from(held.values()).at(-1);
        const delta=heldOffset();
        const goal=destination??{x:pos.x+delta.x,y:pos.y+delta.y};
        if(goal.x===pos.x&&goal.y===pos.y){
          destination=null;
          if(goal.person)inspect('person',goal.person);
          else if(goal.place&&goal.place===view.here?.place)inspect('here');
          break;
        }
        const action=row('walk');
        if(!action){
          blockedWalk();
          destination=null;held.clear();break;
        }
        const cell={x:goal.x,y:goal.y};
        if(view.stall&&!goal.warned&&goal!==checked){
          const before=view,planned=view.stall.previewTarget,generation=moveGeneration;
          const plan=planned?.x===cell.x&&planned.y===cell.y?view.stall:await preview(cell);
          if(!plan||view!==before){stop();break;}
          if(generation!==moveGeneration)continue;
          // 松键结束连续走，已按下的这一步照常处理。换方向或点了别处才丢弃旧预览。
          if(destination?destination!==goal:!dir||(held.size&&dir!==Array.from(held.values()).at(-1)))continue;
          if(plan.leaving){
            if(!await confirmDeparture(plan.count))break;
            if(view!==before){stop();break;}
            // 一次同意只交给本次目标，不能带到换方向或改点的新目标。
            if(!destination)held.clear();
          }
          checked=goal;
        }
        const {view:next,reply}=await walkStep(action,{cell,approach:true})??{};
        if(!next?.spatial?.scene||reply?.result!=='ok'||reply.stoppedByWatch){
          destination=null;held.clear();
          break;
        }
        if(destination===goal&&reply.pathDone&&!goal.place&&!goal.person)destination=null;
        const segment=trail;
        if(segment)await delay(Math.max(0,segment.dt*(segment.points.length-1)-30));
      }
    }finally{moving=false;finishWalk();}
  }
  canvas.onclick=e=>{
    const p=cursor?.from(e.offsetX,e.offsetY);
    if(p)alerts.action(copy.trace.cell + ' · '+t(level)+' · '+p.x+','+p.y);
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
    if(tinyWindow()||batches.open||departure.open||root.querySelector('.recovery[open],.overwrite[open]')||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='Escape'&&!e.isComposing){
      if(!details()&&layers.current()==='edit')return;
      layers.close();stop();if(details())switchTo('street');
      else if(view.menu[0])cards.edit(view.menu[0]);
      return;
    }
    if(!details()||e.target.matches('input,select,textarea')||tinyWindow())return;
    const shortcut={KeyB:'pack',KeyJ:'memory',KeyM:'map'}[e.code];
    if(shortcut){if(!e.repeat)toggle(shortcut);return;}
    if(!keys[e.code]||level!=='street')return;
    e.preventDefault();if(e.repeat)return;
    layers.close();
    alerts.action(copy.trace.move + ' · '+e.code);
    held.set(e.code,keys[e.code]);destination=null;focus=null;move();
  });
  viewport.addEventListener('keyup',e=>{if(held.delete(e.code)&&!held.size&&!step)finishWalk();});
  viewport.addEventListener('blur',stop);
  new viewport.ResizeObserver(()=>{if(details())draw();}).observe(canvas);
  const tinyWindow=()=>viewport.innerWidth<800||viewport.innerHeight<420;
  let reconnect,error='';
  function notify(key,text){
    if(key==='offline'){
      stop();
      if(!reconnect)say(words.offline,'offline');
      viewport.clearTimeout(reconnect);
      reconnect=viewport.setTimeout(()=>show(),2000);
    }else if(!key){
      viewport.clearTimeout(reconnect);reconnect=undefined;alerts.connected();
    }else if(!['waiting','stale','interrupted'].includes(key))alerts.say(text,'error',clock(),false,null,layout.notices[key]);
  }
  function receipt(op,reply){
    lastReply=reply;
    interruptedBy=reply.contact&&reply.stoppedByWatch?op:null;
    if(interruptedBy)alerts.hide();
    const walking=op===row('walk')?.act;
    error=reply.result==='rejected'||reply.result==='error'?refused(reply,walking):
      reply.stoppedByWatch&&!reply.contact?interruption(reply):'';
    const detail=feedback?.textContent&&!reply.stoppedByWatch&&reply.code!=='E-ACT-STALE'&&!(walking&&error);
    const text=reply.facts?.emptyStreet?t('empty_street'):detail?feedback.textContent:error||name(op);
    const kind=reply.result==='error'?'error':error?'bad':'ok';
    if(walking){
      if(step)step.recorded=true;
      const prior=step?.before??view;
      trip??={op,source:step?.source??alerts.source(),start:prior.now.minute,from:prior.spatial.county.from,at:clock()};
      trip.seq=reply.stateSeq;
      if(reply.result==='ok')trip.pending={reply,params:step?.params};
      else finishWalk(text,kind);
    }else{
      finishWalk();
      if((!unloading||kind!=='ok'||reply.code)&&(!reply.contact||error))alerts.say(text,kind,clock(),detail,op);
    }
    const recovery=root.querySelector('.recovery[open]');
    if(recovery&&!recovery.querySelector('.export-log')){
      recovery.append(button(words.exportLog,alerts.exportLog,'export-log'));
    }
    if(error)stop();
    loaded=reply.result==='ok'&&(op===layout.enumKeys.save+'.load'||reply.facts?.switched===true||op===view?.opening?.act);
    if(loaded)layers.close();
    if(!details())return;
    if(reply.save&&reply.result==='ok'){
      held.clear();destination=trail=focus=null;running=false;
      if(loaded){
        lastTown=lastSite=undefined;
        pages.replaceChildren();
        turn(0);
        notebook.close();
      }
    }
    traded=null;
    if(reply.result!=='ok'){pendingTrade=null;return;}
    if(reply.trail&&details().scene){
      const points=[details().scene.pos,...reply.trail];
      trail={points,start:viewport.performance.now(),dt:Math.min(83,640/points.length)};
    }
    if(pendingTrade&&row('offer.accept')?.act===op){
      traded=view.scene.people.find(p=>p.listings.includes(pendingTrade.id))?.id;
    }
    pendingTrade=null;
  }
  function update(next){
    alerts.restored(layout.title);
    // Interpolate only witnessed movement within the current scene.
    // Newly visible arrivals start at this building's own threshold.
    arrivals=null;
    const restored=view?.self?.subject!==next.self?.subject||loaded||next.stateSeq<view?.stateSeq;
    if(restored){
      lastSequence=0;
      trip=null;
      if(view?.self&&view.self.subject!==next.self?.subject){
        // The load was requested by the outgoing subject. Its receipt
        // belongs to that subject too, even when the save is valid.
        alerts.reset();
      }
      layers.close();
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

    settleWalk(next);
    if(next.spatial)assertDay(next.spatial.day);
    view=next;loaded=false;
    root.classList.add('visual');
    root.classList.toggle('opening',!view.self);
    root.classList.toggle('inworld',!!details());
    stage.hidden=!details();
    entry.hidden=!!view.self||!view.opening;
    restart.hidden=!view.opening?.identity;
    openSave.hidden=!view.saveInfo?.some(s=>s.day!==undefined||s.code!=='E-SAVE-EMPTY'&&s.reason);
    root.classList.toggle('reshaping',!!view.self?.reshape);
    cards.refresh(error,lastReply);
    if(!details()){stop();lastSite=lastTown=undefined;trail=focus=null;pages.replaceChildren();return;}
    showMemory();
    if(!lastTown||lastTown!==details().county.from){
      level='street';focus=null;trail=null;
    }
    if(details().county.travel)level='county';
    else if(lastSite===null)level='street';

    lastTown=details().county.from;lastSite=view.here?.place??null;
    status();controls();draw();
    if(focus&&['source','ground','carried'].includes(focus.kind)&&focus.snapshot!==view.stateSeq)layers.close();
    if(focus)conversation(error);
    if(layers.current()==='time'){layers.close();time();}
    receive(restored);
    error='';
  }
  return {update,receipt,detach:alerts.detach,register,confirmLoad,warnButton:cards.warnButton,notify,quick:cards.quick,
    loaded:()=>loaded,panel:viewOptions,saveSelection:()=>savePanel?.selection,readStorage,syncStorage};
}
