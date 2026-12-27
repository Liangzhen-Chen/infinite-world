import assert from 'node:assert/strict';
import {desktopBounds, worldBounds, panel, prepare, saveControl} from './point-click.mjs';

const sizes=[[2048,1020],[1638,800],[1092,540],[2560,1275],[1366,650],[911,433],
  [1200,700],[1280,650],[2400,1200],[3840,2000],[900,1000],[800,420]];

async function checkSurface(page,expected=1,pack=null){
  if(pack){
    await worldBounds(page);
    const rail=page.locator('.rail:visible');
    assert.equal(await rail.count(),1);
    assert.ok(await rail.evaluate((r,original)=>r===original&&r.matches('.sheet')&&
      r.querySelector(':scope > .pack > .kit')!==null,pack));
    assert.equal(await page.locator('[data-module="pack"]').getAttribute('aria-pressed'),'true');
  }else await desktopBounds(page);
  const active=page.locator('.sheet:visible,.order:visible,.reading:visible');
  assert.equal(await active.count(),expected);
  const {height,width}=page.viewportSize();
  const dock=await page.locator('.dock').boundingBox();
  assert.ok(dock.y+dock.height<=height&&dock.x>=0&&dock.x+dock.width<=width);
  if(!expected)return;
  const box=await active.boundingBox();
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=dock.y,JSON.stringify({box,dock}));
  const bad=await active.locator('button:visible').evaluateAll(buttons=>buttons.filter(b=>{
    const r=b.getBoundingClientRect();
    return r.height<36||parseFloat(getComputedStyle(b).fontSize)<14||
      !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }).map(b=>b.outerHTML.slice(0,140)));
  assert.deepEqual(bad,[]);
}

// Save and restore the same live snapshot between real exchanges / pickups.
// The original playthrough then continues in the exact same world.
export async function windows({page,shot,save,run,kind}){
  const before=page.viewportSize();
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await save('save',2);
    await run(async()=>{
      await checkSurface(page);
      const overlaps=await page.evaluate(()=>{
        const toast=document.querySelector('.toast').getBoundingClientRect();
        return Array.from(document.querySelectorAll('.vitals,.compass,.levels,.order[open] input,.order[open] button')).filter(el=>{
          const r=el.getBoundingClientRect();
          return r.width&&r.height&&r.left<toast.right&&r.right>toast.left&&r.top<toast.bottom&&r.bottom>toast.top;
        }).map(el=>el.className||el.tagName);
      });
      assert.deepEqual(overlaps,[],kind+' '+width+'x'+height);
      await shot('window-'+width+'x'+height+'-'+kind);
    });
    await save('load',2,true);
  }
  await page.setViewportSize(before);
}

export async function lastSlot({page,shot,save,count}){
  const before=page.viewportSize(),slot=count-1;
  const chosen=page.locator('[data-save-slot="'+slot+'"][aria-pressed="true"]:visible:enabled');
  await page.setViewportSize({width:800,height:420});
  await panel(page,'save');
  await page.locator('[data-save-slot]:visible:enabled').first().waitFor();
  await checkSurface(page);
  assert.ok(await page.locator('.reading [data-next]:visible:enabled').count());
  await saveControl(page,'save',slot);
  for(const size of [before,{width:911,height:433},{width:800,height:420}]){
    await page.setViewportSize(size);
    await chosen.waitFor();
    await checkSurface(page);
  }
  await shot('window-last-slot');
  await page.keyboard.press('Escape');
  for(const op of ['save','load']){
    await panel(page,'save');
    await chosen.waitFor();
    await checkSurface(page);
    assert.equal((await save(op,slot,op==='load'?false:undefined)).save.slot,slot);
  }
  await page.setViewportSize(before);
}

