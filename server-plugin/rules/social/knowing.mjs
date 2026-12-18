// 主观知情库 state.knowing 的唯一写者（总纲 6.1 黄金原语五、阶段三、G-08；李白 12-07 线 6 裁定）。
// knowing.<谁>.<主体> = { <面>: 一条知情 }；一条知情 = {v 知道的内容, at 这件事成立的时刻, got 本人得知的时刻, via 从哪得知, n 重温次数, from 转述人（只有转述才有）}。
// 整份知情库只归记忆持有人。记忆对象是内容的一部分，即使对方已死，生者仍能转述和遗忘。
// 事实时刻 at 与得知时刻 got 分开：世界变了而本人没再看见，记着的仍是旧的（过时认知自然成立）；别人转述的内容原样带着原来的 at。
// 从哪得知：saw 亲见（到场或站在那儿看见）、did 亲历（自己做的事的结果）、told 他人当面转述。常住者共知的本地公共地标是群体先验，按住处派生、不逐人存（social/observer.mjs#commonKnowledge）。
// 遗忘（rules.knowing，单一闭式）：一条知情的稳定度 S = stabilityMinutes × reinforce^n（n = 记着时又重温的次数），亲见、亲历的离得知已过 S 分钟即忘（保持率 e^(−t/S) 降到 1/e）；
//   转述来的从事情本身发生的时刻 at 起算（李白 12-07 裁定甲）：传闻最多活到事发后一个稳定度，一再转述也不续命；已过的旧事不记、不转。
//   读时惰性判（recall 只给还记得的），本人睡下时把忘掉的清出存档（sweep）。没有逐刻扫描。
// 转述（tell）只转可转述的面，内容原样、不失真；谁跟谁说、什么时候说由调用方定（economy/surplus.mjs 家人在家碰面、economy/trade.mjs 当面成交的双方）。
//   「这处没人挂单了」（market 面为空）只更正以为这处还有挂单的人，不向没听说过这处有买卖的人广播（李白 12-07 裁定 3b）。
// 阶段性简化（总纲 1.3.3）：① 原样转述，不含误传与谎言；原因：谎言系统未建（谎言 = 转述内容与本人所知之差，届时在 tell 里按说话人意图改写 v）；退场条件：谎言系统上线。
//   ② 不做路过观察，只在到场与站着拿主意时看见；原因：步行没有途中位置（travel/walk.mjs 到了才写位置）；退场条件：步进格上的行路落地，沿途逐格落位即逐格看见。
// 不认任何地点、人、物品、需要代号；面名只是本库的字段名。
import { readPath, readPathIn, writePath, deleteMatch, canonical, kindOfEntity } from '../../kernel/storage.mjs';
import { fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { stateMemo } from '../../kernel/memo.mjs';

/** @typedef {import('../economy/ledger.mjs').LedgerEngine} KnowingEngine */
/** 一条知情（读出形；存档里是 pack 的紧凑形）。 @typedef {Readonly<{v: unknown, at: number, got: number, via: string, n: number, from?: string}>} Fact */

const TABLE = 'knowing';

/** 从哪得知。 */
export const VIA = Object.freeze({ saw: 'saw', did: 'did', told: 'told' });

/** 面名（本库的字段名，不是世界代号）。 */
export const ASPECT = Object.freeze({
  /** 亲眼见过有这么个公共去处（主体 = 地点；到访聚落时记，observer.mjs#seeTown） */
  place: 'place',
  /** 取用点上各存量还剩几件：存量 → 件数串（主体 = 地点） */
  stock: 'stock',
  /** 一处别人挂着的买卖：{bids: 资源 → 件数串, asks: 资源 → 件数串}（主体 = 地点） */
  market: 'market',
  /** 一个持有人放在这一处的货（面名 goods.<持有人>，keyedAspect；主体 = 地点）：资源 → 用途 → 件数串；空表即亲见那里已经没有了。只记本人与本户的（social/observer.mjs#observe；李白 12-11 收口三裁定 b） */
  goods: 'goods',
  /** 家人的自述（主体 = 那位家人；内容见 economy/surplus.mjs#selfReport） */
  self: 'self',
  /** 本人为某条需要来这儿的成败：需要 → {item, won, lost, stuck?}（主体 = 地点） */
  tries: 'tries',
  /** 本人见过、做得出的未满足求购：资源 → 件数串（主体 = 市集） */
  orders: 'orders',
  /** 本人挑去没卖掉的货：资源 → 当时余量串（主体 = 市集） */
  stall: 'stall',
  /** 本人亲历的一笔成交（面名 trade.<成交序号>；主体 = 成交地点） */
  trade: 'trade',
  /** 本人在这儿当面开口谈过、还没谈成的摆着的单里，对本人最划算的那一档：「对方交出的资源->对方要的资源」→ {give, want}（那张单两腿的件数串；主体 = 地点）。只是本人自己的记性，不转述（不在 TALK 里）；本人成交（recordTrade）或睡下（act/mind.mjs#forget）即翻篇，经 forgetAspect 整面忘掉 */
  haggle: 'haggle',
});

/** 带键的面名：面名.键（一处某个持有人的货 goods.<持有人>、一笔成交 trade.<序号>）。 @param {string} aspect @param {string | number} key @returns {string} */
export const keyedAspect = (aspect, key) => `${aspect}${KEY_SEP}${key}`;
const KEY_SEP = '.';

/** 面名属于哪一面（带键的取键之前的那一段）。转述按它认（TALK 里列的是面，不是逐个带键的面名）。 @param {string} aspect @returns {string} */
const aspectOf = (aspect) => aspect.split(KEY_SEP)[0];

/** 带键的面名里的键（面名之后的那一段；不带键为 null）。 @param {string} aspect @returns {string | null} */
const keyOfAspect = (aspect) => (aspect.includes(KEY_SEP) ? aspect.slice(aspect.indexOf(KEY_SEP) + KEY_SEP.length) : null);

/** 一处的 market 面是不是空的（没有别人挂着的求购，也没有卖单）。观察与转述同用这一处判。 @param {unknown} v @returns {boolean} */
export const quietMarket = (v) => Object.keys(Object(Object(v).bids)).length === 0 && Object.keys(Object(Object(v).asks)).length === 0;

/**
 * 当面说话时转哪些面（李白 12-07 裁定 2：同住家人在家碰面、当面成交的双方）：家人之间连各处放着的家户存货（goods.<持有人>，只转没有知情库的持有人即家户、组织名下的，见 tell）与家人近况一起说；
 * 成交双方只说各处的客观见闻。
 */
export const TALK = Object.freeze({
  kin: Object.freeze(new Set([ASPECT.stock, ASPECT.market, ASPECT.goods, ASPECT.self])),
  trade: Object.freeze(new Set([ASPECT.stock, ASPECT.market])),
});

/** 这个实体有没有知情库（种类在 knowing.* 的 keyKinds 里，如人；组织、物品没有）。 @param {KnowingEngine} engine @param {object} state @param {string} who @returns {boolean} */
export function mayKnow(engine, state, who) {
  const kinds = Object(Object(Object(engine.docData).owners).keyKinds)[engine.P.knowing(who).pattern]?.[0] ?? [];
  return kinds.includes(kindOfEntity(engine, state, who));
}

/** 一条知情的稳定度（分钟，BigInt）：stabilityMinutes × reinforce^n。 @param {KnowingEngine} engine @param {number} n @param {bigint} enough 已超过它即可停（不必算满 n 次方） @returns {bigint} */
function stability(engine, n, enough) {
  const { base, g } = params(engine);
  let s = base;
  for (let k = 0; k < n && s < enough; k += 1) s = fixedMultiply8(s, g);
  return s;
}

/** rules.knowing 的两个参数（世界数据只读，算一次）。 @param {KnowingEngine} engine @returns {{base: bigint, g: bigint}} */
const params = (engine) => worldMemo(Object(engine.docData), [PARAMS_MEMO], () => ({
  base: BigInt(Number(ruleValue(engine.docData, TABLE, 'stabilityMinutes'))),
  g: BigInt(fixedUnits8(Number(ruleValue(engine.docData, TABLE, 'reinforce')))),
}));
const PARAMS_MEMO = 'rules/social/knowing.mjs#params';

/**
 * 本人知情库的全部条目（主体 → 各面原样，按主体代号排；含已忘未清的）。只在 knowing.<本人> 被写时重算。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @returns {ReadonlyArray<{subject: string, facts: Readonly<Record<string, unknown>>}>}
 */
function entriesOf(engine, state, who) {
  return stateMemo(state, engine, [ENTRIES_MEMO, who], () => {
    const book = Object(readPath(state, engine.P.knowing(who)));
    return Object.freeze(Object.keys(book).sort().map((subject) => Object.freeze({ subject, facts: book[subject] })));
  }, [[KNOWING, who]]);
}
const ENTRIES_MEMO = 'rules/social/knowing.mjs#entriesOf';
const KNOWING = 'knowing';

/** 这条知情到 at 还记得：离得知还没过稳定度。 @param {KnowingEngine} engine @param {Fact} f @param {number} at @returns {boolean} */
export function fresh(engine, f, at) {
  // 转述来的按事情本身发生的时刻起算（传闻不因一再转述而续命，李白 12-07 裁定甲）；亲见、亲历按得知时刻与重温次数算。
  const since = f.via === VIA.told ? f.at : f.got;
  const age = BigInt(at - since);
  return age <= stability(engine, f.n, age);
}

/**
 * 存档里一条知情的紧凑形（无损）：事实时刻与得知时刻相同的不另记 at，没重温过的不记 n，不是转述的不记 from。读出时还原（unpack）。
 * @param {Fact} f @returns {Record<string, unknown>}
 */
const pack = (f) => ({ v: f.v, got: f.got, via: f.via, ...(f.at === f.got ? {} : { at: f.at }), ...(f.n === 0 ? {} : { n: f.n }), ...(f.from === undefined ? {} : { from: f.from }) });

/** 紧凑形还原成一条知情。 @param {unknown} raw @returns {Fact} */
function unpack(raw) {
  const r = Object(raw);
  const got = Number(r.got);
  return Object.freeze({ v: r.v, at: r.at === undefined ? got : Number(r.at), got, via: String(r.via), n: r.n === undefined ? 0 : Number(r.n), ...(r.from === undefined ? {} : { from: String(r.from) }) });
}

/** 知情内容里的一张表（键 → 串，如资源 → 件数串）。读的一方按串用，不强转类型。 @param {unknown} v @returns {Record<string, string>} */
export const textsOf = (v) => Object.fromEntries(Object.entries(Object(v)).map(([k, x]) => [k, String(x)]));

/** 本人记着的关于 subject 的全部面（紧凑形原样，含已忘未清的；没有即空）。 @param {KnowingEngine} engine @param {object} state @param {string} who @param {string} subject @returns {Readonly<Record<string, unknown>>} */
const stored = (engine, state, who, subject) => Object(readPathIn(state, engine.P.knowing(who), [subject]));

/** @param {KnowingEngine} engine @param {object} state @param {string} who @param {Record<string, unknown>} book @param {unknown} tx */
function storeBook(engine, state, who, book, tx) {
  const path = engine.P.knowing(who);
  if (Object.keys(book).length === 0) deleteMatch(engine, state, path.pattern, path.segs, tx);
  else writePath(state, path, book, tx);
}

/**
 * 本人此刻还记得的关于 subject 的这一面；没有或已忘为 null（三态之“不知道”）。决策层与视图层只经它（与 recallAll）读主观知情。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {string} subject @param {string} aspect @param {number} at @returns {Fact | null}
 */
export function recall(engine, state, who, subject, aspect, at) {
  const r = stored(engine, state, who, subject)[aspect];
  if (r === undefined) return null;
  const f = unpack(r);
  return fresh(engine, f, at) ? f : null;
}

/**
 * 本人此刻还记得的、有这一面的全部主体，按主体代号排。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {string} aspect @param {number} at @returns {Array<{subject: string, fact: Fact}>}
 */
export function recallAll(engine, state, who, aspect, at) {
  return entriesOf(engine, state, who).flatMap(({ subject, facts }) => {
    const f = facts[aspect] === undefined ? undefined : unpack(facts[aspect]);
    return f !== undefined && fresh(engine, f, at) ? [{ subject, fact: f }] : [];
  });
}

/**
 * 本人此刻还记得的全部知情（主体 → 面 → 知情），按主体代号排。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {number} at @returns {Array<{subject: string, aspect: string, fact: Fact}>}
 */
export function recallEvery(engine, state, who, at) {
  return entriesOf(engine, state, who).flatMap(({ subject, facts }) => Object.keys(facts).sort()
    .flatMap((aspect) => {
      const f = unpack(facts[aspect]);
      return fresh(engine, f, at) ? [{ subject, aspect, fact: f }] : [];
    }));
}

/**
 * 写（或删）本人关于 subject 的一面。fact 为 null 即忘掉这一面；一个主体的面都删光了即整条删去。在调用方的事务里写。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {string} subject @param {string} aspect @param {Fact | null} fact @param {unknown} tx
 */
export function learn(engine, state, who, subject, aspect, fact, tx) {
  const book = { ...readPath(state, engine.P.knowing(who)) };
  /** @type {Record<string, unknown>} */
  const next = { ...stored(engine, state, who, subject) };
  if (fact === null) delete next[aspect];
  else next[aspect] = pack(fact);
  if (Object.keys(next).length === 0) delete book[subject];
  else book[subject] = next;
  storeBook(engine, state, who, book, tx);
}

/**
 * 本人看见或经历了一件事（亲见、亲历）：记着的内容一样且还记得，encounter 为真时算重温一次（n + 1、得知时刻刷新），否则不动；
 * 内容变了、忘了或从没记过，按此刻重记（n 归 0）。返回写了没有。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {string} subject @param {string} aspect @param {unknown} v @param {number} at @param {string} via @param {boolean} encounter @param {unknown} tx
 * @returns {boolean}
 */
export function witness(engine, state, who, subject, aspect, v, at, via, encounter, tx) {
  const had = recall(engine, state, who, subject, aspect, at);
  if (had !== null && canonical(had.v) === canonical(v)) {
    if (!encounter || had.got === at) return false;
    learn(engine, state, who, subject, aspect, { v, at, got: at, via, n: had.n + 1 }, tx);
    return true;
  }
  learn(engine, state, who, subject, aspect, { v, at, got: at, via, n: 0 }, tx);
  return true;
}

/**
 * 当面转述（原样，见文件头简化 ①）：from 记得的、aspects 里列出的面（带键的面名按所属的面认，aspectOf），听者没有、已忘或记着的事实时刻更早的，照说话人的内容与事实时刻记给听者（via told，n 归 0）。
 * 关于听者自己的不转（本人自知）。某个持有人放着的货（goods.<持有人>）只转没有知情库的持有人的（家户、组织：它们的存货靠成员互相说）；有知情库的持有人（人）名下的货是他自己亲见、自己记的，
 * 别人不替他记一份（李白 12-12 裁定：只记本人本户，家人之间不互抄个人存货面，防长局存档膨胀）。返回转了几条。
 * @param {KnowingEngine} engine @param {object} state @param {string} from @param {string} to @param {number} at @param {ReadonlySet<string>} aspects @param {unknown} tx @returns {number}
 */
export function tell(engine, state, from, to, at, aspects, tx) {
  let n = 0;
  for (const { subject, aspect, fact } of recallEvery(engine, state, from, at)) {
    if (!aspects.has(aspectOf(aspect)) || subject === to) continue;
    if (aspectOf(aspect) === ASPECT.goods && mayKnow(engine, state, String(keyOfAspect(aspect)))) continue;
    const had = recall(engine, state, to, subject, aspect, at);
    if (had !== null && had.at >= fact.at) continue;
    /** @type {Fact} */
    const told = { v: fact.v, at: fact.at, got: at, via: VIA.told, n: 0, from };
    // 旧事（事发已过一个稳定度）听了也随即忘掉，不记、不转。
    if (!fresh(engine, told, at)) continue;
    // 「这处没人挂单了」只用来更正以为这处还有挂单的人，不向没听说过这处有买卖的人广播。
    if (aspect === ASPECT.market && quietMarket(fact.v) && (had === null || quietMarket(had.v))) continue;
    learn(engine, state, to, subject, aspect, told, tx);
    n += 1;
  }
  return n;
}

/**
 * 本人把某一面整个忘掉（各主体上的这一面都删去；翻篇用：成交后谈过没谈成的那一档、睡下后的扑空）。返回忘了没有。在调用方的事务里写。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {string} aspect @param {unknown} tx @returns {boolean}
 */
export function forgetAspect(engine, state, who, aspect, tx) {
  const subjects = entriesOf(engine, state, who).filter(({ facts }) => facts[aspect] !== undefined).map(({ subject }) => subject);
  for (const subject of subjects) learn(engine, state, who, subject, aspect, null, tx);
  return subjects.length > 0;
}

/**
 * 把本人已经忘掉的知情清出存档（入睡原语调用）。返回清了没有。
 * @param {KnowingEngine} engine @param {object} state @param {string} who @param {number} at @param {unknown} tx @returns {boolean}
 */
export function sweep(engine, state, who, at, tx) {
  let any = false;
  const book = { ...readPath(state, engine.P.knowing(who)) };
  for (const subject of Object.keys(book)) {
    const had = book[subject];
    const keep = Object.keys(had).filter((a) => fresh(engine, unpack(had[a]), at));
    if (keep.length === Object.keys(had).length) continue;
    any = true;
    if (keep.length === 0) delete book[subject];
    else book[subject] = Object.fromEntries(keep.sort().map((a) => [a, had[a]]));
  }
  if (any) storeBook(engine, state, who, book, tx);
  return any;
}

/**
 * 一笔成交记进双方的知情库（亲历；trade.mjs#bilateralTrade 在同一事务里调）：面名 trade.<序号>，内容是这笔成交的地点、时刻与两腿。
 * 成交即翻篇（李白 12-11 整体裁定 1）：双方各自忘掉当面谈过、没谈成的那一档（haggle 面），卖出、买到、自己那句还价被对方接下都经这一处。
 * @param {KnowingEngine} engine @param {object} state @param {Readonly<{seq: number, atMinute: number, place: string | null, parties: readonly string[], legs: ReadonlyArray<{giver: string, resource: string, qty: unknown}>}>} record @param {unknown} tx
 */
export function recordTrade(engine, state, record, tx) {
  for (const who of record.parties.filter((p) => mayKnow(engine, state, p))) forgetAspect(engine, state, who, ASPECT.haggle, tx);
  if (record.place === null) return;
  const v = { seq: record.seq, atMinute: record.atMinute, place: record.place, legs: record.legs.map((l) => ({ giver: l.giver, resource: l.resource, qty: String(l.qty) })) };
  for (const who of record.parties.filter((p) => mayKnow(engine, state, p))) learn(engine, state, who, record.place, keyedAspect(ASPECT.trade, record.seq), { v, at: record.atMinute, got: record.atMinute, via: VIA.did, n: 0 }, tx);
}

/**
 * 成交双方当面说话（李白 12-07 裁定 2）：双方各把记得的客观见闻原样告诉对方（TALK.trade）。trade.mjs#bilateralTrade 在同一事务里调。
 * @param {KnowingEngine} engine @param {object} state @param {readonly string[]} parties @param {number} at @param {unknown} tx
 */
export function tradeTalk(engine, state, parties, at, tx) {
  const [a, b] = parties;
  if (!mayKnow(engine, state, a) || !mayKnow(engine, state, b)) return;
  tell(engine, state, a, b, at, TALK.trade, tx);
  tell(engine, state, b, a, at, TALK.trade, tx);
}
