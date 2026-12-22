import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import { chromium } from 'playwright-core';
import originalLabels from '../../world/i18n/labels.zh.json' with { type: 'json' };
import routeDoc from '../../world/display/client-route.json' with { type: 'json' };
import { mountClient } from '../../tools/host/transport/client-route.mjs';
import { formatChronicle } from '../../client/chronicle.mjs';
import { MemoryBook } from '../../client/memory-book.mjs';

const labels = Object.freeze({
  person_lan: Object.freeze({ label: '阿澜' }),
  person_yao: '小遥',
  person_mo: '莫大姐',
  role_loom: '会修织机',
  place_ink: '照墨渡',
  place_pearl: '藏露坡',
  item_echo: '回音栗',
  item_lamp: '引星灯',
  recipe_frost: '霜炙法',
  action_plant: '下种',
  reason_fog: '雾挡住了去路',
  weather_mist: '薄雾',
  unit_basket: '篮',
  coin_test: '雁纹钱',
});

/** @param {string} text */
function readable(text) {
  assert.match(text, /\p{Script=Han}/u);
  assert.doesNotMatch(text, /[a-z][a-z0-9]*_[a-z0-9_]+|\b(?:undefined|null|NaN|Infinity)\b|\{[a-z]+\}/i);
}

const details = {
  actor: 'person_lan', counterparty: 'person_yao', item: 'item_echo', wanted: 'item_lamp',
  place: 'place_ink', action: 'action_plant', recipe: 'recipe_frost', reason: 'reason_fog', weather: 'weather_mist',
};

const sentences = {
  move: '阿澜走到了照墨渡。',
  moveBlocked: '阿澜没能继续往前走。缘由是：雾挡住了去路。',
  interrupted: '阿澜停了下来，没能继续下种。缘由是：雾挡住了去路。',
  gather: '阿澜采到了回音栗。',
  farm: '阿澜在照墨渡干了农活，做的是下种。',
  chopWood: '阿澜打柴时得到了回音栗。',
  craft: '阿澜做出了回音栗。',
  process: '阿澜按“霜炙法”这道工序做出了回音栗。',
  eat: '阿澜吃了回音栗。',
  drink: '阿澜喝了回音栗。',
  hunger: '阿澜感到饿了。',
  thirst: '阿澜感到渴了。',
  warm: '阿澜取了暖。',
  rest: '阿澜歇息了一会儿。',
  sleep: '阿澜睡下了。',
  faint: '阿澜晕过去了。',
  reshape: '阿澜重新塑成了身体。',
  offer: '阿澜摆了摊，想用回音栗换引星灯。',
  trade: '阿澜和小遥成交了，用回音栗换到了引星灯。',
  negotiate: '阿澜向小遥提出用回音栗换引星灯。',
  cancelOffer: '阿澜撤下了用回音栗交换东西的单子。',
  postAgreement: '阿澜发起了一项约定，请人交付回音栗。',
  acceptAgreement: '阿澜接下了小遥发起的约定，答应交付回音栗。',
  fulfillAgreement: '阿澜照约交付了回音栗。',
  breachAgreement: '阿澜没能照约交付回音栗，已经违约。',
  cancelAgreement: '阿澜撤回了交付回音栗的约定。',
  wear: '回音栗磨损了。',
  caravanArrive: '有一支商队到了照墨渡。',
  caravanDepart: '有一支商队离开了照墨渡。',
  daylight: '天亮了。',
  nightfall: '天黑了。',
  weather: '照墨渡的天气变成了薄雾。',
};

test('正式词条覆盖全部事件类型，实体从外部只读词典带入', () => {
  for (const [type, expected] of Object.entries(sentences)) {
    const result = formatChronicle(Object.freeze({ type, ...details }), labels);
    readable(result.text);
    assert.equal(result.text, expected, type);
    assert.deepEqual(result.warnings, [], type);
    const partial = formatChronicle({ type }, labels);
    readable(partial.text);
    assert.ok(partial.text.endsWith('。'), type);
    if (type !== 'daylight' && type !== 'nightfall') {
      assert.ok(partial.warnings.length > 0, type);
      assert.ok(partial.warnings.every(warning => warning.code === 'missing-field'), type);
    }
  }
  const dictionary = { ...originalLabels, ...labels };
  const farm = formatChronicle({ type: 'farm', ...details, action: 'act_obligation_fulfill' }, dictionary);
  assert.match(farm.text, /履约/);
  assert.deepEqual(farm.warnings, []);
  const future = formatChronicle({ type: 'craft', ...details, item: 'item_starloom' }, {
    ...dictionary, item_starloom: { label: '星络纺锤' },
  });
  assert.equal(future.text, '阿澜做出了星络纺锤。');
  const trade = formatChronicle({
    type: 'trade', ...details, location: 'place_ink',
    itemQuantity: { qty: 3, unit: 'unit_basket' },
    wantedQuantity: { qty: '9007199254740993', unit: 'unit_piece' },
  }, { ...labels, unit_piece: '盏' });
  assert.deepEqual(trade.warnings, []);
  assert.equal(trade.text, '阿澜和小遥成交了，用3篮回音栗换到了9007199254740993盏引星灯。这件事发生在照墨渡。');
});

