//! 分片存档块的验收。旧 P1-G 八块布局的读写只留在测试里，用来证明换布局没有改动任何业务状态。
use super::{*,tests::{copy,world}};
use crate::save::assert_f0_state_and_behavior_equivalent as same;
use std::panic::{catch_unwind,AssertUnwindSafe};

block!{OldCoreView,OldCore{
    minute:i64,inputs:VecDeque<Value>,offset:usize,birth:Option<Table<String>>,seats:BTreeSet<String>,created:Value,
    abandoned:Sealed<BTreeSet<String>>,events:event_log::EventLog,halt:Option<Value>,stopped:bool,
}}
block!{GroundView,Ground{fields:regrowth::Fields,hearths:Table<(i64,i64)>}}
#[derive(Serialize)]
struct DealsView<'a>{obligations:obligation::BookView<'a>,offers:&'a Offers,offer_seq:u64}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Deals{obligations:obligation::StoredBook,offers:Offers,offer_seq:u64}

impl Game{
    fn everyone<'a>(&'a self,c:&'a County)->Roster<'a>{
        Roster{rows:self.actors.ids().map(|i|(i,&self.actors[i])).collect(),people:&self.actors,c,now:self.minute}
    }
    // 旧布局不看分片，因此同一局面不论怎样划分，写出的字节都相同。
    pub(crate) fn p1g_blocks(&self,c:&County)->Blocks{
        let Self{minute,inputs,offset,birth,seats,created,hearths,abandoned,offers,events,halt,stopped,..}=self;
        let mut out=Encoder::default();
        out.block("core",&OldCoreView{minute,inputs,offset,birth,seats,created,abandoned,events,halt,stopped}).unwrap();
        out.block("actors",&self.everyone(c)).unwrap();
        out.block("ledger",&self.ledger).unwrap();
        out.block("agreements_offers",&DealsView{obligations:self.obligations.stored(self.obligation_next()),offers,offer_seq:self.offer_seq()}).unwrap();
        out.block("fields_hearths",&GroundView{fields:&self.fields(),hearths}).unwrap();
        let mut blocks=out.seal();
        for name in ["encounter","mailbox"]{blocks.insert(name.into(),vec![]);}
        blocks
    }
    pub(crate) fn decode_p1g_for_equivalence(_:&County,blocks:&Blocks)->Option<Self>{
        if blocks.len()!=8||["encounter","mailbox"].iter().any(|name|blocks.get(*name).is_none_or(|b|!b.is_empty())){return None;}
        let dict=Decoder::dictionary(blocks)?;
        let from=Decoder::new(blocks,&dict);
        let OldCore{minute,inputs,offset,birth,seats,created,abandoned,events,halt,stopped}=from.block("core").ok()?;
        let Deals{obligations,offers,offer_seq}=from.block("agreements_offers").ok()?;
        let Ground{fields,hearths}=from.block("fields_hearths").ok()?;
        let rows=from.block::<Vec<Row>>("actors").ok()?.into_iter().map(|r|
            r.actor_key.names(&r.id).then_some((Person(r.person_slot as usize),r.id,r.actor))).collect::<Option<Vec<_>>>()?;
        Some(GameRow{minute,inputs,offset,birth,seats,created,abandoned,events,halt,stopped,obligations,offers,offer_seq,fields,hearths,
            actors:Population::from_indexed(rows),ledger:from.block("ledger").ok()?}.into())
    }
    // 全部业务状态的规范样子，看不出片号与片内先后。人物取写进存档的样子，近况何时清扫不算差别。
    pub(crate) fn f0_view(&self,c:&County)->Value{
        let mut view=json!(self);
        view["actors"]=json!(self.everyone(c));
        view
    }
}

