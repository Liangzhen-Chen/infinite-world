//! 本地存档槽。一槽一个目录，清单极小，块文件按摘要命名，两份清单可共用同一块。
use super::{Blocks,ManifestV2,Package};
use std::{collections::BTreeSet,fs,io::{self,Write},path::{Path,PathBuf}};

// 目录与文件名取自 world/rules/tables/save-layout.json 的 files 一行。
#[derive(serde::Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct Layout{slot_dir_prefix:String,pub manifest:String,pub prev_manifest:String,shard_dir:String,shard_ext:String,tmp_suffix:String}

pub(crate) enum Unreadable{Missing,Corrupt,Inaccessible,TooLarge,Incomplete}

pub(crate) struct Slot<'a>{dir:PathBuf,layout:&'a Layout,limit:u64}

impl<'a> Slot<'a>{
    pub(crate) fn new(root:&Path,layout:&'a Layout,slot:i64,limit:u64)->Self{
        Self{dir:root.join(format!("{}{slot}",layout.slot_dir_prefix)),layout,limit}
    }
    pub(crate) fn is_named(&self,name:&str)->bool{self.dir.as_os_str()==name}
    fn blocks(&self)->PathBuf{self.dir.join(&self.layout.shard_dir)}
    fn block(&self,hash:&str)->PathBuf{self.blocks().join(format!("{hash}{}",self.layout.shard_ext))}
    fn hash(s:&str)->bool{s.len()==64&&s.bytes().all(|b|matches!(b,b'0'..=b'9'|b'a'..=b'f'))}

    // replace 发布前的临时文件不属于任何一份进度。旧写法只有进程号，新写法还带序号。
    fn pending_write(&self,path:&Path)->bool{
        let Some(name)=path.file_name().and_then(|n|n.to_str()).and_then(|n|n.strip_suffix(&self.layout.tmp_suffix)) else{return false};
        let Some((base,last))=name.rsplit_once('.') else{return false};
        let target=|s:&str|if path.parent()==Some(self.dir.as_path()){
            s==self.layout.manifest||s==self.layout.prev_manifest
        }else{
            s.strip_suffix(&self.layout.shard_ext).is_some_and(Self::hash)
        };
        let pid=|s:&str|s.parse::<u32>().is_ok_and(|p|p>0&&p.to_string()==s);
        (target(base)&&pid(last)) || (last.parse::<u64>().is_ok_and(|v|v.to_string()==last)
            &&base.rsplit_once('.').is_some_and(|(file,id)|target(file)&&pid(id)))
    }

    fn file(&self,path:&Path)->Result<Vec<u8>,Unreadable>{
        let meta=fs::symlink_metadata(path).map_err(|e|match e.kind(){
            io::ErrorKind::NotFound=>Unreadable::Missing,
            _=>Unreadable::Inaccessible,
        })?;
        if !meta.is_file(){return Err(Unreadable::Inaccessible);}
        if meta.len()>self.limit{return Err(Unreadable::TooLarge);}
        fs::read(path).map_err(|_|Unreadable::Inaccessible)
    }
    fn manifest(&self,name:&str)->Result<ManifestV2,Unreadable>{
        let bytes=self.file(&self.dir.join(name))?;
        let manifest:ManifestV2=serde_json::from_slice(&bytes).map_err(|_|Unreadable::Corrupt)?;
        // 摘要要拼进路径，只认十六进制原文。
        if serde_json::to_vec(&manifest).ok().as_ref()!=Some(&bytes)||manifest.blocks.values().any(|b|!Self::hash(&b.raw_sha256)){
            return Err(Unreadable::Corrupt);
        }
        Ok(manifest)
    }