test('未知类型、缺字段、非字符串和脏标签留下结构化告警', () => {
  const unknown = formatChronicle({ type: 'event_future', actor: 'person_lan' }, labels);
  assert.equal(unknown.text, '发生了一件事，细节没有记下。');
  assert.deepEqual(unknown.warnings, [{ code: 'unknown-event', type: 'event_future' }]);
  assert.equal(formatChronicle(undefined, labels).text, unknown.text);
  assert.deepEqual(formatChronicle({ type: 'toString' }, labels).warnings[0].code, 'unknown-event');

  const malformed = formatChronicle({ type: 'moveBlocked', actor: Number.NaN, reason: 'why_new' }, {
    ...labels, why_new: { label: '道路受阻 why_new' },
  });
  readable(malformed.text);
  assert.deepEqual(malformed.warnings, [
    { code: 'invalid-field', type: 'moveBlocked', field: 'actor' },
    { code: 'missing-label', type: 'moveBlocked', field: 'reason', label: 'why_new' },
  ]);
  const labelLookup = { labelOf: code => ({ text: code, translated: false }) };
  const unresolved = formatChronicle({ type: 'move', ...details }, labelLookup);
  assert.equal(unresolved.text, '有人走到了另一处地方。');
  assert.equal(unresolved.warnings.length, 2);
  const badQuantity = formatChronicle({
    type: 'trade', ...details, itemQuantity: { qty: Infinity, unit: 'unit_basket' },
  }, labels);
  assert.equal(badQuantity.text, sentences.trade);
  assert.deepEqual(badQuantity.warnings, [{ code: 'invalid-field', type: 'trade', field: 'itemQuantity.qty' }]);
});

/** @param {number} day @param {number} minute @param {number} sequence @param {number} [minuteOfDay] */
const at = (day, minute, sequence, minuteOfDay) => ({ day, minute, sequence, minuteOfDay });
const morning = at(1, 130, 1, 10);
const noon = at(1, 190, 2, 70);
const evening = at(2, 253, 3);
const following = at(3, 366, 4);
const quote = { kind: 'price', source: 'firsthand', item: 'item_echo', quantity: 1, unit: 'unit_basket', currency: 'coin_test' };
const terms = {
  id: 'agreement_1', issuer: 'person_lan', counterparty: 'person_yao', place: 'place_ink',
  deliver: { resource: 'item_echo', qty: 4, unit: 'unit_basket' },
  reward: { resource: 'coin_test', qty: 6, locked: true }, deadlineMinute: 400, status: 'active',
};

const early = [
  { id: 'visit-ink', kind: 'visit', source: 'firsthand', at: morning, place: 'place_ink' },
  { id: 'old-price', ...quote, at: morning, place: 'place_ink', amount: 8 },
  { id: 'meeting-yao', kind: 'encounter', source: 'firsthand', at: noon, place: 'place_ink', person: 'person_yao',
    identity: 'role_loom', interaction: { type: 'trade', ...details } },
  { id: 'walk', kind: 'event', source: 'self', at: morning, event: { type: 'move', ...details } },
  { id: 'trade', kind: 'event', source: 'self', at: noon, event: { type: 'trade', ...details } },
  { id: 'active', kind: 'agreement', at: noon, agreement: terms },
];
const late = [
  { id: 'visit-pearl', kind: 'visit', source: 'firsthand', at: evening, place: 'place_pearl' },
  { id: 'other-price', ...quote, at: evening, place: 'place_pearl', amount: '9007199254740993' },
  { id: 'meeting-mo', kind: 'encounter', source: 'firsthand', at: evening, place: 'place_pearl', person: 'person_mo' },
  { id: 'meeting-yao-again', kind: 'encounter', source: 'firsthand', at: following, place: 'place_pearl', person: 'person_yao' },
  { id: 'work', kind: 'event', source: 'self', at: evening, event: { type: 'craft', ...details } },
  { id: 'weather', kind: 'event', source: 'firsthand', at: following, event: { type: 'weather', ...details, place: 'place_pearl' } },
];