fn settled(c:&County,g:Option<Game>)->Game{
    let mut g=g.unwrap();
    g.restore_indexes(c).unwrap();
    g.verify_invariants(c).unwrap();
    g
}
// 推进到各家点过火、市上有挂单，再由一人照常发一份约。
fn lively()->(County,Game){
    let (c,mut g)=world();
    for _ in 0..6{
        if !g.offers.is_empty()&&g.hearths.len()>1{break;}
        assert_eq!(g.step(&c,c.day/2)["result"],"ok");
    }
    let posted=c.residents.keys().any(|id|{
        if !g.actors[id].able(&c){return false;}
        let Some((point,goods))=g.commission_sources(&c,&g.perceive(&c,id)).into_iter().next() else{return false};
        let mut deal=Selection::default();
        deal.targets.extend([("source".into(),point),("want".into(),goods[0].clone())]);
        deal.numbers.extend([("qty".into(),2),("reward".into(),1),("minutes".into(),c.day),("duration".into(),c.day)]);
        g.mutate_obligation(&c,id,"obligation.post",&deal).is_ok()
    });
    assert!(posted&&!g.offers.is_empty()&&g.hearths.len()>1,"offers {} hearths {}",g.offers.len(),g.hearths.len());
    g.verify_invariants(&c).unwrap();
    (c,g)
}
// 解开各片，改过再原样写回。不改时与原档逐字节相同。
fn rewrite(c:&County,blocks:&Blocks,edit:impl FnOnce(&mut Vec<Sigma>))->Blocks{
    let dict=Decoder::dictionary(blocks).unwrap();
    let from=Decoder::new(blocks,&dict);
    let core:Core=from.block("core").unwrap();
    let mut parts:Vec<Sigma>=shards(c).map(|s|from.block(&sigma(s)).unwrap()).collect();
    edit(&mut parts);
    let mut out=Encoder::default();
    out.block("core",&core).unwrap();
    for (s,part) in shards(c).zip(&parts){out.block(sigma(s),part).unwrap();}
    let mut blocks=out.seal();
    for name in RESERVED{blocks.insert(name.into(),vec![]);}
    blocks
}

#[test]
fn old_p1g_decode_to_new_sigma_encode_redecode_state_equivalent(){
    let (c,g)=lively();
    let old=g.p1g_blocks(&c);
    assert_eq!(old.len(),8);
    let before=settled(&c,Game::decode_p1g_for_equivalence(&c,&old));
    let new=before.blocks(&c).unwrap();
    let after=settled(&c,Game::from_blocks(&c,&new));
    same(&before,&after,&c);
    assert!(after.p1g_blocks(&c)==old);
    // 两种布局互不相认。
    assert!(Game::from_blocks(&c,&old).is_none()&&Game::decode_p1g_for_equivalence(&c,&new).is_none());

    // 任何一类少一行都比得出来，报的正是那一项。
    let state=json!(after);
    let caught=|name:&str,a:&Game,b:&Game|{
        let why=catch_unwind(AssertUnwindSafe(||same(a,b,&c))).expect_err(name);
        assert!(why.downcast_ref::<String>().unwrap().contains(&format!("F0 {name}")),"{name}: {why:?}");
    };
    let owner=state["ledger"]["goods"].as_object().unwrap().iter().find(|(_,row)|!row.as_object().unwrap().is_empty()).unwrap().0;
    for (field,at) in [("ledger",format!("/ledger/goods/{owner}")),("ledger","/ledger/reserves".into()),("offers","/offers".into()),
        ("obligations","/obligations/live".into()),("hearths","/hearths".into()),("fields","/fields/plots".into()),("actors","/actors".into())]{
        let mut bad=state.clone();
        let rows=bad.pointer_mut(&at).unwrap().as_object_mut().unwrap();
        let key=rows.keys().next_back().unwrap().clone();
        rows.remove(&key);
        caught(field,&after,&serde_json::from_value(bad).unwrap());
    }
    let mut other=copy(&c,&after);
    same(&after,&other,&c);
    other.actors[Person(0)].settled-=1;
    caught("actors",&after,&other);
    let mut other=copy(&c,&after);
    other.metrics.decisions+=1;
    caught("decisions",&after,&other);
    let mut other=copy(&c,&after);
    other.metrics.event_count+=1;
    caught("event_count",&after,&other);
}

