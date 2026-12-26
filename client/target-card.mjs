import copy from './chronicle.zh.json' with {type:'json'};
const words=copy.screen;

// The native controls remain the one source of drafts, cascade choices and
// submission. Buttons expose those exact options without a dropdown.
export function actionCards({main,node,button,surfaces,viewport,name,trace,getView}){
  let editing;
  const formFor=a=>Array.from(main.querySelectorAll('.order form')).find(f=>f.dataset.action===a.actionId);
  const labelFor=(form,slot)=>Array.from(form.querySelectorAll('select')).find(el=>el.dataset.code===slot);
  function prepare(a,slots={}){
    if(!getView().menu.includes(a))return;
    const form=formFor(a);
    if(!form)return;
    const chosen=new Set();
    function select(slot){
      if(chosen.has(slot))return true;
      const parent=a.cascade?.[slot]?.by;
      if(parent&&parent in slots&&!select(parent))return false;
      const input=labelFor(form,slot);
      const option=Array.from(input?.options??[]).find(o=>o.value===String(slots[slot]));
      if(!option||option.disabled)return false;
      input.value=option.value;
      input.dispatchEvent(new viewport.Event('change'));
      chosen.add(slot);
      return true;
    }
    if(Object.keys(slots).every(select))return form;
  }
  function edit(a,slots={},error=''){
    const form=prepare(a,slots);
    if(!form)return;
    const box=form.parentElement;
    surfaces.open(box,'edit',null,()=>{editing=null;});
    editing={action:a.actionId,slots,seq:getView().stateSeq};
    form.querySelector('.picker')?.remove();
    form.querySelector('.close')?.remove();
    form.querySelector('.refusal')?.remove();
    form.classList.remove('choosing');
    if(!a.resumable&&getView().self)form.prepend(surfaces.dismiss());
    if(error)form.append(node('p','refusal',error));
    const heading=form.querySelector('h3');
    const subject=Object.keys(slots).map(k=>labelFor(form,k).selectedOptions[0].textContent);
    heading.textContent=[name(a.act),...subject].join(' · ');
    heading.title=heading.textContent;
    const show=()=>{
      for(const input of form.querySelectorAll('select')){
        const slot=input.dataset.code;
        const label=input.parentElement;
        input.hidden=true;
        const search=label.querySelector('input[type=search]');
        if(search)search.hidden=true;
        const pick=label.querySelector('button')??button('',null,'pick');
        pick.onclick=()=>choose(input);
        pick.dataset.pick=slot;
        pick.dataset.index=input.value;
        pick.textContent=input.selectedOptions[0]?.textContent||words.choose;
        pick.title=pick.textContent;
        pick.disabled=slot in slots;
        label.append(pick);
      }
    };
    function choose(input){
      const picker=node('section','picker');
      const close=()=>{picker.remove();form.classList.remove('choosing');show();};
      const list=node('div','sheet-list'),nav=node('nav','pager');
      const search=node('input','');
      search.type='search';search.placeholder=words.choose;
      const fill=()=>{
        const choices=Array.from(input.options).filter(o=>!o.disabled&&o.textContent.includes(search.value.trim()));
        list.replaceChildren(...choices.map(o=>{
          const b=button(o.textContent,()=>{
            if(o.disabled||!form.isConnected)return;
            input.value=o.value;
            input.dispatchEvent(new viewport.Event('change',{bubbles:true}));
            trace?.ui(words.choose+' · '+o.textContent);
            close();
          });
          b.title=o.textContent;b.dataset.choice=o.value;return b;
        }));
        surfaces.pages(list,nav);
      };
      search.oninput=fill;
      picker.append(button(words.back,close),search,list,nav);
      form.append(picker);form.classList.add('choosing');fill();
    }
    show();
  }
  function command(a,link,caption,cls=''){
    const immediate=a.op==='offer.accept';
    const b=button(caption,e=>{
      if(e.detail>1)return;
      if(immediate)prepare(a,link.slots)?.requestSubmit();
      else edit(a,link.slots);
    },cls);
    if(immediate)b.dataset.immediate='';
    b.title=caption;b.dataset.op=a.op;b.dataset.command=a.actionId;b.dataset.group=a.group;
    for(const [k,i] of Object.entries(link.slots))b.setAttribute('data-bind-'+k.toLowerCase(),String(i));
    return b;
  }
  function links(kind,key=null){
    return getView().menu.flatMap(a=>(a.bindings??[]).filter(b=>b.target.kind===kind&&b.target.key===key).map(link=>({a,link})));
  }
  function refresh(error){
    const view=getView();
    if(!view.self||view.self.reshape){
      const first=view.menu[0];
      if(first)edit(first);
      return;
    }
    if(!editing)return;
    const a=view.menu.find(m=>m.actionId===editing.action);
    // No numeric slot or target reference survives a different snapshot.
    if(!a)return surfaces.close();
    if(editing.seq===view.stateSeq||!Object.keys(editing.slots).length)return edit(a,editing.slots,error);
    // A resource name can outlive its owner or lot. Never substitute a
    // same-named item from the new menu for the rejected selection.
    surfaces.close();
  }
  function quick(a){
    if(a.op==='time'||a.op==='sleep'||a.resumable)prepare(a)?.requestSubmit();
    else edit(a);
  }
  return {command,links,edit,refresh,quick,prepare};
}
