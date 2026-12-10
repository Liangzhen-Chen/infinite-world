// 静待重塑的「中途停下」要传到入口回应（12-09 盲审 Q1-1）：真实引擎与真实动作，不 mock。
// 现场原料从有到无 → 这一段提前停、回应带 stoppedByWatch；本来就没有现场料 → 照常等到日界、不带。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const DAY = 1440;
const RIVER = 'loc_water_river_dahe';
// 干粮只带这么多：河边水不会断，干料按现场上限一拍就吃完，远不够一副身体所需。
const GRAMS = 500;
const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

test('现场原料耗尽：这一段提前停并带 stoppedByWatch；之后无料可用的静待照常走到日界、不带', async () => {
  const saveRoot = testTempRoot('reshape-stop-'); ROOTS.push(saveRoot);
  const g = await init(express.Router(), { saveRoot });
  assert.equal(g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, true);
  const me = controlledEntities(g.engine, g.state)[0];
  const home = accountsOf(g.engine, g.state, me).find((a) => a.resource === 'res_oats' && a.balance > GRAMS && lotSpot(g.engine, g.state, a.account));
  assert.ok(home, '前提：住处有足够的口粮');
  assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: me, account: home.account, qty: GRAMS, direction: 'stowdir_pick' }] }).ok, true);
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: me, to: RIVER }] }).ok, true);
  assert.equal(g.submitProposal({ effects: [{ op: 'destroy', entity: me }] }).ok, true);

  const wait = () => g.act({ act: 'act_await_reshape', slots: {}, numbers: {} });
  const toDayEnd = () => DAY - (g.state.clock.minute % DAY);

  const full = toDayEnd();
  const first = wait();
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(first.stoppedByWatch, true);
  assert.ok(first.advancedMinutes > 0 && first.advancedMinutes < full, `应早于日界停下：${first.advancedMinutes}/${full}`);

  const rest = toDayEnd();
  const second = wait();
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.equal(second.stoppedByWatch, undefined, '自然到时不带');
  assert.equal(second.advancedMinutes, rest);
});
