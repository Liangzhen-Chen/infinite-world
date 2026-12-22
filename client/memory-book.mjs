import zh from './chronicle.zh.json' with { type: 'json' };
import { amountText, displayLabel, fillCopy, formatChronicle, isDisplayText } from './chronicle.mjs';

/** @typedef {import('./chronicle.mjs').Dictionary} Dictionary */
/** @typedef {import('./chronicle.mjs').ChronicleWarning} Warning */
/** @typedef {import('./chronicle.mjs').EventCategory} Category */
/** @typedef {'all' | 'trade' | 'work' | 'sights'} Filter */
/** @typedef {'ongoing' | 'fulfilled' | 'closed'} AgreementGroup */
/** @typedef {{day: number, minute: number, sequence: number, minuteOfDay?: number}} Stamp */
/** @typedef {{id: string, kind: string, at: Stamp} & Readonly<Record<string, unknown>>} Fact */
/** @typedef {{observerId: string, records: readonly Fact[]}} SubjectiveBatch */
/** @typedef {{resource?: string, qty?: string | number, unit?: string, locked?: boolean}} Goods */
/** @typedef {{id?: string, issuer?: string, counterparty?: string | null, place?: string,
 * status?: string, deliver?: Goods, reward?: Goods, deadlineMinute?: number | null, expiresAtMinute?: number}} Agreement */
/** @typedef {{id: string, kind: string, at: Readonly<Stamp>, text: string,
 * subject: string | null, category: Category | null, status: AgreementGroup | null,
 * deadline: number | null, identity: string | null, interaction: string | null}} Entry */

const filters = /** @type {const} */ (['all', 'trade', 'work', 'sights']);
const categories = new Set(['travel', 'trade', 'work', 'sights']);
const eventSources = new Set(['self', 'firsthand', 'heard']);
const groups = /** @type {const} */ (['ongoing', 'fulfilled', 'closed']);
/** @type {ReadonlyMap<string, AgreementGroup>} */
const agreementStatus = new Map([
  ['open', 'ongoing'], ['active', 'ongoing'], ['fulfilled', 'fulfilled'],
  ['breached', 'closed'], ['cancelled', 'closed'],
]);
const kinds = new Set(['event', 'encounter', 'visit', 'price', 'agreement']);

