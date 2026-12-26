use super::*;
use serde::{Deserialize,Serialize};
use std::collections::{BTreeMap,VecDeque};

// 会改变长度和内容的假压缩器，只为证明摘要不随它变。
struct Folded;
impl SaveCodec for Folded{
    fn id(&self)->&'static str{"folded"}
    fn encode(&self,raw:&[u8])->Vec<u8>{raw.iter().rev().map(|b|b^0x5a).chain([7,7,7]).collect()}
    fn decode(&self,enc:&[u8],raw_len:usize)->Option<Vec<u8>>{
        let raw=enc.strip_suffix(&[7,7,7])?;
        (raw.len()==raw_len).then(||raw.iter().rev().map(|b|b^0x5a).collect())
    }
}
fn header()->ManifestV2{
    ManifestV2{format:"f".into(),slot:3,clock_minute:9,engine_version:"e".into(),engine_rules_digest:"r".into(),data_packs_digest:"w".into(),
        day0:"d".into(),seed:-4,blocks:Default::default(),merkle_root:String::new(),save_digest:String::new()}
}
fn sample()->Blocks{[("a",&b"alpha"[..]),("b",b""),("c",&[0,255,3])].map(|(k,v)|(k.to_owned(),v.to_vec())).into()}

#[test]
fn digests_describe_content_not_compression(){
    let raw=sample();
    let plain=Package::seal(header(),&raw,&IdentityCodec);
    let packed=Package::seal(header(),&raw,&Folded);
    assert_ne!(plain.bytes(),packed.bytes());
    assert_ne!(plain.blocks,packed.blocks);
    assert_eq!(plain.manifest.merkle_root,packed.manifest.merkle_root);
    assert_eq!(plain.manifest.save_digest,packed.manifest.save_digest);
    for (name,row) in &packed.manifest.blocks{
        assert_eq!(row.raw_sha256,digest(&raw[name]));
        assert_eq!((row.raw_len,row.enc_len),(raw[name].len() as u64,raw[name].len() as u64+3));
    }
    let both:[&dyn SaveCodec;2]=[&IdentityCodec,&Folded];
    for p in [&plain,&packed]{assert_eq!(Package::parse(&p.bytes()).unwrap().raw(&both).unwrap(),raw);}
    assert!(packed.raw(&[&IdentityCodec]).is_none());
    // 块被改过，或任一项摘要对不上，都解不出来。
    let broken=|edit:&dyn Fn(&mut Package)|{
        let mut p=Package::seal(header(),&raw,&IdentityCodec);
        edit(&mut p);
        p.raw(&both).is_none()
    };
    assert!(broken(&|p|p.blocks.get_mut("a").unwrap()[0]^=1));
    assert!(broken(&|p|p.manifest.merkle_root=digest("x")));
    // 块摘要和根摘要一起改得自洽，内容没动，也要拒。
    assert!(broken(&|p|{
        p.manifest.blocks.get_mut("a").unwrap().raw_sha256=digest("x");
        p.manifest.merkle_root=manifest::merkle_root(&p.manifest.blocks);
    }));
    assert!(broken(&|p|p.manifest.save_digest=digest("x")));
    assert!(broken(&|p|drop(p.blocks.insert("z".into(),vec![]))));
    // 内容或块名变了，两项摘要都要变。
    for other in [Blocks::from([("a".into(),b"alphA".to_vec()),("b".into(),vec![]),("c".into(),vec![0,255,3])]),
        Blocks::from([("a".into(),b"alpha".to_vec()),("x".into(),vec![]),("c".into(),vec![0,255,3])])]{
        let m=Package::seal(header(),&other,&IdentityCodec).manifest;
        assert_ne!(m.merkle_root,plain.manifest.merkle_root);
        assert_ne!(m.save_digest,plain.manifest.save_digest);
    }
}

