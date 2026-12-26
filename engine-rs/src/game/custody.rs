//! 户籍、授权、随身边、所知地点和无主账户的唯一写口。
//! 别处照常读取，取不到可写引用。
use super::*;

#[derive(Clone,PartialEq,Debug,Serialize,serde::Deserialize)]
#[serde(transparent)]
pub struct Sealed<T>(T);
impl<T> Sealed<T>{
    pub(super) fn new(value:T)->Self{Self(value)}
}
impl<T:Clone> Sealed<T>{
    // 读者复制到的是普通值，改它不影响本人的记录。整个人物的复制仍走 Clone。
    pub fn clone(&self)->T{self.0.clone()}
}
impl<T> std::ops::Deref for Sealed<T>{
    type Target=T;
    fn deref(&self)->&T{&self.0}
}
impl<'a,T> IntoIterator for &'a Sealed<T> where &'a T:IntoIterator{
    type Item=<&'a T as IntoIterator>::Item;
    type IntoIter=<&'a T as IntoIterator>::IntoIter;
    fn into_iter(self)->Self::IntoIter{self.0.into_iter()}
}

impl Body{
    pub(super) fn attach(&mut self,edge:Value){self.holdings.0.push(edge);}
    pub(super) fn detach(&mut self,subject:&str){self.retain_edges(|e|e["subject"]!=subject);}
    pub(super) fn retain_edges(&mut self,keep:impl FnMut(&Value)->bool){self.holdings.0.retain(keep);}
    // 死亡解除当前同户和授权。曾属哪些户另记在 origin_houses。
    pub(super) fn leave_households(&mut self){
        self.household.0.clear();
        self.grants.0.clear();
    }
}

impl Actor{
    pub(super) fn learn_place(&mut self,c:&County,site:Site){
        if let Err(k)=self.familiar.0.binary_search(&site){self.familiar.0.insert(k,site);}
        self.known.0.insert(c.geo.name(site).to_owned());
    }
    // 县外地名没有地点编号，只能按原名留在 known 里。
    pub(super) fn learn_names<'a>(&mut self,c:&County,names:impl IntoIterator<Item=&'a String>){
        for name in names{
            if let Some(&site)=c.geo.by_name.get(name){self.learn_place(c,site);}
            else{self.known.0.insert(name.clone());}
        }
    }
    // 存档里 known 只留县外地名，县内的由 familiar 说明。
    pub(super) fn keep_foreign_names(&mut self,c:&County){self.known.0.retain(|name|!c.geo.by_name.contains_key(name));}
    pub(super) fn restore_names(&mut self,c:&County,now:i64)->Result<(),Refusal>{
        self.body.try_restore_marks(&c.statuses,now)?;
        self.known.0.extend(self.familiar.iter().filter_map(|s|c.geo.names.get(s.0)).cloned());
        Ok(())
    }
    pub(super) fn forget_places(&mut self){
        self.known.0.clear();
        self.familiar.0.clear();
    }
    pub(super) fn verify_places(&self,c:&County)->bool{
        self.known.iter().filter_map(|name|c.geo.by_name.get(name)).eq(&self.familiar)
    }
}

impl Game{
    // 只供 body/afflict.rs 提交身体状态。
    pub(crate) fn patient(&mut self,i:Person)->&mut Actor{&mut self.actors[i]}
    pub(super) fn abandon(&mut self,holder:String){self.abandoned.0.insert(holder);}
    pub(super) fn adopt_abandoned(&mut self,more:&mut Sealed<BTreeSet<String>>){self.abandoned.0.append(&mut more.0);}
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::day0::Day0;
    use std::path::Path;

    fn open()->(County,Game){
        let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let c=County::take(&mut day).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
        (c,g)
    }

    #[test]
    fn a_delivery_survives_the_death_of_a_waiting_housemate(){
        let (c,mut g)=open();
        let (giver,peer,house)=loop{
            assert!(g.minute<c.at+c.parameters.stability,"no delivery with a waiting housemate");
            assert_eq!(g.step(&c,1)["result"],"ok");
            let found=g.actors.ids().find_map(|i|{
                let x=g.actors[i].activity.as_ref()?;
                let Action::Stow{to:Some(house),..}=&x.action else{return None};
                Some((i,x.audience.first()?.0,house.clone()))
            });
            if let Some(found)=found{break found;}
        };
        let id=g.actors.name(peer).to_owned();
        let kin=g.actors[peer].family.clone();
        assert!(kin.contains(&giver));
        g.terminate(&c,&id).unwrap();
        assert!(g.actors[peer].body.household.is_empty()&&g.actors[peer].origin_houses.contains(&house));
        assert!(g.actors[giver].activity.as_ref().unwrap().audience.iter().any(|&(i,_)|i==peer));
        g.verify_invariants(&c).unwrap();
        let mut loaded:Game=serde_json::from_slice(&serde_json::to_vec(&g).unwrap()).unwrap();
        loaded.restore_indexes(&c).unwrap();
        loaded.verify_invariants(&c).unwrap();
        assert_eq!(loaded.actors[peer].family,kin);
        assert_eq!(loaded.actors[peer].origin_houses,g.actors[peer].origin_houses);
    }

    #[test]
    fn opening_places_and_attempts_have_one_live_home(){
        let (c,mut g)=open();
        let mut abroad=0;
        for (id,r) in &c.residents{
            let a=&g.actors[id];
            let names:BTreeSet<_>=r.known.iter().cloned().collect();
            assert_eq!(*a.known,names,"{id}");
            abroad+=names.iter().filter(|name|!c.places.contains_key(*name)).count();
            assert_eq!(a.familiar.iter().map(|&s|c.geo.name(s)).collect::<Vec<_>>(),
                names.iter().map(String::as_str).filter(|name|c.places.contains_key(*name)).collect::<Vec<_>>(),"{id}");
            assert_eq!(a.memory,json!({}));
            let mut tries:Vec<_>=r.memory.as_object().unwrap().iter()
                .flat_map(|(site,m)|m["tries"]["v"].as_object().into_iter().flat_map(|v|v.keys()).map(move |n|(site.as_str(),n.as_str()))).collect();
            let mut held:Vec<_>=a.trials.iter().map(|t|(c.geo.name(t.site),a.body.needs[t.need].id.as_str())).collect();
            tries.sort_unstable();
            held.sort_unstable();
            assert_eq!(held,tries,"{id}");
        }
        assert!(abroad>0,"no resident has heard of a place outside the county");
        g.verify_invariants(&c).unwrap();

        // 三份记录各自被单独改动时，整盘核验都要报出。
        let i=g.actors.id(c.residents.iter().find(|(_,r)|!r.body.household.is_empty()).unwrap().0);
        let site=g.actors[i].familiar.0.pop().unwrap();
        assert!(g.verify_invariants(&c).unwrap_err().contains("known places"));
        g.actors[i].learn_place(&c,site);
        g.verify_invariants(&c).unwrap();
        g.actors[i].memory=json!({"stale":{}});
        assert!(g.verify_invariants(&c).unwrap_err().contains("opening memory"));
        g.actors[i].memory=json!({});
        g.actors[i].origin_houses.clear();
        assert!(g.verify_invariants(&c).unwrap_err().contains("household"));
        g.index_families(&c);
        g.verify_invariants(&c).unwrap();
        g.actors[i].forget();
        assert!(g.actors[i].known.is_empty()&&g.actors[i].familiar.is_empty());
        g.verify_invariants(&c).unwrap();
    }
}
