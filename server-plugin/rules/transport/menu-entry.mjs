// 菜单入口（卷二 :976、:1010、:1012、:1028、:1114；卷二十九 :319 R29-3.14；S1-3b）：menu 路由的入口处理函数。
// 落位勘误同 router-caps.mjs（卷二 kernel/transport/menu-entry.mjs → rules/transport/menu-entry.mjs，主会话裁定草案 §1 kernel 落位 A）。
// 请求体按 schema:wire-up-menu-v1 收窄（失败 rejected + E-WIRE-ENVELOPE），再按载荷顶层判别字段 payload（menu_payload 三值，数据在 world/schema/wire-v1.json，裁定 Q3；字段名 kind 改 payload 见开发.md）分流：
//   act 且带 save（save_op 二值）：存档调 world.save（kernel/save.mjs#writeSlot），读档调 kernel/load/save.mjs#readSlot 后经 mountKernel 复演换局（卷二 :1012）；
//   act 不带 save：交 handleAct（动作处理函数，日后心跳推进请求也投进它，卷二 :1028）；
//   report：错误码交 report，回 received（卷二 :1010）；ui：界面命令纯读，不提交、不推进、不进日志（卷二十九 :319）。
// 每条返回路径恰调一次 postReply（卷二 :1010）；「当前世界」引用是装配层（index.mjs）建的那一个可变会话对象 session.world，读档复演换局就改它，存档两路也读它的 engine，不放模块顶层。
// menu 路由带合同（router-caps.mjs 的 contract）：每次请求取 session.world 当前这一局的 wire 与 rules.host.saveImportMaxBytes，请求体限长、回应按 reply-result-v1 核。

import { KernelError, REGISTERED_CODES, report, reportError, codeOf } from '../../kernel/errors.mjs';
import { T, markersOf } from '../../kernel/handles.mjs';
import { readSlot } from '../../kernel/load/save.mjs';
import { nextRequestSeq } from '../../kernel/save.mjs';
import { takeHalt } from '../../kernel/scheduler.mjs';
import { mountKernel } from '../load/mount.mjs';
import { actOfActionId } from '../act/catalog.mjs';

/** @typedef {{affordances: ReadonlyArray<{slots: Record<string, readonly string[]>}>, unavailable?: unknown, visible: readonly string[], here?: unknown, now?: unknown, self?: unknown, offers?: unknown, scene?: unknown, recalled?: unknown, measures?: unknown}} MenuView 菜单投影与观察者可见集（S1-3a 的 world.menu；offers 是此地与自己的挂单，PLAY1 买卖入口；scene 是眼前的人、物、余量） */
/** @typedef {{slot: number} & Record<string, unknown>} SaveInfo 存档清单（回应只取 slot 与 clockMinute，卷二 :1014） */
/** @typedef {{ok: boolean, seq?: number, advancedMinutes?: number, stoppedByWatch?: boolean, code?: string, facts?: Readonly<Record<string, unknown>>}} ActResult 动作执行入口的结果（S1-3 接口草案 §2.2；facts 是拒收事实，PLAY1） */
/** @typedef {{act: string, slots: Record<string, number>, numbers: Record<string, number>, targets?: Record<string, string>}} ActIntent 交动作执行入口的意图（槽位与数值已按 wire schema 收窄；targets 是按候选 id 选的槽，PLAY1） */
/** @typedef {{engine: {docData: {wire: import('./router-caps.mjs').WireDoc}, host: Readonly<Record<string, unknown>>}, state: object, logBook: import('../../kernel/save.mjs').LogBook, save: (slot: number) => SaveInfo, act: (intent: ActIntent) => ActResult, menu: (subjectId: string | null) => MenuView}} World 一局（mountKernel 的返回值；act、menu 由 S1-3a 加） */
/** @typedef {{world: World, caps: Parameters<typeof mountKernel>[1]}} Session 菜单会话（可变，装配层只建这一个）：当前这一局（init 或读档复演的结果）与装配层注入能力（读档复演 mountKernel(docData, caps, loaded) 用同一份 caps） */
/**
 * 按 schema:wire-up-menu-v1 收窄后的载荷（字段与类型见 world/schema/wire-v1.json；三种变体的字段并在一起，按 payload 只出现其一的那些）。
 * @typedef {{payload: string, act?: string, actionId?: string, stateSeq?: number, targets?: Record<string, string>, slots?: Record<string, number>, numbers?: Record<string, number>, save?: string, saveSlot?: number, code?: string, fields?: Record<string, number | string | boolean>, command?: string, panel?: string, subject?: string}} Body
 */