#[test]
fn package_layout_is_fixed(){
    let p=Package::seal(header(),&sample(),&IdentityCodec);
    let head=serde_json::to_vec(&p.manifest).unwrap();
    let mut want=b"IND2".to_vec();
    want.extend((head.len() as u32).to_le_bytes());
    want.extend(&head);
    for b in [&b"alpha"[..],b"",&[0,255,3]]{want.extend((b.len() as u32).to_le_bytes());want.extend(b);}
    assert_eq!(p.bytes(),want);
    for n in 0..want.len(){assert!(Package::parse(&want[..n]).is_none(),"{n}");}
}

#[test]
fn base64_accepts_exactly_one_spelling(){
    // RFC 4648 第 10 节的样例。
    for (raw,text) in [("",""),("f","Zg=="),("fo","Zm8="),("foo","Zm9v"),("foob","Zm9vYg=="),("fooba","Zm9vYmE="),("foobar","Zm9vYmFy")]{
        assert_eq!(to_base64(raw.as_bytes()),text);
        assert_eq!(from_base64(text).unwrap(),raw.as_bytes());
    }
    let all:Vec<u8>=(0..=255).collect();
    assert_eq!(from_base64(&to_base64(&all)).unwrap(),all);
    for bad in ["Zg","Zg=","Zh==","Zm9=","Z===","====","Zg==Zg==","Zm 9","Zm9v\n","Zm-v","字节"]{assert!(from_base64(bad).is_none(),"{bad}");}
}

#[derive(Serialize,Deserialize,PartialEq,Debug,Clone)]
enum Kind{Idle,At(i64),Pair(String,i128),Go{to:String,by:Option<i64>}}
#[derive(Serialize,Deserialize,PartialEq,Debug,Clone)]
struct Item{id:String,qty:i128,due:i64,place:Option<String>,flag:bool,kind:Kind,spot:(i64,i64),tags:BTreeMap<String,i64>,
    #[serde(default,skip_serializing_if="Option::is_none")] wear:Option<i64>}
fn items()->VecDeque<Item>{
    (0..40i64).map(|i|Item{id:format!("item_{:02}",i*7%40),qty:i128::MAX-i128::from(i),due:i64::MIN+i*1440,place:(i%3==0).then(||format!("p{}",i%5)),
        flag:i%2==0,kind:match i%4{0=>Kind::Idle,1=>Kind::At(-i),2=>Kind::Pair("词".into(),i.into()),_=>Kind::Go{to:"x".into(),by:(i%8==3).then_some(i)}},
        spot:(i,-i),tags:(0..i%3).map(|k|(format!("t{k}"),k)).collect(),wear:(i%5==0).then_some(i)}).collect()
}
fn write(items:&impl Serialize)->Blocks{
    let mut out=Encoder::default();
    out.block("items",items).unwrap();
    out.seal()
}
fn read<T:for<'a> Deserialize<'a>>(raw:&Blocks)->Option<T>{
    let dict=Decoder::dictionary(raw)?;
    let row=Decoder::new(raw,&dict).block("items").ok();
    row
}

#[test]
fn every_shape_survives_and_encodes_one_way(){
    let rows=items();
    let raw=write(&rows);
    assert_eq!(read::<VecDeque<Item>>(&raw).unwrap(),rows);
    assert_eq!(write(&read::<VecDeque<Item>>(&raw).unwrap()),raw);
    // 自由形状的值，数字按原文留住。
    let loose:serde_json::Value=serde_json::from_str(r#"{"a":[1,-1,1.50,1e400,"007","7","",null,true,[],{}],"big":123456789012345678901234567890123456789012345}"#).unwrap();
    let raw=write(&loose);
    assert_eq!(read::<serde_json::Value>(&raw).unwrap().to_string(),loose.to_string());
    assert!(Encoder::default().block("items",&1.5f64).is_err());
}

// 字典按文本排序，编号与文本先后出现的次序无关。
#[test]
fn dictionary_numbers_do_not_depend_on_first_use(){
    let dict=|words:&[&str]|{
        let mut out=Encoder::default();
        out.block("items",&words).unwrap();
        out.seal().remove("dict").unwrap()
    };
    let one=dict(&["b","aa","ab","c","aa"]);
    assert_eq!(one,dict(&["c","ab","b","aa"]));
    assert_ne!(one,dict(&["c","ab","b"]));
    assert_eq!(lot_codec::open(&one).unwrap(),["aa","ab","b","c"]);
}

#[test]
fn malformed_blocks_are_refused_without_panicking(){
    let raw=write(&items());
    for name in ["items","dict"]{
        for at in 0..raw[name].len(){
            let mut cut=raw.clone();
            cut.get_mut(name).unwrap().truncate(at);
            assert!(read::<VecDeque<Item>>(&cut).is_none(),"{name} cut at {at}");
            for flip in [0x01,0x80,0xff]{
                let mut bad=raw.clone();
                bad.get_mut(name).unwrap()[at]^=flip;
                // 能读出时，规范写法必须认得出这不是它写的字节。读档靠重编码比对拒收这一类。
                if let Some(rows)=read::<VecDeque<Item>>(&bad){assert!(rows!=items()||write(&rows)!=bad,"{name}@{at}");}
            }
        }
        let mut long=raw.clone();
        long.get_mut(name).unwrap().push(0);
        assert!(read::<VecDeque<Item>>(&long).is_none());
    }
}

// 规则摘要覆盖规则源码，不再只是版本号加规范编号。
#[test]
fn rules_digest_covers_rule_sources(){
    let now=engine_rules_digest();
    assert_eq!(now.len(),64);
    assert!(now.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)),"{now}");
    assert_ne!(now,digest(format!("{}/canonical-{}",env!("CARGO_PKG_VERSION"),CANONICAL)));
    assert_eq!(now,engine_rules_digest());
    assert_eq!(now,rules_digest_from(env!("CARGO_PKG_VERSION"),CANONICAL,RULE_SOURCES));
}

