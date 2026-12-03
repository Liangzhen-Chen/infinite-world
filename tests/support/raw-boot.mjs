// 内存里改世界数据后真实装配一局（不写盘、不复制仓库）：readWorld() 读出世界数据原文，调用方在原文上改一处，再经 mountKernel 开局；加载或开局被拒则抛。
// 数据改动类用例用它造“副本”：改动只在内存里的这一份，仓库文件不动。
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readWorld } from '../../server-plugin/index.mjs';
import { mountKernel, slotReader } from '../../server-plugin/rules/load/mount.mjs';
import { readSlot } from '../../server-plugin/kernel/load/save.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

// 区域足迹烘焙产物（同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });

/**
 * @param {(raw: ReturnType<typeof readWorld>) => void} mutate 在世界数据原文上改（如 raw.dimensionDocs.find((d) => d.kind === 'place').rows.x.y = 1）
 * @param {string} saveRoot 存档根目录（调用方用 testTempRoot 建、用完清理）
 */
export function bootRaw(mutate, saveRoot) {
  const raw = readWorld();
  mutate(raw);
  return mountKernel(raw, capsFor(saveRoot));
}

/** @param {string} saveRoot */
const capsFor = (saveRoot) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(`${saveRoot}/`), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES });

/**
 * 同一份数据副本读回第 slot 槽并复演（走生产的读档与装配，同 index.mjs 的 loadSlot、replay_apply）。
 * @param {Parameters<typeof bootRaw>[0]} mutate @param {string} saveRoot @param {number} slot
 */
export function replayRaw(mutate, saveRoot, slot) {
  const raw = readWorld();
  mutate(raw);
  const caps = capsFor(saveRoot);
  const loaded = { ...readSlot(slotReader(raw, caps), slot), caps };
  return mountKernel(loaded.docData, caps, loaded);
}

/** 某 kind 的维度表文档（在 readWorld() 原文里找）。 @param {ReturnType<typeof readWorld>} raw @param {string} kind */
export const tableOfKind = (raw, kind) => Object(raw.dimensionDocs.find((d) => Object(d).kind === kind));
