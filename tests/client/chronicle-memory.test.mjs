import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import { chromium } from 'playwright-core';
import originalLabels from '../../world/i18n/labels.zh.json' with { type: 'json' };
import routeDoc from '../../world/display/client-route.json' with { type: 'json' };
import { mountClient } from '../../tools/host/transport/client-route.mjs';
import { assertDay, clockOf, formatChronicle, formatGameClock, formatGameDay, formatGameDuration, formatGameTime } from '../../client/chronicle.mjs';
import { projectMemoryBook } from '../../client/memory-book.mjs';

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

const alternateLabels = Object.freeze({
  person_su: '苏川', person_zhu: '竹姑', person_lin: '林嫂',
  place_reed: '芦星滩', place_hill: '听潮岭', item_berry: '清露果',
  item_cup: '映月盏', recipe_smoke: '松烟法', action_weed: '除草',
  reason_mud: '湿泥堵住了路', weather_hail: '冰雹',
  unit_box: '盒', coin_new: '柳叶钱',
});
const alternateDetails = {
  actor: 'person_su', counterparty: 'person_zhu', item: 'item_berry', wanted: 'item_cup',
  place: 'place_reed', action: 'action_weed', recipe: 'recipe_smoke', reason: 'reason_mud', weather: 'weather_hail',
};
const alternates = [
  ['阿澜', '苏川'], ['小遥', '竹姑'], ['照墨渡', '芦星滩'], ['回音栗', '清露果'],
  ['引星灯', '映月盏'], ['下种', '除草'], ['霜炙法', '松烟法'], ['雾挡住了去路', '湿泥堵住了路'], ['薄雾', '冰雹'],
];

