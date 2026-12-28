mod exchange;
mod work;
mod agreements;
mod rest;
mod vessel;
mod belief_023;
#[cfg(test)]
mod lazy_belief_023;
#[cfg(test)]
mod comparison;
#[cfg(test)]
mod continuity;
#[cfg(test)]
mod property;
#[cfg(test)]
mod sources;
#[cfg(test)]
mod market_day;
#[cfg(test)]
mod market_roads;
#[cfg(test)]
mod expiry;
#[cfg(test)]
use crate::body::Table;
use crate::{body::{ratio,Need,UNIT},data::{County,Item,Cell,Parameters},game::{Game,Action},ledger::{Refusal,Source,UNKNOWN},view::{SubjectiveView,Selection}};
use crate::{capability::{ActorCap,LocalOfferBook},game::{Agreement,Experience},index::{Site,Whom}};

// 主观决策只接收自己的体验和规则。可走的地点由已知地标及尚记得的经历投影，不转交异地存量。
// 世界、账本和全县挂单都不进这里，只留锁定本人的 cap 和锁定当前地点的 offer_book。
pub(crate) struct Belief<'a>{
    cap:ActorCap<'a>,
    county:&'a County,
    household_enabled:bool,
    packing_enabled:bool,
    skills_enabled:bool,
    orders:bool,
    mass:std::cell::OnceCell<i128>,
    load:Option<i128>,
    #[cfg(test)]
    builds:lazy_belief_023::Builds,
    view:SubjectiveView<'a>,
    agreements:Vec<&'a Agreement>,
    products:&'a crate::index::Products,
    usage:&'a crate::wear::Usage,
    nutrition:&'a [(String,Vec<i64>)],
    payer:bool,
    supply_contract:bool,
    focus:bool,
    flow:bool,
    kin:std::cell::OnceCell<Vec<std::borrow::Cow<'a,crate::memory::Kin>>>,
    pantry:std::cell::OnceCell<Vec<(crate::index::Good,i128)>>,
    // 只在同一份感知里复用每项需要的日用量和储备差。重做感知时全部丢弃。
    daily:std::cell::OnceCell<Vec<i64>>,
    next_need:std::cell::OnceCell<Option<i64>>,
    margins:std::cell::OnceCell<Vec<std::cell::OnceCell<i128>>>,
    sale_limit:std::cell::Cell<Option<(crate::index::Good,i128)>>,
    prices:std::cell::RefCell<exchange::Prices>,
    offer_book:LocalOfferBook<'a>,
    goods:goods::GoodsIndex,
    scale:i64,
    tools:&'a [String],
    recipes:&'a crate::index::Roster<crate::data::Recipe>,
    craft:std::cell::OnceCell<Vec<(&'a str,&'a crate::data::Recipe,i64)>>,
    town:Option<Site>,
    local_town:Option<Site>,
    filled:std::cell::OnceCell<Result<Vec<(usize,crate::index::Good)>,Refusal>>,
    unavailable:std::cell::OnceCell<Vec<&'a str>>,
    picking:Vec<(&'a str,&'a str,i128)>,
    recall:RecallView<'a>,
    location:Site,
    familiar:&'a [Site],
    room:i64,
    memories:&'a [Experience],
    items:&'a crate::index::Roster<Item>,
    parameters:&'a Parameters,
    day:i64,
    home:&'a str,
    residence:Option<&'a str>,
    trips:goods::Trips<'a>,
    hours:(i64,Option<i64>),
    market_active:bool,
    order_active:bool,
    itinerary:Option<(Site,i64,Cell)>,
    market_only:Option<Trip<'a>>,
    free:Vec<crate::index::Good>,
    routes_ready:bool,
    can_gather:bool,
    harvest:std::cell::OnceCell<Result<Vec<(Draw<'a>,i64,&'a str,i64)>,Refusal>>,
    storage:std::cell::OnceCell<work::Storage>,
}


// 覆盖层只活在一次 decide 内，不进入 Game 或存档。Arc 保留只读的 Sync 边界。
struct Overlay{
    job:Option<crate::memory::Order>,
    orders:Vec<(crate::index::Good,i128,crate::memory::Trace)>,
}

// 不实现 Deref；子模块无法从包装绕回权威 orders/job。
mod recall{
    use super::*;
    use crate::{index::{Good,Tap},memory::{Recall,Order,Trace,Fact,Tally,Deal,Bargain}};
    #[derive(Clone)]
    pub(super) struct RecallView<'a>{
        base:&'a Recall,
        overlay:Option<std::sync::Arc<Overlay>>,
        pub(super) currencies:&'a std::collections::BTreeSet<Good>,
        pub(super) stock:&'a Vec<Fact<Tap,i128>>,
        pub(super) markets:&'a Vec<Fact<Site,Tally>>,
        pub(super) wants:&'a Vec<(Good,i64)>,
        pub(super) stall:&'a Vec<(Good,i64)>,
        pub(super) deals:&'a Vec<Deal>,
        pub(super) haggle:&'a Vec<Bargain>,
        pub(super) market:Option<Site>,
        pub(super) buffer:Option<i64>,
    }
    impl<'a> RecallView<'a>{
        pub(super) fn new(base:&'a Recall,overlay:Option<std::sync::Arc<Overlay>>)->Self{
            Self{base,overlay,currencies:&base.currencies,stock:&base.stock,markets:&base.markets,
                wants:&base.wants,stall:&base.stall,deals:&base.deals,haggle:&base.haggle,
                market:base.market,buffer:base.buffer}
        }
        pub(super) fn job(&self)->Option<Order>{self.overlay.as_ref().map_or(self.base.job,|o|o.job)}
        pub(super) fn orders(&self)->&Vec<(Good,i128,Trace)>{
            self.overlay.as_ref().map_or(&self.base.orders,|o|&o.orders)
        }
        pub(super) fn market_evidence(&self,p:&Parameters,at:i64)->(bool,bool){self.base.market_evidence(p,at)}
        pub(super) fn remembers_market(&self,p:&Parameters,at:i64)->bool{self.base.remembers_market(p,at)}
        pub(super) fn draw(&self,tap:Tap,p:&Parameters,at:i64)->Option<i128>{self.base.draw(tap,p,at)}
    }
}
use recall::RecallView;

#[derive(Default)]
struct PendingOverlay{
    value:Option<std::sync::Arc<Overlay>>,
    #[cfg(test)]
    pending:bool,
}
impl PendingOverlay{
    fn set(&mut self,job:Option<crate::memory::Order>,orders:Vec<(crate::index::Good,i128,crate::memory::Trace)>){
        assert!(self.value.is_none());
        self.value=Some(std::sync::Arc::new(Overlay{job,orders}));
        #[cfg(test)]
        {self.pending=true;}
    }
    fn assert_flushed(&self){
        #[cfg(test)]
        assert!(!self.pending&&self.value.is_none(),"unflushed decision overlay at world write or exit");
    }
    fn flush(&mut self,game:&mut Game,id:impl Whom){
        if let Some(value)=self.value.take(){
            // Belief 必须先结束借用，故唯一剩余持有者就是本决策。
            let overlay=std::sync::Arc::try_unwrap(value).unwrap_or_else(|_|panic!("live overlay projection at flush"));
            let r=game.recall_mut(id);
            r.job=overlay.job;
            r.orders=overlay.orders;
            #[cfg(test)]
            {self.pending=false;overlay_tests::flushed();}
        }
        self.assert_flushed();
    }
}

// 写事务守护，合法独占世界：提交覆盖层和过账都从这里走。Belief 借不到它。
struct Decision<'a>{game:&'a mut Game,id:&'a str,pending:PendingOverlay}
impl Drop for Decision<'_>{
    fn drop(&mut self){
        self.pending.flush(self.game,self.id);
        self.pending.assert_flushed();
        #[cfg(test)]
        overlay_tests::exited();
    }
}

#[cfg(test)]
mod overlay_tests;
#[cfg(test)]
mod tool_load_tests;
#[cfg(test)]
mod rest_tests;
#[cfg(test)]
mod survival_030b;

// 候选只在本次感知中借用取用点和方法。选中开工或导出对照时才构造自有的动作。
#[derive(Clone,Copy,serde::Serialize)]
#[serde(into="Action")]
struct Draw<'a>{point:&'a str,stock:&'a str,method:&'a str,asked:i64}

impl From<Draw<'_>> for Action{
    fn from(d:Draw<'_>)->Self{
        Action::Work{point:d.point.into(),stock:d.stock.into(),method:d.method.into(),asked:d.asked}
    }
}

