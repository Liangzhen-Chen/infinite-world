use super::*;
use crate::{game::{Action,verify_actor_body},ledger::Source};

#[cfg(test)]
mod engine_hardening_013a;
#[cfg(test)]
mod baishi_town_013b;
#[cfg(test)]
mod custody;

impl Session {
    #[cfg(test)]
    pub(super) fn checked_state(&self,point:Game)->Result<Game,&'static str>{
        self.check_checkpoint(point).map_err(|_|CORRUPT)
    }

    #[cfg(test)]
    pub(super) fn validate_state(&self,point:&Game)->Result<(),&'static str>{
        self.check_live_state(point).map_err(|_|CORRUPT)
    }

    // 只验证快照和静态出身，不执行任何历史命令。所有派生索引从这一刻的行重建。
    pub(super) fn check_checkpoint(&self,mut point:Game)->Result<Game,&'static str>{
        self.validate_structure(&point)?;
        if point.actors().is_empty(){
            let mut empty=Game::new(&self.data);
            empty.inputs=point.inputs;
            empty.events=point.events;
            empty.offset=point.offset;
            return Ok(empty);
        }
        point.verify_restore_rows(&self.data).map_err(|_|"restore-rows")?;
        point.restore_indexes(&self.data).map_err(|_|"restore-indexes")?;
        self.validate_actors(&point)?;
        Ok(point)
    }

    // 存盘与读档共用结构判据；在籍内存直接核验，不重复序列化或重建索引。
    pub(super) fn check_live_state(&self,point:&Game)->Result<(),&'static str>{
        self.validate_structure(point)?;
        if point.actors().is_empty(){return Ok(());}
        self.validate_actors(point)
    }

    fn validate_structure(&self,point:&Game)->Result<(),&'static str>{
        let c=&self.data;
        let n=point.offset.checked_add(point.inputs.len()).ok_or("snapshot-envelope")?;
        let now=point.minute;
        if n>=(1usize<<53)||now<c.at||now>=(1i64<<53)||point.inputs.len()>c.day as usize+1
            ||point.offset>0&&point.inputs.len()!=c.day as usize+1
            ||!point.event_capacity_valid(c)
            ||point.events.iter().any(|e|e["kind"]!="event"||e["ok"]!=false&&!(e["ok"]==true&&
                // 事件发生时的玩家席可在存档前交回居民。只接受真实在籍角色。
                e["actor"].as_str().is_some_and(|id|point.actors().find(id).is_some())&&
                e["minute"].as_i64().is_some_and(|t|(c.at..=now).contains(&t))&&
                (e.get("fact").is_some()||e["resource"].as_str().is_some_and(|r|match e["code"].as_str(){
                    Some("notice_firing"|"notice_heating")=>c.usage.home.fuels.contains_key(r)&&e["qty"].as_i64().is_some_and(|q|q>0),
                    Some("notice_cold")=>r.is_empty()&&e["qty"]==0,
                    Some("notice_mended"|"notice_broken")=>c.usage.rules.contains_key(r)&&e["qty"]==1,
                    _=>false,
                })))
                ||e["seq"].as_u64().is_none_or(|seq|seq>n as u64)
                ||e.get("actor").is_some_and(|id|id.as_str().is_none_or(|name|point.actors().find(name).is_none())))
            ||point.offers().len() as u64>point.offer_seq()
            ||point.ledger().ids().rows().any(|(site,row)|site.0>=c.geo.names.len()||row.iter().any(|n|*n>=(1u64<<53))){return Err("snapshot-envelope");}
        if let Some(note)=&point.halt{
            let last=point.events.last().ok_or("snapshot-envelope")?;
            if last["halt"]!=true||last["seq"]!=n
                ||note["advancedMinutes"].as_i64().is_none_or(|t|t<0||t>now-c.at)
                ||note["cause"].as_str().is_none_or(str::is_empty){return Err("snapshot-envelope");}
        }
        for input in &point.inputs{
            if input["step"].as_i64().is_some_and(|m|(1..=c.day).contains(&m))
                &&input.as_object().is_some_and(|o|o.len()==1)&&!point.actors().is_empty(){continue;}
            if input["payload"]!="act"||input.get("save").is_some()||input.get("saveSlot").is_some()
                ||!valid(&self.d.wire,"wire-up-menu-v1",input){return Err("snapshot-input");}
        }
        if point.actors().is_empty(){
            point.verify_invariants(c).map_err(|why|invariant_stage(&why))?;
            return Ok(());
        }
        let birth=match &point.birth{
            Some(choice) if choice.len()==4=>Some(c.birth(choice).ok_or("birth-record")?),
            Some(_)=>return Err("birth-record"),
            None=>None,
        };
        if let Some(t)=birth{
            let choice=point.birth.as_ref().ok_or("birth-record")?;
            if point.seats.len()!=1||!point.seats.contains(&t.subject)||!crate::game::valid_birth(c,choice,&point.created,now){
                return Err("birth-record");
            }
        }else if !point.created.is_null(){
            return Err("birth-record");
        }
        let mut visitors=0;
        for (id,t) in &c.visitors{
            if point.actors().find(id).is_none(){continue;}
            if t.route.and_then(|i|c.routes.get(i)).is_none_or(|r|now<r.arrival(c,c.at)){return Err("population");}
            visitors+=1;
        }
        if point.seats.is_empty()||point.seats.iter().any(|id|point.actors().find(id).is_none())
            ||visitors>c.expected_visitors(now)
            ||point.actors().len()<c.residents.len()+usize::from(birth.is_some())+visitors
            ||c.residents.keys().any(|id|point.actors().find(id).is_none()){return Err("population");}
        if !c.abandoned.is_subset(&point.abandoned)||point.abandoned.difference(&c.abandoned).any(|holder|{
            !holder.rsplit_once('@').is_some_and(|(id,t)|point.actors().find(id).is_some()&&
                t.parse::<i64>().is_ok_and(|at|(c.at..=now).contains(&at)))
        }){return Err("household");}
        Ok(())
    }

    fn validate_actors(&self,point:&Game)->Result<(),&'static str>{
        let c=&self.data;
        let now=point.minute;
        let birth=point.birth.as_ref().and_then(|choice|c.birth(choice));
        if point.ledger().issued().iter().any(|(id,n)|point.actors().find(id).is_none()||*n>=(1u64<<53)){return Err("actor-state");}
        let mut pieces=std::collections::BTreeSet::new();
        for lot in point.ledger().lots(){
            if let Some(instance)=&lot.instance{
                if !pieces.insert(instance)||lot.loose||lot.qty!=1{return Err("actor-state");}
                if c.usage.aged.contains_key(instance)&&lot.wear.is_none(){return Err("actor-state");}
            }
            // 耐久上限、逐次磨损同余和修补实料由下方通用账本不变量核对。
            if lot.wear.is_some_and(|(_,d)|d<0||d>now/c.day){return Err("actor-state");}
        }
        let site_count=c.geo.names.len();
        let goods=c.products.names.len();
        // 入户与授权不再绑定本人开局的那一户，只认世上确有的户和人。
        // 只有没有开局模板的新来者能带来新户，其余人自称的户一律要在名册里。
        let houses:std::collections::BTreeSet<_>=c.residents.values().chain(c.visitors.values()).map(|r|&r.body)
            .chain(birth.map(|t|&t.body)).flat_map(|b|&b.household)
            .chain(point.actors().ids().filter(|&i|point.opening_body(c,point.actors().name(i)).is_none())
                .flat_map(|i|point.actors()[i].origin_houses())).collect();
        let distinct=|keys:&[String]|keys.iter().enumerate().all(|(k,h)|!keys[..k].contains(h));
        for i in point.actors().ids(){
            let id=point.actors().name(i);
            let a=&point.actors()[i];
            let b=&a.body;
            let opening=point.opening_body(c,id);
            verify_actor_body(c,a,opening,now).map_err(|_|"actor-body")?;
            let origins=a.origin_houses();
            if !distinct(origins)||origins.iter().any(|h|!houses.contains(h))
                ||opening.is_some_and(|b|!origins.starts_with(&b.household)){return Err("household");}
            let seated=point.seats.contains(id);
            let edges=b.holdings.iter().filter(|h|h["kind"]==c.parameters.seat);
            if edges.clone().any(|h|h["subject"]!=id)||edges.count()!=usize::from(seated)
                ||seated&&(a.autonomous.is_some()||a.alarm_time().is_some())
                ||a.autonomous.is_some_and(|t|!(c.at..=now).contains(&t))
                ||a.reshape.is_some()&&!a.lost
                ||a.recall.haggle.iter().any(|h|h.site.0>=site_count||h.minute>now||h.cost<=0||h.qty<=0
                    ||!c.items.contains_key(&h.offered)||!c.items.contains_key(&h.wanted)){return Err("actor-state");}
            // 家人的近况和淡去后留下的长期事实共用一套核验。
            let unsound=|k:&crate::memory::Kin|k.id.0>=point.names().len()||k.id==i||k.courses.len()!=b.needs.len()||
                k.species!=point.actors()[k.id].body.species||k.courses.iter().any(|n|n.severity<0||n.reserve<0||n.awake<0||n.felt&&n.reserve==0)||
                k.carried.iter().any(|(g,q)|g.0>=goods||*q<0)||
                k.asks.iter().chain(&k.bids).chain(&k.stall).chain(&k.wants).any(|(g,q)|g.0>=goods||*q<0);
            let relatives=a.recall.relatives.rows();
            if c.geo.by_name.get(a.site())!=Some(&a.location())||a.home.as_ref().is_some_and(|k|!c.places.contains_key(k))
                ||a.settled<c.at||a.settled>now||a.alarm_time().is_some()&&a.activity().is_some()
                ||a.alarm_time().is_some()&&(a.lost||a.autonomous.is_none())
                ||a.familiar.iter().any(|s|s.0>=site_count)
                ||a.observations.windows(2).any(|w|w[0].site>=w[1].site)
                ||a.observations.iter().any(|o|o.site.0>=site_count||o.minute<c.at||o.minute>now||
                    o.goods_seen.minute<c.at||o.goods_seen.minute>o.minute||o.stored.iter().any(|l|l.balance<=0||!c.items.contains_key(&l.resource))||
                    o.household.iter().any(|(g,q)|g.0>=goods||*q<0))
                ||a.recall.stock.windows(2).any(|pair|pair[0].key>=pair[1].key)
                ||a.recall.stock.iter().any(|r|r.key.0>=c.geo.sources.len()||r.time.minute>now||r.value<0)
                ||a.recall.markets.windows(2).any(|pair|pair[0].key>=pair[1].key)
                ||a.recall.markets.iter().any(|m|m.key.0>=site_count||m.time.minute>now||
                    m.value.bids.iter().chain(&m.value.asks).any(|(g,q)|g.0>=goods||*q<0))
                ||a.trials.iter().any(|e|e.site.0>=site_count||e.need>=b.needs.len()||!c.items.contains_key(&e.resource))
                ||a.recall.buffer.is_some_and(|n|n<0)
                ||a.recall.market.is_some_and(|k|k.0>=site_count)
                ||a.recall.currencies.iter().any(|g|c.products.medium.get(g.0)!=Some(&true))
                ||a.recall.job.is_some_and(|j|j.site.0>=site_count||j.give.0>=goods||j.want.0>=goods||j.count<=0||j.qty<=0||j.seq>point.site_offer_seq(j.site))
                ||a.recall.orders.iter().any(|(k,n,t)|k.0>=goods||*n<=0||t.minute>now)
                ||a.recall.stall.iter().chain(&a.recall.wants).any(|(k,n)|k.0>=goods||*n<0)
                ||a.recall.kin.windows(2).any(|pair|pair[0].id>=pair[1].id)
                ||a.recall.goal.is_some_and(|(site,need)|site.0>=site_count||need>=b.needs.len())
                ||a.recall.kin.iter().any(|k|k.seen.minute>now||unsound(k))
                // 同一人只在一处，淡去的条目不得残留近况。
                ||relatives.windows(2).any(|pair|pair[0].id>=pair[1].id)
                ||relatives.iter().any(|k|unsound(k)||*k!=k.faded()||a.recall.kin.binary_search_by_key(&k.id,|r|r.id).is_ok())
                ||a.recall.deals.iter().any(|d|d.pieces<1||d.amount<1||d.minute>now||d.site.0>=site_count||!c.items.contains_key(&d.item)||!c.items.get(&d.currency).is_some_and(|r|r.medium))
                ||!distinct(&b.household)||b.household.iter().any(|h|!houses.contains(h))
                ||!distinct(&b.grants)||b.grants.iter().any(|h|!houses.contains(h)&&point.actors().find(h).is_none())
                ||!c.learning.valid_skills(b){return Err("actor-state");}
            if let Some(x)=a.activity(){
                if x.started>now||x.started<c.at||x.due<=x.started||x.due>=(1i64<<53){return Err("actor-activity");}
                if !x.extra.is_empty(){
                    let Action::Stow{direction:crate::data::Direction::Put,owner,key,..}=&x.action else{return Err("actor-activity")};
                    let mut keys=std::collections::BTreeSet::from([key]);
                    if owner!=id||x.due-x.started!=(1+x.extra.len() as i64)*c.parameters.stow_minutes||
                        x.extra.iter().any(|(k,n)|*n<=0||!keys.insert(k)){return Err("actor-activity");}
                }
                let legal=match &x.action{
                    Action::Await=>false,
                    Action::Sleep|Action::Wait=>!a.lost,
                    Action::Walk{place,..}=>c.places.contains_key(place),
                    Action::Stow{qty,..}=>*qty>0,
                    Action::Work{point,stock,method,asked}=>*asked>0&&c.parameters.methods.contains_key(method)
                        &&c.sources.get(point).is_some_and(|v|v.iter().any(|s|&s.stock==stock)),
                    Action::Craft{..}=>true, // 批次、配方和当前用料由存读共用的 verify_invariants 核验。
                    Action::Ingest{from,resource,qty}=>*qty>0&&c.items.contains_key(resource)&&match from{
                        Source::Craft=>false, Source::Lot(_,_)=>true,
                        Source::Field(owner,k)=>point.directly_available(c,id,owner,k,resource)
                    }
                };
                if !legal{return Err("actor-activity");}
            }
            if let Some(at)=a.alarm_time().or_else(||a.activity().as_ref().map(|x|x.due)){
                if at<c.at||at>=(1i64<<53){return Err("actor-activity");}
            }
        }
        point.verify_invariants(c).map_err(|why|invariant_stage(&why))?;
        Ok(())
    }
}

