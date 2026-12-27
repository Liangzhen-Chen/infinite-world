// Drive the displayed buttons. The read-only menu tells us which visible
// object to visit. Every world change must come from the browser click.
import assert from 'node:assert/strict';

export async function reveal(page, locator) {
  const next=page.locator('[data-next]:visible:enabled').last();
  while(!await locator.first().isVisible()){
    if(!await next.count())break;
    await next.click();
  }
  await locator.first().waitFor({state:'visible',timeout:4000});
  return locator.first();
}

export async function panel(page,key){
  const button=page.locator('[data-module="'+key+'"]');
  if(await button.getAttribute('aria-pressed')!=='true')await button.click();
}

export async function inspectWait(page){
  await panel(page,'time');
  await page.locator('.drawer [data-command="act_wait"]:visible').click();
  const form=page.locator('.order:visible form[data-action="act_wait"]');
  await form.waitFor();
  assert.ok(await form.locator('button[type="submit"]').isEnabled());
  await page.keyboard.press('Escape');
}

export async function inspectPanel(page,key){
  const block=page.locator('#uitok_blk_'+key);
  if(!await block.isVisible()){
    await page.keyboard.press('Escape');
    await page.locator(['here','scene','offers'].includes(key)?'.pins .inspect':'.where').click();
    await (await reveal(page,page.locator('[data-info="'+key+'"]:visible'))).click();
  }
  await block.waitFor();
  return block;
}

// Start on a fresh page. Each observation first checks the live toast,
// then visits the notebook and remembers the actual newest DOM node.
export function receiptHistory(page,rows){
  let previous,history=[],last,repeat=0;
  return async (op,result,before=null)=>{
    assert.ok(op);
    const toast=page.locator('.toast:visible');
    const kind=result.result==='error'?'error':result.result==='ok'&&!result.stoppedByWatch?'ok':'bad';
    let silent=false,text,count;
    if(kind==='ok'&&before?.menu.some(a=>a.op==='walk'&&a.act===op)){
      await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
      const after=await (await page.request.post(new URL('../menu',page.url()).href,{data:{payload:'ui',command:'view'}})).json();
      assert.equal(after.stateSeq,result.stateSeq);
      assert.ok(after.now.minute>before.now.minute||after.here?.place!==before.here?.place||
        JSON.stringify(after.spatial.scene.pos)!==JSON.stringify(before.spatial.scene.pos));
      silent=before.spatial.county.from===after.spatial.county.from&&after.now.loadRatio<=1;
    }
    if(silent){
      assert.equal(await page.locator('.toast:visible[data-code="'+op+'"]').count(),0);
    }else{
      await toast.waitFor();
      assert.equal(await toast.count(),1);
      assert.equal(await toast.getAttribute('data-code'),op);
      assert.equal(await toast.getAttribute('data-kind'),kind);
      const notice=toast.locator('.notice');
      await notice.waitFor();
      text=(await notice.innerText()).trim();
      assert.ok(text,op);
      count=(await toast.locator(':scope > b').innerText()).trim();
      if(count){
        assert.equal(last,text);
        assert.equal(count,'× '+(repeat+1)+' 次');
        repeat++;
      }else repeat=1;
      last=text;
      assert.equal(await toast.locator('.close').isVisible(),kind!=='ok');
    }
    await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
    await panel(page,'memory');
    await page.locator('.notebook .messages').click();
    const first=rows.first();
    await first.waitFor();
    assert.equal(await rows.count(),Math.min(20,history.length+1));
    assert.equal(await first.getAttribute('data-code'),op);
    assert.equal(await first.getAttribute('data-kind'),kind);
    const fresh=(await first.innerText()).trim();
    assert.ok(fresh,op);
    if(silent)assert.match(fresh,/走到了.+，用了.+。$/);
    else assert.ok(fresh.endsWith([text,count].filter(Boolean).join(' ')),JSON.stringify({op,text,count,fresh}));
    if(previous){
      assert.equal(await first.evaluate((row,old)=>row===old,previous),false);
      assert.equal(await rows.nth(1).evaluate((row,old)=>row===old,previous),true);
      await previous.dispose();
    }
    previous=await first.elementHandle();
    history=[fresh,...history].slice(0,20);
    assert.deepEqual(await rows.allTextContents(),history);
    await page.keyboard.press('Escape');
  };
}