/** @typedef {import('./router-caps.mjs').ReplyResult} Reply */

/**
 * 世界状态序号 stateSeq（PLAY1 李白 12-02 全甲）：本局日志簿最后一条请求编号（kernel/save.mjs#nextRequestSeq − 1），从日志派生，不另存计数器。
 * 每笔动作（成也好、被拒也好）都进日志，序号随之加一；读档复演带回同一份日志，序号不变。
 * @param {World} world @returns {number}
 */
export const stateSeqOf = (world) => nextRequestSeq(world.logBook) - 1;

/**
 * 没做成的回执里随附的推进事实（三路失败回执——带码返回、抛带登记码的错、抛无登记码的错——同用这一处拼）：时间走了才带 advancedMinutes，有事实才带 facts。
 * @param {{advancedMinutes?: unknown, facts?: unknown}} from @returns {{advancedMinutes?: number, facts?: Readonly<Record<string, unknown>>}}
 */
const haltFields = (from) => ({
  ...(Number(from.advancedMinutes) > 0 ? { advancedMinutes: Number(from.advancedMinutes) } : {}),
  ...(from.facts === undefined ? {} : { facts: Object(from.facts) }),
});

/**
 * 动作处理函数（卷二 :1028：收窄请求体之后调用的那一个；无 ReplyHandle）：把动作载荷交本局的动作执行入口 world.act（S1-3a，草案 §4、§5 冻结接口），
 * 执行入口内经 resolveIntent → submitProposal 结算；提交成功回 ok 带事件序号与推进分钟数，结算写者交回了事实的一并带上（facts：如实得几件、原本要几件）；
 * 被拒回 rejected 加拒收代号与拒收事实（facts，PLAY1；做到一半被打断的带原因 cause、已过分钟 elapsed、原定分钟 planned，连同已经落账的整件；时间已经走了的另带 advancedMinutes）。
 * 稳定线（PLAY1 李白 12-02 全甲）：载荷可用 actionId（菜单条目的稳定标识）代替或伴随 act，用 targets（槽 → 候选 id）代替或伴随按下标的 slots（伴随时须一致）；
 * 带 stateSeq 而与此刻不等即 E-ACT-STALE，整笔不交执行入口（不进日志、不写状态），回包附此刻的 stateSeq。不带这些字段的旧载荷照旧。
 * @param {Session} session @param {Body} body
 * @returns {Reply}
 */