    // 只拼回整包。块摘要与局面由会话的读档入口统一核验。
    pub(crate) fn read(&self,name:&str)->Result<Package,Unreadable>{
        let manifest=self.manifest(name)?;
        let mut blocks=Blocks::new();
        let mut total=0;
        for (key,row) in &manifest.blocks{
            let bytes=self.file(&self.block(&row.raw_sha256)).map_err(|e|match e{
                Unreadable::Missing=>Unreadable::Incomplete,
                other=>other,
            })?;
            total+=bytes.len() as u64;
            if total>self.limit{return Err(Unreadable::TooLarge);}
            if bytes.len() as u64!=row.enc_len{return Err(Unreadable::Incomplete);}
            blocks.insert(key.clone(),bytes);
        }
        Ok(Package{manifest,blocks})
    }

    fn entries(&self,writable:bool)->Result<Vec<PathBuf>,Unreadable>{
        let mut paths=Vec::new();
        let blocks=self.blocks();
        for dir in [self.dir.as_path(),blocks.as_path()]{
            let metadata=match fs::symlink_metadata(dir){
                Err(e) if e.kind()==io::ErrorKind::NotFound=>continue,
                Ok(m) if m.is_dir()=>m,
                _=>return Err(Unreadable::Inaccessible),
            };
            if writable&&metadata.permissions().readonly(){return Err(Unreadable::Inaccessible);}
            for entry in fs::read_dir(dir).map_err(|_|Unreadable::Inaccessible)?{
                let path=entry.map_err(|_|Unreadable::Inaccessible)?.path();
                if path==blocks{continue;}
                paths.push(path);
            }
        }
        Ok(paths)
    }

    // 主备清单都缺时才查占用，只看目录项，不读内容或检查写权限。
    pub(crate) fn unlisted_fragments(&self)->Result<bool,Unreadable>{
        for name in [&self.layout.manifest,&self.layout.prev_manifest]{
            match fs::symlink_metadata(self.dir.join(name)){
                Err(e) if e.kind()==io::ErrorKind::NotFound=>{},
                Ok(_)=>return Ok(false),
                Err(_)=>return Err(Unreadable::Inaccessible),
            }
        }
        Ok(self.entries(false)?.iter().any(|path|!self.pending_write(path)))
    }

    // 仅在无法读回现役进度时计算。即使清单残缺，也不能把已有文件当空格。
    pub(crate) fn replacement_key(&self,slot:i64)->Result<Option<String>,Unreadable>{
        use crate::day0::digest;
        let mut files=std::collections::BTreeMap::new();
        let mut only_pending=true;
        for path in self.entries(true)?{
            if fs::symlink_metadata(&path).map_err(|_|Unreadable::Inaccessible)?.permissions().readonly(){return Err(Unreadable::Inaccessible);}
            let name=path.strip_prefix(&self.dir).ok().and_then(Path::to_str).ok_or(Unreadable::Inaccessible)?;
            files.insert(name.to_owned(),digest(self.file(&path)?));
            only_pending&=self.pending_write(&path);
        }
        if only_pending{return Ok(None);}
        Ok(Some(digest(serde_json::to_vec(&(slot,files)).map_err(|_|Unreadable::Corrupt)?)))
    }

    // 次序不可换：新块落盘，旧清单转为上一份，新清单替换，最后才清孤儿块。任一步断电都有一份完整的档。
    // old 是已核验的现役清单，核不过时传 None，留住原来的上一份。
    pub(crate) fn write(&self,package:&Package,old:Option<&ManifestV2>)->io::Result<()>{
        let blocks=self.blocks();
        fs::create_dir_all(&blocks)?;
        for (name,bytes) in &package.blocks{
            let path=self.block(&package.manifest.blocks[name].raw_sha256);
            // 同名文件可能已损坏，内容相同才沿用。
            if fs::read(&path).is_ok_and(|have|have==*bytes){continue;}
            self.replace(&path,bytes)?;
        }
        sync_dir(&blocks)?;
        if let Some(old)=old{
            self.replace(&self.dir.join(&self.layout.prev_manifest),&serde_json::to_vec(old)?)?;
            sync_dir(&self.dir)?;
        }
        self.replace(&self.dir.join(&self.layout.manifest),&serde_json::to_vec(&package.manifest)?)?;
        sync_dir(&self.dir)?;
        if let Some(root)=self.dir.parent(){sync_dir(root)?;}
        // 档已写成，清理失败只多占磁盘，下次存档再清。
        if let Err(e)=self.sweep(&package.manifest){eprintln!("SAVE orphan blocks kept: {e}");}
        Ok(())
    }

