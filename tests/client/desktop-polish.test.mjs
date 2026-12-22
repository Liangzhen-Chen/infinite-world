import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRefusal, formatReceipt } from '../../client/chronicle.mjs';
import realLabels from '../../world/i18n/labels.zh.json' with {type:'json'};

test('忙碌拒因只使用同处人物的活动，并保持菜单和回执用语一致', () => {
  const labels = { ...realLabels, person_reed:'阿苇', person_fern:'阿蕨', act_deliver:'交货' };
  const reasonText = key => realLabels[key].label;
  for (const [activity, text] of Object.entries({walking:'赶路',working:'做工',gathering:'采集',sleeping:'睡觉',packing:'整理物品',eating:'吃喝'})) {
    for (const issuer of ['person_reed','person_fern']) {
      const view = {obligations:[{id:'contract_1',issuer}],scene:{people:[{id:issuer,activity,listings:['offer_1']}]}};
      const busyFacts = {busySubject:issuer,busyActivity:activity,busyUntilDay:0,busyUntilMinuteOfDay:610,busyMine:false,busyCanStop:false};
      const refusal = {result:'rejected',facts:{reason:'why_delivery_busy',...busyFacts},slots:{id:'contract_1'}};
      const line = formatRefusal(labels,refusal,view);
      assert.ok(line.includes('正在'+text));
      assert.equal(formatReceipt(labels,'act_deliver',{...refusal,refusalText:line}),'你选择了“交货”。'+line);
      const trade = {facts:{reason:'why_maker_busy',...busyFacts}};
      assert.ok(formatRefusal(labels,trade,view,{offer:'offer_1'}).includes('正在'+text));
      const hidden = {...refusal,facts:{reason:'why_delivery_busy'}};
      assert.equal(formatRefusal(labels,hidden,{...view,scene:{people:[]}}),reasonText('why_delivery_busy'));
      assert.equal(formatRefusal(labels,{facts:{reason:'why_maker_busy'}},view,{offer:'another_offer'}),reasonText('why_maker_busy'));
    }
  }
});

test('接约和交货的过期回执分别指明各自期限', () => {
  const accept = formatRefusal(realLabels, {facts:{reason:'why_accept_expired'}});
  const delivery = formatRefusal(realLabels, {facts:{reason:'why_delivery_expired'}});
  assert.match(accept,/接约期限/);
  assert.doesNotMatch(accept,/交货/);
  assert.match(delivery,/交货期限/);
  assert.doesNotMatch(delivery,/接约/);
});
