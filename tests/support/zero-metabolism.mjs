// 零代谢测试副本（ALIVE-1B 出题，修改轮二；照 feat/s2-n1 tests/acceptance/feat-s2-t1/support.mjs 的 zeroCopy 先例）。
// 目的：化身约第 6 天照实渴死（卷二十一 R21-1.7 致死；卷四:792 T-6 代谢倍率为 0 的物种三率恒为 0），旧长推进题推不过去。
// 做法：只在**测试临时副本**里把开局物种行的 metabolismMult 置 0 造前提；正式 world/ 与 server-plugin/ 一行不改，断言一个字不改。
// 开局物种从未改动的副本的开局菜单读出（数据决定次序，不写死 id）。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { express } from './express.mjs';
import { copyRepo } from './wire-host.mjs';
import { testTempRoot } from '../accept/temp-root.mjs';

const SPECIES = join('world', 'ontology', 'dimensions', 'species.json');

let openingId = null;
/** 未改动副本里开局菜单的化身物种（species 槽第一个候选）。 */
export async function openingSpecies() {
  if (openingId) return openingId;
  const c = copyRepo();
  const mod = await import(pathToFileURL(join(c.repo, 'server-plugin', 'index.mjs')).href);
  const world = await mod.init(express.Router(), { saveRoot: testTempRoot('zm-probe-') });
  const a = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a && Array.isArray(a.slots?.species) && a.slots.species.length > 0, '副本开局菜单应给出 species 候选');
  openingId = a.slots.species[0];
  return openingId;
}

/** 在副本仓库目录 repoDir 里把物种行 species 的 metabolismMult 置 0（只写副本文件）。 */
export async function zeroSpeciesIn(repoDir, speciesId = null) {
  const sp = speciesId ?? (await openingSpecies());
  const p = join(repoDir, SPECIES);
  const doc = JSON.parse(readFileSync(p, 'utf8'));
  assert.ok(doc.rows[sp], `副本的 species.json 应有化身物种行 ${sp}`);
  doc.rows[sp].metabolismMult = 0;
  writeFileSync(p, JSON.stringify(doc, null, 1));
  return sp;
}

let zero = null;
/** 零代谢副本（进程内只建一次）：{root, repo, mod}，mod 为副本的 server-plugin/index.mjs。 */
export async function zeroRepo() {
  if (zero) return zero;
  const c = copyRepo();
  await zeroSpeciesIn(c.repo);
  const mod = await import(pathToFileURL(join(c.repo, 'server-plugin', 'index.mjs')).href);
  zero = { ...c, mod };
  return zero;
}
/** 零代谢副本里开一局（存档与读档都经同一副本装配，否则规则指纹不符）。 */
export async function freshZeroWorld() {
  const z = await zeroRepo();
  const saveRoot = testTempRoot('zm-save-');
  const world = await z.mod.init(express.Router(), { saveRoot });
  return { world, saveRoot };
}
/** 零代谢副本的 loadSlot、replay_apply。 */
export async function zeroLoader() {
  const z = await zeroRepo();
  return { loadSlot: z.mod.loadSlot, replay_apply: z.mod.replay_apply };
}
/** 一份新的零代谢副本夹具（{root, repo}），供要在副本里再改数据的题（与 copyFixture 同形）。 */
export async function zeroFixture() {
  const c = copyRepo();
  await zeroSpeciesIn(c.repo);
  return c;
}
