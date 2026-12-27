//! 世界状态与存档块的对应。块名和块内容是格式的一部分，2A 各卡按块接手。
use super::*;
use crate::{cluster::{CrossClusterMsg,Mailbox},data::Parameters,index::ActorKey,ledger::{Flows,Lot},save::{Blocks,Decoder,Encoder},shard::{IdAuthority,Issued,ShardMap},trade::Offer};
use serde::{Deserialize,Serializer};
use std::collections::VecDeque;

// 写端借用、读端取得所有权，字段只列一次。
macro_rules! block{($view:ident,$row:ident{$($field:ident:$kind:ty),*$(,)?})=>{
    #[derive(Serialize)]
    struct $view<'a>{$($field:&'a $kind),*}
    #[derive(Deserialize)]
    #[cfg_attr(test,derive(Serialize))]
    #[serde(deny_unknown_fields)]
    struct $row{$($field:$kind),*}
}}
block!{CoreView,Core{
    minute:i64,inputs:VecDeque<Value>,offset:usize,birth:Option<Table<String>>,seats:BTreeSet<String>,created:Value,
    abandoned:Sealed<BTreeSet<String>>,events:event_log::EventLog,halt:Option<Value>,stopped:bool,
    // 全县共用的账目合计、地块日序与已关闭的约，眼下不归任何一片。
    flows:Flows,fields_day:i64,history:obligation::History,
}}
// 一片的全部业务状态。块名是 sigma_ 接片号。
#[derive(Serialize)]
struct SigmaView<'a>{
    actors:Roster<'a>,goods:BTreeMap<&'a str,&'a Table<Lot>>,issued:BTreeMap<&'a str,u64>,offers:BTreeMap<&'a String,&'a Offer>,
    agreements:&'a Table<obligation::Agreement>,hearths:BTreeMap<&'a String,(i64,i64)>,fields:&'a Table<regrowth::Progress>,
    // 本片各地已发到几号，只写发过号的。
    site_ids:BTreeMap<&'a String,Issued>,
}
#[derive(Deserialize)]
#[cfg_attr(test,derive(Serialize))]
#[serde(deny_unknown_fields)]
struct Sigma{
    actors:Vec<Row>,goods:Table<Table<Lot>>,issued:Table<u64>,offers:Table<Offer>,
    agreements:Table<obligation::Agreement>,hearths:Table<(i64,i64)>,fields:Table<regrowth::Progress>,site_ids:Table<Issued>,
}
impl Sigma{
    // 写明地点的都须在本片。随身货、件号与灶火跟人走，写错片时重新写出的字节对不上，由读档入口拒绝。
    fn local(&self,map:&ShardMap,s:ShardId)->bool{
        let here=|place:&String|map.of(place)==s;
        self.actors.iter().all(|r|r.actor_key.names(&r.id)&&here(&r.actor.site))
            &&self.goods.values().flat_map(|row|row.values()).filter_map(|l|l.place.as_ref()).all(here)
            &&self.offers.values().all(|o|here(&o.place))&&self.agreements.values().all(|r|here(&r.place))&&self.fields.keys().all(here)
            // 不认识的地名会归到首片，须先查到地点。没发过号的不写，写了即不是规范写法。
            &&self.site_ids.iter().all(|(place,row)|map.site(place).is_some_and(|site|map.at(site)==s)&&*row!=Issued::default())
    }
}
// 在途的消息，连同正走在两簇之间的人和他们的随身货。
#[derive(Serialize)]
struct MailView<'a>{letters:&'a Mailbox,actors:Roster<'a>,goods:BTreeMap<&'a str,&'a Table<Lot>>,issued:BTreeMap<&'a str,u64>}
#[derive(Deserialize)]
#[cfg_attr(test,derive(Serialize))]
#[serde(deny_unknown_fields)]
struct Mail{letters:Mailbox,actors:Vec<Row>,goods:Table<Table<Lot>>,issued:Table<u64>}
impl Mail{
    // 有信才有这一块。每位在途的人恰有一封到达信，块里只有他们的随身货。
    fn sound(&self)->bool{
        let riders:BTreeSet<_>=self.letters.iter().filter_map(|(_,m)|match m{CrossClusterMsg::Arrival{who,..}=>Some(who.0),_=>None}).collect();
        let names:BTreeSet<_>=self.actors.iter().map(|r|&r.id).collect();
        !self.letters.is_empty()&&self.actors.iter().all(|r|r.actor_key.names(&r.id))&&self.actors.iter().map(|r|r.person_slot as usize).eq(riders)
            &&self.goods.keys().chain(self.issued.keys()).all(|owner|names.contains(owner))&&self.goods.values().flat_map(|row|row.values()).all(|l|l.place.is_none())
    }
}
fn sigma(s:ShardId)->String{format!("sigma_{}",s.0)}
fn shards(c:&County)->impl Iterator<Item=ShardId>+use<>{(0..c.shard_map.len() as u32).map(ShardId)}
// 并入一片。同一份东西出现在两片即是坏档。
fn join<T>(all:&mut Table<T>,rows:Table<T>)->Option<()>{
    for (key,row) in rows{if all.insert(key,row).is_some(){return None;}}
    Some(())
}

