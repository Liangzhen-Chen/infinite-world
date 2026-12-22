import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { buildPeople, GENERATED } from '../../../tools/convert-people.mjs';

test('013B real author inventory and evidence survive repeat conversion', () => {
  const first = buildPeople();
  const second = buildPeople();
  assert.deepEqual(second, first);
  const authored = ['baseline', 'residents'].flatMap((name) => JSON.parse(fs.readFileSync(new URL(`../../../world/people/${name}.json`, import.meta.url), 'utf8')));
  for (const row of authored.filter((r) => r.genesisStock !== undefined)) {
    const person = first.persons[row.id];
    assert.ok('genesisStock' in person && person.genesisStock !== null && typeof person.genesisStock === 'object');
    assert.ok('basis' in person && typeof person.basis === 'string');
    for (const [good, qty] of Object.entries(row.genesisStock)) assert.equal(person.genesisStock[good], qty);
    assert.ok(person.basis.startsWith(GENERATED));
    assert.ok(person.basis.endsWith(row.basis));
  }
  const rows = JSON.parse(fs.readFileSync(new URL('../../../world/ontology/dimensions/person.json', import.meta.url), 'utf8')).rows;
  for (const [id, person] of Object.entries(first.persons)) assert.deepEqual(rows[id], person);
});

test('013B explicit zero salt cannot be silently replaced by computed supply', (t) => {
  const original = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (path, options) => {
    const content = original(path, options);
    if (!String(path).replaceAll('\\', '/').endsWith('/world/people/residents.json')) return content;
    const rows = JSON.parse(String(content));
    const salt = rows.find((r) => Object.hasOwn(r.genesisSupplyDays ?? {}, 'res_salt'));
    salt.genesisStock = { ...salt.genesisStock, res_salt: 0 };
    return JSON.stringify(rows);
  });
  syncBuiltinESMExports();
  try { assert.throws(() => buildPeople(), /explicit genesisStock overlaps genesisSupplyDays for res_salt/); }
  finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
});
