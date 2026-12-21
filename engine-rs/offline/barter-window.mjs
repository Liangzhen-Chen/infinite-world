// 读决策前的本人视图，销账后独立按户匹配末次支出。不给心智传入实存。
import {output} from './market-window.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {pieceRelief} from '../../server-plugin/rules/status/ingest.mjs';
import {perceivedAt8} from '../../server-plugin/rules/status/urge.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {atHand,atOwnHome} from '../../server-plugin/rules/place/reach.mjs';
import {activityOf} from '../../server-plugin/kernel/transaction.mjs';
import {pantryOf,marketOf,marketDay,householdView,reportedCourses} from '../../server-plugin/rules/economy/surplus.mjs';
import {accountsOf,parseAccount,physicalItemOf,lotSpot,inHand,tradable} from '../../server-plugin/rules/economy/ledger.mjs';
import {maySell,stallsOf,goodsSpare,readyToSell,lacksOf} from '../../server-plugin/rules/economy/trade-mind.mjs';
import {availablePiece} from '../../server-plugin/rules/economy/trade.mjs';
import {offersStanding,knownSupplies} from '../../server-plugin/rules/social/observer.mjs';
import {unslowedPieces} from '../../server-plugin/rules/travel/trip.mjs';
import {ASPECT,recallAll} from '../../server-plugin/rules/social/knowing.mjs';

export function barterWindow(e,c,kinds,salt,grain,town){
  const steps=[],sellers=[],views={};
  const medium=r=>c.items[r]?.medium;
  const vessel=r=>Object.keys(c.items[r]?.fits??{}).length>0;
  const item=physicalItemOf(e,salt);
  const interested=(s,id,courses,r)=>courses.some(x=>x.s>0n&&x.s>=(perceivedAt8(e,s,id,x.row)??0n)&&pieceRelief(e,s,id,physicalItemOf(e,r),x)>0n);
  function before(s,id,at){
    const offers=offersStanding(e,s,id,at).filter(o=>o.want.resource===salt&&!medium(o.give.resource));
    if(!offers.length&&(at<30*c.day||kinds[id]!==town))return;
    const pantry=pantryOf(e,s,id,at),courses=needCourses(e,s,id,at),hand=inHand(e,s,id);
    const held=r=>hand.filter(a=>a.resource===r).reduce((n,a)=>n+a.balance,0n);
    for(const o of offers){
      const pay=o.give.resource;
      const asked=o.want.qty;
      const stock=held(salt);
      views[o.seq]=(views[o.seq]??0)+1;
      if(stock<=0n)continue;
      const row=[at,o.seq,id,stock];
      if(stock>=asked){
        const change=new Map([[salt,-asked]]);
        row.push(pantry.short(pay),pantry.lasts(pay,o.give.qty),pantry.lasts(salt,asked),pantry.spare(salt),
          interested(s,id,courses,salt),maySell(e,s,id,o,change,courses,at),lacksOf(e,s,id).some(x=>x.resource===pay),
          hand.some(a=>a.resource===salt&&a.balance>=asked));
      }
      sellers.push(row);
    }
    if(at<30*c.day||kinds[id]!==town)return;
    const market=marketOf(e,s,id),site=placeOf(e,s,id),view=householdView(e,s,id,at);
    const want=courses.filter(x=>pieceRelief(e,s,id,item,x)>0n);
    const kin=view.kin.filter(k=>k.report&&!k.report.medium&&interested(s,k.id,reportedCourses(e,k.report),salt)).map(k=>k.id);
    const home=atOwnHome(e,s,id);
    const stalls=stallsOf(e,s,id,at);
    const orders=recallAll(e,s,id,ASPECT.orders,at).flatMap(x=>Object.keys(x.fact.v));
    const nearby=atHand(e,s,id).map(a=>({a,...parseAccount(e,a)}));
    const goods=[...new Set([grain,...[...pantry.stock.keys()].filter(vessel)])].filter(r=>tradable(e,r)).map(r=>{
      const spare=r===grain?pantry.spare(r):goodsSpare(e,s,id,r,courses);
      const ready=r===grain?spare:readyToSell(e,s,id,r,courses);
      const stack=nearby.filter(l=>l.resource===r&&lotSpot(e,s,l.a)!==null).map(l=>
        accountsOf(e,s,l.holder).find(a=>a.account===l.a)?.balance??0n);
      const qty=stack.reduce((n,x)=>x>n?x:n,0n);
      const mass=Number(e.registry.tables.get('item').rows[physicalItemOf(e,r)].massKg);
      const lift=qty>0n&&spare>0n?unslowedPieces(e,s,id,mass,Number(qty<spare?qty:spare)):0;
      const release=hand.filter(a=>a.resource===r&&availablePiece(e,s,a.account)).reduce((n,a)=>n+a.balance,0n);
      return [r,pantry.stock.get(r)??0n,spare,held(r),release,ready,lift,orders.includes(r),stalls.some(x=>Object.hasOwn(x,r)&&BigInt(x[r])>=spare),interested(s,id,courses,r)];
    });
    const known=Object.values(knownSupplies(e,s,id,at)).some(x=>want.some(y=>x[y.row.id]?.item===item));
    return [at,id,home,market===site,marketDay(e,at).open,interested(s,id,courses,salt),kin,pantry.stock.get(salt)??0n,
      goods,known,want.map(x=>x.s),hand.some(a=>medium(a.resource)),market,site];
  }
  function after(s,id,row){
    if(!row)return;
    const a=activityOf(e,s,id)?.effects[0];
    steps.push([...row,a?.op??'idle',a?.place]);
  }
  return {before,after,report(){output('steps',steps);output('sellers',{views,sellers});steps.length=sellers.length=0;}};
}
