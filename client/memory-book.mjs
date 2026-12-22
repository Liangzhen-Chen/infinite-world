import zh from './chronicle.zh.json' with { type: 'json' };
import {
  amountText, chronicleText, fillCopy, formatChronicle, formatObservation, formatGameDay,
  formatGameDuration, formatGameTime, isGameMinute, projectChronicleEvent,
} from './chronicle.mjs';

/** @typedef {import('./chronicle.mjs').Dictionary} Dictionary */
/** @typedef {import('./chronicle.mjs').ChronicleEvent} Event */
/** @typedef {import('./chronicle.mjs').ChronicleWarning} Warning */
/** @typedef {'all' | 'trade' | 'work' | 'sights'} Filter */
/** @typedef {'ongoing' | 'fulfilled' | 'closed'} AgreementGroup */
/** @typedef {'open' | 'active' | 'fulfilled' | 'breached' | 'cancelled' | 'expired'} AgreementStatus */
/** @typedef {{day: number, minute: number, sequence: number, minuteOfDay: number}} Stamp */
/** @typedef {{id: string, kind: string, source: string, at: Stamp} & Readonly<Record<string, unknown>>} Fact */
/** @typedef {{observerId: string, records: readonly Fact[]}} SubjectiveBatch */
/** @typedef {{resource: string, qty: string | number, unit?: string}} Goods */
/** @typedef {{id: string, issuer: string, counterparty: string | null, place: string,
 * status: AgreementStatus, expiresIn: number | null, deliver: Goods,
 * reward: {locked: boolean, resource?: string, qty?: string | number, unit?: string}}} Agreement */
/** @typedef {{id: string, source: string, at: Stamp}} FactKey */
/** @typedef {FactKey & {kind: 'event', event: Event}} EventFact */
/** @typedef {FactKey & {kind: 'encounter', person: string, place: string, identity?: string, interaction?: Event, interactionAt?: Stamp}} Encounter */
/** @typedef {FactKey & {kind: 'visit', place: string}} Visit */
/** @typedef {FactKey & {kind: 'price', place: string, item: string, quantity: string | number, unit: string, amount: string | number, currency: string, bid?: boolean}} Price */
/** @typedef {FactKey & {kind: 'agreement', agreement: Agreement}} AgreementFact */
/** @typedef {EventFact | Encounter | Visit | Price | AgreementFact} ProjectedFact */

const filters = /** @type {const} */ (['all', 'trade', 'work', 'sights']);
const sources = new Set(['self', 'firsthand', 'heard']);
const groups = /** @type {const} */ (['ongoing', 'fulfilled', 'closed']);
/** @type {Readonly<Record<AgreementStatus, AgreementGroup>>} */
const agreementGroups = {
  open: 'ongoing', active: 'ongoing', fulfilled: 'fulfilled',
  breached: 'closed', cancelled: 'closed', expired: 'closed',
};

/** @param {string} code @param {string} field @param {string} [id] @returns {never} */
function fail(code, field, id) {
  throw Object.assign(new TypeError('E-MEMORY-' + code + ': ' + field), { code, field, id });
}

