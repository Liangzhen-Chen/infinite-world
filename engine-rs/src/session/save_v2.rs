//! 存档 v2 的验收：往返、过期无关、断电与损坏回退、体积上限、身份核验。各处测试共用的槽目录读法也在这里。
use super::*;
use std::{collections::{BTreeMap,BTreeSet},path::Path};

impl Session{
    // 按清单从槽目录拼回整包，写法与导出相同。
    pub(super) fn stored(&self,slot:i64,name:&str)->Option<String>{
        Slot::new(&self.root,&self.layout,slot,self.limit).read(name).ok().map(|p|save::to_base64(&p.bytes()))
    }
    pub(super) fn files(&self,slot:i64)->BTreeMap<PathBuf,Vec<u8>>{
        let dir=self.root.join(format!("slot-{slot}"));
        [dir.clone(),dir.join("blocks")].iter().flat_map(|d|fs::read_dir(d).unwrap()).map(|e|e.unwrap().path())
            .filter(|p|p.is_file()).map(|p|(p.clone(),fs::read(p).unwrap())).collect()
    }
    // 外部只改清单时刻，块与摘要仍旧配对。
    pub(super) fn redate(&self,slot:i64,minute:i64){
        let path=self.root.join(format!("slot-{slot}/manifest.json"));
        let mut m:ManifestV2=serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_ne!(m.clock_minute,minute);
        m.clock_minute=minute;
        fs::write(path,serde_json::to_vec(&m).unwrap()).unwrap();
    }
    // 写出现场给网页脚本，摆法与真实存档目录相同。
    pub(super) fn stage(&self,game:&Game,slot:i64,tag:&str){
        let root=Path::new("target").join(format!("craft-{tag}"));
        Slot::new(&root,&self.layout,slot,self.limit).write(&self.pack(game,slot).unwrap(),None).unwrap();
    }
}

fn open(tag:&str)->Session{
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("county-v2-{tag}-{}",std::process::id()))).unwrap();
    s.configure(&json!({"seats":[s.data.residents.keys().next().unwrap()]})).unwrap();
    s
}
fn act(s:&mut Session,op:&str)->Value{
    s.dispatch("act",json!({"route":"menu","body":{"payload":"act","save":op,"saveSlot":0}})).unwrap()
}
fn import(s:&mut Session,bytes:&str)->Value{
    s.dispatch("act",json!({"route":"save_import","body":{"slot":0,"bytes":bytes}})).unwrap()
}

#[test]
fn import_switches_only_for_recovery_and_preserves_the_last_good_slot(){
    let mut s=open("import-switch");
    let original=s.encode(&s.game,0).unwrap();
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
    let later=s.encode(&s.game,0).unwrap();
    assert!(original!=later);
    let saved=import(&mut s,&original);
    assert_eq!(saved["result"],"ok");
    assert_eq!(saved["facts"],json!({"written":true,"switched":false,"backupAvailable":false}));
    assert!(s.encode(&s.game,0).unwrap()==later);
    assert!(s.stored(0,&s.layout.manifest).unwrap()==original);

    let request=|bytes:&str|json!({"route":"save_import","body":{"slot":0,"bytes":bytes}});
    let files=s.files(0);
    let mut bad=s.pack(&s.game,0).unwrap();
    bad.manifest.seed^=1;
    let wrong=save::to_base64(&bad.bytes());
    let mut inconsistent=s.restore(&later).unwrap();
    inconsistent.corrupt_quantity();
    let broken=s.encode(&inconsistent,0).unwrap();
    for (text,code) in [(&wrong,MISMATCH),(&broken,CORRUPT)]{
        assert_eq!(s.dispatch("recoverImport",request(text)).unwrap()["code"],code);
        assert!(s.files(0)==files);
        assert!(s.encode(&s.game,0).unwrap()==later);
    }
    let non_import=json!({"route":"menu","body":{"payload":"act","save":"save","saveSlot":0}});
    assert!(matches!(s.dispatch("recoverImport",non_import),Err((-32602,_))));
    assert!(s.files(0)==files);

    // 重建进程只有一个导入请求。接管后活动局面与主档逐字节一致。
    assert_eq!(act(&mut s,"load")["result"],"ok");
    let recovered=s.dispatch("recoverImport",request(&later)).unwrap();
    assert_eq!(recovered["result"],"ok");
    assert_eq!(recovered["facts"],json!({"written":true,"switched":true,"backupAvailable":true}));
    assert!(s.encode(&s.game,0).unwrap()==later);
    assert!(s.stored(0,&s.layout.manifest).unwrap()==later);
    assert!(s.stored(0,&s.layout.prev_manifest).unwrap()==original);

    s.game.panicked=true;
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["code"],FAULT);
    let files=s.files(0);
    assert_eq!(import(&mut s,&broken)["code"],CORRUPT);
    assert!(s.fault.is_some() && s.files(0)==files);
    let restored=import(&mut s,&original);
    assert_eq!(restored["facts"],recovered["facts"]);
    assert!(s.fault.is_none() && s.encode(&s.game,0).unwrap()==original);
    assert!(s.stored(0,&s.layout.prev_manifest).unwrap()==later);
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
}

