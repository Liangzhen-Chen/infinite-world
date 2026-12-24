//! 建人的唯一入口。开局居民、化身、入境访客和运行期新来的人都从这里进世界。
use super::*;

// 没有开局模板可查的人，自己记下编号和初始户籍，读档时据此插回原位并补回亲属。
// 这是 A-57 的最小前置。P1-G 让全员持久化编号后，slot 随之清理。
#[derive(Clone,Serialize,serde::Deserialize)]
pub(super) struct Entry{slot:usize,houses:Vec<String>}

// 已备好、尚未进世界的人。入境前要先拿他核负重，核不过就不建人。
pub(crate) struct ActorSpec{pub(crate) id:String,pub(crate) actor:Actor}

impl Actor{
    // 空白履历。身体按开局时刻给出，进世界时再结算到当刻。
    pub(crate) fn blank(c:&County,body:Body,place:&str,pos:Cell,home:Option<String>)->Result<Self,Refusal>{
        Ok(Self{
            visit:None,body,site:place.to_owned(),pos,home,location:*c.geo.by_name.get(place).ok_or(UNKNOWN)?,
            known:Sealed::new(BTreeSet::new()),familiar:Sealed::new(vec![]),memory:json!({}),recall:Default::default(),
            observations:vec![],trials:vec![],family:vec![],origin_houses:vec![],
            autonomous:None,wake:None,settled:c.at,anchor:None,activity:None,walk_fraction:None,lost:false,reshape:None,
            appearance_seed:0,calendar:None,entry:None,
        })
    }
    pub(super) fn from_entry(c:&County,r:&crate::data::Resident)->Result<Self,Refusal>{
        let mut a=Self::blank(c,r.body.starting_body(),&r.place,r.pos.clone(),r.home.clone())?;
        a.recall=crate::memory::Recall{
            currencies:r.empty_currencies.iter().map(|coin|c.products.id[coin]).collect(),
            wants:r.wants.iter().filter_map(|(key,qty)|c.items.iter().find(|(_,it)|it.item==*key).map(|(name,_)|(c.products.id[name],*qty))).collect(),
            buffer:Some(r.buffer),market:r.market.as_ref().and_then(|site|c.geo.by_name.get(site)).copied(),..Default::default()};
        a.memory=r.memory.clone();
        a.autonomous=Some(r.since);
        a.wake=r.wake;
        a.learn_names(c,&r.known);
        Ok(a)
    }
    // 人在账外期间只长身体，不累积亏空。
    pub(super) fn catch_up(&mut self,c:&County,now:i64){
        c.growth.apply(&mut self.body,now,Some(self.settled),c.scale);
        self.settled=now;
    }
    // 初始户籍在前、当前户籍在后，已有记录不动。
    pub(super) fn trace_houses(&mut self,opening:Option<&Body>){
        let first=opening.map_or(self.entry_houses(),|b|b.household.as_slice());
        let houses:Vec<_>=first.iter().chain(&self.body.household).cloned().collect();
        for house in houses{
            if !self.origin_houses.contains(&house){self.origin_houses.push(house);}
        }
    }
    pub(crate) fn entry_slot(&self)->Option<usize>{self.entry.as_ref().map(|e|e.slot)}
    pub(crate) fn entry_houses(&self)->&[String]{self.entry.as_ref().map_or(&[],|e|&e.houses)}
    pub(crate) fn visiting(&self)->bool{self.visit.is_some()}
}

impl Game{
    // 有开局模板的人返回模板身体。运行期新来的人没有模板。
    pub(crate) fn opening_body<'a>(&self,c:&'a County,id:&str)->Option<&'a Body>{
        c.residents.get(id).or_else(||c.visitors.get(id)).map(|r|&r.body)
            .or_else(||self.birth.as_ref().and_then(|choice|c.birth(choice)).filter(|t|t.subject==id).map(|t|&t.body))
    }
    // 本人自带的历法优先，其次查开局模板。都没有就是未知，面板照实标缺。
    pub(crate) fn calendar_of<'a>(&'a self,c:&'a County,id:&str)->Option<&'a str>{
        self.actors[id].calendar.as_deref().or_else(||match c.residents.get(id){
            Some(r)=>r.calendar.as_deref(),
            None=>self.birth.as_ref().and_then(|choice|c.birth(choice)).filter(|t|t.subject==id).and_then(|t|t.calendar.as_deref()),
        })
    }

    // 全部核验在写入前完成，被拒时世界不变。随身物另由账本过账，这里不凭空给物。
    pub(crate) fn instantiate(&mut self,c:&County,spec:ActorSpec)->Result<Person,Refusal>{
        let ActorSpec{id,actor:mut a}=spec;
        let now=self.minute;
        let i=Person(self.actors.len());
        let opening=self.opening_body(c,&id);
        // 行商的来去由商路登记驱动，没有登记的来客暂无去路。
        if id.is_empty()||self.actors.contains(&id)||a.visiting()!=c.visitors.contains_key(&id){return Err(DENIED);}
        a.compile(c)?;
        a.catch_up(c,now);
        a.trace_houses(opening);
        if a.home.as_ref().is_some_and(|home|!c.places.contains_key(home))
            ||a.calendar.as_ref().is_some_and(|k|c.environment["calendars"].get(k).is_none())
            ||a.recall.buffer.is_some_and(|n|n<0)||!c.learning.valid_skills(&a.body)
            ||a.autonomous.is_some_and(|t|!(c.at..=now).contains(&t))
            ||a.wake.is_some()&&a.autonomous.is_none(){return Err(UNKNOWN);}
        verify_actor_body(c,&a,opening,now).map_err(|_|crate::ledger::INVALID)?;
        if opening.is_none(){
            // 新来的人不能顶用别人的户名，否则会接管那一户的财物。
            if self.ledger.goods().get(&id).is_some()||self.actors.ids().any(|p|self.actors[p].origin_houses.contains(&id)){
                return Err(DENIED);
            }
            a.entry=Some(Entry{slot:i.0,houses:a.origin_houses.clone()});
        }
        for (_,l) in self.ledger.held(&id){
            if let Some(&g)=c.products.id.get(&l.resource).filter(|g|c.products.medium[g.0]){a.recall.currencies.insert(g);}
        }
        self.ledger.ensure_owner(&id);
        self.actors.append(id,a);
        self.join_family(i);
        self.index_actor(i);
        Ok(i)
    }

    // 只补这一人与旧人的亲属关系。整盘重建见 index_families，两者结果由整盘核验对齐。
    fn join_family(&mut self,i:Person){
        let mut family=vec![];
        for other in self.actors.ids(){
            if !self.actors[other].origin_houses.iter().any(|h|self.actors[i].origin_houses.contains(h)){continue;}
            family.push(other);
            // 新人编号最大，接在末尾仍保持升序。
            if other!=i{self.actors[other].family.push(i);}
        }
        self.actors[i].family=family;
    }
    pub(super) fn index_actor(&mut self,i:Person){
        let a=&self.actors[i];
        if !a.lost&&!a.outside(){self.occupants.entry(a.site.clone()).or_default().insert(self.actors.name(i).to_owned());}
        self.track(i);
    }
}