// 通常一个取用点只有一种产物。多种时才单独分配，仍按地点表原序比较。
#[derive(serde::Serialize)]
#[serde(untagged)]
enum Supplies<'a>{Single([&'a str;1]),List(Vec<&'a str>)}
impl<'a> std::ops::Deref for Supplies<'a>{
    type Target=[&'a str];
    fn deref(&self)->&Self::Target{match self{Self::Single(s)=>s,Self::List(v)=>v}}
}
struct Trip<'a>{
    place:&'a str,
    site:Site,
    minutes:i64,
    landing:Cell,
    products:Supplies<'a>,
    common:bool,
    hidden:bool,
    town:Option<Site>,
    tools:&'a [String],
}

// 派生表只活在本次 Belief 中。行程与依赖它的 heap 在同一私有容器内，
// 子模块只能借用切片，不能 push、清空或绕过 setter 改行程。
mod goods{
    use super::{Belief,Trip};
    use crate::index::Good;
    use std::cell::OnceCell;

    #[derive(Clone,Copy,Default,Debug,PartialEq,Eq)]
    pub(super) struct Lots{
        pub has:bool,
        pub stored:bool,
        pub carried:i128,
        pub largest:Option<i128>,
        pub sale:i128,
        pub wallet:i128,
    }
    #[derive(Clone,Copy,Default,Debug,PartialEq,Eq)]
    pub(super) struct Offers{pub sale:bool,pub buyer:bool}

    #[derive(Default)]
    pub(super) struct GoodsIndex{
        // 只列手边或记得的货种，按编号升序。没列的就是没有。
        lots:OnceCell<Vec<(Good,Lots)>>,
        offers:OnceCell<Vec<Offers>>,
        here:OnceCell<Vec<bool>>,
        #[cfg(test)]
        builds:[std::cell::Cell<usize>;3],
    }
    #[derive(Default)]
    pub(super) struct Trips<'a>{
        rows:Vec<Trip<'a>>,
        heap:OnceCell<Vec<bool>>,
        #[cfg(test)]
        builds:std::cell::Cell<usize>,
    }
    impl<'a> Trips<'a>{
        pub(super) fn set(&mut self,rows:Vec<Trip<'a>>){
            self.rows=rows;
            self.heap.take();
            #[cfg(test)]
            self.builds.set(0);
        }
        pub(super) fn heap(&self,b:&Belief<'_>,g:Good)->bool{
            let result=self.heap.get_or_init(||{
                #[cfg(test)]
                {self.builds.set(self.builds.get()+1);assert_eq!(self.builds.get(),1);}
                let mut rows=vec![false;b.products.names.len()];
                if b.town.is_none(){return rows;}
                let mut found=|Good(i):Good|rows[i]=b.products.solid[i]||b.products.vessel[i];
                for s in b.view.here.iter().filter(|s|s.available>0){found(b.products.tap_good[s.tap.0]);}
                for name in self.rows.iter().filter(|t|t.town==b.town).flat_map(|t|t.products.iter()){found(b.products.id[*name]);}
                rows
            })[g.0];
            // 退场条件：同机 A/B 定案后可删除测试对拍副本和计数。生产编译不含二者。
            #[cfg(test)]
            {
                let name=b.products.name(g);
                let old=(b.products.solid[g.0]||b.products.vessel[g.0])&&b.town.is_some()&&
                    (b.view.here.iter().any(|s|s.row.product==name&&s.available>0)||
                    self.rows.iter().any(|t|t.town==b.town&&t.products.contains(&name)));
                assert_eq!(result,old,"heap {g:?}");
            }
            result
        }
        #[cfg(test)]
        pub(super) fn builds(&self)->usize{self.builds.get()}
    }
    impl<'a> std::ops::Deref for Trips<'a>{
        type Target=[Trip<'a>];
        fn deref(&self)->&Self::Target{&self.rows}
    }
    impl<'a,'b> IntoIterator for &'b Trips<'a>{
        type Item=&'b Trip<'a>;
        type IntoIter=std::slice::Iter<'b,Trip<'a>>;
        fn into_iter(self)->Self::IntoIter{self.rows.iter()}
    }
    impl GoodsIndex{
        pub(super) fn lots(&self,b:&Belief<'_>,g:Good)->Lots{
            let result=self.lots.get_or_init(||{
                #[cfg(test)]
                {self.builds[0].set(self.builds[0].get()+1);assert_eq!(self.builds[0].get(),1);}
                fn at(rows:&mut Vec<(Good,Lots)>,g:Good)->&mut Lots{
                    let i=rows.binary_search_by_key(&g,|r|r.0).unwrap_or_else(|i|{rows.insert(i,(g,Lots::default()));i});
                    &mut rows[i].1
                }
                let mut rows=Vec::with_capacity(b.view.lots.len());
                for (key,l) in &b.view.lots{
                    if let Some(g)=l.good{
                        let row=at(&mut rows,g);
                        row.has=true;
                        row.stored|=l.place.is_some();
                    }
                    // 数量谓词原来按 resource 比较，存在谓词原来按 good 比较。
                    let Some(g)=l.good.or_else(||b.products.id.get(&l.resource).copied()) else{continue};
                    let row=at(&mut rows,g);
                    if l.place.is_none(){
                        row.carried+=l.qty;
                        row.largest=Some(row.largest.map_or(l.qty,|n|n.max(l.qty)));
                    }
                    if b.sale_lot(key,l){row.sale+=l.qty;}
                    if l.owner==b.view.id{row.wallet+=l.qty;}
                }
                for l in b.view.recalled.iter().flat_map(|(_,o)|&o.stored).filter(|l|l.spendable){
                    if let Some(&g)=b.products.id.get(&l.resource){at(&mut rows,g).wallet+=l.balance;}
                }
                rows
            });
            let result=result.binary_search_by_key(&g,|r|r.0).map_or_else(|_|Lots::default(),|i|result[i].1);
            #[cfg(test)]
            {
                let v=&b.view;
                let name=b.products.name(g);
                let old=Lots{
                    has:v.lots.iter().any(|(_,l)|l.good==Some(g)),
                    stored:v.lots.iter().any(|(_,l)|l.place.is_some()&&l.good==Some(g)),
                    carried:v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.resource==name).map(|(_,l)|l.qty).sum(),
                    largest:v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.resource==name).map(|(_,l)|l.qty).max(),
                    sale:v.lots.iter().filter(|(k,l)|l.resource==name&&b.sale_lot(k,l)).map(|(_,l)|l.qty).sum(),
                    wallet:v.lots.iter().filter(|(_,l)|l.owner==v.id&&l.resource==name).map(|(_,l)|l.qty)
                        .chain(v.recalled.iter().flat_map(|(_,o)|&o.stored).filter(|l|l.spendable&&l.resource==name).map(|l|l.balance)).sum(),
                };
                assert_eq!(result,old,"lots {g:?}");
            }
            result
        }
        pub(super) fn offers(&self,b:&Belief<'_>,g:Good)->Offers{
            let result=self.offers.get_or_init(||{
                #[cfg(test)]
                {self.builds[1].set(self.builds[1].get()+1);assert_eq!(self.builds[1].get(),1);}
                let mut rows=vec![Offers::default();b.products.names.len()];
                for o in b.view.offers.iter().filter(|o|!o.mine&&!o.busy){
                    // source_path 原谓词包含可见回复单，不增添 reply、qty 或 cannot 筛选。
                    if o.goods.wants_money{rows[o.goods.give.0].sale=true;}
                    if !o.reply&&!o.goods.gives_money{rows[b.products.id[o.want].0].buyer=true;}
                }
                rows
            })[g.0];
            #[cfg(test)]
            {
                let name=b.products.name(g);
                assert_eq!(result,Offers{
                    sale:b.view.offers.iter().any(|o|!o.mine&&!o.busy&&o.goods.give==g&&o.goods.wants_money),
                    buyer:b.view.offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.want==name&&!o.goods.gives_money),
                },"offers {g:?}");
            }
            result
        }
        pub(super) fn here(&self,b:&Belief<'_>,g:Good)->bool{
            let result=self.here.get_or_init(||{
                #[cfg(test)]
                {self.builds[2].set(self.builds[2].get()+1);assert_eq!(self.builds[2].get(),1);}
                let mut rows=vec![false;b.products.names.len()];
                for s in b.view.here.iter().filter(|s|s.available>0){rows[b.products.id[&s.row.product].0]=true;}
                rows
            })[g.0];
            #[cfg(test)]
            assert_eq!(result,b.view.here.iter().any(|s|s.row.product==b.products.name(g)&&s.available>0),"here {g:?}");
            result
        }
        #[cfg(test)]
        pub(super) fn builds(&self)->[usize;3]{std::array::from_fn(|i|self.builds[i].get())}
    }
}

#[cfg(test)]
mod goods_index_tests{
    use super::*;
    use crate::{day0::Day0,index::Good};
    use std::{fs,path::Path};

    fn exercise(b:&Belief<'_>){
        for _ in 0..2{
            for i in 0..b.products.names.len(){
                let g=Good(i);
                b.goods.lots(b,g);
                b.goods.offers(b,g);
                b.here_has(g);
                b.heap(g);
            }
        }
        assert_eq!(b.goods.builds(),[1,1,1]);
        assert_eq!(b.trips.builds(),1);
    }

    #[test]
    fn goods_index_empty_trips_invalidate_heap(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut game=Game::new(&c);
        game.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        for id in c.residents.keys(){
            let mut b=game.projected(&c,id).unwrap();
            // 开局尚无买单时生产投影会省略手艺。这里读本人真实已知手艺来检查路线写口。
            b.craft=std::cell::OnceCell::from(game.available_crafts(&c,id));
            assert!(b.trips.is_empty());
            exercise(&b);
            let before:Vec<_>=(0..c.products.names.len()).map(|i|b.heap(Good(i))).collect();
            game.routes(&c,id,&mut b);
            assert_eq!(b.trips.builds(),0);
            exercise(&b);
            if let Some(i)=(0..before.len()).find(|&i|!before[i]&&b.heap(Good(i))){
                assert!(b.trips.iter().any(|t|t.town==b.town&&t.products.contains(&c.products.name(Good(i)))));
                println!("GOODS-INVALIDATION {id} {} false->true static={:?} heap_per_version={}",
                    c.products.name(Good(i)),b.goods.builds(),b.trips.builds());
                return;
            }
        }
        panic!("no real route changes the empty-trip heap");
    }

    pub(super) fn copy_world(from:&Path,to:&Path){
        fs::create_dir_all(to).unwrap();
        for row in fs::read_dir(from).unwrap(){
            let row=row.unwrap();
            let path=to.join(row.file_name());
            if row.file_type().unwrap().is_dir(){copy_world(&row.path(),&path);}
            else{fs::copy(row.path(),path).unwrap();}
        }
    }

    fn sample(game:&Game,c:&County,seed:i64,phase:&str)->usize{
        let mut projections=0;
        let mut sales=0;
        let mut here=0;
        let mut witness=None;
        for id in c.residents.keys().filter(|id|!game.actors()[*id].lost){
            let mut b=game.projected(c,id).unwrap();
            exercise(&b);
            game.routes(c,id,&mut b);
            exercise(&b);
            projections+=1;
            for o in b.view.offers.iter().filter(|o|!o.mine&&!o.busy&&o.goods.wants_money){
                sales+=1;
                if witness.is_none(){witness=Some((id,b.view.site,o.seq,o.give,o.want));}
            }
            here+=b.view.here.iter().filter(|s|s.available>0).count();
        }
        assert!(projections>0&&here>0);
        game.verify_invariants(c).unwrap();
        println!("GOODS-SEED seed={seed} phase={phase} at={} projections={projections} sales={sales} here={here} static=[1,1,1] heap_per_version=1 witness={witness:?}",game.minute);
        sales
    }