#[test]
fn recovery_checks_playability_and_the_reply_before_rotating_either_manifest(){
    let mut s=open("import-preflight");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let original=s.encode(&s.game,0).unwrap();
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let files=s.files(0);
    // 真实调度中断产生的快照可以解码，但带停机记录，dispatch 无法接管。
    let mut candidate=s.restore(&original).unwrap();
    let id=s.data.residents.keys().find(|id|!s.controls.contains(*id)).unwrap().clone();
    let site=candidate.actors()[&id].site().clone();
    candidate.wake(&id,candidate.minute+1);
    let place=s.data.places.remove(&site).unwrap();
    candidate.step(&s.data,1);
    s.data.places.insert(site,place);
    assert!(candidate.halt.is_some());
    let halted=s.encode(&candidate,0).unwrap();
    assert!(s.restore(&halted).unwrap().halt.is_some());
    let request=|bytes:&str|json!({"route":"save_import","body":{"slot":0,"bytes":bytes}});
    assert_eq!(s.dispatch("recoverImport",request(&halted)).unwrap()["code"],CORRUPT);
    assert!(s.fault.is_none() && s.files(0)==files);
    s.d.wire["schemas"]["reply-result-v1"]["fields"]["facts"]=json!({"type":"integer"});
    assert_eq!(s.dispatch("recoverImport",request(&original)).unwrap()["code"],FAULT);
    assert!(s.fault.is_some() && s.files(0)==files);
    assert_eq!(act(&mut s,"load")["result"],"ok");
}

// 每次拒读都核当前未保存的世界、槽文件和后续继续能力。
fn assert_import_preserves_live(s:&mut Session,bytes:&str){
    let before=s.encode(&s.game,0).unwrap();
    let seq=s.game.seq();
    let old=s.stored(0,"manifest.json");
    let result=import(s,bytes);
    assert_eq!(result["result"],"rejected","{result}");
    assert_eq!(result["code"],CORRUPT,"{result}");
    assert!(s.fault.is_none());
    assert_eq!(s.game.seq(),seq);
    assert_eq!(s.encode(&s.game,0).unwrap(),before);
    assert_eq!(s.stored(0,"manifest.json"),old);
    assert_eq!(act(s,"save")["result"],"ok");
    assert_eq!(s.stored(0,"manifest.json").unwrap(),before);
    assert_eq!(s.game.seq(),seq);
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
}