test('乱序追加与重传不改写远处物价，近期事件按天筛选，多人多地的事实各有原时刻', () => {
  const book = new MemoryBook('person_lan');
  assert.deepEqual(book.append({ observerId: 'person_lan', records: late }, labels), { added: late.length, warnings: [] });
  assert.deepEqual(book.append({ observerId: 'person_lan', records: early }, labels), { added: early.length, warnings: [] });
  assert.deepEqual(book.append({ observerId: 'person_lan', records: early }, {
    ...labels, place_ink: '新渡口', item_echo: '新果名',
  }), { added: 0, warnings: [] });

  const view = book.view({ nowMinute: 366 });
  assert.deepEqual(view.recent.map(group => [group.day, group.events.map(row => row.id)]), [
    [3, ['weather']], [2, ['work']], [1, ['trade', 'walk']],
  ]);
  assert.deepEqual(book.view({ filter: 'trade' }).recent.flatMap(group => group.events.map(row => row.id)), ['trade']);
  assert.deepEqual(book.view({ filter: 'work' }).recent.map(group => group.day), [2]);
  assert.deepEqual(book.view({ filter: 'sights' }).recent.map(group => group.day), [3, 1]);
  assert.deepEqual(view.people.map(row => row.subject), ['person_yao', 'person_mo']);
  assert.match(view.people[0].text, /第3天.*藏露坡.*小遥/);
  assert.equal(view.people[0].lastIdentity.identity, '会修织机');
  assert.equal(view.people[0].lastInteraction.at.minute, noon.minute);
  assert.equal(view.people[0].lastInteraction.interaction, sentences.trade);
  assert.deepEqual(view.places.map(row => row.subject), ['place_pearl', 'place_ink']);
  assert.match(view.prices[0].text, /第2天在藏露坡亲眼.*9007199254740993 雁纹钱/);
  assert.match(view.prices[1].text, /第1天，日内第10分钟在照墨渡亲眼.*1 篮.*8 雁纹钱/);
  assert.equal(view.agreements[0].minutesLeft, 34);
  assert.match(view.agreements[0].text, /小遥答应向阿澜交付回音栗，数量为4 篮.*托管了雁纹钱作报酬，数量为6/);
  assert.deepEqual(book.append({ observerId: 'person_yao', records: late }, labels), {
    added: 0, warnings: [{ code: 'wrong-observer' }],
  });
  const invalid = book.append({ observerId: 'person_lan', records: [
    { ...quote, id: 'remote-price', source: 'world', at: following, place: 'place_ink', amount: 99 },
    { id: 'remote-trade', kind: 'event', source: 'world', at: following, event: { type: 'trade', ...details, actor: 'person_mo' } },
    { ...quote, id: 'no-time', at: at(3, Number.NaN, 4), place: 'place_ink', amount: 99 },
    { id: 'not-my-contract', kind: 'agreement', at: following, agreement: { ...terms, issuer: 'person_mo' } },
    { id: 'bad-status', kind: 'agreement', at: following, agreement: { ...terms, status: 'open' } },
  ] }, labels);
  assert.equal(invalid.added, 0);
  assert.deepEqual(invalid.warnings.map(warning => warning.code), [
    'not-firsthand', 'unobserved-event', 'invalid-fact', 'not-party', 'inconsistent-agreement',
  ]);
  assert.deepEqual(book.view({ nowMinute: 366 }), view);
  book.append({ observerId: 'person_lan', records: [
    { id: 'heard-trade', kind: 'event', source: 'heard', at: following, event: { type: 'trade', ...details } },
  ] }, labels);
  assert.equal(book.view({ filter: 'trade' }).recent[0].events[0].text, '当时听说：' + sentences.trade);
});

