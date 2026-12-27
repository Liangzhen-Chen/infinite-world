// 零 mock 端到端烟测（S1-3b；卷二 wire 路由与存档四路 :972–:1016；draft-s1-3 §3.2 六步；李白 11-26 条件：第 6 步必须是存槽→读档→验 状态摘要 逐字节一致）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-s13b）。改写依据与逐项理由见 09de055ac:docs/卡档案/feat-s1-3b/出题.md。
// 全程经真 express 宿主路由 + fetch；结果只从 ReplyResult JSON 与 save_export 字节读，对照 world 与原生开局清单；不 mock、不 skip、不 todo。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startHost, view, act, saveAt, loadAt, exportAt, importAt, unpack, inspect, holdingsOf, tamperBlockByte } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { observeSaveCase } from '../support/save-evidence.mjs';

test('零 mock 端到端烟测：宿主路由 6 步闭环（存读档经 menu 路由，replay 验 状态摘要）', observeSaveCase('smoke', async (t, evidence) => {
  const root = testTempRoot('s13b-smoke-');
  let h = null;
  let B = '';
  t.after(() => evidence.cleanup(async () => {
    if (h) await h.close();
    evidence.next('remove-root');
    removeTempRoot(root);
  }));
  const ctx = {};

  // 每步包一层「停在第 N/6 步」外壳，断言失败与宿主报错都落在具体一步上。
  const step = async (n, name, fn) => {
    try {
      await fn();
    } catch (e) {
      if (evidence.enabled) throw new Error(`[E2E 未实现] 停在第 ${n}/6 步「${name}」`, { cause: e });
      throw new Error(`[E2E 未实现] 停在第 ${n}/6 步「${name}」：${e.message}`);
    }
  };

  await step(1, '开局（视图、菜单投影、开局快照）', async () => {
    evidence.next('host');
    h = await startHost({ saveRoot: root });
    B = h.base;
    evidence.next('opening-view');
    const v = await view(B);
    assert.equal(v.json?.result, 'ok', `界面命令 view 未返回 ok：${v.text}`);
    const menuRows = v.json.menu ?? [];
    const origin = menuRows.find((m) => m.act === 'act_choose_origin');
    const wait = menuRows.find((m) => m.act === 'act_wait');
    assert.ok(origin && !origin.blocked, '菜单缺未受阻的 act_choose_origin（开局尚无化身）');
    assert.ok((origin.slots?.species ?? []).length > 0, '开局菜单 act_choose_origin 缺种族槽候选（S1-3d 步 0 选种族）');
    assert.ok(!wait || wait.blocked, '菜单中 act_wait 若列出则须带 blocked（尚无化身；不列出亦可，S1-3a 合同）');
    ctx.slots = origin.slots;
    evidence.next('initial-save');
    const s0 = await saveAt(B, 0);
    assert.equal(s0.json?.result, 'ok', `存槽 0 未 ok：${s0.text}`);
    const e0 = await exportAt(B, 0);
    assert.equal(e0.wireBody, 'bytes', '导出成功的响应头 wire_body 应为 bytes');
    ctx.clock0 = unpack(e0.buf).manifest.clockMinute;
    ctx.bytes0 = e0.buf;
    assert.equal(typeof ctx.clock0, 'number', '存档清单缺 clockMinute');
  });

  await step(2, 'state.created 新建化身并写另一实体 ref（真实菜单动作）', async () => {
    evidence.next('create');
    const r = await act(B, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 });
    assert.equal(r.json?.result, 'ok', `act_choose_origin 未 ok：${r.text}`);
    assert.ok(r.json.events && r.json.events.to >= r.json.events.from, '结果缺事件序号区间 events');
    ctx.seqAfterOrigin = r.json.events.to;
  });

  await step(3, '真实菜单动作经 Rust 推进并写入会话记录（等待 30 分）', async () => {
    evidence.next('advance');
    const r = await act(B, 'act_wait', {}, { minutes: 30 });
    assert.equal(r.json?.result, 'ok', `act_wait 30 未 ok：${r.text}`);
    assert.equal(r.json.advancedMinutes, 30, 'advancedMinutes 应为 30');
    assert.equal(r.json.events.to, ctx.seqAfterOrigin + 1, '事件序号应比上一步 +1');
  });

  await step(4, '推进时间：越界分钟数拒收，时钟不动（时钟在第 5 步导出包核）', async () => {
    evidence.next('reject-invalid-time');
    const r = await act(B, 'act_wait', {}, { minutes: 0 });
    assert.equal(r.json?.result, 'rejected', `minutes=0 应 rejected：${r.text}`);
  });

  await step(5, '存槽与导出：清单时钟 = 开局 + 30；新建化身 birthplace 为地点 id', async () => {
    evidence.next('save-export');
    const s1 = await saveAt(B, 1);
    assert.equal(s1.json?.result, 'ok', `存槽 1 未 ok：${s1.text}`);
    assert.equal(s1.json.save?.slot, 1, '存档结果应回显槽位 1');
    const e1 = await exportAt(B, 1);
    assert.equal(e1.wireBody, 'bytes', '导出成功的响应头 wire_body 应为 bytes');
    const pkg = unpack(e1.buf);
    assert.equal(pkg.manifest.clockMinute, ctx.clock0 + 30, '清单 clockMinute 应为开局 + 30（越界那次不推进）');

    evidence.next('check-player');
    const load = path => JSON.parse(readFileSync(path, 'utf8'));
    const dim = name => load('world/ontology/dimensions/' + name + '.json');
    const rule = (name,key) => load('world/rules/tables/' + name + '.json').rows.find(r=>r.key===key).value;
    const vocab = name => dim('_vocab').families[name].entries;
    const c = load('engine-rs/target/day0/state.json').county;
    const st = inspect(e1.buf).state;
    const v = (await view(B)).json;
    const avatar = v.self.subject;
    const me = st.created[avatar];
    assert.equal(me.kind,'person');
    assert.equal(me.props.birthplace,ctx.slots.place[0]);
    assert.equal(me.template,ctx.slots.origin[0]);
    assert.equal(me.props.species,ctx.slots.species[0]);
    assert.deepEqual(st.seats,[avatar]);
    const edges = v.self.holdings;
    assert.deepEqual(edges,holdingsOf(st,c,avatar));
    assert.deepEqual(edges.filter(e=>e.kind===c.parameters.seat).map(e=>e.subject),[avatar]);
    assert.deepEqual(edges.filter(e=>e.kind===rule('social','stow').lodgeKind).map(e=>e.subject),[ctx.slots.lodge[0]]);
    assert.equal(v.here.place,ctx.slots.lodge[0]);
    assert.equal(v.here.chain[0],v.here.place);
    assert.ok(v.here.chain.includes(me.props.birthplace));
    const position = st.actors[avatar].pos;
    for(const k of ['w','x','y'])assert.equal(position[k],c.places[v.here.place].landing[k]);

    const endow = rule('economy/ledger','endowment');
    const outfit = rule('social','outfit');
    const origin = vocab('origin')[dim('person').rows[me.template][outfit.originDimension]];
    const lots = Object.values(st.ledger.goods[avatar]);
    const sum = rows => rows.reduce((n,l)=>n+Number(l.qty),0);
    assert.equal(sum(lots.filter(l=>l.resource===origin[endow.coinField] && l.purpose===endow.purpose)),origin[endow.moneyField]);
    const core = rule('reshape','core');
    assert.equal(sum(lots.filter(l=>l.resource===core.resource && l.purpose===core.purpose)),core.count);
    const items = [...origin[outfit.itemsField],...vocab('starter_kit')[outfit.baseKit].items];
    for(const item of new Set(items.map(x=>x.item))){
      const owned=lots.filter(l=>!l.place && l.purpose===outfit.purpose && c.items[l.resource].item===item);
      assert.equal(sum(owned),items.filter(x=>x.item===item).reduce((n,x)=>n+x.n,0),item);
      for(const l of owned.filter(l=>l.instance)){
        assert.equal(st.created[l.instance].template,item);
        assert.ok(l.holding);
        if(outfit.placement.some(x=>x.holder==='self' && x.holdingKind===l.holding))
          assert.equal(edges.filter(e=>e.kind===l.holding && e.subject===l.instance).length,1);
      }
    }

    // 县内各人初始钱按年龄阶段和所属聚落独立核算。检查推进前的开局清单，避免把半小时交易计作发钱。
    evidence.next('check-residents');
    const residents = dim('person').rows;
    const orgs = Object.values(dim('org').rows);
    const places = dim('place').rows;
    const funds = rule('economy/ledger','residentMoney');
    const stages = rule('life','stages').reverse();
    const ages = vocab('life_stage');
    const profiles = new Map(c.growth.people.map(p=>[p.id,p]));
    assert.ok(profiles.size>0);
    assert.equal(profiles.size,Object.keys(c.residents).length);
    for(const [id,p] of profiles){
      const r=c.residents[id];
      assert.equal(r.place,residents[id].homePlace);
      assert.ok(r.body.holdings.some(e=>e.subject===r.place));
      assert.ok(r.pos.coarse);
      const rel=([n,d])=>(c.at-p.birth)*n/d/c.scale;
      const stage=stages.find(x=>rel(p.maturity)>=x.relMaturityMin && rel(p.lifespan)>=x.relAgeMin);
      const town=c.places[r.place].town;
      const org=orgs.find(o=>o.seat===town && o[funds.fundsDimension]);
      const coin=Object.keys(org[funds.fundsDimension]).find(k=>org[funds.fundsDimension][k]>0);
      const count=places[town].waterAccess?.includes(funds.waterAccess)?funds.waterAccessCount:funds.byOrgKind[org.orgKind];
      const paid=c.inventory.filter(l=>l.owner===id && l.purpose===endow.purpose && l.resource===coin);
      assert.equal(sum(paid),ages[stage.stage].adult ? count : 0,id);
    }

    evidence.next('check-clock');
    const now = v.now;
    assert.equal(now.minute,pkg.manifest.clockMinute);
    assert.deepEqual([now.day,now.minuteOfDay],[Math.floor(now.minute/c.day),now.minute%c.day]);
    assert.ok(Object.hasOwn(vocab('season'),now.season.id));
    assert.ok(Object.hasOwn(vocab('solar_term'),now.solarTerm));
    assert.ok(Object.hasOwn(vocab('weather'),now.weather.state));
    assert.ok(Array.isArray(now.gaps));
    assert.ok(['precipMm','windMps','windDirDeg','cloud','humidity'].every(k=>
      typeof now.weather[k]==='number' || (now.weather[k]===null && now.gaps.length>0)));
    ctx.now1=now;
    ctx.d1=pkg.manifest.saveDigest;
  });

  await step(6, '读档后 恢复会话 验 状态摘要 逐字节一致；续玩时钟连续；导入与篡改', async () => {
    evidence.next('pre-load-change');
    // 读档前先改状态：读档若是空操作，这 7 分钟会留在状态里，槽 2 摘要就不等于 D1（审卡必须改 ③）。
    const pre = await act(B, 'act_wait', {}, { minutes: 7 });
    assert.equal(pre.json?.result, 'ok', `读档前 act_wait 7 未 ok：${pre.text}`);
    evidence.next('load');
    const l1 = await loadAt(B, 1);
    assert.equal(l1.json?.result, 'ok', `读档 slot 1 未 ok（读档内部复演校验 状态摘要）：${l1.text}`);
    evidence.next('write-readback');
    const s2 = await saveAt(B, 2);
    assert.equal(s2.json?.result, 'ok', `读档后存槽 2 未 ok：${s2.text}`);
    const e2 = await exportAt(B, 2);
    assert.equal(unpack(e2.buf).manifest.saveDigest, ctx.d1, '读档后立即再存的 状态摘要 应与读档前存档逐字节相同');
    // S2-T1：此刻是纯派生，复演回到同一时刻后 view.now 与存档前逐字节相同。
    const vr = await view(B);
    assert.equal(JSON.stringify(vr.json?.now), JSON.stringify(ctx.now1), '读档复演后 view.now 应与存档前逐字节相同');

    evidence.next('resume');
    const w = await act(B, 'act_wait', {}, { minutes: 10 });
    assert.equal(w.json?.result, 'ok', `读档后 act_wait 10 未 ok（续玩）：${w.text}`);
    assert.equal(w.json.advancedMinutes, 10, '读档后 advancedMinutes 应为 10');
    const vw = await view(B);
    assert.equal(vw.json?.now?.minute, ctx.now1.minute + 10, '等待 10 分钟后 view.now.minute 应加 10');
    evidence.next('save-resumed');
    const s5 = await saveAt(B, 5);
    assert.equal(s5.json?.result, 'ok', `续玩后存槽 5 未 ok：${s5.text}`);
    const e5 = await exportAt(B, 5);
    assert.equal(unpack(e5.buf).manifest.clockMinute, ctx.clock0 + 40, '续玩后时钟应连续为开局 + 40');

    evidence.next('import');
    const imp = await importAt(B, 3, ctx.bytes0);
    assert.equal(imp.json?.result, 'ok', `导入合法字节 slot 3 未 ok：${imp.text}`);
    evidence.next('load-import');
    const l3 = await loadAt(B, 3);
    assert.equal(l3.json?.result, 'ok', '导入后的槽 3 应可读档');

    evidence.next('reject-tamper');
    const bad = await importAt(B, 4, tamperBlockByte(ctx.bytes0));
    assert.match(bad.text, /E-SAVE-SHARD-DIGEST/, '改一字节的导入应报 E-SAVE-SHARD-DIGEST');
  });
}));
