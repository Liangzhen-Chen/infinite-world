// 45 日只读流水，按开局住户归并，不把交易地点当成常住地。
import {gzipSync} from 'node:zlib';
import {accountsOf,tradeRecords} from '../../tests/support/ledger-num.mjs';
import {openWorld,townOf,dead,severity} from '../../tests/support/alive1-world.mjs';
import {testTempRoot,removeTempRoot} from '../../tests/support/temp-root.mjs';
import {lifeStageOf} from '../../server-plugin/rules/body/body.mjs';
import {householdOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {isMedium,vocabEntry} from '../../server-plugin/rules/economy/ledger.mjs';
import {advance,advanceRequest} from '../../server-plugin/kernel/scheduler.mjs';
import assert from 'node:assert/strict';

export function output(label,data){
  const raw=JSON.stringify(data,(_,v)=>typeof v==='bigint'?Number(v):v);
  const encoded=gzipSync(raw).toString('base64');
  const parts=encoded.match(/.{1,4000}/g);
  for(const [i,part] of parts.entries())console.log('WINDOW',label,i,parts.length,part);
}

export function windowOf(g,residents,label){
  const {engine:e,state:s}=g;
  const homes={},people={},offers=[],trades=[];
  for(const id of residents){
    const {house,members}=householdOf(e,s,id);
    const key=house??id;
    const kind=e.registry.tables.get('org').rows[townOf(g,id)].orgKind;
    const adult=vocabEntry(e,'life_stage',lifeStageOf(e,s,id)).adult===true;
    people[id]=[key,kind,adult];
    homes[key]??={members,owners:[house,...members].filter(Boolean),days:[]};
  }
  const seed=s.genesis.worldSeed;
  function close(day){
    for(const h of Object.values(homes)){
      const stock={};
      let money=0;
      for(const owner of h.owners)for(const a of accountsOf(e,s,owner)){
        if(a.balance<=0)continue;
        if(isMedium(e,a.resource))money+=a.balance;
        stock[a.resource]=(stock[a.resource]??0)+a.balance;
      }
      h.days.push([money,stock,h.members.filter(id=>!dead(g,id)&&severity(g,id,'status_salt_deficit')>=0.5)]);
    }
    // tradeLog 有记忆窗口，逐日按连续序号留全量。
    for(const r of tradeRecords(e,s)){
      if(r.seq<trades.length)continue;
      assert.equal(r.seq,trades.length);
      trades.push([r.atMinute,r.place,...r.legs.map(l=>[l.giver,l.resource,l.qty])]);
    }
    if(day===45)output(label,{seed,people,homes,offers,trades});
  }
  function posted(state,at,start){
    if((state.tradeOffers?.next??0)<=start)return;
    for(const o of state.tradeOffers.offers)if(o.seq>=start&&o.counterparty===null)
      offers.push([at,o.seq,o.maker,o.place,o.give.resource,o.give.qty,o.want.resource,o.want.qty,o.expiresAtMinute]);
  }
  close(0);
  return {close,posted};
}

// 固定对照提交的独立进程，不改其规则、调度器或数据。
if(process.argv[2]==='--opening-window'){
  const root=testTempRoot('opening-window-');
  const {g,residents}=await openWorld(root);
  const {engine:e,state:s}=g;
  const report=windowOf(g,residents,process.argv[4]);
  const watched={...e,advance:(...args)=>advance(watched,...args),agenda:{...e.agenda,decide(state,id,at){
    const seq=state.tradeOffers?.next??0;
    const result=e.agenda.decide(state,id,at);
    report.posted(state,at,seq);
    return result;
  }}};
  for(let day=1;day<=45;day++){
    const out=advanceRequest(watched,s,g.logBook,Number(process.argv[3]));
    assert.ok(out.ok,out.code);
    report.close(day);
  }
  await removeTempRoot(root);
}