    fn sweep(&self,current:&ManifestV2)->io::Result<()>{
        let previous=match self.manifest(&self.layout.prev_manifest){
            Ok(m)=>Some(m),
            Err(Unreadable::Missing)=>None,
            Err(Unreadable::Inaccessible|Unreadable::TooLarge|Unreadable::Incomplete)=>{
                return Err(io::Error::other("cannot verify previous manifest"));
            }
            // 现役清单已核验落盘。读不懂的上一份本就读不回来，留着只会让孤儿块永远清不掉：删掉它，只按现役清单清扫。
            Err(Unreadable::Corrupt)=>{
                let prev=self.dir.join(&self.layout.prev_manifest);
                if let Err(e)=fs::remove_file(&prev){eprintln!("SAVE unreadable previous manifest kept: {e}");}
                None
            }
        };
        let used:BTreeSet<_>=[Some(current),previous.as_ref()].into_iter().flatten().flat_map(|m|m.blocks.values())
            .map(|b|self.block(&b.raw_sha256)).collect();
        for entry in fs::read_dir(self.blocks())?{
            let entry=entry?;
            let name=entry.file_name();
            let ours=name.to_str().is_some_and(|n|n.ends_with(&self.layout.shard_ext)||n.ends_with(&self.layout.tmp_suffix));
            if ours&&entry.file_type()?.is_file()&&!used.contains(&entry.path()){fs::remove_file(entry.path())?;}
        }
        Ok(())
    }

    fn replace(&self,path:&Path,bytes:&[u8])->io::Result<()>{
        use std::sync::atomic::{AtomicU64,Ordering};
        static NEXT:AtomicU64=AtomicU64::new(0);
        let (tmp,mut file)=loop{
            let mut name=path.file_name().expect("save file name").to_owned();
            name.push(format!(".{}.{}{}",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed),self.layout.tmp_suffix));
            let tmp=path.with_file_name(name);
            match fs::File::create_new(&tmp){
                Ok(f)=>break (tmp,f),
                Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>continue,
                Err(e)=>return Err(e),
            }
        };
        let write=file.write_all(bytes).and_then(|_|file.sync_all());
        drop(file);
        let result=write.and_then(|_|fs::rename(&tmp,path));
        if result.is_err(){let _=fs::remove_file(tmp);}
        result
    }
}

