import test from 'node:test';
import assert from 'node:assert/strict';
import labels from '../../world/i18n/labels.zh.json' with {type:'json'};
import copy from '../../client/chronicle.zh.json' with {type:'json'};
import {fillCopy,formatAgreement,formatGameTime} from '../../client/chronicle.mjs';
import {loadLabels} from '../../client/labels.mjs';

const actor=Object.keys(labels).find(k=>k.startsWith('npc_'));
const resource=Object.keys(labels).find(k=>labels[k].label==='橡木柴');
const dictionary={labelOf:key=>({text:labels[key]?.label??key,translated:!!labels[key]}),
  amountOf:(_key,qty)=>({text:String(Number(qty)/1000),unit:null})};
const dueHead=copy.agreementDue.split('{time}')[0];
const terms=extra=>({id:'agreement',issuer:actor,counterparty:null,place:resource,status:'open',
  deliver:{resource,qty:'2000',unit:resource},reward:{resource,qty:'1000',unit:resource,locked:true},...extra});

test('无 spatial 上下文时带期限的约定照常成句，不崩页也不猜日长',()=>{
  assert.ok(actor&&resource);
  for(const extra of [{deadlineMinute:250},{expiresAtMinute:250}]){
    const row=terms(extra);
    const bare=formatAgreement(row,dictionary,{self:{subject:actor}});
    for(const view of [undefined,{},{self:{subject:actor},spatial:{}},{spatial:{day:0}}]){
      const line=formatAgreement(row,dictionary,view);
      assert.ok(line.length>0);
      assert.doesNotMatch(line,/undefined|NaN|npc_/);
      assert.ok(!line.includes(dueHead),line);
    }
    // 有日长时截止时刻按引擎日长换算：250 分钟、日长 100 即 day=2、minuteOfDay=50。
    const dated=formatAgreement(row,dictionary,{self:{subject:actor},spatial:{day:100}});
    assert.ok(dated.includes(fillCopy(copy.agreementDue,{time:formatGameTime({day:2,minuteOfDay:50})})),dated);
    assert.ok(dated.startsWith(bare),`${bare} | ${dated}`);
  }
});

test('语言包读不到时回落代号且在控制台留痕',async t=>{
  const logged=t.mock.method(console,'error',()=>{});
  const shown=await loadLabels({getJson:async()=>{throw new Error('404');}},{locales:'locales.json',labels:{}});
  assert.deepEqual(shown.labelOf('E-ENGINE-FAULT'),{text:'E-ENGINE-FAULT',translated:false});
  assert.equal(logged.mock.callCount(),1);
  assert.equal(logged.mock.calls[0].arguments.at(-1).message,'404');
});
