import assert from 'node:assert/strict';
import {browser,c,opening} from './browser.mjs';

await browser(async ui=>{
  const {row,act,balance}=ui;
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  await act(opening,{place:0,lodge,species:0,origin:0});
  const pick=row('stow','pick');
  const goods=pick.slots.goods.findIndex((r,i)=>Number(pick.notes.goods[i].qty)<=pick.numbers.qty.max&&
    Number(pick.notes.goods[i].qty)>1&&c.items[r].mass>0&&balance(r)===0n&&balance(r,'stored')===BigInt(pick.notes.goods[i].qty)&&
    !Object.values(c.sources).flat().some(s=>s.vessel&&s.product===r));
  assert.ok(goods>=0,JSON.stringify(pick.notes.goods));
  const resource=pick.slots.goods[goods];
  const qty=Number(pick.notes.goods[goods].qty);
  const before=ui.v.now;
  const seq=ui.v.stateSeq;
  await act(pick,{goods},{qty});
  const loaded=ui.v.now;
  assert.equal(balance(resource),BigInt(qty));
  assert.equal(balance(resource,'stored'),0n);
  assert.ok(!row('stow','pick')?.slots.goods.includes(resource));
  assert.ok(!ui.v.scene.goods.some(l=>l.mine&&l.resource===resource));
  assert.ok(loaded.loadRatio>before.loadRatio);
  assert.ok(loaded.speedFactor<=before.speedFactor);
  const replay=await ui.send({payload:'act',act:pick.act,slots:{goods},numbers:{qty},stateSeq:seq});
  assert.equal(replay.code,'E-ACT-STALE');
  assert.deepEqual(await ui.view(),ui.v);
  const put=row('stow','put');
  await act(put,{goods:put.slots.goods.indexOf(resource)},{qty});
  assert.equal(balance(resource),0n);
  assert.equal(balance(resource,'stored'),BigInt(qty));
  assert.equal(ui.v.now.loadRatio,before.loadRatio);
  assert.equal(ui.v.now.speedFactor,before.speedFactor);
  assert.ok(row('stow','pick').slots.goods.includes(resource));
  console.log('ZERO',resource,qty,'load',before.loadRatio,loaded.loadRatio,ui.v.now.loadRatio,'speed',before.speedFactor,loaded.speedFactor,ui.v.now.speedFactor);
});
