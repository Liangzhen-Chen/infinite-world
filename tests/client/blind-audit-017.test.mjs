import test from 'node:test';
import assert from 'node:assert/strict';
import labels from '../../world/i18n/labels.zh.json' with {type:'json'};
import copy from '../../client/chronicle.zh.json' with {type:'json'};
import {formatAgreement,formatRefusal,personLabel} from '../../client/chronicle.mjs';
import {projectMemoryBook} from '../../client/memory-book.mjs';

test('本人称谓由当前席位或引擎 busyMine 事实确定',()=>{
  const id='unregistered';
  const view={self:{subject:id}};
  assert.equal(personLabel(labels,id,view),copy.memory.self);
  assert.equal(personLabel(labels,id,undefined,true),copy.memory.self);
  assert.equal(personLabel(labels,id),undefined);
  const facts={busySubject:id,busyMine:true,busyActivity:'walking',busyCanStop:true,busyUntilDay:0,busyUntilMinuteOfDay:600};
  const line=formatRefusal(labels,{code:'E-ACT-BUSY',facts},view);
  assert.match(line,/我正在赶路.*预计.*赶路栏停下/s);
  assert.doesNotMatch(line,new RegExp(id));
});

test('约定单源格式化保留分成实物、计量与净交付，历史事实保留报酬字段',()=>{
  const actor=Object.keys(labels).find(k=>k.startsWith('npc_'));
  const place=Object.keys(labels).find(k=>k.startsWith('pl_'));
  const resource=Object.keys(labels).find(k=>labels[k].label==='橡木柴');
  assert.ok(actor&&resource);
  const terms={id:'agreement',issuer:actor,counterparty:null,place:place??resource,status:'open',expiresIn:60,
    deliver:{resource,qty:'2000',unit:resource},reward:{resource,qty:'1000',unit:resource,locked:false}};
  const dictionary={labelOf:key=>({text:labels[key]?.label??key,translated:!!labels[key]}),
    amountOf:(_key,qty)=>({text:String(Number(qty)/1000),unit:null})};
  const view={self:{subject:actor}};
  const line=formatAgreement(terms,dictionary,view);
  assert.match(line,/报酬从产出中分取橡木柴，数量为1/);
  assert.match(line,/净交付橡木柴，数量为1/);
  assert.doesNotMatch(line,/1000|2000|npc_/);
  const at={day:0,minute:1,minuteOfDay:1,sequence:1};
  const projected=projectMemoryBook(actor,{observerId:actor,records:[{id:'fact',kind:'agreement',source:'self',at,agreement:terms}]});
  assert.deepEqual(projected.agreements[0].agreement.reward,terms.reward);
  assert.equal(formatAgreement(projected.agreements[0].agreement,dictionary,view),line);
});