// 查档与诊断用的 JSON 整份写出，字段与次序固定，看不出分片。
#[derive(Serialize)]
struct GameView<'a>{
    minute:i64,inputs:&'a VecDeque<Value>,offset:usize,birth:&'a Option<Table<String>>,actors:&'a Population,seats:&'a BTreeSet<String>,
    created:&'a Value,ledger:&'a Ledger,hearths:&'a Table<(i64,i64)>,fields:regrowth::Fields,abandoned:&'a Sealed<BTreeSet<String>>,
    obligations:obligation::BookView<'a>,offers:&'a Offers,offer_seq:u64,numbers:Vec<(Site,[u64;3])>,events:&'a event_log::EventLog,halt:&'a Option<Value>,stopped:bool,
    #[serde(skip_serializing_if="Mailbox::is_empty")] mail:&'a Mailbox,
}
#[derive(Deserialize)]
struct GameRow{
    minute:i64,inputs:VecDeque<Value>,offset:usize,birth:Option<Table<String>>,actors:Population,seats:BTreeSet<String>,
    created:Value,ledger:Ledger,#[serde(default)] hearths:Table<(i64,i64)>,fields:regrowth::Fields,abandoned:Sealed<BTreeSet<String>>,
    #[serde(default)] obligations:obligation::StoredBook,offers:Offers,offer_seq:u64,numbers:Vec<(Site,[u64;3])>,events:event_log::EventLog,halt:Option<Value>,stopped:bool,
    #[serde(default)] mail:Mailbox,
}
impl Serialize for Game{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        let Self{minute,inputs,offset,birth,actors,seats,created,ledger,hearths,abandoned,obligations,offers,events,halt,stopped,mail,..}=self;
        GameView{minute:*minute,inputs,offset:*offset,birth,actors,seats,created,ledger,hearths,fields:self.fields(),abandoned,
            obligations:obligations.stored(self.obligation_next()),offers,offer_seq:self.offer_seq(),numbers:ledger.ids().deals(),events,halt,stopped:*stopped,mail}.serialize(s)
    }
}
impl<'de> Deserialize<'de> for Game{
    fn deserialize<D:serde::Deserializer<'de>>(d:D)->Result<Self,D::Error>{
        GameRow::deserialize(d)?.try_into().map_err(serde::de::Error::custom)
    }
}
// 读入的各份状态先都在一片，restore_indexes 再按地点归片。挂单与约定另写的全县合计须与各地之和相符。
impl TryFrom<GameRow> for Game{
    type Error=&'static str;
    fn try_from(row:GameRow)->Result<Self,Self::Error>{
        let GameRow{minute,inputs,offset,birth,actors,seats,created,mut ledger,hearths,fields,abandoned,obligations,offers,offer_seq,numbers,events,halt,stopped,mail}=row;
        let (next,obligations)=obligations.open();
        ledger.ids_mut().resume_deals(numbers).ok_or("duplicate site numbers")?;
        if (offer_seq,next)!=(ledger.ids().total_offer_seq(),ledger.ids().total_obligation_next()){return Err("number totals");}
        let mut g=Self{minute,inputs,offset,birth,actors,seats,created:created.into(),ledger,hearths,abandoned,obligations,offers,events,halt,stopped,mail,outbox:Default::default(),
            fields_day:0,shards:Default::default(),metrics:Default::default(),panicked:false,diary:None,folio:Default::default(),watch_seat:None,
            travel:Default::default(),weather:Default::default(),scratch:Default::default(),exec:Default::default(),
            #[cfg(test)] fail_exchange:false,#[cfg(test)] checkpoint:None};
        g.plant_fields(fields);
        Ok(g)
    }
}

// 人物编号随人持久化。读档按编号还原，不靠姓名或到达时刻重排。
#[derive(Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
struct Row{person_slot:u32,actor_key:ActorKey,id:String,actor:Actor}

struct Roster<'a>{rows:Vec<(Person,&'a Actor)>,people:&'a Population,c:&'a County,now:i64}
impl Serialize for Roster<'_>{
    fn serialize<S:Serializer>(&self,s:S)->Result<S::Ok,S::Error>{
        s.collect_seq(self.rows.iter().map(|&(i,a)|{
            let id=self.people.name(i);
            Row{person_slot:i.0 as u32,actor_key:ActorKey::of(id),id:id.into(),actor:a.stored(self.c,&self.c.parameters,self.now)}
        }))
    }
}
impl Actor{
    // 写进存档的样子。过期即不存在，与内存何时清扫无关。原人不动。
    fn stored(&self,c:&County,p:&Parameters,now:i64)->Self{
        let mut a=Clone::clone(self);
        a.forget_lapsed(p,now);
        a.keep_foreign_names(c);
        a
    }
}

