import test from 'node:test';
import assert from 'node:assert/strict';
import labels from '../../world/i18n/labels.zh.json' with {type:'json'};
import {formatRefusal, formatChronicle, projectChronicleEvent} from '../../client/chronicle.mjs';

test('拒因只有引擎当次事实可补充主体与结束时刻，过期视图不能替引擎猜', () => {
  const subject = Object.keys(labels).find(key => key.startsWith('npc_'));
  const stale = {obligations:[{id:'old',issuer:subject}],scene:{people:[{id:subject,activity:'sleeping',listings:['old_offer']}]}};
  for (const reason of ['why_delivery_busy','why_maker_busy','why_delivery_asleep']) {
    assert.equal(formatRefusal(labels,{facts:{reason}},stale,{id:'old',offer:'old_offer'}),labels[reason].label);
  }
  const facts = {busySubject:subject,busyActivity:'gathering',busyUntilDay:2,busyUntilMinuteOfDay:65,busyMine:true,busyCanStop:false};
  const reply = {code:'E-ACT-BUSY',facts};
  assert.match(formatRefusal(labels,reply,stale),/正在采集.*第3天 · 01:05.*不能中止/);
  assert.doesNotMatch(formatRefusal(labels,reply,stale),/正在睡觉/);
  assert.match(formatRefusal(labels,{...reply,facts:{...facts,busyActivity:'walking',busyCanStop:true}}),/正在赶路.*赶路栏停下.*实际结算/);
  assert.match(formatRefusal(labels,{...reply,code:'future_busy_reason'}),/正在采集/);
  assert.equal(formatRefusal(labels,{code:'E-ACT-PRECONDITION',facts:{reason:'why_overloaded'}}),labels.why_overloaded.label);
});

test('发约过期从发约人角度陈述，只有真实退款事实才显示退还', () => {
  const person = Object.keys(labels).find(key => key.startsWith('npc_'));
  const wood = Object.keys(labels).find(key => labels[key].label === '橡木柴');
  const base = {type:'expireAgreement',actor:person,item:wood};
  const without = formatChronicle(base,labels).text;
  assert.match(without,/未有人接约/);
  assert.doesNotMatch(without,/不能再接约|退还/);
  const refunded = {...base,wanted:wood,wantedQuantity:{qty:'2',unit:wood}};
  assert.match(formatChronicle(refunded,labels).text,/已退还发约人/);
  assert.deepEqual(projectChronicleEvent(refunded),refunded);
});
