//! 局部外壳。把一个执行分量的片连同片上的人整片移进轻量的局部世界，原有结算与决策照常在上面跑，
//! 做完按固定次序并回。移交只动所有权，不复制人物与货物。
use super::ShardId;
use crate::{data::County,game::Game,metrics::Counts};

#[derive(Copy,Clone,PartialEq,Eq,PartialOrd,Ord,Hash,Debug)]
pub(crate) struct ExecComponentId(pub u32);
// 互不相交的一组片，以及落在这些片上的耦合簇。片号升序不重。
pub(crate) struct ExecComponent{pub id:ExecComponentId,pub shards:Vec<ShardId>,pub clusters:Vec<u32>}
impl ExecComponent{
    // 几个分量并作一个推进。
    pub(crate) fn join(parts:Vec<Self>)->Self{
        let mut out=Self{id:ExecComponentId(0),shards:vec![],clusters:vec![]};
        for part in parts{out.shards.extend(part.shards);out.clusters.extend(part.clusters);}
        out.shards.sort_unstable();
        out.clusters.sort_unstable();
        out
    }
    #[cfg(test)]
    pub(crate) fn whole(shards:usize)->Self{
        Self{id:ExecComponentId(0),shards:(0..shards as u32).map(ShardId).collect(),clusters:vec![0]}
    }
}

pub(crate) struct LocalGameShell{pub component:ExecComponentId,pub game:Game,owned_shards:Vec<ShardId>,cluster:u32}
const _:fn()=||{fn assert_send<T:Send>(){} assert_send::<LocalGameShell>();};

impl LocalGameShell{
    // 备一个空壳。壳在一次推进里反复用，每分钟只换内容。
    pub(crate) fn berth(parent:&Game,comp:&ExecComponent,shards:usize)->Self{
        assert!(comp.shards.windows(2).all(|w|w[0]<w[1]),"component shards");
        Self{component:comp.id,game:parent.berth(comp.shards.len()==shards),owned_shards:comp.shards.clone(),
            cluster:comp.clusters.iter().copied().min().unwrap_or(0)}
    }
    fn board(&mut self,parent:&mut Game,strict_isolation:bool){
        parent.lend(&mut self.game,&self.owned_shards,strict_isolation);
        if self.game.is_partial(){self.game.metrics=switches(&parent.metrics);}
    }
}

#[cfg(test)]
pub(crate) fn take_component_shell(parent:&mut Game,c:&County,comp:&ExecComponent,strict_isolation:bool)->LocalGameShell{
    let mut shell=LocalGameShell::berth(parent,comp,c.shard_map.len());
    shell.board(parent,strict_isolation);
    shell
}

// 归还的次序不看完工先后：片按分量号归还，事件按 (簇号, 局部次序) 并入后统一裁窗。壳留空待用。
pub(crate) fn return_component_shells(parent:&mut Game,c:&County,shells:&mut [LocalGameShell]){
    shells.sort_unstable_by_key(|s|s.component);
    for shell in shells.iter_mut(){shell.game.drop_base();}
    parent.recall();
    let mut logs=vec![];
    let mut agreed=false;
    for LocalGameShell{game,owned_shards,cluster,..} in shells{
        if game.is_partial(){
            logs.push((*cluster,std::mem::take(&mut game.events)));
            absorb(&mut parent.metrics,std::mem::take(&mut game.metrics));
        }
        agreed|=parent.reclaim(game,owned_shards);
    }
    logs.sort_by_key(|row|row.0);
    for (_,mut log) in logs{
        for row in std::mem::take(&mut *log){parent.events.log(row,c.day as usize);}
    }
    assert!(parent.all_home(),"shard still on loan");
    if agreed{parent.trim_agreements(c);}
    parent.post_mail(c);
}