#[test]
fn cold_sleep_death_clears_dispatch_and_survives_slot_roundtrip(){
    use crate::{body::{afflict::{afflict,AfflictOutcome,StatusDelta},UNIT},environment::fixed,game::Action};
    let sample=crate::samples::order();
    let resident=sample["seller"].as_str().unwrap();
    let peer=sample["buyer"].as_str().unwrap();

    for (tag,controlled,interrupted,beats,ordinary_death) in [
        ("wake",false,false,None,false),
        ("interrupt",true,true,None,false),
        ("beat",true,false,Some(0),true),
        ("after-beat",true,false,Some(1),false),
    ]{
        let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
        let root=std::env::temp_dir().join(format!("county-cold-{tag}-{}",std::process::id()));
        let mut s=Session::open(day,root).unwrap();
        let sleeper=if interrupted{
            // 玩家原生开局带重塑条件，同一套睡眠中断也要保住这条存读路径。
            let row=&s.d.initial.opening[0];
            let place=row["slots"]["place"][0].as_str().unwrap();
            let lodge=row["slots"]["lodge"].as_array().unwrap().iter().position(|v|*v==s.data.homes[place][0]).unwrap();
            let birth=json!({"payload":"act","act":row["act"],"slots":{"place":0,"lodge":lodge,"species":0,"origin":0}});
            let reply=s.dispatch("act",json!({"route":"menu","body":birth})).unwrap();
            assert_eq!(reply["result"],"ok","{reply}");
            s.data.avatar.clone()
        }else{
            let seats=if controlled{vec![peer,resident]}else{vec![peer]};
            s.configure(&json!({"seats":seats})).unwrap();
            resident.to_owned()
        };
        let sleeper=sleeper.as_str();
        let c=&s.data;
        let start=s.game.minute;
        let tick=c.parameters.tick;
        let span=beats.map_or_else(||if (start+1)%tick==0{2}else{1},|after|tick-start%tick+after);
        let end=start+span;
        let a=&s.game.actors()[sleeper];
        let town=c.climate_site(a.site()).unwrap();
        let (site,landing)=c.places.iter().filter(|(site,p)|*site!=a.site()&&p.structure.is_none()&&p.town.as_deref()==Some(town))
            .find_map(|(site,_)|c.walk(a.site(),a.pos(),site,start,a.body.speed).ok().map(|(_,landing)|(site.clone(),landing))).unwrap();
        let h=&c.usage.home;
        let ambient=fixed(&c.season(town,start/c.day).unwrap().1["warmth"],UNIT);
        let lack=h.comfort-ambient;
        assert!(lack>0);
        let mut warm=a.body.clone();
        let energy=warm.needs.iter().position(|n|n.id==h.energy_need).unwrap();
        let reserve=warm.needs.iter().position(|n|Some(&n.id)==warm.needs[energy].overflow.as_ref()).unwrap();
        let lethal=warm.needs[reserve].lethal.unwrap();
        let (rate,energy_capacity,reserve_capacity)=(warm.needs[energy].asleep,warm.needs[energy].reserve,warm.needs[reserve].reserve);
        warm.needs[energy].severity=UNIT;
        warm.needs[reserve].severity=0;
        warm.settle(span,c.day,true);
        let normal=warm.needs[reserve].severity;
        // 即使穿衣，真实天气下的额外耗能也大过对照里剩余的一半冷耗。
        let exposure=i128::from(rate)*i128::from(span)*i128::from(h.cold_fraction)*i128::from(lack)*i128::from(UNIT-h.clothing)
            /(i128::from(c.day)*i128::from(h.comfort)*i128::from(UNIT).pow(2));
        let extra=i64::try_from(exposure*i128::from(energy_capacity)/i128::from(reserve_capacity)).unwrap();
        assert!(normal>0&&extra>4);
        let gap=normal+if ordinary_death{0}else{extra/2};
        assert!(gap<lethal);
        let i=s.game.actors().id(sleeper);
        let deltas=[StatusDelta::Need{index:energy,by:UNIT-a.body.needs[energy].severity},
            StatusDelta::Need{index:reserve,by:lethal-gap-a.body.needs[reserve].severity}];
        s.game.land(c,sleeper,site,landing,None);
        assert_eq!(afflict(c,&mut s.game,i,start,&deltas,false),Ok(AfflictOutcome::Settled));
        s.game.begin(c,peer,Action::Wait,end).unwrap();
        s.game.begin(c,sleeper,Action::Sleep,end+i64::from(interrupted)).unwrap();
        assert_eq!(s.game.actors()[i].body_at(c,end).fatal(),ordinary_death);
        let step=s.dispatch("step",json!({"minutes":span})).unwrap();
        assert_eq!(step["result"],"ok","{tag}: {step}");
        assert_eq!(s.game.minute,end);
        if interrupted{
            assert!(s.game.actors()[i].activity().is_some());
            let facts=s.game.release(&s.data,sleeper,None,&mut None).unwrap().unwrap();
            assert_eq!(facts["reason"],s.data.death);
            s.game.post_mail(&s.data);
        }
        let a=&s.game.actors()[i];
        assert!(a.lost&&a.body.fatal()&&a.activity().is_none()&&a.alarm_time().is_none(),"{tag}");
        assert_eq!(a.reshape.is_some(),interrupted,"{tag}");
        assert!(!s.game.agenda().any(|(_,batch)|batch.contains(&i)),"{tag}");
        assert!(s.game.ownerless(&format!("{sleeper}@{end}")));
        assert!(s.game.begin(&s.data,sleeper,Action::Wait,end+1).is_err());
        s.game.decide(&s.data,sleeper).unwrap();
        s.game.verify_invariants(&s.data).unwrap();

        let saved=act(&mut s,"save");
        assert_eq!(saved["result"],"ok","{tag}: {saved}");
        let bytes=s.stored(0,&s.layout.manifest).unwrap();
        assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
        let loaded=act(&mut s,"load");
        assert_eq!(loaded["result"],"ok","{tag}: {loaded}");
        assert_eq!(s.game.minute,end);
        assert!(s.game.actors()[i].lost&&s.game.actors()[i].activity().is_none()&&s.game.actors()[i].alarm_time().is_none());
        assert_eq!(s.game.actors()[i].reshape.is_some(),interrupted);
        assert_eq!(s.encode(&s.game,0).unwrap(),bytes);
    }
}

