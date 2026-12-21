import { obligationAudit } from './obligations.mjs';
// 账本核对（S2-L 草案 §4）：守恒核对 conservationCheck（卷六 §4.1 规则 4、A6-1.2；纯读，读档复演后由装配层调）与
// 加载期表核对 checkLedgerTables（资源种类行、budget 窗口、出身起始钱可解析；坏数据开局即拒，不等到选来历才失败）。同一判断只在本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, matchPaths } from '../../kernel/storage.mjs';
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { ruleValue } from '../load/registry.mjs';
import { holdingsOfKind } from '../social/holdings.mjs';
import { LEDGER, FAM, CAPPED, WINDOW, vocabEntry, resourceRow, codesOf, allHolders, accountsOf, readQty, stockTakeRule, stockTakeTable, stockWithdrawnOf } from './ledger.mjs';

// rules.economyLedger 的键与来源去处条目字段（同 ledger.mjs 口径）。
const BUDGET = 'budget';
const ENDOWMENT = 'endowment';
const BUDGET_MODE = 'budgetMode';
// 资源种类表的行集合（卷六 §2.1 sources、sinks）。
const ROW_SETS = Object.freeze({ src: 'sources', sink: 'sinks' });

const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * 守恒核对（卷六 §4.1 规则 4；A6-1.2）：对每一种资源，全部普通账户余额之和 = 各来源累计之和 − 各去处累计之和（BigInt 整数相等，不设容差），所有余额非负。违例里的数量是十进制串。
 * 再核存量取用的跨资源守恒（stockTakeViolations，三条不变量都不设容差）。
 * 返回违例列表（空即守恒），按资源种类、账户排序，其后是取用违例，冻结。只读。
 * @param {import('./ledger.mjs').LedgerEngine} engine @param {import('./ledger.mjs').LedgerState} state
 * @returns {ReadonlyArray<Readonly<{resource: string, balances: string, net: string} | {account: string, balance: string} | TakeViolation>>}
 */
export function conservationCheck(engine, state) {
  /** @type {Map<string, {balances: bigint, net: bigint}>} */
  const sums = new Map();
  const at = (/** @type {string} */ r) => sums.get(r) || sums.set(r, { balances: 0n, net: 0n }).get(r);
  /** @type {Array<Readonly<{account: string, balance: string}>>} */
  const negatives = [];
  const pieces = new Map();
  const audit = Object.hasOwn(engine.P, 'obligations') ? obligationAudit(engine, state) : null;
  const sep = String(Object(ruleValue(engine.docData, LEDGER, 'account')).sep);
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, 'account')).instanceLotPrefix);
  for (const { holder, book } of allHolders(engine, state)) {
    for (const [purpose, byRes] of Object.entries(book)) {
      for (const [resource, byKey] of Object.entries(Object(byRes))) {
        for (const [key, v] of Object.entries(Object(byKey))) {
          const account = [holder, purpose, resource, key].join(' ');
          const n = readQty(v, account);
          Object(at(resource)).balances += n;
          if (audit && purpose === audit.escrow && n !== 0n) {
            const text = [holder, purpose, resource, key].join(sep);
            if (audit.locks.get(text) !== n) audit.invalid.add(text);
            audit.locks.delete(text);
          }
          if (n > 0n && key.startsWith(prefix)) {
            const instance = key.slice(prefix.length);
            if (n !== 1n || pieces.has(instance)) negatives.push({ account, balance: String(n) });
            pieces.set(instance, holder);
          }
          if (n < 0n) negatives.push(Object.freeze({ account, balance: String(n) }));
        }
      }
    }
  }
  if (audit) for (const account of [...audit.invalid, ...audit.locks.keys()]) negatives.push({ account, balance: '0' });
  if (Object.hasOwn(engine.P, 'holdings')) {
    const kind = Object(ruleValue(engine.docData, 'social', 'stow')).carryKind;
    for (const edge of holdingsOfKind(Object(engine), state, kind)) {
      if (pieces.get(edge.subject) !== edge.holder) negatives.push({ account: edge.id, balance: '0' });
      pieces.delete(edge.subject);
    }
  }
  // 声明表没登记 ledgerTotals 即无累计可写（同 allHolders），按空计。
  const totals = Object.hasOwn(engine.P, 'ledgerTotals') ? Object(readPath(state, engine.P.ledgerTotals())) : {};
  for (const [resource, byCode] of Object.entries(totals)) {
    for (const [code, c] of Object.entries(Object(byCode))) {
      const isSrc = Object.hasOwn(Object(Object(Object(engine.vocab).families)[FAM.src]).entries, code);
      const n = readQty(Object(c).cumulative, `ledgerTotals.${resource}.${code}`);
      Object(at(resource)).net += isSrc ? n : -n;
    }
  }
  const out = [...sums.entries()].filter(([, s]) => s.balances !== s.net).sort(([a], [b]) => cmp(a, b))
    .map(([resource, s]) => Object.freeze({ resource, balances: String(s.balances), net: String(s.net) }));
  return Object.freeze([...out, ...negatives.sort((a, b) => cmp(a.account, b.account)), ...stockTakeViolations(engine, state, totals)]);
}

