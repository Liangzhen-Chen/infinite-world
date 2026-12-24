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
fn encoding_is_idempotent_and_lists_every_block(){
    let mut s=open("round");
    for _ in 0..3{
        let bytes=s.encode(&s.game,0).unwrap();
        let back=s.restore(&bytes).unwrap();
        assert!(s.encode(&back,0).unwrap()==bytes);
        let m=s.pack(&s.game,0).unwrap().manifest;
        assert!(m.blocks.keys().eq(["actors","agreements_offers","core","dict","encounter","fields_hearths","ledger","mailbox"]));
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
    for (name,bytes) in [("encounter",vec![1]),("mailbox",vec![1]),("sigma_1",vec![])]{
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
    let mut refused=0;
    for name in ["dict","core","agreements_offers","fields_hearths","actors","ledger"]{
        let len=raw[name].len();
        for k in 0..24{
            let mut bad=raw.clone();
            let at=len*k/24;
            bad.get_mut(name).unwrap()[at]^=0x81;
            if k%6==5{bad.get_mut(name).unwrap().truncate(at);}
            refused+=usize::from(Game::from_blocks(&s.data,&bad).is_none());
        }
    }
    assert!(refused>=72,"{refused}");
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
