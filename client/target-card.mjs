import copy from './chronicle.zh.json' with {type:'json'};
import {fillCopy} from './chronicle.mjs';
const words=copy.screen;

// The native controls remain the one source of drafts, cascade choices and
// submission. Buttons expose those exact options without a dropdown.
export function actionCards({root,node,button,surfaces,viewport,name,trace,getView,reselect}){
  let editing;
  const formFor=a=>Array.from(root.querySelectorAll('.order form')).find(f=>f.dataset.action===a.actionId);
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
  function edit(a,slots={},error='',selected=slots){
    const form=prepare(a,selected);
    if(!form)return;
    const box=form.parentElement;
    surfaces.open(box,'edit',null,()=>{editing=null;});
    editing={action:a.actionId,slots,view:getView(),form};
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
        const query=search.value.trim().toLowerCase();
        const choices=Array.from(input.options).filter(o=>!o.disabled&&o.textContent.toLowerCase().includes(query));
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
    return form;
  }
  function warnButton(b,a,view,link){
    const s=view.stall;
    if(!s)return;
    const target=link?.target;
    if(a.op==='sleep'&&s.sleep||a.op==='walk'&&target&&
        (target.kind==='place'?s.places:target.kind==='exit'?s.exits:[]).includes(target.key)){
      b.dataset.withdraw=String(s.count);
      b.textContent+=' · '+fillCopy(copy.contact.warning,{count:s.count});
      b.title=b.textContent;
    }
  }
  function command(a,link,caption,cls=''){
    const immediate=a.op==='sleep'||a.op==='offer.accept'||a.op==='offer.cancel'&&link.target.kind!=='self'||link.target.kind==='place'&&a.op==='walk';
    const b=button(caption,e=>{
      if(e.detail>1)return;
      if(immediate){
        const form=prepare(a,link.slots);
        if(form&&link.target.kind==='place')surfaces.close();
        form?.requestSubmit();
      }
      else edit(a,link.slots);
    },cls);
    if(immediate)b.dataset.immediate='';
    b.title=caption;b.dataset.op=a.op;b.dataset.command=a.actionId;b.dataset.group=a.group;
    warnButton(b,a,getView(),link);
    for(const [k,i] of Object.entries(link.slots))b.setAttribute('data-bind-'+k.toLowerCase(),String(i));
    return b;
  }
  function links(kind,key=null){
    return getView().menu.flatMap(a=>(a.bindings??[]).filter(b=>b.target.kind===kind&&b.target.key===key).map(link=>({a,link})));
  }
  // Indices belong to one projection. A refusal itself advances the input
  // sequence, so compare the visible lot and the whole binding on both sides.
  function option(a,key,i){
    const {carriedIndex,...facts}=a.notes?.[key]?.[i]??{};
    return [key,a.slots[key][i],facts];
  }
  function identity(view,a,{target,slots}){
    let subject=target.key;
    if(target.kind==='carried')subject=view.self.carried[target.key];
    if(target.kind==='ground')subject=view.scene.goods[target.key];
    if(target.kind==='source')subject=view.scene.sources[target.key];
    const selection=Object.entries(slots).map(([key,i])=>option(a,key,i));
    return JSON.stringify([view.here?.place,target.kind,subject,selection]);
  }
  function currentBinding(a,view){
    const old=editing.view.menu.find(row=>row.actionId===editing.action);
    const link=old.bindings?.find(b=>b.slots===editing.slots);
    let slots={};
    if(link){
      const key=identity(editing.view,old,link);
      if(old.bindings.filter(b=>identity(editing.view,old,b)===key).length!==1)return;
      const matching=a.bindings?.filter(b=>identity(view,a,b)===key);
      if(matching?.length!==1)return;
      slots=matching[0].slots;
    }else if(Object.keys(editing.slots).length)return;
    // A picker can select a second lot in addition to the target that
    // opened the editor. Check its full projection before restoring it.
    const selected={...slots};
    for(const input of editing.form.querySelectorAll('select')){
      const key=input.dataset.code;
      if(key in selected||!input.value)continue;
      const before=JSON.stringify(option(old,key,Number(input.value)));
      const matches=row=>(row.slots[key]??[]).flatMap((_,i)=>
        JSON.stringify(option(row,key,i))===before?[i]:[]);
      const current=matches(a);
      if(current.length!==1||matches(old).length!==1)return;
      selected[key]=current[0];
    }
    return {slots,selected};
  }
  function refresh(error,reply){
    const view=getView();
    if(view.self?.reshape||!view.self&&!view.opening){
      const first=view.menu[0];
      if(first)edit(first,{},error);
      return;
    }
    if(!editing)return;
    const a=view.menu.find(m=>m.actionId===editing.action);
    if(a&&(editing.view.stateSeq===view.stateSeq||!Object.keys(a.slots).length))return edit(a,editing.slots,error);
    if(!error)return surfaces.close();
    if(a&&reply?.stateSeq===view.stateSeq&&reply.code!=='E-ACT-STALE'&&!reply.advancedMinutes){
      const match=currentBinding(a,view);
      if(match&&edit(a,match.slots,error,match.selected))return;
    }
    reselect(error);
  }
  function quick(a){
    if(a.op==='time'||a.op==='sleep'||a.resumable)prepare(a)?.requestSubmit();
    else edit(a);
  }
  return {command,links,edit,refresh,quick,prepare,warnButton};
}
