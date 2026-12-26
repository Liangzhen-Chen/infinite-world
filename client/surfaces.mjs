import copy from './chronicle.zh.json' with {type:'json'};
const words=copy.screen;

// One active surface. Opening a panel also cancels pending navigation.
// Page position belongs to the live element, not a copy of the world.
export function surfaces({viewport,root,node,button,dock,stop}){
  let active,position,resize;
  const tiny=node('div','tiny',words.tiny);
  root.append(tiny);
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
  function pages(list,footer,size=0){
    let first=0;
    const back=button(words.previous,()=>turn(-1)),next=button(words.next,()=>turn(1)),at=node('span','');
    next.dataset.next='';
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
  }
  const dismiss=()=>{
    const x=button('×',close,'close');
    x.setAttribute('aria-label',words.close);return x;
  };
  return {open,close,place,pages,dismiss,current:()=>active?.key,box:()=>active?.box};
}

export function alerts({viewport,root,node,button,trace,feedback}){
  const toast=node('aside','toast'),text=node('span',''),count=node('b','');
  toast.setAttribute('role','status');
  const dismiss=button('×',hide,'close');
  dismiss.setAttribute('aria-label',words.dismiss);
  toast.append(text,count,dismiss);root.append(toast);
  toast.hidden=true;
  const messages=[];
  let timer,last,repeat=0,failed=false,clicked='';
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(b)clicked=b.getAttribute('aria-label')||b.title||b.textContent.trim();
  },true);
  function hide(){toast.hidden=true;last=null;viewport.clearTimeout(timer);}
  function say(message,kind='ok',at,detail=false){
    if(!message)return;
    viewport.clearTimeout(timer);
    repeat=last===message?repeat+1:1;last=message;
    toast.hidden=false;toast.dataset.kind=kind;
    if(feedback){
      if(detail)text.replaceChildren(feedback);
      else{if(text.contains(feedback))root.append(feedback);text.textContent=message;}
    }else text.textContent=message;
    count.textContent=repeat>1?' × '+repeat+' '+words.again:'';
    dismiss.hidden=kind==='ok';
    const line=[at,kind,message+count.textContent,clicked,viewport.innerWidth+'×'+viewport.innerHeight].filter(Boolean).join(' · ');
    messages.unshift(line);messages.length=Math.min(20,messages.length);
    trace?.notice(line).then(ok=>{if(!ok){failed=true;root.dataset.logFailed='';}});
    if(kind!=='offline')timer=viewport.setTimeout(hide,kind==='ok'?2500:3000);
  }
  return {say,hide,messages,failed:()=>failed,reset(){messages.length=0;hide();},
    connected(){if(toast.dataset.kind==='offline')hide();},
    exportLog(){
      const file=new Blob([messages.slice().reverse().join('\n')],{type:'text/plain;charset=utf-8'});
      const a=node('a','');a.href=viewport.URL.createObjectURL(file);a.download='playtest.txt';a.click();
      viewport.setTimeout(()=>viewport.URL.revokeObjectURL(a.href),1000);
    }};
}
