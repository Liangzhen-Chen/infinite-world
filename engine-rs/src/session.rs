use crate::{data::County, day0::{Day0, digest, rule}, game::Game, wire::{rejected, valid}};
use serde_json::{json, Value};
#[cfg(test)]
mod digestion;
#[cfg(test)]
mod negotiation;
mod checkpoint;
use std::{fs, io::Write, path::PathBuf};

const FORMAT: &str = "E-WIRE-ENVELOPE";
const CORRUPT: &str = "E-SAVE-SHARD-DIGEST";
const MISMATCH: &str = "E-SAVE-RULES-MISMATCH";
const SIZE: &str = "E-SAVE-IMPORT-SIZE";
const SLOT: &str = "E-SAVE-SLOT-INVALID";
const NO_SAVE: &str = "E-SAVE-EMPTY";
type Rpc = Result<Value, (i32, &'static str)>;

pub struct Session {
    d: Day0,
    data: County,
    game: Game,
    slots: i64,
    limit: u64,
    root: PathBuf,
}

impl Session {
    pub fn open(mut d: Day0, root: PathBuf) -> Result<Self, Box<dyn std::error::Error>> {
        let data = County::take(&mut d)?;
        let slots = rule(&d.rules, "host", "saveSlotCount")?.as_i64().ok_or(SLOT)?;
        let limit = rule(&d.rules, "host", "saveImportMaxBytes")?.as_u64().ok_or(SIZE)?;
        if slots <= 0 || limit == 0 { return Err("invalid host limits".into()); }
        Ok(Self {game: Game::new(&data), d, data, root, slots, limit})
    }

    pub fn contract(&self) -> Value {
        let kernel: Table = self.d.rules["kernelConstants"]["rows"].as_array().unwrap().iter()
            .map(|row| (row["key"].as_str().unwrap().to_owned(), row["value"].clone())).collect();
        json!({"wire":self.d.wire,"kernelConstants":kernel,"maxBodyBytes":self.limit})
    }

    pub fn dispatch(&mut self, method: &str, params: Value) -> Rpc {
        let bad = (-32602, "Invalid params");
        let result = match method {
            "snapshot" | "act" => {
                let route = params["route"].as_str().ok_or(bad)?;
                let body = &params["body"];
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
                    match self.storage(route, body) {
                        Ok(v) if route == "save_export" => return Ok(v),
                        Ok(v) => v,
                        Err(code) => rejected(code)
                    }
                } else if body["payload"] == "ui" {
                    self.game.snapshot(&self.data, &self.d.initial.opening, body)
                } else if body["payload"] == "report" {
                    if self.data.errors.iter().any(|id| body["code"] == *id) { json!({"result":"received"}) }
                    else { rejected(FORMAT) }
                } else if body.get("saveSlot").is_some() || (body.get("act").is_none() && body.get("actionId").is_none()) {
                    rejected(FORMAT)
                } else {
                    self.game.act(&self.data, &self.d.initial.opening, body)
                }
            }
            "step" => {
                let minutes = params["minutes"].as_i64().ok_or(bad)?;
                if !(1..=self.data.day).contains(&minutes) || params.as_object().is_none_or(|o| o.len()!=1) {
                    return Err(bad);
                }
                self.game.step(&self.data, minutes)
            }
            _ => return Err((-32601, "Method not found")),
        };
        if !valid(&self.d.wire, "reply-result-v1", &result) {
            eprintln!("wire-v1 reply validation failed for {method} at minute {}",self.game.minute);
            for (key,v) in result.as_object().unwrap(){
                let piece=json!({"result":result["result"],(key):v});
                if !valid(&self.d.wire, "reply-result-v1",&piece){eprintln!("invalid field {key}");}
            }
            return Err((-32603, "Invalid reply"));
        }
        Ok(result)
    }

    fn encode(&self, game: &Game, slot: i64) -> Result<String, &'static str> {
        let shard = serde_json::to_string(game).map_err(|_| CORRUPT)?;
        let hash = digest(&shard);
        let mut manifest = json!({"slot":slot, "clockMinute":game.minute, "version":env!("CARGO_PKG_VERSION"),
            "world": self.d.manifest.world_digest, "day0":self.d.manifest.state_digest,
            "seed":self.d.manifest.seed,"shardDigests":{"state":hash}});
        let mut shards=json!({(hash):shard});
        if let Some(point)=&game.checkpoint{
            let key=digest(point);
            manifest["shardDigests"]["halt"]=json!(key);
            shards[&key]=json!(point);
        }
        let package = json!({"format":self.d.wire["exportFormat"],"manifest":manifest,"shards":shards});
        let text = package.to_string();
        let overhead = json!({"slot":self.slots,"bytes":""}).to_string().len() as u64;
        if (text.len() as u64).div_ceil(3) * 4 + overhead > self.limit { return Err(SIZE); }
        Ok(text)
    }

    fn restore(&self, text: &str) -> Result<Game, &'static str> {
        if text.len() as u64 > self.limit { return Err(SIZE); }
        let pack: Value = serde_json::from_str(text).map_err(|_| CORRUPT)?;
        let m = &pack["manifest"];
        if pack["format"] != self.d.wire["exportFormat"] { return Err(CORRUPT); }
        if m["version"] != env!("CARGO_PKG_VERSION") || m["world"] != self.d.manifest.world_digest
            || m["day0"] != self.d.manifest.state_digest || m["seed"] != self.d.manifest.seed {
            return Err(MISMATCH);
        }
        let slot = self.slot(&m["slot"])?;
        let hash = m["shardDigests"]["state"].as_str().ok_or(CORRUPT)?;
        let shard = pack["shards"][hash].as_str().ok_or(CORRUPT)?;
        if digest(shard) != hash { return Err(CORRUPT); }
        // 正常存档自创世复演。停机时先核停机刻的状态约束，再复演其后的输入。
        let persisted: Game = serde_json::from_str(shard).map_err(|_| CORRUPT)?;
        let mut fresh=if let Some(key)=m["shardDigests"].get("halt"){
            let name=key.as_str().ok_or(CORRUPT)?;
            let point=pack["shards"][name].as_str().ok_or(CORRUPT)?;
            if digest(point)!=name{return Err(CORRUPT);}
            self.halted(point,&persisted)?
        }else{Game::new(&self.data)};
        let start=fresh.inputs.len();
        for entry in &persisted.inputs[start..] {
            if let Some(n) = entry["step"].as_i64().filter(|n| (1..=self.data.day).contains(n)) {
                fresh.step(&self.data, n);
            } else if entry["payload"] == "act" && entry.get("save").is_none() && entry.get("saveSlot").is_none()
                && valid(&self.d.wire, "wire-up-menu-v1", entry) {
                fresh.act(&self.data, &self.d.initial.opening, entry);
            } else { return Err(CORRUPT); }
        }
        if self.encode(&fresh, slot)? != text { return Err(CORRUPT); }
        Ok(fresh)
    }

    fn slot(&self, v: &Value) -> Result<i64, &'static str> {
        v.as_i64().filter(|n| (0..self.slots).contains(n)).ok_or(SLOT)
    }

    fn storage(&mut self, route: &str, body: &Value) -> Result<Value, &'static str> {
        let op = if route == "menu" {
            if body.as_object().is_none_or(|o| o.len() != 3) || body.get("saveSlot").is_none() { return Err(FORMAT); }
            body["save"].as_str().ok_or(FORMAT)?
        } else { route };
        let slot = self.slot(&body[if route == "menu" { "saveSlot" } else { "slot" }])?;
        let path = self.root.join(format!("{slot}.json"));
        let clock = match op {
            "save" | "save_import" => {
                let loaded = if op == "save_import" {
                    Some(self.restore(body["bytes"].as_str().ok_or(CORRUPT)?)?)
                } else { None };
                let source = loaded.as_ref().unwrap_or(&self.game);
                let bytes = self.encode(source, slot)?;
                fs::create_dir_all(&self.root).map_err(|_| CORRUPT)?;
                let tmp = path.with_extension(format!("{}.tmp", std::process::id()));
                let mut file = fs::File::create_new(&tmp).map_err(|_| CORRUPT)?;
                let write = file.write_all(bytes.as_bytes()).and_then(|_| file.sync_all());
                drop(file);
                if write.and_then(|_| fs::rename(&tmp, path)).is_err() {
                    let _ = fs::remove_file(tmp);
                    return Err(CORRUPT);
                }
                source.minute
            }
            "load" | "save_export" => {
                let meta = fs::symlink_metadata(&path).map_err(|_| NO_SAVE)?;
                if !meta.is_file() || meta.len() > self.limit { return Err(CORRUPT); }
                let bytes = fs::read_to_string(path).map_err(|_| CORRUPT)?;
                let restored = self.restore(&bytes)?;
                if self.encode(&restored, slot)? != bytes { return Err(CORRUPT); }
                if op == "save_export" { return Ok(json!({"bytes":bytes})); }
                self.game = restored;
                self.game.minute
            }
            _ => return Err(FORMAT),
        };
        Ok(json!({"result":"ok","save":{"slot":slot,"clockMinute":clock}}))
    }
}

type Table = serde_json::Map<String, Value>;
