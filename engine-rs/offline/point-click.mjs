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

export async function saveControl(page,op,slot=0){
  await panel(page,'save');
  await page.locator('[data-save-slot="'+slot+'"]').click();
  const button=page.locator('[data-storage="'+op+'"]');
  if(op!=='load')return button;
  await button.click();
  return page.locator('[data-confirm="load"]');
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
    else if(kind==='place')await page.locator('[data-module="map"]').click();
    else if(kind==='carried')await panel(page,'pack');
    else if(kind==='self')await page.locator('.pin.self').click();
    else await page.locator('.inspect').click();
    if(!['place','time','self'].includes(kind)){
      const hit=page.locator('[data-target="'+kind+'"][data-key="'+key+'"]:visible');
      await (await reveal(page,hit)).click();
    }
    const slotSelector=Object.entries(link.slots).map(([k,i])=>'[data-bind-'+k+'="'+i+'"]').join('');
    const command=await reveal(page,page.locator('[data-command="'+action+'"]'+slotSelector+':visible'));
    if(await command.getAttribute('data-immediate')!==null)return command;
    await command.click();
  }
  const card=page.locator('form[data-action="'+action+'"]:visible');
  await card.waitFor();
  for(const [slot,index] of Object.entries(indexes))await choose(page,card,slot,index);
  for(const [key,value] of Object.entries(numbers))await card.locator('input[data-code="'+key+'"]').fill(String(value));
  return card.locator('button[type=submit]');
}

export async function desktopBounds(page){
  const bounds=await page.evaluate(()=>{
    const field=document.querySelector('.world').getBoundingClientRect();
    return [field.width,field.height,document.documentElement.scrollWidth,document.documentElement.scrollHeight];
  });
  const {width,height}=page.viewportSize();
  assert.deepEqual(bounds,[width,height,width,height]);
  assert.equal(await page.locator('.rail:visible, main:visible').count(),0);
}
