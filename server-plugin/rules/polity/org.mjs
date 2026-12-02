// 组织解散（卷八 §4.1 :503 dissolveOrg(orgId, causeHandle)「解散只登记触发并调卷二的终止原语」、R8-1.10 :627 收尾全由终止协议做；ALIVE-1B）。
// 通用于全部组织：不认任何组织种类或组织代号，处置一律按该组织类别行的 termination 与各域登记的终止清理（公库按资源种类行终止去向、成员边按持有种类行）。
// dissolveByDestroy 是登记给组织类的终止发起方：destroy 原语经 engine.lifecycle.destroy 按 state-owners systems.*.terminationTrigger 路由到这里，
// 原因代号取 rules.polity.rolesVerbs.dissolve（卷八 :557、:399）。换组织解散实现只改本文件。
import { ruleValue } from '../load/registry.mjs';
import { terminate, registerTerminationTrigger } from '../lifecycle/terminate.mjs';

// rules.polity 的句柄（world/rules/tables/polity.json rolesVerbs，卷八 §2.6 :330 polity.roles.verbs）。
const POLITY = 'polity';
const ROLES_VERBS = Object.freeze({ key: 'rolesVerbs', dissolve: 'dissolve' });

/**
 * kernelApi dissolveOrg(state, orgId, causeHandle, tx)（卷八 :503；同终止原语，engine 取 tx.engine）：以 causeHandle 为原因调卷二终止原语，source 为空。
 * @param {unknown} state @param {string} orgId @param {string} causeHandle verb 族条目 @param {unknown} tx
 */
export function dissolveOrg(state, orgId, causeHandle, tx) {
  terminate(state, orgId, causeHandle, null, tx);
}

/**
 * 终止发起方（destroy 原语路由；卷八 :557 组织终止的原因代号取 rules.polity.roles.verbs.dissolve）。
 * @param {object} engine @param {unknown} state @param {string} orgId @param {unknown} tx
 */
export function dissolveByDestroy(engine, state, orgId, tx) {
  const verbs = Object(ruleValue(Object(engine).docData, POLITY, ROLES_VERBS.key));
  dissolveOrg(state, orgId, String(verbs[ROLES_VERBS.dissolve]), tx);
}

/** 终止发起方登记项（装配层收进 engine.terminationTriggers，与 state-owners systems.orgDissolve.terminationTrigger.handler 一致）。 */
export const DISSOLVE_BY_DESTROY_TRIGGER = registerTerminationTrigger('rules/polity/org.mjs#dissolveByDestroy', dissolveByDestroy);
