import zh from './chronicle.zh.json' with { type: 'json' };

// 时、日、分的换算只认世界单位表。浏览器经静态白名单取它，Node 直接读仓库里的同一份。
const unitsUrl = new URL(import.meta.url.startsWith('file:')
  ? '../world/ontology/dimensions/_units.json' : 'units/_units.json', import.meta.url);
const { units } = (await import(unitsUrl.href, { with: { type: 'json' } })).default;

/** @typedef {import('./labels.mjs').Labels & {amountOf?:(key:string, qty:string)=>{text:string,unit:string|null}}} DisplayLabels */
/** @typedef {Readonly<Record<string, string | Readonly<{label: string}>>> | DisplayLabels} Dictionary */
/** @typedef {'travel' | 'trade' | 'work' | 'sights'} EventCategory */
/** @typedef {{type?: string} & Readonly<Record<string, unknown>>} ChronicleEvent */
/** @typedef {{code: string, type?: string, field?: string, id?: string, label?: string}} ChronicleWarning */

/** @type {ReadonlyMap<string, readonly [EventCategory, ...string[]]>} */
const events = new Map([
  ['arrive', ['sights', 'actor', 'place']],
  ['wait', ['work', 'actor']],
  ['awaken', ['work', 'actor']],
  ['waitStopped', ['work', 'actor']],
  ['stop', ['work', 'actor']],
  ['ground', ['work', 'actor', 'item']],
  ['spill', ['work', 'actor', 'item']],
  ['ingest', ['work', 'actor', 'item']],
  ['pick', ['work', 'actor', 'item']],
  ['put', ['work', 'actor', 'item']],
  ['wearClothes', ['work', 'actor', 'item']],
  ['doff', ['work', 'actor', 'item']],
  ['takeout', ['work', 'actor', 'item']],
  ['failed', ['work', 'actor', 'recipe']],
  ['renewOffer', ['trade', 'actor', 'item']],
  ['expireAgreement', ['trade', 'actor', 'item']],
  ['notice_firing', ['work', 'actor', 'item']],
  ['notice_heating', ['work', 'actor', 'item']],
  ['notice_cold', ['work', 'actor']],
  ['notice_mended', ['work', 'actor', 'item']],
  ['notice_broken', ['work', 'actor', 'item']],
  ['move', ['travel', 'actor', 'place']],
  ['moveBlocked', ['travel', 'actor', 'reason']],
  ['interrupted', ['work', 'actor', 'action', 'reason']],
  ['gather', ['work', 'actor', 'item']],
  ['farm', ['work', 'actor', 'action', 'place']],
  ['chopWood', ['work', 'actor', 'item']],
  ['craft', ['work', 'actor', 'item']],
  ['process', ['work', 'actor', 'recipe', 'item']],
  ['eat', ['work', 'actor', 'item']],
  ['drink', ['work', 'actor', 'item']],
  ['hunger', ['work', 'actor']],
  ['thirst', ['work', 'actor']],
  ['warm', ['work', 'actor']],
  ['rest', ['work', 'actor']],
  ['sleep', ['work', 'actor']],
  ['faint', ['work', 'actor']],
  ['reshape', ['work', 'actor']],
  ['offer', ['trade', 'actor', 'item', 'wanted']],
  ['trade', ['trade', 'actor', 'counterparty', 'item', 'wanted']],
  ['negotiate', ['trade', 'actor', 'counterparty', 'item', 'wanted']],
  ['cancelOffer', ['trade', 'actor', 'item']],
  ['closedOnDeparture', ['trade', 'actor']],
  ['closedBeforeSleep', ['trade', 'actor']],
  ['soldOut', ['trade', 'actor', 'item']],
  ['usedUp', ['trade', 'actor', 'item']],
  ['handedOver', ['trade', 'actor', 'item']],
  ['takenAway', ['trade', 'actor', 'item']],
  ['replyUnavailable', ['trade', 'actor', 'item']],
  ['declined', ['trade', 'actor', 'counterparty', 'item', 'wanted']],
  ['postAgreement', ['trade', 'actor', 'item']],
  ['acceptAgreement', ['trade', 'actor', 'counterparty', 'item']],
  ['fulfillAgreement', ['trade', 'actor', 'item']],
  ['breachAgreement', ['trade', 'actor', 'item']],
  ['cancelAgreement', ['trade', 'actor', 'item']],
  ['wear', ['work', 'item']],
  ['caravanArrive', ['sights', 'place']],
  ['caravanDepart', ['sights', 'place']],
  ['daylight', ['sights']],
  ['nightfall', ['sights']],
  ['weather', ['sights', 'weather', 'place']],
]);