// Windows 不能对目录句柄落盘，改名本身已由文件系统日志保护。
fn sync_dir(path:&Path)->io::Result<()>{
    #[cfg(unix)]
    fs::File::open(path)?.sync_all()?;
    #[cfg(not(unix))]
    let _=path;
    Ok(())
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::save::IdentityCodec;

    fn layout()->Layout{
        let table:serde_json::Value=serde_json::from_slice(&fs::read("../world/rules/tables/save-layout.json").unwrap()).unwrap();
        let row=table["rows"].as_array().unwrap().iter().find(|r|r["key"]=="files").unwrap();
        serde_json::from_value(row["value"].clone()).unwrap()
    }
    fn package(tag:&str)->Package{
        let header=ManifestV2{format:"f".into(),slot:0,clock_minute:0,engine_version:"e".into(),engine_rules_digest:"r".into(),
            data_packs_digest:"w".into(),day0:"d".into(),seed:0,blocks:Default::default(),merkle_root:String::new(),save_digest:String::new()};
        let raw=[("a",format!("{tag}-a")),("b",format!("{tag}-b"))].map(|(k,v)|(k.to_owned(),v.into_bytes())).into();
        Package::seal(header,&raw,&IdentityCodec)
    }
    fn names(dir:&Path)->BTreeSet<String>{
        fs::read_dir(dir).unwrap().map(|e|e.unwrap().file_name().into_string().unwrap()).collect()
    }
    fn files(slot:&Slot,p:&Package)->BTreeSet<String>{
        p.manifest.blocks.values().map(|b|format!("{}{}",b.raw_sha256,slot.layout.shard_ext)).collect()
    }

    #[test]
    fn unlisted_occupancy_ignores_only_unpublished_files_and_write_permissions(){
        let root=std::env::temp_dir().join(format!("county-slot-unlisted-{}",std::process::id()));
        let layout=layout();
        let empty=Slot::new(&root,&layout,0,1<<20);
        assert!(matches!(empty.unlisted_fragments(),Ok(false)));
        fs::create_dir_all(empty.blocks()).unwrap();
        assert!(matches!(empty.unlisted_fragments(),Ok(false)));
        let pending=empty.dir.join(format!("{}.1.0{}",layout.manifest,layout.tmp_suffix));
        fs::write(&pending,b"unpublished").unwrap();
        let pending_block=empty.block(&crate::day0::digest(b"unpublished"));
        let name=pending_block.file_name().unwrap().to_str().unwrap();
        fs::write(pending_block.with_file_name(format!("{name}.1{}",layout.tmp_suffix)),b"pending").unwrap();
        assert!(matches!(empty.unlisted_fragments(),Ok(false)));
        let fragment=empty.block(&crate::day0::digest(b"fragment"));
        fs::write(&fragment,b"fragment").unwrap();
        assert!(matches!(empty.unlisted_fragments(),Ok(true)));
        #[cfg(unix)]{
            use std::os::unix::fs::PermissionsExt;
            let readonly=Slot::new(&root,&layout,1,1<<20);
            fs::create_dir_all(readonly.blocks()).unwrap();
            fs::set_permissions(&readonly.dir,fs::Permissions::from_mode(0o555)).unwrap();
            assert!(matches!(readonly.unlisted_fragments(),Ok(false)));
            fs::set_permissions(&fragment,fs::Permissions::from_mode(0o000)).unwrap();
            fs::set_permissions(&empty.dir,fs::Permissions::from_mode(0o555)).unwrap();
            fs::set_permissions(empty.blocks(),fs::Permissions::from_mode(0o555)).unwrap();
            assert!(matches!(empty.unlisted_fragments(),Ok(true)));
            fs::set_permissions(&fragment,fs::Permissions::from_mode(0o644)).unwrap();
            fs::set_permissions(&empty.dir,fs::Permissions::from_mode(0o755)).unwrap();
            fs::set_permissions(empty.blocks(),fs::Permissions::from_mode(0o000)).unwrap();
            assert!(matches!(empty.unlisted_fragments(),Err(Unreadable::Inaccessible)));
            fs::set_permissions(empty.blocks(),fs::Permissions::from_mode(0o755)).unwrap();
            fs::set_permissions(&readonly.dir,fs::Permissions::from_mode(0o755)).unwrap();
        }
        fs::write(empty.dir.join(&layout.prev_manifest),b"unreadable manifest").unwrap();
        assert!(matches!(empty.unlisted_fragments(),Ok(false)));
        assert_eq!(fs::read(fragment).unwrap(),b"fragment");
    }

    #[test]
    fn only_unpublished_writer_names_are_temporary(){
        let layout=layout();
        let slot=Slot::new(Path::new("."),&layout,0,1<<20);
        let targets=[slot.dir.join(&layout.manifest),slot.dir.join(&layout.prev_manifest),
            slot.block(&crate::day0::digest(b"partial"))];
        for target in targets{
            let base=target.file_name().unwrap().to_str().unwrap();
            assert!(!slot.pending_write(&target));
            for tag in [".1",".1.0"]{
                assert!(slot.pending_write(&target.with_file_name(format!("{base}{tag}{}",layout.tmp_suffix))));
            }
            for tag in ["",".x",".1.extra",".1.0.2"]{
                assert!(!slot.pending_write(&target.with_file_name(format!("{base}{tag}{}",layout.tmp_suffix))));
            }
        }
        assert!(!slot.pending_write(&slot.blocks().join(format!("unknown.1.0{}",layout.tmp_suffix))));
    }

    #[test]
    fn replacement_block_write_failure_keeps_both_manifests_and_the_readable_backup(){
        let root=std::env::temp_dir().join(format!("county-slot-write-fail-{}",std::process::id()));
        let layout=layout();
        let slot=Slot::new(&root,&layout,0,1<<20);
        let [first,second,third]=["first","second","third"].map(package);
        slot.write(&first,None).unwrap();
        slot.write(&second,Some(&first.manifest)).unwrap();
        let primary=slot.dir.join(&layout.manifest);
        fs::write(&primary,b"broken").unwrap();
        let prev=slot.dir.join(&layout.prev_manifest);
        let old=fs::read(&prev).unwrap();
        // 新档需要的一个块无法改名，复现确实进入写入阶段后才失败。
        fs::create_dir(slot.block(&third.manifest.blocks["b"].raw_sha256)).unwrap();
        assert!(slot.write(&third,None).is_err());
        assert_eq!(fs::read(primary).unwrap(),b"broken");
        assert_eq!(fs::read(prev).unwrap(),old);
        assert_eq!(slot.read(&layout.prev_manifest).ok().unwrap().blocks,first.blocks);
    }

    #[test]
    fn unreadable_previous_manifest_does_not_stop_orphan_sweep(){
        let root=std::env::temp_dir().join(format!("county-slot-sweep-{}",std::process::id()));
        let _=fs::remove_dir_all(&root);
        let layout=layout();
        let slot=Slot::new(&root,&layout,0,1<<20);
        let [first,second,third,fourth]=["one","two","three","four"].map(package);
        slot.write(&first,None).unwrap();
        slot.write(&second,Some(&first.manifest)).unwrap();
        // 两份清单都可读时，两份引用的块都在。
        assert_eq!(names(&slot.blocks()),&files(&slot,&first)|&files(&slot,&second));
        let prev=slot.dir.join(&layout.prev_manifest);
        fs::write(&prev,b"{bad").unwrap();
        let orphan=format!("{}{}","f".repeat(64),layout.shard_ext);
        let scrap=format!("left{}",layout.tmp_suffix);
        let foreign="notes.txt";
        for name in [orphan.as_str(),scrap.as_str(),foreign]{fs::write(slot.blocks().join(name),b"x").unwrap();}
        // 现役清单核不过时不传 old，坏的上一份原样留到清扫。
        slot.write(&third,None).unwrap();
        assert!(!prev.exists(),"读不懂的上一份清单须删掉，不能一直挡住清扫");
        let mut kept=files(&slot,&third);
        kept.insert(foreign.to_owned());
        assert_eq!(names(&slot.blocks()),kept,"孤儿块与残留临时文件须清掉，只留现役清单的块和非本槽文件");
        let back=slot.read(&layout.manifest).ok().unwrap();
        assert_eq!(back.manifest,third.manifest);
        assert_eq!(back.blocks,third.blocks);
        // 之后恢复正常轮换：上一份可读时它引用的块照常保留，并能读回。
        slot.write(&fourth,Some(&third.manifest)).unwrap();
        kept.extend(files(&slot,&fourth));
        assert_eq!(names(&slot.blocks()),kept);
        assert_eq!(slot.read(&layout.prev_manifest).ok().unwrap().blocks,third.blocks);
        assert_eq!(slot.read(&layout.manifest).ok().unwrap().blocks,fourth.blocks);
        fs::remove_dir_all(&root).unwrap();
    }
}
