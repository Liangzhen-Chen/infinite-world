import { Router } from 'express';
import { init } from '../../server-plugin/index.mjs';
const g = await init(Router());
const [opening] = g.menu(null).affordances;
const log = (label, val, max = 500) => console.error(label + ' ' + JSON.stringify(val).slice(0, max));
log('opening', opening, 1800);
for (const [name, ids] of Object.entries(opening.slots)) log(name, ids.length);
for (const lodge of opening.slots.lodge.keys()) {
  if (g.act({ act: opening.act, slots: { species: 0, origin: 0, place: 0, lodge }}).ok) break;
}
const view = g.menu(null);
if (!view.self) throw Error('no opening');
log('menu', view.affordances, 3000);
log('people', Object.keys(g.state.minds).length);
for (const [name, row] of Object.entries(g.state)) log(name, row, 300);
log('self', view.self, 1500);
log('now', view.now);
log('here', view.here);
log('scene', view.scene);
