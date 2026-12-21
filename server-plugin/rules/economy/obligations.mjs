// 招约在场可见，生效后仅当事人可读。限量授权由生效行派生，不能用于取库存。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, writePath } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { registerTerminationCleanup } from '../lifecycle/terminate.mjs';
import { ruleValue } from '../load/registry.mjs';
import { awake, terminated } from '../body/action-capacity.mjs';
import { wakeMinds } from '../act/mind.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { holdersOf } from '../social/holdings.mjs';
import { knownPlaces, believedDraws } from '../social/observer.mjs';
import { directStock, directMethod, drawnAt } from '../place/resource-field.mjs';
import { tradable, requireTradable, physicalItemOf, isSpendable, parseAccount } from './ledger.mjs';
import { whereOf, walking, meetingPlace, requireHandOver, requireInHand, requireRoomToReceive, requireMobile, postDelivery, tradeWindow } from './trade.mjs';

const purposes = (e) => Object(ruleValue(e.docData, 'polity', 'rolesPurposes'));
const check = (ok) => {
  if (!ok) throw new KernelError('E-ACT-PRECONDITION', { reason: 'why_obligation' }, 'obligation: invalid terms, authority or expired agreement');
};
const positive = (x) => { const n = Number(x); check(Number.isSafeInteger(n) && n > 0); return n; };
const due = (row) => row.status === 'open' ? row.expiresAtMinute : row.deadlineMinute;
const live = (row) => row.status === 'active' || row.status === 'open';

function book(e, s) {
  const value = Object(readPath(s, e.P.obligations()));
  return { next: value.next ?? 0, rows: value.rows ?? [] };
}

// 同一版账簿只索引一次。居民决策只取本人和所在地的行。
function index(e, s) {
  return stateMemo(s, e, ['rules/economy/obligations.mjs#index'], () => {
    const byId = new Map(), byParty = new Map(), byPlace = new Map();
    const add = (m, k, row) => { if (!m.has(k)) m.set(k, []); m.get(k).push(row); };
    let next = Infinity;
    for (const row of book(e, s).rows) {
      if (!live(row)) continue;
      byId.set(row.id, row);
      add(byParty, row.issuer, row);
      if (row.counterparty) add(byParty, row.counterparty, row);
      else add(byPlace, row.place, row);
      next = Math.min(next, due(row));
    }
    return { byId, byParty, byPlace, next };
  }, [e.P.obligations().segs]);
}

export function visibleTerms(e, s, actor, at) {
  const i = index(e, s);
  if (!i.byId.size) return [];
  const place = walking(e, s, actor) ? null : whereOf(e, s, actor)?.[0];
  const rows = [...(i.byParty.get(actor) ?? []), ...(i.byPlace.get(place) ?? []).filter((r) => r.issuer !== actor)];
  return rows.filter((r) => at < due(r)).map((r) => ({
    ...r, deliver: { ...r.deliver }, reward: { resource: r.reward.resource, qty: r.reward.qty, locked: r.reward.account !== null },
  }));
}

function grantable(e, s, issuer, source, resource) {
  if (!directStock(e, s, source)) return false;
  // 现有地点权属都没有转授条款。只允许本人可直接取用的公共场，不读取任何委托链或库存许可。
  const interests = Object(ruleValue(e.docData, 'polity', 'restrictedTenures'));
  return !terminated(e, s, issuer).ok && !holdersOf(e, s, source).some((edge) => interests.includes(edge.kind)) &&
    drawnAt(e, s, source).some((d) => d.product === resource && !d.matter.needsContainer && directMethod(e, s, source, d.stock));
}

export function commissionProducts(e, s, issuer, source, at) {
  if (!knownPlaces(e, s, issuer, at).includes(source)) return [];
  return believedDraws(e, s, issuer, source, at).filter((d) => tradable(e, d.product) &&
    grantable(e, s, issuer, source, d.product)).map((d) => d.product);
}

export function commission(e, s, id, actor, source, product, qty) {
  const row = index(e, s).byId.get(id);
  check(row && row.status === 'active' && row.counterparty === actor && row.issuer !== actor &&
    clockMinute(e, s) < row.deadlineMinute && row.deliver.source === source && row.deliver.resource === product &&
    grantable(e, s, row.issuer, source, product) && positive(qty) <= row.remaining);
  return row;
}

