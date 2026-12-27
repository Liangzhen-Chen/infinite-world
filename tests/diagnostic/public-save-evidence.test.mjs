import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startHost, view, act, saveAt, loadAt, exportAt, importAt, unpack } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { observeSaveCase, saveCases } from '../support/save-evidence.mjs';

async function session(t, evidence) {
  const root = testTempRoot('public-save-');
  let host;
  t.after(() => evidence.cleanup(async () => {
    if (host) await host.close();
    evidence.next('remove-root');
    removeTempRoot(root);
  }));
  evidence.next('host');
  host = await startHost({ saveRoot: root });
  evidence.next('create');
  const opening = (await view(host.base)).json?.menu?.find(row => row.act === 'act_choose_origin');
  assert.ok(opening && !opening.blocked, 'a public opening choice is required');
  const place = 0;
  const lodge = opening.cascade?.lodge?.allow?.[place]?.[0];
  assert.ok(Number.isInteger(lodge), 'the chosen place must offer a lodge');
  assert.equal((await act(host.base, opening.act, { species: 0, origin: 0, place, lodge })).json?.result, 'ok');
  return host.base;
}

async function projection(base) {
  const { json } = await view(base);
  assert.equal(json?.result, 'ok');
  assert.ok(json.self && Number.isSafeInteger(json.now?.minute));
  return json.now;
}

async function advance(base, start, minutes) {
  const { json } = await act(base, 'act_wait', {}, { minutes });
  assert.equal(json?.result, 'ok');
  assert.equal(json.advancedMinutes, minutes);
  const now = await projection(base);
  assert.equal(now.minute, start + minutes);
  return now;
}

async function save(base, slot, minute) {
  const { json } = await saveAt(base, slot);
  assert.equal(json?.result, 'ok');
  assert.equal(json.save?.slot, slot);
  assert.equal(json.save.clockMinute, minute);
}

async function load(base, slot, expected) {
  const { json } = await loadAt(base, slot);
  assert.equal(json?.result, 'ok');
  assert.equal(json.save?.slot, slot);
  assert.equal(json.save.clockMinute, expected.minute);
  assert.notEqual(json.save.previous, true, 'load must use the requested slot primary');
  assert.ok(JSON.stringify(await projection(base)) === JSON.stringify(expected), 'load must restore the saved clock projection');
}

async function exported(base, slot, minute) {
  const { status, wireBody, buf } = await exportAt(base, slot);
  assert.equal(status, 200);
  assert.equal(wireBody, 'bytes');
  assert.ok(buf.length > 0, 'public export must be nonempty');
  const { manifest } = unpack(buf);
  assert.equal(manifest.slot, slot);
  assert.equal(manifest.clockMinute, minute);
  return { buf, manifest };
}

test(saveCases.import.name, observeSaveCase('import', async (t, evidence) => {
  const base = await session(t, evidence);
  evidence.next('source-export');
  const initial = await projection(base);
  await save(base, 0, initial.minute);
  const source = await exported(base, 0, initial.minute);

  evidence.next('diverge');
  const divergent = await advance(base, initial.minute, 7);
  evidence.next('import');
  const { json } = await importAt(base, 1, source.buf);
  assert.equal(json?.result, 'ok');
  assert.equal(json.save?.slot, 1);
  assert.equal(json.save.clockMinute, initial.minute);
  assert.equal(json.facts?.written, true);
  assert.equal(json.facts.switched, false, 'normal import writes the slot before an explicit load');
  assert.equal((await projection(base)).minute, divergent.minute);

  evidence.next('load-import');
  await load(base, 1, initial);
  evidence.next('resume');
  const resumed = await advance(base, initial.minute, 10);
  evidence.next('save-resumed');
  await save(base, 2, resumed.minute);
  evidence.next('diverge-again');
  await advance(base, resumed.minute, 3);
  evidence.next('load-resumed');
  await load(base, 2, resumed);
  evidence.next('resume-again');
  await advance(base, resumed.minute, 4);
}));

test(saveCases.bytes.name, observeSaveCase('bytes', async (t, evidence) => {
  const base = await session(t, evidence);
  const target = 0;
  const source = 1;
  evidence.next('source-export');
  const initial = await projection(base);
  await save(base, source, initial.minute);
  await save(base, target, initial.minute);
  const before = await exported(base, target, initial.minute);

  evidence.next('diverge');
  const divergent = await advance(base, initial.minute, 7);
  evidence.next('replace-target');
  await save(base, target, divergent.minute);
  const replaced = await exported(base, target, divergent.minute);
  assert.ok(!before.buf.equals(replaced.buf), 'the target slot must contain a different package before the rewrite');

  evidence.next('restore-source');
  await load(base, source, initial);
  evidence.next('rewrite-target');
  await save(base, target, initial.minute);
  const after = await exported(base, target, initial.minute);

  evidence.next('compare');
  const { format, engineVersion, engineRulesDigest, dataPacksDigest, day0, seed } = before.manifest;
  assert.ok([format, engineVersion, engineRulesDigest, dataPacksDigest, day0].every(value =>
    typeof value === 'string' && value.length > 0) && Number.isSafeInteger(seed), 'original package identity must be defined');
  assert.ok(['format', 'engineVersion', 'engineRulesDigest', 'dataPacksDigest', 'day0', 'seed'].every(
    field => before.manifest[field] === after.manifest[field]), 'public exports must use the same package identity');
  const sameLength = before.buf.length === after.buf.length;
  const sharedLength = Math.min(before.buf.length, after.buf.length);
  let differences = 0;
  for (let i = 0; i < sharedLength; i++) {
    if (before.buf[i] !== after.buf[i]) differences++;
  }
  evidence.difference(sameLength, differences);
  assert.ok(sameLength && differences === 0, 'complete same-slot public packages must be byte-identical');
}));