#[test]
fn import_safety_checks_raw_statuses_before_rebuilding(){
    use crate::body::{afflict::{afflict,StatusDelta},UNIT};
    let mut s=open("import-status");
    let id=s.game.actors().ids().find(|&i|!s.game.actors()[i].lost&&!s.game.actors()[i].outside()).unwrap();
    let def=s.data.statuses.defs.iter().find(|(_,d)|d.on_part).unwrap().0.clone();
    let _outcome=afflict(&s.data,&mut s.game,id,s.data.at,&[StatusDelta::Open{def:serde_json::from_value(json!(def)).unwrap(),
        part:Some(serde_json::from_value(json!(0)).unwrap()),severity:UNIT/100,
        cause:serde_json::from_value(json!("import-regression")).unwrap()}],false).unwrap();
    let name=s.game.actors().name(id).to_owned();
    let state=json!(s.game);
    let good=s.encode(&s.game,0).unwrap();
    s.restore(&good).unwrap();
    for (field,bad) in [("def",json!("unknown-status")),("part",json!(u16::MAX)),("stage",json!(u8::MAX)),
        ("severity",json!(-1)),("rate",json!(i64::MIN)),("rate",json!(i64::MAX))]{
        let mut changed=state.clone();
        changed["actors"][&name]["body"]["statuses"][0][field]=bad;
        let mut candidate=s.restore(&good).unwrap();
        *candidate.patient(id)=serde_json::from_value(changed["actors"][&name].clone()).unwrap();
        let text=s.encode(&candidate,0).unwrap();
        assert_import_preserves_live(&mut s,&text);
    }
    // 地点编号在分片重建前也须拒绝。
    let mut changed=state;
    changed["actors"][&name]["location"]=json!(usize::MAX);
    let mut candidate=s.restore(&good).unwrap();
    *candidate.patient(id)=serde_json::from_value(changed["actors"][&name].clone()).unwrap();
    let text=s.encode(&candidate,0).unwrap();
    assert_import_preserves_live(&mut s,&text);
}

#[test]
fn import_safety_contains_unexpected_candidate_validation_panics(){
    let mut s=open("import-panic");
    let before=s.encode(&s.game,0).unwrap();
    let seq=s.game.seq();
    // 人为令候选核验中的时间除法出错，证明 catch 位于候选边界。
    let day=s.data.day;
    s.data.day=0;
    let result=import(&mut s,&before);
    s.data.day=day;
    assert_eq!(result["code"],CORRUPT);
    assert!(s.fault.is_none());
    assert_eq!(s.game.seq(),seq);
    assert_eq!(s.encode(&s.game,0).unwrap(),before);
    assert_eq!(act(&mut s,"save")["result"],"ok");
    assert_eq!(s.dispatch("step",json!({"minutes":1})).unwrap()["result"],"ok");
}

#[test]
fn import_safety_rejects_tiny_core_with_oversized_input_run(){
    let mut s=open("import-run");
    let package=s.pack(&s.game,0).unwrap();
    let mut raw=package.raw(&CODECS).unwrap();
    let dict=save::Decoder::dictionary(&raw).unwrap();
    let input=dict.iter().position(|s|s=="inputs").unwrap();
    fn uint(out:&mut Vec<u8>,mut n:u64){while n>=128{out.push(n as u8|128);n>>=7;}out.push(n as u8);}
    for count in [s.data.day as u64+2,1<<27]{
        // 独立写出规范 STRUCT -> inputs SEQ -> NULL 连续段。长度和重复段相符。
        let mut core=vec![1,10,1,1];
        uint(&mut core,input as u64);
        core.extend([1,8,1,0]);
        let mut length=vec![];uint(&mut length,count*2);
        uint(&mut core,length.len() as u64);core.extend(length);
        core.extend([1,1]);uint(&mut core,count);
        assert!(core.len()<32);
        raw.insert("core".into(),core);
        let malformed=Package::seal(package.manifest.clone(),&raw,&IdentityCodec);
        let text=save::to_base64(&malformed.bytes());
        assert_import_preserves_live(&mut s,&text);
    }
}
#[test]
fn encoding_is_idempotent_and_lists_every_block(){
    let mut s=open("round");
    for _ in 0..3{
        let bytes=s.encode(&s.game,0).unwrap();
        let back=s.restore(&bytes).unwrap();
        assert!(s.encode(&back,0).unwrap()==bytes);
        let m=s.pack(&s.game,0).unwrap().manifest;
        let parts=(0..s.data.shard_map.len()).map(|k|format!("sigma_{k}"));
        assert_eq!(m.blocks.keys().cloned().collect::<BTreeSet<_>>(),
            ["core","dict","encounter","mailbox","writings"].map(String::from).into_iter().chain(parts).collect());
        // 换槽只改清单，整档摘要认的是世界状态。
        let other=s.pack(&s.game,1).unwrap().manifest;
        assert_eq!((&m.save_digest,&m.merkle_root),(&other.save_digest,&other.merkle_root));
        assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
        assert_ne!(s.pack(&s.game,0).unwrap().manifest.save_digest,m.save_digest);
    }
}