// 仅将已知判据归类，人物和具体见闻留在引擎内。
fn invariant_stage(why:&str)->&'static str{
    if why.starts_with("invalid opening witness ")||why.starts_with("missing opening witness "){
        "opening-witness"
    }else if why.starts_with("invalid witnesses "){
        "observation-witness"
    }else if why.starts_with("invalid agreement witness ")||matches!(why,"agreement time"|"agreement stamp"){
        "agreement-witness"
    }else if why.starts_with("invalid event sequence ")||why.starts_with("out of order "){
        "sequence-order"
    }else{
        "invariant-unknown"
    }
}


#[cfg(test)]
mod tests{
    use super::*;
    use std::path::Path;

    #[test]
    fn dawn_checkpoint_preserves_arrival_and_rejects_repeated_admission(){
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut s=Session::open(day,std::env::temp_dir().join(format!("dawn-checkpoint-{}",std::process::id()))).unwrap();
        let c=&s.data;
        let opening=&s.d.initial.opening;
        let act=&opening[0]["act"];
        let start=json!({"payload":"act","act":act,"stateSeq":0});
        assert_eq!(s.game.act(c,opening,&start)["result"],"ok");
        assert_eq!(s.game.minute,7*c.minutes_per_hour);
        let choice=s.game.birth.as_ref().unwrap().clone();
        let subject=&c.birth(&choice).unwrap().subject;
        let at=s.game.minute;
        let clock=s.encode(&s.game,0).unwrap();
        assert_eq!(s.game.act(c,opening,&start)["code"],"E-ACT-STALE");
        assert_eq!(s.encode(&s.game,0).unwrap(),clock);
        assert_eq!(s.game.step(c,1)["result"],"ok");
        let stored=s.encode(&s.game,0).unwrap();
        let mut restored=s.restore(&stored).unwrap();
        assert_eq!(restored.minute,at+1);
        assert_eq!(restored.created,s.game.created);
        assert_eq!(s.encode(&restored,0).unwrap(),stored);
        let bad=json!({"payload":"act","act":act,"restart":0,"stateSeq":restored.seq(),
            "targets":{"species":choice["species"],"origin":choice["origin"],"place":choice["place"],"lodge":""}});
        assert_eq!(restored.act(c,opening,&bad)["result"],"rejected");
        assert_eq!(s.encode(&restored,0).unwrap(),stored);
        let same=restored.created.clone();
        for (field,value) in [("at",json!(at+1)),("site",json!(choice["lodge"])),("source",json!("chosen"))]{
            restored.created=same.clone();
            std::sync::Arc::make_mut(&mut restored.created)[subject]["arrival"][field]=value;
            assert_eq!(s.validate_state(&restored),Err(CORRUPT));
        }
        restored.created=same;
        let restart=json!({"payload":"act","act":act,"restart":0,"stateSeq":restored.seq()});
        assert_eq!(restored.act(c,opening,&restart)["result"],"ok");
        assert_eq!(restored.minute,at);
        let restarted=s.encode(&restored,0).unwrap();
        assert_eq!(restored.act(c,opening,&restart)["code"],"E-ACT-STALE");
        assert_eq!(s.encode(&restored,0).unwrap(),restarted);
        println!("G7_RESTORE minute={at} restored={} restarted={}",at+1,restored.minute);
    }

