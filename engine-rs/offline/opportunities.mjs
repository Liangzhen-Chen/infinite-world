// 只读真实快照，定位可由现有网页开局抵达的接单人和备料条件。
import {readFileSync} from 'node:fs';
const {county:c}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const lodges=new Set(Object.values(c.homes).flat());
const opportunities=[];
for(const [id,r] of Object.entries(c.residents)){
  if(!lodges.has(r.place))continue;
  const accessible=c.inventory.filter(l=>l.spendable&&l.loose&&BigInt(l.qty)>0n&&
    (l.owner===id&&l.place===null||l.place===r.place&&(l.owner===id||r.body.household.includes(l.owner))));
  const coins=accessible.filter(l=>c.items[l.resource]?.medium);
  if(!coins.length)continue;
  const work=Object.entries(c.recipes).flatMap(([key,recipe])=>{
    const consumed=recipe.inputs.filter(g=>g.every(x=>x.consumed));
    const available=g=>g.some(x=>accessible.some(l=>x.items.includes(c.items[l.resource]?.item)&&BigInt(l.qty)>=x.qty));
    if(!consumed.length||!consumed.every(available))return [];
    const station=Object.entries(c.places).find(([,p])=>p.town===c.places[r.place].town&&p.landmark&&p.anchor&&
      recipe.inputs.filter(g=>g.every(x=>!x.consumed)).every(g=>g.some(x=>x.items.some(i=>p.tools.includes(i)))));
    return [[key,station?.[0],recipe.outputs.map(x=>[x.resource,x.qty])]];
  });
  opportunities.push([id,r.place,r.home,r.body.household,accessible.map(l=>[l.resource,l.qty]),work]);
}
console.error('LODGES',JSON.stringify({count:opportunities.length,possible:opportunities.filter(r=>r.at(-1).length).slice(0,3),first:opportunities[0]}));
console.error('PAYMENTS',JSON.stringify(Object.entries(c.templates).map(([s,rows])=>[s,Object.entries(rows).map(([o,t])=>
  [o,t.lots.filter(l=>c.items[l.resource]?.medium).map(l=>[l.resource,l.qty])])]).slice(0,2)));
