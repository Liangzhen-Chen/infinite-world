// 从仓库根运行 node engine-rs/offline/player-week.mjs。两版均先生成本版的 release 和 day0。
// 每条采样只计 snapshot RPC 往返，测完再计算 UTF-8 字节数。没有见闻字段的旧版输出 null。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { connect } from '../bridge.mjs';
import { readSlot } from './save.mjs';
import { testTempRoot, removeTempRoot } from '../../tests/support/temp-root.mjs';

function itinerary(c,slots,markets){
  const plans=[];
  for(const town of slots.place){
    const home=c.homes[town][0];
    const sites=Object.keys(c.places).filter(k=>c.places[k].town===town&&c.places[k].landmark&&c.places[k].anchor);
    const market=sites.find(k=>markets.includes(c.places[k].facility));
    const well=sites.find(k=>c.sources[k]?.some(x=>x.vessel&&Number(x.qty)>0));
    if(!home||!market||!well||well===market)continue;
    const water=c.sources[well].find(x=>x.vessel&&Number(x.qty)>0);
    for(const species of slots.species)for(const origin of slots.origin){
      const lots=c.templates[species][origin].lots;
      if(!lots.some(l=>!l.place&&Number(c.items[l.resource]?.fits[water.product])>0))continue;
      const food=lots.reduce((n,l)=>n+Number(l.qty)*Number(c.items[l.resource]?.supply?.[species]?.[c.usage.home.energyNeed]??0),0);
      const residents=Object.values(c.residents).filter(r=>c.places[r.place].town===town).length;
      plans.push({town,home,market,well,water,species,origin,food,residents});
    }
  }
  const plan=plans.sort((a,b)=>b.residents-a.residents||b.food-a.food)[0];
  assert.ok(plan,'没有兼具集市、水井和可携水来历的开局');
  return plan;
}

function stats(samples){
  const times=samples.map(s=>s.snapshotMs);
  return {count:times.length,meanMs:times.reduce((s,n)=>s+n,0)/times.length,maxMs:Math.max(...times)};
}

export async function playerWeek(onView=(_view,_county)=>{}){
  const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
  const {county:c,opening:[opening]}=read('../target/day0/state.json');
  const {town,home,market,well,water,species,origin}=itinerary(c,opening.slots,read('../../client/layout.json').atlas.markets);
  const root=testTempRoot('week-');
  const rpc=connect(root);
  const samples=[],days=[];
  let v;
  const view=async action=>{
    const start=performance.now();
    v=await rpc.call('snapshot',{route:'menu',body:{payload:'ui',command:'view'}});
    const snapshotMs=performance.now()-start;
    assert.equal(v.result,'ok',v.code);
    samples.push({action,minute:v.now?.minute??null,records:v.memory?.records.length??null,
      viewBytes:Buffer.byteLength(JSON.stringify(v)),snapshotMs});
    if(v.self)onView(v,c);
  };
  const row=op=>v.menu.find(a=>a.op===op);
  const context=op=>JSON.stringify([op,v.now?.minute,v.here?.place,v.self?.needs,v.menu.map(a=>a.op)]);
  const act=async(op,slots={},numbers={})=>{
    const a=op==='create'?v.menu[0]:row(op);
    assert.ok(a,context(op));
    const before=v.now?.minute;
    const r=await rpc.call('act',{route:'menu',body:{payload:'act',actionId:a.actionId,stateSeq:v.stateSeq,slots,numbers}});
    assert.equal(r.result,'ok',JSON.stringify([context(op),slots,numbers,r]));
    await view(op);
    if(op!=='create'){
      assert.ok(r.advancedMinutes>0,context(op));
      assert.equal(v.now.minute-before,r.advancedMinutes);
    }
    return r;
  };
  const walk=async place=>{
    assert.notEqual(v.here.place,place);
    const index=row('walk')?.slots.place.indexOf(place);
    assert.ok(index>=0,context(place));
    await act('walk',{place:index});
    assert.equal(v.here.place,place);
  };
  const until=async minute=>{
    while(v.now.minute<minute){
      const wait=row('time');
      assert.ok(wait,context('time'));
      await act('time',{},{minutes:Math.min(minute-v.now.minute,wait.numbers.minutes.max)});
    }
  };
  // 只用当前菜单给出的实际可食批次和建议量，按需要从重到轻各补一次。
  const eat=async()=>{
    for(const n of [...v.self.needs].sort((a,b)=>b.severity-a.severity)){
      const a=row('ingest');
      if(!a)break;
      const goods=a.notes.goods.findIndex((l,i)=>l.supplies.includes(n.need)&&a.suggest.qty.values[i][0]>0);
      if(goods>=0)await act('ingest',{goods},{qty:a.suggest.qty.values[goods][0]});
    }
  };
  const work=async()=>{
    const a=row('take');
    assert.ok(a,context('take'));
    for(const source of [water,...v.scene.sources.filter(s=>c.usage.home.fuels[s.product])]){
      const stock=a.slots.stock.indexOf(source.stock);
      const point=a.slots.point.indexOf(source===water?well:source.place);
      if(stock<0||point<0)continue;
      const method=a.cascade.method.allow[stock].find(i=>a.suggest.minutes.values[stock][i]>0);
      if(method===undefined)continue;
      const minutes=source===water?a.suggest.minutes.values[stock][method]:
        Math.ceil(c.items[source.product].mass/c.parameters.methods[a.slots.method[method]].rate);
      const result=await act('take',{point,stock,method},{minutes});
      assert.ok(result.facts.qty>0,context('take'));
      return {product:source.product,qty:result.facts.qty,minutes:result.advancedMinutes};
    }
    assert.fail(context('无可用取水或采柴工序'));
  };
  try{
    await rpc.call('createSession',{});
    await view('initial');
    const start={place:town,lodge:home,species,origin};
    await act('create',Object.fromEntries(Object.entries(start).map(([k,id])=>[k,opening.slots[k].indexOf(id)])));
    assert.equal(v.here.place,home);
    const zero=v.now.minute;
    for(let day=0;day<7;day++){
      const from=zero+day*c.day,end=from+c.day;
      const first=samples.length,arrivals=[];
      assert.equal(v.now.minute,from);
      await until(from+c.parameters.market.openMinute);
      await eat();
      await walk(well);
      const job=await work();
      await eat();
      for(let i=0;i<5;i++){
        await walk(market);
        arrivals.push({minute:v.now.minute,open:v.scene.marketDay.open,offers:v.offers.length});
        await walk(home);
      }
      await until(from+Math.floor(c.day/2));
      await eat();
      const sleep=await act('sleep');
      assert.ok(v.now.minute<=end,context('sleep'));
      await until(end);
      assert.equal(v.now.minute,end);
      const saved=await rpc.call('act',{route:'menu',body:{payload:'act',save:'save',saveSlot:0}});
      assert.equal(saved.result,'ok',JSON.stringify(saved));
      assert.equal(saved.save.clockMinute,end);
      days.push({day:day+1,arrivals,job,slept:sleep.advancedMinutes,records:samples.at(-1).records,
        viewBytes:samples.at(-1).viewBytes,saveBytes:readSlot(join(root,'county','slot-0')).length,
        snapshots:stats(samples.slice(first))});
    }
    // 七日边界仍有效，另采一分钟确认单次见闻过期。这一帧单列，不计入七日均值。
    const snapshots=stats(samples);
    await until(zero+7*c.day+1);
    const afterWeek=samples.pop();
    return {start,market,well,days,snapshots,samples,afterWeek};
  }finally{
    rpc.close();
    removeTempRoot(root);
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(await playerWeek()));
}
