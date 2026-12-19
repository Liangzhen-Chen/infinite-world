// 零 mock 端到端烟测（S1-3b；卷二 wire 路由与存档四路 :972–:1016；draft-s1-3 §3.2 六步；李白 11-26 条件：第 6 步必须是存槽→读档→验 saveDigest 逐字节一致）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-s13b）。改写依据与逐项理由见 09de055ac:docs/卡档案/feat-s1-3b/出题.md。
// 全程经真 express 宿主路由 + fetch；结果只从 ReplyResult JSON 与 save_export 字节读，不读内存 state；不 mock、不 skip、不 todo。
// 每步失败报「停在第 N/6 步」，tests/e2e/wire-cuts.json 与 tools/guard/wire-cut.mjs 依赖这串文字判定拔线停在哪一步。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as plugin from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { startHost, view, act, saveAt, loadAt, exportAt, importAt, unpack, findInShards, tamperShardBytes } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

test('零 mock 端到端烟测：宿主路由 6 步闭环（存读档经 menu 路由，replay 验 saveDigest）', async (t) => {
  const root = testTempRoot('s13b-smoke-');
  let h = null;
  let B = '';
  t.after(async () => { if (h) await h.close(); removeTempRoot(root); });
  const ctx = {};

  // 每步包一层「停在第 N/6 步」外壳，断言失败与宿主报错都落在具体一步上。
  const step = async (n, name, fn) => {
    try {
      await fn();
    } catch (e) {
      throw new Error(`[E2E 未实现] 停在第 ${n}/6 步「${name}」：${e.message}`);
    }
  };

  await step(1, '开局（视图、菜单投影、开局快照）', async () => {
    h = await startHost({ plugin, saveRoot: root });
    B = h.base;
    const v = await view(B);
    assert.equal(v.json?.result, 'ok', `界面命令 view 未返回 ok：${v.text}`);
    const menuRows = v.json.menu ?? [];
    const origin = menuRows.find((m) => m.act === 'act_choose_origin');
    const wait = menuRows.find((m) => m.act === 'act_wait');
    assert.ok(origin && !origin.blocked, '菜单缺未受阻的 act_choose_origin（开局尚无化身）');
    assert.ok((origin.slots?.species ?? []).length > 0, '开局菜单 act_choose_origin 缺种族槽候选（S1-3d 步 0 选种族）');
    assert.ok(!wait || wait.blocked, '菜单中 act_wait 若列出则须带 blocked（尚无化身；不列出亦可，S1-3a 合同）');
    const s0 = await saveAt(B, 0);
    assert.equal(s0.json?.result, 'ok', `存槽 0 未 ok：${s0.text}`);
    const e0 = await exportAt(B, 0);
    assert.equal(e0.wireBody, 'bytes', '导出成功的响应头 wire_body 应为 bytes');
    ctx.clock0 = unpack(e0.buf).manifest.clockMinute;
    ctx.bytes0 = e0.buf;
    assert.equal(typeof ctx.clock0, 'number', '存档清单缺 clockMinute');
  });

  await step(2, 'state.created 新建化身并写另一实体 ref（真实菜单动作）', async () => {
    const r = await act(B, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 });
    assert.equal(r.json?.result, 'ok', `act_choose_origin 未 ok：${r.text}`);
    assert.ok(r.json.events && r.json.events.to >= r.json.events.from, '结果缺事件序号区间 events');
    ctx.seqAfterOrigin = r.json.events.to;
  });

  await step(3, '真实菜单动作经 submitProposal 落事务与 LogBook（等待 30 分）', async () => {
    const r = await act(B, 'act_wait', {}, { minutes: 30 });
    assert.equal(r.json?.result, 'ok', `act_wait 30 未 ok：${r.text}`);
    assert.equal(r.json.advancedMinutes, 30, 'advancedMinutes 应为 30');
    assert.equal(r.json.events.to, ctx.seqAfterOrigin + 1, '事件序号应比上一步 +1');
  });

  await step(4, '推进时间：越界分钟数拒收，时钟不动（时钟在第 5 步导出包核）', async () => {
    const r = await act(B, 'act_wait', {}, { minutes: 0 });
    assert.equal(r.json?.result, 'rejected', `minutes=0 应 rejected：${r.text}`);
  });

  await step(5, '存槽与导出：清单时钟 = 开局 + 30；新建化身 birthplace 为地点 id', async () => {
    const s1 = await saveAt(B, 1);
    assert.equal(s1.json?.result, 'ok', `存槽 1 未 ok：${s1.text}`);
    assert.equal(s1.json.save?.slot, 1, '存档结果应回显槽位 1');
    const e1 = await exportAt(B, 1);
    assert.equal(e1.wireBody, 'bytes', '导出成功的响应头 wire_body 应为 bytes');
    const pkg = unpack(e1.buf);
    assert.equal(pkg.manifest.clockMinute, ctx.clock0 + 30, '清单 clockMinute 应为开局 + 30（越界那次不推进）');
    const persons = findInShards(pkg, (o) => o.kind === 'person' && (o.birthplace ?? o.props?.birthplace) != null);
    assert.ok(persons.length >= 1, '导出 doc_state 中应有 kind:person 且带 birthplace 的化身');
    // S2-L（草案 §6）：选来历经账本真实入账——化身名下钱账户余额 = 所选来历出身条目的起始钱，ledgerTotals 该钱种开局来源累计 = 外来者储备 + 组织公库；期望值取导出包自带的世界数据副本 doc_data。
    // S2-TP1：开局一步起组织即有公库，0 号快照也带账本键；取时钟等于清单时钟的那份 doc_state。
    const [st] = findInShards(pkg, (o) => o.accounts !== undefined && o.ledgerTotals !== undefined && o.clock?.minute === pkg.manifest.clockMinute);
    const [dd] = findInShards(pkg, (o) => o.vocabDoc !== undefined && o.tableDocs !== undefined && o.dimensionDocs !== undefined);
    assert.ok(st && dd, '导出包应有带账本键的 doc_state 与 doc_data');
    const endow = dd.tableDocs.economyLedger.rows.find((r) => r.key === 'endowment').value;
    // S2-TP1（主会话授权收窄到化身自己）：开局一步另给组织（作者行，不在 created）开公库，账本持有人里运行期新建的实体恰一个（化身）；全账本守恒另断言。
    // ALIVE-1（李白 12-01 批甲1）：没有家户的居民开局口粮记在本人名下，也是持有人。按玩家席位边分开：有席位边的仍须恰一个（化身）；
    // 其余逐人核：在人物表里、没有 household，名下有余额的恰是 rules.gen.homeProvision 那一份（器具件数全等，主食件数为正）。
    const seatCode = dd.tableDocs.control.rows.find((r) => r.key === 'seatKind').value;
    const seated = new Set(Object.values(st.holdings ?? {}).flatMap((book) => Object.values(book)).filter((e) => e.kind === seatCode).map((e) => e.holder));
    const runtime = Object.keys(st.accounts).filter((h) => Object.hasOwn(st.created ?? {}, h));
    const holders = runtime.filter((h) => seated.has(h));
    assert.equal(holders.length, 1, '开局选来历后账本里带玩家席位边的持有人应只有化身一个');
    const roster = dd.dimensionDocs.find((d) => d.kind === 'person').rows;
    const alone = Object.keys(roster).filter((id) => roster[id].homePlace && !roster[id].household && Object.hasOwn(st.created, id)).sort();
    // 手写居民开局铜钱（李白 12-02 裁定：集镇与临水码头成人 15、农庄成人 5，钱种取聚落公库钱种）：按导出包世界数据手算。预存按人头（不分年龄），到手的只有成年人。
    const rows = (kind) => dd.dimensionDocs.find((d) => d.kind === kind).rows;
    const governs = dd.tableDocs.polity.rows.find((r) => r.key === 'rolesKinds').value.governs;
    const edgesNow = Object.values(st.holdings ?? {}).flatMap((book) => Object.values(book)).filter((e) => e.kind === governs);
    const orgAt = (place) => (place === undefined || place === null ? undefined : edgesNow.find((e) => e.subject === place)?.holder ?? orgAt(rows('place')[place]?.parent));
    const homeMoney = (id) => {
      const org = rows('org')[orgAt(roster[id].homePlace)];
      const n = org?.orgKind === 'orgkind_town' ? 15 : org?.orgKind !== 'orgkind_village' ? 0 : rows('place')[org.seat]?.waterAccess?.includes('water_navigable') ? 15 : 5;
      const res = Object.keys(org?.genesisFunds ?? {}).sort().find((k) => org.genesisFunds[k] > 0);
      return n === 0 || res === undefined ? null : { res, n };
    };
    const yearDays = dd.tableDocs.astro.rows.find((r) => r.key === 'yearDays').value;
    const yearMinutes = (yearDays.num / yearDays.den) * 1440;
    const adult = (id) => -roster[id].birthMinute / yearMinutes >= rows('species')[roster[id].species].maturityYears;
    const paid = Object.keys(roster).filter((id) => roster[id].homePlace && Object.hasOwn(st.created, id) && adult(id) && homeMoney(id) !== null);
    assert.deepEqual(runtime.filter((h) => !seated.has(h)).sort(), [...new Set([...alone, ...paid])].sort(), '其余持有人恰是已落地、没有家户的居民与领到开局铜钱的成年居民');
    for (const id of paid.filter((x) => !alone.includes(x))) {
      const { res, n } = homeMoney(id);
      const mine = Object.values(st.accounts[id]).flatMap((byRes) => Object.entries(byRes).flatMap(([r, byKey]) => Object.values(byKey).map((v) => [r, Number(v)])));
      assert.deepEqual(mine, [[res, n]], `${id} 名下恰是开局铜钱`);
    }
    const rowOfTable = (code, key) => dd.tableDocs[code].rows.find((r) => r.key === key).value;
    const home = dd.vocabDoc.families.starter_kit.entries[dd.tableDocs.gen.rows.find((r) => r.key === 'homeProvision').value];
    const resOfItem = (item) => Object.keys(dd.vocabDoc.families.resource.entries).find((k) => dd.vocabDoc.families.resource.entries[k].item === item);
    for (const h of alone) {
      const held = {};
      for (const byRes of Object.values(st.accounts[h])) for (const [res, byKey] of Object.entries(byRes)) for (const v of Object.values(byKey)) if (Number(v) !== 0) held[res] = (held[res] ?? 0) + Number(v);
      const staple = held[resOfItem(home.staple)];
      assert.ok(Number.isSafeInteger(staple) && staple > 0, `${h} 有主食`);
      if (paid.includes(h)) { assert.equal(held[homeMoney(h).res], homeMoney(h).n, `${h} 开局铜钱`); delete held[homeMoney(h).res]; }
      // 按天备的存货（盐）件数同主食按身体实发：导出包里没有身体读口，核范围（至少 1 件、不超过本物种体重分布上界、最大阶段食量因子下的件数），清单仍逐项全等。
      const stores = {};
      for (const p of home.pantry) {
        const res = resOfItem(p.item);
        stores[res] = held[res];
        const itemRow = dd.dimensionDocs.find((d) => d.kind === 'item').rows[p.item];
        const mat = dd.dimensionDocs.find((d) => d.kind === 'material').rows[itemRow.material[0].materialRef];
        const { nutrient, assimilation } = rowOfTable('body', 'intake').supply.saltContent;
        const each = itemRow.massKg * mat.edibleFraction * (1 - mat.moisture) * mat.nutrients[nutrient] * assimilation;
        const species = dd.dimensionDocs.find((d) => d.kind === 'species').rows[dd.dimensionDocs.find((d) => d.kind === 'person').rows[h].species];
        const top = species.bodyMassKg.clamp[1];
        const curve = rowOfTable('body', 'saltCurve');
        const at = curve.findIndex(([kg]) => kg >= top);
        const [[x0, y0], [x1, y1]] = [curve[at - 1], curve[at]];
        const perDay = (y0 + ((top - x0) / (x1 - x0)) * (y1 - y0)) * species.metabolismMult * Math.max(...rowOfTable('life', 'stages').map((x) => x.foodFactor));
        const most = Math.ceil((p.days * perDay) / each);
        assert.ok(Number.isSafeInteger(held[res]) && held[res] >= 1 && held[res] <= most, `${h} 的 ${res} ${held[res]} 应在 1..${most}`);
      }
      assert.deepEqual(held, { ...Object.fromEntries(home.items.map((x) => [resOfItem(x.item), x.n])), [resOfItem(home.staple)]: staple, ...stores }, `${h} 名下恰是开局那一份`);
    }
    const rec = st.created[holders[0]];
    const table = dd.dimensionDocs.find((d) => d.kind === rec.kind);
    const ent = dd.vocabDoc.families[table.dimensions[endow.originDimension].vocab].entries[table.rows[rec.template][endow.originDimension]];
    const coin = ent[endow.coinField];
    const bal = Object.values(st.accounts[holders[0]][endow.purpose][coin]).reduce((s, v) => s + Number(v), 0);
    assert.equal(bal, ent[endow.moneyField], '化身钱账户余额应等于所选来历出身条目的起始钱');
    // 外来者储备（李白 12-01 裁定，msg_d0ca94a50f6d）：来历模板行（有出身、没有 homePlace）里该钱种起始钱的最大值；化身起始钱从中划拨，余下的留在 loc_world 的未物化分区。
    const originEntries = dd.vocabDoc.families[table.dimensions[endow.originDimension].vocab].entries;
    const reserve = Math.max(...Object.values(dd.dimensionDocs.find((d) => d.kind === 'person').rows)
      .filter((r) => typeof r[endow.originDimension] === 'string' && typeof r.homePlace !== 'string')
      .map((r) => originEntries[r[endow.originDimension]]).filter((o) => o[endow.coinField] === coin).map((o) => o[endow.moneyField]));
    const poolPurpose = dd.tableDocs.economyLedger.rows.find((r) => r.key === 'unmaterialized').value.purpose;
    const reserveLeft = Object.values(st.accounts.loc_world[poolPurpose][coin]).reduce((s, v) => s + Number(v), 0);
    assert.equal(reserveLeft, reserve - ent[endow.moneyField], '储备余额应等于全额减去化身起始钱');
    // 开局来源累计 = 外来者储备 + 各组织开局公库该钱种之和（组织行 orgEndowment.fundsDimension 维度，缺写取表默认；期望值取 doc_data）。
    const orgDoc = dd.dimensionDocs.find((d) => d.kind === 'org');
    const fundsDim = dd.tableDocs.economyLedger.rows.find((r) => r.key === 'orgEndowment').value.fundsDimension;
    const orgFunds = Object.values(orgDoc.rows).reduce((s, r) => s + ((r[fundsDim] ?? orgDoc.dimensions[fundsDim].default)[coin] ?? 0), 0);
    assert.equal(Number(st.ledgerTotals[coin][endow.source].cumulative), reserve + orgFunds + Object.keys(roster).filter((id) => roster[id].homePlace).reduce((s, id) => s + (homeMoney(id)?.res === coin ? homeMoney(id).n : 0), 0), 'ledgerTotals 开局来源累计应等于外来者储备、各组织开局公库与居民铜钱之和');
    // 全账本守恒（卷六 §4.1 规则 4）：该钱种全部账户余额之和 = 来源累计 − 去处累计（来源、去处按词表族 src、sink 判）。
    const fams = dd.vocabDoc.families;
    const sumBal = Object.values(st.accounts).reduce((s, byPur) => s + Object.values(byPur).reduce((t, byRes) => t + Object.values(byRes[coin] ?? {}).reduce((u, v) => u + Number(v), 0), 0), 0);
    const flow = Object.entries(st.ledgerTotals[coin]).reduce((s, [k, x]) => s + (Object.hasOwn(fams.src.entries, k) ? Number(x.cumulative) : Object.hasOwn(fams.sink.entries, k) ? -Number(x.cumulative) : 0), 0);
    assert.equal(sumBal, flow, '全账本守恒：钱种余额之和应等于来源累计减去处累计');
    // S2-H（草案 §6）：选来历同一提案开玩家席位边、起始物逐件建实例入账并放置、散货按批次入账；期望值取导出包 doc_data。
    const rowOf = (code, key) => dd.tableDocs[code].rows.find((r) => r.key === key).value;
    const seatKind = rowOf('control', 'seatKind');
    const outfit = rowOf('social', 'outfit');
    const lotPrefix = rowOf('economyLedger', 'account').instanceLotPrefix;
    const avatar = holders[0];
    // S2-TP1（主会话授权收窄）：只看玩家席位边与起始物放置边（种类取 rules.social.outfit.placement），开局统治边、法阵边不在此列。
    const placeKinds = new Set(outfit.placement.map((x) => x.holdingKind));
    const edges = Object.values(st.holdings ?? {}).flatMap((book) => Object.values(book)).filter((e) => e.kind === seatKind || placeKinds.has(e.kind));
    const seats = edges.filter((e) => e.kind === seatKind);
    assert.equal(seats.length, 1, '应恰有一条玩家席位边');
    assert.ok(seats[0].holder === avatar && seats[0].subject === avatar, '席位边的持有者与标的都应是化身');
    const instanced = rowOf('items', 'instancedComponents');
    const itemRows = dd.dimensionDocs.find((d) => d.kind === 'item').rows;
    const isInst = (id) => (itemRows[id].classes ?? []).some((c) => instanced.includes(c));
    // 期望 = 出身清单 + rules.social.outfit.baseKit 所指通用器具（亮圳 2026-11-30 16:05 批；从导出包 doc_data 推）。
    const items = [...ent[outfit.itemsField], ...dd.vocabDoc.families.starter_kit.entries[outfit.baseKit].items];
    const instLots = Object.values(st.accounts[avatar]).flatMap((byRes) => Object.values(byRes).flatMap((byKey) => Object.keys(byKey))).filter((k) => k.startsWith(lotPrefix));
    assert.equal(instLots.length, items.filter((x) => isInst(x.item)).reduce((s, x) => s + x.n, 0), '逐件起始物件数应等于化身名下实例批次账户数');
    assert.deepEqual(edges.filter((e) => e.kind !== seatKind).map((e) => e.subject).sort(), instLots.map((k) => k.slice(lotPrefix.length)).sort(), '每件实例应恰有一条放置边');
    const resources = dd.vocabDoc.families.resource.entries;
    for (const x of items.filter((y) => !isInst(y.item))) {
      const res = Object.keys(resources).find((k) => resources[k][outfit.resourceItemField] === x.item);
      assert.equal(Object.values(st.accounts[avatar][outfit.purpose][res]).reduce((s, v) => s + Number(v), 0), x.n, `散货 ${x.item} 余额应等于 n`);
    }
    // S2-P（草案 §5）：选来历同一提案落位——化身 pos 为泡外代表格（coarse 真），facing 在 [0, grid.facingDirections)；
    // 界面命令 view 的 here 给「我在哪」：here.place 是挂建筑组件类（rules.gen.roleFacility）的地点行，chain 自它起、含出生地。期望值取导出包 doc_data。
    const me = rec.props ?? rec;
    assert.equal(me.pos?.coarse, true, '化身 pos 应为泡外代表格（coarse 真）');
    assert.ok(Number.isInteger(me.facing) && me.facing >= 0 && me.facing < rowOf('grid', 'facingDirections'), '化身 facing 应在八向序号内');
    const v = await view(B);
    assert.equal(v.json?.result, 'ok', `选来历后 view 未 ok：${v.text}`);
    const placeRows = dd.dimensionDocs.find((d) => d.kind === 'place').rows;
    assert.ok((placeRows[v.json.here?.place]?.classes ?? []).includes(rowOf('gen', 'roleFacility')), 'view.here.place 应是建筑地点行');
    assert.equal(v.json.here.chain[0], v.json.here.place, 'here.chain 应自所在地点起');
    assert.ok(v.json.here.chain.includes(me.birthplace), 'here.chain 应含化身出生地');
    // S2-T1（草案 §5，主会话 Q9 甲）：view 的此刻 now 只给数与代号——minute 是存档时钟，day、minuteOfDay 按单位表手算，季节与节气是词表条目；不断言具体日期与天气。
    const now = v.json.now;
    const unitSi = (id) => dd.unitsDoc.units.find((u) => u.id === id).si;
    const perDay = unitSi('day') / unitSi('minute');
    assert.equal(now?.minute, pkg.manifest.clockMinute, 'view.now.minute 应等于存档时钟');
    assert.deepEqual([now.day, now.minuteOfDay], [Math.floor(now.minute / perDay), now.minute % perDay], 'now.day、minuteOfDay 应按一日分钟手算');
    assert.ok(Object.hasOwn(dd.vocabDoc.families.season.entries, now.season?.id), 'now.season.id 应是词表族 season 的条目');
    assert.ok(Object.hasOwn(dd.vocabDoc.families.solar_term.entries, now.solarTerm), 'now.solarTerm 应是词表族 solar_term 的条目');
    assert.ok(Array.isArray(now.gaps), 'now.gaps 应是缺口代号表');
    // S2-T2（草案 §4，主会话 Q4 甲）：now.weather.state 是词表族 weather 条目；数值项为数或 null，有 null 时 gaps 非空（不当 0、不兜底）。
    assert.ok(Object.hasOwn(dd.vocabDoc.families.weather.entries, now.weather?.state), 'now.weather.state 应是词表族 weather 的条目');
    assert.ok(['precipMm', 'windMps', 'windDirDeg', 'cloud', 'humidity'].every((k) => typeof now.weather[k] === 'number' || (now.weather[k] === null && now.gaps.length > 0)), 'now.weather 数值项应为数，或为 null 且 gaps 非空');
    ctx.now1 = now;
    // S2-A1（接口稿 §5 第 10 条）：选来历同一提案里化身落位触发站点物化——genDone 里至少一处地点做过居民安置（阶段代号取 rules.gen.residentsStage）；
    // 该处有常住居民：一条常住边（rules.gen.residesKind）的持有者是 person 表作者行（带 homePlace）、标的就是它的 homePlace，且该居民已有位置。期望值取导出包 doc_data。
    const stage = rowOf('gen', 'residentsStage');
    assert.ok(Object.values(st.genDone ?? {}).some((done) => done.includes(stage)), '选来历后应至少一处站点做过居民安置');
    const personRows = dd.dimensionDocs.find((d) => d.kind === 'person').rows;
    const resides = Object.values(st.holdings ?? {}).flatMap((book) => Object.values(book)).filter((e) => e.kind === rowOf('gen', 'residesKind'));
    const placed = resides.filter((e) => personRows[e.holder]?.homePlace === e.subject && st.created?.[e.holder]?.props?.pos !== undefined);
    assert.ok(placed.length > 0, '应至少一名手写居民有常住边指向其 homePlace 且已有位置');
    ctx.d1 = pkg.manifest.saveDigest;
    ctx.bytes1 = e1.buf;
    assert.equal(typeof ctx.d1, 'string', '存档清单缺 saveDigest');
  });

  await step(6, '读档后 replay_apply 验 saveDigest 逐字节一致；续玩时钟连续；导入与篡改', async () => {
    // 读档前先改状态：读档若是空操作，这 7 分钟会留在状态里，槽 2 摘要就不等于 D1（审卡必须改 ③）。
    const pre = await act(B, 'act_wait', {}, { minutes: 7 });
    assert.equal(pre.json?.result, 'ok', `读档前 act_wait 7 未 ok：${pre.text}`);
    const l1 = await loadAt(B, 1);
    assert.equal(l1.json?.result, 'ok', `读档 slot 1 未 ok（读档内部复演校验 saveDigest）：${l1.text}`);
    const s2 = await saveAt(B, 2);
    assert.equal(s2.json?.result, 'ok', `读档后存槽 2 未 ok：${s2.text}`);
    const e2 = await exportAt(B, 2);
    assert.equal(unpack(e2.buf).manifest.saveDigest, ctx.d1, '读档后立即再存的 saveDigest 应与读档前存档逐字节相同');
    // S2-T1：此刻是纯派生，复演回到同一时刻后 view.now 与存档前逐字节相同。
    const vr = await view(B);
    assert.equal(JSON.stringify(vr.json?.now), JSON.stringify(ctx.now1), '读档复演后 view.now 应与存档前逐字节相同');

    const w = await act(B, 'act_wait', {}, { minutes: 10 });
    assert.equal(w.json?.result, 'ok', `读档后 act_wait 10 未 ok（续玩）：${w.text}`);
    assert.equal(w.json.advancedMinutes, 10, '读档后 advancedMinutes 应为 10');
    const vw = await view(B);
    assert.equal(vw.json?.now?.minute, ctx.now1.minute + 10, '等待 10 分钟后 view.now.minute 应加 10');
    const s5 = await saveAt(B, 5);
    assert.equal(s5.json?.result, 'ok', `续玩后存槽 5 未 ok：${s5.text}`);
    const e5 = await exportAt(B, 5);
    assert.equal(unpack(e5.buf).manifest.clockMinute, ctx.clock0 + 40, '续玩后时钟应连续为开局 + 40');

    const imp = await importAt(B, 3, ctx.bytes0);
    assert.equal(imp.json?.result, 'ok', `导入合法字节 slot 3 未 ok：${imp.text}`);
    const l3 = await loadAt(B, 3);
    assert.equal(l3.json?.result, 'ok', '导入后的槽 3 应可读档');

    const bad = await importAt(B, 4, tamperShardBytes(ctx.bytes0));
    assert.match(bad.text, /E-SAVE-SHARD-DIGEST/, '改一字节的导入应报 E-SAVE-SHARD-DIGEST');
  });
});