impl Game{
    // 只查原始引用，不碰分片、日程、提醒等派生状态。所有重建入口共用。
    pub(crate) fn verify_restore_rows(&self,c:&County)->Result<(),Refusal>{
        let sites=c.geo.names.len();
        for i in self.actors.ids(){
            let a=&self.actors[i];
            a.body.verify_status_rows(&c.statuses,self.minute)?;
            if !a.recall.public_memory_valid(c,i,self.actors.len(),self.minute){return Err("invalid public memory");}
            if c.geo.by_name.get(&a.site)!=Some(&a.location)
                ||a.familiar.iter().any(|s|s.0>=sites){return Err("invalid actor location");}
            if let Some(x)=&a.activity{
                if x.started<c.at||x.started>self.minute||x.due<=x.started||x.due>=(1i64<<53)
                    ||x.audience.iter().any(|(p,_)|p.0>=self.actors.len()){
                    return Err("invalid activity reference");
                }
                if let Action::Walk{place,..}=&x.action{
                    if !c.geo.by_name.contains_key(place){return Err("invalid walk destination");}
                }
            }
        }
        for (key,msg) in self.mail.iter(){
            if key.origin_site.0>=sites||key.effective_minute<=self.minute||key.effective_minute>=(1i64<<53){return Err("invalid message reference");}
            if let CrossClusterMsg::Arrival{who,site,..}=msg{
                if who.0>=self.actors.len()||site.0>=sites{return Err("invalid arrival reference");}
            }
        }
        Ok(())
    }