    #[test]
    fn live_caravan_escrow_resumes_through_next_market(){
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut s=Session::open(day,std::env::temp_dir().join(format!("live-market-{}",std::process::id()))).unwrap();
        let row=&s.d.initial.opening[0];
        let start=json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":row["cascade"]["lodge"]["allow"][0][0],"origin":0,"species":0}});
        let c=&s.data;
        assert_eq!(s.game.act(c,&s.d.initial.opening,&start)["result"],"ok");
        let base=c.at+45*c.day;
        while s.game.minute<base{
            let dt=c.day.min(base-s.game.minute);
            assert_eq!(s.game.step(c,dt)["result"],"ok");
        }
        assert_eq!(s.game.minute,base);
        let mut probe=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
        let morning=c.day*9/24;
        assert_eq!(s.game.step(c,morning)["result"],"ok");
        assert_eq!(s.game.minute,c.at+45*c.day+morning);
        let inspect=|game:&Game|{
        let mut present=0;
        let mut locked=0;
        for (id,t) in &c.visitors{
            let a=&game.actors()[id];
            if a.outside()||Some(a.site())!=t.market.as_ref(){continue;}
            present+=1;
            assert!(game.ledger().carried(id).any(|l|c.usage.rules.get(&l.resource).is_some_and(|r|r.days)
                &&l.holding.is_some()&&l.holding.as_deref()==c.wearable(l)));
            for r in game.known_agreements(id).filter(|r|r.issuer==*id&&r.share_due().is_none()){
                let pay=serde_json::to_value(&r.reward).unwrap();
                let lot=&game.ledger().goods()[id][pay["account"].as_str().unwrap()];
                assert_eq!((&lot.resource,lot.qty,&lot.purpose,lot.spendable),(&r.reward.resource,i128::from(r.reward.qty),&c.parameters.escrow,false));
                println!("MARKET-SAVE {id} {} {} {} {}",r.id,r.status,r.reward.resource,lot.qty);
                assert!(lot.qty>0);
                locked+=lot.qty;
            }
        }
        (present,locked)
        };
        let (present,locked)=inspect(&s.game);
        let county:Vec<_>=s.game.ledger().goods().into_iter().flat_map(|(id,rows)|rows.values().map(move |l|(id,l)))
            .filter(|(_,l)|l.purpose==c.parameters.escrow).map(|(id,l)|(id,&l.resource,l.qty)).collect();
        println!("MARKET-SAVE 45 09:00 present={present} visitor_locked={locked} county={county:?}");
        assert!(present>0);
        let mut continuous=std::mem::replace(&mut s.game,Game::new(c));
        let replay=|game:&mut Game|{
        game.verify_invariants(c).unwrap();
        let bytes=s.encode(game,0).unwrap();
        let mut restored=s.restore(&bytes).unwrap();
        assert!(s.encode(&restored,0).unwrap()==bytes);
        while game.minute<base+5*c.day{
            let dt=c.day-game.minute%c.day;
            assert_eq!(game.step(c,dt)["result"],"ok");
            assert_eq!(restored.step(c,dt)["result"],"ok");
            restored.verify_invariants(c).unwrap();
            let expected=s.encode(game,0).unwrap();
            assert!(expected==s.encode(&restored,0).unwrap());
            println!("MARKET-SAVE minute={} digest={}",restored.minute,digest(&expected));
        }
        assert_eq!(restored.minute,c.at+50*c.day);
        };
        replay(&mut continuous);
        let open=c.parameters.market.hours(base,c.day).0;
        assert_eq!(probe.step(c,open-base)["result"],"ok");
        let close=c.parameters.market.hours(probe.minute,c.day).1.unwrap();
        while probe.minute<close{
            let (present,locked)=inspect(&probe);
            if present>0&&locked>0{
                println!("MARKET-SAVE natural minute={} present={present} visitor_locked={locked}",probe.minute);
                replay(&mut probe);
                return;
            }
            assert_eq!(probe.step(c,1)["result"],"ok");
        }
        panic!("no naturally escrowed visit on market 45");
    }