#[test]
fn sigma_blocks_roundtrip_and_a29_sweep_bitwise_identical(){
    let (c,mut g)=lively();
    let first=g.blocks(&c).unwrap();
    assert!(settled(&c,Game::from_blocks(&c,&first)).blocks(&c).unwrap()==first);
    assert!(rewrite(&c,&first,|_|())==first);
    // 开局前的空世界也写全各块。
    let empty=Game::new(&c).blocks(&c).unwrap();
    assert!(empty.keys().eq(first.keys()));
    assert!(settled(&c,Game::from_blocks(&c,&empty)).blocks(&c).unwrap()==empty);

    // 过期的见闻扫不扫，写出的都一样。行情、报价与见闻三类例外照旧放回。
    for days in [1,10,400]{
        let [mut late,mut swept]=[copy(&c,&g),copy(&c,&g)];
        for g in [&mut late,&mut swept]{g.minute+=days*c.day;}
        for i in swept.actors.ids(){
            let a=&mut swept.actors[i];
            a.expire_memories(&c.parameters,late.minute);
            let b=&late.actors[i];
            a.recall.markets=b.recall.markets.clone();
            a.recall.prices=b.recall.prices.clone();
            a.observations=b.observations.clone();
        }
        assert!(late.blocks(&c).unwrap()==swept.blocks(&c).unwrap(),"{days}");
    }

    // 人搬出又搬回，末行补位使片内行序变了，写出的仍逐字节相同。
    let row=|g:&Game,s:ShardId|{
        let mut rows:Vec<_>=g.actors.in_shard(s).into_iter().map(|(i,a)|(std::ptr::from_ref(a),i)).collect();
        rows.sort_unstable();
        rows.into_iter().map(|r|r.1).collect::<Vec<_>>()
    };
    let mut shuffled=0;
    for from in shards(&c).filter(|&s|g.actors.in_shard(s).len()>2).collect::<Vec<_>>(){
        let to=shards(&c).find(|&s|s!=from).unwrap();
        let old=row(&g,from);
        g.actors.move_actor_shard(old[0],from,to);
        g.actors.move_actor_shard(old[0],to,from);
        assert_ne!(row(&g,from),old);
        shuffled+=1;
    }
    assert!(shuffled>1);
    g.verify_invariants(&c).unwrap();
    assert!(g.blocks(&c).unwrap()==first);

    // 真的走动、交割与烧火之后，每半天都与读回的一份写得相同。
    for _ in 0..4{
        assert_eq!(g.step(&c,c.day/2)["result"],"ok");
        let now=g.blocks(&c).unwrap();
        assert!(settled(&c,Game::from_blocks(&c,&now)).blocks(&c).unwrap()==now);
    }
}

// 名下空空的账户也写进存档。人换了片，空行还停在旧片，写出的位置须与读回后相同。
#[test]
fn an_empty_account_is_saved_where_its_holder_stands(){
    let (c,g)=lively();
    let id=c.residents.keys().find(|id|g.ledger.held(id).next().is_none()).expect("empty-handed resident").clone();
    let mut state=json!(g);
    state["ledger"]["goods"][&id]=json!({});
    let mut g=settled(&c,Some(serde_json::from_value(state).unwrap()));
    let home=c.shard_map.at(g.actors[&id].location());
    let peer=g.actors.ids().find(|&i|!g.actors[i].outside()&&c.shard_map.at(g.actors[i].location())!=home).unwrap();
    let (site,pos)=(g.actors[peer].site().clone(),g.actors[peer].pos().clone());
    let to=c.shard_map.of(&site);
    g.land(&c,&id,site,pos,None);
    g.verify_invariants(&c).unwrap();
    let now=g.blocks(&c).unwrap();
    rewrite(&c,&now,|parts|for (s,part) in shards(&c).zip(parts){assert_eq!(part.goods.contains_key(&id),s==to);});
    assert!(settled(&c,Game::from_blocks(&c,&now)).blocks(&c).unwrap()==now);
}