function hand(e, s, actor, account, qty) {
  const a = parseAccount(e, account);
  check(a.holder === actor && isSpendable(e, a.purpose));
  requireTradable(e, a.resource);
  check(physicalItemOf(e, a.resource) !== null);
  requireInHand(e, s, account, BigInt(qty));
  requireHandOver(e, s, account, BigInt(qty));
  return a;
}

function terms(e, s, q, at) {
  const issuer = q.actor, place = whereOf(e, s, issuer)?.[0];
  const qty = positive(q.qty), amount = positive(q.reward);
  const expiresAtMinute = positive(at + positive(q.minutes)), duration = positive(q.duration);
  positive(expiresAtMinute + duration);
  check(place && physicalItemOf(e, q.want) !== null);
  requireTradable(e, q.want);
  const source = q.source ?? null;
  if (source !== null) {
    check(commissionProducts(e, s, issuer, source, at).includes(q.want));
  }
  const pay = q.goods === undefined ? null : hand(e, s, issuer, q.goods, amount);
  check(pay || amount < qty);
  return { issuer, place, counterparty: null, createdAtMinute: at, expiresAtMinute, duration, deadlineMinute: null, status: 'open',
    deliver: { resource: q.want, qty, source, receiver: issuer }, remaining: source ? qty : 0,
    reward: { resource: pay?.resource ?? q.want, qty: amount, account: null, purpose: pay?.purpose ?? null } };
}

function exchange(e, s, row, goods, tx) {
  const { issuer, counterparty, reward, deliver } = row;
  check(awake(e, s, issuer).ok && !walking(e, s, issuer) && whereOf(e, s, issuer)?.[0] === row.place);
  meetingPlace(e, s, issuer, counterparty, true);
  const a = hand(e, s, counterparty, goods, deliver.qty);
  check(a.resource === deliver.resource);
  const qty = BigInt(deliver.qty - (reward.account ? 0 : reward.qty));
  const pay = BigInt(reward.qty);
  const leaving = reward.account ? { account: reward.account, qty: pay } : null;
  requireRoomToReceive(e, s, issuer, a.resource, qty, undefined, leaving);
  requireMobile(e, s, issuer, a.resource, qty, leaving);
  if (reward.account) {
    requireInHand(e, s, reward.account, pay);
    requireHandOver(e, s, reward.account, pay);
    requireRoomToReceive(e, s, counterparty, reward.resource, pay, undefined, { account: goods, qty });
    requireMobile(e, s, counterparty, reward.resource, pay, { account: goods, qty });
  }
  // 分账时核整批实有，承约人留下约定份额，净交付其余。
  if (tx !== undefined) {
    postDelivery(e, s, goods, issuer, purposes(e).general, qty, row.id, tx);
    if (reward.account) postDelivery(e, s, reward.account, counterparty, purposes(e).general, pay, row.id, tx);
  }
}