    // 读档按地点核对各类序号，拿别处的计数凑不过去。
    #[test]
    fn per_site_numbers_bound_every_loaded_row(){
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut s=Session::open(day,std::env::temp_dir().join(format!("numbers-{}",std::process::id()))).unwrap();
        let who=s.data.residents.keys().next().unwrap().clone();
        s.configure(&json!({"seats":[who]})).unwrap();
        while s.game.offers().is_empty(){
            assert!(s.game.minute<s.data.at+3*s.data.day);
            assert_eq!(s.game.step(&s.data,s.data.day/4)["result"],"ok");
        }
        let c=&s.data;
        let load=|state:&Value|serde_json::from_value::<Game>(state.clone()).map_err(|_|"parse").and_then(|g|s.checked_state(g).map(|_|()));
        let state=json!(&s.game);
        load(&state).unwrap();
        let o=s.game.offers().values().next().unwrap();
        let site=c.geo.by_name[&o.place];
        let last=s.game.site_offer_seq(site);
        let quiet=(0..c.geo.names.len()).map(crate::index::Site).find(|&k|s.game.site_offer_seq(k)==0).unwrap();
        // 记着的活：序号以那一地为界。
        for (at,seq,ok) in [(site,last,true),(site,last+1,false),(quiet,1,false)]{
            let mut bad=state.clone();
            bad["actors"][&who]["recall"]["job"]=json!(crate::memory::Order{seq,site:at,expires:o.expires,give:o.goods().give,qty:o.qty,want:o.goods().want,count:o.want_qty});
            assert_eq!(load(&bad).is_ok(),ok,"{at:?} {seq}");
        }
        let row=|at:&str|state.pointer(at).unwrap().as_array().unwrap().iter().position(|r|r[0]==site.0).unwrap();
        // 合计对不上，或某地的数超出上限。
        let mut bad=state.clone();
        bad["offer_seq"]=json!(s.game.offer_seq()+1);
        assert_eq!(load(&bad),Err("parse"));
        for at in [format!("/ledger/next/{}/1",row("/ledger/next")),format!("/numbers/{}/1/2",row("/numbers"))]{
            let mut bad=state.clone();
            *bad.pointer_mut(&at).unwrap()=json!(1u64<<53);
            assert_eq!(load(&bad),Err(CORRUPT));
        }
        // 同一地点写两行，或写了县里没有的地点。
        for (at,why) in [(site.0,"parse"),(c.geo.names.len(),CORRUPT)]{
            for (field,row) in [("/ledger/next",json!([at,1])),("/numbers",json!([at,[0,0,1]]))]{
                let mut bad=state.clone();
                bad.pointer_mut(field).unwrap().as_array_mut().unwrap().push(row);
                assert_eq!(load(&bad),Err(why),"{field}");
            }
        }
    }