test('约定依上游状态和同一分钟的顺序归组，读档恢复历史和去重', () => {
  const book = new MemoryBook('person_lan');
  book.append({ observerId: 'person_lan', records: [
    { id: 'fulfilled', kind: 'agreement', at: at(3, 366, 5), agreement: { ...terms, status: 'fulfilled' } },
    { id: 'breached', kind: 'agreement', at: following, agreement: { ...terms, id: 'agreement_2', status: 'breached' } },
    { id: 'cancelled', kind: 'agreement', at: evening, agreement: { ...terms, id: 'agreement_3', status: 'cancelled' } },
    { id: 'open', kind: 'agreement', at: following, agreement: {
      ...terms, id: 'agreement_4', counterparty: null, status: 'open', expiresAtMinute: 412, deadlineMinute: null,
    } },
    { id: 'still-active', kind: 'agreement', at: at(3, 366, 4), agreement: terms },
    { id: 'undated', kind: 'agreement', at: following, agreement: {
      ...terms, id: 'agreement_5', status: 'active', deadlineMinute: null, reward: { locked: false },
    } },
    ...early, ...late,
  ] }, labels);
  const { agreements } = book.view({ nowMinute: 420 });
  assert.deepEqual(agreements.map(row => [row.subject, row.status, row.minutesLeft]), [
    ['agreement_1', 'fulfilled', null], ['agreement_2', 'closed', null], ['agreement_4', 'ongoing', 0],
    ['agreement_5', 'ongoing', null], ['agreement_3', 'closed', null],
  ]);
  assert.match(agreements[2].text, /还没人接约/);
  assert.match(agreements[3].text, /没有托管/);

  const json = book.serialize();
  const restored = MemoryBook.deserialize(json);
  assert.equal(restored.serialize(), json);
  assert.deepEqual(restored.view({ filter: 'trade', nowMinute: 420 }), book.view({ filter: 'trade', nowMinute: 420 }));
  assert.deepEqual(restored.append({ observerId: 'person_lan', records: early }, {}), { added: 0, warnings: [] });
  assert.equal(restored.serialize(), json);
  assert.throws(() => MemoryBook.deserialize('{"version":2}'), /E-MEMORY-SAVE/);
  const tampered = JSON.parse(json);
  tampered.entries[0].text = 'item_leaked';
  assert.throws(() => MemoryBook.deserialize(JSON.stringify(tampered)), /E-MEMORY-SAVE/);
  const revisit = { id: 'new-price', ...quote, at: following, place: 'place_ink', amount: 0 };
  assert.equal(restored.append({ observerId: 'person_lan', records: [revisit] }, labels).added, 1);
  assert.match(restored.view().prices[0].text, /要价：0 雁纹钱/);
  assert.equal(restored.view().prices.at(-1).text, book.view().prices.at(-1).text);
});

test('真实浏览器从客户端静态路由加载，记录按文本渲染且筛选可交互', async t => {
  const app = express();
  app.get('/', (_request, response) => response.type('html').send(
    '<!doctype html><meta charset="utf-8"><main id="book"></main><aside>旁边的内容</aside>',
  ));
  mountClient(app, routeDoc, path => {
    try { return readFileSync(new URL('../../' + path, import.meta.url)); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + address.port);
  await page.evaluate(async ({ labels, early, late }) => {
    const url = '/client/memory-book.mjs';
    const { MemoryBook, renderMemoryBook } = await import(url);
    const book = new MemoryBook('person_lan');
    book.append({ observerId: 'person_lan', records: [...early, ...late] }, {
      ...labels, person_mo: '<b>莫大姐</b>',
    });
    renderMemoryBook(document.getElementById('book'), MemoryBook.deserialize(book.serialize()), { nowMinute: 366 });
  }, { labels, early, late });

  const root = page.locator('#book');
  const feed = root.locator('section').first();
  assert.equal(await feed.locator('li').count(), 4);
  const choices = feed.getByRole('combobox', { name: '筛选近期见闻' });
  assert.deepEqual(await choices.locator('option').allTextContents(), ['全部', '交易与约定', '劳作与身体', '见闻']);
  await choices.selectOption('trade');
  assert.deepEqual(await feed.locator('li').allTextContents(), [sentences.trade]);
  await choices.selectOption('sights');
  assert.deepEqual(await feed.locator('h4').allTextContents(), ['第3天', '第1天']);
  assert.equal(await root.locator('b').count(), 0);
  assert.match(await root.textContent(), /<b>莫大姐<\/b>/);
  assert.match(await root.textContent(), /上次记下的互动在第1天.*成交/);
  assert.match(await root.textContent(), /亲眼见到回音栗的报价.*8 雁纹钱/);
  assert.match(await root.textContent(), /还剩34分钟/);
  assert.equal(await page.locator('aside').textContent(), '旁边的内容');
  readable(await root.textContent());
});