async function checkPages(page,rail=null){
  const surface=page.locator('.sheet:visible,.order:visible,.reading:visible');
  const list=surface.locator('.sheet-list:visible');
  const next=surface.locator('[data-next]:visible:enabled');
  let count=0;
  do{
    await checkSurface(page,1,rail);
    if(!await list.count())break;
    const pageRows=list.locator(':scope > :visible');
    count+=await pageRows.count();
    assert.ok(await pageRows.evaluateAll(rows=>rows.every(row=>{
      const r=row.getBoundingClientRect(),parent=row.parentElement.getBoundingClientRect();
      return r.height>=36&&r.top>=parent.top-1&&r.bottom<=parent.bottom+1&&r.left>=parent.left-1&&r.right<=parent.right+1;
    })),await surface.getAttribute('class'));
    if(!await next.count())break;
    await next.click();
  }while(true);
  if(await list.count())assert.equal(count,await list.locator(':scope > *').count());
}

export async function shortLists(page,open){
  const before=page.viewportSize();
  for(const [width,height] of sizes.filter(([width,height])=>width<1000||height<600)){
    await page.setViewportSize({width,height});
    await page.keyboard.press('Escape');
    await open();
    await checkPages(page);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize(before);
}

export async function panels({page,shot,row}){
  const before=page.viewportSize();
  await page.keyboard.press('Escape');
  const pack=await page.locator('.rail.sheet:has(.pack > .kit)').elementHandle();
  await checkSurface(page,0);
  await panel(page,'pack');
  for(const size of [{width:911,height:433},before]){
    await page.setViewportSize(size);
    await checkSurface(page,1,pack);
  }
  await panel(page,'map');
  await checkSurface(page);
  await page.keyboard.press('Escape');
  await checkSurface(page,0);
  for(const open of ['pack','memory','map','save','time','body']){
    const toggle=page.locator(open==='body'?'.where':'[data-module="'+open+'"]').first();
    for(let attempt=0;attempt<10;attempt++){
      await toggle.click();
      if(open==='save')await page.locator('[data-save-slot="0"]:enabled').waitFor();
      await checkSurface(page,1,open==='pack'?pack:null);
      await toggle.click();
      await checkSurface(page,0);
    }
  }
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    for(const open of ['pack','memory','map','save','time','body','self','inspect']){
      const selector={body:'.where',self:'.pin.self',inspect:'.pin.inspect'}[open]??'[data-module="'+open+'"]';
      await page.locator(selector).first().click();
      if(open==='save')await page.locator('[data-save-slot="0"]:enabled').waitFor();
      await checkPages(page,open==='pack'?pack:null);
      if(open==='memory'){
        for(const tab of await page.locator('.notebook .bookmarks button:visible').all()){
          await tab.click();
          await checkSurface(page);
          assert.equal(await tab.getAttribute('aria-pressed'),'true');
        }
        await page.locator('.notebook .messages').click();
        await checkPages(page);
      }
      await page.keyboard.press('Escape');
    }
  }
  await page.setViewportSize(before);
  await pack.dispose();
  const load=await saveControl(page,'load',2);
  await load.waitFor();
  assert.equal(await load.getAttribute('data-confirm'),'load');
  await page.keyboard.press('Escape');
  await checkSurface(page,0);
  const a=row('time'),value=String(a.numbers.minutes.max);
  await prepare(page,a,{},{minutes:value});
  for(const [width,height] of [...sizes,[700,400],[799,420],[800,419],[before.width,before.height]]){
    await page.setViewportSize({width,height});
    if(width<800||height<420){
      await page.locator('.tiny').waitFor();
      assert.equal(await page.locator('button:visible, .world:visible, .order:visible').count(),0);
      await shot('window-tiny-'+width+'x'+height);
    }else{
      await checkSurface(page);
      assert.equal(await page.locator('.order:visible input[type=number]').inputValue(),value);
    }
  }
  await page.keyboard.press('Escape');
  await panel(page,'map');
  const next=page.locator('.drawer [data-next]');
  if(await next.isEnabled()){
    await next.click();
    const first=await page.locator('.drawer [data-command]:visible').first().getAttribute('title');
    await page.setViewportSize({width:911,height:433});
    await page.setViewportSize(before);
    assert.equal(await page.locator('.drawer [data-command]:visible').first().getAttribute('title'),first);
  }
  await page.keyboard.press('Escape');
}