#[test]
fn damaged_primary_falls_back_and_orphans_are_swept(){
    let mut s=open("fault");
    // 天亮后各人都在动，两次存档之间才有多块变化。
    assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
    let gap=s.data.day/2;
    let mut saved=vec![];
    for _ in 0..3{
        assert_eq!(act(&mut s,"save")["result"],"ok");
        saved.push((s.game.minute,s.encode(&s.game,0).unwrap()));
        assert_eq!(s.game.step(&s.data,gap)["result"],"ok");
    }
    let (minute,old)=saved[1].clone();
    let refs=|name:&str|{
        let m:ManifestV2=serde_json::from_slice(&fs::read(s.root.join("slot-0").join(name)).unwrap()).unwrap();
        m.blocks.into_values().map(|b|format!("{}.bin",b.raw_sha256)).collect::<BTreeSet<_>>()
    };
    let (new,prev)=(refs("manifest.json"),refs("manifest.prev.json"));
    let blocks=s.root.join("slot-0/blocks");
    let have=fs::read_dir(&blocks).unwrap().map(|e|e.unwrap().file_name().into_string().unwrap()).collect::<BTreeSet<_>>();
    // 只留两份清单引用的块，第一次存档独有的已清掉，上一份的一块不少。
    assert_eq!(have,&new|&prev);
    assert!(!(&prev-&new).is_empty());
    assert!(s.stored(0,"manifest.prev.json").unwrap()==old);

    let manifest=s.root.join("slot-0/manifest.json");
    let whole=fs::read(&manifest).unwrap();
    let mut cases:Vec<(PathBuf,Option<Vec<u8>>)>=vec![(manifest.clone(),Some(whole[..whole.len()/2].to_vec())),(manifest,Some(vec![]))];
    for name in &new-&prev{
        let path=blocks.join(name);
        let mut bytes=fs::read(&path).unwrap();
        let at=bytes.len()/2;
        bytes[at]^=1;
        cases.push((path.clone(),Some(bytes)));
        cases.push((path.clone(),Some(fs::read(&path).unwrap()[1..].to_vec())));
        cases.push((path,None));
    }
    assert!(cases.len()>=8);
    for (path,bytes) in cases{
        let good=fs::read(&path).unwrap();
        match bytes{Some(b)=>fs::write(&path,b).unwrap(),None=>fs::remove_file(&path).unwrap()}
        let loaded=act(&mut s,"load");
        assert_eq!(loaded["result"],"ok","{path:?} {loaded}");
        assert_eq!(loaded["save"]["previous"],true,"{path:?}");
        assert_eq!(loaded["save"]["rollbackMinutes"],gap);
        assert_eq!(s.game.minute,minute);
        assert!(s.encode(&s.game,0).unwrap()==old);
        // 导出不拿上一份顶替。
        assert_eq!(s.dispatch("act",json!({"route":"save_export","body":{"slot":0}})).unwrap()["code"],CORRUPT);
        fs::write(&path,good).unwrap();
    }
    let loaded=act(&mut s,"load");
    assert!(loaded["save"].get("previous").is_none(),"{loaded}");
    assert!(s.encode(&s.game,0).unwrap()==saved[2].1);
    // 主档损坏后再存，上一份仍留住，坏块被重写。
    let broken=blocks.join((&new-&prev).pop_first().unwrap());
    fs::write(&broken,b"partial").unwrap();
    s.verified.clear();
    assert_eq!(act(&mut s,"save")["result"],"ok");
    assert!(s.stored(0,"manifest.prev.json").unwrap()==old);
    assert!(act(&mut s,"load")["save"].get("previous").is_none());
}

