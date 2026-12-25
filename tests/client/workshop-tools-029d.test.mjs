// 每种场所配的工具都从世界表里逐行取，译名用正式语言包。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as chronicle from '../../client/chronicle.mjs';

const read = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'));
const labels = read('world/i18n/labels.zh.json');
/** @type {Array<[string, {tools?: string[]}]>} */
const facilities = Object.entries(read('world/ontology/dimensions/facility_type.json').rows);

test('每种工坊的固定工具都写出完整中文名，不露代号', () => {
  const equipped = facilities.filter(([, row]) => row.tools?.length);
  assert.ok(equipped.length > 0);
  for (const [kind, { tools }] of equipped) {
    const line = chronicle.formatTools(labels, tools);
    for (const tool of tools) assert.ok(line.includes(labels[tool].label), kind + ' ' + tool);
    assert.doesNotMatch(line, /[a-z_]/i, kind);
  }
});

test('没有固定工具的地方不出话，查不到译名的工具也不露代号', () => {
  assert.equal(chronicle.formatTools(labels, []), '');
  const line = chronicle.formatTools(labels, ['item_not_registered']);
  assert.notEqual(line, '');
  assert.doesNotMatch(line, /[a-z_]/i);
});