// S2-0c1（NPC 死后财物分流）零 mock 补充：线协议只有菜单动作、没有提案路由，所以 create 与 destroy 经真实 init 的 submitProposal 走。
// 不并入上面六步（wire-cuts.json 依赖「第 N/6 步」）。依据见 09de055ac:docs/卡档案/feat-s2-0c1/出题.md。
test('零 mock 补充：开局 → 以来历建 NPC → destroy → 每种资源世界总量不变，死者零残留', async (t) => {
  const root = testTempRoot('s2-0c1-e2e-');
  t.after(() => removeTempRoot(root));
  const world = await plugin.init(express.Router(), { saveRoot: root });
  const isOk = (r) => r?.ok === true || r?.result === 'ok';
  const menuOrigin = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(menuOrigin, '开局菜单应含 act_choose_origin');
  const rowId = menuOrigin.slots.origin[0];
  const opened = await world.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(isOk(opened), true, `开局选来历应成功：${JSON.stringify(opened)}`);
  // 有心智物种：物种表里 classes 含 comp_sapient 的首行（数据取，不写 id）。
  const sapient = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/species.json', import.meta.url), 'utf8')).rows;
  const species = Object.keys(sapient).find((k) => sapient[k].classes.includes('comp_sapient'));
  const persons = () => Object.keys(world.state.created).filter((k) => world.state.created[k].kind === 'person');
  const beforePersons = persons();
  const made = world.submitProposal({ effects: [{ op: 'create', kind: 'person', template: rowId, facts: { species } }] });
  assert.equal(isOk(made), true, `以来历行建 person 应成功：${JSON.stringify(made)}`);
  const [npc] = persons().filter((k) => !beforePersons.includes(k));
  assert.ok(npc, 'create 应新增一个 person');
  const totals = () => {
    const out = {};
    for (const byPurpose of Object.values(world.state.accounts ?? {})) {
      for (const byRes of Object.values(byPurpose ?? {})) {
        for (const [res, byKey] of Object.entries(byRes ?? {})) {
          out[res] = (out[res] ?? 0) + Object.values(byKey ?? {}).reduce((s, v) => s + Number(v), 0);
        }
      }
    }
    return out;
  };
  const before = totals();
  assert.ok(Object.values(before).some((v) => v > 0), '前提：带来历 NPC 应有非零余额');
  const gone = world.submitProposal({ effects: [{ op: 'destroy', entity: npc }] });
  assert.equal(isOk(gone), true, `destroy 应成功：${JSON.stringify(gone)}`);
  const afterTotals = totals();
  for (const res of new Set([...Object.keys(before), ...Object.keys(afterTotals)])) {
    assert.equal(afterTotals[res] ?? 0, before[res] ?? 0, `资源 ${res} 的世界总量 destroy 前后应相同`);
  }
  const npcAccounts = Object.values(world.state.accounts?.[npc] ?? {}).flatMap((byRes) => Object.values(byRes).flatMap((byKey) => Object.values(byKey)));
  assert.ok(npcAccounts.every((v) => v === '0'), '死者名下账户应全为零或无');
  const liveHolds = [...world.logBook.entries.reduce((m, e) => {
    if (e.kind !== 'event' || e.ok !== true || e.verb !== 'verb_holding_changed') return m;
    const p = e.payload ?? {};
    if (p.change === 'ended') m.delete(p.edge);
    else m.set(p.edge, p);
    return m;
  }, new Map()).values()];
  assert.deepEqual(liveHolds.filter((p) => p.holder === npc || p.subject === npc), [], '死者不应是任何现役边的持有者或标的');
});

