// 029-G：大地图群系配色。世界数据里出现的每个群系都须在 client/layout.json 登记颜色（31 郡加新群系漏登记时这里先红）；
// 万一画到未登记的群系，paintMap 走既有兜底色、不抛错。画布只记笔画，画图走 paintMap 的真实路径。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paintMap } from '../../client/landscape.mjs';

const read = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
const LAYOUT = read('client/layout.json');
const BIOMES = read('world/geo/biomes.json');
const HEX = /^#[0-9a-f]{6}$/i;

test('世界数据里用到的每个群系在 layout.json atlas.biome 都有合法 #rrggbb 颜色', () => {
  /** @type {Set<string>} */
  const used = new Set();
  for (const loc of Object.values(BIOMES.locations)) for (const id of /** @type {any} */ (loc).biome) used.add(id);
  assert.ok(used.size > 0, '世界数据里应有群系');
  const missing = [...used].filter((id) => !HEX.test(String(LAYOUT.atlas.biome[id]?.color)));
  assert.deepEqual(missing, [], '这些群系没有登记合法颜色');
});

/** 县图上铺几格地块，记下每格底色渐变的起始色。 @param {Array<{x: number, y: number, z: number, cover: string[], wet?: boolean}>} tiles */
function fills(tiles) {
  /** @type {string[]} */
  const starts = [];
  const pen = {
    setTransform() {}, fillRect() {}, closePath() {}, fill() {}, ellipse() {}, save() {}, restore() {}, rect() {}, clip() {},
    translate() {}, rotate() {}, fillText() {}, beginPath() {}, lineTo() {}, stroke() {}, drawImage() {},
    createLinearGradient: () => ({ addColorStop(/** @type {number} */ at, /** @type {string} */ c) { if (at === 0) starts.push(c); } }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const canvas = { clientWidth: 320, clientHeight: 200, width: 0, height: 0, getContext: () => pen, cloneNode: () => canvas };
  const view = { offers: [], spatial: { side: 8, settlement: { districts: [], buildings: [], tiles: [] },
    county: { tiles, roads: [], towns: [{ id: 'a', pos: { x: 0, y: 0 } }, { id: 'b', pos: { x: 100, y: 16 } }] } } };
  const theme = { ...LAYOUT.atlas, name: (/** @type {string} */ id) => id };
  paintMap(/** @type {any} */ (canvas), view, 'county', null, theme, 1);
  return starts;
}

test('未登记群系（含干湿、高低不同的地块）走兜底色不抛错；已登记群系照登记色画', () => {
  const known = Object.keys(LAYOUT.atlas.biome);
  const strange = [
    { x: 0, y: 0, z: 0, cover: ['biome_test_desert'] },
    { x: 8, y: 0, z: 900, cover: ['biome_test_desert'] },
    { x: 16, y: 0, z: 10, cover: ['biome_test_marsh'], wet: false },
    { x: 24, y: 0, z: 10, cover: ['biome_test_marsh'], wet: true },
  ];
  const ours = known.map((id, i) => ({ x: i * 8, y: 8, z: 0, cover: [id] }));
  const got = fills([...strange, ...ours]);
  assert.equal(got.length, strange.length + ours.length);
  for (const c of got.slice(0, strange.length)) assert.match(c, HEX);
  assert.deepEqual(got.slice(strange.length), known.map((id) => LAYOUT.atlas.biome[id].color));
});