// 扫描 src 目录：每个 .rs 恰好归入规则表、豁免表或仅 #[cfg(test)] 挂载的测试文件之一。
// 新增生产源码忘了登记、登记了不存在或测试文件、两表重复或交叉，都在这里红并列出路径。
#[test]
fn rule_sources_cover_every_production_source(){
    use std::{collections::BTreeSet,path::Path};
    let src=Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    fn walk(dir:&Path,root:&Path,out:&mut BTreeSet<String>){
        for entry in std::fs::read_dir(dir).unwrap(){
            let path=entry.unwrap().path();
            if path.is_dir(){walk(&path,root,out);}
            else if path.extension().is_some_and(|e|e=="rs"){
                out.insert(path.strip_prefix(root).unwrap().to_str().unwrap().replace('\\',"/"));
            }
        }
    }
    // 声明行及其上方连续属性行里是否有 #[cfg(test)]。找不到声明返回 None。
    fn gated(text:&str,name:&str)->Option<bool>{
        let lines:Vec<&str>=text.lines().collect();
        let at=lines.iter().position(|line|{
            let mut rest=line.trim_start();
            while let Some(attr)=rest.strip_prefix("#[").and_then(|r|r.split_once(']')){rest=attr.1.trim_start();}
            let rest=rest.strip_prefix("pub(crate) ").or_else(||rest.strip_prefix("pub(super) "))
                .or_else(||rest.strip_prefix("pub ")).unwrap_or(rest);
            rest.strip_prefix("mod ").and_then(|r|r.trim_start().strip_prefix(name))
                .is_some_and(|r|matches!(r.trim_start().chars().next(),Some(';'|'{')))
        })?;
        let mut i=at;
        loop{
            if lines[i].contains("#[cfg(test)]"){return Some(true);}
            if i==0||!lines[i-1].trim_start().starts_with("#["){return Some(false);}
            i-=1;
        }
    }
    // 从 lib.rs 沿模块路径逐级找声明；内联模块（mod x {...}）留在同一文件里继续找。
    let test_only=|file:&str|->Option<bool>{
        if file=="lib.rs"||file=="main.rs"{return Some(false);}
        let mut parts:Vec<&str>=file.trim_end_matches(".rs").split('/').collect();
        if parts.last()==Some(&"mod"){parts.pop();}
        let mut current=src.join("lib.rs");
        let mut prefix=src.clone();
        for name in parts{
            if gated(&std::fs::read_to_string(&current).unwrap(),name)?{return Some(true);}
            prefix=prefix.join(name);
            if prefix.with_extension("rs").is_file(){current=prefix.with_extension("rs");}
            else if prefix.join("mod.rs").is_file(){current=prefix.join("mod.rs");}
        }
        Some(false)
    };
    let mut files=BTreeSet::new();
    walk(&src,&src,&mut files);
    let rules:Vec<&str>=RULE_SOURCES.iter().map(|(name,_)|*name).collect();
    let exempt:Vec<&str>=EXEMPT_NON_RULE_SOURCES.iter().map(|(name,_)|*name).collect();
    let mut problems=vec![];
    let mut seen=BTreeSet::new();
    for name in rules.iter().chain(&exempt){
        if !seen.insert(*name){problems.push(format!("listed twice: {name}"));}
        if !files.contains(*name){problems.push(format!("listed but missing: {name}"));}
    }
    for (name,bytes) in RULE_SOURCES{
        if std::fs::read(src.join(name)).ok().as_deref()!=Some(*bytes){problems.push(format!("label does not match included bytes: {name}"));}
    }
    for (name,why) in EXEMPT_NON_RULE_SOURCES{
        if why.trim().is_empty(){problems.push(format!("exempt without reason: {name}"));}
    }
    for file in &files{
        match test_only(file){
            None=>problems.push(format!("module declaration not found: {file}")),
            Some(true) if seen.contains(file.as_str())=>problems.push(format!("test-only file listed: {file}")),
            Some(false) if !seen.contains(file.as_str())=>problems.push(format!("unregistered production source: {file}")),
            _=>{}
        }
    }
    assert!(problems.is_empty(),"RULE_SOURCES / EXEMPT_NON_RULE_SOURCES out of date:\n{}",problems.join("\n"));
    // 抽查分类器本身：测试文件认得出，生产文件不误判。
    assert_eq!(test_only("save/tests.rs"),Some(true));
    assert_eq!(test_only("day0/tests/seeds.rs"),Some(true));
    assert_eq!(test_only("game/caravan.rs"),Some(false));
    assert_eq!(test_only("mind/exchange/ordered_022.rs"),Some(false));
    assert_eq!(test_only("save/nonexistent.rs"),None);
}