test('两套互斥的虚构人地物覆盖全部事件，句式若写死任一套名字便失败', () => {
  for (const [type, expected] of Object.entries(sentences)) {
    for (const [fact, words, text] of /** @type {const} */ ([
      [details, labels, expected],
      [alternateDetails, alternateLabels, alternates.reduce((text, [a, b]) => text.replaceAll(a, b), expected)],
    ])) {
      const result = formatChronicle(Object.freeze({ type, ...fact }), words);
      readable(result.text);
      assert.equal(result.text, text, type);
      assert.deepEqual(result.warnings, [], type);
    }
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
});

test('逐字段降级保留已知人物、地点和物品，结构化告警不进入正文', () => {
  const unknown = formatChronicle({ type: 'event_future', actor: 'person_lan' }, labels);
  assert.equal(unknown.text, '发生了一件事，细节没有记下。');
  assert.deepEqual(unknown.warnings, [{ code: 'unknown-event', type: 'event_future' }]);
  assert.equal(formatChronicle(undefined, labels).text, unknown.text);
  assert.equal(formatChronicle({ type: 'toString' }, labels).warnings[0].code, 'unknown-event');

  const self = formatChronicle({ type: 'gather', actor: 'person_su', item: 'item_unknown' }, { ...alternateLabels, person_su: '我' });
  assert.equal(self.text, '我采到了名字不明的东西。');
  assert.deepEqual(self.warnings, [{ code: 'missing-label', type: 'gather', field: 'item', label: 'item_unknown' }]);
  const move = formatChronicle({ type: 'move', place: 'place_reed' }, alternateLabels);
  assert.equal(move.text, '一位称呼不明的人走到了芦星滩。');
  assert.deepEqual(move.warnings, [{ code: 'missing-field', type: 'move', field: 'actor' }]);
  const trade = formatChronicle({ type: 'trade', ...alternateDetails, counterparty: null }, alternateLabels);
  assert.equal(trade.text, '苏川和一位称呼不明的人成交了，用清露果换到了映月盏。');
  assert.deepEqual(trade.warnings, [{ code: 'missing-field', type: 'trade', field: 'counterparty' }]);

  const malformed = formatChronicle({ type: 'moveBlocked', actor: Number.NaN, reason: 'why_new' }, {
    ...labels, why_new: { label: '道路受阻 why_new' },
  });
  assert.deepEqual(malformed.warnings, [
    { code: 'invalid-field', type: 'moveBlocked', field: 'actor' },
    { code: 'missing-label', type: 'moveBlocked', field: 'reason', label: 'why_new' },
  ]);
  const labelLookup = { labelOf: code => ({ text: code, translated: false }) };
  assert.equal(formatChronicle({ type: 'move', ...details }, labelLookup).warnings.length, 2);
  for (const result of [unknown, self, move, trade, malformed]) readable(result.text);
});

test('移动同一地点只写一次，事件数量保留单位和精确数值', () => {
  assert.equal(formatChronicle({ type: 'move', ...details, location: 'place_ink' }, labels).text, sentences.move);
  assert.equal(formatChronicle({ type: 'move', ...details, location: 'place_pearl' }, labels).text,
    '阿澜走到了照墨渡。这件事发生在藏露坡。');
  const trade = formatChronicle({
    type: 'trade', ...details, location: 'place_ink',
    itemQuantity: { qty: 3, unit: 'unit_basket' },
    wantedQuantity: { qty: '9007199254740993', unit: 'unit_piece' },
  }, { ...labels, unit_piece: '盏' });
  assert.deepEqual(trade.warnings, []);
  assert.equal(trade.text, '阿澜和小遥成交了，用3篮回音栗换到了9007199254740993盏引星灯。这件事发生在照墨渡。');
  const badQuantity = formatChronicle({
    type: 'trade', ...details, itemQuantity: { qty: Infinity, unit: 'unit_basket' },
  }, labels);
  assert.equal(badQuantity.text, sentences.trade);
  assert.deepEqual(badQuantity.warnings, [{ code: 'invalid-field', type: 'trade', field: 'itemQuantity.qty' }]);
});

test('HUD 零基日期、钟点边界与白话时长', () => {
  assert.equal(formatGameDay(0), '第1天');
  assert.equal(formatGameClock(0), '00:00');
  assert.equal(formatGameClock(59), '00:59');
  assert.equal(formatGameClock(60), '01:00');
  assert.equal(formatGameTime({ day: 0, minuteOfDay: 725 }), '第1天 · 12:05');
  assert.equal(formatGameTime({ day: 0, minuteOfDay: 1439 }), '第1天 · 23:59');
  assert.equal(formatGameTime({ day: 1, minuteOfDay: 0 }), '第2天 · 00:00');
  assert.equal(formatGameDuration(0), '0分钟');
  assert.equal(formatGameDuration(5), '5分钟');
  assert.equal(formatGameDuration(125), '2小时5分钟');
  assert.equal(formatGameDuration(1500), '1天1小时');
  assert.equal(formatGameDuration(1501), '1天1小时1分钟');
  assert.equal(formatGameDuration(4320), '3天');
  assert.throws(() => formatGameDay(Number.MAX_SAFE_INTEGER), /E-CHRONICLE-DAY/);
  assert.throws(() => formatGameClock(-1), /E-CHRONICLE-CLOCK/);
  assert.throws(() => formatGameDuration(Number.NaN), /E-CHRONICLE-DURATION/);
});

test('历法只由单位表推出，缺项、为零、除不尽和日长不符都报错', () => {
  const units = (/** @type {unknown} */ minute, /** @type {unknown} */ hour, /** @type {unknown} */ day) =>
    [{ id: 'minute', si: minute }, { id: 'hour', si: hour }, { id: 'day', si: day }];
  const other = clockOf(units(60, 6000, 60000));
  assert.deepEqual(other, { minutesPerHour: 100, hoursPerDay: 10 });
  assert.equal(formatGameClock(250, other), '02:50');
  assert.equal(formatGameDuration(1100, undefined, other), '1天1小时');
  for (const rows of [[], units(0, 3600, 86400), units(60, null, 86400), units(60, 3630, 86400), units(60, 3600, 90001)]) {
    assert.throws(() => clockOf(rows), /E-CHRONICLE-CLOCK/);
  }
  assert.throws(() => formatGameClock(1, null), /E-CHRONICLE-CLOCK/);
  assert.throws(() => formatGameDuration(1, undefined, { minutesPerHour: 0, hoursPerDay: 24 }), /E-CHRONICLE-DURATION/);
  assertDay(1440);
  for (const day of [1439, 0, null, undefined]) assert.throws(() => assertDay(day), /E-CHRONICLE-CLOCK/);
});

/** @param {number} day @param {number} minute @param {number} sequence @param {number} minuteOfDay */
const at = (day, minute, sequence, minuteOfDay) => ({ day, minute, sequence, minuteOfDay });
const morning = at(0, 10, 1, 10);
const noon = at(0, 725, 2, 725);
const evening = at(1, 1440, 3, 0);
const following = at(2, 2889, 4, 9);
const quote = { kind: 'price', source: 'firsthand', item: 'item_echo', quantity: 1, unit: 'unit_basket', currency: 'coin_test' };
const terms = {
  id: 'agreement_1', issuer: 'person_lan', counterparty: 'person_yao', place: 'place_ink',
  deliver: { resource: 'item_echo', qty: 4, unit: 'unit_basket' },
  reward: { resource: 'coin_test', qty: 6, locked: true }, status: 'active', expiresIn: 34,
};

const early = [
  { id: 'visit-ink', kind: 'visit', source: 'firsthand', at: morning, place: 'place_ink' },
  { id: 'old-price', ...quote, at: morning, place: 'place_ink', amount: 8 },
  { id: 'meeting-yao', kind: 'encounter', source: 'firsthand', at: noon, place: 'place_ink', person: 'person_yao',
    identity: 'role_loom', interaction: { type: 'trade', ...details } },
  { id: 'walk', kind: 'event', source: 'self', at: morning, event: { type: 'move', ...details } },
  { id: 'trade', kind: 'event', source: 'self', at: noon, event: { type: 'trade', ...details } },
  { id: 'active', kind: 'agreement', source: 'self', at: noon, agreement: terms },
];
const late = [
  { id: 'visit-pearl', kind: 'visit', source: 'firsthand', at: evening, place: 'place_pearl' },
  { id: 'other-price', ...quote, at: evening, place: 'place_pearl', amount: '9007199254740993' },
  { id: 'meeting-mo', kind: 'encounter', source: 'firsthand', at: evening, place: 'place_pearl', person: 'person_mo' },
  { id: 'meeting-yao-again', kind: 'encounter', source: 'firsthand', at: following, place: 'place_pearl', person: 'person_yao' },
  { id: 'work', kind: 'event', source: 'self', at: evening, event: { type: 'craft', ...details } },
  { id: 'weather', kind: 'event', source: 'firsthand', at: following, event: { type: 'weather', ...details, place: 'place_pearl' } },
];

/** @param {readonly import('../../client/memory-book.mjs').Fact[]} records */
const project = records => projectMemoryBook('person_lan', { observerId: 'person_lan', records });

test('乱序、同键重传和冲突均按事实键处理，重新读取引擎原始投影不留客户端状态', () => {
  const records = [...late, ...early];
  const batch = { observerId: 'person_lan', records };
  const bytes = JSON.stringify(batch);
  const view = project([...records, ...early, ...late].reverse());
  assert.deepEqual(view, projectMemoryBook('person_lan', JSON.parse(bytes)));
  assert.equal(JSON.stringify(batch), bytes);
  assert.deepEqual(view.recent.map(group => [group.day, group.events.map(row => row.id)]), [
    [2, ['weather']], [1, ['work']], [0, ['trade', 'walk']],
  ]);
  assert.deepEqual(view.people.map(row => row.lastSeen.person), ['person_yao', 'person_mo']);
  assert.equal(view.people[0].lastSeen.place, 'place_pearl');
  assert.equal(view.people[0].lastIdentity.identity, 'role_loom');
  assert.equal(view.people[0].lastInteraction.at.minute, noon.minute);
  assert.equal(view.people[0].lastInteraction.interaction.type, 'trade');
  assert.deepEqual(view.places.map(row => row.place), ['place_pearl', 'place_ink']);
  assert.deepEqual(view.prices.map(row => [row.at, row.place, row.amount]), [
    [evening, 'place_pearl', '9007199254740993'], [morning, 'place_ink', 8],
  ]);
  const next = { id: 'new-price', ...quote, at: following, place: 'place_ink', amount: 0 };
  assert.deepEqual(project([...records, next]).prices.map(row => row.amount), [0, '9007199254740993', 8]);
  assert.throws(() => project([...records, { ...next, id: 'old-price', amount: 99 }]), { code: 'CONFLICT', field: 'id', id: 'old-price' });
  assert.throws(() => project([...records, {
    id: 'trade', kind: 'event', source: 'heard', at: noon, event: { type: 'trade', ...details },
  }]), { code: 'CONFLICT', id: 'trade' });
  const parallelFact = { id: 'another-purchase', kind: 'event', source: 'self', at: noon, event: { type: 'trade', ...details } };
  assert.equal(project([...records, parallelFact]).recent.at(-1).events.length, 3);
  assert.deepEqual(project([]).recent, []);
});

test('异观察者、自见、全局远方事实与缺失契约字段显式拒收', () => {
  assert.throws(() => projectMemoryBook('person_lan', { observerId: 'person_su', records: late }), { code: 'OBSERVER' });
  const otherBatch = {
    observerId: 'person_su',
    records: [{ id: 'walk', kind: 'event', source: 'self', at: morning, event: { type: 'move', ...alternateDetails } }],
  };
  assert.equal(projectMemoryBook('person_su', otherBatch).recent[0].events[0].event.actor, 'person_su');
  assert.equal(project(early).recent[0].events.at(-1).event.actor, 'person_lan');
  assert.throws(() => project([{
    id: 'myself', kind: 'encounter', source: 'firsthand', at: morning, place: 'place_ink', person: 'person_lan',
  }]), { code: 'SELF-ENCOUNTER', field: 'person', id: 'myself' });

  const event = { id: 'remote-trade', kind: 'event', source: 'world', at: following, event: { type: 'trade', ...details } };
  const price = { ...quote, id: 'remote-price', source: 'world', at: following, place: 'place_ink', amount: 99 };
  assert.throws(() => project([event]), { code: 'FIELD', field: 'source', id: 'remote-trade' });
  assert.throws(() => project([price]), { code: 'FIELD', field: 'source', id: 'remote-price' });
  assert.throws(() => project([{ ...event, source: undefined }]), { code: 'FIELD', field: 'source' });
  assert.throws(() => project([{ ...event, source: 'heard', id: undefined }]), { code: 'FIELD', field: 'id' });
  assert.throws(() => project([{ ...event, source: 'heard', at: { ...following, minuteOfDay: undefined } }]), { code: 'FIELD', field: 'at.minuteOfDay' });
  assert.throws(() => project([{ ...price, source: 'firsthand', at: { ...following, minute: NaN } }]), { code: 'FIELD', field: 'at.minute' });
  assert.throws(() => project([{ ...price, source: 'firsthand', currency: undefined }]), { code: 'FIELD', field: 'currency' });
  assert.throws(() => project([{ ...event, source: 'heard', event: {} }]), { code: 'FIELD', field: 'event.type' });
  assert.throws(() => projectMemoryBook('person_lan', { observerId: 'person_lan', records: undefined }), { code: 'FIELD', field: 'records' });
});

const agreementUpdates = [
  { id: 'fulfilled', kind: 'agreement', source: 'self', at: at(2, 2889, 5, 9), agreement: { ...terms, status: 'fulfilled', expiresIn: null } },
  { id: 'breached', kind: 'agreement', source: 'self', at: following, agreement: { ...terms, id: 'agreement_2', status: 'breached', expiresIn: null } },
  { id: 'cancelled', kind: 'agreement', source: 'self', at: evening, agreement: { ...terms, id: 'agreement_3', status: 'cancelled', expiresIn: null } },
  { id: 'open', kind: 'agreement', source: 'self', at: following, agreement: {
    ...terms, id: 'agreement_4', counterparty: null, status: 'open', expiresIn: 0, reward: { locked: false },
  } },
  { id: 'still-active', kind: 'agreement', source: 'self', at: following, agreement: terms },
  { id: 'expired', kind: 'agreement', source: 'self', at: following, agreement: {
    ...terms, id: 'agreement_5', status: 'expired', expiresIn: null, reward: { locked: false },
  } },
  { id: 'long-countdown', kind: 'agreement', source: 'self', at: following, agreement: {
    ...terms, id: 'agreement_6', expiresIn: 4320, deadlineMinute: 0,
  } },
];

test('同分钟按引擎次序投影约定，状态与 expiresIn 缺失、非法和值为零均独立检验', () => {
  const view = project([...agreementUpdates, ...early, ...late]);
  assert.deepEqual(view.agreements.map(({ agreement: a }) => [a.id, a.status, a.expiresIn]), [
    ['agreement_1', 'fulfilled', null], ['agreement_2', 'breached', null], ['agreement_5', 'expired', null],
    ['agreement_6', 'active', 4320], ['agreement_4', 'open', 0], ['agreement_3', 'cancelled', null],
  ]);
  assert.equal(Object.hasOwn(view.agreements[3].agreement, 'deadlineMinute'), false);
  for (const status of [undefined, 'unknown', 'constructor']) {
    assert.throws(() => project([{ ...agreementUpdates[0], agreement: { ...terms, status } }]), { code: 'FIELD', field: 'agreement.status' });
  }
  for (const expiresIn of [undefined, null, -1, '35', NaN]) {
    assert.throws(() => project([{ ...agreementUpdates[0], agreement: { ...terms, expiresIn } }]), { code: 'FIELD', field: 'agreement.expiresIn' });
  }
  assert.throws(() => project([{ ...agreementUpdates[0], agreement: { ...terms, status: 'open' } }]), { code: 'FIELD', field: 'agreement.counterparty' });
  assert.throws(() => project([{ ...agreementUpdates[0], agreement: { ...terms, reward: {} } }]), { code: 'FIELD', field: 'agreement.reward.locked' });
});

test('真实静态路由与浏览器渲染、筛选、同一投影更换词典、听闻和到期白话', async t => {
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
  const records = [
    ...early, ...late, ...agreementUpdates,
    { id: 'told-trade', kind: 'event', source: 'heard', at: following, event: { type: 'trade', ...details } },
  ];
  const initial = await page.evaluate(async ({ labels, records }) => {
    const url = '/client/memory-book.mjs';
    const { projectMemoryBook, renderMemoryBook } = await import(url);
    const host = document.getElementById('book');
    const view = projectMemoryBook('person_lan', { observerId: 'person_lan', records });
    const previous = { ...labels };
    delete previous.person_yao;
    renderMemoryBook(host, view, previous);
    const before = host.textContent;
    const data = JSON.stringify(view);
    renderMemoryBook(host, view, {
      ...labels, person_lan: '许泉', person_yao: '小遥', person_mo: '<b>莫大姐</b>',
      place_ink: '新渡口', item_echo: '新栗',
    });
    return { before, data, sameFacts: JSON.stringify(view) === data };
  }, { labels, records });

  assert.match(initial.before, /第3天 · 00:09，在藏露坡见过一位称呼不明的人/);
  assert.match(initial.before, /第1天 · 00:10在照墨渡亲眼见到回音栗的报价/);
  assert.doesNotMatch(initial.data, /\p{Script=Han}/u);
  assert.equal(initial.sameFacts, true);
  const root = page.locator('#book');
  const feed = root.locator('section').first();
  assert.equal(await feed.locator('li').count(), 5);
  const choices = feed.getByRole('combobox', { name: '筛选近期见闻' });
  assert.deepEqual(await choices.locator('option').allTextContents(), ['全部', '交易与约定', '劳作与身体', '见闻']);
  await choices.selectOption('trade');
  assert.deepEqual(await feed.locator('li').allTextContents(), [
    '当时听说：许泉和小遥成交了，用新栗换到了引星灯。', '许泉和小遥成交了，用新栗换到了引星灯。',
  ]);
  await choices.selectOption('work');
  assert.deepEqual(await feed.locator('li').allTextContents(), ['许泉做出了新栗。']);
  await choices.selectOption('sights');
  assert.deepEqual(await feed.locator('h4').allTextContents(), ['第3天', '第1天']);
  assert.equal(await root.locator('b').count(), 0);
  const text = await root.textContent();
  assert.match(text, /<b>莫大姐<\/b>/);
  assert.match(text, /第3天 · 00:09，在藏露坡见过小遥/);
  assert.match(text, /上次记下的互动在第1天 · 12:05.*成交/);
  assert.match(text, /第1天 · 00:10在新渡口亲眼见到新栗的报价。货物数量：1篮。要价：8雁纹钱/);
  assert.match(text, /9007199254740993雁纹钱/);
  assert.match(text, /距截止还有3天/);
  assert.match(text, /已到截止时刻/);
  assert.match(text, /这项约定已经过期/);
  assert.match(text, /已违约、作废或过期/);
  assert.match(text, /当时还没人接约/);
  assert.match(text, /当时没有托管报酬/);
  assert.doesNotMatch(text, /距截止还有0分钟|照墨渡|回音栗|日内第/);
  assert.equal(await page.locator('aside').textContent(), '旁边的内容');
  readable(text);
});

test('报价保留商户，空值按未记下处理，坏值报错', () => {
  const priced = (/** @type {unknown} */ merchant) => project([{ id: 'stall', ...quote, at: morning, place: 'place_ink', amount: 8, merchant }]).prices[0];
  assert.equal(priced('person_yao').merchant, 'person_yao');
  for (const absent of [undefined, null]) assert.equal(Object.hasOwn(priced(absent), 'merchant'), false);
  for (const bad of ['', 7]) assert.throws(() => priced(bad), { code: 'FIELD', field: 'merchant' });
});