    // 新增字段时这里编译不过，逼着决定它进哪一块、还是读档时重建。
    pub(crate) fn blocks(&self,c:&County)->Result<Blocks,crate::save::Error>{
        let Self{minute,inputs,offset,birth,actors,seats,created,ledger,hearths:_,fields_day,abandoned,obligations,offers,
            events,halt,stopped,mail,outbox,metrics:_,panicked:_,diary:_,folio:_,watch_seat:_,shards:_,travel:_,weather:_,scratch:_,exec:_,
            #[cfg(test)] fail_exchange:_,#[cfg(test)] checkpoint:_}=self;
        assert!(outbox.is_empty(),"unposted cluster messages");
        let mut out=Encoder::default();
        out.block("core",&CoreView{minute,inputs,offset,birth,seats,created,abandoned,events,halt,stopped,
            flows:&ledger.flows(),fields_day,history:obligations.history()})?;
        let mut lit=self.hearths_by_shard();
        let mut numbers=BTreeMap::<_,BTreeMap<_,_>>::new();
        for (site,row) in ledger.ids().rows(){numbers.entry(c.shard_map.at(site)).or_default().insert(c.shard_map.name(site),row);}
        // 开局前的空账本还没有分片，各片照写空账。
        let mut books=ledger.slices().into_iter();
        for s in shards(c){
            let book=books.next().unwrap_or_default();
            out.block(sigma(s),&SigmaView{actors:Roster{rows:actors.in_shard(s),people:actors,c,now:*minute},goods:book.goods,issued:book.issued,
                offers:offers.in_shard(s),agreements:obligations.in_shard(s),hearths:lit.remove(&s).unwrap_or_default(),fields:self.shards.at(s).fields(),
                site_ids:numbers.remove(&s).unwrap_or_default()})?;
        }
        if !mail.is_empty(){
            let book=books.next().unwrap_or_default();
            out.block(MAILBOX,&MailView{letters:mail,actors:Roster{rows:actors.in_shard(c.shard_map.transit()),people:actors,c,now:*minute},goods:book.goods,issued:book.issued})?;
        }
        let mut blocks=out.seal();
        // 没有在途的消息，这一块就是空的。遭遇（含秒级游标）与文书的位置先占好，由 S7 和 S2-3a 填。
        if mail.is_empty(){blocks.insert(MAILBOX.into(),vec![]);}
        for name in RESERVED{blocks.insert(name.into(),vec![]);}
        Ok(blocks)
    }

    // 只还原权威状态。派生索引和各项核验由读档入口统一做。
    pub(crate) fn from_blocks(c:&County,blocks:&Blocks)->Option<Self>{
        // core、dict、mailbox、预留块与每片一块，此外一块不许多，少了哪块下面取用时即拒。
        if blocks.len()!=3+RESERVED.len()+c.shard_map.len()||RESERVED.iter().any(|name|blocks.get(*name).is_none_or(|b|!b.is_empty())){return None;}
        let dict=Decoder::dictionary(blocks)?;
        let from=Decoder::new(blocks,&dict);
        let Core{minute,inputs,offset,birth,seats,created,abandoned,events,halt,stopped,flows,fields_day,history}=
            from.block_with_limits("core",&[("inputs",usize::try_from(c.day).ok()?.checked_add(1)?)]).ok()?;
        let (mut people,mut goods,mut numbers,mut offers)=(vec![],Table::<Table<Lot>>::new(),Table::new(),Table::new());
        let (mut live,mut hearths,mut plots)=(Table::new(),Table::new(),Table::new());
        let mut issued=vec![];
        for s in shards(c){
            let part:Sigma=from.block(&sigma(s)).ok()?;
            if !part.local(&c.shard_map,s){return None;}
            people.extend(part.actors.into_iter().map(|r|(Person(r.person_slot as usize),r.id,r.actor)));
            for (owner,row) in part.goods{join(goods.entry(owner).or_default(),row)?;}
            join(&mut numbers,part.issued)?;
            join(&mut offers,part.offers)?;
            join(&mut live,part.agreements)?;
            join(&mut hearths,part.hearths)?;
            join(&mut plots,part.fields)?;
            for (place,row) in part.site_ids{issued.push((c.shard_map.site(&place)?,row));}
        }
        let mut mail=Mailbox::default();
        if !blocks.get(MAILBOX)?.is_empty(){
            let part:Mail=from.block(MAILBOX).ok()?;
            if !part.sound(){return None;}
            people.extend(part.actors.into_iter().map(|r|(Person(r.person_slot as usize),r.id,r.actor)));
            for (owner,row) in part.goods{join(goods.entry(owner).or_default(),row)?;}
            join(&mut numbers,part.issued)?;
            mail=part.letters;
        }
        let ids=IdAuthority::resume(issued)?;
        let (offer_seq,next)=(ids.total_offer_seq(),ids.total_obligation_next());
        let mut g:Self=GameRow{minute,inputs,offset,birth,seats,created,abandoned,events,halt,stopped,hearths,offer_seq,numbers:vec![],
            actors:Population::from_indexed(people),ledger:Ledger::assemble(goods,numbers,flows,ids),
            obligations:obligation::StoredBook{next,live,history},offers:Offers::from(offers.into_iter().collect::<crate::index::NameMap<_,_>>()),
            fields:Default::default(),mail}.try_into().ok()?;
        g.fields_day=fields_day;
        for (unit,state) in plots{g.shards.at_mut(ShardId(0)).plant(unit,state);}
        Some(g)
    }

    // 灶火按户名记，没有户的按本人记。这一户编号最小的成员住在哪里，灶就在哪里，无家的看他所在地点。
    fn hearths_by_shard(&self)->BTreeMap<ShardId,BTreeMap<&String,(i64,i64)>>{
        let map=self.shards.map();
        let mut homes=BTreeMap::new();
        for i in self.actors.ids(){
            let a=&self.actors[i];
            homes.entry(a.origin_houses.first().unwrap_or(&self.names()[i.0])).or_insert_with(||map.of(a.home.as_ref().unwrap_or(&a.site)));
        }
        let mut out=BTreeMap::<_,BTreeMap<_,_>>::new();
        for (house,&span) in &self.hearths{
            // 没有主人的灶归到首片，由整盘核验报出。
            out.entry(homes.get(house).copied().unwrap_or(ShardId(0))).or_default().insert(house,span);
        }
        out
    }
}
const MAILBOX:&str="mailbox";
const RESERVED:[&str;2]=["encounter","writings"];
#[cfg(test)]
mod sigma_tests;

#[cfg(test)]
mod tests{
    use super::*;
    pub(super) fn world()->(County,Game){
        let mut d=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
        let c=County::take(&mut d).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
        (c,g)
    }
    pub(super) fn copy(c:&County,g:&Game)->Game{
        let mut g:Game=serde_json::from_value(json!(g)).unwrap();
        g.restore_indexes(c).unwrap();
        g
    }

