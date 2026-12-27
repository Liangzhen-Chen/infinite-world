import copy from './chronicle.zh.json' with { type:'json' };

const words = copy.trace;

// 只有本机试玩宿主给页面打标。上报始终用原始 fetch，避免把日志自己的故障再报给日志。
export function installTrace(viewport) {
  if (viewport.location.hostname !== '127.0.0.1') return;
  const doc = viewport.document;
  const send = viewport.fetch.bind(viewport);
  const url = new URL('../playtest-trace', viewport.location.href);
  let reset = 0, errors = 0, events = 0;
  async function post(kind, text, walkEnd) {
    try {
      if (Date.now() >= reset) { reset = Date.now() + 60000; errors = events = 0; }
      if (kind === 'error' && ++errors > 30 || kind === 'ui' && ++events > 300) return false;
      const response = await send(url, {
        method:'POST', headers:{'content-type':'application/json'}, credentials:'omit', mode:'same-origin',
        redirect:'error', keepalive:true, body:JSON.stringify({kind, text:text.slice(0,500), walkEnd}),
      });
      return response.ok;
    } catch { return false; }
  }
  const ui = text => { void post('ui', text); };
  // While the browser knows it is offline, retain just the unsent notices.
  // No game request or previously submitted write is retried.
  const unsent=[];
  viewport.addEventListener('online',()=>{
    for(const {line,walkEnd,resolve} of unsent.splice(0))resolve(post('ui',line,walkEnd));
  });
  function notice(line,walkEnd){
    if(viewport.navigator.onLine)return post('ui',line,walkEnd);
    return new Promise(resolve=>unsent.push({line,walkEnd,resolve}));
  }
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
