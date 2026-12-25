//! 决策与看板的只读能力。每个句柄在构造时锁定本人或当前地点，之后不再接受别的人名和地名。
use crate::{data::{Cell,County,Recipe,Source},game::{Actor,Game},index::{Good,Who,Whom},ledger::{Leg,Lot,Refusal},
    memory::Kin,mind::Belief,motion::Motion,trade::{OfferIndex,Quote},travel::TravelMemo,view::SubjectiveView};
use std::borrow::Cow;

// 旁人一眼能看见的部分。身体真值、私产和记忆不进这里，也没有取回 Actor 的入口。
pub(crate) struct LocalActorView<'a>{id:&'a str,pos:&'a Cell,activity:&'static str}
impl<'a> LocalActorView<'a>{
    pub(crate) fn seen(id:&'a str,a:&'a Actor)->Self{
        Self{id,pos:a.pos(),activity:a.activity().as_ref().map_or("idle",|x|x.action.activity())}
    }
    pub(crate) fn id(&self)->&'a str{self.id}
    pub(crate) fn pos(&self)->&'a Cell{self.pos}
    pub(crate) fn activity(&self)->&'static str{self.activity}
}

// 当前地点的公开挂单。地点取自本人的感知，查询时不能另指别处。
pub(crate) struct LocalOfferBook<'a>(&'a OfferIndex,&'a str);
impl<'a> LocalOfferBook<'a>{
    pub(crate) fn seen_by(book:&'a OfferIndex,v:&SubjectiveView<'a>)->Self{Self(book,v.site)}
    pub(crate) fn pair_offers(&self,give:Good,want:Good)->&'a [String]{self.0.pair_offers(self.1,give,want)}
    pub(crate) fn place_pairs(&self)->impl Iterator<Item=(&'a (Good,Good),&'a [String])>{self.0.place_pairs(self.1)}
}

// 本人的只读入口。世界引用只在本模块可见，调用方拿不到账本，也换不了人和地点。
#[derive(Clone,Copy)]
pub(crate) struct ActorCap<'a>{inner:&'a Game,me:Who<'a>,id:&'a str,site:&'a str}
impl<'a> ActorCap<'a>{
    pub(crate) fn new(inner:&'a Game,id:impl Whom+'a)->Self{
        let me=id.whom(inner.actors());
        Self{inner,me,id:me.name(),site:inner.actors()[me].site()}
    }
    pub(crate) fn visible_terms(&self,c:&'a County,lots:&[(&'a String,&'a Lot)])->Vec<Quote<'a>>{
        self.inner.visible_terms(c,self.me,self.site,lots)
    }
    pub(crate) fn household_kin(&self,c:&County)->Vec<Cow<'a,Kin>>{self.inner.household(c,self.me)}
    pub(crate) fn project_vessels(&self,c:&County,lots:&[(&String,&Lot)])->Result<Vec<(usize,Good)>,Refusal>{
        self.inner.ledger().project_vessels(c,lots)
    }
    pub(crate) fn limit_at(&self,c:&County,point:&Source,max:i128,load:impl FnOnce()->(Motion,i128))->Result<i128,Refusal>{
        self.inner.limit_at(c,self.id,point,max,load)
    }
    pub(crate) fn carried_mass(&self,c:&County)->i128{self.inner.ledger().mass(c,self.id)}
    pub(crate) fn can_pay(&self,c:&County,key:&str,lot:&Lot)->bool{self.inner.can_pay(c,self.id,key,lot)}
    pub(crate) fn carried(&self)->impl Iterator<Item=&'a Lot>+use<'a>{self.inner.ledger().carried(self.id)}
    pub(crate) fn contents(&self,c:&County,key:&str)->Result<Vec<Leg>,Refusal>{self.inner.ledger().contents(c,self.id,key,1)}
    pub(crate) fn travel(&self)->&'a TravelMemo{&self.inner.travel}
    pub(crate) fn available_crafts<'c>(&self,c:&'c County)->Vec<(&'c str,&'c Recipe,i64)>{self.inner.available_crafts(c,self.me)}
    // 以下三项只重做或续算本人的感知。
    pub(crate) fn rebuild_belief(&self,c:&'a County,core:SubjectiveView<'a>,prior:&'a Belief<'_>,load:i128)->Result<Belief<'a>,Refusal>{
        self.inner.rebelieve(c,self.me,core,prior,load)
    }
    pub(crate) fn fill_routes(&self,c:&'a County,b:&mut Belief<'a>){self.inner.routes(c,self.me,b);}
    pub(crate) fn agreement_walk(&self,c:&County,b:&Belief<'_>)->Option<String>{self.inner.agreement_walk(c,self.me,b)}
}

