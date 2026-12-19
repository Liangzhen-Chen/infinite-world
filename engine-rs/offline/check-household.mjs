// 用冻结创世的同户账本核对取货后要留下多少。取货只换保管人，家中总量不变。
import {init} from '../../server-plugin/index.mjs';
import {Router} from 'express';
import {readFileSync} from 'node:fs';
import {pantryOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {pieceRelief} from '../../server-plugin/rules/status/ingest.mjs';
import {takePairs} from '../../server-plugin/rules/economy/ledger.mjs';
import assert from 'node:assert/strict';

const {county:c,opening:[row]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=row.slots.lodge.indexOf(c.homes[row.slots.place[0]][0]);
assert.ok(js.act({act:row.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
assert.equal(s.clock.minute,c.at);
const households=new Map();
for(const [id,row] of Object.entries(c.residents)){
  if(!households.has(row.place))households.set(row.place,[]);
  households.get(row.place).push(id);
}
for(const [place,people] of [...households].sort(([a],[b])=>a<b?-1:a>b?1:0)){
  if(people.length<2)continue;
  const available=new Set(c.inventory.filter(l=>l.place===place&&l.loose&&l.spendable&&Number(l.qty)>1
    &&c.items[l.resource]?.trade&&!c.items[l.resource].medium&&!Object.keys(c.items[l.resource].fits).length
    &&!takePairs(e).some(pair=>pair.product===l.resource)).map(l=>l.resource));
  if(available.size<2)continue;
  for(const id of people.sort().slice(0,2)){
    const courses=needCourses(e,s,id,c.at);
    const p=pantryOf(e,s,id,c.at);
    for(const resource of available){
      const spare=p.spare(resource);
      const held=p.stock.get(resource)??0n;
      const food=courses.some(n=>pieceRelief(e,s,id,c.items[resource].item,n)>0n);
      assert.ok(spare>=0n&&spare<=held);
      console.log('FROZEN-PANTRY',id,place,resource,'stock',held,'spare',spare,'food',food);
    }
  }
  break;
}