    fn daily_and_real_market(seed:i64){
        // 此短局随 native CI 运行。本机只选另两条无推进的定向单测。
        let temporary=std::env::temp_dir().join(format!("county-goods-{seed}-{}-{}",std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let mut day=if seed==0{
            Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap()
        }else{
            // 完整生成种子 7 的真实 Day0，不在已生成的种子 0 世界上改 County.seed。
            for dir in ["ontology","actions","rules","schema","geo","bake"]{
                copy_world(&Path::new("../world").join(dir),&temporary.join(dir));
            }
            let path=temporary.join("rules/tables/worldgen.json");
            let mut doc:serde_json::Value=serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
            doc["rows"].as_array_mut().unwrap().iter_mut().find(|row|row["key"]=="worldSeed").unwrap()["value"]=seed.into();
            fs::write(path,serde_json::to_vec(&doc).unwrap()).unwrap();
            Day0::grid(&temporary,Path::new("--write")).unwrap();
            Day0::load(&temporary,&temporary.join("absent-snapshot")).unwrap()
        };
        assert_eq!(day.manifest.seed,seed);
        assert_eq!(day.initial.state["genesis"]["worldSeed"],seed);
        let c=County::take(&mut day).unwrap();
        let mut game=Game::new(&c);
        let opening=&day.initial.opening;
        let row=&opening[0];
        let town=row["slots"]["place"][0].as_str().unwrap();
        let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&c.homes[town][0]).unwrap();
        let result=game.act(&c,opening,&serde_json::json!({"payload":"act","act":row["act"],
            "slots":{"place":0,"species":0,"origin":0,"lodge":lodge}}));
        assert_eq!(result["result"],"ok");
        let open=c.parameters.market.hours(game.minute,c.day).0;
        let daily=game.minute+c.day;
        assert!(daily<open);
        game.advance(&c,daily,None).unwrap();
        assert_eq!(game.minute,daily);
        sample(&game,&c,seed,"daily");
        game.advance(&c,open,None).unwrap();
        assert_eq!(game.minute,open);
        let close=c.parameters.market.hours(game.minute,c.day).1.expect("first market must be open");
        assert!(open<close);
        let mut sales=sample(&game,&c,seed,"opening");
        // 日历开门并不保证此刻已有可见卖单。只在首集营业窗口内等分采样，
        // 最后一个样本仍在关门前；12 是采样段数上限，不改变模拟规则或时间。
        let stride=((close-open-1)/12+1).max(1);
        let mut samples=1;
        while sales==0&&game.minute<close-1{
            let at=(game.minute+stride).min(close-1);
            game.advance(&c,at,None).unwrap();
            assert_eq!(game.minute,at);
            assert_eq!(c.parameters.market.hours(game.minute,c.day).1,Some(close));
            sales=sample(&game,&c,seed,"market");
            samples+=1;
        }
        assert!(samples<=13);
        assert!(sales>0,"seed={seed} has no visible non-mine non-busy cash sale in first market [{open},{close})");
        println!("GOODS-MARKET seed={seed} open={open} close={close} hit={} samples={samples} sales={sales}",game.minute);
        if temporary.exists(){fs::remove_dir_all(temporary).unwrap();}
    }

    #[test]
    fn goods_index_seed0_covers_daily_and_real_market(){
        daily_and_real_market(0);
    }

    #[test]
    fn goods_index_seed7_covers_daily_and_real_market(){
        daily_and_real_market(7);
    }
}

#[derive(Clone)]
enum Plan{
    Start(Action,i64),
    Negotiate(&'static str,Selection),
    Idle(Option<i64>)
}

#[derive(Clone)]
// urgent：缓解的是已越过致死线前最后一道警戒线的需要。这类方案先于其余方案，同层再比效率。
struct Choice{goal:Option<(Site,usize)>,plan:Plan, benefit:i128,cost:i128,urgent:bool}
// 议价时当面卖成一笔后，原版沿用这轮已经排好的行动与采购需要。
// 只重读已变动的手边账和挂单，不再次开谈。
#[derive(Clone)]
struct AfterSale{
    choice:Option<Choice>,
    shopping:Vec<(usize,i64)>,
    felt:bool,
    broke:bool,
    lacking:bool,
}
impl Choice{
    // 候选按原顺序比较，严格胜出时才复制动作所需的账户名、批号或目的地。
    fn select(best:&mut Option<Self>,benefit:i128,cost:i128,make:impl FnOnce()->(Option<(Site,usize)>,Plan)){
        if best.as_ref().is_none_or(|b|benefit*b.cost>b.benefit*cost){
            let (goal,plan)=make();
            *best=Some(Self{goal,plan,benefit,cost,urgent:false});
        }
    }
    fn consider(self,best:&mut Option<Self>){
        let wins=best.as_ref().is_none_or(|b|if self.urgent==b.urgent{self.benefit*b.cost>b.benefit*self.cost}else{self.urgent});
        if wins{*best=Some(self);}
    }
    fn urgent(mut self,yes:bool)->Self{self.urgent=yes;self}
    fn local(best:&mut Option<Self>,minutes:i64,relief:i64,left:i64,action:impl FnOnce()->Action){
        Self::select(best,relief.into(),minutes as i128*left as i128,||(None,Plan::Start(action(),minutes)));
    }
}

fn ceiling(x:i128,d:i64)->i64{((x+d as i128-1)/d as i128) as i64}

// 会致死的需要已越过致死线前最后一道警戒线。没有中间线时以致死线本身为界。
fn critical(n:&Need)->bool{
    let Some(end)=n.lethal else{return false};
    n.severity>=n.marks.iter().copied().filter(|&m|m<end).next_back().unwrap_or(end)
}

impl Belief<'_>{
    // 只复核额外工具重量；物品、持有状态和真实决策均保持原样。
    fn checked_tool(&self,c:&County,place:&str,replay:impl FnOnce(&mut Belief<'_>)->Result<bool,Refusal>)->Result<Option<Plan>,Refusal>{
        let Some(candidate)=self.pack_tool(c,place) else{return Ok(None)};
        let Plan::Start(Action::Stow{direction:crate::data::Direction::Pick,owner,key,qty:1,..},_)=&candidate else{return Ok(None)};
        let Some((_,lot))=self.view.lots.iter().find(|(k,l)|*k==key&&l.owner==*owner) else{return Ok(None)};
        let mass=self.carried_mass()+i128::from(c.items[&lot.resource].mass);
        let v=&self.view;
        let speed=v.motion.speed(&c.parameters.speed,c.scale,mass);
        if speed<=0{return Ok(None);}
        let core=SubjectiveView{id:v.id,site:v.site,body:v.body.clone(),motion:v.motion,lots:v.lots.clone(),
            here:v.here.iter().map(|s|crate::view::LocalStock{point:s.point,tap:s.tap,row:s.row,available:s.available}).collect(),
            known:vec![],recalled:v.recalled.clone(),offers:self.cap.visible_terms(c,&v.lots),speed,minute:v.minute};
        let mut probe=self.cap.rebuild_belief(c,core,self,mass)?;
        if self.routes_ready{self.cap.fill_routes(c,&mut probe);}
        let keep=match replay(&mut probe){Ok(keep)=>keep,Err(e) if crate::ledger::precondition(e)=>return Ok(None),Err(e)=>return Err(e)};
        match probe.check(){Ok(())=>{},Err(e) if crate::ledger::precondition(e)=>return Ok(None),Err(e)=>return Err(e)}
        Ok(keep.then_some(candidate))
    }
    fn here_has(&self,g:crate::index::Good)->bool{self.goods.here(self,g)}
    fn for_money_sale(&self,g:crate::index::Good)->bool{self.goods.offers(self,g).sale}
    fn carried_mass(&self)->i128{
        // 托管货不可拿取，仍压在本人身上。负重与采收上限只能共用权威称量，不能缓存可支配货的重量。
        self.load.unwrap_or_else(||*self.mass.get_or_init(||self.cap.carried_mass(self.county)))
    }

    // 本人第 idx 项需要按货种编号排的原始补给量。
    fn units(&self,idx:usize)->Option<&'_ [i64]>{self.nutrition.get(idx).map(|(_,units)|units.as_slice())}
    // 只读物品和物种表。摄入收益仍用本人当前的储备、胃容量及曲线计算。
    fn nutrition_at(&self,idx:usize,name:&str)->i64{
        let b=&self.view.body;
        if let Some(units)=self.units(idx){return self.products.id.get(name).map_or(0,|g|units[g.0]);}
        self.items.get(name).and_then(|it|it.supply[&b.species].get(&b.needs[idx].id)).copied().unwrap_or(0)
    }

    fn portion(&self,idx:usize,item:&Item,have:i128)->Option<(i64,i64,i64)>{
        let v=&self.view;
        let (qty,benefit)=v.body.serving(idx,item,have,self.room)?;
        let pace=self.parameters.pace[item.volumes.keys().next()?];
        Some((qty,ceiling(item.mass as i128*qty as i128,pace),benefit))
    }

    fn left(&self,n:&Need)->i64{
        let time=|s:i64,r:i64|ceiling(s as i128*self.day as i128,r).max(1);
        if n.awake<=0{return 1;}
        if let Some(m)=n.marks.iter().find(|&&m|m>n.severity){return time(*m-n.severity,n.awake);}
        if let Some(b)=self.view.body.needs.iter().find(|b|Some(&b.id)==n.overflow.as_ref()){
            let rate=ratio(n.awake,n.reserve,b.reserve);
            if let Some(m)=b.marks.iter().find(|&&m|m>b.severity&&rate>0){
                return time(UNIT-n.severity,n.awake)+time(*m-b.severity,rate);
            }
        }
        time(UNIT,n.awake)
    }

    fn relief(&self,idx:usize,n:&Need,left:i64)->Option<Choice>{
        self.local_relief(idx,n,left,false,None)
    }

    fn local_relief(&self,idx:usize,n:&Need,left:i64,intake_only:bool,held:Option<(&str,i64)>)->Option<Choice>{
        let v=&self.view;
        let mut best=None;
        let supply=self.units(idx);
        for (k,l) in &v.lots{
            if supply.zip(l.good).is_some_and(|(units,g)|units[g.0]<=0){continue;}
            let reserved=held.filter(|(key,_)|l.owner==v.id&&l.place.is_none()&&*key==k.as_str()).map_or(0,|(_,q)|i128::from(q));
            if let Some((qty,time,benefit))=self.items.get(&l.resource).and_then(|it|self.portion(idx,it,l.qty-reserved)){
                Choice::local(&mut best,time,benefit,left,||Action::Ingest{
                    from:Source::Lot(l.owner.clone(),(*k).clone()),resource:l.resource.clone(),qty});
            }
        }
        if !intake_only&&n.asleep<0{
            if let Some(time)=v.body.sleep(self.day){Choice::local(&mut best,time,n.severity,left,||Action::Sleep);}
        }
        for s in v.here.iter().filter(|s|s.row.facility){if let Some((qty,time,benefit))=self.portion(idx,&self.items[&s.row.product],s.available){
            Choice::local(&mut best,time,benefit,left,||Action::Ingest{
                from:Source::Field(s.row.unit.clone(),s.row.stock.clone()),resource:s.row.product.clone(),qty});
        }}
        let urgent=critical(n);
        // 快渴死、快饿死时眼前能直接吃喝就先吃喝，不先装罐添重。
        if intake_only||urgent&&best.is_some(){return best.map(|b|b.urgent(urgent));}
        for (action,time,product,qty) in match self.draws(){Ok(rows)=>rows,Err(_)=>return None}{
            let unit=self.nutrition_at(idx,product);
            if unit>0{
                Choice::local(&mut best,time,ratio(unit,UNIT,n.reserve)*qty,left,||action.into());
            }
        }
        best.map(|b|b.urgent(urgent))
    }

    fn next_need(&self)->Option<i64>{
        *self.next_need.get_or_init(||self.view.body.alarm(self.day,false,true))
    }

    fn idle_delay(&self)->Option<i64>{
        let v=&self.view;
        let market=self.recall.market.map(|_|self.hours.0-v.minute);
        let mut next=self.next_need().into_iter().chain(market).min();
        for (i,n) in v.body.needs.iter().enumerate().filter(|(_,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)){
            let mut check=|name:&str|{
                let supply=self.nutrition_at(i,name);
                if supply<=0{return;}
                let piece=ratio(supply,UNIT,n.reserve);
                if let Some(dt)=v.body.usable_in(i,piece,self.day,v.minute,&self.parameters.emptying){
                    next=Some(next.map_or(dt,|old|old.min(dt)));
                }
            };
            let supply=self.units(i);
            for (_,l) in &v.lots{
                if supply.zip(l.good).is_some_and(|(units,g)|units[g.0]<=0){continue;}
                check(&l.resource);
            }
            for stock in &v.here{if stock.available>0{check(&stock.row.product);}}
            let weight=v.body.gravity(i);
            for m in self.memories.iter().filter(|m|m.need==i&&m.seen.fresh(self.parameters,v.minute)){
                if m.stuck.is_none_or(|w|weight>w){check(&m.resource);}
            }
            for t in &self.trips{
                if let Some(name)=self.known_at(t,i){check(name);}
            }
        }
        next
    }

    fn refill_wait(&self)->Option<i64>{
        let v=&self.view;
        let mut wait=None;
        for (i,n) in v.body.needs.iter().enumerate().filter(|(_,n)|n.lethal.is_some()&&n.severity>0&&n.severity>=n.feel.unwrap_or(0)){
            for s in v.here.iter().filter(|s|s.row.facility&&s.available>0){
                let piece=ratio(self.nutrition_at(i,&s.row.product),UNIT,n.reserve);
                // 只等胃里腾地方。缺口还不到一份时不在此空等。
                if piece<=0||v.body.takes(i)<piece{continue;}
                if let Some(dt)=v.body.usable_in(i,piece,self.day,v.minute,&self.parameters.emptying).filter(|&dt|dt>0){
                    wait=Some(wait.map_or(dt,|w:i64|w.min(dt)));
                }
            }
        }
        wait
    }

    fn requires_route(&self)->bool{
        let v=&self.view;
        (self.recall.job().is_some()||self.order_active||self.market_active||
            self.recall.wants.iter().any(|&(g,_)|self.products.fuel[g.0]))
            && !v.offers.iter().any(|o|o.mine&&o.reply)
            && !v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0))
            && (v.site!=self.home||!v.lots.iter().any(|(_,l)|l.for_home(v.id,&v.body,self.items,self.products)))
    }