// 分片线程共读这两种投影。混入单线程缓存时，这里编不过。
const _:fn()=||{fn assert_sync<T:Sync>(){} assert_sync::<LocalActorView<'_>>();assert_sync::<LocalOfferBook<'_>>();};

#[cfg(test)]
mod tests{
    use super::*;
    use crate::{day0::Day0,game::Action,view::Selection};
    use serde_json::json;
    use std::{collections::{BTreeMap,BTreeSet},path::Path};

    fn world()->(County,Game){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
        (c,g)
    }

    // 看板名单只由人员表推出：同一地点、未失去、不在路上，按人名排列。
    #[test]
    fn people_on_the_board_stay_in_name_order_with_the_same_fields(){
        let (c,mut g)=world();
        let mut sites=BTreeMap::<String,Vec<String>>::new();
        for id in c.residents.keys(){sites.entry(g.actors()[id].site().clone()).or_default().push(id.clone());}
        let (site,crowd)=sites.iter().max_by_key(|(_,v)|v.len()).unwrap();
        assert!(crowd.len()>=5,"需要一处五人以上的地点");
        let [viewer,sleeper,walker,gone]=[0,1,2,3].map(|i|crowd[i].clone());
        let end=g.minute+c.day;
        g.begin(&c,&sleeper,Action::Sleep,end).unwrap();
        let landing=g.actors()[&walker].pos().clone();
        g.begin(&c,&walker,Action::Walk{place:site.clone(),landing},end).unwrap();
        g.mark_lost(&c,&gone,format!("corpse_{gone}"),None,false).unwrap();
        for (here,people) in &sites{
            for id in people{
                let mut expected:Vec<_>=people.iter().filter(|p|*p!=id&&**p!=walker&&**p!=gone).map(String::as_str).collect();
                expected.sort_unstable();
                assert_eq!(g.visible_projections(id,here).map(|p|p.id()).collect::<Vec<_>>(),expected);
            }
        }
        let expected:Vec<_>=crowd.iter().filter(|p|![&viewer,&walker,&gone].contains(p)).map(|p|json!({
            "id":p,"kind":"person","template":null,"pos":g.actors()[p].pos(),
            "activity":if *p==sleeper{"sleeping"}else{"idle"},"listings":[]})).collect();
        let shown=g.snapshot_as(&c,&[],&json!({}),Some(&viewer));
        assert_eq!(shown["scene"]["people"].to_string(),serde_json::Value::from(expected).to_string());
    }

    // 行商入境后编号接在居民之后，名字却排在居民之前。在场名单与看板按人名升序，不按编号。
    #[test]
    fn a_visiting_trader_is_listed_by_name_and_not_by_number(){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
        let arrival=c.routes.iter().map(|r|r.arrival(&c,c.at)).min().unwrap();
        g.advance(&c,arrival+c.parameters.market.open_minute,None).unwrap();
        let (viewer,expected)=loop{
            let mut sites=BTreeMap::<&String,Vec<&str>>::new();
            for i in g.actors().ids(){
                let a=&g.actors()[i];
                if !a.lost&&!a.outside()&&a.on_road().is_none(){sites.entry(a.site()).or_default().push(g.actors().name(i));}
            }
            let mut found=None;
            for (site,crowd) in &sites{
                let Some(&viewer)=crowd.iter().find(|id|c.residents.contains_key(**id)) else{continue};
                let numbered:Vec<_>=crowd.iter().copied().filter(|id|*id!=viewer).collect();
                let mut expected=numbered.clone();
                expected.sort_unstable();
                assert_eq!(g.visible_projections(viewer,site).map(|p|p.id()).collect::<Vec<_>>(),expected);
                if numbered!=expected&&expected.iter().any(|id|c.visitors.contains_key(*id)){
                    found=Some((viewer.to_owned(),expected.into_iter().map(str::to_owned).collect::<Vec<_>>()));
                }
            }
            if let Some(found)=found{break found;}
            assert!(g.minute<arrival+c.parameters.market.close_minute,"no trader ever shared a place with two residents");
            g.advance(&c,g.minute+1,None).unwrap();
        };
        g.seats.insert(viewer.clone());
        let shown=g.snapshot_as(&c,&[],&json!({}),Some(&viewer));
        let ids:Vec<_>=shown["scene"]["people"].as_array().unwrap().iter().map(|p|p["id"].as_str().unwrap()).collect();
        assert_eq!(ids,expected);
        g.verify_invariants(&c).unwrap();
        println!("VISITOR-ORDER {} {viewer} {expected:?}",g.minute);
    }

