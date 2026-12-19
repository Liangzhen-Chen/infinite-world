// 编译年龄比例、成长和代谢公式的输入。只读创世，不推进时钟或推演将来。
import {T} from '../../server-plugin/kernel/handles.mjs';
import {dim,modified,lookupCurve} from '../../server-plugin/kernel/dimensions.mjs';
import {fixedUnits,fixedUnits8,fixedScale} from '../../server-plugin/kernel/det-math.mjs';
import {bodyOf,capabilityFact,relativeAgesFrom,compileLife} from '../../server-plugin/rules/body/body.mjs';
import {tableOf,DIM,headerOf,SPECIES_KIND} from '../../server-plugin/rules/body/body-plan.mjs';
import {dimKeyOf} from '../../server-plugin/rules/body/load.mjs';
import {unitSi,ruleValue} from '../../server-plugin/rules/load/registry.mjs';

const safe=n=>{
  const x=Number(n);
  if(!Number.isSafeInteger(x))throw Error('年龄字段超过整数范围');
  return x;
};
const fixed=x=>safe(fixedUnits(Number(x)));
const curve=a=>a.map(row=>row.map(fixed));
const compile=n=>{
  const {rx_op:o}=T;
  if(n.op===o.num)return {Const:fixed(n.value)};
  if(n.op===o.ns){
    if(n.ns==='need0')return 'Base';
    if(n.ns==='subject'&&n.arg.length===1){
      if(n.arg[0]==='massKg')return 'Mass';
      if(n.arg[0]==='fatKg')return 'Fat';
    }
  }
  for(const [k,op] of [['Mul',o.mul],['Div',o.div],['Add',o.add],['Sub',o.sub]]){
    if(n.op===op)return {[k]:[compile(n.left),compile(n.right)]};
  }
  throw Error('未覆盖的储备表达式 '+JSON.stringify(n));
};

export function growth(e,s,residents){
  const rule=k=>ruleValue(e.docData,'body',k);
  const carry=rule('carry'),m=rule('metabolism'),stomach=rule('stomach');
  const life=compileLife(e);
  const people=Object.entries(residents).map(([id,resident])=>{
    const body=bodyOf(e,s,id);
    const {kind,speciesId}=body;
    const me=k=>dim(e,s,kind,id,k).value;
    const species=k=>dim(e,s,SPECIES_KIND,speciesId,k).value;
    const years=(other,key,value)=>{
      const [an,ad]=unitSi(e.docData,headerOf(e,kind,'birthMinute').unit);
      const [mn,md]=unitSi(e.docData,headerOf(e,other,key).unit);
      const scale=fixedScale();
      let k=an*md*scale*scale,d=ad*fixedUnits(Number(value))*mn;
      let a=k,b=d;
      while(b!==0n)[a,b]=[b,a%b];
      return [safe(k/a),safe(d/a)];
    };
    const family=tableOf(e,body.planKind).dimensions[DIM.tissueFractions].key.vocab;
    const fractions=e.vocab.families[family].entries;
    const fat=body.fractions.reduce((acc,[t,w])=>acc+(fractions[t].reserve===true?fixed(w):0),0);
    const attr=modified(e,s,kind,id,'attributes').value[carry.attr];
    const cap=capabilityFact(e,s,id,dimKeyOf(e,carry.cap));
    const ages=relativeAgesFrom(e,s,body,id);
    return {id,birth:safe(me('birthMinute')),adult:fixed(me('adultMassKg')),fat,
      maturity:years(SPECIES_KIND,'maturityYears',species('maturityYears')),
      lifespan:years(kind,'lifespanYears',ages.lifespan),
      carry:[fixed(species('carryMult')),safe(lookupCurve(carry.attrCurve,fixedUnits(attr))),fixed(cap.value)],
      grown:safe(fixedUnits8(stomach.capacityL[String(me('sex'))])),mult:fixed(species('metabolismMult')),sleep:fixed(species('sleepHoursPerDay')),
      needs:resident.body.needs.map(n=>e.needs.rows.findIndex(x=>x.id===n.id))};
  });
  return {people,curve:life.growth.map(pair=>pair.map(safe)),
    stages:life.stages.map(({maturity,age,row})=>[safe(maturity),safe(age),fixed(row.foodFactor),fixed(row.sleepFactor)]),
    carry:curve(carry.allometry),food:curve(m.energyCurve),water:curve(m.waterCurve),salt:curve(rule('saltCurve')),
    needs:e.needs.rows.map(n=>({id:n.id,primary:n.primary,rate:n.rate,ratio:safe(n.ratio8),asleep:safe(n.asleep8),formula:compile(n.tree)}))};
}
