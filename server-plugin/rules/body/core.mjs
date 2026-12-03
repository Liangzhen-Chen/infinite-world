// 长生元核（总纲 §7.8.1、§7.8.2；李白 12-02 裁定 slow-reshape Q2、Q3）：元核状态只由账本余额表达——本人名下元核资源余额 > 0 即持有。
// 不另存标志、不读玩家席位：任何持有元核的个体同样处理。余额只经账本读入口取；终止协议与持有写者经装配层注入的 engine.holdsCore 问（直接 import 会成环）。
import { ruleValue } from '../load/registry.mjs';
import { accountsOf } from '../economy/ledger.mjs';

export const RESHAPE = 'reshape';

/**
 * id 名下是否持有元核。只读。
 * @param {import('../economy/ledger.mjs').LedgerEngine} engine @param {object} state @param {string} id @returns {boolean}
 */
export function holdsCore(engine, state, id) {
  const resource = String(Object(ruleValue(engine.docData, RESHAPE, 'core')).resource);
  return accountsOf(engine, state, id).some((a) => a.resource === resource && a.balance > 0);
}