export function handleAct(session, body) {
  const R = T.code_enum.reply_result;
  const seqNow = stateSeqOf(session.world);
  if (body.stateSeq !== undefined && body.stateSeq !== seqNow) return { result: R.rejected, code: 'E-ACT-STALE', stateSeq: seqNow };
  const act = body.actionId === undefined ? body.act : actOfActionId(session.world.engine, body.actionId);
  if (act === null) return { result: R.rejected, code: 'E-ACT-UNKNOWN', stateSeq: seqNow };
  // act 与 actionId 都给了须指同一动作（旧字段与稳定标识并行上行），对不上即载荷不合。
  if (body.act !== undefined && act !== body.act) return { result: R.rejected, code: 'E-WIRE-ENVELOPE' };
  let r;
  try {
    r = session.world.act({ act: String(act), slots: body.slots ?? {}, numbers: body.numbers ?? {}, ...(body.targets === undefined ? {} : { targets: body.targets }) });
  } catch (e) {
    // 执行入口抛了错：推进半途抛出的，内核另记了一份收尾回执（时间走了几分钟、手上的活动收尾成什么样；kernel/scheduler.mjs#takeHalt，读一次即清）。
    const halt = takeHalt(session.world.state);
    const fields = halt === null ? {} : haltFields({ advancedMinutes: halt.advancedMinutes, facts: Object(halt.settled).facts });
    const code = codeOf(e);
    if (code !== null) return { result: R.rejected, code, ...fields, stateSeq: stateSeqOf(session.world) };
    // 没有登记码的错、也没有收尾回执（没推进、没有活动可收的入口异常）：照旧抛给通用外壳兜底（router-caps.mjs）。
    if (halt === null) throw e;
    // 没有登记码的错、但时间已经走了或活动已经收尾：按通用外壳对这种错的同一口径记错并取码（E-WIRE-REPLY，不带出错的原文），回 error 加收尾事实——
    // 屏幕说得清过去了多少时间、做成了几件，不是只有一句「回应缺失」。
    return { result: R.error, code: reportError(new KernelError('E-WIRE-REPLY', {}, 'act handler threw without a registered code')), ...fields, stateSeq: stateSeqOf(session.world) };
  }
  // 被拒而时间已经走了的（做到一半被打断、推进中途被拒）另带已过的分钟数（李白 12-13 R2）：屏幕要说得清「时间过去了多少」；一分钟没走的被拒不带，回包与原来同形。
  if (!r.ok) return { result: R.rejected, code: r.code, ...haltFields(r), stateSeq: stateSeqOf(session.world) };
  return { result: R.ok, events: { from: r.seq, to: r.seq }, advancedMinutes: r.advancedMinutes, ...(r.stoppedByWatch === true ? { stoppedByWatch: true } : {}), ...(r.facts === undefined ? {} : { facts: r.facts }), stateSeq: stateSeqOf(session.world) };
}

/**
 * mountMenuEntry（卷二 :1033；kernelApi 只对 index.mjs 开放）：在 requestCap 上挂 menu 路由。session 由 index.mjs 建、直接使用，读档时就改它的 world，不另建内部会话。
 * @param {{on: (route: string, handler: import('./router-caps.mjs').EntryHandler, contract?: import('./router-caps.mjs').ContractOf) => void, narrow: (wire: import('./router-caps.mjs').WireDoc, name: string, raw: unknown) => Body}} requestCap
 * @param {{postReply: (reply: import('./router-caps.mjs').ReplyHandle, result: import('./router-caps.mjs').ReplyResult) => void}} replyCap
 * @param {Session} session
 */