    fn evaluate(&self,intent:&mut work::Intent)->Option<Plan>{
        let v=&self.view;
        let resume=intent.resume.take();
        let mut choice=None;
        let mut unmet=Vec::new();
        let dying=v.body.needs.iter().any(critical);
        if resume.is_none()&&!v.offers.is_empty(){
            // 快不行了不站着等对方回价。
            if let Some(until)=v.offers.iter().filter(|o|o.mine&&o.reply&&!dying).map(|o|o.expires-v.minute).min(){
                return Some(Plan::Idle(Some(until)));
            }
            if let Some(plan)=self.sell(None){return Some(plan);}
        }
        // 只在同一份感知内从首次缺少本地方案的需要接着选。前面各项均有
        // 本地方案，按原有优先级不会再试异地。仍按需要原序逐一比较。
        let current=resume.map(|(idx,left,prior)|{choice=prior;(idx,left)});
        for (idx,n) in v.body.needs.iter().enumerate().skip(current.map_or(0,|p|p.0)).filter(|(_,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)){
            let left=if let Some((_,left))=current.filter(|p|p.0==idx){left}else{
                let left=self.left(n);
                if let Some(step)=self.relief(idx,n,left){step.consider(&mut choice);continue;}
                if !self.routes_ready{
                    intent.resume=Some((idx,left,choice));
                    return None;
                }
                left
            };
            if let Some(step)=self.journey(idx,n,left){step.consider(&mut choice);}
            else{
                // 眼前能补但暂时吃不下、仍愿去试、或记得能白取时，不为此项求购。
                let helps=|name:&str|self.nutrition_at(idx,name)>0;
                let supply=self.units(idx);
                if v.lots.iter().any(|(_,l)|supply.zip(l.good).map_or_else(||helps(&l.resource),|(units,g)|units[g.0]>0))||
                    v.here.iter().any(|s|s.available>0&&helps(&s.row.product))||
                    self.trips.iter().any(|t|!t.hidden&&self.known_at(t,idx).is_some()){continue;}
                unmet.push((idx,n.severity));
            }
        }
        // 快渴死、快饿死又无处可补，多半是背的货压慢了脚步：先放下一批再择路。
        let stuck:Vec<usize>=unmet.iter().map(|x|x.0).filter(|&i|critical(&v.body.needs[i])).collect();
        if !stuck.is_empty(){
            if let Some(plan)=self.shed(&stuck){return Some(plan);}
        }
        // 已到可采食物的地点且手中尚有饮水，趁手收下一批再喝。
        // 只推迟随身饮用，不能错过任何身体警戒线或放下现成食物去重复收取。
        if matches!(choice.as_ref().map(|x|&x.plan),Some(Plan::Start(Action::Ingest{from:Source::Lot(owner,_),resource,..},_))
            if owner==v.id&&self.products.vessel[self.products.id[resource].0]){
            for (draw,time,product,_) in match self.harvest(){Ok(rows)=>rows,Err(_)=>return None}{
                if self.products.vessel[self.products.id[*product].0]||!self.affords(*time){continue;}
                if v.body.needs.iter().enumerate().any(|(i,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&self.nutrition_at(i,product)>0
                    &&!v.lots.iter().any(|(_,l)|self.nutrition_at(i,&l.resource)>0))
                    &&v.body.needs.iter().all(|n|n.awake<=0||self.left(n)>*time){
                    return Some(Plan::Start((*draw).into(),*time));
                }
            }
        }
        let felt=v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0));
        let at_market=self.recall.market==Some(self.location);
        let broke=!unmet.is_empty()&&!self.has_money();
        let lacking=felt&&!broke&&self.cannot_buy_here(&unmet,at_market)&&self.earnings_safe(0);
        let may_earn=!felt||broke||lacking;
        let pressure=if broke{unmet.iter().map(|x|x.1).max().unwrap_or(0)}else{0};
        let shopping=self.shopping(unmet);
        if !shopping.is_empty()&&!self.routes_ready{return None;}
        if !v.offers.is_empty(){
            let heard=v.offers.iter().any(|o|!o.mine&&o.reply);
            if let Some(plan)=self.buy(&shopping,heard){return Some(plan);}
            if heard||at_market&&may_earn{
                if let Some(plan)=self.sell(Some((heard,pressure))){
                    if matches!(plan,Plan::Negotiate("offer.accept",_)){
                        intent.sold=Some(AfterSale{choice,shopping,felt,broke,lacking});
                    }
                    return Some(plan);
                }
            }
        }
        self.after_talk(intent,AfterSale{choice,shopping,felt,broke,lacking})
    }

    // 缺的东西此刻在眼前买不到，或口袋里的钱不够任何一份现货的要价。
    // 不在集上时只算集市未开的时候，开市了仍先去买。
    fn cannot_buy_here(&self,unmet:&[(usize,i64)],at_market:bool)->bool{
        if unmet.is_empty()||!at_market&&self.hours.1.is_some(){return false;}
        let v=&self.view;
        let mut purse=None;
        for o in v.offers.iter().filter(|o|!o.mine&&!o.busy&&o.goods.wants_money&&!o.goods.gives_money&&
            unmet.iter().any(|&(i,_)|self.nutrition_at(i,o.give)>0)){
            // 只有遇到相关卖单才清点随身可花的钱；家中的记忆存款不计入。
            let (small,extra)=purse.get_or_insert_with(||{
                let mut small:[Option<(crate::index::Good,i128)>;4]=[None;4];
                let mut extra=Vec::<(crate::index::Good,i128)>::new();
                for (_,l) in v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.owner==v.id&&l.spendable){
                    let Some(g)=l.good.filter(|g|self.products.medium[g.0]) else{continue};
                    if let Some(row)=small.iter_mut().flatten().find(|r|r.0==g){row.1+=l.qty;}
                    else if let Some(row)=extra.iter_mut().find(|r|r.0==g){row.1+=l.qty;}
                    else if let Some(slot)=small.iter_mut().find(|r|r.is_none()){*slot=Some((g,l.qty));}
                    else{extra.push((g,l.qty));}
                }
                (small,extra)
            });
            let wallet=small.iter().flatten().chain(extra.iter()).find(|r|r.0==o.goods.want).map_or(0,|r|r.1);
            if i128::from(o.want_qty)<=wallet{return false;}
        }
        true
    }

    // 工单用真实余命核算整段成本，普通出行仍走 affords 的保守警戒线。
    // 接受交易即时过账；加工、取料与往返时间由调用者合计。
    fn earnings_safe(&self,minutes:i64)->bool{
        let body=&self.view.body;
        if !body.needs.iter().any(critical){return true;}
        if minutes<0||body.needs.iter().any(|n|n.lethal.is_some_and(|m|n.severity>=m))
            ||body.lifetime(self.day,false).is_some_and(|life|minutes>=life){return false;}
        let urgent:Vec<_>=body.needs.iter().enumerate().filter(|(_,n)|n.severity>0&&n.severity>=n.feel.unwrap_or(0)&&self.deadly(n))
            .map(|(i,n)|(i,n.severity)).collect();
        if urgent.iter().any(|&(i,_)|self.local_relief(i,&body.needs[i],self.left(&body.needs[i]),true,None).is_some()){return false;}
        self.cannot_buy_here(&urgent,self.recall.market==Some(self.location))
    }

    fn after_talk(&self,intent:&mut work::Intent,state:AfterSale)->Option<Plan>{
        let AfterSale{choice,shopping,felt,broke,lacking}=state;
        let v=&self.view;
        let at_market=self.recall.market==Some(self.location);
        let may_earn=!felt||broke||lacking;
        let materials=if at_market&&may_earn{self.materials()}else{vec![]};
        self.bids(&shopping,intent,&materials);
        if at_market{
            self.missing_goods(intent,&materials);
            if may_earn{
                if self.hours.1.is_some(){self.ask_listings(intent,&materials);}
                else if v.offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.goods.gives_money){
                    let mut asks=work::Intent::default();
                    self.ask_listings(&mut asks,&materials);
                    intent.listings.extend(asks.listings.into_iter().filter(|(_,s)|
                        v.lots.iter().find(|(k,_)|**k==s.from).and_then(|(_,l)|l.good).is_some_and(|good|
                            v.offers.iter().any(|o|!o.mine&&!o.reply&&!o.busy&&o.goods.gives_money&&o.goods.want==good))));
                }
            }
        }
        // 在家先归户；在外已有更优先的去处时，不必清点要带回家的货。
        if v.site==self.home{
            if let Some(delivery)=self.deliver(){return Some(delivery);}
        }
        if let Some(step)=choice{
            if matches!(step.plan,Plan::Start(Action::Sleep,_)){
                if let Some(tidy)=self.unload(intent){return Some(tidy);}
                return Some(self.doze(step.plan));
            }
            intent.goal=step.goal;
            return Some(step.plan);
        }
        // 站在随取随用的补给处，胃满了还觉得缺：等胃空出地方接着吃喝，不来回跑。
        if let Some(dt)=self.refill_wait(){return Some(Plan::Idle(Some(dt)));}
        // 家里等着用的货先送回去，柴、盐和口粮同一条规则。人在集上，正开市或记得有人收、有人卖，
        // 就先做完眼前的买卖。捡柴、备料要离开集市，仍排在送货后面。
        let mut homeward=None;
        if !felt&&self.recall.job().is_none(){
            if v.site!=self.home&&self.homebound(false){
                if !self.routes_ready{return None;}
                homeward=self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)).map(Self::go);
                if homeward.is_some()&&!(at_market&&self.market_active){return homeward;}
            }
            if homeward.is_none(){
                // 熟了的主粮要算去田里的路。已站在田里、还背得动就在脚下收，不必算路。
                if !self.routes_ready&&self.wants_store()&&!self.store_here(){return None;}
                if self.routes_ready&&self.store_goods().iter().any(|&(g,_)|self.storage_sale(g)>0){
                    if let Some(step)=self.market_trip(intent,felt,broke,&shopping,self.hours.1){return Some(step);}
                }
                if let Some(step)=self.replenish(){return Some(step);}
            }
        }
        let (_,close)=self.hours;
        if self.recall.job().is_some()||v.offers.iter().any(|o|!o.mine&&!o.reply)||self.market_active||self.order_active{
            if !self.routes_ready{return None;}
            if may_earn{
                let safe=|step:&Plan|match step{
                    Plan::Start(_,dt) if v.body.needs.iter().any(critical)=>self.earnings_safe(*dt),
                    Plan::Start(Action::Walk{..},dt) if broke||lacking=>self.affords(*dt),
                    _=>true,
                };
                if let Some((step,job))=self.work_order().filter(|(step,_)|safe(step)){
                    intent.job=Some(job);
                    return Some(step);
                }
                intent.drop_job=true;
                let waiting=close.is_some()&&self.has_money()&&materials.iter().any(|(g,_)|
                    intent.listings.iter().any(|(_,s)|s.want==self.products.name(*g)));
                // 眼前有人收手里的货，不为备别的货中途离场。
                let serving=at_market&&close.is_some()&&self.order_active&&v.offers.iter().any(|o|
                    !o.mine&&!o.reply&&!o.busy&&!o.goods.wants_money&&
                    v.lots.iter().any(|(k,l)|self.sale_lot(k,l)&&l.good==Some(o.goods.want)&&l.qty>=o.want_qty.into())
                    &&self.ready_to_sell(o.goods.want)>=o.want_qty.into());
                if !waiting&&!serving&&homeward.is_none(){
                    if let Some(step)=self.supply().filter(safe){return Some(step);}
                }
            }
            if let Some(step)=self.market_trip(intent,felt,broke,&shopping,close){return Some(step);}
        }
        if v.site!=self.home&&self.homebound(true){
            if !self.routes_ready{return None;}
            if let Some(t)=self.trips.iter().find(|t|t.place==self.home&&self.affords(t.minutes)){
                return Some(Plan::Start(Action::Walk{place:self.home.into(),landing:t.landing.clone()},t.minutes));
            }
        }
        if let Some(tidy)=self.unload(intent){return Some(tidy);}
        Some(Plan::Idle(self.idle_delay()))
    }
}