const roles = { actor: 'person', counterparty: 'person', wanted: 'item', location: 'place' };
const quantityFields = ['item', 'wanted'];

/** @typedef {{minutesPerHour: number, hoursPerDay: number}} Clock */

/** @param {readonly {id: string, si: unknown}[]} rows @returns {Clock} */
export function clockOf(rows) {
  const [minute, hour, day] = ['minute', 'hour', 'day'].map(id => Number(rows.find(row => row.id === id)?.si));
  return checkClock({ minutesPerHour: hour / minute, hoursPerDay: day / hour }, 'E-CHRONICLE-CLOCK');
}

/** @param {Clock} clock @param {string} code */
function checkClock(clock, code) {
  for (const n of [clock?.minutesPerHour, clock?.hoursPerDay]) if (!Number.isSafeInteger(n) || n <= 0) throw new TypeError(code);
  return clock;
}

const worldClock = clockOf(units);

/** 引擎下发的日长须与单位表一致，不一致就报错，不显示错的时刻。 @param {number} day @param {Clock} [clock] */
export function assertDay(day, clock = worldClock) {
  if (clock.minutesPerHour * clock.hoursPerDay !== day) throw new TypeError('E-CHRONICLE-CLOCK');
}

/** @param {unknown} value @returns {value is string} */
export function isDisplayText(value) {
  return typeof value === 'string' && /\p{Script=Han}/u.test(value)
    && !/(?:[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+|E-[A-Z][A-Z0-9-]*|\b(?:undefined|null|NaN|Infinity)\b)/i.test(value);
}

/** @param {Dictionary} labels @param {unknown} code */
export function displayLabel(labels, code) {
  if (typeof code !== 'string' || !code) return;
  if (typeof labels.labelOf === 'function') {
    const result = labels.labelOf(code);
    return result.translated && result.text !== code && isDisplayText(result.text) ? result.text : undefined;
  }
  if (!Object.hasOwn(labels, code)) return;
  const row = labels[code];
  const text = typeof row === 'string' ? row : row?.label;
  return text !== code && isDisplayText(text) ? text : undefined;
}

/** @param {unknown} value */
export function amountText(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return String(value);
  if (typeof value === 'string' && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return value;
}

/** @param {Dictionary} labels @param {string} id @param {any} [view] @param {boolean} [mine] */
export function personLabel(labels, id, view, mine = false) {
  return mine || typeof id === 'string' && id === view?.self?.subject
    ? zh.memory.self : displayLabel(labels, id);
}

/** 当前场所固定备着的工具；一件也没有就不出话。 @param {Dictionary} labels @param {readonly string[]} tools @param {typeof zh} [copy] */
export function formatTools(labels, tools, copy = zh) {
  return tools.length ? fillCopy(copy.tools, { tools: tools.map(key => displayLabel(labels, key) ?? copy.unknown.item).join(' · ') }) : '';
}

/** @param {any} row @param {Dictionary} labels @param {any} [view] @param {typeof zh} [copy] */
export function formatAgreement(row, labels, view, copy = zh, text = chronicleText(labels, copy, () => {})) {
  const words = copy.memory;
  const person = id => personLabel(labels, id, view) ?? text.name(id, 'person');
  const amount = (leg, field) => leg.unit === undefined && !('amountOf' in labels)
    ? amountText(leg.qty) : text.amount(leg.qty, leg.unit ?? leg.resource, field);
  const values = {issuer:person(row.issuer), place:text.name(row.place, 'place'),
    item:text.name(row.deliver.resource, 'item'), quantity:amount(row.deliver, 'deliver')};
  const split = row.reward.locked === false && row.reward.resource !== undefined;
  const promise = row.counterparty == null
    ? fillCopy(split ? words.agreementOutput : row.status === 'open' || row.status === undefined ? words.agreementOpen : words.agreementPending, values)
    : fillCopy(split ? words.agreementOutputAccepted : words.agreementAccepted, {...values,counterparty:person(row.counterparty)});
  const reward = row.reward.resource === undefined ? words.noEscrow : fillCopy(row.reward.locked
    ? row.status === 'expired' ? words.escrowRefunded : words.escrow : words.splitReward,
    {item:text.name(row.reward.resource, 'item', 'reward.resource'), amount:amount(row.reward, 'reward')});
  const net = row.reward.locked || row.reward.resource === undefined ? '' : fillCopy(words.netDelivery,
    {...values,quantity:amount({...row.deliver,qty:String(BigInt(row.deliver.qty)-BigInt(row.reward.qty))}, 'deliver')});
  const source = row.deliver.source ? text.name(row.deliver.source, 'place') : '';
  const remaining = row.remaining == null ? '' : fillCopy(words.takeLeft,
    {amount:amount({...row.deliver,qty:row.remaining}, 'deliver')});
  const term = row.deadlineMinute ?? row.expiresAtMinute;
  // Day length comes only from the engine's spatial view; without it (lost body, no spatial context) the due time is omitted rather than guessed.
  const dayLength = view?.spatial?.day;
  const due = term === undefined || !isGameMinute(dayLength) || dayLength <= 0 ? ''
    : fillCopy(copy.agreementDue, {time:formatInstant(term, dayLength)});
  const duration = row.duration === undefined ? '' : fillCopy(copy.agreementDuration, {duration:formatGameDuration(row.duration, copy)});
  return [promise,reward,net,source,remaining,due,duration].filter(Boolean).join(' ');
}

/**
 * Only the copy supplies placeholders. Substitutions are single-pass, including when a name contains braces.
 * @param {string} template @param {Readonly<Record<string, string | number>>} values
 */
export function fillCopy(template, values) {
  return template.replace(/\{([a-zA-Z]+)\}/g, (_, field) => {
    const value = Object.hasOwn(values, field) ? values[field] : undefined;
    if (typeof value !== 'string' && !Number.isFinite(value)) throw new TypeError('E-CHRONICLE-COPY');
    return String(value);
  });
}

/** @param {unknown} value @returns {value is number} */
export function isGameMinute(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** HUD 的 day 从零起算。 @param {number} day @param {typeof zh} [copy] */
export function formatGameDay(day, copy = zh) {
  if (!isGameMinute(day) || !Number.isSafeInteger(day + 1)) throw new TypeError('E-CHRONICLE-DAY');
  return fillCopy(copy.day, { day: day + 1 });
}

/** @param {number} minuteOfDay @param {Clock} [clock] */
export function formatGameClock(minuteOfDay, clock = worldClock) {
  if (!isGameMinute(minuteOfDay)) throw new TypeError('E-CHRONICLE-CLOCK');
  const { minutesPerHour } = checkClock(clock, 'E-CHRONICLE-CLOCK');
  return [Math.floor(minuteOfDay / minutesPerHour), minuteOfDay % minutesPerHour]
    .map(value => String(value).padStart(2, '0')).join(':');
}

/** @param {{day: number, minuteOfDay: number}} at @param {typeof zh} [copy] @param {Clock} [clock] */
export function formatGameTime(at, copy = zh, clock = worldClock) {
  return fillCopy(copy.clock, { day: formatGameDay(at.day, copy), clock: formatGameClock(at.minuteOfDay, clock) });
}

/** 只格式化引擎给出的时长，不从时钟推算。 @param {number} minutes @param {typeof zh} [copy] @param {Clock} [clock] */
export function formatGameDuration(minutes, copy = zh, clock = worldClock) {
  if (!isGameMinute(minutes)) throw new TypeError('E-CHRONICLE-DURATION');
  const { minutesPerHour, hoursPerDay } = checkClock(clock, 'E-CHRONICLE-DURATION');
  const totalHours = Math.floor(minutes / minutesPerHour);
  const day = Math.floor(totalHours / hoursPerDay);
  const hour = totalHours % hoursPerDay;
  const minute = minutes % minutesPerHour;
  return [
    day > 0 && fillCopy(copy.duration.day, { value: day }),
    hour > 0 && fillCopy(copy.duration.hour, { value: hour }),
    (minute > 0 || minutes === 0) && fillCopy(copy.duration.minute, { value: minute }),
  ].filter(Boolean).join('');
}

/**
 * @param {Dictionary} labels @param {typeof zh} copy
 * @param {(issue: ChronicleWarning) => void} warn
 */
export function chronicleText(labels, copy, warn) {
  /** @param {unknown} key @param {string} field */
  function lookup(key, field) {
    if (typeof key !== 'string' || !key.trim()) {
      warn({ code: key == null || key === '' ? 'missing-field' : 'invalid-field', field });
      return;
    }
    const name = displayLabel(labels, key);
    if (name === undefined) warn({ code: 'missing-label', field, label: key });
    return name;
  }
  return {
    /** @param {unknown} key @param {keyof typeof zh.unknown} role @param {string} [field] */
    name(key, role, field = role) {
      return lookup(key, field) ?? copy.unknown[role];
    },
    /** @param {unknown} value @param {unknown} unit @param {string} field */
    amount(value, unit, field) {
      let qty = amountText(value);
      // 生产批次给出库存单位键。显示单位与背包共用同一换算，钱币按币名显示。
      if (qty !== undefined && field !== 'amount' && typeof unit === 'string'
          && 'amountOf' in labels && typeof labels.amountOf === 'function') {
        const amount = labels.amountOf(unit, qty);
        unit = amount.unit;
        qty = amount.text;
      }
      const name = lookup(unit, field + '.unit');
      if (qty === undefined) {
        warn({ code: value == null ? 'missing-field' : 'invalid-field', field: field + '.qty' });
        return;
      }
      return name === undefined ? fillCopy(copy.amountWithoutUnit, { qty }) : fillCopy(copy.amount, { qty, unit: name });
    },
  };
}

/**
 * Copies only fields used by the event projection, in a stable order for exact retransmission checks.
 * @param {ChronicleEvent} event @returns {ChronicleEvent}
 */
export function projectChronicleEvent(event) {
  const type = event.type;
  const fields = events.get(type)?.slice(1) ?? [];
  if (type === 'expireAgreement' && Object.hasOwn(event, 'wanted')) fields.push('wanted');
  /** @type {{type?: string} & Record<string, unknown>} */
  const projected = { type };
  for (const field of [...fields, 'location', 'duration', 'started']) {
    if (Object.hasOwn(event, field)) projected[field] = event[field];
  }
  for (const field of quantityFields) {
    const key = field + 'Quantity';
    if (!fields.includes(field) || !Object.hasOwn(event, key)) continue;
    const quantity = /** @type {{qty?: number | string, unit?: string}} */ (event[key]);
    projected[key] = { qty: quantity?.qty, unit: quantity?.unit };
  }
  return projected;
}

/**
 * 014B supplies a normalized, already perceived fact. Its fields are dictionary keys,
 * with actor/counterparty, place, item/wanted, action, recipe, reason and weather used by type.
 * Optional itemQuantity/wantedQuantity carry a display-unit quantity {qty, unit}.
 * Optional location is the place where this fact was observed.
 * @param {ChronicleEvent} event @param {Dictionary} labels
 * @param {typeof zh} [copy] @returns {{text: string, category: EventCategory, warnings: ChronicleWarning[]}}
 */
export function formatChronicle(event, labels, copy = zh) {
  const type = typeof event?.type === 'string' ? event.type : undefined;
  const fields = events.get(type);
  if (!fields) {
    return { text: copy.unknownEvent, category: 'sights', warnings: [{ code: 'unknown-event', type }] };
  }
  const [category, ...keys] = fields;
  if (type === 'expireAgreement' && Object.hasOwn(event, 'wanted')) keys.push('wanted');
  /** @type {ChronicleWarning[]} */
  const warnings = [];
  const resolver = chronicleText(labels, copy, warning => warnings.push({ ...warning, type }));
  /** @type {Record<string, string>} */
  const names = {};
  for (const field of keys) {
    const role = /** @type {keyof typeof zh.unknown} */ (roles[field] ?? field);
    names[field] = resolver.name(Object.hasOwn(event, field) ? event[field] : undefined, role, field);
  }
  for (const field of quantityFields) {
    if (!Object.hasOwn(names, field)) continue;
    const quantityField = field + 'Quantity';
    if (!Object.hasOwn(event, quantityField)) continue;
    const quantity = /** @type {{qty?: number | string, unit?: string}} */ (event[quantityField]);
    const amount = resolver.amount(quantity?.qty, quantity?.unit, quantityField);
    if (amount !== undefined) {
      const missing = warnings.some(w => w.field === quantityField + '.unit');
      names[field] = missing ? fillCopy(copy.unmeasured, { item: names[field], qty: amountText(quantity.qty) })
        : fillCopy(copy.quantity, { amount, item: names[field] });
    }
  }
  if (isGameMinute(event.duration)) names.duration = formatGameDuration(event.duration, copy);
  let text = fillCopy(names.duration && Object.hasOwn(copy.timed, type) ? copy.timed[type] : copy.events[type], names);
  if (type === 'expireAgreement' && names.wanted && Object.hasOwn(event, 'wantedQuantity')) {
    text += fillCopy(copy.refund, { item: names.wanted });
  }
  if (event.started && typeof event.started === 'object' && 'day' in event.started && 'minuteOfDay' in event.started
      && isGameMinute(event.started.day) && isGameMinute(event.started.minuteOfDay)) {
    text = fillCopy(copy.since, { time: formatGameTime({day:event.started.day, minuteOfDay:event.started.minuteOfDay}, copy), event:text });
  }
  if (Object.hasOwn(event, 'location') && !(keys.includes('place') && event.location === event.place)) {
    text += fillCopy(copy.location, { place: resolver.name(event.location, 'place', 'location') });
  }
  return { text, category, warnings };
}

/** @param {Dictionary} labels @param {string} op @param {Record<string,any>} reply */
export function formatReceipt(labels, op, reply) {
  const action = displayLabel(labels, op);
  let result = reply.stoppedByWatch ? zh.stopped : reply.result === 'ok' ? zh.done : zh.unsuccessful;
  if (reply.save?.previous) result = zh.recovered;
  if (reply.result === 'rejected') result = reply.refusalText ?? formatRefusal(labels, reply) ?? result;
  if (reply.result === null) return action ?? zh.unknownEvent;
  return action ? fillCopy(zh.receipt, { action, result }) : result;
}

/** 只渲染引擎当次拒因事实；不从画面或目标反推主体，也不采用旧画面的活动。
 * @param {Dictionary} labels @param {any} reply @param {any} [view] @param {any} [targets]
 */
export function formatRefusal(labels, reply, view, targets = {}) {
  if(reply.facts?.ownerReason&&reply.facts.remainingQty&&reply.facts.listedQty){
    return fillCopy(zh.shortListing,{left:reply.facts.remainingQty,asked:reply.facts.listedQty});
  }
  const reason = reply.facts?.ownerReason ?? reply.facts?.reason ?? reply.code;
  if(reply.facts?.ownerReason){
    const own=zh.ownListing[reply.facts.worn?'worn':reason];
    if(own)return own;
  }
  const text = displayLabel(labels, reason);
  const facts = reply.facts;
  const subject = personLabel(labels, facts?.busySubject, view, facts?.busyMine === true);
  const activity = zh.activity[facts?.busyActivity];
  if (!subject || !activity || !isGameMinute(facts.busyUntilDay) || !isGameMinute(facts.busyUntilMinuteOfDay)
      || typeof facts.busyMine !== 'boolean' || typeof facts.busyCanStop !== 'boolean') return text;
  const until = formatGameTime({day:facts.busyUntilDay, minuteOfDay:facts.busyUntilMinuteOfDay});
  const advice = !facts.busyMine ? zh.busyOther : facts.busyCanStop ? zh.busyStop : zh.busyWait;
  return [text, fillCopy(zh.busy, {subject,activity,until}), advice].filter(Boolean).join('');
}

/** 仅显示玩家视图给出的成交后负重，不在网页上重算物重或行动能力。 */
export function formatTradeLoad(afterTrade) {
  if (!afterTrade) return '';
  const text = afterTrade.speedFactor <= 0 ? zh.tradeLoad.stopped : afterTrade.loadRatio > 1 ? zh.tradeLoad.overloaded : '';
  return text ? fillCopy(text, {percent: Math.round(afterTrade.loadRatio * 100)}) : '';
}

/** @param {number} minute @param {number} dayLength */
export function formatInstant(minute, dayLength) {
  return formatGameTime({day:Math.floor(minute / dayLength), minuteOfDay:minute % dayLength});
}

/** @param {{day:number,minuteOfDay:number,rollbackMinutes?:number}} save */
export function rollbackText(save) {
  const duration = save.rollbackMinutes;
  return formatGameTime(save) + (!isGameMinute(duration) ? zh.unknownRollback
    : duration === 0 ? zh.sameTime : fillCopy(zh.rollback, { duration: formatGameDuration(duration) }));
}

/** @param {{source:string,event:ChronicleEvent}} row @param {Dictionary} labels @param {typeof zh} [copy] */
export function formatObservation(row, labels, copy = zh) {
  const { location, ...event } = row.event;
  const result = formatChronicle(event, labels, copy);
  if (location !== undefined && event.place !== location && events.has(event.type)) {
    const text = chronicleText(labels, copy, warning => result.warnings.push({ ...warning, type: event.type }));
    result.text = fillCopy(copy.memory.atPlace, { place: text.name(location, 'place', 'location'), event: result.text });
  }
  if (row.source === 'heard') result.text = fillCopy(copy.memory.heardEvent, { event: result.text });
  return result;
}