/** @param {unknown} value @returns {value is string} */
function key(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/** @param {unknown} value @returns {value is number} */
function minute(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** @param {Stamp} stamp */
function timeOf(stamp) {
  if (!minute(stamp?.day) || !minute(stamp.minute) || !minute(stamp.sequence)) return;
  if (stamp.minuteOfDay !== undefined && !minute(stamp.minuteOfDay)) return;
  const { day, minute: absolute, sequence, minuteOfDay } = stamp;
  return Object.freeze({ day, minute: absolute, sequence, ...(minuteOfDay === undefined ? {} : { minuteOfDay }) });
}

/** @param {Stamp} at @param {typeof zh.memory} copy */
function timeText(at, copy) {
  return at.minuteOfDay === undefined
    ? fillCopy(copy.day, { day: at.day })
    : fillCopy(copy.clock, { day: at.day, minuteOfDay: at.minuteOfDay });
}

/** @param {Entry} a @param {Entry} b */
function newest(a, b) {
  return b.at.minute - a.at.minute || b.at.sequence - a.at.sequence
    || (a.id < b.id ? -1 : Number(a.id > b.id));
}

/** @param {Entry[]} rows */
function latestBySubject(rows) {
  const seen = new Set();
  return rows.filter(({ subject }) => {
    if (seen.has(subject)) return false;
    seen.add(subject);
    return true;
  });
}

/**
 * One book per controlled actor per save. The producer only sends actor-visible facts.
 * Stable producer IDs deduplicate retransmissions. A new observation has its own ID,
 * even if it concerns the same person, place, quote or agreement.
 */
export class MemoryBook {
  #observerId;
  /** @type {Map<string, Readonly<Entry>>} */
  #entries = new Map();

  /** @param {string} observerId */
  constructor(observerId) {
    if (!key(observerId)) throw new TypeError('E-MEMORY-OBSERVER');
    this.#observerId = observerId;
  }

  /**
   * Event sources are self, firsthand or heard. Encounters, visits and prices
   * require firsthand. Agreement snapshots carry known terms and observed status.
   * at.sequence is the upstream order within the same game minute.
   * @param {SubjectiveBatch} batch @param {Dictionary} labels @param {typeof zh} [copy]
   */
  append(batch, labels, copy = zh) {
    /** @type {Warning[]} */
    const warnings = [];
    if (batch?.observerId !== this.#observerId) {
      return { added: 0, warnings: [{ code: 'wrong-observer' }] };
    }
    if (!Array.isArray(batch.records)) return { added: 0, warnings: [{ code: 'invalid-batch' }] };
    let added = 0;
    for (const fact of batch.records) {
      const id = fact?.id;
      if (key(id) && this.#entries.has(id)) continue;
      const entry = this.#snapshot(fact, labels, copy, warnings);
      if (!entry) continue;
      this.#entries.set(id, Object.freeze(entry));
      added++;
    }
    return { added, warnings };
  }

  /**
   * @param {Fact} fact @param {Dictionary} labels @param {typeof zh} copy
   * @param {Warning[]} warnings @returns {Entry | undefined}
   */
  #snapshot(fact, labels, copy, warnings) {
    const at = timeOf(fact?.at);
    const id = fact?.id;
    const kind = fact?.kind;
    if (!key(id) || !at || !kinds.has(kind)) {
      warnings.push({ code: 'invalid-fact', id, type: kind });
      return;
    }
    /** @type {Entry} */
    const entry = { id, kind, at, text: '', subject: null, category: null,
      status: null, deadline: null, identity: null, interaction: null };
    if (kind === 'event') {
      if (!key(fact.source) || !eventSources.has(fact.source)) {
        warnings.push({ code: 'unobserved-event', id, field: 'source' });
        return;
      }
      const result = formatChronicle(/** @type {import('./chronicle.mjs').ChronicleEvent} */ (fact.event), labels, copy);
      warnings.push(...result.warnings.map(warning => ({ ...warning, id })));
      const text = fact.source === 'heard' ? fillCopy(copy.memory.heardEvent, { event: result.text }) : result.text;
      return { ...entry, text, category: result.category };
    }

    if (kind !== 'agreement' && fact.source !== 'firsthand') {
      warnings.push({ code: 'not-firsthand', id, type: kind });
      return;
    }
    const words = copy.memory;
    const time = timeText(at, words);
    /** @param {unknown} value @param {string} field @param {string} fallback */
    function name(value, field, fallback) {
      const label = displayLabel(labels, value);
      if (label !== undefined) return label;
      warnings.push(key(value) ? { code: 'missing-label', id, field, label: value } : { code: 'missing-field', id, field });
      return fallback;
    }
    /** @param {unknown} value @param {unknown} unit @param {string} field */
    function amount(value, unit, field) {
      const text = amountText(value);
      if (text === undefined) {
        warnings.push({ code: value == null ? 'missing-field' : 'invalid-field', id, field });
        return words.unknownAmount;
      }
      return unit == null ? text : text + ' ' + name(unit, field + '.unit', words.unknownUnit);
    }
    if (kind === 'encounter') {
      if (!key(fact.person) || fact.person === this.#observerId) {
        warnings.push({ code: 'invalid-person', id, field: 'person' });
        return;
      }
      const person = name(fact.person, 'person', words.unknownPerson);
      const place = name(fact.place, 'place', words.unknownPlace);
      const identity = displayLabel(labels, fact.identity) ?? null;
      if (fact.identity != null && identity === null) {
        warnings.push(key(fact.identity) ? { code: 'missing-label', id, field: 'identity', label: fact.identity }
          : { code: 'invalid-field', id, field: 'identity' });
      }
      let interaction = null;
      if (fact.interaction != null) {
        const result = formatChronicle(/** @type {import('./chronicle.mjs').ChronicleEvent} */ (fact.interaction), labels, copy);
        warnings.push(...result.warnings.map(warning => ({ ...warning, id })));
        interaction = result.text;
      }
      return { ...entry, subject: fact.person, text: fillCopy(words.encounter, { time, place, person }),
        identity, interaction };
    }
    if (kind === 'visit' || kind === 'price') {
      if (!key(fact.place)) {
        warnings.push({ code: 'missing-field', id, field: 'place' });
        return;
      }
      const place = name(fact.place, 'place', words.unknownPlace);
      if (kind === 'visit') return { ...entry, subject: fact.place, text: fillCopy(words.visit, { time, place }) };
      const item = name(fact.item, 'item', words.unknownItem);
      const price = amount(fact.amount, fact.currency, 'amount');
      const quantity = amount(fact.quantity, fact.unit, 'quantity');
      return { ...entry, subject: fact.place, text: fillCopy(words.price, { time, place, item, amount: price, quantity }) };
    }

    const terms = /** @type {Agreement} */ (fact.agreement);
    if (!key(terms?.id)) {
      warnings.push({ code: 'missing-field', id, field: 'agreement.id' });
      return;
    }
    if (terms.issuer !== this.#observerId && terms.counterparty !== this.#observerId) {
      warnings.push({ code: 'not-party', id, type: kind });
      return;
    }
    const status = agreementStatus.get(terms.status);
    if (!status) {
      warnings.push({ code: 'unknown-agreement-status', id, field: 'status', label: terms.status });
      return;
    }
    if (terms.status === 'open' && terms.counterparty != null) {
      warnings.push({ code: 'inconsistent-agreement', id, field: 'counterparty' });
      return;
    }

    const issuer = name(terms.issuer, 'issuer', words.unknownPerson);
    const place = name(terms.place, 'place', words.unknownPlace);
    const item = name(terms.deliver?.resource, 'deliver.resource', words.unknownItem);
    const quantity = amount(terms.deliver?.qty, terms.deliver?.unit, 'deliver.qty');
    const specifics = { issuer, place, item, quantity };
    let promise = fillCopy(terms.status === 'open' ? words.agreementOpen : words.agreementUnknown, specifics);
    if (key(terms.counterparty)) {
      const counterparty = name(terms.counterparty, 'counterparty', words.unknownPerson);
      promise = fillCopy(words.agreementAccepted, { ...specifics, counterparty });
    }
    let deposit = words.unknownEscrow;
    if (terms.reward?.locked === false) deposit = words.noEscrow;
    if (terms.reward?.locked === true) {
      deposit = fillCopy(words.escrow, {
        amount: amount(terms.reward.qty, terms.reward.unit, 'reward.qty'),
        item: name(terms.reward.resource, 'reward.resource', words.unknownItem),
      });
    }
    if (typeof terms.reward?.locked !== 'boolean') {
      warnings.push({ code: terms.reward?.locked == null ? 'missing-field' : 'invalid-field', id, field: 'reward.locked' });
    }
    const limit = terms.status === 'open' ? terms.expiresAtMinute : terms.deadlineMinute;
    const outcome = words.agreementOutcomes[terms.status];
    return { ...entry, subject: terms.id, status, deadline: minute(limit) ? limit : null,
      text: [fillCopy(words.agreementSeen, { time }), promise, deposit, outcome].filter(Boolean).join(' ') };
  }

  /** @param {{filter?: Filter, nowMinute?: number}} [options] */
  view({ filter = 'all', nowMinute } = {}) {
    if (!filters.includes(filter) || (nowMinute !== undefined && !minute(nowMinute))) {
      throw new TypeError('E-MEMORY-VIEW');
    }
    const rows = [...this.#entries.values()].sort(newest);
    /** @type {Map<number, Readonly<Entry>[]>} */
    const days = new Map();
    for (const row of rows) {
      const category = row.category === 'travel' ? 'sights' : row.category;
      if (row.kind !== 'event' || (filter !== 'all' && category !== filter)) continue;
      if (!days.has(row.at.day)) days.set(row.at.day, []);
      days.get(row.at.day).push(row);
    }
    const encounters = rows.filter(row => row.kind === 'encounter');
    const identities = new Map(latestBySubject(encounters.filter(row => row.identity)).map(row => [row.subject, row]));
    const interactions = new Map(latestBySubject(encounters.filter(row => row.interaction)).map(row => [row.subject, row]));
    const agreements = latestBySubject(rows.filter(row => row.kind === 'agreement')).map(row => ({
      ...row,
      minutesLeft: row.status !== 'ongoing' || row.deadline === null
        ? null
        : Math.max(0, row.deadline - Math.max(row.at.minute, nowMinute ?? row.at.minute)),
    }));
    return {
      recent: [...days].map(([day, events]) => ({ day, events })),
      people: latestBySubject(encounters).map(row => ({
        ...row, lastIdentity: identities.get(row.subject), lastInteraction: interactions.get(row.subject),
      })),
      places: latestBySubject(rows.filter(row => row.kind === 'visit')),
      prices: rows.filter(row => row.kind === 'price'),
      agreements,
    };
  }

  serialize() {
    return JSON.stringify({ version: 1, observerId: this.#observerId, entries: [...this.#entries.values()].sort(newest) });
  }

  /** @param {string} json */
  static deserialize(json) {
    const saved = JSON.parse(json);
    if (saved?.version !== 1 || !Array.isArray(saved.entries)) throw new TypeError('E-MEMORY-SAVE');
    const book = new MemoryBook(saved.observerId);
    for (const row of saved.entries) {
      const at = timeOf(row?.at);
      if (!key(row?.id) || !at || !kinds.has(row.kind) || !isDisplayText(row.text)
          || book.#entries.has(row.id)) throw new TypeError('E-MEMORY-SAVE');
      const { id, kind, text, subject, category, status, deadline, identity, interaction } = row;
      const event = kind === 'event';
      const agreement = kind === 'agreement';
      if ((event ? subject !== null || !categories.has(category) : !key(subject) || category !== null)
          || (agreement ? !groups.includes(status) || (deadline !== null && !minute(deadline))
            : status !== null || deadline !== null)
          || (kind === 'encounter' ? [identity, interaction].some(text => text !== null && !isDisplayText(text))
            : identity !== null || interaction !== null)) throw new TypeError('E-MEMORY-SAVE');
      book.#entries.set(id, Object.freeze({ id, kind, at, text, subject, category, status, deadline, identity, interaction }));
    }
    return book;
  }
}

/**
 * Mounts into a dedicated container using its document. Filtering changes only the recent-event list.
 * @param {HTMLElement} container @param {MemoryBook} book
 * @param {{filter?: Filter, nowMinute?: number, copy?: typeof zh}} [options]
 */
export function renderMemoryBook(container, book, { filter = 'all', nowMinute, copy = zh } = {}) {
  const words = copy.memory;
  const document = container.ownerDocument;
  /** @template {keyof HTMLElementTagNameMap} Tag @param {Tag} tag @param {string} [text] */
  function node(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }
  /** @param {readonly string[]} rows */
  function list(rows) {
    if (!rows.length) return node('p', words.empty);
    const ul = node('ul');
    ul.append(...rows.map(text => node('li', text)));
    return ul;
  }
  /** @param {string} title @param {...HTMLElement} content */
  function section(title, ...content) {
    const element = node('section');
    element.append(node('h3', title), ...content);
    return element;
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
  const feed = node('div');
  /** @param {ReturnType<MemoryBook['view']>['recent']} days */
  function showRecent(days) {
    if (!days.length) feed.replaceChildren(list([]));
    else feed.replaceChildren(...days.map(({ day, events }) => {
      const group = node('div');
      group.append(node('h4', fillCopy(words.day, { day })), list(events.map(row => row.text)));
      return group;
    }));
  }
  const view = book.view({ filter, nowMinute });
  showRecent(view.recent);
  picker.addEventListener('change', () => showRecent(book.view({ filter: /** @type {Filter} */ (picker.value), nowMinute }).recent));
  const agreements = groups.map(group => {
    const section = node('div');
    const rows = view.agreements.filter(row => row.status === group).map(row => {
      if (group !== 'ongoing') return row.text;
      const remaining = row.minutesLeft === null ? words.unknownDeadline
        : fillCopy(words.remaining, { minutes: row.minutesLeft });
      return row.text + ' ' + remaining;
    });
    section.append(node('h4', words.statuses[group]), list(rows));
    return section;
  });
  const people = view.people.map(row => {
    const identity = row.lastIdentity;
    const interaction = row.lastInteraction;
    return [
      row.text,
      identity ? fillCopy(words.identity, { time: timeText(identity.at, words), identity: identity.identity }) : '',
      interaction ? fillCopy(words.lastInteraction, {
        time: timeText(interaction.at, words), interaction: interaction.interaction,
      }) : words.noInteraction,
    ].filter(Boolean).join(' ');
  });
  container.replaceChildren(
    node('h2', words.title),
    section(words.recent, pickerLabel, feed),
    section(words.people, list(people)),
    section(words.places, list([...view.places, ...view.prices].sort(newest).map(row => row.text))),
    section(words.agreements, ...agreements),
  );
}