    #[test]
    fn arrivals_and_departures_are_real_accounts(){
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut s=Session::open(day,std::env::temp_dir().join(format!("border-{}",std::process::id()))).unwrap();
        let row=&s.d.initial.opening[0];
        let start=json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":row["cascade"]["lodge"]["allow"][0][0],"origin":0,"species":0}});
        assert_eq!(s.game.act(&s.data,&s.d.initial.opening,&start)["result"],"ok");
        let c=&s.data;
        let first=c.parameters.market.hours(c.at,c.day).0;
        let opening=s.game.ledger().opening_totals(c).unwrap();
        let id=c.visitors.keys().next().unwrap();
        let home=c.residents.keys().next().unwrap();
        let mut matched=0;
        for date in 1..=first/c.day+1{
            assert_eq!(s.game.step(c,c.day)["result"],"ok");
            if date==1{assert!(c.visitors.keys().all(|id|s.game.actors().find(id).is_none()));}
            if date<first/c.day{continue;}
            let pack=s.encode(&s.game,0).unwrap();
            let live=s.restore(&pack).unwrap();
            assert_eq!(s.encode(&live,0).unwrap(),pack);
            live.verify_invariants(c).unwrap();
            assert_eq!(live.ledger().opening_totals(c).unwrap(),opening);
            let gone=date>first/c.day;
            assert_eq!(live.actors()[id].outside(),gone);
            assert_eq!(live.ledger().held(id).next().is_none(),gone);
            assert_eq!(live.occupants().values().any(|group|group.contains(id)),!gone);
            let state=serde_json::to_value(&live).unwrap();
            for fault in 0..6{
                let mut bad=state.clone();
                let actors=bad["actors"].as_object_mut().unwrap();
                match fault{
                    0=>{actors.remove(id);},
                    1=>{actors.insert("unknown".into(),actors[id].clone());},
                    2=>{actors.insert(home.clone(),actors[id].clone());},
                    3=>{actors.get_mut(id).unwrap()["visit"]["imports"]=json!({});},
                    4=>{actors.get_mut(id).unwrap()["visit"]["trips"]=json!(2);},
                    _=>{actors.get_mut(id).unwrap()["visit"]["first"]=json!(c.at);},
                }
                assert!(s.checked_state(serde_json::from_value(bad).unwrap()).is_err(),"accepted fault {fault}");
            }
            matched+=1;
        }
        assert_eq!(matched,2);
    }