/**
 * 存量取用违例的形状：
 * {unit, product, problem}：记录问题（problem 取 unregistered-product 没有登记换算比的产物出现在余数记录里、remainder-range 余数不在 [0, D)、
 * stock-account 存量单元储备分区里配对的存量资源不是恰一户、outflow-without-remainder 有取水累计却没有余数记录）；
 * {product, held, issued} 或 {product, problem}（数量为十进制串）：产物 Σ 各单元（outflowTotals 取水累计 × D + 余数）≠ 取水来源累计，或有余数记录没来源累计、有来源累计没余数记录（problem 取 record-without-issued、issued-without-record）；
 * {stockResource, withdrawn, sunk}：存量资源 Σ 各单元 outflowTotals 取水累计 ≠ 取水去处累计（以后水源有别的流出，这条会报，逼实现者先把取用和其他流出分开，不得放宽）。
 * @typedef {{unit: string, product: string, problem: string} | {product: string, held: string, issued: string} | {product: string, problem: string} | {stockResource: string, withdrawn: string, sunk: string}} TakeViolation
 */

/**
 * 存量取用的跨资源核对（接口稿 §3、§10；两种资源不能互相抵消，不设容差，BigInt 比较）：
 * ① 每种产物 Σ 各单元（outflowTotals 里的水源取水累计 × D + stockRemainders）= 取水来源累计；② 每种存量资源 Σ 各单元取水累计 = 取水去处累计；③ 0 ≤ 余数 < D。
 * 双向：有取水累计没有余数记录、有余数记录没有来源累计、有来源累计没有余数记录，都算违例；没有登记换算比的产物出现在余数记录里算违例。
 * @param {import('./ledger.mjs').LedgerEngine} engine @param {import('./ledger.mjs').LedgerState} state @param {Record<string, unknown>} totals
 * @returns {TakeViolation[]}
 */