export async function saveControl(page,op,slot=0){
  await panel(page,'save');
  const target=page.locator('[data-save-slot="'+slot+'"]');
  const first=page.locator('[data-save-slot]:visible:enabled').first();
  await first.waitFor();
  while(!await target.isVisible()){
    const direction=slot<Number(await first.getAttribute('data-save-slot'))?'previous':'next';
    const turn=page.locator('.reading [data-'+direction+']:visible:enabled');
    assert.equal(await turn.count(),1,'unreachable save slot '+slot);
    await turn.click();
  }
  await target.click();
  assert.equal(await target.getAttribute('aria-pressed'),'true');
  const button=page.locator('[data-storage="'+op+'"]');
  await button.waitFor();
  if(op!=='load'||await button.getAttribute('aria-haspopup')!=='dialog')return button;
  await button.click();
  const confirm=page.locator('[data-confirm="load"]:visible');
  await confirm.waitFor();
  return confirm;
}

export async function choose(page,card,slot,index){
  assert.ok(index>=0,slot);
  const pick=card.locator('[data-pick="'+slot+'"]');
  if(await pick.getAttribute('data-index')!==String(index)){
    await pick.click();
    await (await reveal(page,card.locator('[data-choice="'+index+'"]'))).click();
  }
  assert.equal(await pick.getAttribute('data-index'),String(index),slot);
}

export async function prepare(page,a,choices={},numbers={}){
  assert.ok(a);
  await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
  const action=a.actionId??a.act;
  if(!a.bindings){
    const res=await page.request.post(new URL('../menu',page.url()).href,{data:{payload:'ui',command:'view',bindings:true}});
    a=(await res.json()).menu.find(r=>r.actionId===action);
    assert.ok(a,action);
  }
  const indexes=Object.fromEntries(Object.entries(choices).map(([k,v])=>{
    const i=typeof v==='number'?v:a.slots[k].indexOf(v);
    assert.ok(i>=0&&i<a.slots[k].length,action+' '+k+' '+v);
    return [k,i];
  }));
  const link=a.bindings.find(b=>Object.entries(b.slots).every(([k,i])=>indexes[k]===undefined||indexes[k]===i));
  assert.ok(link,JSON.stringify([action,indexes,a.bindings]));
  const {kind,key}=link.target;
  if(kind!=='opening'&&kind!=='reshape'){
    await page.keyboard.press('Escape');
    if(kind==='time')await panel(page,'time');
    else if(kind==='place')await panel(page,'map');
    else if(kind==='carried')await panel(page,'pack');
    else if(kind==='self')await page.locator('.pin.self').click();
    else await page.locator('.inspect').click();
    if(!['place','time','self'].includes(kind)){
      const hit=page.locator((kind==='carried'?'.kit ':'.choices ')+'[data-target="'+kind+'"][data-key="'+key+'"]:visible');
      await (await reveal(page,hit)).click();
    }
    const slotSelector=Object.entries(link.slots).map(([k,i])=>'[data-bind-'+k.toLowerCase()+'="'+i+'"]').join('');
    const command=await reveal(page,page.locator('[data-command="'+action+'"]'+slotSelector+':visible'));
    if(await command.getAttribute('data-immediate')!==null)return command;
    await command.click();
  }
  const card=page.locator('form[data-action="'+action+'"]:visible');
  if(kind==='opening'&&!await card.isVisible())await page.locator('[data-opening="choose"]').click();
  await card.waitFor();
  for(const [slot,index] of Object.entries(indexes))await choose(page,card,slot,index);
  for(const [key,value] of Object.entries(numbers))await card.locator('input[data-code="'+key+'"]').fill(String(value));
  return card.locator('button[type=submit]');
}

export async function worldBounds(page){
  const bounds=await page.evaluate(()=>{
    const field=document.querySelector('.world').getBoundingClientRect();
    return [field.width,field.height,document.documentElement.scrollWidth,document.documentElement.scrollHeight];
  });
  const {width,height}=page.viewportSize();
  assert.deepEqual(bounds,[width,height,width,height]);
  assert.equal(await page.locator('main:visible').count(),0);
}

export async function desktopBounds(page){
  await worldBounds(page);
  assert.equal(await page.locator('.rail:visible, main:visible').count(),0);
}