// 解析期只校验，提交时重查。所有变更（包括按实采收、死亡和时钟到期）只在此落盘。
export function mutateObligation(e, s, q, tx) {
  const at = clockMinute(e, s), before = book(e, s);
  const { actor, op } = q;
  const closing = op === 'expire' || op === 'terminate';
  if (!closing && op !== 'draw') check(awake(e, s, actor).ok && !walking(e, s, actor));
  let row;
  if (op === 'obligation.post') {
    row = { ...terms(e, s, q, at), id: 'obligation_' + positive(before.next + 1) };
    if (tx !== undefined && q.goods !== undefined) {
      row.reward.account = postDelivery(e, s, q.goods, actor, purposes(e).escrow, BigInt(row.reward.qty), row.id, tx);
    }
  } else {
    const old = index(e, s).byId.get(q.id);
    check(old && (closing || at < due(old)));
    row = { ...old };
    if (op === 'draw') {
      commission(e, s, q.id, actor, q.source, q.product, q.qty);
      row.remaining -= q.qty;
    } else if (op === 'obligation.accept') {
      check(old.status === 'open' && actor !== old.issuer && whereOf(e, s, actor)?.[0] === old.place);
      if (old.deliver.source) check(grantable(e, s, old.issuer, old.deliver.source, old.deliver.resource));
      row.status = 'active';
      row.counterparty = actor;
      row.deadlineMinute = positive(at + old.duration);
    } else if (op === 'obligation.fulfill') {
      check(old.status === 'active' && actor === old.counterparty);
      exchange(e, s, old, q.goods, tx);
      if (tx !== undefined) wakeMinds(e, s, [old.issuer], at + 1, tx);
      row.status = 'fulfilled';
    } else {
      if (op === 'expire') check(at >= due(old));
      else if (op === 'terminate') check(actor === old.issuer || actor === old.counterparty);
      else check(op === 'obligation.cancel' && actor === old.issuer && old.status === 'open');
      row.status = op === 'expire' && old.status === 'active' ? 'breached' : 'cancelled';
      if (old.reward.account && tx !== undefined) postDelivery(e, s, old.reward.account, old.issuer, old.reward.purpose, BigInt(old.reward.qty), row.id, tx);
    }
  }
  if (tx === undefined) return;
  if (!live(row)) { row.closedAtMinute = at; row.remaining = 0; }
  const from = at - tradeWindow(e);
  const rows = before.rows.filter((r) => r.id !== row.id && (live(r) || r.closedAtMinute >= from));
  rows.push(row);
  writePath(s, e.P.obligations(), { next: before.next + Number(op === 'obligation.post'), rows }, tx);
}

export function nextExpiry(e, s) { return index(e, s).next; }
export function expireObligations(e, s, tx) {
  for (const row of index(e, s).byId.values()) if (due(row) <= clockMinute(e, s)) mutateObligation(e, s, { op: 'expire', id: row.id }, tx);
}
export function closeObligations(e, s, info, tx) {
  for (const row of index(e, s).byParty.get(info.id) ?? []) mutateObligation(e, s, { op: 'terminate', actor: info.id, id: row.id }, tx);
}

export function obligationWriter(e, s, effect) {
  const apply = (tx) => {
    check(controlledByPlayer(e, s, effect.actor));
    mutateObligation(e, s, effect, tx);
  };
  apply(undefined);
  return { write: apply };
}
export const OBLIGATION_WRITER = registerPrimitiveWriter('rules/economy/obligations.mjs#obligationWriter', obligationWriter);
export const CLOSE_OBLIGATIONS = registerTerminationCleanup('rules/economy/obligations.mjs#closeObligations', closeObligations);

// 托管与活约逐户对平。即使有人绕过写者多记一户，也须查出。
export function obligationAudit(e, s) {
  const locks = new Map();
  const invalid = new Set();
  const seen = new Set();
  const escrow = purposes(e).escrow;
  for (const row of book(e, s).rows) {
    if (!['open', 'active', 'cancelled', 'fulfilled', 'breached'].includes(row.status) ||
        ![row.reward.qty, row.deliver.qty, row.duration].every((n) => Number.isSafeInteger(n) && n > 0) ||
        !Number.isSafeInteger(row.remaining) || (!row.deliver.source && row.remaining !== 0) ||
        seen.has(row.id) || row.issuer === row.counterparty || row.deliver.receiver !== row.issuer ||
        row.remaining < 0 || row.remaining > row.deliver.qty || (!live(row) && row.remaining !== 0)) invalid.add(row.id);
    seen.add(row.id);
    if (!live(row)) continue;
    if (terminated(e, s, row.issuer).ok || (row.counterparty && terminated(e, s, row.counterparty).ok) ||
        (row.status === 'open') !== (row.counterparty === null) || due(row) <= clockMinute(e, s) ||
        (row.deliver.source && !grantable(e, s, row.issuer, row.deliver.source, row.deliver.resource))) invalid.add(row.id);
    const key = row.reward.account;
    if (key) {
      const a = parseAccount(e, key);
      if (a.holder !== row.issuer || a.purpose !== escrow || a.resource !== row.reward.resource) invalid.add(row.id);
      locks.set(key, (locks.get(key) ?? 0n) + BigInt(row.reward.qty));
    } else if (row.reward.qty >= row.deliver.qty || row.reward.resource !== row.deliver.resource) invalid.add(row.id);
  }
  return { locks, invalid, escrow };
}