function stockTakeViolations(engine, state, totals) {
  const table = stockTakeTable(engine);
  const rule = stockTakeRule(engine);
  const star = GRAMMAR_TOKENS.wildcard;
  /** @type {Map<string, {unit: string, product: string, rem: unknown}>} */
  const records = new Map();
  if (Object.hasOwn(engine.P, 'stockRemainders')) {
    for (const m of matchPaths(engine, state, engine.P.stockRemainders(star, star).pattern, {})) records.set(JSON.stringify(m.keys), { unit: m.keys[0], product: m.keys[1], rem: m.value });
  }
  /** @type {Set<string>} */
  const outUnits = new Set();
  if (Object.hasOwn(engine.P, 'outflowTotals')) for (const m of matchPaths(engine, state, engine.P.outflowTotals(star).pattern, {})) outUnits.add(m.keys[0]);
  /** @type {Array<{stock: string, product: string, ratio: number}>} */
  const pairs = [];
  for (const [product, e] of table) for (const stock of e.stocks) pairs.push({ stock, product, ratio: e.ratio });
  /** @type {TakeViolation[]} */
  const out = [];
  /** @type {Map<string, bigint>} */
  const held = new Map();
  /** @type {Map<string, bigint>} */
  const drawn = new Map();
  const bump = (/** @type {Map<string, bigint>} */ m, /** @type {string} */ k, /** @type {bigint} */ v) => m.set(k, (m.get(k) || 0n) + v);
  const sorted = [...records.values()].sort((a, b) => cmp(a.unit, b.unit) || cmp(a.product, b.product));
  for (const r of sorted) if (!table.has(r.product)) out.push({ unit: r.unit, product: r.product, problem: 'unregistered-product' });
  const units = [...new Set([...sorted.map((r) => r.unit), ...outUnits])].sort(cmp);
  for (const unit of units) {
    const reserve = accountsOf(engine, state, unit).filter((a) => a.purpose === rule.reserve);
    for (const { stock, product, ratio } of pairs) {
      const withdrawn = stockWithdrawnOf(engine, state, unit, stock);
      const rec = records.get(JSON.stringify([unit, product]));
      if (rec === undefined && withdrawn === 0n) continue;
      if (rec === undefined) { out.push({ unit, product, problem: 'outflow-without-remainder' }); continue; }
      if (reserve.filter((a) => a.resource === stock).length !== 1) { out.push({ unit, product, problem: 'stock-account' }); continue; }
      const rem = readQty(rec.rem, `stockRemainders.${unit}.${product}`);
      if (rem < 0n || rem >= BigInt(ratio)) { out.push({ unit, product, problem: 'remainder-range' }); continue; }
      bump(held, product, withdrawn * BigInt(ratio) + rem);
      bump(drawn, stock, withdrawn);
    }
  }
  const cumulative = (/** @type {string} */ resource, /** @type {string} */ code) => Object(Object(totals[resource])[code]).cumulative;
  const stockIds = [...new Set(pairs.map((p) => p.stock))].sort(cmp);
  for (const product of [...table.keys()].sort(cmp)) {
    const issued = cumulative(product, rule.source);
    const hasRecord = sorted.some((r) => r.product === product);
    if (hasRecord !== (issued !== undefined)) { out.push({ product, problem: hasRecord ? 'record-without-issued' : 'issued-without-record' }); continue; }
    const sum = held.get(product) || 0n;
    const total = issued === undefined ? 0n : readQty(issued, `ledgerTotals.${product}`);
    if (sum !== total) out.push({ product, held: String(sum), issued: String(total) });
  }
  for (const stockResource of stockIds) {
    const raw = cumulative(stockResource, rule.sink);
    const sunk = raw === undefined ? 0n : readQty(raw, `ledgerTotals.${stockResource}`);
    const sum = drawn.get(stockResource) || 0n;
    if (sum !== sunk) out.push({ stockResource, withdrawn: String(sum), sunk: String(sunk) });
  }
  return out;
}

/**
 * 加载期账本表核对（registry.json economyResources、economyLedger 登记所指；装配层 rules/load/mount.mjs#mountKernel 调，不合即抛、开局与读档同核）：
 * ① resource 族每个条目都有资源种类行，每行按登记声明核（公共部件 ruleRow）；
 * ② budget 每格：资源种类行的 sources ∪ sinks 含该代号（E-LEDGER-CODE-UNREGISTERED）、该代号是限额通道、窗口 activeFromDay ≤ activeToDay 都写了（E-DIM-STRUCT-FIELD）；
 * ③ endowment：凡表头声明了 originDimension（ref 词表）的表，其词表族每个条目的起始钱 moneyField 写了即须为非负整数；为正的，钱种 coinField 须有资源种类行、
 *    sources 含 endowment.source、该来源若是限额通道须有 budget 窗口（不合即 E-DIM-STRUCT-FIELD / E-DIM-REF-MISSING / E-LEDGER-CODE-UNREGISTERED）。
 * ④ 存量取用配对与换算比（ledger.mjs#stockTakeTable）：每个会用于取用的资源对，每存量单位折成的产物件数 D 须是正整数。
 * @param {import('./ledger.mjs').LedgerEngine} engine
 */