    // 两地各挂公开单和同价单，本地簿子只给出本地的，次序为单价、再先后。
    #[test]
    fn a_local_book_never_shows_offers_from_elsewhere(){
        let (c,mut g)=world();
        let mut makers=Vec::<(String,String,String)>::new();
        for id in c.residents.keys().filter(|id|g.actors()[*id].able(&c)){
            if makers.iter().any(|(m,..)|g.actors()[m].site()==g.actors()[id].site()){continue;}
            if let Some((k,l))=g.ledger().held(id).find(|(k,l)|l.qty>=3&&c.items[&l.resource].medium&&g.can_pay(&c,id,k,l)){
                makers.push((id.clone(),k.clone(),l.resource.clone()));
            }
            if makers.len()==2{break;}
        }
        assert_eq!(makers.len(),2,"需要两地各有一个带钱的人");
        let want=c.items.iter().find(|(k,r)|r.trade&&!r.medium&&makers.iter().all(|m|m.2!=**k)).unwrap().0;
        for (id,key,_) in &makers{
            for (qty,want_qty) in [(1,1),(2,1),(1,2),(2,2)]{
                let mut s=Selection::default();
                s.lot=Some((id.clone(),key.clone()));
                s.targets.insert("want".into(),want.clone());
                s.numbers.extend([("qty".into(),qty),("wantQty".into(),want_qty),("minutes".into(),c.parameters.expiry)]);
                g.trade(&c,id,"offer.post",&s).unwrap();
            }
        }
        for (id,..) in &makers{
            let v=g.local(&c,id);
            let mut rows:Vec<_>=g.offers().keys().map(|k|&g.offers()[k.as_str()]).filter(|o|o.place==*v.site).collect();
            assert_eq!(rows.len(),4);
            rows.sort_by_key(|o|(o.want_qty*2/o.qty,o.seq));
            let expected:Vec<_>=rows.iter().map(|o|o.id.clone()).collect();
            let goods=rows[0].goods();
            let book=LocalOfferBook::seen_by(g.book(),&v);
            assert_eq!(book.pair_offers(goods.give,goods.want),expected);
            assert!(book.pair_offers(goods.want,goods.give).is_empty());
            assert_eq!(book.place_pairs().map(|(p,ids)|(*p,ids.to_vec())).collect::<Vec<_>>(),[((goods.give,goods.want),expected)]);
        }
    }

    // 每项查询都从账本和人员表另算一遍，两处的人各得各的结果。
    #[test]
    fn a_cap_answers_only_for_its_own_person_and_place(){
        let (c,g)=world();
        let mut seen=BTreeSet::new();
        for id in c.residents.keys(){
            if !seen.insert(g.actors()[id].site().clone()){continue;}
            let cap=ActorCap::new(&g,id);
            let v=g.local(&c,id);
            assert_eq!((cap.id,cap.site),(id.as_str(),v.site));
            let carried:i128=g.ledger().held(id).filter(|(_,l)|l.place.is_none())
                .filter_map(|(_,l)|Some(l.qty*i128::from(c.items.get(&l.resource)?.mass))).sum();
            assert_eq!(cap.carried_mass(&c),carried);
            let kin:BTreeSet<_>=cap.household_kin(&c).iter().map(|k|g.actors().name(k.id).to_owned()).collect();
            let family:BTreeSet<_>=c.residents.keys().filter(|p|*p!=id&&g.actors()[*p].site()==v.site
                &&g.actors()[*p].shares_household(&g.actors()[id])).cloned().collect();
            assert!(kin.is_superset(&family),"{id} 看得见同处的家人");
            assert!(kin.iter().all(|k|g.actors()[k].shares_household(&g.actors()[id])));
            assert!(cap.visible_terms(&c,&v.lots).iter().all(|q|q.place==v.site));
            assert!(cap.project_vessels(&c,&v.lots).is_ok());
            for (k,l) in v.lots.iter().filter(|(_,l)|l.place.is_some()){assert!(!cap.can_pay(&c,k,l));}
            if let Some(s)=v.here.iter().find(|s|!s.row.vessel){
                assert_eq!(cap.limit_at(&c,s.row,0,||unreachable!()),Err("why_source_dry"));
                let n=cap.limit_at(&c,s.row,1,||(v.motion,cap.carried_mass(&c)));
                assert!(matches!(n,Ok(1)|Err("why_too_heavy")));
            }
            assert!(std::ptr::eq(cap.travel(),&g.travel));
        }
        assert!(seen.len()>1);
    }
}
