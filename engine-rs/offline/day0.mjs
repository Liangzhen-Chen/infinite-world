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


// 只统计离线测试的候选条件。此信息不进入菜单、引擎或居民投影。
const stock = lot => lot.loose && lot.spendable && lot.qty !== '0' && lot.place === null && data.items[lot.resource]?.trade;
const carriers = data.inventory.filter(lot => data.residents[lot.owner] && stock(lot));
const profile = lots => [...new Set(lots.map(l => l.resource))].sort().map(k =>
  [k, lots.filter(l => l.resource === k).length, data.items[k].medium]);
const lodges = new Set(Object.values(data.homes).flat());
console.error('TRADE-CANDIDATES', JSON.stringify({
  live:profile(carriers), avatar:profile(Object.values(data.templates).flatMap(row => Object.values(row).flatMap(t => t.lots.filter(stock)))),
  shared:Object.values(data.residents).filter(r => lodges.has(r.place)).length,
  markets:[...new Set(Object.values(data.residents).map(r => r.market))],
  wants:Object.values(data.residents).filter(r => r.wants.length).length,
  common:profile(data.inventory.filter(l => l.loose && l.spendable && l.place !== null && data.items[l.resource]?.trade)),
}));