// S2-N1 零 mock 补充（草案 §5 第 12 条）：经真实 init 开局、选来历、等到越过一个整拍（rules.health.tickMinutes，卷二十一 R21-1.8），
// 化身身上出现每个一级身体需要条目（不被别的条目 overflowTo 指向的，R21-4.2）各一条亏空实例；存槽、读档复演后 saveDigest 逐字节一致。
// 不并入上面六步（wire-cuts.json 依赖「第 N/6 步」）。条目、状态行、整拍分钟数一律从世界数据取，不写代号。
test('零 mock 补充：越过一个整拍，化身出现身体需要实例；存槽读档 saveDigest 一致', async (t) => {
  const root = testTempRoot('s2-n1-e2e-');
  t.after(() => removeTempRoot(root));
  const world = await plugin.init(express.Router(), { saveRoot: root });
  const opened = await world.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(opened.ok, true, `开局选来历应成功：${JSON.stringify(opened)}`);
  const av = Object.keys(world.state.created).find((k) => world.state.created[k].kind === 'person');
  const read = (f) => JSON.parse(readFileSync(new URL(`../../world/${f}`, import.meta.url), 'utf8'));
  const tick = read('rules/tables/health.json').rows.find((r) => r.key === 'tickMinutes').value;
  const needs = Object.values(read('ontology/dimensions/_vocab.json').families.body_need.entries);
  const lower = new Set(needs.map((n) => n.overflowTo).filter(Boolean));
  const primaries = Object.entries(read('ontology/dimensions/_vocab.json').families.body_need.entries).filter(([id]) => !lower.has(id)).map(([, n]) => n.status).sort();
  const now = world.state.clock.minute;
  const left = tick - (((now % tick) + tick) % tick);
  const waited = await world.act({ act: 'act_wait', slots: {}, numbers: { minutes: left } });
  assert.equal(waited.ok, true, `等待应成功：${JSON.stringify(waited)}`);
  assert.deepEqual(Object.keys(world.state.statuses?.[av] ?? {}).sort(), primaries, '越过整拍后化身应恰有各一级需要条目的实例');
  const manifest = plugin.saveSlot(world, 1);
  const replayed = plugin.replay_apply(plugin.loadSlot({ slot: 1 }, { saveRoot: root }));
  assert.equal(replayed.saveDigest, manifest.saveDigest, '读档复演 saveDigest 应与存档逐字节一致');
});