    #[test]
    fn interrupted_save_uses_last_halt_and_rejects_tampered_balances(){
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let mut s=Session::open(day,std::env::temp_dir().join(format!("halt-{}",std::process::id()))).unwrap();
        let row=&s.d.initial.opening[0];
        let town=row["slots"]["place"][0].as_str().unwrap();
        let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|v==&s.data.homes[town][0]).unwrap();
        let start=json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":lodge,"origin":0,"species":0}});
        assert_eq!(s.game.act(&s.data,&s.d.initial.opening,&start)["result"],"ok");
        let id=s.data.residents.keys().next().unwrap().clone();
        let site=s.game.actors()[&id].site().clone();
        let at=s.game.minute+1;
        s.game.wake(&id,at);
        // 缺失居民当前地点的登记，真实决定阶段拒绝读取。解除故障后复演开局不会再次抛此错。
        let old=s.data.places.remove(&site).unwrap();
        let halt=s.game.step(&s.data,1);
        s.data.places.insert(site,old);
        assert_eq!(halt["code"],"E-WIRE-REPLY");
        assert_eq!(s.game.minute,at);
        assert_eq!(s.game.actors()[&id].alarm_time(),None);
        let pack=s.encode(&s.game,0).unwrap();
        let mut loaded=s.restore(&pack).unwrap();
        assert_eq!(s.encode(&loaded,0).unwrap(),pack);
        assert!(loaded.actors()[&id].autonomous.is_some());
        assert!(loaded.actors()[&id].alarm_time().is_none());
        loaded.wake(&id,at+1);
        assert_eq!(loaded.step(&s.data,1)["result"],"ok");
        let a=&loaded.actors()[&id];
        assert!(a.activity().is_some()||a.alarm_time().is_some());
        // 重算两份分片的摘要仍不能凭空添货。
        let mut wrong=s.restore(&pack).unwrap();
        wrong.corrupt_quantity();
        wrong.checkpoint=Some(serde_json::to_string(&wrong).unwrap());
        let forged=s.encode(&wrong,0).unwrap();
        assert!(matches!(s.restore(&forged),Err(CORRUPT)));
        let save=|op:&str|json!({"payload":"act","save":op,"saveSlot":0});
        assert_eq!(s.game.step(&s.data,1)["result"],"ok");
        s.storage("menu",&save("save")).unwrap();
        let continued=s.game.step(&s.data,1);
        let expected=s.encode(&s.game,0).unwrap();
        s.storage("menu",&save("load")).unwrap();
        assert_eq!(s.game.step(&s.data,1),continued);
        assert_eq!(s.encode(&s.game,0).unwrap(),expected);
        println!("HALT last checkpoint, resumed input, event wake and rejected forged balances checked");
    }
}
