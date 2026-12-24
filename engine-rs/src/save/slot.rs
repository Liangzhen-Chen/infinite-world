//! 本地存档槽。一槽一个目录，清单极小，块文件按摘要命名，两份清单可共用同一块。
use super::{Blocks,ManifestV2,Package};
use std::{collections::BTreeSet,fs,io::{self,Write},path::{Path,PathBuf}};

// 目录与文件名取自 world/rules/tables/save-layout.json 的 files 一行。
#[derive(serde::Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct Layout{slot_dir_prefix:String,pub manifest:String,pub prev_manifest:String,shard_dir:String,shard_ext:String,tmp_suffix:String}

pub(crate) enum Unreadable{Missing,Corrupt}

pub(crate) struct Slot<'a>{dir:PathBuf,layout:&'a Layout,limit:u64}

impl<'a> Slot<'a>{
    pub(crate) fn new(root:&Path,layout:&'a Layout,slot:i64,limit:u64)->Self{
        Self{dir:root.join(format!("{}{slot}",layout.slot_dir_prefix)),layout,limit}
    }
    pub(crate) fn is_named(&self,name:&str)->bool{self.dir.as_os_str()==name}
    fn blocks(&self)->PathBuf{self.dir.join(&self.layout.shard_dir)}
    fn block(&self,hash:&str)->PathBuf{self.blocks().join(format!("{hash}{}",self.layout.shard_ext))}

    fn file(&self,path:&Path)->Result<Vec<u8>,Unreadable>{
        let meta=fs::symlink_metadata(path).map_err(|_|Unreadable::Missing)?;
        if !meta.is_file()||meta.len()>self.limit{return Err(Unreadable::Corrupt);}
        fs::read(path).map_err(|_|Unreadable::Corrupt)
    }
    fn manifest(&self,name:&str)->Result<ManifestV2,Unreadable>{
        let bytes=self.file(&self.dir.join(name))?;
        let manifest:ManifestV2=serde_json::from_slice(&bytes).map_err(|_|Unreadable::Corrupt)?;
        // 摘要要拼进路径，只认十六进制原文。
        let hash=|s:&str|s.len()==64&&s.bytes().all(|b|matches!(b,b'0'..=b'9'|b'a'..=b'f'));
        if serde_json::to_vec(&manifest).ok().as_ref()!=Some(&bytes)||manifest.blocks.values().any(|b|!hash(&b.raw_sha256)){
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
            let bytes=self.file(&self.block(&row.raw_sha256)).map_err(|_|Unreadable::Corrupt)?;
            total+=bytes.len() as u64;
            if bytes.len() as u64!=row.enc_len||total>self.limit{return Err(Unreadable::Corrupt);}
            blocks.insert(key.clone(),bytes);
        }
        Ok(Package{manifest,blocks})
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
            // 读不懂上一份时不知道它引用什么，一块也不删。
            Err(Unreadable::Corrupt)=>return Ok(()),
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