#[test]
fn oversize_and_foreign_packages_are_refused(){
    let mut s=open("refuse");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let files=s.files(0);
    let package=s.pack(&s.game,0).unwrap();
    let good=save::to_base64(&package.bytes());

    let long="A".repeat(s.limit as usize+4);
    assert_eq!(import(&mut s,&long)["code"],SIZE);
    // 裸字节没到上限，套上 base64 才超。
    let limit=s.limit;
    s.limit=package.bytes().len() as u64*6/5;
    assert_eq!(act(&mut s,"save")["code"],SIZE);
    assert_eq!(import(&mut s,&good)["code"],SIZE);
    s.limit=limit;

    let v1=json!({"format":"if-save-v1","manifest":{"slot":0,"clockMinute":s.game.minute},"shards":{"state":json!(s.game).to_string()}}).to_string();
    let mut magic=package.bytes();
    magic[3]=b'1';
    let mut tail=package.bytes();
    tail.push(0);
    let short=package.bytes();
    for bytes in [v1.clone(),save::to_base64(v1.as_bytes()),save::to_base64(&magic),save::to_base64(&tail),
        save::to_base64(&short[..short.len()-1]),String::new(),format!("{good}\n"),good.replace(['+','/'],"-")]{
        assert_eq!(import(&mut s,&bytes)["code"],CORRUPT);
    }

    // 重新组包，摘要全部自洽，只有登记的身份不同。
    let raw=s.game.blocks(&s.data).unwrap();
    let seal=|edit:&dyn Fn(&mut ManifestV2),raw:&save::Blocks|{
        let mut m=s.pack(&s.game,0).unwrap().manifest;
        edit(&mut m);
        save::to_base64(&Package::seal(m,raw,&IdentityCodec).bytes())
    };
    assert!(seal(&|_|(),&raw)==good);
    let mut cases:Vec<(&str,String,&str)>=vec![
        ("format",seal(&|m|m.format="if-save-v1".into(),&raw),CORRUPT),
        ("engine",seal(&|m|m.engine_version="0".into(),&raw),MISMATCH),
        ("rules",seal(&|m|m.engine_rules_digest=digest("other"),&raw),MISMATCH),
        ("world",seal(&|m|m.data_packs_digest=digest("other"),&raw),MISMATCH),
        ("day0",seal(&|m|m.day0=digest("other"),&raw),MISMATCH),
        ("seed",seal(&|m|m.seed+=1,&raw),MISMATCH),
        ("slot",seal(&|m|m.slot=-1,&raw),SLOT),
        ("clock",seal(&|m|m.clock_minute+=1,&raw),CORRUPT),
    ];
    for name in raw.keys(){
        let mut short=raw.clone();
        short.remove(name);
        cases.push((name,seal(&|_|(),&short),CORRUPT));
    }
    for (name,bytes) in [("encounter",vec![1]),("mailbox",vec![1]),("writings",vec![1]),("sigma_999",vec![])]{
        let mut more=raw.clone();
        more.insert(name.into(),bytes);
        cases.push((name,seal(&|_|(),&more),CORRUPT));
    }
    // 只改一项摘要，块内容不动。
    for edit in [(|m:&mut ManifestV2|m.merkle_root=digest("other")) as fn(&mut ManifestV2),|m|m.save_digest=digest("other"),
        |m|m.blocks.values_mut().next().unwrap().raw_sha256=digest("other"),|m|m.blocks.values_mut().next().unwrap().raw_len+=1,
        |m|m.blocks.values_mut().next().unwrap().codec="zip".into()]{
        let mut p=s.pack(&s.game,0).unwrap();
        edit(&mut p.manifest);
        cases.push(("digest",save::to_base64(&p.bytes()),CORRUPT));
    }
    for (why,bytes,code) in cases{assert_eq!(import(&mut s,&bytes)["code"],code,"{why}");}
    assert!(s.files(0)==files,"a refused import touched the slot");
    assert_eq!(import(&mut s,&good)["result"],"ok");
}

// 摘要由攻击者自行配好时，解码也只能拒绝或给出合法局面，不许崩。
#[test]
fn rewritten_blocks_never_panic_the_decoder(){
    let s=open("bits");
    let raw=s.game.blocks(&s.data).unwrap();
    let (mut refused,mut total)=(0,0);
    let parts:Vec<_>=(0..s.data.shard_map.len()).map(|k|format!("sigma_{k}")).collect();
    for name in ["dict","core"].into_iter().chain(parts.iter().map(String::as_str)){
        let len=raw[name].len();
        for k in 0..24{
            let mut bad=raw.clone();
            let at=len*k/24;
            bad.get_mut(name).unwrap()[at]^=0x81;
            if k%6==5{bad.get_mut(name).unwrap().truncate(at);}
            refused+=usize::from(Game::from_blocks(&s.data,&bad).is_none());
            total+=1;
        }
    }
    // 块数随分片变多，拒绝的比例也不得低于原来的一半。
    assert!(refused>=72&&refused*2>=total,"{refused}/{total}");
}