// 换行写法不改摘要；任一源码改一个字节、换名、换版本或规范编号都改摘要。
#[test]
fn rules_digest_ignores_line_endings_but_not_content(){
    let lf:&[(&str,&[u8])]=&[("a.rs",b"fn a(){}\nfn b(){}\n"),("b.rs",b"x\n")];
    let crlf:&[(&str,&[u8])]=&[("a.rs",b"fn a(){}\r\nfn b(){}\r\n"),("b.rs",b"x\r\n")];
    let base=rules_digest_from("0.1.0",4,lf);
    assert_eq!(base,rules_digest_from("0.1.0",4,crlf));
    for (i,(_,bytes)) in lf.iter().enumerate(){
        for at in 0..bytes.len(){
            let mut changed=bytes.to_vec();
            changed[at]^=1;
            let mut sources=lf.to_vec();
            sources[i].1=&changed;
            assert_ne!(base,rules_digest_from("0.1.0",4,&sources),"source {i} byte {at}");
        }
    }
    // 字节挪到相邻源码里，拼起来相同也要分得开。
    assert_ne!(base,rules_digest_from("0.1.0",4,&[("a.rs",b"fn a(){}\nfn b(){}\nx"),("b.rs",b"\n")]));
    assert_ne!(base,rules_digest_from("0.1.0",4,&[("c.rs",lf[0].1),lf[1]]));
    assert_ne!(base,rules_digest_from("0.1.1",4,lf));
    assert_ne!(base,rules_digest_from("0.1.0",5,lf));
    // 孤立的回车不是换行，照原样计入。
    assert_ne!(rules_digest_from("0.1.0",4,&[("a.rs",b"a\rb")]),rules_digest_from("0.1.0",4,&[("a.rs",b"ab")]));
}