export function checkLedgerTables(engine) {
  const doc = Object(engine.docData);
  const resources = Object(Object(Object(engine.vocab).families)[FAM.resource]).entries;
  for (const id of Object.keys(Object(resources)).sort(cmp)) resourceRow(engine, id);
  const budget = Object(ruleValue(doc, LEDGER, BUDGET));
  for (const [resource, byCode] of Object.entries(budget)) {
    const row = resourceRow(engine, resource);
    for (const [code, w] of Object.entries(Object(byCode))) {
      const fam = Object.hasOwn(Object(Object(Object(engine.vocab).families)[FAM.src]).entries, code) ? FAM.src : FAM.sink;
      const set = codesOf(row, ROW_SETS[fam]);
      if (!set.includes(code)) throw new KernelError('E-LEDGER-CODE-UNREGISTERED', {}, `rules.${LEDGER}.${BUDGET}.${resource}.${code}: not in the resource row's ${ROW_SETS[fam]}`);
      if (vocabEntry(engine, fam, code)[BUDGET_MODE] !== CAPPED) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `rules.${LEDGER}.${BUDGET}.${resource}.${code}: only capped channels carry a budget window`);
      const win = Object(w);
      if (!(Number.isInteger(win[WINDOW.from]) && Number.isInteger(win[WINDOW.to]) && win[WINDOW.from] <= win[WINDOW.to])) {
        throw new KernelError('E-DIM-STRUCT-FIELD', {}, `rules.${LEDGER}.${BUDGET}.${resource}.${code}: needs ${WINDOW.from} <= ${WINDOW.to}`);
      }
    }
  }
  const e = Object(ruleValue(doc, LEDGER, ENDOWMENT));
  const srcEntry = vocabEntry(engine, FAM.src, e.source);
  vocabEntry(engine, FAM.purpose, e.purpose);
  /** @type {Set<string>} */
  const families = new Set();
  for (const table of engine.registry.tables.values()) {
    const v = Object(Object(Object(table).dimensions)[e.originDimension]).vocab;
    if (typeof v === 'string') families.add(v);
  }
  for (const family of [...families].sort(cmp)) {
    const entries = Object(Object(Object(Object(engine.vocab).families)[family]).entries);
    for (const id of Object.keys(entries).sort(cmp)) {
      const ent = Object(entries[id]);
      const n = ent[e.moneyField];
      if (n === undefined) continue;
      const where = `${family} ${id}.${e.moneyField}`;
      if (!Number.isSafeInteger(n) || n < 0) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${where}: must be a non-negative integer`);
      if (n === 0) continue;
      const coin = ent[e.coinField];
      if (typeof coin !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${family} ${id}: ${e.moneyField} > 0 needs ${e.coinField}`);
      const row = resourceRow(engine, coin);
      if (!codesOf(row, ROW_SETS.src).includes(e.source)) throw new KernelError('E-LEDGER-CODE-UNREGISTERED', {}, `${family} ${id}: ${coin}.${ROW_SETS.src} lacks ${e.source}`);
      if (srcEntry[BUDGET_MODE] === CAPPED && !Object.hasOwn(Object(budget[coin]), e.source)) {
        throw new KernelError('E-DIM-REF-MISSING', {}, `${family} ${id}: rules.${LEDGER}.${BUDGET}.${coin}.${e.source} window missing`);
      }
    }
  }
  // ④ 存量取用：来源含取水来源的产物须配到存量资源，去处含取水去处的存量资源须配到产物，换算比 D 须是正整数（只核真正会用于取用的配对，不扩成全局物品核对）。
  stockTakeTable(engine);
}