// 摘要不改、只动块字节的一律拒绝。换了规范编码的旧档凭清单即拒，不去解块。
#[test]
fn writings_block_registered_and_merkle_covers_all_sigma_blocks(){
    let mut s=open("writings");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let raw=s.game.blocks(&s.data).unwrap();
    assert!(raw["writings"].is_empty());
    let names:Vec<_>=(0..s.data.shard_map.len()).map(|k|format!("sigma_{k}")).chain(["writings".into()]).collect();
    for name in &names{
        let mut p=s.pack(&s.game,0).unwrap();
        assert!(p.raw(&CODECS).is_some());
        // 不动清单。空块只能添字节，其余改中间一位。
        let bytes=p.blocks.get_mut(name).unwrap();
        let mid=bytes.len()/2;
        if let Some(b)=bytes.get_mut(mid){*b^=1;}else{bytes.push(1);}
        assert!(p.raw(&CODECS).is_none(),"{name}");
        // 连块摘要一起改过，仍过不了根摘要与整档摘要。
        let row=p.manifest.blocks.get_mut(name).unwrap();
        (row.raw_sha256,row.raw_len,row.enc_len)=(digest(&p.blocks[name]),p.blocks[name].len() as u64,p.blocks[name].len() as u64);
        assert!(p.raw(&CODECS).is_none(),"{name}");
        assert_eq!(import(&mut s,&save::to_base64(&p.bytes()))["code"],CORRUPT,"{name}");
        let merkle=digest(p.manifest.blocks.values().map(|b|b.raw_sha256.as_str()).collect::<String>());
        assert_ne!(std::mem::replace(&mut p.manifest.merkle_root,merkle),p.manifest.merkle_root);
        assert!(p.raw(&CODECS).is_none(),"{name}");
    }
    let mut old=s.pack(&s.game,0).unwrap().manifest;
    old.engine_rules_digest=digest(format!("{}/canonical-1",env!("CARGO_PKG_VERSION")));
    let old=Package::seal(old,&s.game.p1g_blocks(&s.data),&IdentityCodec);
    assert_eq!(import(&mut s,&save::to_base64(&old.bytes()))["code"],MISMATCH);
}

#[test]
fn inspection_runs_the_loading_checks_and_writes_nothing(){
    let mut s=open("inspect");
    assert_eq!(act(&mut s,"save")["result"],"ok");
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    // 查档的进程没有登记席位。
    let reader=Session::open(day,PathBuf::new()).unwrap();
    let read=|path:&Path|{
        let mut out=vec![];
        reader.inspect(path,&mut out).map(|_|String::from_utf8(out).unwrap()).map_err(|e|e.to_string())
    };
    let dir=s.root.join("slot-0");
    let files=s.files(0);
    let text=read(&dir).unwrap();
    let lines=text.lines().collect::<Vec<_>>();
    assert_eq!(lines.len(),2);
    assert_eq!(lines[0].as_bytes(),fs::read(dir.join("manifest.json")).unwrap());
    assert_eq!(lines[1],serde_json::to_string(&s.restore(&s.encode(&s.game,0).unwrap()).unwrap()).unwrap());
    let single=s.root.join("export.ind");
    fs::write(&single,s.pack(&s.game,0).unwrap().bytes()).unwrap();
    assert_eq!(read(&single).unwrap(),text);
    assert!(s.files(0)==files);
    s.redate(0,s.game.minute+1);
    assert_eq!(read(&dir).unwrap_err(),CORRUPT);
    let mut wrong=s.restore(&s.encode(&s.game,0).unwrap()).unwrap();
    wrong.corrupt_quantity();
    fs::write(&single,s.pack(&wrong,0).unwrap().bytes()).unwrap();
    assert_eq!(read(&single).unwrap_err(),CORRUPT);
}

// 近况过期后还没清扫就存档，与读回后再存是同一份档。家里有谁、每天吃多少不因存读而丢。
#[test]
fn relatives_outlive_their_news_across_saving(){
    let mut s=open("kin");
    let lapsed=|s:&Session|s.game.actors().ids().flat_map(|i|s.game.actors()[i].recall.kin.iter()
        .filter(|k|!k.seen.fresh(&s.data.parameters,s.game.minute)).map(move |k|(i,k.clone()))).collect::<Vec<_>>();
    let end=s.game.minute+40*s.data.day;
    let mut gone=vec![];
    while gone.is_empty(){
        assert!(s.game.minute<end,"nobody stayed away long enough");
        assert_eq!(s.game.step(&s.data,60)["result"],"ok");
        gone=lapsed(&s);
    }
    let before=s.pack(&s.game,0).unwrap();
    let mut back=s.restore(&save::to_base64(&before.bytes())).unwrap();
    for (i,old) in &gone{
        let r=&back.actors()[*i].recall;
        assert!(r.kin.iter().all(|k|k.id!=old.id));
        let kept=r.relatives.rows().iter().find(|k|k.id==old.id).unwrap();
        assert_eq!(kept.species,old.species);
        let rates=|k:&crate::memory::Kin|k.courses.iter().map(|r|(r.awake,r.reserve)).collect::<Vec<_>>();
        assert_eq!(rates(kept),rates(old));
        assert!(rates(kept).iter().any(|&(awake,_)|awake>0));
    }
    let homes=|g:&Game|s.data.residents.keys().map(|id|json!(g.household(&s.data,id))).collect::<Vec<_>>();
    assert!(homes(&s.game)==homes(&back));
    let after=s.pack(&back,0).unwrap();
    assert_eq!(after.manifest.save_digest,before.manifest.save_digest);
    assert!(after.bytes()==before.bytes());
    // 清扫照常发生，续玩与不存不读的一局逐字节相同。
    for _ in 0..2{
        assert_eq!(back.step(&s.data,s.data.day)["result"],"ok");
        assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
        assert!(s.encode(&back,0).unwrap()==s.encode(&s.game,0).unwrap());
    }
}