// 摘要都能自洽的伪造档：同一份东西写进别的片，或两片各写一份。
#[test]
fn state_written_into_a_foreign_shard_is_refused(){
    let (c,g)=lively();
    let good=g.blocks(&c).unwrap();
    // 少一块、多一块、预留块有内容，解码时就拒，不靠读档入口再写一遍来发现。
    let refuse=|why:&str,edit:&dyn Fn(&mut Blocks)|{
        let mut bad=good.clone();
        edit(&mut bad);
        assert!(Game::from_blocks(&c,&bad).is_none(),"{why}");
    };
    for name in good.keys(){refuse(name,&|b|{b.remove(name);});}
    for name in [sigma(ShardId(c.shard_map.len() as u32)),"actors".into()]{refuse(&name,&|b|{b.insert(name.clone(),vec![]);});}
    for name in RESERVED{refuse(name,&|b|{b.insert(name.into(),vec![1]);});}
    // 灶火写在这家人住的那一片，不止一片有灶。
    let mut lit=0;
    rewrite(&c,&good,|parts|for (s,part) in shards(&c).zip(parts){
        lit+=usize::from(!part.hearths.is_empty());
        for house in part.hearths.keys(){
            assert!(g.actors.ids().any(|i|{
                let a=&g.actors[i];
                (a.origin_houses.contains(house)||g.actors.name(i)==house)&&a.home.as_ref().is_some_and(|home|c.shard_map.of(home)==s)
            }),"{house} {s:?}");
        }
    });
    assert!(lit>1);
    // 把一行从所在片搬到另一片，或在另一片再写一份。
    fn shift<T:Clone>(parts:&mut [Sigma],keep:bool,rows:impl Fn(&mut Sigma)->&mut Table<T>){
        let from=(0..parts.len()).find(|&k|!rows(&mut parts[k]).is_empty()).unwrap();
        let (key,row)=rows(&mut parts[from]).pop_first().unwrap();
        if keep{rows(&mut parts[from]).insert(key.clone(),row.clone());}
        let to=if from==0{1}else{0};
        rows(&mut parts[to]).insert(key,row);
    }
    // 取一批随身或落地的货。
    let lot=|parts:&mut [Sigma],placed:bool,keep:bool|{
        let (from,owner,key)=parts.iter().enumerate().find_map(|(k,p)|p.goods.iter().find_map(|(owner,row)|
            row.iter().find(|(_,l)|l.place.is_some()==placed).map(|(key,_)|(k,owner.clone(),key.clone())))).unwrap();
        let row=parts[from].goods.get_mut(&owner).unwrap();
        let l=if keep{row[&key].clone()}else{row.remove(&key).unwrap()};
        parts[if from==0{1}else{0}].goods.entry(owner).or_default().insert(key,l);
    };
    type Edit<'a>=Box<dyn FnOnce(&mut Vec<Sigma>)+'a>;
    let refused:Vec<(&str,Edit)>=vec![
        ("actor",Box::new(|p|{let k=p.iter().position(|p|!p.actors.is_empty()).unwrap();let r=p[k].actors.pop().unwrap();p[usize::from(k==0)].actors.push(r);})),
        ("placed lot",Box::new(|p|lot(p,true,false))),("lot twice",Box::new(|p|lot(p,false,true))),
        ("offer",Box::new(|p|shift(p,false,|p|&mut p.offers))),("agreement",Box::new(|p|shift(p,false,|p|&mut p.agreements))),
        ("field",Box::new(|p|shift(p,false,|p|&mut p.fields))),("hearth twice",Box::new(|p|shift(p,true,|p|&mut p.hearths))),
    ];
    for (why,edit) in refused{assert!(Game::from_blocks(&c,&rewrite(&c,&good,edit)).is_none(),"{why}");}
    // 跟人走的几样没写地点，读回后重新写出对不上原字节，读档入口据此拒绝。
    let moved:Vec<(&str,Edit)>=vec![("carried lot",Box::new(|p|lot(p,false,false))),("hearth",Box::new(|p|shift(p,false,|p|&mut p.hearths)))];
    for (why,edit) in moved{
        let bad=rewrite(&c,&good,edit);
        assert!(bad!=good);
        let mut read=Game::from_blocks(&c,&bad).unwrap();
        read.restore_indexes(&c).unwrap();
        assert!(read.blocks(&c).unwrap()!=bad,"{why}");
    }
}