/** @param {unknown} value @returns {value is string} */
function isKey(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/** @param {unknown} value @param {string} field @param {string} [id] */
function key(value, field, id) {
  if (!isKey(value)) fail('FIELD', field, id);
  return value;
}

/** @param {unknown} value @param {string} field @param {string} [id] */
function gameMinute(value, field, id) {
  if (!isGameMinute(value)) fail('FIELD', field, id);
  return value;
}

/** @param {unknown} value @param {string} field @param {string} id */
function quantity(value, field, id) {
  if (amountText(value) === undefined) fail('FIELD', field, id);
  return /** @type {number | string} */ (value);
}

/** @param {Event} event @param {string} field @param {string} id */
function eventFact(event, field, id) {
  key(event?.type, field + '.type', id);
  return projectChronicleEvent(event);
}

/** @param {Partial<Goods>} row @param {string} field @param {string} id */
function goods(row, field, id) {
  return {
    resource: key(row?.resource, field + '.resource', id),
    qty: quantity(row?.qty, field + '.qty', id),
    ...(row?.unit === undefined ? {} : { unit: key(row.unit, field + '.unit', id) }),
  };
}

/** @param {Agreement} row @param {string} factId */
function agreementFact(row, factId) {
  const id = key(row?.id, 'agreement.id', factId);
  const status = row.status;
  if (!isKey(status) || !Object.hasOwn(agreementGroups, status)) fail('FIELD', 'agreement.status', factId);
  const counterparty = row.counterparty === null ? null : key(row.counterparty, 'agreement.counterparty', factId);
  if (status === 'open' && counterparty !== null) fail('FIELD', 'agreement.counterparty', factId);
  const expiresIn = row.expiresIn === null && agreementGroups[status] !== 'ongoing'
    ? null : gameMinute(row.expiresIn, 'agreement.expiresIn', factId);
  if (typeof row.reward?.locked !== 'boolean') fail('FIELD', 'agreement.reward.locked', factId);
  return {
    id, status, counterparty, expiresIn,
    issuer: key(row.issuer, 'agreement.issuer', factId),
    place: key(row.place, 'agreement.place', factId),
    deliver: goods(row.deliver, 'agreement.deliver', factId),
    reward: row.reward.locked
      ? { locked: true, ...goods(row.reward, 'agreement.reward', factId) }
      : { locked: false },
  };
}

/** @param {Stamp} value @param {string} id */
function stamp(value, id) {
  const day = gameMinute(value?.day, 'at.day', id);
  if (!Number.isSafeInteger(day + 1)) fail('FIELD', 'at.day', id);
  return { day, minute: gameMinute(value.minute, 'at.minute', id),
    minuteOfDay: gameMinute(value.minuteOfDay, 'at.minuteOfDay', id),
    sequence: gameMinute(value.sequence, 'at.sequence', id) };
}

/** @param {Fact} fact @param {string} observerId @returns {ProjectedFact} */
function normalize(fact, observerId) {
  const id = key(fact?.id, 'id');
  const source = key(fact.source, 'source', id);
  if (!sources.has(source)) fail('FIELD', 'source', id);
  const at = stamp(fact.at, id);
  const base = { id, source, at };
  const kind = fact.kind;
  if (kind === 'event') return { ...base, kind, event: eventFact(/** @type {Event} */ (fact.event), 'event', id) };
  if (kind === 'agreement') {
    return { ...base, kind, agreement: agreementFact(/** @type {Agreement} */ (fact.agreement), id) };
  }
  if (kind !== 'encounter' && kind !== 'visit' && kind !== 'price') fail('FIELD', 'kind', id);
  // These three record kinds are the engine's firsthand projections. A contradictory source is a malformed row.
  if (source !== 'firsthand') fail('FIELD', 'source', id);
  const place = key(fact.place, 'place', id);
  if (kind === 'visit') return { ...base, kind, place };
  if (kind === 'price' && fact.bid !== undefined && typeof fact.bid !== 'boolean') fail('FIELD', 'bid', id);
  if (kind === 'price') return {
    ...(fact.bid === undefined ? {} : {bid: /** @type {boolean} */ (fact.bid)}),
    ...base, kind, place, item: key(fact.item, 'item', id),
    quantity: quantity(fact.quantity, 'quantity', id), unit: key(fact.unit, 'unit', id),
    amount: quantity(fact.amount, 'amount', id), currency: key(fact.currency, 'currency', id),
  };
  const person = key(fact.person, 'person', id);
  if (person === observerId) fail('SELF-ENCOUNTER', 'person', id);
  return {
    ...base, kind, place, person,
    identity: fact.identity == null ? undefined : key(fact.identity, 'identity', id),
    interaction: fact.interaction == null ? undefined : eventFact(/** @type {Event} */ (fact.interaction), 'interaction', id),
    ...(fact.interactionAt == null ? {} : {interactionAt: stamp(/** @type {Stamp} */ (fact.interactionAt), id)}),
  };
}

/** @param {FactKey} a @param {FactKey} b */
function newest(a, b) {
  return b.at.minute - a.at.minute || b.at.sequence - a.at.sequence
    || (a.id < b.id ? -1 : Number(a.id > b.id));
}

/**
 * A complete engine-projected view for the expected observer. Engine fact IDs are immutable
 * within this view and across retransmission, for example an event sequence and its fact
 * ordinal when one event projects several rows. at.sequence is engine ordering, not arrival
 * order. Never derive an ID from a name, time, translated string, or content.
 * @param {string} observerId @param {SubjectiveBatch} batch @param {(error:any)=>void} [onInvalid]
 */
export function projectMemoryBook(observerId, batch, onInvalid) {
  key(observerId, 'observerId');
  if (batch?.observerId !== observerId) fail('OBSERVER', 'observerId');
  if (!Array.isArray(batch.records)) fail('FIELD', 'records');
  /** @type {Map<string, ProjectedFact>} */
  const unique = new Map();
  const conflicts = new Set();
  for (const fact of batch.records) {
    try {
      const row = normalize(fact, observerId);
      if (conflicts.has(row.id)) continue;
      const prior = unique.get(row.id);
      if (prior === undefined) unique.set(row.id, row);
      else if (JSON.stringify(prior) !== JSON.stringify(row)) {
        unique.delete(row.id);
        conflicts.add(row.id);
        fail('CONFLICT', 'id', row.id);
      }
    } catch (error) {
      if (!onInvalid) throw error;
      onInvalid(error);
    }
  }

  const rows = [...unique.values()].sort(newest);
  /** @type {Map<number, EventFact[]>} */
  const recent = new Map();
  /** @type {Map<string, {lastSeen: Encounter, lastIdentity?: Encounter, lastInteraction?: Encounter}>} */
  const people = new Map();
  /** @type {Map<string, Visit>} */
  const places = new Map();
  /** @type {Price[]} */
  const prices = [];
  /** @type {Map<string, AgreementFact>} */
  const agreements = new Map();
  for (const row of rows) {
    switch (row.kind) {
      case 'event':
        if (!recent.has(row.at.day)) recent.set(row.at.day, []);
        recent.get(row.at.day).push(row);
        break;
      case 'encounter': {
        if (!people.has(row.person)) people.set(row.person, { lastSeen: row });
        const person = people.get(row.person);
        if (row.identity !== undefined) person.lastIdentity ??= row;
        if (row.interaction !== undefined) person.lastInteraction ??= row;
        break;
      }
      case 'visit':
        if (!places.has(row.place)) places.set(row.place, row);
        break;
      case 'price':
        prices.push(row);
        break;
      case 'agreement':
        if (!agreements.has(row.agreement.id)) agreements.set(row.agreement.id, row);
        break;
    }
  }
  return {
    recent: [...recent].map(([day, events]) => ({ day, events })),
    people: [...people.values()],
    places: [...places.values()],
    prices,
    agreements: [...agreements.values()],
  };
}

/**
 * @param {HTMLElement} container @param {ReturnType<typeof projectMemoryBook>} view @param {Dictionary} labels
 * @param {{filter?: Filter, withTime?: boolean, copy?: typeof zh, context?: any,
 * onFocus?: (target: {person?: string, place?: string, agreement?: string}) => void}} [options]
 */
export function renderMemoryBook(container, view, labels, { filter = 'all', withTime = false, copy = zh, context, onFocus } = {}) {
  if (!filters.includes(filter)) fail('FIELD', 'filter');
  const words = copy.memory;
  const document = container.ownerDocument;
  /** @type {Warning[]} */
  const warnings = [];
  /** @param {FactKey} row */
  const resolver = row => chronicleText(labels, copy, issue => warnings.push({ ...issue, id: row.id }));
  /** @param {FactKey} row @param {Event} event @param {boolean} [report] */
  function eventText(row, event, report = true) {
    const result = formatChronicle(event, labels, copy);
    if (report) warnings.push(...result.warnings.map(warning => ({ ...warning, id: row.id })));
    return result;
  }
  /** @template {keyof HTMLElementTagNameMap} Tag @param {Tag} tag @param {string} [text] */
  function node(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }
  /** @param {readonly string[]} rows @param {any[]} [links] */
  function list(rows, links = []) {
    if (!rows.length) return node('p', words.empty);
    const ul = node('ul');
    for (const [i, text] of rows.entries()) {
      const li = node('li', text), link = links[i];
      if (link) {
        li.classList.add('located');
        li.append(node('strong', ' ' + link.marker));
        if (link.target && onFocus) {
          const button = node('button', link.caption);
          button.type = 'button'; button.className = 'memory-focus';
          button.onclick = () => onFocus(link.target);
          li.append(' ', button);
        }
      }
      ul.append(li);
    }
    return ul;
  }
  /** @param {string} title @param {...HTMLElement} content */
  function section(title, ...content) {
    const element = node('section');
    element.append(node('h3', title), ...content);
    return element;
  }

  const feed = node('div');
  /** @param {Filter} selected @param {boolean} [report] */
  function showRecent(selected, report = false) {
    const sections = [];
    for (const { day, events } of view.recent) {
      const rows = [];
      for (const row of events) {
        const result = formatObservation(row, labels, copy);
        if (report) warnings.push(...result.warnings.map(warning => ({ ...warning, id: row.id })));
        const category = result.category === 'travel' ? 'sights' : result.category;
        if (selected === 'all' || category === selected) {
          rows.push(withTime ? formatGameTime(row.at, copy) + '  ' + result.text : result.text);
        }
      }
      if (!rows.length) continue;
      const group = node('div');
      group.append(node('h4', formatGameDay(day, copy)), list(rows));
      sections.push(group);
    }
    feed.replaceChildren(...(sections.length ? sections : [list([])]));
  }
  const pickerLabel = node('label', words.filter + ' ');
  const picker = node('select');
  for (const kind of filters) {
    const option = node('option', words.filters[kind]);
    option.value = kind;
    picker.append(option);
  }
  picker.value = filter;
  pickerLabel.append(picker);
  showRecent(filter, true);
  picker.addEventListener('change', () => showRecent(/** @type {Filter} */ (picker.value)));

  const people = view.people.map(({ lastSeen, lastIdentity, lastInteraction }) => {
    const name = resolver(lastSeen).name;
    const seen = fillCopy(words.encounter, {
      time: formatGameTime(lastSeen.at, copy), place: name(lastSeen.place, 'place'),
      person: name(lastSeen.person, 'person'),
    });
    const identity = lastIdentity ? fillCopy(words.identity, {
      time: formatGameTime(lastIdentity.at, copy),
      identity: resolver(lastIdentity).name(lastIdentity.identity, 'identity'),
    }) : '';
    const interaction = lastInteraction ? fillCopy(words.lastInteraction, {
      time: formatGameTime(lastInteraction.interactionAt ?? lastInteraction.at, copy), interaction: eventText(lastInteraction, lastInteraction.interaction).text,
    }) : words.noInteraction;
    return [seen, identity, interaction].filter(Boolean).join(' ');
  });
  const places = [...view.places, ...view.prices].sort(newest).map(row => {
    const text = resolver(row);
    const values = { time: formatGameTime(row.at, copy), place: text.name(row.place, 'place') };
    if (row.kind === 'visit') return fillCopy(words.visit, values);
    return fillCopy(row.bid ? words.bid : words.price, {
      ...values, item: text.name(row.item, 'item'),
      quantity: text.amount(row.quantity, row.unit, 'quantity'),
      amount: text.amount(row.amount, row.currency, 'amount'),
    });
  });
  const present = new Set(context?.scene?.people.map(p => p.id) ?? []);
  const personLinks = view.people.map(({lastSeen}) => present.has(lastSeen.person) ? {
    marker: words.herePerson, caption: words.focusPerson, target: {person:lastSeen.person},
  } : null);
  const placeLinks = [...view.places, ...view.prices].sort(newest).map(row => row.place === context?.here?.place ? {
    marker: words.herePlace, caption: words.focusPlace, target: {place: row.place},
  } : null);
  const due = Math.min(...view.agreements.filter(r => agreementGroups[r.agreement.status] === 'ongoing')
    .map(r => r.agreement.expiresIn));
  const agreements = groups.map(group => {
    const records = view.agreements.filter(row => agreementGroups[row.agreement.status] === group)
      .sort((a,b) => group === 'ongoing' ? a.agreement.expiresIn - b.agreement.expiresIn : newest(a,b));
    const rows = records.map(row => {
      const { issuer, counterparty, place, status, expiresIn, deliver, reward } = row.agreement;
      const text = resolver(row);
      /** @param {Goods} goods @param {string} field */
      const amount = (goods, field) => goods.unit === undefined ? amountText(goods.qty) : text.amount(goods.qty, goods.unit, field);
      const values = {
        issuer: text.name(issuer, 'person', 'issuer'), place: text.name(place, 'place'),
        item: text.name(deliver.resource, 'item'), quantity: amount(deliver, 'deliver'),
      };
      const promise = counterparty === null
        ? fillCopy(status === 'open' ? words.agreementOpen : words.agreementPending, values)
        : fillCopy(words.agreementAccepted, { ...values, counterparty: text.name(counterparty, 'person', 'counterparty') });
      const escrow = reward.locked ? fillCopy(status === 'expired' ? words.escrowRefunded : words.escrow, {
        item: text.name(reward.resource, 'item', 'reward.resource'), amount: amount(/** @type {Goods} */ (reward), 'reward'),
      }) : words.noEscrow;
      const remaining = group !== 'ongoing' ? '' : expiresIn === 0 ? words.timeReached
        : fillCopy(words.remaining, { duration: formatGameDuration(expiresIn, copy) });
      return [fillCopy(words.agreementSeen, { time: formatGameTime(row.at, copy) }),
        promise, escrow, words.agreementOutcomes[status], remaining].filter(Boolean).join(' ');
    });
    const links = records.map(row => {
      const id = row.agreement.id;
      const actionable = context?.menu?.some(a => a.slots.id?.includes(id))
        || context?.unavailable?.some(a => a.slots?.id === id);
      const first = group === 'ongoing' && row.agreement.expiresIn === due;
      return first || actionable ? {marker: first ? words.dueFirst : '',
        caption: words.focusAgreement, target: actionable ? {agreement:id} : undefined} : null;
    });
    const groupNode = node('div');
    groupNode.append(node('h4', words.statuses[group]), list(rows, links));
    return groupNode;
  });
  container.replaceChildren(
    node('h2', words.title),
    section(words.recent, pickerLabel, feed),
    section(words.people, list(people, personLinks)),
    section(words.places, list(places, placeLinks)),
    section(words.agreements, ...agreements),
  );
  return warnings;
}
