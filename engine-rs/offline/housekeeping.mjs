import assert from 'node:assert/strict';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {PHASE,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {advanceCeiling,takeWriter} from '../../server-plugin/rules/place/resource-field.mjs';
import {decide} from '../../server-plugin/rules/act/mind.mjs';
import {loadOf} from '../../server-plugin/rules/body/load.mjs';
import {accountsOf,lotSpot} from '../../server-plugin/rules/economy/ledger.mjs';
import {conservationCheck} from '../../server-plugin/rules/economy/ledger-check.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {ASPECT} from '../../server-plugin/rules/social/knowing.mjs';
import {dailyMemory} from '../../server-plugin/rules/status/need.mjs';
import {c,opening} from './browser.mjs';

// 接单用的同一名居民。原料从真实存量取，回家时没有待交货的活。
export async function housekeeping(actor,home,lodge){
  const game=await init(Router());
  const {engine:e,state:s}=game;
  const ok=r=>assert.ok(r.ok,r.code);
  ok(game.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}));
  const effect=x=>ok(game.submitProposal({effects:[x]}));
  const move=to=>effect({op:'move',subject:actor,to});
  const r=c.residents[actor];
  const sources=Object.entries(c.sources).flatMap(([place,rows])=>rows.map(row=>({place,...row})))
    .filter(a=>c.places[a.place].anchor&&!a.vessel&&BigInt(a.qty)>0n&&
      !Object.keys(c.items[a.product].supply[r.body.species]).length&&!Object.keys(c.items[a.product].fits).length);
  const [src]=sources;
  assert.ok(src);
  const method=Object.keys(c.parameters.methods).find(k=>c.parameters.methods[k].kinds.includes(src.kind));
  const carried=()=>loadOf(e,s,actor).carriedKg.value;
  const coins=()=>accountsOf(e,s,actor).filter(l=>c.items[l.resource]?.medium).reduce((q,a)=>q+a.balance,0n);
  const stored=()=>accountsOf(e,s,r.body.household[0]).filter(l=>l.resource===src.product&&lotSpot(e,s,l.account)!==null)
    .reduce((q,a)=>q+a.balance,0n);
  const cash=coins(),base=carried(),initial=stored();
  for(let round=1;round<=3;round++){
    move(src.place);
    const take={op:'take',actor,place:src.place,stock:src.stock,method,effortMinutes:advanceCeiling(e,'take'),maxQty:'1'};
    const {hold}=takeWriter(e,s,take,{});
    assert.equal(hold,1);
    ok(runTransaction(e,s,takeWriter(e,s,take,{phase:PHASE.settle,held:hold}).write));
    move(home);
    const loaded=carried();
    assert.ok(loaded>base);
    decide(e,s,actor,s.clock.minute);
    const activity=s.activities[actor];
    assert.ok(activity.effects.some(x=>x.op==='stow'&&x.to===r.body.household[0]));
    assert.equal(carried(),loaded);
    ok(game.advance(activity.due-s.clock.minute));
    assert.equal(carried(),base);
    assert.equal(coins(),cash);
    assert.equal(stored(),initial+BigInt(round));
  }
  assert.deepEqual(conservationCheck(e,s),[]);
  console.log('JS-UNLOAD',actor,src.product,base,Number(stored()-initial));

  const at=s.clock.minute;
  const span=Number(ruleValue(e.docData,'knowing','stabilityMinutes'));
  const observed=()=>s.knowing?.[actor]?.[src.place]?.[ASPECT.stock];
  assert.ok(observed());
  const duration=span*Number(ruleValue(e.docData,'knowing','reinforce'))**(observed().n??0);
  const next=Math.ceil((observed().got+duration+1)/c.day)*c.day;
  ok(runTransaction(e,s,t=>dailyMemory(e,s,actor,next-c.day,t)));
  assert.ok(observed());
  ok(runTransaction(e,s,t=>dailyMemory(e,s,actor,next,t)));
  assert.equal(observed(),undefined);
  console.log('JS-EXPIRY',actor,at,next);
}