impl<'a> Belief<'a>{
    // 与报价页标记挂单人此刻不能交割的写法相同。
    fn set_aside(&mut self,refused:&[(String,Refusal)]){
        for o in &mut self.view.offers{
            if let Some(&(_,why))=refused.iter().find(|(key,_)|key==o.id){(o.reason,o.busy)=(Some(why),true);}
        }
    }

    fn choose_plan(&mut self,intent:&mut work::Intent,after:Option<&AfterSale>)->Result<Option<Plan>,Refusal>{
        use crate::phases::Phase;
        let (cap,c)=(self.cap,self.county);
        if !self.routes_ready&&(after.is_some()||self.view.offers.iter().any(|o|!o.mine)||self.requires_route()){
            let _span=Phase::Travel.start();cap.fill_routes(c,self);
        }
        let local=Phase::LocalChoice.start();
        let choice=match after{Some(state)=>self.after_talk(intent,state.clone()),None=>self.evaluate(intent)};
        drop(local);self.check()?;
        match choice{
            Some(plan)=>Ok(Some(plan)),
            None=>{
                *intent=work::Intent{resume:intent.resume.take(),..Default::default()};
                let travel=Phase::Travel.start();cap.fill_routes(c,self);drop(travel);
                let _span=Phase::FullChoice.start();
                let choice=self.evaluate(intent);self.check()?;Ok(choice)
            }
        }
    }
}

impl Game{
    fn walk_tool(&self,c:&County,id:impl Whom,b:&Belief<'_>,place:&str,after:Option<&AfterSale>)->Result<Option<Plan>,Refusal>{
        let id=id.whom(self.actors());
        debug_assert_eq!(id.name(),b.view.id);
        b.checked_tool(c,place,|probe|{
            let plan=probe.choose_plan(&mut work::Intent::default(),after)?;
            Ok(matches!(plan,Some(Plan::Start(Action::Walk{place:ref next,..},_)) if next==place))
        })
    }
    fn agreement_tool(&self,c:&County,id:impl Whom,b:&Belief<'_>,place:&str)->Result<Option<Plan>,Refusal>{
        let id=id.whom(self.actors());
        debug_assert_eq!(id.name(),b.view.id);
        b.checked_tool(c,place,|probe|Ok(probe.cap.agreement_walk(probe.county,probe).is_some_and(|next|next==place)))
    }
    // 现金交割已落账，只在集市营业、本人未忙且确有下一笔买卖时提前醒来。
    pub(crate) fn cash_continuation(&self,c:&County,id:impl Whom)->bool{
        let id=id.whom(self.actors());
        let a=&self.actors()[id];
        let market=c.visitors.get(id.name()).or_else(||c.residents.get(id.name())).and_then(|r|r.market.as_deref());
        if a.busy()||a.outside()||market!=Some(a.site())||c.parameters.market.hours(self.minute,c.day).1.is_none(){return false;}
        a.departure(c).is_some()&&self.caravan_continuation(c,&id)
    }