    // 同一局面，清扫前后写出的字节一致。过期的行情、报价和见闻按 A-94 第 2、3 条照写，是登记在案的例外。
    #[test]
    fn saved_bytes_do_not_depend_on_when_memories_were_swept(){
        let (c,mut g)=world();
        let count=|g:&Game|g.actors.ids().map(|i|&g.actors[i]).fold([0usize;6],|mut n,a|{
            let r=&a.recall;
            for (n,k) in n.iter_mut().zip([r.people.len(),a.trials.len(),r.stock.len(),r.kin.len(),r.deals.len(),r.orders.len()]){*n+=k;}
            n
        });
        let mut lapsed=[false;6];
        // 各类记忆成形的日子不同。逐日往前走，每出现一类没验过的就验一次，直到六类都真的过期过。
        while lapsed.contains(&false){
            assert!(g.minute<c.at+c.parameters.stability,"some kind of memory never lapsed: {lapsed:?} {:?}",count(&g));
            assert_eq!(g.step(&c,c.day)["result"],"ok");
            let start=count(&g);
            if start.iter().zip(&lapsed).all(|(n,done)|*done||*n==0){continue;}
            for days in [0,1,10,400]{
                let now=g.minute+days*c.day;
                let [mut late,mut swept]=[copy(&c,&g),copy(&c,&g)];
                for g in [&mut late,&mut swept]{g.minute=now;}
                for i in swept.actors.ids(){
                    let a=&mut swept.actors[i];
                    a.expire_memories(&c.parameters,now);
                    // 三类例外放回去。
                    let b=&late.actors[i];
                    a.recall.restore_market_exception(&b.recall);
                    a.recall.prices=b.recall.prices.clone();
                    a.observations=b.observations.clone();
                }
                let left=count(&swept);
                for k in 0..6{lapsed[k]|=left[k]<start[k];}
                assert_eq!(count(&late),start);
                assert!(late.blocks(&c).unwrap()==swept.blocks(&c).unwrap(),"day {} later {days}",g.minute/c.day);
            }
        }
    }

