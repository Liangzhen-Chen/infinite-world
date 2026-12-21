// 用冻结引擎的装配结果编译静态索引，物化只做一次。所有数值在此保留原定点精度。
import { readFileSync } from 'node:fs';
import {evaluateRX,rxChildren} from '../../server-plugin/kernel/rx.mjs';
import {T,GRAMMAR_TOKENS} from '../../server-plugin/kernel/handles.mjs';
import {readApplicable} from '../../server-plugin/rules/item/aggregate.mjs';
import {entitledHolders} from '../../server-plugin/rules/place/reach.mjs';
import {growthProfiles} from '../../server-plugin/rules/place/regrowth.mjs';
import {growth} from './growth.mjs';
import {carryInputs,motionProfile} from './motion.mjs';
import { matchPaths, kindOfEntity } from '../../server-plugin/kernel/storage.mjs';
import { clone } from '../../server-plugin/kernel/bytes.mjs';
import { dim, dimOrNull, presentEntries, lookupCurve } from '../../server-plugin/kernel/dimensions.mjs';
import { parseNumberType } from '../../server-plugin/kernel/validate/types.mjs';
import { workInputs } from '../../server-plugin/rules/body/work.mjs';
import { headerOf, SPECIES_KIND } from '../../server-plugin/rules/body/body-plan.mjs';
import { membersOf } from '../../server-plugin/rules/skill/table.mjs';
import { fixedUnits, fixedUnits8, fixedScale, fixedMultiply } from '../../server-plugin/kernel/det-math.mjs';
import { createLogBook } from '../../server-plugin/kernel/save.mjs';
import { REGISTERED_CODES } from '../../server-plugin/kernel/errors.mjs';
import { runTransaction, submitProposal } from '../../server-plugin/kernel/transaction.mjs';
import { ruleValue, ruleRow, unitMultiple } from '../../server-plugin/rules/load/registry.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8, stageMarks8 } from '../../server-plugin/rules/status/urge.mjs';
import { stomachRoom8 } from '../../server-plugin/rules/status/stomach.mjs';
import { loadOf, moveSpeedOf } from '../../server-plugin/rules/body/load.mjs';
import { supplyOfSpecies, intakeVolumes } from '../../server-plugin/rules/body/edible.mjs';
import { bodyOf, bodyView } from '../../server-plugin/rules/body/body.mjs';
import { landCell, placeOf, zoneAt, needsGrant } from '../../server-plugin/rules/place/zone.mjs';
import { cellKey } from '../../server-plugin/rules/place/footprint.mjs';
import { regionCellCenter, regionCellRep, surfaceAt, cellClassAt, onWaterAt, groundStoreyAt } from '../../server-plugin/rules/place/heightfield.mjs';
import { landSeedKey } from '../../server-plugin/rules/travel/position.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { homePlaceOf, commonKnowledge } from '../../server-plugin/rules/social/observer.mjs';
import { holdingsOf, holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { accountsOf, physicalItemOf, lotSpot, isLoose, isSpendable, isMedium, resourceRow } from '../../server-plugin/rules/economy/ledger.mjs';
import { provisionHome } from '../../server-plugin/rules/gen/provision.mjs';
import { bufferDays8, marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { drawnAt, drawPointsAt, heapAvailable, vesselHolds } from '../../server-plugin/rules/place/resource-field.mjs';
import { inputGroups, outputRows, fixedToolsAt } from '../../server-plugin/rules/item/craft.mjs';
import { idStem } from '../../server-plugin/rules/lifecycle/terminate.mjs';
import { breakPieces } from '../../server-plugin/rules/item/wear.mjs';
import { resourceOfItem } from '../../server-plugin/rules/social/outfit.mjs';
import { minutesPerDay, calendarFrom, calendarCycle } from '../../server-plugin/rules/time_env/calendar.mjs';
import { cellOf, localPhase } from '../../server-plugin/rules/time_env/season.mjs';

const map = (keys, fn) => Object.fromEntries(Array.from(keys, key => [key, fn(key)]));
function safe(n) {
  const value = Number(n);
  if (n === null || !Number.isSafeInteger(value)) throw Error('数值不在安全整数范围内 ' + n);
  return value;
}
const fixed = n => safe(fixedUnits(n));
const precise = n => safe(fixedUnits8(n));

export function county(game, opening) {
  const { engine: e, state: s } = game;
  const at = s.clock.minute;
  const rule = (code, key) => ruleValue(e.docData, code, key);
  const tree = e.bake.placeTree;
  const vocab = name => e.vocab.families[name].entries;
  const prop = (kind, id, key) => dimOrNull(e, s, kind, id, key)?.value ?? null;
  const place = (id, key) => prop(tree.kind, id, key);
  const [choice] = opening;
  const { slots } = choice;
  const town = id => governorOf(e, s, id)?.org ?? null;
  const seat = id => {
    const org = town(id);
    return org === null ? null : prop('org', org, 'seat');
  };
  const homes = map(slots.place, where => slots.lodge.filter(h => town(h) !== null && town(h) === town(where)));
  const first = slots.place.find(id => homes[id].length);
  const sample = { place: slots.place.indexOf(first), lodge: slots.lodge.indexOf(homes[first][0]), origin: 0, species: 0 };
  const pristine = clone(s);
  const result = game.act({ act: choice.act, slots: sample });
  if (!result.ok) throw Error(JSON.stringify(result));
  const view = game.menu(null);
  const avatar = view.self.subject;
  const gait = rule('travel', 'localTripGait');
  const motion = new Map(), carry = rule('body','carry');
  const instancePrefix = rule('economyLedger', 'account').instanceLotPrefix;
  const curve = rows => rows.map(([x, y]) => [fixed(x), fixed(y)]);
  const skillNames = Object.keys(e.registry.tables.get('skill').rows);
  const skill = (id,key) => dim(e,null,'skill',id,key).value;
  const weights = map(skillNames, name=>skill(name,'capabilityWeights'));
  const factors = (state,id) => map(skillNames, name=>{
    const factor = workInputs(e,state,id,{capabilityWeights:weights[name],attrWeights:{}}).capabilityFactor;
    return factor.known ? fixed(Math.max(rule('skill','bodyFloor'),factor.value)) : null;
  });
  const person = (state, id) => {
    const body = bodyOf(e, state, id);
    const load = loadOf(e, state, id);
    const speed = moveSpeedOf(e, state, id, gait);
    const edges = holdingsOf(e, state, id);
    const {houses:household,grants} = entitledHolders(e,state,id);
    const needs = needCourses(e, state, id, at).map(({ row, awake, asleep, r, s }) => {
      const feel = perceivedAt8(e, state, id, row);
      return {
        id: row.id, status: row.status, awake: safe(awake), asleep: safe(asleep), reserve: safe(r),
        severity: safe(s), marks: stageMarks8(e, state, row).map(safe),
        feel: feel === null ? null : safe(feel), overflow: row.overflowTo, store: safe(row.store8),
        lethal: row.lethal8 === null ? null : safe(row.lethal8), revive: row.revive8 === null ? null : safe(row.revive8)
      };
    });
    if (!load.loadCapacityKg.known || !speed.known || load.speedFactor.value !== 1) {
      throw Error('开局速度缺值或已受负重影响 ' + id + JSON.stringify({ load, speed }));
    }
    if(!motion.has(body.speciesId))motion.set(body.speciesId,motionProfile(e,state,body,needs,gait,carry,safe,weights));
    const {axes,values}=motion.get(body.speciesId);
    const index=axes.reduce((i,a)=>{
      const n=needs[a.index];
      if(n.status!==a.status)throw Error('行动能力的需要索引不匹配 '+id);
      return i*(a.floors.length+1)+(n.severity>0?a.floors.findLastIndex(x=>x<=n.severity)+1:0);
    },0);
    const mass=fixedUnits(bodyView(e,state,id).massKg.value);
    const capacity=carryInputs(e,state,id,body,carry).reduce((v,k)=>fixedMultiply(v,k),lookupCurve(carry.allometry,mass));
    const species=k=>dim(e,state,SPECIES_KIND,body.speciesId,k).value;
    const stride=fixedMultiply(fixedUnits(species('speedBase')),fixedUnits(species('gaits')[gait]));
    const [haul,walk]=values[index].map(BigInt);
    if(fixedMultiply(capacity,haul)!==fixedUnits(load.loadCapacityKg.value)||fixedMultiply(stride,walk)!==fixedUnits(speed.value)){
      throw Error('开局行动能力对照失败 '+id);
    }
    return {
      species: body.speciesId, needs, mass: safe(mass),
      capacity: safe(capacity), speed: safe(stride),
      stomach: safe(stomachRoom8(e, state, id, at)),
      grants, household,
      holdings: edges.map(({ kind, subject }) => ({ kind, subject, template: state.created[subject]?.template ?? null })),
      factors:factors(state,id),
      skills:map(Object.keys(state.skills?.[id] ?? {}), k=>{
        const rec=state.skills[id][k];
        return {...rec,stored:fixed(rec.stored),peak:fixed(rec.peak),dayGain:fixed(rec.dayGain)};
      })
    };
  };
  function lots(state, holder) {
    return accountsOf(e, state, holder).filter(a => a.balance > 0n).map(a => {
      const pos = lotSpot(e, state, a.account);
      const instance = a.key.startsWith(instancePrefix) ? a.key.slice(instancePrefix.length) : null;
      const edge = instance === null ? null : holdersOf(e, state, instance).find(x =>
        rule('social', 'outfit').placement.some(row => row.holdingKind === x.kind));
      return {
        owner: holder, purpose: a.purpose, resource: a.resource, key: a.key, qty: String(a.balance),
        instance, holding: edge?.kind ?? null,
        loose: isLoose(e, a.account), spendable: isSpendable(e, a.purpose),
        place: pos === null ? null : zoneAt(e, state, pos)
      };
    });
  }
  // 每种真实出生地、住处和出身组合独立解析。取用实际落脚格发放物资，避免重用其他住处的账户。
  function birth(place, lodge, species, origin) {
    const state = clone(pristine);
    const intent = { act: choice.act, slots: { place, lodge, species, origin } };
    const plan = e.resolveIntent(state, intent);
    if (!plan.ok) throw Error(JSON.stringify(plan));
    const effects = plan.proposal.effects.filter(x => x.op !== 'move' && x.op !== 'provision');
    const made = submitProposal(e, state, createLogBook(), { effects });
    if (!made.ok) throw Error(JSON.stringify(made));
    const home = slots.lodge[lodge];
    const subject = Object.keys(state.created).find(id => holdingsOf(e, state, id)
      .some(h => h.kind === rule('control', 'seatKind') && h.subject === id));
    if (!subject) throw Error('出身缺外控席位');
    const spot = landCell(e, s, {place:home,kind:tree.kind,coarse:true,seedKey:landSeedKey(e,s,subject,at)});
    if (zoneAt(e, s, spot) !== home) throw Error('落点与所选住处不符');
    const endowed = runTransaction(e, state, tx => provisionHome(e, state, { holder:subject, members:[subject], spot, withKit:false }, tx));
    if (!endowed.ok) throw Error(JSON.stringify(endowed));
    return { subject, calendar:calendarFrom(e,state,subject), body:person(state,subject), lots:lots(state,subject), created:state.created, spot };
  }
  const births = map(slots.place, townId => map(homes[townId], home =>
    map(slots.species, species => map(slots.origin, origin => birth(
      slots.place.indexOf(townId),slots.lodge.indexOf(home),slots.species.indexOf(species),slots.origin.indexOf(origin))))));
  // 旧离线检查读取首组模板。常驻引擎只按完整选择查 births。
  const templates = births[first][homes[first][0]];
  // 有余额的币种已在 inventory，额外导出只有零余额户的币种，避免重复存储。
  const emptyAccounts = id => {
    const known = new Set(), funded = new Set();
    for (const a of accountsOf(e, s, id)) if (isMedium(e, a.resource)) {
      known.add(a.resource);
      if (a.balance > 0n) funded.add(a.resource);
    }
    const emptyCurrencies = [...known].filter(k => !funded.has(k)).sort();
    return emptyCurrencies.length ? { emptyCurrencies } : {};
  };
  const residents = map(Object.keys(s.minds), id => ({
    ...emptyAccounts(id), settlement:e.registry.tables.get('org').rows[town(e.registry.tables.get('person').rows[id].homePlace)]?.orgKind, calendar:calendarFrom(e,s,id),
    body: person(s, id), place: placeOf(e, s, id), home: homePlaceOf(e, s, id),
    wants: matchPaths(e, s, e.P.wants(id, id).pattern, { 0: id }).map(({keys,value}) => [keys[1], safe(value)]),
    buffer: safe(bufferDays8(e, s, id)), market: marketOf(e, s, id),
    pos: dim(e, s, 'person', id, 'pos').value, known: commonKnowledge(e, s, id),
    memory: s.knowing?.[id] ?? {}, ...s.minds[id]
  }));
  const towns = new Set(slots.place.map(town));
  const sources = {};
  const draws = new Map();
  const places = {};
  const biomes = JSON.parse(readFileSync(new URL('../../world/geo/biomes.json', import.meta.url))).locations;
  const terrain = [];
  const side = Number(e.bake.heightfield.sideF / e.bake.heightfield.cellF);
  // 聚落、归属地块与外围一圈的同一份地表采样。标签仅作绘图，不参与通行判定。
  const sampled = new Set();
  function sampleTile(w, x, y) {
    const key = [w,x,y].join(',');
    if (sampled.has(key)) return;
    sampled.add(key);
    const p = { ...regionCellCenter(e,x,y), w };
    const owner = e.bake.regions.ownerAt(p);
    if (!owner) return;
    const z = surfaceAt(e,s,p)?.heightM;
    if (z == null) return;
    terrain.push({ w, x:x*side, y:y*side, z, owner, class:cellClassAt(e,s,p), wet:onWaterAt(e,s,p) === true,
      cover:biomes[owner]?.biome ?? [], origin:place(owner,'originSite') });
  }
  for (const id of tree.byLevel) {
    const included = towns.has(town(id));
    const origin = place(id,'originSite');
    if (!included && !slots.place.includes(origin)) continue;
    const region = e.bake.regions.geometryOf(id);
    const space = e.bake.regions.spaceOf(id);
    if (region && space !== null) {
      const [l,b,r,t] = region.bbox;
      for (let y=b-1;y<=t;y++) for (let x=l-1;x<=r;x++) sampleTile(space,x,y);
    }
    if (!included) continue;
    const chain = [id, ...tree.ancestorsOf(id)];
    const footprint = e.bake.footprints.cellsOf(id);
    for (const {w,x,y} of footprint) sampleTile(w,Math.floor(x/side),Math.floor(y/side));
    const points = drawPointsAt(e, s, id);
    for (const d of drawnAt(e, s, id)) {
      const access = place(id, 'accessStock');
      const unit = access ?? id;
      const kind = Object.keys(vocab('stock_kind')).sort().find(k => {
        const f = vocab('stock_kind')[k].unitField;
        return typeof f === 'string' && place(unit, f) === d.stock;
      });
      if (!kind) throw Error('缺少存量类型 ' + id);
      (sources[id] ??= []).push({ unit, kind, owners: holdersOf(e, s, unit).filter(x => rule('polity', 'restrictedTenures').includes(x.kind)).map(x => x.holder), facility: typeof access === "string", stock: d.stock, product: d.product,
        vessel: d.matter.needsContainer, qty: String(heapAvailable(e, s, id, d)) });
      draws.set(d.product, d);
    }
    const facility = place(id, 'intendedType');
    const landmark = needsGrant(e, s, id) !== true && (sources[id] !== undefined || facility !== null);
    const location = { place: id, kind: tree.kind, coarse: true };
    let anchor = null;
    try {
      // 储量单元也在地点树上。无建筑或区域足迹的节点只能供账本引用，不能用作脚下落点。
      if (footprint.length || (e.bake.regions.geometryOf(id) !== null && e.bake.regions.spaceOf(id) !== null)) {
        anchor = landCell(e, s, { ...location, seedKey: landSeedKey(e, s, id, 0) });
      }
    } catch (err) {
      if (err.code !== 'E-GRID-LAND-UNKNOWN') throw err;
    }
    // 旅程的距离取最近格，实际到达用人物与到达分钟在可落格里抽取。露天格按区格判水面。
    const targets = footprint.filter(p => zoneAt(e, s, p) === id).map(p => [p, String(cellKey(p))]);
    const dry = [];
    const regions = e.bake.regions;
    const geo = regions.geometryOf(id);
    const w = regions.spaceOf(id);
    if (!footprint.length && geo && w !== null) {
      const [x0, y0, x1, y1] = geo.bbox;
      for (let y = y0; y < y1; ++y) for (let x = x0; x < x1; ++x) {
        const p = { ...regionCellCenter(e, x, y), w };
        if (regions.ownerAt(p) !== id) continue;
        const rep = regionCellRep(e, s, p);
        if (rep === null) continue;
        if (zoneAt(e, s, rep) === id) targets.push([rep, JSON.stringify([w, x, y])]);
        if (onWaterAt(e, s, rep) === false) dry.push([w, x, y]);
      }
    }
    const blocked = footprint.filter(p => groundStoreyAt(e, p) === p.z);
    const landing = slots.lodge.includes(id) ? landCell(e, s, { ...location, seedKey: landSeedKey(e, s, avatar, at) }) : null;
    const cell = cellOf(e, id);
    const structure = footprint.length ? {
      floors: new Set(footprint.map(p=>p.z)).size, facing: Math.floor(place(id,'facing') * 4 / rule('grid','facingDirections')),
      walled: vocab('bform')[place(id,'form')]?.walled ?? true,
      roofed: vocab('bform')[place(id,'form')]?.roofed ?? true,
    } : null;
    places[id] = { structure, chain, town: seat(id), points, landmark, facility, anchor, landing, targets, dry, blocked, tools: fixedToolsAt(e, s, id),
      scheme: cell === null ? null : place(cell, 'seasonScheme'),
      cells: footprint.map(({ w, x, y }) => ({ w, x, y })), cell: cellOf(e, id) };
  }
  // County relief samples only the public height field. Keep actual river cells,
  // including narrow tributaries between adjacent samples.
  const gates = slots.place.map(k=>places[k]?.anchor).filter(Boolean);
  const xs=gates.map(p=>Math.floor(p.x/side)),ys=gates.map(p=>Math.floor(p.y/side));
  const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
  const step=Math.max(1,Math.ceil(Math.max(right-left,top-bottom)/40));
  const margin=step*3, relief=[], water=[];
  for(let y=bottom-margin;y<=top+margin;y+=step)for(let x=left-margin;x<=right+margin;x+=step){
    const p={...regionCellCenter(e,x,y),w:e.bake.heightfield.w};
    const surface=surfaceAt(e,s,p);
    if(surface)relief.push([p.x,p.y,surface.heightM]);
  }
  for(const id of tree.byLevel){
    const line=e.bake.heightfield.orderedOf(id);
    if(!line)continue;
    for(let i=0;i<line.xs.length;i++){
      const x=line.xs[i],y=line.ys[i];
      if(x>=left-margin&&x<=right+margin&&y>=bottom-margin&&y<=top+margin)
        water.push([x*side,y*side]);
    }
  }
  const backdrop={relief,water,span:step*side};
  const speciesIds = new Set([...slots.species, ...Object.values(residents).map(x => x.body.species)]);
  // 开工估量按一件体积，真正摄入按整口质量逐材料除密度。两次截断不交换。
  function volumeParts(parts){
    const byMatter={};
    for(const {materialRef:mat,share} of parts){
      const read=key=>readApplicable(e,s,kindOfEntity(e,s,mat),mat,key);
      const matches=gate=>{
        if(gate===null)return true;
        const reads={};
        function visit(n){
          if(n.op===T.rx_op.ns){
            const key=[n.ns,...(n.arg??[])].join(GRAMMAR_TOKENS.pathSep);
            if(n.ns==='lot.spoilage')reads[key]=0;
            if(n.ns==='material'){
              const v=read(n.arg[0]);
              if(v.state==='known')reads[key]=v.value;
            }
          }
          for(const child of rxChildren(n))visit(child);
        }
        visit(gate);
        try{return evaluateRX(gate,{},reads)===true;}
        catch(error){if(error.code==='E-MOD-RX'&&error.key!==undefined)return false;throw error;}
      };
      const {matter}=e.intake.paces.find(row=>matches(row.gate));
      const density=read('density').value[matter.slice(matter.indexOf('_')+1)];
      (byMatter[matter]??=[]).push([precise(share),precise(density)]);
    }
    return byMatter;
  }
  const items = {};
  const outfit = rule('social', 'outfit');
  for (const name of Object.keys(vocab('resource'))) {
    const item = physicalItemOf(e, name);
    if (item === null) continue;
    const mass = dim(e, s, 'item', item, 'massKg').value;
    const classes = prop('item', item, 'classes') ?? [];
    const supply = map(speciesIds, species => Object.fromEntries([...supplyOfSpecies(e, s, species, item, mass)].map(([k, n]) => [k, precise(n)])));
    const food = Object.values(supply).some(x => Object.keys(x).length);
    const parts = prop('item', item, 'material');
    const wet = parts?.every(p => typeof prop('material', p.materialRef, 'moisture') === 'number')
      ? precise(parts.reduce((sum,p) => sum + p.share * prop('material', p.materialRef, 'moisture'), 0)) : null;
    items[name] = { item, mass: fixed(mass), mass8:precise(mass), volumeParts:food?volumeParts(parts):{}, wet, classes, supply, medium: isMedium(e, name),
      trade: resourceRow(e, name).transferable === 'tr_free',
      volumes: food ? Object.fromEntries([...intakeVolumes(e, s, item, mass)].map(([k, n]) => [k, safe(n)])) : {},
      fits: classes.includes(outfit.containerClass) ? map(draws.keys(), k => {
        try { return vesselHolds(e, s, { kind: 'item', id: item }, draws.get(k)); }
        catch (error) {
          // 未持有的模板也在物品目录中。使用时必须原样拒绝未知承重，不能当作容量为零。
          if (error.code !== 'E-DIM-UNKNOWN-READ') throw error;
          return 'unknown';
        }
      }) : {}
    };
  }
  // 取用写者须沿用开局真实耐久和实例编号。新造散货第一次使用时才分出一件。
  const usage={rules:{},aged:{},stems:{},prefix:instancePrefix,taken:[]};
  for(const [resource,{item}] of Object.entries(items)){
    const per=prop('item',item,'wearPerUse');
    if(per===null)continue;
    const broken=breakPieces(e,s,item);
    if(!broken)continue;
    const kind=e.registry.kindOfLoaded(item);
    const prefix=e.registry.kindIds.get(kind).idPrefix[0];
    usage.rules[resource]={per:fixed(per),into:resourceOfItem(e,broken.residue),qty:broken.qty,infix:prefix+outfit.idInfix};
  }
  for(const id of [...Object.keys(residents),avatar]){
    usage.stems[id]=idStem(e,kindOfEntity(e,s,id),id);
  }
  usage.taken=Object.keys(s.created).filter(id=>Object.values(usage.rules).some(rule=>id.startsWith(rule.infix))).sort();
  const recipes = map(Object.keys(e.registry.tables.get('recipe').rows), id => {
    const {skill,skillMin,minutes}=e.registry.tables.get('recipe').rows[id];
    const outputs=outputRows(e,id).map(({item,qty})=>{
      const broken=breakPieces(e,s,item);
      return {resource:resourceOfItem(e,item),qty,
        broken:broken && [resourceOfItem(e,broken.residue),broken.qty]};
    });
    return {inputs:inputGroups(e,id),outputs,skill,minimum:fixed(skillMin),minutes};
  });
  const plots = {};
  for(const {unit,...row} of growthProfiles(e,s)){
    if(!places[unit])continue;
    if(plots[unit] || !Object.values(sources).flat().some(x=>x.unit===unit&&x.stock===row.stock&&x.kind===row.kind)){
      throw Error('存量地块与取用来源不一致 '+unit);
    }
    safe(row.cap);
    safe(row.cap*row.ratio);
    plots[unit]=row;
  }
  const regrowth = { plots, flow:rule('growth','flow'), tick:rule('growth','tickMinutes') };
  const phases = map(new Set([...slots.place,...Object.keys(plots)]), id => localPhase(e, s, id, 0));
  const ends = rule('social', 'endKinds');
  const ownerKinds = new Set([ends.agent, ends.collective].filter(Array.isArray).flat());
  const abandoned = Object.keys(s.accounts).filter(id => !ownerKinds.has(kindOfEntity(e, s, id)));
  const inventory = Object.keys(s.accounts).filter(id => id !== avatar).flatMap(id => lots(s, id));
  for(const l of inventory){
    if(!l.instance||!usage.rules[l.resource])continue;
    const kind=kindOfEntity(e,s,l.instance);
    const left=prop(kind,l.instance,'durability');
    if(left!==null)usage.aged[l.instance]=[fixed(left),dim(e,s,kind,l.instance,'wearAnchorDay').value];
  }
  const entry = vocab('learn_source')[rule('crafting','practiceSource')];
  const h = headerOf(e,'person','skills');
  const clock = parseNumberType(e.docData.owners.pathTypes[e.P.clock_minute().pattern]);
  const spec = e.docData.registryRows.find(row=>row.code==='skill');
  const learning = {
    minutes:unitMultiple(e.docData,spec.type.practiceCurve.x,clock.unit),
    practice:curve(rule('skill','practiceCurve')), rust:curve(rule('skill','rustCurve')),
    rate:fixed(entry.rate), gap:entry.challenge ? curve(entry.gapCurve) : null,
    bounds:h.bounds.map(fixed), quantum:fixed(10**-h.precision),
    bands:rule('crafting','confidenceBands').map(b=>[fixed(b.upTo),b.label]),
    skills:map(skillNames, name=>{
      const perDay=skill(name,'rustPerDay');
      const transfer=presentEntries(skill(name,'transfer')).flatMap(([group,fraction])=>
        membersOf(e,group).filter(other=>other!==name).map(other=>[other,fixed(fraction)]));
      return {transfer,decay:perDay===null?null:[fixed(perDay),skill(name,'rustGraceDays'),fixed(skill(name,'rustFloor'))]};
    })
  };
  const cells = new Set(Object.values(places).map(p => p.cell).filter(Boolean));
  const climate = map(cells, id => {
    const proto = place(id, 'climateProto');
    const curves = proto && ruleRow(e.docData, 'climateProto', proto).seasonCurve;
    return { common: place(id, 'weatherCommonality'), wind: place(id, 'prevailingWindDeg'),
      term: place(id, 'termScheme'), lat: place(id, 'latitudeDeg'),
      curves: curves && map(Object.keys(curves), k => curve(curves[k])) };
  });
  const weather = map(Object.keys(vocab('weather')), k => {
    const row = vocab('weather')[k];
    if (row.weightRX !== 'env.seasonCurve.' + k) throw Error('未识别的天气权重表达式 ' + k);
    return row;
  });
  const reshape = map(['core', 'matter', 'stockGramsPerDay', 'ambientGramsPerDay', 'tickMinutes'], k => rule('reshape', k));
  reshape.water = precise(rule('reshape', 'waterFraction'));
  reshape.root = tree.byLevel[0];
  reshape.records = rule('terminate', 'records');
  const owners = e.docData.owners.stateKeys;
  reshape.cognition = owners.knowing.subjectRecords['knowing.*'].recordClass;
  if (owners.minds.subjectRecords['minds.*.since'].recordClass !== reshape.cognition) {
    throw Error('自主起点和知情库的去留规则不一致');
  }
  reshape.activity = owners.minds.subjectRecords['minds.*.wake'].recordClass;
  const calendars = map(Object.keys(vocab('calendar')), id => {
    const {dayStart,epochMinute,dayParts,weekDays}=vocab('calendar')[id];
    const cycle=calendarCycle(e,id);
    const length=cycle.flat().reduce((n,m)=>n+m.days,0);
    if(!length||!(weekDays>0))throw Error('无效历法 '+id);
    return {dayStart,epochMinute,dayParts,weekDays,cycle,length};
  });
  const environment = { calendars, climate, weather, terms: vocab('solar_term'), dist: e.docData.distributionsDoc,
    tables: rule('detNumeric', 'fnTables'), tilt: fixed(rule('astro', 'axialTiltDeg')),
    polar: fixed(rule('astro', 'polarLatitudeCapDeg')), turn: fixed(rule('grid', 'fullTurnDeg')),
    ...map(['anchorDays', 'weightScale', 'persistBase'], k => rule('weather', k)) };
  const emptying = rule('body', 'stomach').emptying;
  const pace = rule('body', 'intake').paceKgPerMinute;
  const methods = e.docData.tableDocs.harvestMethods.rows;
  const roads = e.docData.tableDocs.routes.filter(r => r.modes.includes(rule('travel', 'routeMode')))
    .map(r => ({ from: r.from, to: r.to, closed: r.closedSeasons, length: safe(fixedUnits(r.lengthKm) * fixedUnits(r.terrainMultiplier)) }));
  const parameters = {
    roads, region: safe(e.bake.heightfield.sideF), metre: fixed(rule('grid', 'cellM')), km: rule('travel', 'routeLengthUnitM'),
    year: rule('astro', 'yearDays'), digits: rule('kernelConstants', 'prngHexDigits'),
    stability: rule('knowing', 'stabilityMinutes'), reinforce: precise(rule('knowing', 'reinforce')),
    emptying: map(Object.keys(emptying), k => emptying[k].map(([minutes, y]) => [minutes, precise(y)])),
    pace: map(Object.keys(pace), k => fixed(pace[k])),
    speed: curve(carry.speedCurve), motion:Object.fromEntries(motion),
    mastery: curve(rule('crafting', 'masteryTimeCurve')), spill: curve(rule('crafting', 'skillYieldCurve')),
    failure: curve(rule('crafting', 'gapFailCurve')),
    methods: Object.fromEntries(methods.map(({key, value}) => [key, { kinds: value.stockKinds, rate: fixed(value.rateKgPerMinute) }])),
    max: rule('act', 'advanceMaxMinutes'), stow: rule('social', 'stow'), outfit,
    turn: rule('economyLedger', 'bargainTurnMinutes'), market: rule('economyLedger', 'marketDay'),
    history: rule('valuation', 'tradeWindowMinutes'), escrow: rule('polity', 'rolesPurposes').escrow,
    directions: map(Object.keys(vocab('stow_direction')), name => vocab('stow_direction')[name].handler),
    expiry: rule('economyLedger', 'offerDefaultMinutes'), tick: rule('health', 'tickMinutes'),
    seat: rule('control', 'seatKind')
  };
  return {
    at, scale: safe(fixedScale()), day: minutesPerDay(e), avatar, homes, templates, births, residents, inventory, abandoned, places, terrain, backdrop,
    items, sources, usage, regrowth, growth:growth(e,s,residents), recipes, phases, measures: view.measures, parameters, environment, reshape, learning,
    // 动作目录已检查可选目标与固定槽无重名。Rust 读同一份展开定义。
    actions: Object.fromEntries(Object.entries(Object.assign({}, ...e.docData.actionDocs)).map(([id,{optionalSlots,...row}]) =>
      [id,{...row,slots:e.actions.rows.get(id).slotDefs}])),
    effects: e.docData.effectsDoc, seasons: vocab('season'), errors: [...REGISTERED_CODES]
  };
}