    pub(crate) fn available_crafts<'a>(&self,c:&'a County,id:impl Whom)->Vec<(&'a str,&'a crate::data::Recipe,i64)>{
        let id=id.whom(self.actors());
        let a=&self.actors()[id];
        let mut small=[None;16];
        let mut large;
        let skills=if c.products.skills<=small.len(){&mut small[..c.products.skills]}
            else{large=vec![None;c.products.skills];large.as_mut_slice()};
        c.recipes.iter().zip(&c.products.recipe_skill).filter(|((_,r),_)|!r.outputs.is_empty()).filter_map(|((name,r),&k)|{
            let skill=(*skills[k].get_or_insert_with(||a.score(c,&r.skill,self.minute).1))?;
            c.parameters.craft_minutes(c.scale,r,skill,1).ok()?;
            r.outputs.iter().any(|o|work::yield_per_batch(&c.parameters,c.scale,r,skill,o.qty)>0)
                .then_some((name.as_str(),r,skill))
        }).collect()
    }

    fn perceive_core<'a>(&'a self,c:&'a County,id:impl Whom+'a)->SubjectiveView<'a>{
        let id=id.whom(self.actors());
        use crate::phases::Phase;
        #[cfg(test)]
        overlay_tests::core();
        let mut v={let _span=Phase::Perception.start();self.local_goods(c,id)};
        v.offers={let _span=Phase::Quotes.start();self.ledger_terms(c,id,v.site,&v.lots)};
        v
    }

    fn projected<'a>(&'a self,c:&'a County,id:impl Whom+'a)->Result<Belief<'a>,Refusal>{
        let id=id.whom(self.actors());
        self.believe_with_timing(c,id,self.perceive_core(c,id),RecallView::new(&self.actors()[id].recall,None),true,None)
    }

    fn believe<'a>(&'a self,c:&'a County,id:impl Whom+'a,v:SubjectiveView<'a>,recall:RecallView<'a>)->Result<Belief<'a>,Refusal>{
        let id=id.whom(self.actors());
        self.believe_with_timing(c,id,v,recall,false,None)
    }

    // 同一人换一份负重重做感知，沿用原来的记忆投影。世界由本人句柄转来，感知自身不持有。
    pub(crate) fn rebelieve<'a>(&'a self,c:&'a County,id:impl Whom+'a,v:SubjectiveView<'a>,prior:&'a Belief<'_>,load:i128)->Result<Belief<'a>,Refusal>{
        let id=id.whom(self.actors());
        self.believe_with_timing(c,id,v,prior.recall.clone(),false,Some(load))
    }

    fn believe_with_timing<'a>(&'a self,c:&'a County,id:impl Whom+'a,mut v:SubjectiveView<'a>,recall:RecallView<'a>,projection:bool,load:Option<i128>)->Result<Belief<'a>,Refusal>{
        let id=id.whom(self.actors());
        use crate::phases::Phase;
        // 完整投影才记分项；覆盖层重建由调用处的 Memory 计时。
        let detail=|phase:Phase|projection.then(||phase.start()).flatten();
        let a=&self.actors()[id];
        let cap=ActorCap::new(self,id);
        let hours=c.parameters.market.hours(self.minute,c.day);
        let open=hours.1.is_some();
        let visit=open||recall.remembers_market(&c.parameters,self.minute);
        // 同一份感知只筛一次本人可见的条款。交易或签约后与报价一起重新投影。
        let agreements=self.known_agreements_for(id);
        let supply=agreements.iter().any(|r|r.issuer!=id.name()&&r.deliver.source.is_none());
        let order_active=recall.orders().iter().any(|&(g,_,t)|t.fresh(&c.parameters,self.minute)&&work::current(&c.products,&v,c.day,hours.1,g,t));
        let orders=supply||recall.job().is_some()||order_active;
        let commerce=visit||orders||!v.offers.is_empty()||recall.market==Some(a.location());
        let payer=v.lots.iter().any(|(_,l)|l.place.is_none()&&l.spendable&&l.good.is_some_and(|g|c.products.medium[g.0]));
        let household_enabled=commerce||payer||v.lots.iter().any(|(_,l)|l.for_home(&id,&v.body,&c.items,&c.products));
        let equipment=detail(Phase::Equipment);
        let mut picking=vec![];
        let itinerary=detail(Phase::Itinerary);
        let carried=load.map_or_else(std::cell::OnceCell::new,std::cell::OnceCell::from);
        let mass=||*carried.get_or_init(||cap.carried_mass(c));
        // 备货与途中补给共用脚下器具装载投影。补给可取盛物器具，待售不可。
        let route=recall.market.filter(|&m|visit&&m!=a.location()&&v.lots.iter().any(|(_,l)|l.place.is_some())).and_then(|market|{
            v.speed=v.motion.speed(&c.parameters.speed,c.scale,mass());
            c.journey_in(Some(&self.travel),a.location(),a.pos(),market,v.minute,v.speed).ok().map(|(dt,cell)|(market,dt.max(1),cell))
        });
        drop(itinerary);
        let packing_enabled=commerce||route.as_ref().is_some_and(|(_,dt,_)|v.body.needs.iter().any(|n|Belief::pack_for(n,2**dt+hours.1.map_or(0,|close|(close-v.minute-*dt).max(0)),c.day).is_some()));
        let job_offer=v.offers.iter().any(|o|!o.mine&&!o.busy&&!o.reply&&c.products.made[o.goods.want.0]);
        let skills_enabled=job_offer&&recall.market==Some(a.location())||
            (orders||open||job_offer)&&(!payer||!v.body.needs.iter().any(|n|n.severity>0&&n.severity>=n.feel.unwrap_or(0)));
        if v.lots.iter().any(|(_,l)|l.place.is_some()){
            for other in self.family_here(id.i()){
                let b=&self.actors()[other];
                if let Some(crate::game::Activity{action:Action::Stow{
                    direction:crate::data::Direction::Pick,owner,key,qty,..},..})=b.activity(){
                    picking.push((owner.as_str(),key.as_str(),*qty as i128));
                }
            }
        }
        drop(equipment);
        let room=v.body.room(self.minute,&c.parameters.emptying);
        let town=c.geo.town[a.home.as_ref().and_then(|s|c.geo.by_name.get(s)).copied().unwrap_or(a.location()).0];
        let local_town=c.geo.town[a.location().0];
        // 补给表各行与身体各项需要逐一对上才按编号取。对不上时整张不用，逐件读物品表。
        let nutrition=c.products.supply.get(&v.body.species).filter(|rows|rows.iter().map(|(id,_)|id).eq(v.body.needs.iter().map(|n|&n.id)))
            .map_or(&[][..],Vec::as_slice);
        Ok(Belief{cap,county:c,household_enabled,packing_enabled,skills_enabled,orders,mass:carried,load,
            #[cfg(test)]
            builds:lazy_belief_023::Builds::new(),
            kin:Default::default(),pantry:Default::default(),unavailable:Default::default(),agreements,offer_book:LocalOfferBook::seen_by(self.book(),&v),view:v,supply_contract:supply,
            daily:Default::default(),next_need:Default::default(),margins:Default::default(),prices:Default::default(),
            filled:Default::default(),local_town,products:&c.products,usage:&c.usage,nutrition,payer,
            sale_limit:Default::default(),goods:Default::default(),
            focus:self.metrics.focus.contains(id.name()),
            flow:self.metrics.flow,
            scale:c.scale,recipes:&c.recipes,craft:Default::default(),tools:&c.geo.tools[a.location().0],town,picking,recall,
            location:a.location(),familiar:&a.familiar,room,memories:&a.trials,items:&c.items,parameters:&c.parameters,day:c.day,
            home:a.work_at(c),residence:a.home.as_deref(),trips:Default::default(),hours,market_active:visit,order_active,itinerary:route,market_only:None,free:vec![],
            routes_ready:false,can_gather:false,harvest:Default::default(),storage:Default::default()})
    }

    // 本地已能满足的需要不会使用异地方案。只在缺少本地选项时投影旅程。
    pub(crate) fn routes<'a>(&'a self,c:&'a County,id:impl Whom,belief:&mut Belief<'a>){
        let id=id.whom(self.actors());
        if belief.routes_ready{return;}
        let a=&self.actors()[id];
        self.bearings(c,&mut belief.view);
        let v=&belief.view;
        let delivery=belief.agreements.iter().find(|r|r.deliver.source.is_none()&&r.counterparty.as_deref()==Some(&id))
            .map(|r|c.geo.by_name.get(&r.place).copied());
        let commerce=delivery.is_some()||belief.supply_contract||
            belief.market_active||!belief.craft().is_empty()||!v.offers.is_empty()||belief.recall.job().is_some()||belief.order_active;
        // 备粮已用此刻的出发格、负重和步速算过赶集路程，只在这次感知内使用。
        let mut query=self.travel.query(c,a.location(),a.pos(),v.minute,v.speed);
        let mut journey=|site|{
            if let Some((_,time,cell))=belief.itinerary.as_ref().filter(|p|p.0==site){
                return Ok((*time,cell.clone()));
            }
            query.journey(site)
        };
        let felt=|i:usize|{
            let n=&v.body.needs[i];
            n.severity>0&&n.severity>=n.feel.unwrap_or(0)
        };
        let any_felt=(0..v.body.needs.len()).any(felt);
        let home=a.home.as_ref().and_then(|h|c.geo.by_name.get(h)).copied();
        let mut familiar=a.familiar.iter().copied().peekable();
        let mut recalled=v.recalled.iter().map(|(_,o)|*o).peekable();
        let edible=c.products.nourishing.get(&v.body.species);
        // 多数已知地点不会成行，按常见的去处数预留。
        let mut trips=Vec::with_capacity(v.known.len().div_ceil(4));
        // 去过且还记得的地点，与已知地点同为升序。
        let mut small=[crate::index::Site(0);16];
        let mut large;
        let tried=if a.trials.len()<=small.len(){
            let mut n=0;
            for t in a.trials.iter().filter(|t|t.seen.fresh(&c.parameters,v.minute)){small[n]=t.site;n+=1;}
            &mut small[..n]
        }else{large=a.trials.iter().filter(|t|t.seen.fresh(&c.parameters,v.minute)).map(|t|t.site).collect::<Vec<_>>();large.as_mut_slice()};
        tried.sort_unstable();
        let mut tried=tried.iter().copied().peekable();
        let job=belief.recall.job().map(|j|j.site);
        let crafts=commerce&&!belief.craft().is_empty();
        // 路上吃喝不了。以眼下的脚力，活着走不到的地方不算去处。
        let life=v.body.lifetime(c.day,false).unwrap_or(i64::MAX);
        // 到了外地聚落，看得见脚下这处聚落公开的随取随用补给处。只认此刻所在的聚落，本地人本就熟悉。
        let here_town=c.geo.town[a.location().0];
        let public_here=here_town.is_some()&&here_town!=belief.town;
        for &site in &v.known{
            let taps=&c.geo.direct[site.0];
            let shop_site=delivery==Some(Some(site))||commerce&&(Some(site)==belief.recall.market||
                Some(site)==job||crafts&&c.geo.equipped[site.0]);
            if taps.is_empty()&&!shop_site&&!any_felt&&Some(site)!=home{continue;}
            // 两侧均是升序的地点编号。每个地点只认一次，供它的全部取用点和路线共用。
            while familiar.peek().is_some_and(|p|*p<site){familiar.next();}
            let common=familiar.peek()==Some(&site)||public_here&&c.geo.town[site.0]==here_town&&c.geo.public_facility[site.0];
            while recalled.peek().is_some_and(|o|o.site<site){recalled.next();}
            let memory=recalled.peek().copied().filter(|o|o.site==site);
            while tried.peek().is_some_and(|p|*p<site){tried.next();}
            let visited=tried.peek()==Some(&site);
            // freeFor 取本人知道的所有地点。为家人代买时，本人可能没觉得渴，
            // 这时不会为自己算去井的路，但仍然知道能免费取水。
            let mut products=Supplies::List(Vec::new());
            let mut feeds=false;
            let remembered=common||!taps.is_empty()&&(memory.is_some()||visited);
            for &tap in taps{
                let here=v.here.iter().find(|x|x.tap==tap);
                let row=c.geo.source(tap).1;
                let seen=if here.is_some(){None}else{belief.recall.draw(tap,&c.parameters,v.minute)};
                let known=here.is_some()||remembered||seen.is_some();
                // canGather 只问本聚落有没有本人知道的散装取用点，不要求记得有货或已算通路线。
                if known&&!row.vessel&&belief.town.is_some()&&c.geo.town[site.0]==belief.town{
                    belief.can_gather=true;
                }
                if here.map_or_else(||seen!=Some(0),|x|x.available>0){
                    let name=row.product.as_str();
                    feeds|=edible.is_none_or(|row|row[c.products.tap_good[tap.0].0]);
                    if taps.len()==1{products=Supplies::Single([name]);}
                    else if let Supplies::List(v)=&mut products{v.push(name);}
                    if known{
                        let good=c.products.tap_good[tap.0];
                        if !belief.free.contains(&good){belief.free.push(good);}
                    }
                }
            }
            if site==a.location(){continue;}
            let place=c.geo.name(site);
            // 对账和市集只需可能供货、落脚、交货或提供工具的地点。纯地标不生成路线。
            // 外地的非食用原料不能在本地备货。只影响此处择路，已知取用点仍按原逻辑计入。
            if !feeds&&!shop_site&&Some(site)!=home&&c.geo.town[site.0]!=belief.town&&memory.is_none()&&!visited{continue;}
            // 商务、交货与回家本就能成行，只有其余地点才需要核算本地备货理由。
            if !shop_site&&!(commerce&&!products.is_empty())&&Some(site)!=home{
                let local_supply=c.geo.town[site.0]==belief.town&&!products.is_empty()&&{
                    taps.iter().any(|&tap|{
                        let g=c.products.tap_good[tap.0];
                        products.iter().any(|name|*name==c.products.name(g))&&
                            (c.products.storable[g.0]&&belief.storing(g).is_some_and(|short|belief.store_load(g,short).is_some())||
                            !commerce&&c.products.fuel[g.0]&&belief.recall.wants.iter().any(|&(good,_)|good==g))
                    })
                };
                if !local_supply{
                    if !any_felt{continue;}
                    let useful=|resource:&str|v.body.needs.iter().enumerate().any(|(i,_)|felt(i)&&belief.nutrition_at(i,resource)>0);
                    if !products.iter().any(|r|useful(r))&&
                       !(visited&&a.trials.iter().any(|t|t.site==site&&felt(t.need)&&t.seen.fresh(&c.parameters,v.minute)))&&
                       !memory.is_some_and(|o|o.stored.iter().any(|l|useful(&l.resource))){continue;}
                }
            }
            if let Some((time,landing))=journey(site).ok().filter(|(time,_)|*time<life){
                let town=c.geo.town[site.0];
                let hidden=!taps.is_empty()&&products.is_empty();
                trips.push(Trip{site,place,minutes:time.max(1),landing,products,common,hidden,town,tools:&c.geo.tools[site.0]});
            }
        }
        // marketOf 沿组织归属找到的上级集市可以不在本村公共地标内。
        // 只让赶集使用这条路线，不能据此看见陌生地点的货物、取用点或工具。
        if let Some(site)=a.recall.market.filter(|&m|m!=a.location()&&v.known.binary_search(&m).is_err()){
            if belief.market_active{
                if let Ok((time,landing))=journey(site){
                    belief.market_only=Some(Trip{site,place:c.geo.name(site),minutes:time.max(1),landing,
                        products:Supplies::List(vec![]),common:false,hidden:false,town:c.geo.town[site.0],tools:&[]});
                }
            }
        }
        belief.trips.set(trips);
        belief.routes_ready=true;
    }

    pub fn decide(&mut self,c:&County,id:impl Whom)->Result<(),Refusal>{
        let id=id.whom(self.actors());
        Decision{game:self,id:id.name(),pending:PendingOverlay::default()}.run(c)
    }
}

