// 三方模型族判据（唯一一处；SLIM-1B-A 从已删的 card-archive.mjs 原样搬出）：dispatch 派前核 --role 族用。
// 角色、小节、字段名一律从 tools/accept/card-rules.md 的键值行读，本文件不另抄一份。

export const CARD_RULES_DOC = 'tools/accept/card-rules.md';

// 族表只此一处，判断里不另写关键字：模型字段里含哪个家族就归一成哪个；一个都没命中时原样小写去空白。
export const MODEL_FAMILIES = [
  ['deepseek', 'deepseek'],
  ['haiku', 'claude-haiku'],
  ['sonnet', 'claude-sonnet'],
  ['opus', 'claude-opus'],
  ['gemini', 'gemini'],
];
export function modelFamilies(text) {
  const t = String(text || '').toLowerCase();
  const hit = MODEL_FAMILIES.filter(([word]) => t.includes(word)).map(([, family]) => family);
  if (hit.length) return [...new Set(hit)];
  const rest = t.replace(/\s+/g, '');
  return rest ? [rest] : [];
}

const list = (v) => String(v).split('、').map((x) => x.trim()).filter(Boolean);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 读规矩文件里的三方键（「- 键：值」行）；缺键返回 { error }。
export function loadPartyRules(docText) {
  const kv = {};
  for (const l of docText.split(/\r?\n/)) {
    const m = /^- ([^：]+)：(.*)$/.exec(l);
    if (m && kv[m[1].trim()] === undefined) kv[m[1].trim()] = m[2].trim();
  }
  for (const k of ['三方小节', '三方角色', '三方角色字段', '三方模型字段', '三方标识字段']) {
    if (kv[k] === undefined) return { error: `规矩文件缺「${k}」` };
  }
  return {
    party: {
      section: kv['三方小节'], roles: list(kv['三方角色']), roleField: kv['三方角色字段'],
      modelField: kv['三方模型字段'], idField: kv['三方标识字段'],
    },
  };
}

function sectionsOf(text) {
  const map = new Map();
  let cur = null;
  for (const l of text.split(/\r?\n/)) {
    const m = /^## +(.+?)\s*$/.exec(l);
    if (m) { cur = m[1]; if (!map.has(cur)) map.set(cur, []); continue; }
    if (cur !== null) map.get(cur).push(l);
  }
  return map;
}

function parseItems(lines) {
  const items = [];
  for (const l of lines) {
    const m = /^\s{0,3}(?:[-*+]|\d+[.)])\s+(.*)$/.exec(l);
    if (m) items.push(m[1]);
    else if (l.trim() && items.length) items[items.length - 1] += ` ${l.trim()}`;
  }
  return items;
}

function fieldValues(item, names) {
  const hits = [];
  for (const name of names) {
    const m = new RegExp(`(^|[^\\u4e00-\\u9fffA-Za-z0-9])${esc(name)}\\**\\s*[:：]`).exec(item);
    if (m) hits.push({ name, start: m.index + m[1].length, valueAt: m.index + m[0].length });
  }
  const out = {};
  for (const h of hits) {
    const next = hits.filter((o) => o.start > h.start).map((o) => o.start);
    out[h.name] = item.slice(h.valueAt, next.length ? Math.min(...next) : undefined).trim();
  }
  return out;
}

// 写码族与出题族不相交，每个审卡族不在两者并集里；审卡多轮之间可同族。某角色没登记模型也报（无从核对）。
export function modelFamilyReasons(rules, models, file, section) {
  const p = rules.party;
  const [writer, tester, ...reviewers] = p.roles;
  const fams = (role) => new Set(models[role] || []);
  const wf = fams(writer); const tf = fams(tester); const rf = new Set(reviewers.flatMap((r) => [...fams(r)]));
  const reasons = [];
  for (const role of p.roles) if (!(models[role] || []).length) reasons.push(`${file}「${section}」${role}的${p.modelField}为空，无法核对模型族`);
  const same = [...wf].filter((x) => tf.has(x));
  if (same.length) reasons.push(`${file}「${section}」写码与出题的模型族相同（${same.join('、')}），三方族须互不相同`);
  const clash = [...rf].filter((x) => wf.has(x) || tf.has(x));
  if (clash.length) reasons.push(`${file}「${section}」审卡与写码或出题的模型族相同（${clash.join('、')}），三方族须互不相同`);
  return reasons;
}

// 从派卡.md 的三方标识里取各角色登记的模型族；读不到小节返回 null。
export function partyModelFamilies(rules, readFile) {
  const p = rules.party;
  const [file, section] = p.section.split('/');
  const text = readFile(file);
  if (text === null || text === undefined) return null;
  const body = sectionsOf(text).get(section);
  if (!body) return null;
  const names = [p.roleField, p.idField, p.modelField];
  const clean = (s) => (s || '').replace(/[\s；;，,。.]+$/, '');
  const models = {};
  for (const item of parseItems(body)) {
    const v = fieldValues(item, names);
    const role = clean(v[p.roleField]);
    if (!p.roles.includes(role)) continue;
    models[role] = [...(models[role] || []), ...modelFamilies(clean(v[p.modelField]))];
  }
  return { file, section, models };
}
