import { failureDetails, saveCases } from '../support/save-evidence.mjs';

const location = '(?:none:0|(?:smoke|public|wire|temp|bridge|offline|evidence):[1-9]\\d{0,4})';
const failure = new RegExp(`^SVE error (\\d{1,2}) (\\d{1,2}) (${location}) (exception|type|value|length)$`);
const rustReject = /^G7_SAVE_REJECT entry=(restore|inspect|save|import) stage=(package-size|package-encoding|package-header|identity|slot|block-decode|state-decode|snapshot-envelope|snapshot-input|birth-record|population|household|restore-rows|restore-indexes|actor-body|actor-state|actor-activity|opening-witness|observation-witness|agreement-witness|sequence-order|invariant-unknown|reencode|seat|inspect-read|save-pack|save-write)$/;

export default async function* report(source) {
  const id = process.env.SAVE_EVIDENCE_CASE;
  if (!Object.hasOwn(saveCases, id)) return;
  const { name, phases } = saveCases[id];
  const cleanupStart = phases.length - 1;
  const pending = { 'test:stdout': '', 'test:stderr': '' };
  let active = 0;
  let started = 0;
  let last = 0;
  let errors = 0;
  let probes = 0;
  let byteSummary = 0;
  let equalBytes = false;
  let valid = true;
  let pass = 0;
  let fail = 0;
  let skip = 0;
  let extra = 0;
  let eventError;

  yield `SVE reporter ${id}\n`;
  for await (const { type, data } of source) {
    if (type === 'test:interrupted') valid = false;
    if (type === 'test:pass' || type === 'test:fail') {
      if (data.name === name) {
        if (data.skip || data.todo) skip++;
        else if (type === 'test:pass') pass++;
        else {
          fail++;
          eventError ??= data.details?.error;
        }
      } else if (!data.skip && !data.todo) {
        extra++;
        if (type === 'test:fail') eventError ??= data.details?.error;
      }
    }
    if (!Object.hasOwn(pending, type)) continue;
    const rows = (pending[type] + data.message).split('\n');
    pending[type] = rows.pop();
    for (const raw of rows) {
      const row = raw.replace(/\r$/, '');
      if (type === 'test:stderr') {
        if (row === 'SVE stderr-probe') {
          probes++;
          yield `${row}\n`;
        } else if (rustReject.test(row)) {
          yield `SVE reject ${row}\n`;
        }
        continue;
      }
      if (!row.startsWith('SVE ')) continue;
      const checkpoint = /^SVE (begin|ok) ([1-9]\d?)$/.exec(row);
      const error = failure.exec(row);
      const bytes = /^SVE bytes (same|different) (zero|one|many)$/.exec(row);
      if (checkpoint) {
        const phase = Number(checkpoint[2]);
        if (phase > phases.length) {
          valid = false;
          continue;
        }
        if (checkpoint[1] === 'begin') {
          const expected = errors && started < cleanupStart ? cleanupStart : started + 1;
          if (active || phase !== expected) valid = false;
          active = started = phase;
        } else {
          if (active !== phase) valid = false;
          last = phase;
          active = 0;
        }
        yield `${row}\n`;
      } else if (error) {
        const [phase, prior] = [Number(error[1]), Number(error[2])];
        if (phase > phases.length || prior > phases.length || phase !== active || prior !== last) {
          valid = false;
          continue;
        }
        errors++;
        active = 0;
        yield `${row}\n`;
      } else if (bytes && id === 'bytes' && phases[active - 1] === 'compare') {
        byteSummary++;
        equalBytes = bytes[1] === 'same' && bytes[2] === 'zero';
        yield `${row}\n`;
      } else {
        valid = false;
      }
    }
  }

  if (eventError && !errors) {
    const { site, difference } = failureDetails(eventError);
    yield `SVE fallback ${active} ${last} ${site} ${difference}\n`;
  }
  const capture = valid && probes === 1 && !active && !Object.values(pending).some(s => s.startsWith('SVE '));
  const complete = capture && pass === 1 && fail === 0 && skip === 0 && extra === 0 && !errors &&
    last === phases.length && (id !== 'bytes' || (byteSummary === 1 && equalBytes));
  const count = value => value > 1 ? 'many' : String(value);
  yield `SVE result ${id} pass=${count(pass)} fail=${count(fail)} skip=${count(skip)} extra=${count(extra)} capture=${capture ? 'ok' : 'incomplete'} complete=${complete ? 'yes' : 'no'}\n`;
}
