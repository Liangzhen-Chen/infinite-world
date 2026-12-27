import copy from './chronicle.zh.json' with { type:'json' };

const words = copy.trace;

// 只有本机试玩宿主给页面打标。上报始终用原始 fetch，避免把日志自己的故障再报给日志。
export function installTrace(viewport) {
  if (viewport.location.hostname !== '127.0.0.1') return;
  const doc = viewport.document;
  const send = viewport.fetch.bind(viewport);
  const url = new URL('../playtest-trace', viewport.location.href);
  let reset = 0, errors = 0;
  // One host owns the minute window, even across tabs and reloads. Reserve
  // before fetch so a page closing with a keepalive in flight cannot reuse it.
  const key='playtest:'+doc.body.dataset.playtest;
  let quota={until:0,left:0},active=false,timerId,leaving=false;
  const unsent=[];
  function remember(value){
    quota=value;
    try{viewport.localStorage.setItem(key,JSON.stringify(value));}catch{}
  }
  async function post(kind, text, walkEnd) {
    try {
      if (Date.now() >= reset) { reset = Date.now() + 60000; errors = 0; }
      if (kind === 'error' && ++errors > 30) return false;
      const response = await send(url, {
        method:'POST', headers:{'content-type':'application/json'}, credentials:'omit', mode:'same-origin',
        redirect:'error', keepalive:true, body:JSON.stringify({kind, text:text.slice(0,500), walkEnd}),
      });
      if(kind==='ui'&&response.ok&&response.headers.has('Trace-Remaining')){
        remember({until:Number(response.headers.get('Trace-Reset')),left:Number(response.headers.get('Trace-Remaining'))});
      }
      return response.ok;
    } catch { return false; }
  }
  async function drain(){
    if(leaving||!viewport.navigator.onLine||!unsent.length)return;
    try{quota=JSON.parse(viewport.localStorage.getItem(key))??quota;}catch{}
    const now=Date.now();
    if(now>=quota.until)quota={until:now+60000,left:300};
    if(!quota.left){
      timerId=viewport.setTimeout(()=>{timerId=undefined;pump();},quota.until-now);
      return;
    }
    remember({...quota,left:quota.left-1});
    const {line,walkEnd,resolve}=unsent.shift();
    const ok=await post('ui',line,walkEnd);
    if(!ok)doc.body.dataset.logFailed='';
    resolve?.(ok);
  }
  async function pump(){
    if(active||timerId!==undefined||leaving||!viewport.navigator.onLine)return;
    active=true;
    try{
      while(unsent.length&&!leaving&&viewport.navigator.onLine&&timerId===undefined){
        if(viewport.navigator.locks)await viewport.navigator.locks.request(key,drain);
        else await drain();
      }
    }finally{active=false;}
  }
  // Only hand off work that has never been sent. Neither a submitted
  // keepalive nor a game action can be replayed by the next page.
  const pendingKey=key+':pending';
  function resume(){
    leaving=false;
    try{
      const pending=viewport.localStorage.getItem(pendingKey);
      if(pending){
        viewport.localStorage.removeItem(pendingKey);
        unsent.unshift(...JSON.parse(pending));
      }
    }catch{doc.body.dataset.logFailed='';}
    void pump();
  }
  viewport.addEventListener('pagehide',()=>{
    leaving=true;
    if(!unsent.length)return;
    try{
      const prior=JSON.parse(viewport.localStorage.getItem(pendingKey))??[];
      viewport.localStorage.setItem(pendingKey,JSON.stringify(prior.concat(unsent)));
      unsent.length=0;
    }catch{doc.body.dataset.logFailed='';}
  });
  viewport.addEventListener('pageshow',resume);
  viewport.addEventListener('online',pump);
  resume();
  function notice(line,walkEnd){
    return new Promise(resolve=>{unsent.push({line,walkEnd,resolve});void pump();});
  }
  const ui = text => { void notice(text); };
  const error = text => { void post('error', text); };
  const message = value => typeof value === 'string' ? value : value?.message ?? words.unknown;
  const source = value => {
    try {
      const path = new URL(value, viewport.location.href);
      return path.origin === url.origin ? path.pathname.split('/').pop() : words.external;
    } catch { return words.unknownFile; }
  };
  viewport.addEventListener('error', e => {
    const file = e.filename || e.target?.src || e.target?.href;
    error([e.message || words.loadError, file && source(file), e.lineno, e.colno].filter(Boolean).join(' · '));
  }, true);
  viewport.addEventListener('unhandledrejection', e => error(words.rejection + ' · ' + message(e.reason)));
  viewport.fetch = async (input, init) => {
    const file = source(input?.url ?? input);
    try {
      const response = await send(input, init);
      if (!response.ok) error(words.requestError + ' · ' + file + ' · HTTP ' + response.status);
      return response;
    } catch (e) {
      error(words.requestError + ' · ' + file + ' · ' + message(e));
      throw e;
    }
  };

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'trace-mark';
  button.textContent = words.mark;
  const form = doc.createElement('form');
  form.className = 'trace-note';
  form.hidden = true;
  const input = doc.createElement('input');
  input.maxLength = 240;
  input.placeholder = words.placeholder;
  input.setAttribute('aria-label', words.prompt);
  input.autocomplete = 'off';
  const confirm = doc.createElement('button');
  confirm.textContent = words.save;
  const cancel = doc.createElement('button');
  cancel.type = 'button';
  cancel.textContent = words.cancel;
  const toast = doc.createElement('output');
  toast.className = 'trace-toast';
  toast.hidden = true;
  form.append(input, confirm, cancel);
  const hide = () => { form.hidden = true; button.focus({preventScroll:true}); };
  button.onclick = () => {
    if (!form.hidden) return hide();
    form.hidden = false;
    input.focus({preventScroll:true});
  };
  cancel.onclick = hide;
  form.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape' && !e.isComposing) hide();
  };
  let timer,report;
  form.onsubmit = async e => {
    e.preventDefault();
    if (confirm.disabled) return;
    confirm.disabled = true;
    const text = input.value;
    hide();
    const ok = await post('mark', text);
    confirm.disabled = false;
    if (ok && input.value === text) input.value = '';
    if(report){report(ok);return;}
    toast.textContent = ok ? words.saved : words.failed;
    toast.hidden = false;
    viewport.clearTimeout(timer);
    timer = viewport.setTimeout(() => { toast.hidden = true; }, 2200);
  };

  doc.addEventListener('toggle', e => {
    if (e.target.matches?.('dialog[open]')) {
      const title = e.target.getAttribute('aria-label') || e.target.querySelector('h2')?.textContent;
      if (title) ui(words.open + ' · ' + title);
    }
  }, true);
  doc.addEventListener('click', e => {
    const hit = e.target.closest('button,summary');
    if (!hit || hit === button || form.contains(hit)) return;
    const parent = hit.closest('dialog,section,form,article');
    const what = hit.getAttribute('aria-label') ?? hit.textContent.trim();
    const {place, level, module, op} = hit.dataset;
    const item = hit.closest('.item')?.querySelector('span')?.textContent;
    ui([words.click, parent?.querySelector('h2,h3')?.textContent, item, what, place ?? level ?? module ?? op].filter(Boolean).join(' · '));
  }, true);
  doc.addEventListener('change', e => {
    if (e.isTrusted && e.target.matches('select[data-code]')) {
      ui(words.choose + ' · ' + e.target.dataset.code + ' · ' + e.target.selectedOptions[0]?.textContent);
    }
  }, true);
  return {
    ui,
    notice,
    onMark(fn){report=fn;},
    mount(head) { head.append(button); doc.body.append(form, toast); },
    place(bar) { bar.append(button); },
  };
}
