import zh from './chronicle.zh.json' with { type: 'json' };

/** @typedef {Readonly<Record<string, string | Readonly<{label: string}>>> | import('./labels.mjs').Labels} Dictionary */
/** @typedef {'travel' | 'trade' | 'work' | 'sights'} EventCategory */
/** @typedef {{type?: string} & Readonly<Record<string, unknown>>} ChronicleEvent */
/** @typedef {{code: string, type?: string, field?: string, id?: string, label?: string}} ChronicleWarning */

/** @type {ReadonlyMap<string, readonly [EventCategory, ...string[]]>} */
const events = new Map([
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

/**
 * Only the copy supplies placeholders. Substitutions are single-pass, including when a name contains braces.
 * @param {string} template @param {Readonly<Record<string, string | number>>} values
 */
export function fillCopy(template, values) {
  return template.replace(/\{([a-zA-Z]+)\}/g, (_, field) => {
    if (!Object.hasOwn(values, field)) throw new TypeError('E-CHRONICLE-COPY');
    return String(values[field]);
  });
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
  /** @type {ChronicleWarning[]} */
  const warnings = [];
  /** @type {Record<string, string>} */
  const names = {};
  /** @param {unknown} key @param {string} field */
  function nameOf(key, field) {
    if (typeof key !== 'string' || !key.trim()) {
      warnings.push({ code: key == null || key === '' ? 'missing-field' : 'invalid-field', type, field });
      return;
    }
    const name = displayLabel(labels, key);
    if (name === undefined) warnings.push({ code: 'missing-label', type, field, label: key });
    return name;
  }
  for (const field of keys) {
    const name = nameOf(Object.hasOwn(event, field) ? event[field] : undefined, field);
    if (name !== undefined) names[field] = name;
  }
  const message = copy.events[type];
  const complete = warnings.length === 0;
  for (const field of ['item', 'wanted']) {
    if (!Object.hasOwn(names, field)) continue;
    const quantityField = field + 'Quantity';
    if (!Object.hasOwn(event, quantityField)) continue;
    const quantity = /** @type {{qty?: number | string, unit?: string}} */ (event[quantityField]);
    const qty = amountText(quantity?.qty);
    const unit = nameOf(quantity?.unit, quantityField + '.unit');
    if (qty === undefined) warnings.push({ code: quantity?.qty == null ? 'missing-field' : 'invalid-field', type, field: quantityField + '.qty' });
    if (qty !== undefined && unit !== undefined) names[field] = fillCopy(copy.quantity, { qty, unit, item: names[field] });
  }
  let text = complete ? fillCopy(message.detail, names) : message.plain;
  if (Object.hasOwn(event, 'location')) {
    const place = nameOf(event.location, 'location');
    if (place !== undefined) text += fillCopy(copy.location, { place });
  }
  return { text, category, warnings };
}
