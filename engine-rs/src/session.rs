use crate::{data::County, day0::{Day0, digest, rule}, exec::ExecConfig, game::Game, save::{self,IdentityCodec,Layout,ManifestV2,Package,SaveCodec,Slot,Unreadable}, wire::{rejected, valid}};
use serde_json::{json, Value};
#[cfg(test)]
mod digestion;
#[cfg(test)]
mod negotiation;
mod checkpoint;
#[cfg(test)]
mod chronicle;
#[cfg(test)]
mod desktop_polish;
#[cfg(test)]
mod desktop_polish_r1;
#[cfg(test)]
mod review;
#[cfg(test)]
mod fault;
#[cfg(test)]
mod hardening;
#[cfg(test)]
mod listings;
#[cfg(test)]
mod hardening_017;
#[cfg(test)]
mod hardening_026;
use std::path::PathBuf;
#[cfg(test)]
use std::fs;

const FORMAT: &str = "E-WIRE-ENVELOPE";
const FAULT: &str = "E-ENGINE-FAULT";
const CORRUPT: &str = "E-SAVE-SHARD-DIGEST";
const MISMATCH: &str = "E-SAVE-RULES-MISMATCH";
const SIZE: &str = "E-SAVE-IMPORT-SIZE";
const SLOT: &str = "E-SAVE-SLOT-INVALID";
const NO_SAVE: &str = "E-SAVE-EMPTY";
// 仅宿主在重建连接时使用，网页不决定是否接管恢复档。
const RECOVER_IMPORT:&str="recoverImport";
type Rpc = Result<Value, (i32, &'static str)>;
const CODECS:[&dyn SaveCodec;1]=[&IdentityCodec];

// 只写调用点选定的固定入口和判据。诊断写失败不得影响存读。
fn save_rejection<T>(entry:&'static str,stage:&'static str,error:T)->T{
    use std::io::Write;
    if std::env::var_os("COUNTY_G7_SAVE_DIAGNOSTICS").as_deref()==Some(std::ffi::OsStr::new("1")){
        let _=writeln!(std::io::stderr().lock(),"G7_SAVE_REJECT entry={entry} stage={stage}");
    }
    error
}

// 传输错误码保留原分类。拒因只在发现问题的校验处确定，查档和接管共用。
#[derive(Clone,Copy,Debug)]
struct ReadFailure{code:&'static str,reason:&'static str,recoverable:bool}

impl ReadFailure{
    fn corrupt(reason:&'static str)->Self{Self{code:CORRUPT,reason,recoverable:true}}
    fn incompatible(reason:&'static str)->Self{Self{code:CORRUPT,reason,recoverable:false}}
    fn mismatch(reason:&'static str)->Self{Self{code:MISMATCH,reason,recoverable:false}}
    fn reply(self)->Value{
        json!({"result":"rejected","code":self.code,"facts":{"reason":self.reason}})
    }
}

impl From<&'static str> for ReadFailure{
    fn from(code:&'static str)->Self{Self{code,reason:code,recoverable:matches!(code,NO_SAVE|CORRUPT)}}
}

impl From<Unreadable> for ReadFailure{
    fn from(why:Unreadable)->Self{match why{
        Unreadable::Missing=>NO_SAVE.into(),
        Unreadable::Corrupt=>Self::corrupt("why_save_manifest"),
        Unreadable::Inaccessible=>Self::incompatible("why_save_access"),
        Unreadable::TooLarge=>SIZE.into(),
        Unreadable::Incomplete=>Self::corrupt("why_save_incomplete"),
    }}
}

// 只比较明确的数字版本。摘要没有先后关系，无法排序的版本也不能断言新旧。
fn older<const N:usize>(saved:&str,current:&str)->bool{
    fn parts<const N:usize>(s:&str)->Option<[u64;N]>{
        let mut fields=s.split('.');
        let mut values=[0;N];
        for n in &mut values{
            let part=fields.next()?;
            *n=part.parse().ok()?;
            if part!=n.to_string(){return None;}
        }
        fields.next().is_none().then_some(values)
    }
    parts::<N>(saved).zip(parts::<N>(current)).is_some_and(|(a,b)|a<b)
}

pub struct Session {
    d: Day0,
    data: County,
    game: Game,
    slots: i64,
    limit: u64,
    root: PathBuf,
    layout:Layout,
    controls:std::collections::BTreeSet<String>,
    // 仅记本会话写成或完整核验过的原文件摘要，不从磁盘旁证信任槽内容。
    verified:std::collections::BTreeMap<i64,(String,i64)>,
    metrics:bool,
    // 会话外的故障记录绝不进入存档。仅记录最后可信的请求边界。
    fault:Option<(i64,usize)>,
}

impl Session {
    pub fn open(mut d: Day0, root: PathBuf) -> Result<Self, Box<dyn std::error::Error>> {
        let data = County::take(&mut d)?;
        let slots = rule(&d.rules, "host", "saveSlotCount")?.as_i64().ok_or(SLOT)?;
        let limit = rule(&d.rules, "host", "saveImportMaxBytes")?.as_u64().ok_or(SIZE)?;
        if slots <= 0 || limit == 0 { return Err("invalid host limits".into()); }
        let layout=serde_json::from_value(rule(&d.rules,"saveLayout","files")?.clone())?;
        let mut game=Game::new(&data);
        game.set_exec_config(ExecConfig::from_env());
        Ok(Self {game, d, data, root, layout, slots, limit,verified:Default::default(),fault:None,controls:Default::default(),metrics:std::env::var_os("COUNTY_METRICS").is_some()})
    }

    // 换上另一个世界，线程与诊断设置照旧。
    fn adopt(&mut self,mut game:Game){
        game.set_exec_config(self.game.exec_config());
        self.game=game;
    }

    // 仅本地宿主可指定席位。网页 wire-v1 请求不能自选主体。
    pub fn configure(&mut self,params:&Value)->Result<(),(i32,&'static str)>{
        let bad=(-32602,"Invalid session creation");
        if params==&json!({}){return Ok(());}
        if params.as_object().is_none_or(|o|o.len()!=1){return Err(bad);}
        let ids=params["seats"].as_array().ok_or(bad)?;
        let seats=ids.iter().map(|v|v.as_str().map(str::to_owned).ok_or(bad))
            .collect::<Result<std::collections::BTreeSet<_>,_>>()?;
        if seats.len()!=ids.len(){return Err(bad);}
        self.game.resident_start(&self.data,seats.clone()).map_err(|_|bad)?;
        self.verified.clear();
        self.controls=seats;
        Ok(())
    }

    pub fn contract(&self) -> Value {
        let kernel: Table = self.d.rules["kernelConstants"]["rows"].as_array().unwrap().iter()
            .map(|row| (row["key"].as_str().unwrap().to_owned(), row["value"].clone())).collect();
        let opening:Vec<_>=self.d.initial.opening.iter().filter_map(|row|row["act"].as_str()).collect();
        json!({"wire":self.d.wire,"kernelConstants":kernel,"maxBodyBytes":self.limit,"opening":opening,"saveSlotCount":self.slots})
    }

    // 可供诊断的中断快照仍可能带停机记录，不能把它当成可接管的存档。
    fn playable(game:&Game)->bool{!game.panicked && game.halt.is_none()}

    pub fn dispatch(&mut self, method: &str, params: Value) -> Rpc {
        let body=&params["body"];
        let load=method=="act" && params["route"]=="menu" && body["payload"]=="act" && body["save"]=="load";
        let import=matches!(method,"act"|RECOVER_IMPORT) && params["route"]=="save_import";
        let recovery=load || import;
        let failed=||Ok(json!({"result":"error","code":FAULT}));
        if self.fault.is_some() && !recovery{return failed();}
        let boundary=(self.game.minute,self.game.seq());
        let answer=std::panic::catch_unwind(std::panic::AssertUnwindSafe(||self.request(method,params)));
        match answer{
            Ok(out) if Self::playable(&self.game)
                && !matches!(&out,Err((-32603,_)))
                && !matches!(&out,Ok(v) if import && v["code"]==FAULT)=>{
                if recovery && out.as_ref().is_ok_and(|v|v["result"]=="ok" && v["save"].is_object()){
                    self.fault=None;
                }
                out
            }
            // 只读快照失败（panic 或回复校验不过）不碰世界，保留存档自救；写操作仍走下方隔离。
            Err(_)|Ok(Err((-32603,_))) if method=="snapshot" && Self::playable(&self.game)=>
                Ok(json!({"result":"error","code":FAULT,"stateSeq":boundary.1})),
            fault=>{
                // 包括调度层已捕获的 panic。销毁整个可变世界，禁止把部分过账的状态用于查看或存盘。
                self.fault.get_or_insert(boundary);
                self.adopt(Game::new(&self.data));
                eprintln!("session stopped after {method} fault, last trusted boundary {:?}",self.fault);
                if let Ok(Ok(mut reply))=fault{
                    if import && reply["facts"]["written"]==true{
                        reply["result"]=json!("error");
                        reply["code"]=json!(FAULT);
                        reply["facts"]["switched"]=json!(false);
                        return Ok(reply);
                    }
                }
                failed()
            }
        }
    }

    fn request(&mut self,method:&str,params:Value)->Rpc{
        let bad = (-32602, "Invalid params");
        let result = match method {
            "snapshot" | "act" | RECOVER_IMPORT => {
                let route = params["route"].as_str().ok_or(bad)?;
                if method==RECOVER_IMPORT && route!="save_import"{return Err(bad);}
                let body = &params["body"];
                let seat=params.get("seat").map(|v|v.as_str().ok_or(bad)).transpose()?;
                if seat.is_some_and(|id|!self.controls.contains(id)){return Ok(rejected("E-DISPLAY-SUBJECT"));}
                let schema = match route {
                    "menu" => "wire-up-menu-v1",
                    "save_export" => "wire-up-save-v1",
                    "save_import" => "wire-up-import-v1",
                    _ => return Err(bad),
                };
                if !valid(&self.d.wire, schema, body) || (method == "snapshot") != (body["payload"] == "ui") {
                    return Ok(rejected(FORMAT));
                }
                if route != "menu" || body.get("save").is_some() {
                    let op=if route=="save_import" && (method==RECOVER_IMPORT || self.fault.is_some()){
                        RECOVER_IMPORT
                    }else{route};
                    match self.storage(op, body) {
                        Ok(v) if route == "save_export" && v.get("bytes").is_some() => return Ok(v),
                        Ok(v) => v,
                        Err(code) => rejected(code)
                    }
                } else if body["payload"] == "ui" {
                    let mut screen=self.game.snapshot_as(&self.data, &self.d.initial.opening, body,seat);
                    if body["panel"]=="save"&&screen["result"]=="ok"{
                        // Only compare snapshots from this read. Loading can reuse both a minute and an input sequence.
                        let live=std::cell::OnceCell::new();
                        screen["saveInfo"]=Value::Array((0..self.slots).map(|slot|self.slot_info(slot,&live)).collect());
                    }
                    screen
                } else if body["payload"] == "report" {
                    if self.data.errors.iter().any(|id| body["code"] == *id) { json!({"result":"received"}) }
                    else { rejected(FORMAT) }
                } else if body.get("saveSlot").is_some() || (body.get("act").is_none() && body.get("actionId").is_none()) {
                    rejected(FORMAT)
                } else {
                    self.game.act_as(&self.data, &self.d.initial.opening, body,seat)
                }
            }
            "step" => {
                let minutes = params["minutes"].as_i64().ok_or(bad)?;
                if !(1..=self.data.day).contains(&minutes) || params.as_object().is_none_or(|o| o.len()!=1) {
                    return Err(bad);
                }
                let tracing=self.metrics&&std::env::var_os("COUNTY_TRACE").is_some();
                if self.metrics{
                    self.game.metrics=Default::default();
                    self.game.metrics.peak_open=self.game.offers().len();
                    self.game.metrics.flow=std::env::var_os("COUNTY_FLOW").is_some();
                    if tracing{self.game.metrics.trace=Some(vec![]);}
                    if tracing||self.game.metrics.flow{
                        if let Ok(ids)=std::env::var("COUNTY_FOCUS"){
                            self.game.metrics.focus=ids.split(',').map(str::to_owned).collect();
                        }
                    }
                }
                let profile=crate::phases::begin(self.metrics&&std::env::var_os("COUNTY_PROFILE").is_some());
                if profile.is_some(){self.game.metrics.storage=Some(Vec::new());}
                let before=self.game.minute;
                let receipt=self.game.step(&self.data, minutes);
                if self.metrics{
                    let mut timing=crate::phases::finish(profile);
                    if let Some(rows)=self.game.metrics.storage.take(){
                        for row in rows{eprintln!("PICKUP {}",json!(row));}
                    }
                    if let Some(profile)=&mut timing{profile["size"]=self.game.footprint(&self.data);}
                    let last=self.game.metrics.last_completed.map(|(t,i,op)|(t,self.game.actors().name(i),op));
                    eprintln!("COUNTY {}",json!({"from":before,"to":self.game.minute,"counts":self.game.metrics,"last":last,"profile":timing}));
                    if let Some(rows)=self.game.metrics.trace.take(){
                        for row in rows{eprintln!("DECISION {row}");}
                    }
                }
                receipt
            }
            _ => return Err((-32601, "Method not found")),
        };
        if !valid(&self.d.wire, "reply-result-v1", &result) {
            eprintln!("wire-v1 reply validation failed for {method} at minute {}",self.game.minute);
            if let Some(obj)=result.as_object(){
                for (key,v) in obj{
                    let piece=json!({"result":result["result"],(key):v});
                    if !valid(&self.d.wire, "reply-result-v1",&piece){eprintln!("invalid field {key}");}
                }
            }
            return Err((-32603, "Invalid reply"));
        }
        Ok(result)
    }

    #[cfg(test)]
    fn encode(&self, game: &Game, slot: i64) -> Result<String, &'static str> {
        Ok(save::to_base64(&self.pack(game,slot)?.bytes()))
    }

    // 线上与导出文件同一份单文件包。协议是文本，外面套一层 base64。
    fn pack(&self,game:&Game,slot:i64)->Result<Package,&'static str>{
        if game.panicked{return Err(FAULT);}
        let raw=game.blocks(&self.data).map_err(|e|{eprintln!("SAVE encode: {e}");CORRUPT})?;
        let header=ManifestV2{format:self.format().into(),slot,clock_minute:game.minute,engine_version:env!("CARGO_PKG_VERSION").into(),
            engine_rules_digest:save::engine_rules_digest(),data_packs_digest:self.d.manifest.world_digest.clone(),
            day0:self.d.manifest.state_digest.clone(),seed:self.d.manifest.seed,
            blocks:Default::default(),merkle_root:String::new(),save_digest:String::new()};
        let package=Package::seal(header,&raw,&IdentityCodec);
        let overhead = json!({"slot":self.slots,"bytes":"","guardBackup":true,"replaceDigest":"0".repeat(64)}).to_string().len() as u64;
        if (package.bytes().len() as u64).div_ceil(3) * 4 + overhead > self.limit { return Err(SIZE); }
        Ok(package)
    }
    fn format(&self)->&str{self.d.wire["exportFormat"].as_str().unwrap_or_default()}

    #[cfg(test)]
    fn restore(&self,text:&str)->Result<Game,&'static str>{
        self.decode_import(text,"restore").map_err(|e|e.code)
    }

    fn decode_import(&self, text: &str, entry:&'static str) -> Result<Game, ReadFailure> {
        // 候选局面只借用静态数据。候选解码/核验的异常不能污染正在玩的世界。
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(||self.restore_candidate(text,entry)))
            .unwrap_or(Err(CORRUPT.into()))
    }

    fn restore_candidate(&self, text: &str, entry:&'static str) -> Result<Game, ReadFailure> {
        if text.len() as u64 > self.limit { return Err(save_rejection(entry,"package-size",SIZE.into())); }
        let bytes=save::from_base64(text).ok_or_else(||save_rejection(entry,"package-encoding",ReadFailure::corrupt("why_save_encoding")))?;
        let package=Package::parse(&bytes).ok_or_else(||{
            // 早期文本包只能辨认格式，不解码、不迁移。
            if let Ok(header)=serde_json::from_slice::<Value>(&bytes){
                if let Some(format)=header["format"].as_str().filter(|_|header["manifest"].is_object()&&header["shards"].is_object()){
                    return save_rejection(entry,"identity",self.format_error(format));
                }
            }
            save_rejection(entry,"package-header",ReadFailure::corrupt("why_save_package"))
        })?;
        self.unpack(&package,entry)
    }

    // 读档的唯一入口。身份、摘要、局面与重编码逐项核过才交出局面，另核席位是否归本会话。
    fn unpack(&self,package:&Package,entry:&'static str)->Result<Game,ReadFailure>{
        let fresh=self.examine(package,entry)?;
        if fresh.birth.is_none()&&fresh.seats!=self.controls||fresh.birth.is_some()&&!self.controls.is_empty(){
            return Err(save_rejection(entry,"seat",ReadFailure::incompatible("why_save_seat")));
        }
        Ok(fresh)
    }

    fn examine(&self,package:&Package,entry:&'static str)->Result<Game,ReadFailure>{
        // 槽文件、旧档备份与外部导入共用候选核验，任何候选失败都不改活动世界。
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(||self.examine_candidate(package,entry)))
            .unwrap_or(Err(CORRUPT.into()))
    }

    fn format_error(&self,format:&str)->ReadFailure{
        let old=self.format().rsplit_once('v').is_some_and(|(family,version)|
            format.rsplit_once('v').is_some_and(|(other,n)|family==other&&older::<1>(n,version)));
        ReadFailure::incompatible(if old{"why_save_old"}else{"why_save_format"})
    }

    fn check_identity(&self,m:&ManifestV2)->Result<(),ReadFailure>{
        if m.format!=self.format(){return Err(self.format_error(&m.format));}
        let version=env!("CARGO_PKG_VERSION");
        if m.engine_version!=version{
            return Err(ReadFailure::mismatch(if older::<3>(&m.engine_version,version){"why_save_old"}else{"why_save_version"}));
        }
        if m.engine_rules_digest!=save::engine_rules_digest(){return Err(ReadFailure::mismatch("why_save_rules"));}
        if m.data_packs_digest!=self.d.manifest.world_digest{return Err(ReadFailure::mismatch("why_save_world"));}
        if m.seed!=self.d.manifest.seed{return Err(ReadFailure::mismatch("why_save_seed"));}
        if m.day0!=self.d.manifest.state_digest{return Err(ReadFailure::mismatch("why_save_origin"));}
        Ok(())
    }

    fn examine_candidate(&self,package:&Package,entry:&'static str)->Result<Game,ReadFailure>{
        let m=&package.manifest;
        self.check_identity(m).map_err(|e|save_rejection(entry,"identity",e))?;
        self.slot(&json!(m.slot)).map_err(|e|save_rejection(entry,"slot",e))?;
        let raw=package.raw(&CODECS).ok_or_else(||save_rejection(entry,"block-decode",ReadFailure::corrupt("why_save_blocks")))?;
        let point=Game::from_blocks(&self.data,&raw).ok_or_else(||save_rejection(entry,"state-decode",CORRUPT))?;
        let fresh=self.check_checkpoint(point)
            .map_err(|stage|save_rejection(entry,stage,ReadFailure::corrupt("why_save_state")))?;
        // 清单与各块都要能由还原出的局面重新写出同样的字节。
        let repacked=self.pack(&fresh,m.slot).map_err(|e|save_rejection(entry,"reencode",e))?;
        if repacked.bytes()!=package.bytes(){return Err(save_rejection(entry,"reencode",CORRUPT.into()));}
        Ok(fresh)
    }

    // 只读查档。文件是导出的存档，目录是本地存档槽。核验与读档同一条路，不写任何东西。
    // 不核席位归属：查档的人不接管这一局。
    pub fn inspect(&self,path:&std::path::Path,mut out:impl std::io::Write)->Result<(),Box<dyn std::error::Error>>{
        let package=if path.is_dir(){
            let name=path.file_name().and_then(|n|n.to_str()).ok_or_else(||save_rejection("inspect","inspect-read",NO_SAVE))?;
            let slot=(0..self.slots).map(|n|Slot::new(std::path::Path::new(""),&self.layout,n,self.limit))
                .position(|s|s.is_named(name)).ok_or_else(||save_rejection("inspect","slot",SLOT))?;
            let root=path.parent().unwrap_or(std::path::Path::new(""));
            let package=Slot::new(root,&self.layout,slot as i64,self.limit).read(&self.layout.manifest)
                .map_err(|e|save_rejection("inspect","inspect-read",ReadFailure::from(e).code))?;
            if package.manifest.slot!=slot as i64{return Err(save_rejection("inspect","slot",CORRUPT).into());}
            package
        }else{
            if std::fs::metadata(path).map_err(|e|save_rejection("inspect","inspect-read",e))?.len()>self.limit{
                return Err(save_rejection("inspect","package-size",SIZE).into());
            }
            let bytes=std::fs::read(path).map_err(|e|save_rejection("inspect","inspect-read",e))?;
            Package::parse(&bytes).ok_or_else(||save_rejection("inspect","package-header",CORRUPT))?
        };
        let game=self.examine(&package,"inspect").map_err(|e|e.code)?;
        serde_json::to_writer(&mut out,&package.manifest)?;
        out.write_all(b"\n")?;
        serde_json::to_writer(&mut out,&game)?;
        out.write_all(b"\n")?;
        Ok(out.flush()?)
    }

    fn slot(&self, v: &Value) -> Result<i64, &'static str> {
        v.as_i64().filter(|n| (0..self.slots).contains(n)).ok_or(SLOT)
    }

    fn ready(game:Game)->Result<Game,ReadFailure>{
        if Self::playable(&game){Ok(game)}else{Err(ReadFailure::incompatible("why_save_halted"))}
    }

    fn read_slot<T>(&self,at:&Slot<'_>,slot:i64,backup:bool,inspect:impl Fn(Package)->Result<T,ReadFailure>)
        ->Result<(T,bool),ReadFailure>{
        let read=|name:&str|{
            let package=at.read(name)?;
            if package.manifest.slot!=slot{return Err(ReadFailure::corrupt("why_save_slot"));}
            inspect(package)
        };
        let result=match read(&self.layout.manifest){
            Err(primary) if backup&&primary.recoverable=>read(&self.layout.prev_manifest)
                .map(|v|(v,true)).map_err(|other|{
                    // 主档缺失时保留原协议码，同时说明备份为何也读不了。
                    if primary.code==NO_SAVE{ReadFailure{code:NO_SAVE,..other}}else{primary}
                }),
            result=>result.map(|v|(v,false)),
        };
        result.map_err(|e|{
            if e.code!=NO_SAVE||e.reason!=NO_SAVE{return e;}
            match at.unlisted_fragments(){
                Ok(true)=>ReadFailure{code:NO_SAVE,..ReadFailure::from(Unreadable::Incomplete)},
                Ok(false)=>e,
                Err(problem)=>ReadFailure::from(problem),
            }
        })
    }

    fn slot_info(&self,slot:i64,live:&std::cell::OnceCell<Option<String>>)->Value{
        let at=Slot::new(&self.root,&self.layout,slot,self.limit);
        let inspect=|package:Package|{
            let minute=if let Some((_,minute))=self.verified.get(&slot).filter(|(v,_)|*v==digest(package.bytes())){
                *minute
            }else{Self::ready(self.unpack(&package,"restore")?)?.minute};
            let current=minute==self.game.minute && live.get_or_init(||
                self.pack(&self.game,slot).ok().map(|p|p.manifest.merkle_root)
            ).as_ref()==Some(&package.manifest.merkle_root);
            Ok((minute,current))
        };
        let clock=|(minute,current):(i64,bool),previous:bool|json!({"current":current,"day":minute/self.data.day,"minuteOfDay":minute%self.data.day,"previous":previous});
        match self.read_slot(&at,slot,true,inspect){
            Ok((minute,previous))=>clock(minute,previous),
            Err(e)=>json!({"code":e.code,"reason":e.reason}),
        }
    }

    fn storage(&mut self, route: &str, body: &Value) -> Result<Value, &'static str> {
        let op = if route == "menu" {
            let fields=if body["save"]=="save"{
                3+usize::from(body.get("replaceDigest").is_some())+usize::from(body.get("guardBackup").is_some())
            }else{3};
            if body.as_object().is_none_or(|o| o.len()!=fields) || body.get("saveSlot").is_none() { return Err(FORMAT); }
            body["save"].as_str().ok_or(FORMAT)?
        } else { route };
        let slot = self.slot(&body[if route == "menu" { "saveSlot" } else { "slot" }])?;
        let at=Slot::new(&self.root,&self.layout,slot,self.limit);
        let mut previous=false;
        let clock = match op {
            "save" | "save_import" | RECOVER_IMPORT => {
                let loaded = if op != "save" {
                    match self.decode_import(body["bytes"].as_str().ok_or(CORRUPT)?,"import").and_then(Self::ready){
                        Ok(game)=>Some(game),
                        Err(e)=>return Ok(e.reply()),
                    }
                } else { None };
                let source = loaded.as_ref().unwrap_or(&self.game);
                let started=std::time::Instant::now();
                let entry=if loaded.is_some(){"import"}else{"save"};
                self.check_live_state(source).map_err(|stage|save_rejection(entry,stage,CORRUPT))?;
                if self.metrics{eprintln!("INVARIANTS minute={} elapsed={:?}",source.minute,started.elapsed());}
                let package=self.pack(source,slot).map_err(|e|save_rejection(entry,"save-pack",e))?;
                // 确认绑定到槽号、原清单和块内容。换档后绝不沿用先前的答复。
                let consent=body.get("replaceDigest").and_then(Value::as_str);
                let usable_backup=||at.read(&self.layout.prev_manifest).is_ok_and(|p|
                    p.manifest.slot==slot&&self.unpack(&p,"restore").is_ok_and(|g|Self::playable(&g)));
                let old=match self.read_slot(&at,slot,false,|old|{
                    if !self.verified.get(&slot).is_some_and(|(v,_)|*v==digest(old.bytes())){
                        Self::ready(self.unpack(&old,"restore")?)?;
                    }
                    Ok(old)
                }){
                    Ok((p,_)) if consent.is_none()=>Some(p),
                    Ok(_)=>return Ok(ReadFailure::incompatible("why_save_changed").reply()),
                    Err(e)=>{
                        let key=match at.replacement_key(slot){
                            Ok(key)=>key,
                            Err(problem)=>return Ok(ReadFailure::from(problem).reply()),
                        };
                        // 旧客户端损坏主档后的保存仍可修复坏块。网页在动笔前要求提示可读的备份。
                        let previous=e.recoverable&&usable_backup();
                        let recover=previous&&e.reason!="why_save_slot"&&body["guardBackup"]!=true&&consent.is_none();
                        if !recover&&consent!=key.as_deref(){
                            let mut reply=if consent.is_some(){ReadFailure::incompatible("why_save_changed").reply()}else{e.reply()};
                            if let Some(current)=key{reply["replaceDigest"]=json!(current);}
                            reply["replacePrevious"]=json!(previous);
                            return Ok(reply);
                        }
                        // 空格可直接写。坏档或不兼容档不参与正常轮换，不挤掉能救回来的上一份。
                        None
                    }
                };
                // 离线比较压缩器用的未压缩规范包。只在诊断时打开，写不成不影响存档。
                if let Some(dump)=std::env::var_os("COUNTY_DUMP_RAW_SAVE"){
                    if let Err(e)=std::fs::write(&dump,package.bytes()){eprintln!("SAVE raw dump: {e}");}
                }
                let minute=source.minute;
                let verified=(digest(package.bytes()),minute);
                let receipt=loaded.as_ref().map(|_|{
                    let backup=old.is_some()||usable_backup();
                    json!({"result":"ok","save":{"slot":slot,"clockMinute":minute},
                        "facts":{"written":true,"backupAvailable":backup,"switched":op==RECOVER_IMPORT}})
                });
                if receipt.as_ref().is_some_and(|v|!valid(&self.d.wire,"reply-result-v1",v)){
                    return Ok(json!({"result":"error","code":FAULT}));
                }
                if at.write(&package,old.as_ref().map(|p|&p.manifest)).is_err(){
                    save_rejection(entry,"save-write",());
                    // 清单改名后的目录同步也可能失败，不能声称从未写入。
                    if loaded.is_some(){
                        return Ok(json!({"result":"rejected","code":"E-SAVE-WRITE-FAIL",
                            "facts":{"slot":slot,"written":"unknown","backupAvailable":"unknown","switched":false}}));
                    }
                    return Err("E-SAVE-WRITE-FAIL");
                }
                self.verified.insert(slot,verified);
                // 落盘后只接管已经完整核过的候选。异常仍走 dispatch 的隔离，保留写入回执。
                if let Some(mut reply)=receipt{
                    if let Some(restored)=loaded.filter(|_|op==RECOVER_IMPORT){
                        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(||self.adopt(restored))).is_err(){
                            reply["result"]=json!("error");
                            reply["code"]=json!(FAULT);
                        }
                    }
                    return Ok(reply);
                }
                minute
            }
            "load" | "save_export" => {
                let (package,restored)=match self.read_slot(&at,slot,op=="load",|p|{
                    let game=Self::ready(self.unpack(&p,"restore")?)?;
                    Ok((p,game))
                }){
                    Ok((result,used))=>{previous=used;result},
                    Err(e)=>return Ok(e.reply()),
                };
                if !previous && Self::playable(&restored){self.verified.insert(slot,(digest(package.bytes()),restored.minute));}
                if op == "save_export" { return Ok(json!({"bytes":save::to_base64(&package.bytes())})); }
                self.adopt(restored);
                self.game.minute
            }
            _ => return Err(FORMAT),
        };
        let mut save=json!({"slot":slot,"clockMinute":clock});
        if previous{
            save["previous"]=json!(true);
            save["day"]=json!(clock/self.data.day);
            save["minuteOfDay"]=json!(clock%self.data.day);
            // 只比较同槽最后一次核验成功的时刻。损坏清单、当前游戏及进程重启后的初始钟均不能作依据。
            if let Some((_,latest))=self.verified.get(&slot).filter(|(_,t)|*t>=clock){
                save["rollbackMinutes"]=json!(latest-clock);
            }
        }
        Ok(json!({"result":"ok","save":save}))
    }
}

type Table = serde_json::Map<String, Value>;

#[cfg(test)]
mod health;
#[cfg(test)]
mod save_v2;
#[cfg(test)]
mod save_reasons;
#[cfg(test)]
mod second_push_013b;
#[cfg(test)]
mod spawn;
#[cfg(test)]
mod threads;