export function mountMenuEntry(requestCap, replyCap, session) {
  const payload = markersOf('menu_payload', session.world.engine.docData.wire.enums.menu_payload);
  const saveOp = markersOf('save_op', session.world.engine.docData.wire.enums.save_op);
  const R = T.code_enum.reply_result;

  /** 存读档两个操作（卷二 :1012）：都返回清单，回应只带 {slot, clockMinute}（卷二 :1014）。 @type {Record<string, (slot: number) => SaveInfo>} */
  const saveOps = {
    [saveOp.save]: (/** @type {number} */ slot) => session.world.save(slot),
    [saveOp.load]: (/** @type {number} */ slot) => {
      const loaded = readSlot(session.world.engine, slot);
      session.world = mountKernel(loaded.docData, session.caps, loaded);
      return loaded.manifest;
    },
  };
  /** @param {Body} body @returns {Reply} */
  const onSave = (body) => {
    try {
      const m = saveOps[body.save](body.saveSlot);
      return { result: R.ok, save: { slot: m.slot, clockMinute: m.clockMinute } };
    } catch (e) {
      const code = codeOf(e);
      if (code === null) throw e;
      return { result: R.rejected, code };
    }
  };
  // 动作载荷二选一：带 save（存读档，须有 saveSlot，不带动作字段）或带 act / actionId（至少一个，都给须一致；不带存读档字段）。
  /** @param {Body} body @returns {Reply} */
  const onAct = (body) => {
    const isSave = body.save !== undefined;
    const actFields = [body.act, body.actionId, body.slots, body.numbers, body.targets, body.stateSeq];
    const shapeOk = isSave
      ? body.saveSlot !== undefined && actFields.every((f) => f === undefined)
      : (body.act !== undefined || body.actionId !== undefined) && body.saveSlot === undefined;
    if (!shapeOk) return { result: R.rejected, code: 'E-WIRE-ENVELOPE' };
    return isSave ? onSave(body) : handleAct(session, body);
  };
  /** 错误上报（卷二 :1010）：码须是登记码，交 report，回 received。 @param {Body} body @returns {Reply} */
  const onReport = (body) => {
    if (!REGISTERED_CODES.has(body.code)) return { result: R.rejected, code: 'E-WIRE-ENVELOPE' };
    report(codeOf(body), body.fields ?? {});
    return { result: R.received };
  };
  /**
   * 界面命令 view（卷二十九 :319、R29-3.14、:617 R29-3.7）：纯读，不提交、不推进、不进日志。菜单投影与可见集取本局 world.menu(null)
   * （S1-3a rules/act/catalog.mjs#menuOf：参数是观察者，null 即缺省行动者——尚无化身为开局菜单，已有唯一化身按化身投影）；
   * 载荷的 subject 是要看的对象，不在可见集即 E-DISPLAY-SUBJECT（对存在与不存在的 id 回应同形）。投影本身被拒（带登记码）回 rejected 加该码。
   * @param {Body} body @returns {Reply}
   */
  const onUi = (body) => {
    let view;
    try {
      view = session.world.menu(null);
    } catch (e) {
      const code = codeOf(e);
      if (code === null) throw e;
      return { result: R.rejected, code };
    }
    if (body.subject !== undefined && !view.visible.includes(body.subject)) return { result: R.rejected, code: 'E-DISPLAY-SUBJECT' };
    const screen = { ...(body.panel === undefined ? {} : { panel: body.panel }), ...(body.subject === undefined ? {} : { subject: body.subject }) };
    // 我在哪（S2-P 主会话 Q12 甲）：{place, chain} 只给 id，显示名交显示层；没有化身或没有位置为 null。此刻 now（S2-T1）只给数与代号。身上 self（S1-4）只给代号、id 与数。
    // 眼前 scene：同处的人、地上的实物、取用点余量、设施与集日，只给 id、代号与数；记得的别处 recalled：上次亲见的别处取用点余量（不读别处的真值）；没有化身为 null。
    // 挂单 offers（PLAY1 买卖入口）：此地对我摆着的与我自己挂的，只给 id、代号与数；没有化身为 null。
    // 此刻做不了 unavailable（收口四）：与此时此地有关、写者此刻拒了的动作与写者的原拒因（码与事实），只读；可执行的在 menu 里，两者出自同一趟准入。
    // 可执行行的必填槽一定有候选。空的可选槽没有可选操作，不在线上生成空下拉框。
    const menu = view.affordances.map((row) => ({ ...row, slots: Object.fromEntries(Object.entries(row.slots).filter(([, ids]) => ids.length > 0)) }));
    return { result: R.ok, screen, menu, unavailable: view.unavailable ?? [], here: view.here ?? null, now: view.now ?? null, self: view.self ?? null, offers: view.offers ?? null, scene: view.scene ?? null, recalled: view.recalled ?? null, measures: view.measures ?? null, stateSeq: stateSeqOf(session.world) };
  };
  /** @type {Record<string, (body: Body) => Reply>} */
  const byPayload = { [payload.act]: onAct, [payload.report]: onReport, [payload.ui]: onUi };

  requestCap.on(T.code_enum.wire_route.menu, (/** @type {unknown} */ raw, /** @type {object} */ reply) => {
    /** @type {Reply} */
    let result;
    try {
      const body = requestCap.narrow(session.world.engine.docData.wire, 'wire-up-menu-v1', raw);
      result = byPayload[body.payload](body);
    } catch (e) {
      if (!(e instanceof KernelError) || e.code !== 'E-WIRE-ENVELOPE') throw e;
      result = { result: R.rejected, code: e.code };
    }
    replyCap.postReply(reply, result);
  }, () => ({ wire: session.world.engine.docData.wire, maxBodyBytes: Number(session.world.engine.host.saveImportMaxBytes) }));
}
