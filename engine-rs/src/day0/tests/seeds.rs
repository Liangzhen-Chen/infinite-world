//! 换任何随机种子都应能开局。世界只改 worldSeed 一项，其余走真实创世全程。
use super::*;
use crate::{data::County,game::Game};
use std::sync::atomic::{AtomicUsize,Ordering};

struct Copy(PathBuf);
impl Copy{
    fn new()->Self{
        static NEXT:AtomicUsize=AtomicUsize::new(0);
        let root=std::env::temp_dir().join(format!("county-seeds-{}-{}",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed)));
        for dir in ["ontology","actions","rules","schema","geo","bake"]{copy(&Path::new("../world").join(dir),&root.join(dir)).unwrap();}
        Self(root)
    }
    fn edit(&self,file:&str,key:&str,change:impl FnOnce(&mut Value)){
        let path=self.0.join("rules/tables").join(file);
        let mut doc=json(&path).unwrap();
        change(&mut doc["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]==key).unwrap()["value"]);
        fs::write(path,serde_json::to_vec(&doc).unwrap()).unwrap();
    }
    fn day(&self,seed:i64)->Day0{
        self.edit("worldgen.json","worldSeed",|v|*v=seed.into());
        let day=Day0::read(&self.0,None).unwrap();
        assert_eq!(day.manifest.seed,seed);
        day
    }
}
impl Drop for Copy{fn drop(&mut self){let _=fs::remove_dir_all(&self.0);}}

fn each(seeds:&[i64],check:impl Fn(&Copy,i64)+Sync){
    let next=AtomicUsize::new(0);
    let workers=std::thread::available_parallelism().map_or(1,|n|n.get()).min(8).min(seeds.len());
    std::thread::scope(|s|for _ in 0..workers{s.spawn(||{
        let world=Copy::new();
        while let Some(&seed)=seeds.get(next.fetch_add(1,Ordering::Relaxed)){
            println!("SEED {seed}");
            check(&world,seed);
        }
    });});
}

// 整份行装的重量从货单独立加总。
fn pack(c:&County,route:usize)->i128{
    c.routes[route].loadout().unwrap().iter().map(|(k,&n)|i128::from(c.items[k].mass)*i128::from(n)).sum()
}

// 每个聚落都有户外落脚点。落脚点在本地干地上，不会落进建筑。
fn settled(c:&County,seed:i64){
    let side=c.side();
    let built:BTreeSet<_>=c.places.values().flat_map(|p|&p.cells).map(|p|[p.w,p.x,p.y]).collect();
    for (town,homes) in &c.homes{
        assert!(!homes.is_empty());
        let p=&c.places[town];
        assert!(p.anchor.is_some(),"seed {seed} {town} has nowhere to stand");
        for (at,key) in &p.targets{
            let [w,x,y]:[i64;3]=serde_json::from_str(key).unwrap();
            assert_eq!([at.w,at.x.div_euclid(side),at.y.div_euclid(side)],[w,x,y],"seed {seed} {town}");
            let center=[w,x*side+side/2,y*side+side/2];
            if [at.w,at.x,at.y]==center{continue;}
            assert!(built.contains(&center)&&!built.contains(&[at.w,at.x,at.y]),"seed {seed} {town}");
            let reach=(at.x-center[1]).pow(2)+(at.y-center[2]).pow(2);
            let r=reach.isqrt();
            for dx in -r..=r{for dy in -r..=r{
                if dx*dx+dy*dy<reach{assert!(built.contains(&[w,center[1]+dx,center[2]+dy]),"seed {seed} {town} skipped a closer spot");}
            }}
        }
    }
}

// 每名脚夫都背得动整份行装，散集前走得到，当天走得回。
fn crewed(c:&County,seed:i64){
    for (id,t) in &c.visitors{
        let route=t.route.unwrap();
        let mass=pack(c,route);
        let motion=t.body.motion(c,None);
        assert!(mass<=i128::from(motion.capacity),"seed {seed} {id} {mass}>{}",motion.capacity);
        let speed=motion.speed(&c.parameters.speed,c.scale,mass);
        let arrival=c.routes[route].arrival(c,c.at);
        let market=t.market.as_deref().unwrap();
        let (out,landing)=c.walk(&t.place,&t.pos,market,arrival,speed).unwrap();
        let close=c.parameters.market.close_minute;
        assert!(out<close,"seed {seed} {id}");
        let (back,_)=c.walk(market,&landing,&t.place,arrival+close,speed).unwrap();
        assert!(close+back<c.day,"seed {seed} {id}");
    }
}

#[test]
fn thirty_two_seeds_all_open(){
    let seeds:Vec<_>=(0..32).collect();
    each(&seeds,|world,seed|{
        let mut day=world.day(seed);
        let c=County::take(&mut day).unwrap_or_else(|e|panic!("seed {seed}: {e}"));
        settled(&c,seed);
        crewed(&c,seed);
        Game::new(&c).verify_invariants(&c).unwrap_or_else(|e|panic!("seed {seed}: {e}"));
    });
}

// 首位应募者背得动就用首位，背不动才换人。换人只重抽体格，席位上写定的年龄、性别和物种不变。
#[test]
fn only_overburdened_porters_are_replaced(){
    let replaced=AtomicUsize::new(0);
    each(&[0,3,7],|copy,seed|{
        let mut day=copy.day(seed);
        let (_,rules)=load_rules(&copy.0).unwrap();
        let w=world::World::read(&copy.0,&rules).unwrap();
        let growth=w.growth().unwrap();
        let c=County::take(&mut day).unwrap();
        for seat in w.get("economyLedger","externalMarkets").unwrap().as_array().unwrap().iter().flat_map(|r|r["party"].as_array().unwrap()){
            let id=seat["id"].as_str().unwrap();
            let species=seat["species"].as_str().unwrap();
            let first=w.instantiate(id,seat,species).unwrap();
            for key in ["sex","species","startAgeYears"]{assert_eq!(first[key],seat[key]);}
            let mut trial:crate::growth::Growth=serde_json::from_value(growth.clone()).unwrap();
            trial.people=vec![serde_json::from_value(w.profile(id,&first,&growth).unwrap()).unwrap()];
            let (mass,capacity,_)=trial.rates(Some(0),c.at,None,c.scale,|_,_,_,_,_|{}).unwrap();
            let t=&c.visitors[id];
            if i128::from(capacity)>=pack(&c,t.route.unwrap()){
                assert_eq!([t.body.mass,t.body.capacity],[mass,capacity],"seed {seed} {id}");
            }else{
                assert!(seed==3,"seed {seed} {id}");
                assert!(t.body.capacity>capacity);
                replaced.fetch_add(1,Ordering::Relaxed);
            }
        }
    });
    assert!(replaced.into_inner()>0,"seed 3 must exercise replacement");
}

// 货重到没有人背得动时照旧拒载，不会靠换人混过去。
#[test]
fn cargo_beyond_anyone_is_still_refused(){
    let world=Copy::new();
    world.edit("economy/ledger.json","externalMarkets",|v|{
        // 每人两百公斤盐，外仓备足，只剩负重这一条过不去。
        v[0]["loads"]["res_salt"]=400.into();
        v[0]["warehouse"]["res_salt"]=1_000_000.into();
    });
    let error=County::take(&mut world.day(0)).err().expect("impossible cargo");
    assert_eq!(error.to_string(),"unreachable external market");
}

// 换过脚夫、挪过村口的世界里，商队首集真实入境、满载、散集后回到县外。
#[test]
fn repaired_seeds_run_the_first_market(){
    each(&[1,3,6],|world,seed|{
        let mut day=world.day(seed);
        let c=County::take(&mut day).unwrap();
        let mut g=Game::new(&c);
        g.resident_start(&c,BTreeSet::from([c.residents.keys().next().unwrap().clone()])).unwrap();
        let arrival=c.routes[0].arrival(&c,c.at);
        g.advance(&c,arrival,None).unwrap();
        for (id,t) in &c.visitors{
            assert_eq!(g.ledger().mass(&c,id),pack(&c,t.route.unwrap()),"seed {seed} {id} full entry");
        }
        g.advance(&c,arrival+c.day-1,None).unwrap();
        for id in c.visitors.keys(){
            assert!(!g.actors()[id].lost&&g.actors()[id].outside(),"seed {seed} {id} return");
            assert_eq!(g.ledger().mass(&c,id),0,"seed {seed} {id}");
        }
        g.verify_invariants(&c).unwrap();
    });
}

// 玩家生在村口挪过位置的村里：去井边、中途停步、进镇、再回村，处处站得住。
#[test]
fn player_lives_in_the_village_whose_well_filled_its_centre(){
    each(&[1,6],|world,seed|{
        let mut day=world.day(seed);
        let c=County::take(&mut day).unwrap();
        let side=c.side();
        let village=c.homes.keys().find(|k|c.places[*k].targets.iter().any(|(p,_)|
            [p.x,p.y].iter().any(|v|v.rem_euclid(side)!=side/2))).expect("moved village centre");
        let well=c.places.iter().find(|(_,p)|p.town.as_ref()==Some(village)&&p.cells.iter().any(|q|
            q.x.rem_euclid(side)==side/2&&q.y.rem_euclid(side)==side/2)).unwrap().0;
        let opening=&day.initial.opening;
        let at=|slot:&str,v:&str|opening[0]["slots"][slot].as_array().unwrap().iter().position(|x|x==v).unwrap();
        let home=&c.homes[village][0];
        let mut g=Game::new(&c);
        let born=g.act(&c,opening,&serde_json::json!({"payload":"act","act":opening[0]["act"],
            "slots":{"place":at("place",village),"lodge":at("lodge",home),"species":0,"origin":0}}));
        assert_eq!(born["result"],"ok","seed {seed} {born}");
        let me=c.avatar.as_str();
        let walk=c.actions.keys().find(|a|c.primitive(a).is_some_and(|p|p["op"]=="walk")).unwrap().clone();
        let go=|g:&mut Game,to:&str|{
            let r=g.act(&c,opening,&serde_json::json!({"payload":"act","act":walk,"targets":{"place":to}}));
            assert_eq!(r["result"],"ok","seed {seed} to {to}: {r}");
        };
        go(&mut g,well);
        assert_eq!(g.actors()[me].site(),well);
        let town=c.homes.keys().find(|k|c.places[*k].facility.is_none()&&*k!=village&&
            c.walk(well,g.actors()[me].pos(),k,g.minute,c.scale*50).is_ok()).unwrap().clone();
        go(&mut g,&town);
        assert_eq!(c.places[g.actors()[me].site()].town.as_ref(),Some(&town));
        // 回村路上走一分钟就停下，人仍站在一处真实地点，接着走照样到村口空地。
        let step=g.act(&c,opening,&serde_json::json!({"payload":"act","act":walk,"targets":{"place":village},"leg":1}));
        assert_eq!(step["advancedMinutes"],1,"seed {seed} {step}");
        if g.actors()[me].busy(){g.interrupt(&c,me).unwrap();}
        assert!(c.places.contains_key(g.actors()[me].site()));
        go(&mut g,village);
        let gate=c.places[village].anchor.as_ref().unwrap();
        let pos=g.actors()[me].pos();
        assert_eq!([pos.w,pos.x,pos.y],[gate.w,gate.x,gate.y]);
        go(&mut g,home);
        assert_eq!(g.actors()[me].site(),home);
        g.verify_invariants(&c).unwrap();
    });
}

#[test]
fn dawn_default_openings_meet_g7_across_ten_seeds(){
    let passing=AtomicUsize::new(0);
    each(&[0,1,2,3,4,5,6,7,8,9],|world,seed|{
        let mut day=world.day(seed);
        let county=County::take(&mut day).unwrap();
        let opening=&day.initial.opening;
        let mut game=Game::new(&county);
        let act=&opening[0]["act"];
        assert_eq!(game.act(&county,opening,&serde_json::json!({"payload":"act","act":act,"stateSeq":0}))["result"],"ok","seed {seed}");
        assert_eq!(game.minute,7*county.minutes_per_hour);
        game.verify_invariants(&county).unwrap();
        let view=game.snapshot(&county,opening,&serde_json::json!({"payload":"ui","command":"view"}));
        let people=view["scene"]["people"].as_array().unwrap();
        let awake=people.iter().filter(|row|{
            let id=row["id"].as_str().unwrap();
            let person=&game.actors()[id];
            row["activity"]!="sleeping"&&!person.away()&&person.able(&county)&&!person.body_at(&county,game.minute).fatal()
        }).count();
        if awake>=3{passing.fetch_add(1,Ordering::Relaxed);}
        println!("G7_OPENING seed={seed} minute={} visible={} awake={awake}",game.minute,people.len());
    });
    assert!(passing.load(Ordering::Relaxed)>=9);
}
