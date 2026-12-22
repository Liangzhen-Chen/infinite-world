import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRefusal, formatReceipt } from '../../client/chronicle.mjs';

test('忙碌拒因只使用同处人物的活动，并保持菜单和回执用语一致', () => {
  const labels = { why_delivery_busy:'收货人正忙。', why_maker_busy:'对方正忙。', act_deliver:'交货' };
  for (const [activity, text] of Object.entries({walking:'赶路',working:'做工',gathering:'采集',sleeping:'睡觉',packing:'整理物品',eating:'吃喝'})) {
    for (const issuer of ['person_reed','person_fern']) {
      const view = {obligations:[{id:'contract_1',issuer}],scene:{people:[{id:issuer,activity,listings:['offer_1']}]}};
      const refusal = {result:'rejected',facts:{reason:'why_delivery_busy'},slots:{id:'contract_1'}};
      const line = formatRefusal(labels,refusal,view);
      assert.ok(line.includes('正在'+text));
      assert.equal(formatReceipt(labels,'act_deliver',{...refusal,refusalText:line}),'你选择了“交货”。'+line);
      const trade = {facts:{reason:'why_maker_busy'}};
      assert.ok(formatRefusal(labels,trade,view,{offer:'offer_1'}).includes('正在'+text));
      assert.equal(formatRefusal(labels,refusal,{...view,scene:{people:[]}}),'收货人正忙。');
      assert.equal(formatRefusal(labels,trade,view,{offer:'another_offer'}),'对方正忙。');
    }
  }
});

test('接约和交货的过期回执分别指明各自期限', () => {
  const accept = formatRefusal({}, {facts:{reason:'why_accept_expired'}});
  const delivery = formatRefusal({}, {facts:{reason:'why_delivery_expired'}});
  assert.match(accept,/接约期限/);
  assert.doesNotMatch(accept,/交货/);
  assert.match(delivery,/交货期限/);
  assert.doesNotMatch(delivery,/接约/);
});
