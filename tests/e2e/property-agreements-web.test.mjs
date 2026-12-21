import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { express } from '../support/express.mjs';
import { startHost, view, stateAt } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { connect } from '../../engine-rs/bridge.mjs';
import { mountClient } from '../../tools/host/transport/client-route.mjs';
import { createRouterCaps, routes } from '../../tools/host/transport/router.mjs';

const repo = new URL('../../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, repo), 'utf8'));
const route = read('world/display/client-route.json');
const {county:c} = read('engine-rs/target/day0/state.json');
const purposes = read('world/ontology/dimensions/_vocab.json').families.purpose.entries;
const carried = (v, resource) => v.self.carried.filter(l => l.resource === resource && purposes[l.purpose].spendable).reduce((n,l) => n + Number(l.balance), 0);
const numbers = {qty:2, reward:1, duration:30, minutes:30};

test('真实网页以开局实物锁款撤约，接约交割，再出售原件', async t => {
  const root = testTempRoot('agreement-web-');
  const {base,close} = await startHost({saveRoot:root});
  t.after(async () => { await close(); removeTempRoot(root); });
  const browser = await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL || 'chrome'});
  t.after(() => browser.close());
  const errors = [];
  const open = async url => {
    const page = await browser.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const V = async () => (await view(url)).json;
    const reload = async () => {
      await page.goto(url + '/' + route.mount + '/');
      await page.locator('form[data-action]').first().waitFor();
    };
    await reload();
    const submit = async (act, targets={}, amounts={}) => {
      const card = page.locator('form[data-code="' + act + '"]');
      for (const [key,code] of Object.entries(targets)) {
        const select = card.locator('select[data-code="' + key + '"]');
        const value = await select.locator('option[data-code="' + code + '"]').first().getAttribute('value');
        assert.ok(value !== null);
        await select.selectOption(value);
      }
      for (const [key,n] of Object.entries(amounts)) await card.locator('input[data-code="' + key + '"]').fill(String(n));
      const request = page.waitForResponse(r => r.url() === url + '/menu' && r.request().postDataJSON().payload === 'act');
      await card.locator('button[type="submit"]').click();
      const response = await request;
      const answer = await response.json();
      assert.equal(answer.result,'ok',JSON.stringify(answer));
      await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
      t.diagnostic(JSON.stringify(response.request().postDataJSON()));
    };
    return {submit, reload, V};
  };

  const avatar = await open(base);
  await avatar.submit('act_choose_origin');
  const v = await avatar.V();
  const coin = v.self.carried.find(l => c.items[l.resource].medium).resource;
  const good = v.self.carried.find(l => !c.items[l.resource].medium && Number(l.balance) >= 2).resource;
  const before = carried(v,coin);
  await avatar.submit('act_obligation_post',{goods:coin,want:good},numbers);
  const locked = await avatar.V();
  assert.equal(carried(locked,coin),before - 1);
  assert.equal(locked.self.carried.filter(l=>l.resource===coin && l.purpose===c.parameters.escrow)
    .reduce((n,l)=>n+Number(l.balance),0),1);
  await avatar.submit('act_obligation_cancel');
  assert.equal(carried(await avatar.V(),coin),before);
  const held = (await avatar.V()).menu.find(m => m.direction === 'doff').slots.goods[0];
  await avatar.submit('act_stow_doff',{goods:held});
  await avatar.submit('act_offer_post',{goods:held,want:coin},{qty:1,wantQty:1,minutes:30});
  const st = await stateAt(base);
  const listing = Object.values(st.offers).find(o=>o.maker===v.self.subject);
  assert.equal(listing.give,held);
  const worn = v.self.holdings.find(e=>e.template===c.items[held].item);
  assert.equal(st.ledger.goods[v.self.subject][listing.from].instance,worn.subject);

  // 两个居民各自用一张真实网页。由宿主固定席位，浏览器不能在请求体切换主体。
  const paid = id => c.inventory.some(l => l.owner === id && l.resource === coin && l.spendable && Number(l.qty) >= 2);
  const people = Object.keys(c.residents).filter(paid);
  const family = people.map(id => people.filter(peer => c.residents[id].place === c.residents[peer].place &&
    c.residents[id].body.household.some(h => c.residents[peer].body.household.includes(h))))
    .find(ids => ids.length >= 2);
  assert.ok(family);
  const [worker,issuer] = family;
  const rpc = connect(root);
  t.after(() => rpc.close());
  const {wire,maxBodyBytes} = await rpc.call('createSession',{seats:[worker,issuer]});
  const app = express();
  app.use(express.json());
  for (const seat of [worker,issuer]) {
    const router = express.Router();
    const {requestCap,replyCap} = createRouterCaps(router);
    requestCap.on(routes.menu,async (raw,reply) => {
      /** @type {{payload:string}} */
      const body = requestCap.narrow(wire,'wire-up-menu-v1',raw);
      const result = await rpc.call(body.payload === 'ui' ? 'snapshot' : 'act', {route:'menu',body,seat});
      replyCap.postReply(reply,result);
    },() => ({wire,maxBodyBytes}));
    mountClient(router,route,path => {
      try { return readFileSync(new URL(path,repo)); } catch { return null; }
    });
    app.use('/' + seat,router);
  }
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => { server.closeAllConnections();server.close(); });
  const address = 'http://127.0.0.1:' + server.address().port + '/';
  const a = await open(address+worker);
  const b = await open(address+issuer);
  const pick = (await a.V()).menu.find(m => m.direction === 'pick');
  const food = pick.slots.goods.find((r,i) => c.items[r].trade && Number(pick.notes.goods[i].qty) >= 2 && !c.items[r].medium);
  const piece = pick.slots.goods.find(r => c.items[r].trade && Object.keys(c.items[r].fits).length);
  assert.ok(food && piece && food !== piece);
  await a.submit(pick.act,{goods:food},{qty:2});
  await a.submit(pick.act,{goods:piece},{qty:1});
  const start = await a.V();
  const initial = carried(start,coin);
  const paidBefore = carried(await b.V(),coin);
  const instance = start.self.holdings.find(h => h.template === c.items[piece].item).subject;
  await b.reload();
  await b.submit('act_obligation_post',{goods:coin,want:food},numbers);
  await a.reload();
  await a.submit('act_obligation_accept');
  await a.submit('act_obligation_fulfill',{goods:food});
  assert.equal(carried(await a.V(),coin),initial+1);
  assert.equal(carried(await b.V(),coin),paidBefore-1);
  assert.equal(carried(start,food)-carried(await a.V(),food),2);
  await a.submit('act_offer_post',{goods:piece,want:coin},{qty:1,wantQty:1,minutes:30});
  await b.reload();
  await b.submit('act_offer_accept');
  assert.equal(carried(await a.V(),coin),initial+2);
  assert.equal(carried(await b.V(),coin),paidBefore-2);
  assert.equal((await a.V()).self.holdings.filter(h => h.subject===instance).length,0);
  assert.equal((await b.V()).self.holdings.filter(h => h.subject===instance).length,1);
  const save = op => rpc.call('act',{route:'menu',seat:worker,body:{payload:'act',save:op,saveSlot:1}});
  for (const op of ['save','load']) assert.equal((await save(op)).result,'ok');
  assert.equal((await b.V()).self.holdings.filter(h => h.subject===instance).length,1);
  assert.deepEqual(errors,[]);
});