impl Decision<'_>{
    fn run(&mut self,c:&County)->Result<(),Refusal>{
        let Self{game,id,pending}=self;
        let game=&mut **game;
        let id=(*id).whom(game.actors());
        macro_rules! write{
            ($method:ident($($arg:tt)*))=>{{
                pending.flush(game,id);
                pending.assert_flushed();
                game.$method($($arg)*)
            }};
        }
        if game.actors()[id].lost{return Ok(());}
        if !game.actors()[id].able(c){
            let a=&game.actors()[id];
            if crate::motion::Phase::Start(&Action::Sleep).refusal(a.incapacity(c)).is_none(){
                if let Some(dt)=a.body_at(c,game.minute).sleep(c.day){
                    return write!(begin(c,id,Action::Sleep,game.minute+dt));
                }
            }
            if let Some(dt)=game.actors()[id].body.alarm(c.day,false,true){write!(wake(id,game.minute+dt));}
            return Ok(());
        }
        if !c.places.contains_key(game.actors()[id].site()){return Err(UNKNOWN);}
        let memory=crate::phases::Phase::Memory.start();
        write!(check_goal(c,id));
        drop(memory);
        let mut remember=true;
        let mut sold=None;
        // 本次盘算里当面谈过、对方或自己接不下的单，连同拒因。
        let mut refused=Vec::<(String,Refusal)>::new();
        loop{
            use crate::phases::Phase;
            let project=Phase::Projection.start();
            let mut intent=work::Intent::default();
            #[cfg(test)]
            pending.assert_flushed();
            let mut belief=game.projected(c,id)?;
            belief.set_aside(&refused);
            drop(project);
            // 订单只重建信念；成交、签约后仍重建核心。覆盖层不会跨决定保留。
            if remember{
                remember=false;
                let _memory=Phase::Memory.start();
                let updated=game.order_update(c,id,&mut belief);
                belief.check()?;
                if let Some((job,orders))=updated{
                    pending.set(job,orders);
                    let mut core=belief.view;
                    core.known.clear();
                    core.speed=0;
                    belief=game.believe(c,id,core,RecallView::new(&game.actors()[id].recall,pending.value.clone()))?;
                    #[cfg(test)]
                    overlay_tests::reused(game,c,id.name(),&mut belief,pending.value.as_ref().unwrap());
                }
            }
            if belief.supply_contract||belief.agreements.iter().any(|r|r.status=="active"){
                game.routes(c,id,&mut belief);
            }
            let step=game.agreement_step(c,id,&belief);
            belief.check()?;
            if let Some(step)=step{
                let pack=if let agreements::Step::Go(Action::Walk{place,..},_)=&step{game.agreement_tool(c,id,&belief,place)?}else{None};
                belief.check()?;
                drop(belief);
                match step{
                    agreements::Step::Commit(op,selection)=>{
                        if write!(mutate_obligation(c,&id,op,&selection)).is_ok(){continue;}
                    }
                    agreements::Step::Submit(selection,retry)=>{
                        if write!(mutate_obligation(c,&id,"obligation.fulfill",&selection)).is_ok(){continue;}
                        // 对方接不动等拒因只在写口获知。仍在约定地点等下次会面或身体提醒。
                        write!(wake(id,retry));
                        return Ok(());
                    }
                    agreements::Step::Seek(action,time,goal)=>{
                        if write!(begin(c,id,action,game.minute+time)).is_ok(){
                            write!(recall_mut(id)).goal=Some(goal);
                            return Ok(());
                        }
                    }
                    agreements::Step::Work(action,time,key)=>{
                        if write!(begin_commission(c,&id,action,game.minute+time,&key)).is_ok(){return Ok(());}
                    }
                    agreements::Step::Meet(until)=>{
                        write!(wake(id,until));
                        return Ok(());
                    }
                    agreements::Step::Go(action,time)=>{
                        if let Some(Plan::Start(pick,dt))=pack{
                            if write!(begin(c,id,pick,game.minute+dt)).is_ok(){return Ok(());}
                        }
                        if write!(begin(c,id,action,game.minute+time)).is_ok(){return Ok(());}
                    }
                }
                belief=game.projected(c,id)?;
                belief.set_aside(&refused);
            }
            if let Some(close)=game.actors()[id].departure(c){
                let mut best=None;
                for (i,n) in belief.view.body.needs.iter().enumerate(){
                    if n.severity>0&&n.severity>=n.feel.unwrap_or(0){
                        if let Some(step)=belief.relief(i,n,belief.left(n)){step.consider(&mut best);}
                    }
                }
                let delay=belief.idle_delay();
                belief.check()?;
                drop(belief);
                if let Some(Choice{plan:Plan::Start(action,dt),..})=best{
                    // 途中可歇脚，散集要起身返程。随身干粮和饮水仍按正常用时消耗。
                    if !matches!(action,Action::Sleep){return write!(begin(c,id,action,game.minute+dt));}
                    if game.minute<close{return write!(begin(c,id,action,close.min(game.minute+dt)));}
                }
                return write!(caravan_step(c,&id,delay));
            }
            // 只在自己能见到修料和磨薄的实物时才试做。与玩家共用配方和交付复查。
            if sold.is_none()&&belief.view.site==belief.home&&belief.agreements.is_empty()
                &&belief.view.body.needs.iter().all(|n|n.feel.is_none_or(|line|n.severity<line))
                &&belief.view.lots.iter().any(|(_,l)|l.wear.is_some_and(|(left,_)|c.usage.rules.get(&l.resource).is_some_and(|r|left<=r.threshold))){
                for (key,_) in c.recipes.iter().filter(|(_,r)|r.mend.is_some()){
                    if let Ok(plan)=game.craft_plan(c,id,key,1,game.minute,None){
                        if belief.affords(plan.minutes){
                            belief.check()?;
                            drop(belief);
                            return write!(begin(c,id,Action::Craft{recipe:key.clone(),batches:1,skill:plan.skill},game.minute+plan.minutes));
                        }
                    }
                }
            }
            let spoke=sold.is_some();
            // 没有本地急需、本人待答还价或到家交货时，赶集分支必定要求路线。
            // 在第一遍估价前准备它，避免先生成一份随即丢弃的挂单计划。
            let after=sold.take();
            let plan=belief.choose_plan(&mut intent,after.as_ref())?.ok_or(UNKNOWN)?;
            // 出门前只拿目的地确能用的作业工具，取件仍需逐笔过账。
            let plan=if let Plan::Start(Action::Walk{place,..},_)=&plan{
                game.walk_tool(c,id,&belief,place,after.as_ref())?.unwrap_or(plan)
            }else{plan};
            // errand 开工被拒时，原版接着安顿器具或等下一个需要、集日等唤醒点。
            // 不把未通过的尝试挂成活动，也不在本刻重试。
            let mut declined=None;
            let plan=if let Plan::Start(action@Action::Stow{..},_)=&plan{
                match game.prepare_stow(c,id,action){
                    Ok(())=>plan,
                    Err(reason) if crate::ledger::precondition(reason)=>{
                        declined=Some((game.pickup_snapshot(c,&id,action),reason));
                        belief.unload(&mut intent).unwrap_or_else(||Plan::Idle(belief.idle_delay()))
                    }
                    Err(e)=>return Err(e)
                }
            }else{plan};
            if game.metrics.trace.is_some() && belief.routes_ready && !belief.craft().is_empty(){
                for o in belief.view.offers.iter().filter(|o|!o.mine&&!o.reply&&c.products.made[o.goods.want.0]){
                    let order=crate::memory::Order::seen(&belief,o);
                    let estimate=belief.work_step(order).map(|(_,dt)|dt);
                    eprintln!("PROPOSAL {}",serde_json::json!([game.minute,id,belief.view.site,o.seq,o.want,o.want_qty,
                        o.give,o.qty,o.expires,o.busy,estimate,intent.job.map(|j|j.seq)]));
                }
            }
            #[cfg(test)]
            if !intent.listings.is_empty()&&std::thread::current().name()==Some("accounting::county_day_accounting"){
                for (_,listing) in &intent.listings{
                    let want=&listing.want;
                    let numbers=std::collections::BTreeMap::from([("qty",listing.qty),("wantQty",listing.want_qty)]);
                    eprintln!("LISTING {} {id} want={want} terms={:?} free={} owned={} kin={}",
                        game.minute,numbers,belief.free_at_source(want),belief.owned(want),belief.kin().len());
                }
            }
            if belief.focus{
                game.trace_balances(&id);
                let b=&belief;
                let v=&b.view;
                let body=&v.body;
                let lots:Vec<_>=v.lots.iter().map(|(_,l)|(&l.resource,l.qty,l.place.is_none(),l.loose)).collect();
                let bids:Vec<_>=intent.listings.iter().map(|(_,s)|(&s.want,s.qty,s.want_qty)).collect();
                let courses:Vec<_>=body.needs.iter().enumerate().map(|(i,n)|(&n.id,n.severity,n.feel,body.takes(i),n.reserve,b.daily(i))).collect();
                let pantry:Vec<_>=b.pantry().iter().map(|&(g,n)|(b.products.name(g),n,b.surplus(b.products.name(g)))).collect();
                let next=body.alarm(c.day,false,true).map(|dt|game.minute+dt);
                let gastric=c.parameters.emptying.next(&body.meals,game.minute).map(|dt|game.minute+dt);
                let action=match &plan{Plan::Start(a,_)=>Some(a),_=>None};
                let tried:Vec<_>=b.memories.iter().map(|t|(c.geo.name(t.site),t.need,&t.resource,t.won,t.lost,t.stuck,t.seen)).collect();
                let own:Vec<_>=b.recall.wants.iter().map(|&(g,n)|(b.products.name(g),n)).collect();
                let mut pieces=Vec::new();
                let mut stock=Vec::new();
                if game.metrics.trace.is_some(){
                    for &(key,l) in &v.lots{
                        if l.owner!=id.name()||!c.items.get(&l.resource).is_some_and(|it|!it.fits.is_empty()){continue;}
                        let load=b.cap.contents(c,key).ok().map(|legs|legs.into_iter().map(|a|(a.resource,a.qty)).collect::<Vec<_>>());
                        pieces.push((&l.resource,key,l.qty,load,b.sale_lot(key,l)));
                        let g=b.products.id[&l.resource];
                        stock.push((&l.resource,b.owned(&l.resource),b.wants(g),b.reserve_goods(g),b.surplus(&l.resource),b.ready_to_sell(g)));
                    }
                }
                eprintln!("FOCUS {}",serde_json::json!({"at":game.minute,"id":id,"site":v.site,"action":action,
                    "own":own,"pieces":pieces,"stock":stock,"stall":b.recall.stall,
                    "tried":tried,"goal":intent.goal,"job":intent.job,"orders":b.recall.orders(),
                    "marks":next,"gastric":gastric,"room":b.room,"pending":game.waiting(&id),"lots":lots,"pantry":pantry,
                    "courses":courses,"days":b.recall.buffer,"bids":bids,"observed":b.recall.market_evidence(&c.parameters,game.minute),
                    "market":b.recall.market.map(|m|c.geo.name(m)),
                    "offers":v.offers.iter().map(|o|(o.id,o.give,o.qty,o.want,o.want_qty,o.busy,o.answerable,o.reason,o.cannot())).collect::<Vec<_>>() }));
            }
            if game.metrics.flow{
                // 记实际看单时的两腿拒因，不把“没成交”推断为拒单。
                let quotes:Vec<_>=belief.view.offers.iter().filter(|o|!o.mine&&!o.reply).map(|o|
                    (o.id,o.reason,o.cannot())).collect();
                if !belief.view.offers.is_empty(){
                    let private=belief.view.offers.iter().filter(|o|o.reply).count();
                    let own=belief.view.offers.len()-private-quotes.len();
                    eprintln!("TERMS {}",serde_json::json!([game.minute,id,quotes,own,private]));
                }
            }
            if game.metrics.trace.is_some(){
                // 仅记录本次感知和自述。离家后不能从真实家户账倒填此前记忆。
                if !belief.focus&&!belief.has_money()&&belief.recall.market==Some(belief.location){
                    let b=&belief;
                    let mut missing:Vec<_>=b.recall.wants.iter().chain(b.kin().iter().flat_map(|k|&k.wants)).map(|&(g,_)|g).collect();
                    missing.sort_unstable();
                    missing.dedup();
                    if !missing.is_empty(){
                        let needs:Vec<_>=missing.iter().map(|&g|(b.products.name(g),b.wants(g),b.stock(g),b.sought(g))).collect();
                        let funds:Vec<_>=b.view.lots.iter().filter(|(_,l)|l.place.is_none()&&l.loose)
                            .map(|(_,l)|(&l.resource,l.qty,b.surplus(&l.resource),b.feeling(&l.resource))).collect();
                        let bids:Vec<_>=intent.listings.iter().map(|(_,s)|(&s.want,s.qty,s.want_qty)).collect();
                        eprintln!("BARTER-BASIS {}",serde_json::json!({"at":game.minute,"id":id,"needs":needs,"funds":funds,"bids":bids}));
                    }
                }
                if let Plan::Start(Action::Sleep,_)=&plan{
                    let v=&belief.view;
                    let asks:Vec<_>=v.offers.iter().filter(|o|!o.mine&&o.goods.wants_money&&!o.goods.gives_money)
                        .map(|o|(o.seq,o.give,o.qty,o.want_qty,o.reason,o.cannot(),o.answerable)).collect();
                    if !asks.is_empty()&&belief.has_money(){
                        let stock:Vec<_>=belief.pantry().iter().map(|&(g,n)|(belief.products.name(g),n)).collect();
                        let levels:Vec<_>=v.body.needs.iter().enumerate().map(|(i,n)|
                            (&n.id,n.severity,n.feel,belief.known_item(i))).collect();
                        let kin:Vec<_>=belief.kin().iter().map(|k|(game.actors().name(k.id),k.seen,k.medium,&k.courses)).collect();
                        let home:Vec<_>=v.recalled.iter().filter(|(site,_)|Some(*site)==belief.residence)
                            .map(|(_,o)|(o.minute,&o.household)).collect();
                        eprintln!("REST {}",serde_json::json!([game.minute,id,asks,stock,levels,kin,home,
                            belief.shopping(Vec::new()),belief.recall.haggle]));
                    }
                }
                if let Plan::Start(Action::Walk{place,..},duration)=&plan{
                    let a=&game.actors()[id];
                    let v=&belief.view;
                    if c.geo.town[a.location().0]!=c.geo.town[c.geo.by_name[place].0]{
                        let held:Vec<_>=belief.cap.carried().map(|l|(&l.purpose,&l.resource,&l.key,l.qty)).collect();
                        let levels:Vec<_>=a.body.needs.iter().enumerate().map(|(i,n)|
                            (&n.status,a.anchor.as_ref().map_or(n.severity,|(_,s)|s[i]),v.body.needs[i].severity)).collect();
                        let mass=belief.cap.carried_mass(c);
                        let speed=a.motion(c,&a.body).speed(&c.parameters.speed,c.scale,mass);
                        eprintln!("DEPART {}",serde_json::json!({"at":game.minute,"id":id,"from":a.site(),"pos":a.pos(),
                            "to":place,"minutes":duration,"settled":a.anchor.as_ref().map_or(a.settled,|(t,_)|*t),
                            "held":held,"levels":levels,"mass":mass,"capacity":v.motion.capacity,"stride":v.motion.stride,
                            "expectedSpeed":v.speed,"departureSpeed":speed,"base":[v.body.capacity,v.body.speed]}));
                    }
                }
                if belief.residence==Some(belief.view.site)&&belief.view.lots.iter().any(|(_,l)|
                    l.for_home(&id,&belief.view.body,&c.items,&c.products)){
                    let b=&belief;
                    let stock:Vec<_>=b.pantry().iter().map(|&(g,n)|(b.products.name(g),n,b.surplus(b.products.name(g)))).collect();
                    let reports:Vec<_>=b.kin().iter().map(|r|(game.actors().name(r.id),r.seen.minute,&r.carried)).collect();
                    let here:Vec<_>=b.view.lots.iter().map(|(_,l)|(&l.resource,l.qty,l.place.is_none())).collect();
                    eprintln!("HOME {}",serde_json::json!([game.minute,id,stock,here,reports,b.daily_values(),b.recall.buffer]));
                }
                if let Plan::Start(action@Action::Stow{..},_)=&plan{
                    eprintln!("STOW {}",serde_json::json!([game.minute,id,action,belief.recall.stall,
                        belief.kin().iter().map(|r|&r.stall).collect::<Vec<_>>()]));
                }
            }
            let local_rows=belief.view.offers.len();
            let trips=belief.trips.len();
            belief.check()?;
            drop(belief);
            pending.flush(game,id);
            pending.assert_flushed();
            game.metrics.local_rows+=local_rows as u64;
            // 假设遍查全县时的规模，len 不遍历。local_rows 才是本次最终投影可见的条目数。
            game.metrics.county_rows+=game.offers().len() as u64;
            game.metrics.routes+=trips as u64;
            #[cfg(test)]
            comparison::record(game,c,&id,&plan);
            let _span=Phase::Start.start();
            let r=write!(recall_mut(id));
            if intent.drop_job||intent.job.is_some(){r.job=intent.job;}
            for (g,q) in intent.stall{
                if let Some((_,n))=r.stall.iter_mut().find(|(k,_)|*k==g){*n=q;}else{r.stall.push((g,q));}
            }
            match plan{
                Plan::Start(action,dt)=>{
                    let staying=!matches!(action,Action::Walk{..}|Action::Sleep);
                    write!(begin_with(c,id,action,game.minute+dt,intent.extra))?;
                    write!(recall_mut(id)).goal=intent.goal;
                    if staying{write!(reconcile_after(c,id,intent.listings,Some(game.minute+dt),spoke))?;}
                }
                Plan::Negotiate(op,s)=>{
                    // 主动卖出后翻篇，挂单被动成交保留扑空记录。
                    let selling=op=="offer.accept"&&!game.offers()[&s.targets["offer"]].goods().wants_money;
                    match write!(trade(c,id,op,&s)){
                        Ok(_) if op=="offer.accept"=>{
                            // 钱货一动，先前接不下的也许又接得下。
                            refused.clear();
                            if selling{
                                write!(recall_mut(id)).stall.clear();
                                sold=intent.sold;
                            }else{
                                // 买到后 decideOnce 从头重新察看订单。
                                remember=true;
                            }
                            continue;
                        }
                        Ok(_)=>{},
                        // 谈不成就放下这一单，接着安排吃喝和别的事，不守着它干等。
                        Err(e) if crate::ledger::precondition(e)=>if let Some(key)=s.targets.get("offer").filter(|k|!refused.iter().any(|(r,_)|r==*k)){
                            refused.push((key.clone(),e));
                            continue;
                        },
                        Err(e)=>return Err(e)
                    }
                    if let Some(by)=game.waiting(&id){write!(hold_listings(c,id,by))?;}
                    let wake=game.waiting(&id)
                        .or_else(||game.actors()[id].body.alarm(c.day,false,true).map(|t|game.minute+t));
                    if let Some(at)=wake{write!(wake(id,at));}
                }
                Plan::Idle(delay)=>{
                    let next=delay.map(|dt|game.minute+dt);
                    if let Some(at)=next{write!(wake(id,at));}
                    if let Some(by)=game.waiting(&id){write!(hold_listings(c,id,by))?;}
                    else{write!(reconcile_after(c,id,intent.listings,next,spoke))?;}
                }
            }
            if let Some((row,reason))=declined{
                game.metrics.pick_declined+=1;
                if let Some(mut row)=row{
                    let a=&game.actors()[id];
                    row.opening=true;
                    row.next=a.activity().as_ref().map(|act|act.due).or(a.alarm_time());
                    write!(record_pickup(row,Some(reason)));
                }
            }
            return Ok(());
        }
    }
}
