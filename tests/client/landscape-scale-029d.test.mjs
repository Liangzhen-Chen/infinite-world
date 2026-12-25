// 三十一郡的点数会超过一次函数调用能收的参数个数。画布只记笔画，画图走 paintMap 的真实路径。
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintMap } from '../../client/landscape.mjs';

const MANY = 200_000;
const SIDE = 384, SPAN = 768;
const theme = { biome: {}, markets: [], wells: [], name: (/** @type {string} */ id) => id };

/** @returns {any} */
function sheet() {
  /** @type {number[]} 每一笔折线的点数 */
  const strokes = [];
  /** @type {any[][]} */
  const images = [];
  /** @type {any[]} */
  const papers = [];
  let points = 0;
  const gradient = { addColorStop() {} };
  const pen = {
    setTransform() {}, fillRect() {}, closePath() {}, fill() {}, ellipse() {}, save() {}, restore() {}, rect() {}, clip() {},
    translate() {}, rotate() {}, fillText() {},
    beginPath() { points = 0; }, lineTo() { points++; }, stroke() { strokes.push(points); },
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    drawImage(/** @type {any[]} */ ...args) { images.push(args.slice(1)); },
  };
  const canvas = {
    clientWidth: 320, clientHeight: 200, width: 0, height: 0, getContext: () => pen,
    cloneNode() { const paper = sheet().canvas; papers.push(paper); return paper; },
  };
  return { canvas, strokes, images, papers };
}
const blank = { settlement: { districts: [], buildings: [], tiles: [] }, side: SIDE };
/** @param {object} county */
const map = county => ({ offers: [], spatial: { ...blank, county: { tiles: [], roads: [], towns: [], ...county } } });
/** @param {any} drawn 画面四角对回世界坐标，相机的中心与缩放都在里面 */
const corners = drawn => [[0, 0], [320, 0], [0, 200], [320, 200]].map(([x, y]) => drawn.from(x, y));

/** 前四点定出范围，其余都落在范围以内。 @param {number} n @param {number} step */
const spread = (n, step) => {
  const far = 499 * step;
  return [[-far, -far], [far, -far], [-far, far], [far, far],
    ...Array.from({ length: n - 4 }, (_, i) => [(i % 500) * step, Math.floor(i / 500) * step])];
};

test('二十万个聚落照样定出县图视角，范围相同则视角与小样本相同', () => {
  const view = (/** @type {number} */ n) => corners(paintMap(sheet().canvas,
    map({ towns: spread(n, SIDE).map(([x, y], i) => ({ id: 't' + i, pos: { x, y } })) }), 'county', null, theme, 1));
  assert.deepEqual(view(MANY), view(4));
});

test('二十万格地势照样铺底，底图尺寸与位置同小样本', () => {
  const towns = [{ id: 'a', pos: { x: 0, y: 0 } }, { id: 'b', pos: { x: 99 * SPAN, y: 50 * SPAN } }];
  const paint = (/** @type {number} */ n) => {
    const s = sheet();
    const relief = spread(n, SPAN).map(([x, y], i) => [x, y, i < 4 ? i * 100 : i % 300]);
    const seen = corners(paintMap(s.canvas, map({ towns, backdrop: { span: SPAN, relief, water: [] } }), 'county', null, theme, 1));
    return { seen, images: s.images, size: s.papers.map((/** @type {any} */ p) => [p.width, p.height]) };
  };
  const many = paint(MANY);
  assert.deepEqual(many, paint(4));
  assert.deepEqual(many.size, [[999, 999]]);
});

test('二十万点的长路一笔画完，一个点不少', () => {
  const s = sheet();
  const points = Array.from({ length: MANY }, (_, i) => ({ x: i, y: i % 7 }));
  paintMap(s.canvas, map({ towns: [{ id: 'a', pos: points[0] }], roads: [{ to: 'b', points }] }), 'county', null, theme, 1);
  assert.deepEqual(s.strokes, [MANY, MANY]);
});

test('二十万格水面的聚落照样画街景', () => {
  const tiles = Array.from({ length: MANY }, (_, i) => ({ x: (i % 500 + 9) * SIDE, y: Math.floor(i / 500) * SIDE, z: 0, wet: true, cover: [] }));
  const view = { offers: [], here: null, scene: { people: [] }, spatial: { ...blank, settlement: { ...blank.settlement, tiles }, county: {} } };
  const pose = { x: 0, y: 0, stride: 0 };
  const drawn = paintMap(sheet().canvas, view, 'street', pose, theme, 1);
  assert.deepEqual(drawn.from(160, 100), { x: pose.x, y: pose.y });
});
