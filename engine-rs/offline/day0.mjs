// 创世器只在离线构建时运行。不要从宿主或常驻进程导入本文件。
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Router } from 'express';
import { init } from '../../server-plugin/index.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { county } from './county.mjs';

const root = new URL('../../world/', import.meta.url);
const out = new URL('../target/day0/', import.meta.url);
const sha = data => createHash('sha256').update(data).digest('hex');
function files(dir = '') {
  return readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap(entry => {
    const name = dir + entry.name;
    if (entry.isDirectory()) return files(name + '/');
    if (!entry.isFile()) throw Error('世界目录中有非常规文件');
    return [name];
  });
}

const paths = files().sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
const worldDigest = sha(paths.map(path => sha(readFileSync(new URL(path, root))) + '  ' + path + '\n').join(''));
const game = await init(Router());
const { engine, state } = game;
const opening = game.menu(null).affordances;
const initialState = structuredClone(state);
const data = county(game, opening);
const payload = canonical({ opening, state: initialState, county: JSON.parse(JSON.stringify(data,
  (_, value) => typeof value === 'bigint' ? value.toString() : value)) });
const manifest = {
  schema: 'county-day0', version: 1, wireVersion: engine.docData.wire.version,
  seed: state.genesis.worldSeed, worldDigest, stateDigest: sha(payload)
};
mkdirSync(out, { recursive: true });
writeFileSync(new URL('state.json', out), payload);
writeFileSync(new URL('manifest.json', out), canonical(manifest));
console.error('Day-0', manifest);
console.error('自主居民', Object.keys(data.residents).length, '地点', Object.keys(data.places).length);
for (const key of ['templates', 'sources', 'recipes', 'phases', 'inventory']) {
  console.error(key, JSON.stringify(data[key], (_, v) => typeof v === 'bigint' ? String(v) : v).slice(0, 990));
}