// 诊断开关随外壳走，计数从零记起。
fn switches(m:&Counts)->Counts{
    Counts{flow:m.flow,focus:m.focus.clone(),trace:m.trace.as_ref().map(|_|vec![]),storage:m.storage.as_ref().map(|_|vec![]),..Counts::default()}
}
// 计数相加，峰值取大，最近完成取最晚的一条。新增字段时这里编译不过，逼着决定怎样并。
fn absorb(into:&mut Counts,from:Counts){
    macro_rules! merge{(sum[$($sum:ident),*] list[$($list:ident),*] test_list[$($test:ident),*])=>{
        let Counts{$($sum,)* $($list,)* last_completed,peak_open,flow:_,focus:_,
            $(#[cfg(test)] $test,)* #[cfg(test)] market_deals,#[cfg(test)] losses}=from;
        $(into.$sum+=$sum;)*
        $(if let (Some(all),Some(rows))=(&mut into.$list,$list){all.extend(rows);})*
        $(#[cfg(test)] into.$test.extend($test);)*
        #[cfg(test)]
        {
            into.market_deals+=market_deals;
            for (name,n) in losses{*into.losses.entry(name).or_default()+=n;}
        }
        into.last_completed=into.last_completed.max(last_completed);
        into.peak_open=into.peak_open.max(peak_open);
    }}
    merge!(sum[work,worn,broken,spilled,take_vessel,take_solid,take_posted,craft_posted,fires,repairs,dressed,used_tools,craft_interrupted,
            craft_rechecks,craft,post,counter,accept,expired,renew,away,cancelled,decisions,at_market,with_orders,with_job,woke_early,alarm,heard,
            due,idle,walk,sleep,stow,event_count,stow_settled,stow_refused,pick_declined,ingest,ingest_stock,local_rows,county_rows,routes]
        list[storage,trace]
        test_list[combustion,moves,at_stall,lost_pieces,transformed,sales,eaten]);
}

// 持壳期间出错、提前返回或 panic，离开作用域时都把各片还回去。
pub(crate) struct ShellReturnGuard<'a>{parent:&'a mut Game,c:&'a County,shell:&'a mut LocalGameShell}
impl<'a> ShellReturnGuard<'a>{
    pub(crate) fn take(parent:&'a mut Game,c:&'a County,shell:&'a mut LocalGameShell,strict_isolation:bool)->Self{
        shell.board(parent,strict_isolation);
        Self{parent,c,shell}
    }
}
impl std::ops::Deref for ShellReturnGuard<'_>{
    type Target=Game;
    fn deref(&self)->&Game{&self.shell.game}
}
impl std::ops::DerefMut for ShellReturnGuard<'_>{
    fn deref_mut(&mut self)->&mut Game{&mut self.shell.game}
}
impl Drop for ShellReturnGuard<'_>{
    fn drop(&mut self){return_component_shells(self.parent,self.c,std::slice::from_mut(self.shell));}
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::{game::Action,index::{Person,Population},ledger::{Leg,Refusal,Source},shard::{tests::world,CROSS_CLUSTER_VIOLATION}};
    use serde_json::json;
    use std::{collections::BTreeSet,panic::{catch_unwind,AssertUnwindSafe},sync::{Arc,Barrier}};

    // 正式划分按片号奇偶分成两个互不相交的分量，两边都有人。簇号次序故意与分量号相反。
    fn halves(c:&County,g:&Game)->[ExecComponent;2]{
        let split=[0,1].map(|k|ExecComponent{id:ExecComponentId(k),clusters:vec![9-k],
            shards:(0..c.shard_map.len() as u32).filter(|s|s%2==k).map(ShardId).collect()});
        for comp in &split{assert!(!people(c,g,comp).is_empty());}
        split
    }
    fn people(c:&County,g:&Game,comp:&ExecComponent)->Vec<Person>{
        g.actors().ids().filter(|&i|comp.shards.contains(&c.shard_map.at(g.actors()[i].location()))).collect()
    }
    // 五个容器的槽全数在位。读修订号会碰到三门面的每一片。
    fn home(c:&County,g:&Game)->bool{
        g.all_home()&&(0..c.shard_map.len() as u32).all(|s|catch_unwind(AssertUnwindSafe(||{g.revisions(ShardId(s));})).is_ok())
    }
    // 发布版给出拒绝码，调试版在断言处停下，两种都算拦住。
    fn refused<T>(f:impl FnOnce()->Result<T,Refusal>)->bool{
        match catch_unwind(AssertUnwindSafe(f)){
            Ok(out)=>!cfg!(debug_assertions)&&out.err()==Some(CROSS_CLUSTER_VIOLATION),
            Err(why)=>why.downcast_ref::<String>().is_some_and(|m|m.contains(CROSS_CLUSTER_VIOLATION)),
        }
    }
    fn addresses(g:&Game)->Vec<*const crate::game::Actor>{g.actors().ids().map(|i|std::ptr::from_ref(&g.actors()[i])).collect()}

    #[test]
    fn take_and_return_shell_o1_zero_actor_or_created_clone(){
        let (c,mut g)=world(0,0);
        assert!(g.actors().len()>=c.residents.len()&&c.shard_map.len()>1);
        let (rows,created,before)=(addresses(&g),g.created.clone(),g.blocks(&c).unwrap());
        let whole=ExecComponent::whole(c.shard_map.len());
        let split=halves(&c,&g);
        for minute in 0..1440{
            let comps:Vec<_>=if minute%2==0{vec![&whole]}else{split.iter().collect()};
            let mut shells:Vec<_>=comps.iter().map(|comp|take_component_shell(&mut g,&c,comp,false)).collect();
            for (shell,comp) in shells.iter().zip(comps){
                assert!(Arc::ptr_eq(&shell.game.created,&created)&&shell.game.inputs.is_empty()&&shell.game.seq()==g.seq());
                assert_eq!(shell.game.is_partial(),comp.shards.len()<c.shard_map.len());
            }
            return_component_shells(&mut g,&c,&mut shells);
            assert!(home(&c,&g)&&Arc::ptr_eq(&g.created,&created));
            // 复制过人物，地址就会变。
            assert!(addresses(&g)==rows,"minute {minute}");
        }
        assert!(g.blocks(&c).unwrap()==before);
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn disjoint_components_run_mut_game_in_thread_scope_zero_unsafe(){
        let ((c,mut g),(_,mut serial))=(world(0,0),world(0,0));
        let split=halves(&c,&g);
        let crews=split.each_ref().map(|comp|people(&c,&g,comp));
        for world in [&mut g,&mut serial]{world.minute+=c.parameters.tick;}
        let untouched=g.blocks(&c).unwrap();
        let run=|g:&mut Game,k:usize|{
            for &i in &crews[k]{assert!(g.metabolic(&c,i).unwrap().is_null());}
            for n in 0..3{
                g.log_event(&c,json!({"seq":g.seq(),"kind":"event","ok":false,"code":format!("{k}-{n}")}));
                g.metrics.work+=1;
            }
        };
        let mut shells:Vec<_>=split.iter().map(|comp|take_component_shell(&mut g,&c,comp,true)).collect();
        assert!(!g.all_home());
        let gate=Barrier::new(2);
        std::thread::scope(|scope|for (k,shell) in shells.iter_mut().enumerate(){
            let (gate,run)=(&gate,&run);
            // 两边都拿到各自的 &mut Game 才放行。
            scope.spawn(move||{gate.wait();run(&mut shell.game,k);gate.wait();});
        });
        shells.reverse();
        return_component_shells(&mut g,&c,&mut shells);
        // 单线程对照按簇号升序跑，第二个分量的簇号较小。
        for k in [1,0]{run(&mut serial,k);}
        assert!(home(&c,&g));
        let codes:Vec<_>=g.events.iter().filter_map(|e|e["code"].as_str()).collect();
        assert!(codes.ends_with(&["1-0","1-1","1-2","0-0","0-1","0-2"]),"{codes:?}");
        assert!(g.events[..]==serial.events[..]);
        assert_eq!(serde_json::to_value(&g.metrics).unwrap(),serde_json::to_value(&serial.metrics).unwrap());
        assert_eq!(g.metrics.work,6);
        let done=g.blocks(&c).unwrap();
        assert!(done==serial.blocks(&c).unwrap());
        // 两个分量各自有人的片都写出了变化。
        for comp in &split{
            assert!(comp.shards.iter().map(|s|format!("sigma_{}",s.0)).any(|name|done[&name]!=untouched[&name]),"{:?}",comp.id);
        }
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn strict_isolation_rejects_out_of_shell_person_and_shard(){
        let (c,mut g)=world(0,0);
        let [near,far]=halves(&c,&g);
        let (mine,theirs)=(people(&c,&g,&near),people(&c,&g,&far));
        let (me,peer)=(mine[0],theirs[0]);
        let (name,mine_name)=(g.actors().name(peer).to_owned(),g.actors().name(me).to_owned());
        let house=g.actors()[me].body.household[0].clone();
        let mut shell=take_component_shell(&mut g,&c,&near,true);
        let local=&mut shell.game;
        assert!(local.actors().try_actor(me).is_ok()&&local.try_shard(near.shards[0]).is_ok()&&local.try_shard_mut(near.shards[0]).is_ok());
        assert!(refused(||local.actors().try_actor(peer).map(|_|())));
        assert!(refused(||local.try_shard(far.shards[0]).map(|_|())));
        assert!(refused(||local.try_shard_mut(far.shards[0]).map(|_|())));
        for ask in [&(||{let _=&local.actors()[peer];}) as &dyn Fn(),&||{let _=&local.actors()[name.as_str()];},&||{local.actors().find(&name);}]{
            let why=catch_unwind(AssertUnwindSafe(ask)).unwrap_err();
            assert!(why.downcast_ref::<String>().unwrap().contains(CROSS_CLUSTER_VIOLATION));
        }
        // 户号本来就不是人，照常查无此人。
        assert!(local.actors().find(&house).is_none()&&local.actors().find("nobody").is_none());
        // 本分量内照常开工、结算、过账，伸手到分量外的一律拒绝。
        let place=|comp:&ExecComponent|c.sources.values().flatten().find(|s|comp.shards.contains(&c.shard_map.of(&s.unit))&&s.qty.parse::<i128>().is_ok_and(|n|n>1)).unwrap();
        let take=|from:&crate::data::Source,at:&str|Leg{from:Source::Field(from.unit.clone(),from.stock.clone()),resource:from.product.clone(),qty:1,to:Some((house.clone(),Some(at.to_owned())))};
        let (here,away)=(place(&near),place(&far));
        let end=local.minute+1;
        local.begin(&c,mine_name.as_str(),Action::Wait,end).unwrap();
        local.minute=end;
        local.settle(&c,mine_name.as_str()).unwrap();
        assert!(local.actors()[me].activity().is_none());
        local.post(&c,&[take(here,&here.unit)]).unwrap();
        for leg in [take(away,&here.unit),take(here,&away.unit)]{assert!(refused(||local.post(&c,&[leg])));}
        // 时钟由原主推进，外壳只跟着走。
        g.minute=end;
        return_component_shells(&mut g,&c,&mut [shell]);

        // 同一片里还有别的簇时，只许动用当前簇地点上的人。
        let sites:BTreeSet<_>=mine.iter().map(|&i|g.actors()[i].location()).collect();
        let here=g.actors()[me].location();
        let other=mine.iter().copied().find(|&i|g.actors()[i].location()!=here).expect("two sites in one component");
        assert!(sites.len()>1);
        for strict in [true,false]{
            let mut shell=take_component_shell(&mut g,&c,&near,strict);
            shell.game.activate((0..c.geo.names.len()).map(|k|k==here.0).collect());
            assert!(shell.game.actors().try_actor(me).is_ok());
            assert_eq!(refused(||shell.game.actors().try_actor(other).map(|_|())),strict);
            return_component_shells(&mut g,&c,&mut [shell]);
        }
        assert!(home(&c,&g)&&g.actors().try_actor(peer).is_ok());
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn panic_unwind_restores_all_taken_shards_and_actors(){
        let (c,mut g)=world(0,0);
        let [near,_]=halves(&c,&g);
        let (rows,before)=(addresses(&g),g.blocks(&c).unwrap());
        for comp in [&ExecComponent::whole(c.shard_map.len()),&near]{
            let me=people(&c,&g,comp)[0];
            let settled=g.actors()[me].settled;
            let mut shell=LocalGameShell::berth(&g,comp,c.shard_map.len());
            catch_unwind(AssertUnwindSafe(||{
                let mut shell=ShellReturnGuard::take(&mut g,&c,&mut shell,true);
                shell.metrics.work+=1;
                assert_eq!(shell.actors()[me].settled,settled);
                panic!("injected");
            })).unwrap_err();
            assert!(home(&c,&g)&&addresses(&g)==rows&&g.blocks(&c).unwrap()==before);
            // 同一只壳接着用，仍是原样进出。
            assert_eq!(ShellReturnGuard::take(&mut g,&c,&mut shell,true).actors()[me].settled,settled);
            assert!(home(&c,&g)&&addresses(&g)==rows&&g.blocks(&c).unwrap()==before);
            g.verify_invariants(&c).unwrap();
        }
        assert_eq!(g.metrics.work,2);
        // 归还后照常推进。
        assert_eq!(g.step(&c,c.parameters.tick)["result"],"ok");
        g.verify_invariants(&c).unwrap();
    }

    #[test]
    fn cross_shard_move_is_visible_inside_the_same_shell(){
        let (c,mut g)=world(0,0);
        let shard=|g:&Game,i:Person|c.shard_map.at(g.actors()[i].location());
        let me=g.actors().ids().next().unwrap();
        let peer=g.actors().ids().find(|&i|shard(&g,i)!=shard(&g,me)).unwrap();
        let (from,to)=(shard(&g,me),shard(&g,peer));
        let (home_site,home_pos)=(g.actors()[me].site().clone(),g.actors()[me].pos().clone());
        let (site,pos)=(g.actors()[peer].site().clone(),g.actors()[peer].pos().clone());
        let name=g.actors().name(me).to_owned();
        let whole=ExecComponent::whole(c.shard_map.len());
        // 搬人会让同片别人换行，每个编号取到的仍须是原来那个人。
        let everyone=|g:&Game|g.actors().ids().filter(|&i|i!=me).map(|i|serde_json::to_string(&g.actors()[i]).unwrap()).collect::<Vec<_>>();
        let others=everyone(&g);
        {
            let mut shell=LocalGameShell::berth(&g,&whole,c.shard_map.len());
            let mut shell=ShellReturnGuard::take(&mut g,&c,&mut shell,true);
            shell.land(&c,&name,site.clone(),pos,None);
            assert_eq!(shell.actors().moves(),[(me,from,to)]);
            assert!(shell.actors()[me].site()==&site&&shell.actors().find(&name).is_some()&&shell.actors().try_actor(me).is_ok());
            assert_eq!(shell.actors().shard_of(me),to);
            assert!(everyone(&shell)==others);
            shell.land(&c,&name,home_site.clone(),home_pos,None);
            assert_eq!((shell.actors().moves(),shell.actors().shard_of(me)),(&[(me,from,to),(me,to,from)][..],from));
            let pos=shell.actors()[peer].pos().clone();
            shell.land(&c,&name,site.clone(),pos,None);
        }
        assert!(g.actors().moves().is_empty()&&home(&c,&g)&&everyone(&g)==others);
        assert_eq!((g.actors().shard_of(me),g.actors()[me].site()),(to,&site));
        g.verify_invariants(&c).unwrap();

        // 只借出一部分片时，外壳改的是自己那份登记，归还后原名册也要对得上。
        let print=|p:&Population,i:Person|serde_json::to_string(&p[i]).unwrap();
        let rows=g.actors().ids().map(|i|(i,g.actors().name(i).to_owned(),Clone::clone(&g.actors()[i]))).collect();
        let mut people=Population::from_indexed(rows);
        people.settle(c.shard_map.clone());
        let [near,far]=halves(&c,&g);
        let from=near.shards.iter().copied().find(|&s|people.ids().filter(|&i|people.shard_of(i)==s).count()>1).unwrap();
        let to=near.shards.iter().copied().find(|&s|s!=from).unwrap();
        // 取片内头一个人，搬走后末尾那人必定换行。
        let me=people.ids().find(|&i|people.shard_of(i)==from).unwrap();
        let before:Vec<_>=people.ids().map(|i|(people.shard_of(i),print(&people,i))).collect();
        let mut held=people.lend(&near.shards,true);
        let rest=people.lend(&far.shards,true);
        held.move_actor_shard(me,from,to);
        assert_eq!((held.moves(),held.shard_of(me)),(&[(me,from,to)][..],to));
        for i in held.ids().filter(|&i|near.shards.contains(&held.shard_of(i))){assert!(print(&held,i)==before[i.0].1);}
        people.reclaim(held,&near.shards);
        people.reclaim(rest,&far.shards);
        assert!(people.all_home()&&people.moves().is_empty());
        for i in people.ids(){
            assert_eq!(people.shard_of(i),if i==me{to}else{before[i.0].0});
            assert!(print(&people,i)==before[i.0].1);
        }
    }
}