#[test]
fn malformed_faded_relatives_are_refused(){
    let mut s=open("faded");
    assert_eq!(s.game.step(&s.data,s.data.day)["result"],"ok");
    let who=s.game.actors().ids().find(|&i|s.game.actors()[i].recall.kin.len()>=3).unwrap();
    let id=s.game.actors().name(who);
    let mut state=json!(s.game);
    // 前两位的近况淡去，只剩长期事实；第三位仍有近况。
    let recall=&mut state["actors"][id]["recall"];
    let news=recall["kin"].as_array().unwrap().clone();
    recall["kin"]=json!(news[2..]);
    recall["relatives"]=news[..2].iter().map(|k|json!({"id":k["id"],"species":k["species"],"direct":false,"medium":false,
        "seen":{"minute":0,"repeats":0},"carried":[],"bids":[],"asks":[],"stall":[],"wants":[],
        "courses":k["courses"].as_array().unwrap().iter().map(|r|json!({"severity":0,"felt":false,"awake":r["awake"],"reserve":r["reserve"]})).collect::<Vec<_>>()})).collect();
    let load=|edit:&dyn Fn(&mut Vec<Value>)|{
        let mut v=state.clone();
        edit(v["actors"][id]["recall"]["relatives"].as_array_mut().unwrap());
        s.checked_state(serde_json::from_value(v).unwrap()).map(|_|())
    };
    assert_eq!(load(&|_|()),Ok(()));
    let need=news[0]["courses"].as_array().unwrap().iter().position(|r|r["reserve"].as_i64().unwrap()>0).unwrap();
    let people=s.game.names().len();
    let cases:Vec<(&str,Box<dyn Fn(&mut Vec<Value>)>)>=vec![
        ("order",Box::new(|r|r.swap(0,1))),
        ("twice",Box::new(|r|r[1]=r[0].clone())),
        ("also in kin",Box::new(|r|r.push({let mut k=r[1].clone();k["id"]=news[2]["id"].clone();k}))),
        ("self",Box::new(|r|{r.truncate(1);r[0]["id"]=json!(who.0);})),
        ("nobody",Box::new(|r|r[1]["id"]=json!(people))),
        ("species",Box::new(|r|r[0]["species"]=json!("nothing"))),
        ("short",Box::new(|r|{r[0]["courses"].as_array_mut().unwrap().pop();})),
        ("long",Box::new(|r|{let c=r[0]["courses"].as_array_mut().unwrap();c.push(c[0].clone());})),
        ("awake",Box::new(move |r|r[0]["courses"][need]["awake"]=json!(-1))),
        ("reserve",Box::new(move |r|r[0]["courses"][need]["reserve"]=json!(-1))),
        ("severity",Box::new(move |r|r[0]["courses"][need]["severity"]=json!(1))),
        ("felt",Box::new(move |r|r[0]["courses"][need]["felt"]=json!(true))),
        ("medium",Box::new(|r|r[0]["medium"]=json!(true))),
        ("direct",Box::new(|r|r[0]["direct"]=json!(true))),
        ("seen",Box::new(|r|r[0]["seen"]["minute"]=json!(1))),
        ("carried",Box::new(|r|r[0]["carried"]=json!([[0,1]]))),
        ("bids",Box::new(|r|r[0]["bids"]=json!([[0,1]]))),
        ("asks",Box::new(|r|r[0]["asks"]=json!([[0,1]]))),
        ("stall",Box::new(|r|r[0]["stall"]=json!([[0,1]]))),
        ("wants",Box::new(|r|r[0]["wants"]=json!([[0,1]]))),
    ];
    for (why,edit) in &cases{assert_eq!(load(edit.as_ref()),Err(CORRUPT),"{why}");}
}