    // 亲属按人物编号排，不按听到的先后。旧话全过期后，先听见编号大的，再听见或转述到编号小的。
    #[test]
    fn kin_reports_keep_person_order_however_they_were_heard(){
        let (c,mut g)=world();
        assert_eq!(g.step(&c,c.day)["result"],"ok");
        g.minute+=c.parameters.stability*1000;
        for i in g.actors.ids(){g.actors[i].expire_memories(&c.parameters,g.minute);}
        let ids=|g:&Game,i:Person|g.actors[i].recall.kin.iter().map(|k|(k.id,k.direct)).collect::<Vec<_>>();
        let names=g.names().clone();
        let mut heard=0;
        for i in g.actors.ids(){
            let home=g.family_here(i).filter(|&j|j!=i&&!g.actors[j].lost&&g.actors[j].home.as_deref()==Some(g.actors[j].site())).collect::<Vec<_>>();
            let &[low,..,high]=home.as_slice() else{continue};
            for relayed in [false,true]{
                let mut g=copy(&c,&g);
                assert!(ids(&g,i).is_empty());
                g.meet(&c,&names[high.0]);
                assert_eq!(ids(&g,i),[(high,true)]);
                if relayed{g.welcome(&c,&names[i.0]);}else{g.meet(&c,&names[low.0]);}
                let kin=ids(&g,i);
                assert!(kin.contains(&(low,!relayed))&&kin.contains(&(high,true)));
                assert!(kin.is_sorted_by(|a,b|a.0<b.0),"{kin:?}");
                heard+=1;
            }
            if heard>=8{break;}
        }
        assert!(heard>=8);
    }

    #[test]
    fn carried_pieces_live_only_in_the_ledger_and_the_view_derives_them(){
        let (c,mut g)=world();
        for _ in 0..3{assert_eq!(g.step(&c,c.day)["result"],"ok");}
        let carry=c.parameters.stow["carryKind"].as_str().unwrap();
        // 玩家可选的每一种出身，开局模板里同样只有货物、没有随身边。
        let births:Vec<_>=c.births.values().flat_map(|h|h.values()).flat_map(|b|b.values()).flat_map(|o|o.values()).collect();
        assert!(births.iter().any(|t|t.lots.iter().any(|l|l.holding.as_deref()==Some(carry))));
        for t in births{
            assert!(t.body.holdings.iter().all(|e|e["kind"]!=carry),"{}",t.subject);
        }
        let mut pieces=0;
        for i in g.actors().ids(){
            let id=g.actors().name(i);
            let own=&g.actors()[i].body.holdings;
            assert!(own.iter().all(|e|e["kind"]!=carry),"{id}");
            let held=g.ledger().held(id).filter(|(_,l)|l.place.is_none()&&l.holding.as_deref()==Some(carry)).collect::<Vec<_>>();
            pieces+=held.len();
            let shown=g.holdings(&c,id);
            assert_eq!(shown[..own.len()],own[..]);
            assert!(shown[own.len()..].iter().map(|e|e["subject"].as_str().unwrap()).eq(held.iter().map(|(_,l)|l.instance.as_deref().unwrap())));
            assert!(shown[own.len()..].iter().all(|e|e["kind"]==carry&&e["template"].is_string()));
        }
        assert!(pieces>0);
        let who=g.actors().ids().find(|&i|g.holdings(&c,g.actors().name(i)).iter().any(|e|e["kind"]==carry)).unwrap();
        let edge=g.holdings(&c,g.actors().name(who)).into_iter().find(|e|e["kind"]==carry).unwrap();
        g.verify_invariants(&c).unwrap();
        let mut state=json!(g);
        state["actors"][g.actors.name(who)]["body"]["holdings"].as_array_mut().unwrap().push(edge);
        let mut forged:Game=serde_json::from_value(state).unwrap();
        forged.restore_indexes(&c).unwrap();
        assert!(forged.verify_invariants(&c).unwrap_err().contains("carry edge on body"));
    }
}
