import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, testTempRoot, writeUnderTempRoot, removeTempRoot } from '../support/temp-root.mjs';

test('居民作者存货经过真实转换入口，拒绝非法资源、数量和重复来源，按日折算保持不变', async (t) => {
  const root = testTempRoot('people-stock-');
  t.after(() => removeTempRoot(root));
  const copy = (rel) => writeUnderTempRoot(root, rel, readFileSync(join(ROOT, rel)));
  const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const registry = 'world/rules/registry.json';
  const sources = ['world/people/baseline.json', 'world/people/residents.json'];
  const dimensions = ['species', 'item', 'material', 'person', 'org', '_units', '_vocab'];
  for (const rel of [...sources, registry, 'world/people/households.json', 'world/i18n/blocklist.zh.json',
    'world/rules/tables/economy/resources.json', 'tools/path-segment.mjs', 'tools/convert-people.mjs',
    ...dimensions.map((d) => 'world/ontology/dimensions/' + d + '.json')]) copy(rel);
  for (const row of read(registry).rows) copy('world/rules/' + row.file);
  const { buildPeople } = await import(pathToFileURL(join(root, 'tools/convert-people.mjs')).href);
  const original = buildPeople().persons;
  const without = new Map();
  for (const rel of sources) {
    const rows = read(rel);
    const person = rows.find((r) => r.genesisStock && original[r.id]);
    assert.ok(person);
    const stock = person.genesisStock;
    const key = Object.keys(stock)[0];
    assert.equal(original[person.id].genesisStock[key], stock[key]);
    const trial = (res, qty, reason) => {
      person.genesisStock = { [res]: qty };
      writeUnderTempRoot(root, rel, JSON.stringify(rows));
      assert.throws(buildPeople, reason);
    };
    trial('unknown', 1, /invalid genesisStock resource/);
    for (const n of [0, -1, 1.5, '1', Number.MAX_SAFE_INTEGER + 1]) trial(key, n, /invalid genesisStock quantity/);
    person.genesisSupplyDays = { [key]: 1 };
    trial(key, 1, /both genesisSupplyDays and genesisStock/);
    copy(rel);
    const plain = read(rel);
    for (const r of plain) delete r.genesisStock;
    without.set(rel, plain);
  }
  for (const [rel, plain] of without) writeUnderTempRoot(root, rel, JSON.stringify(plain));
  /** @type {Record<string, {genesisStock?: Record<string, number>}>} */
  const daysOnly = buildPeople().persons;
  const byDays = Object.entries(daysOnly).filter(([, row]) => row.genesisStock);
  assert.ok(byDays.length > 0);
  for (const [id, row] of byDays) {
    for (const [res, qty] of Object.entries(row.genesisStock)) assert.equal(original[id].genesisStock[res], qty);
  }
});
