// 只在原装决定返回后读取。维护取证用的计数器，不参与调度、报价或写入世界。
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {ASPECT,recallAll} from '../../server-plugin/rules/social/knowing.mjs';
import {holdingsKnown} from '../../server-plugin/rules/social/observer.mjs';

export function observeOrders(engine,state,path){
  const accepted=new Set(),completed=new Set();
  const key=(id,seq)=>JSON.stringify([id,seq]);
  let rows=[],held=0,newJobs=0,filled=0,posts=0,counters=0,renewals=0,sales=0;
  const push=o=>rows.push(JSON.stringify(o,(_,v)=>typeof v==='bigint'?String(v):v));
  return {
    decision({id,at,site,op,prior,seq,beforeJob,tradeSeq,orders,activity}){
      const job=state.minds[id]?.job;
      const current=state.tradeOffers?.offers??prior;
      const changed=[];
      if(prior!==current){
        const live=new Map(current.map(o=>[o.id,o]));
        for(const o of prior){
          const next=live.get(o.id);
          if(next?.expiresAtMinute>o.expiresAtMinute){changed.push(['renew',next]);renewals++;}
          if(next)continue;
          const closed=state.tradeOffersClosed?.[o.id];
          changed.push([closed?.status??'removed',o]);
          if(closed?.status!=='filled')continue;
          const k=key(id,o.seq);
          if(accepted.has(k)&&!completed.has(k)){
            completed.add(k);
            filled++;
            push({kind:'fulfilled',at,id,site,order:o});
          }
        }
        for(const o of current)if(o.seq>=seq){
          const counter=o.replyTo!==null;
          if(counter)counters++;else posts++;
          changed.push([counter?'counter':'post',o]);
        }
      }
      const records=(state.tradeLog?.next??0)===tradeSeq?[]:state.tradeLog.records.filter(r=>r.seq>=tradeSeq);
      sales+=records.length;
      if(job){
        held++;
        const k=key(id,job.seq);
        if(!accepted.has(k)){accepted.add(k);newJobs++;}
      }
      if(!job&&!beforeJob&&!orders.length&&!changed.length&&!records.length&&op!=='craft')return;
      const facts=aspect=>recallAll(engine,state,id,aspect,at).map(x=>[x.subject,x.fact]);
      push({kind:'decision',at,id,site,op,due:activity?.due,effects:activity?.effects,
        beforeJob,job,orders:facts(ASPECT.orders),marks:facts(ASPECT.haggle),
        held:holdingsKnown(engine,state,id,at).filter(x=>x.balance>0n),
        changes:changed,trades:records});
    },
    finishDay(day){
      assert.deepEqual([held,posts,counters,renewals,sales],[day.withJob,day.post,day.counter,day.renew,day.accept]);
      const summary={kind:'summary',date:day.date,held,newJobs,filled,acceptedTotal:accepted.size,
        completedTotal:completed.size,posts,counters,renewals,sales};
      push(summary);
      console.log('ORDERS',JSON.stringify(summary));
      appendFileSync(path,rows.join('\n')+'\n',{flag:day.date===0?'wx':'a'});
      rows=[];held=newJobs=filled=posts=counters=renewals=sales=0;
    }
  };
}
