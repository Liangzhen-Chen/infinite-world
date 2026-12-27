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
// 仅宿主在重建连接时使用。网页仍只提交 save_import 的 slot 和 bytes。
const RECOVER_IMPORT:&str="recoverImport";
type Rpc = Result<Value, (i32, &'static str)>;
const CODECS:[&dyn SaveCodec;1]=[&IdentityCodec];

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
                        Ok(v) if route == "save_export" => return Ok(v),
                        Ok(v) => v,
                        Err(code) => rejected(code)
                    }
                } else if body["payload"] == "ui" {
                    let mut screen=self.game.snapshot_as(&self.data, &self.d.initial.opening, body,seat);
                    if body["panel"]=="save"&&screen["result"]=="ok"{
                        screen["saveInfo"]=Value::Array((0..self.slots).map(|slot|self.slot_info(slot)).collect());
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
        if let Some(root)=std::env::var_os("COUNTY_STREET_CAPTURE") {
            if params["route"]=="menu" && matches!(method,"snapshot"|"act") {
                if self.capture_menu(&PathBuf::from(root),method,&params,&result).is_err(){
                    eprintln!("Street capture write failed");
                }
            }
        }
        Ok(result)
    }

    // Diagnostic branch only. The browser's real menu requests and responses remain unchanged.
    // Never use the player's slots. Check the canonical blocks on either side of the capture.
    fn capture_menu(&self,root:&std::path::Path,method:&str,params:&Value,result:&Value)->std::io::Result<()>{
        use std::io::Write;
        let game=&self.game;
        if root.join("complete").exists(){return Ok(());}
        let marker=root.join("listed");
        let was=marker.exists();
        let listed=game.offers().keys().any(|key|game.offers().get(key)
            .is_some_and(|o|o.party.is_none() && game.seats.contains(&o.maker)));
        if listed && !was {std::fs::write(&marker,[])?;}
        let mut row=json!({"method":method,"params":params,"minute":game.minute,"seq":game.seq(),
            "result":result["result"],"code":result["code"],"elapsed":result["advancedMinutes"],
            "stop":result["stoppedByWatch"],"listed":listed});
        if listed || was {
            if method=="act" {
                match self.pack(game,0) {
                    Ok(p)=>{
                        let name=format!("{}-{}.save",game.minute,game.seq());
                        let bytes=p.bytes();
                        std::fs::write(root.join(&name),&bytes)?;
                        row["file"]=json!(name);
                        row["world"]=json!(p.manifest.save_digest);
                        row["rules"]=json!(p.manifest.engine_rules_digest);
                        row["sameBytes"]=json!(self.pack(game,0).is_ok_and(|q|q.bytes()==bytes));
                    },
                    Err(e)=>row["captureError"]=json!(e)
                }
            }else{
                row["snapshot"]=json!({"offers":result["offers"],"here":result["here"],"now":result["now"],
                    "people":result["scene"]["people"],"self":result["self"]["subject"],
                    "accounts":result["self"]["accounts"],"stateSeq":result["stateSeq"]});
            }
        }
        let mut file=std::fs::OpenOptions::new().create(true).append(true).open(root.join("menu.jsonl"))?;
        writeln!(file,"{row}")?;
        if was && !listed && method=="snapshot" {std::fs::write(root.join("complete"),[])?;}
        Ok(())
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
        let overhead = json!({"slot":self.slots,"bytes":""}).to_string().len() as u64;
        if (package.bytes().len() as u64).div_ceil(3) * 4 + overhead > self.limit { return Err(SIZE); }
        Ok(package)
    }
    fn format(&self)->&str{self.d.wire["exportFormat"].as_str().unwrap_or_default()}

    fn restore(&self, text: &str) -> Result<Game, &'static str> {
        // 候选局面只借用静态数据。候选解码/核验的异常不能污染正在玩的世界。
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(||self.restore_candidate(text)))
            .unwrap_or(Err(CORRUPT))
    }

    fn restore_candidate(&self, text: &str) -> Result<Game, &'static str> {
        if text.len() as u64 > self.limit { return Err(SIZE); }
        self.unpack(&Package::parse(&save::from_base64(text).ok_or(CORRUPT)?).ok_or(CORRUPT)?)
    }

    // 读档的唯一入口。身份、摘要、局面与重编码逐项核过才交出局面，另核席位是否归本会话。
    fn unpack(&self,package:&Package)->Result<Game,&'static str>{
        let fresh=self.examine(package)?;
        if fresh.birth.is_none()&&fresh.seats!=self.controls||fresh.birth.is_some()&&!self.controls.is_empty(){return Err(CORRUPT);}
        Ok(fresh)
    }

    fn examine(&self,package:&Package)->Result<Game,&'static str>{
        // 槽文件、旧档备份与外部导入共用候选核验，任何候选失败都不改活动世界。
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(||self.examine_candidate(package)))
            .unwrap_or(Err(CORRUPT))
    }

    fn examine_candidate(&self,package:&Package)->Result<Game,&'static str>{
        let m=&package.manifest;
        if m.format!=self.format(){return Err(CORRUPT);}
        if m.engine_version!=env!("CARGO_PKG_VERSION")||m.engine_rules_digest!=save::engine_rules_digest()
            ||m.data_packs_digest!=self.d.manifest.world_digest||m.day0!=self.d.manifest.state_digest||m.seed!=self.d.manifest.seed{
            return Err(MISMATCH);
        }
        self.slot(&json!(m.slot))?;
        let raw=package.raw(&CODECS).ok_or(CORRUPT)?;
        let fresh=self.checked_state(Game::from_blocks(&self.data,&raw).ok_or(CORRUPT)?)?;
        // 清单与各块都要能由还原出的局面重新写出同样的字节。
        if self.pack(&fresh,m.slot)?.bytes()!=package.bytes(){return Err(CORRUPT);}
        Ok(fresh)
    }

    // 只读查档。文件是导出的存档，目录是本地存档槽。核验与读档同一条路，不写任何东西。
    // 不核席位归属：查档的人不接管这一局。
    pub fn inspect(&self,path:&std::path::Path,mut out:impl std::io::Write)->Result<(),Box<dyn std::error::Error>>{
        let package=if path.is_dir(){
            let name=path.file_name().and_then(|n|n.to_str()).ok_or(NO_SAVE)?;
            let slot=(0..self.slots).map(|n|Slot::new(std::path::Path::new(""),&self.layout,n,self.limit)).position(|s|s.is_named(name)).ok_or(SLOT)?;
            let root=path.parent().unwrap_or(std::path::Path::new(""));
            let package=Slot::new(root,&self.layout,slot as i64,self.limit).read(&self.layout.manifest).map_err(refusal)?;
            if package.manifest.slot!=slot as i64{return Err(CORRUPT.into());}
            package
        }else{
            if std::fs::metadata(path)?.len()>self.limit{return Err(SIZE.into());}
            Package::parse(&std::fs::read(path)?).ok_or(CORRUPT)?
        };
        let game=self.examine(&package)?;
        serde_json::to_writer(&mut out,&package.manifest)?;
        out.write_all(b"\n")?;
        serde_json::to_writer(&mut out,&game)?;
        out.write_all(b"\n")?;
        Ok(out.flush()?)
    }

    fn slot(&self, v: &Value) -> Result<i64, &'static str> {
        v.as_i64().filter(|n| (0..self.slots).contains(n)).ok_or(SLOT)
    }

    fn read_slot(&self,at:&Slot<'_>,name:&str,slot:i64)->Result<(Package,Game),&'static str>{
        let package=at.read(name).map_err(refusal)?;
        if package.manifest.slot!=slot{return Err(CORRUPT);}
        let game=self.unpack(&package)?;
        Ok((package,game))
    }

    fn slot_info(&self,slot:i64)->Value{
        let at=Slot::new(&self.root,&self.layout,slot,self.limit);
        let inspect=|name:&str|{
            let package=at.read(name).map_err(refusal)?;
            if package.manifest.slot!=slot{return Err(CORRUPT);}
            if let Some((_,minute))=self.verified.get(&slot).filter(|(v,_)|*v==digest(package.bytes())){
                return Ok(*minute);
            }
            self.unpack(&package).map(|game|game.minute)
        };
        let clock=|minute:i64,previous:bool|json!({"day":minute/self.data.day,"minuteOfDay":minute%self.data.day,"previous":previous});
        match inspect(&self.layout.manifest){
            Ok(minute)=>clock(minute,false),
            Err(code @ (NO_SAVE|CORRUPT))=>match inspect(&self.layout.prev_manifest){
                Ok(minute)=>clock(minute,true),
                Err(other)=>json!({"code":if code==NO_SAVE{other}else{code}}),
            },
            Err(code)=>json!({"code":code}),
        }
    }

    fn storage(&mut self, route: &str, body: &Value) -> Result<Value, &'static str> {
        let op = if route == "menu" {
            if body.as_object().is_none_or(|o| o.len() != 3) || body.get("saveSlot").is_none() { return Err(FORMAT); }
            body["save"].as_str().ok_or(FORMAT)?
        } else { route };
        let slot = self.slot(&body[if route == "menu" { "saveSlot" } else { "slot" }])?;
        let at=Slot::new(&self.root,&self.layout,slot,self.limit);
        let mut previous=false;
        let clock = match op {
            "save" | "save_import" | RECOVER_IMPORT => {
                let loaded = if op != "save" {
                    Some(self.restore(body["bytes"].as_str().ok_or(CORRUPT)?)?)
                } else { None };
                let source = loaded.as_ref().unwrap_or(&self.game);
                if loaded.is_some() && !Self::playable(source){return Err(CORRUPT);}
                let started=std::time::Instant::now();
                self.validate_state(source)?;
                if self.metrics{eprintln!("INVARIANTS minute={} elapsed={:?}",source.minute,started.elapsed());}
                let package=self.pack(source,slot)?;
                // 离线比较压缩器用的未压缩规范包。只在诊断时打开，写不成不影响存档。
                if let Some(dump)=std::env::var_os("COUNTY_DUMP_RAW_SAVE"){
                    if let Err(e)=std::fs::write(&dump,package.bytes()){eprintln!("SAVE raw dump: {e}");}
                }
                // 常规覆盖只比整包摘要。冷启动或外部替换时，不能让未知旧档挤掉可用备份。
                let old=at.read(&self.layout.manifest).ok().filter(|old|
                    self.verified.get(&slot).is_some_and(|(v,_)|*v==digest(old.bytes()))
                        ||old.manifest.slot==slot&&self.unpack(old).is_ok_and(|g|Self::playable(&g)));
                let minute=source.minute;
                let verified=(digest(package.bytes()),minute);
                let receipt=loaded.as_ref().map(|_|{
                    // 无可轮换的主档时，只有核过原备份才能说它可用。
                    let backup=old.is_some() || self.read_slot(&at,&self.layout.prev_manifest,slot)
                        .is_ok_and(|(_,g)|Self::playable(&g));
                    json!({"result":"ok","save":{"slot":slot,"clockMinute":minute},
                        "facts":{"written":true,"backupAvailable":backup,"switched":op==RECOVER_IMPORT}})
                });
                if receipt.as_ref().is_some_and(|v|!valid(&self.d.wire,"reply-result-v1",v)){
                    return Ok(json!({"result":"error","code":FAULT}));
                }
                if at.write(&package,old.as_ref().map(|p|&p.manifest)).is_err(){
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
                let (package,restored)=match self.read_slot(&at,&self.layout.manifest,slot){
                    Err(code @ (NO_SAVE|CORRUPT)) if op=="load"=>{
                        previous=true;
                        self.read_slot(&at,&self.layout.prev_manifest,slot).map_err(|_|code)?
                    }
                    other=>other?,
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

fn refusal(why:Unreadable)->&'static str{match why{Unreadable::Missing=>NO_SAVE,Unreadable::Corrupt=>CORRUPT}}

type Table = serde_json::Map<String, Value>;

#[cfg(test)]
mod health;
#[cfg(test)]
mod save_v2;
#[cfg(test)]
mod second_push_013b;
#[cfg(test)]
mod spawn;
#[cfg(test)]
mod threads;
