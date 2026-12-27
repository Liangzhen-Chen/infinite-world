import copy from './chronicle.zh.json' with {type:'json'};
const words=copy.screen;

// One active surface. Opening a panel also cancels pending navigation.
// Page position belongs to the live element, not a copy of the world.
export function surfaces({viewport,root,node,button,dock,stop}){
  let active,position,resize;
  const tiny=node('div','tiny',words.tiny);
  root.append(tiny);
  root.addEventListener('click',event=>{
    if(event.detail>1&&event.target.closest('[type=submit],[data-immediate],[data-storage],[data-remedy],.quick')){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  function place(){
    if(!active)return;
    const {box,anchor}=active;
    if(!anchor)return;
    const r=anchor()?.getBoundingClientRect();
    const x=r?.left??viewport.innerWidth/2,y=r?.top??viewport.innerHeight/2;
    const maxX=viewport.innerWidth-box.offsetWidth-10;
    box.style.left=Math.max(10,Math.min(maxX,(r?.right??x)+10<=maxX?(r?.right??x)+10:x-box.offsetWidth-10))+'px';
    box.style.top=Math.max(10,Math.min(dock.getBoundingClientRect().top-box.offsetHeight-8,y-box.offsetHeight/3))+'px';
  }
  function close(){
    resize?.disconnect();resize=null;
    if(!active)return;
    const {box,done}=active;
    active=null;position=null;
    if(box.open)box.close();
    box.hidden=true;
    done?.();
    for(const b of dock.children)b.setAttribute('aria-pressed','false');
  }
  function open(box,key,anchor,done){
    close();stop();
    active={box,key,anchor,done};
    box.hidden=false;
    if(box.show&&!box.open)box.show();
    for(const b of dock.children)b.setAttribute('aria-pressed',String(b.dataset.module===key));
    resize=new viewport.ResizeObserver(()=>{position?.();place();});
    resize.observe(box);
    place();
  }
  viewport.addEventListener('resize',()=>{position?.();place();});
  viewport.addEventListener('pointerdown',e=>{
    if(active&&!root.classList.contains('opening')&&!root.classList.contains('reshaping')&&!active.box.contains(e.target)&&!dock.contains(e.target)&&
       !e.target.closest('.recovery,.trace-note,.toast,.meter,.compass,.where,.unload'))close();
  },true);
  function pages(list,footer,size=0,first=0){
    const back=button(words.previous,()=>turn(-1)),next=button(words.next,()=>turn(1)),at=node('span','');
    back.dataset.previous='';next.dataset.next='';
    footer.replaceChildren(back,at,next);
    const items=Array.from(list.children);
    let count;
    function layout(){
      const unit=parseFloat(viewport.getComputedStyle(root).getPropertyValue('--u'))||1;
      count=Math.max(1,Math.floor(list.clientHeight/(unit*50)));
      if(size)count=Math.min(size,count);
      first=Math.max(0,Math.min(first,Math.max(0,items.length-1)));
      const offset=Math.floor(first/count)*count;
      items.forEach((item,i)=>{item.hidden=i<offset||i>=offset+count;});
      back.disabled=offset===0;
      next.disabled=offset+count>=items.length;
      at.textContent=(1+Math.floor(first/count))+' / '+Math.max(1,Math.ceil(items.length/count));
      footer.style.visibility=back.disabled&&next.disabled?'hidden':'visible';
      if(size)next.textContent=words.more;
    }
    function turn(direction){
      const start=Math.floor(first/count)*count+direction*count;
      if(start<0||start>=items.length)return;
      first=start;layout();
    }
    list.onwheel=e=>{e.preventDefault();if(e.deltaY)turn(Math.sign(e.deltaY));};
    position=layout;
    layout();
    return index=>{first=index;layout();};
  }
  const dismiss=()=>{
    const x=button('×',close,'close');
    x.setAttribute('aria-label',words.close);return x;
  };
  return {open,close,place,pages,dismiss,current:()=>active?.key,box:()=>active?.box};
}

export function alerts({viewport,root,node,button,trace,feedback,notice}){
  const toast=node('aside','toast'),text=notice,count=node('b','');
  text.classList.add('hint');
  toast.setAttribute('role','status');
  const dismiss=button('×',hide,'close');
  dismiss.setAttribute('aria-label',words.dismiss);
  toast.append(text,count,dismiss);root.append(toast);
  toast.hidden=true;
  const messages=node('ol','sheet-list messages-list');
  let timer,last,repeat=0,clicked='';
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(b)clicked=b.getAttribute('aria-label')||b.title||b.textContent.trim();
  },true);
  function hide(){toast.hidden=true;last=null;viewport.clearTimeout(timer);}
  function detach(){
    if(feedback&&text.contains(feedback)){
      text.textContent=feedback.textContent;
      root.append(feedback);
    }
  }
  function say(message,kind='ok',at,detail=false,op,code,source=clicked,walkEnd){
    if(!message)return;
    viewport.clearTimeout(timer);
    repeat=last===message&&toast.dataset.kind===kind?repeat+1:1;last=message;
    toast.hidden=false;toast.dataset.kind=kind;
    if(op)toast.dataset.code=op;
    else delete toast.dataset.code;
    if(detail)text.replaceChildren(feedback);
    else{
      if(feedback&&text.contains(feedback))root.append(feedback);
      const line=node('span','',message);
      if(code)line.dataset.code=code;
      text.replaceChildren(line);
    }
    count.textContent=repeat>1?' × '+repeat+' '+words.again:'';
    dismiss.hidden=kind==='ok';
    const shown=text.textContent+count.textContent;
    const entry=archive(shown,kind,at,op,source,walkEnd);
    if(kind==='ok'||kind==='bad')timer=viewport.setTimeout(hide,kind==='ok'?2500:3000);
    return entry;
  }
  function archive(shown,kind,at,op,source=clicked,walkEnd,restored=false){
    const line=[at,kind,shown,source,viewport.innerWidth+'×'+viewport.innerHeight].filter(Boolean).join(' · ');
    const entry=node('li','',[at,shown].filter(Boolean).join(' · '));
    entry.title=entry.textContent;
    if(op)entry.dataset.code=op;
    entry.dataset.kind=kind;
    messages.prepend(entry);
    while(messages.childElementCount>20)messages.lastElementChild.remove();
    if(!restored)trace?.notice(line,walkEnd).then(ok=>{if(!ok)root.dataset.logFailed='';});
    return entry;
  }
  return {say,archive,detach,source:()=>clicked,hide,messages,toast,action(text){clicked=text;trace?.ui(text);},
    reset(){messages.replaceChildren();clicked='';hide();},
    connected(){if(toast.dataset.kind==='offline')hide();},
    restored(op){if(toast.dataset.kind==='error'&&toast.dataset.code===op)hide();},
    exportLog(){
      const lines=Array.from(messages.children,item=>item.textContent).reverse();
      const file=new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'});
      const a=node('a','');a.href=viewport.URL.createObjectURL(file);a.download='playtest.txt';a.click();
      viewport.setTimeout(()=>viewport.URL.revokeObjectURL(a.href),1000);
    }};
}
