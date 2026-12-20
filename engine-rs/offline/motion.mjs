// 只编译会改变步速、承载力或技能投入的档位组合。索引顺序与 needCourses 一致。
// 数值依照 statusStageModifiers 的全序，先加再乘，最后按身体图表头钳位。
import {dim,modified,lookupCurve,presentEntries} from '../../server-plugin/kernel/dimensions.mjs';
import {fixedUnits,fixedMultiply,fixedScale} from '../../server-plugin/kernel/det-math.mjs';
import {kindOfEntity} from '../../server-plugin/kernel/storage.mjs';
import {T,GRAMMAR_TOKENS} from '../../server-plugin/kernel/handles.mjs';
import {structuralBase,tableOf,SPECIES_KIND} from '../../server-plugin/rules/body/body-plan.mjs';
import {dimKeyOf} from '../../server-plugin/rules/body/load.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {stageFloors8} from '../../server-plugin/rules/status/status.mjs';

export function carryInputs(e,s,id,body,carry){
  const attr=modified(e,s,body.kind,id,'attributes').value[carry.attr];
  return [fixedUnits(dim(e,s,SPECIES_KIND,body.speciesId,'carryMult').value),
    lookupCurve(carry.attrCurve,fixedUnits(attr))];
}

export function motionProfile(e,s,body,needs,gait,carry,safe,weights){
  const frame=structuralBase(e,body.parts);
  const keys=[carry.cap,e.vocab.families.gait.entries[gait].drivenBy].map(cap=>dimKeyOf(e,cap));
  const skills=Object.fromEntries(Object.entries(weights).map(([name,row])=>[name,
    presentEntries(row).map(([cap,w])=>{
      const key=dimKeyOf(e,cap);
      if(!keys.includes(key))keys.push(key);
      return [keys.indexOf(key),safe(fixedUnits(w))];
    })]));
  const table=ruleValue(e.docData,'modifiers','stackingTable').map(n=>fixedUnits(n));
  const defs=keys.map(key=>({
    base:frame.get(key).base,def:tableOf(e,body.planKind).capabilities[key],
    targets:[body.planKind,'body'].map(ns=>[ns,key].join(GRAMMAR_TOKENS.pathSep))
  }));
  const axes=[],values=[];
  let combinations=[[]];
  for(const [index,{status}] of needs.entries()){
    const floors=stageFloors8(e,s,status);
    if(!floors.length)continue;
    const stages=dim(e,s,kindOfEntity(e,s,status),status,'stages').value;
    const rows=stages.map(st=>(st.modifiers??[]).filter(m=>defs.some(d=>d.targets.includes(m.target)))
      .map(m=>({...m,value:fixedUnits(m.value),from:status})));
    if(!rows.some(row=>row.length))continue;
    axes.push({index,status,floors:floors.map(safe)});
    combinations=combinations.flatMap(prior=>[prior,...rows.map(row=>prior.concat(row))]);
  }
  const {add,mul}=T.code_enum.stage;
  const abs=n=>n<0n?-n:n;
  const order=(a,b)=>abs(a.value)!==abs(b.value)?(abs(a.value)>abs(b.value)?-1:1):
    a.from<b.from?-1:a.from>b.from?1:0;
  for(const mods of combinations)values.push(defs.map(({base,def,targets})=>{
    const hits=mods.filter(m=>targets.includes(m.target));
    if(hits.some(m=>m.stage!==add&&m.stage!==mul))throw Error('未知行动能力修正');
    let v=hits.reduce((n,m)=>m.stage===add?n+m.value:n,base);
    for(const sign of [1n,-1n]){
      hits.filter(m=>m.stage===mul&&sign*m.value>0n).sort(order).forEach((m,i)=>{
        const coefficient=def.stacking==='penalized'?(table[i]??0n):table[0];
        v=fixedMultiply(v,fixedScale()+fixedMultiply(m.value,coefficient));
      });
    }
    return Math.min(safe(fixedUnits(def.bounds[1])),Math.max(safe(fixedUnits(def.bounds[0])),safe(v)));
  }));
  return {axes,values,skills,floor:safe(fixedUnits(ruleValue(e.docData,"skill","bodyFloor")))};
}
