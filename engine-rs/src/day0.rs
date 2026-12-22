mod bake;
mod compile;
#[cfg(test)]
mod capacity;
mod stock;
mod population;
mod grid;
mod catalog;
mod places;
mod world;
mod physiology;
use serde::{Deserialize,Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{collections::{BTreeMap,BTreeSet}, fs, path::{Path,PathBuf}};

pub fn digest(input: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(input))
}

type Error = Box<dyn std::error::Error>;

#[derive(Deserialize,Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Manifest {
    schema: String,
    version: u32,
    wire_version: u32,
    pub seed: i64,
    pub world_digest: String,
    pub state_digest: String,
}

#[derive(Deserialize,Serialize)]
#[serde(deny_unknown_fields)]
pub struct Opening {
    pub opening: Vec<Value>,
    pub state: Value,
    pub county: Value,
}

pub struct Day0 {
    pub manifest: Manifest,
    pub initial: Opening,
    pub rules: BTreeMap<String, Value>,
    pub place_rows: BTreeSet<String>,
    pub wire: Value,
}

fn json_files(dir:&Path)->Result<Vec<PathBuf>,Error>{
    let mut files=Vec::new();
    for entry in fs::read_dir(dir)?{
        let path=entry?.path();
        if path.extension().is_some_and(|e|e=="json"){files.push(path);}
    }
    files.sort();
    Ok(files)
}

// 与加载入口共用文件枚举。离线源件和展示词表不参与模拟身份。
fn world_digest(root:&Path)->Result<String,Error>{
    let mut paths=json_files(&root.join("ontology/dimensions"))?;
    paths.extend(json_files(&root.join("actions"))?);
    paths.extend(["schema/wire-v1.json","rules/registry.json","bake/grid-w0.json",
        "geo/biomes.json","ontology/state-owners.d/social.json","ontology/state-owners.d/act.json"]
        .map(|p|root.join(p)));
    let registry=json(&root.join("rules/registry.json"))?;
    for row in registry["rows"].as_array().ok_or("missing registry")?{
        paths.push(root.join("rules").join(row["file"].as_str().ok_or("missing file")?));
    }
    let mut files=BTreeMap::new();
    for path in paths{
        let name=path.strip_prefix(root)?.to_str().ok_or("invalid world path")?.replace('\\',"/");
        files.insert(name,digest(fs::read(path)?));
    }
    Ok(digest(files.iter().map(|(path,hash)|format!("{hash}  {path}\n")).collect::<String>()))
}

fn json(path: &Path) -> Result<Value, Error> {
    Ok(serde_json::from_slice(&fs::read(path)?)?)
}

pub fn rule<'a>(rules: &'a BTreeMap<String, Value>, table: &str, key: &str) -> Result<&'a Value, Error> {
    rules.get(table).and_then(|doc| doc["rows"].as_array())
        .and_then(|rows| rows.iter().find(|r| r["key"] == key))
        .and_then(|r| r.get("value")).ok_or_else(|| format!("missing {table}.{key}").into())
}

impl Day0 {
    pub fn build(root:&Path,snapshot:&Path)->Result<(),Error>{
        let mut day=Self::read(root,None)?;
        let bytes=serde_json::to_vec(&day.initial)?;
        crate::data::County::take(&mut day)?;
        fs::create_dir_all(snapshot)?;
        fs::write(snapshot.join("state.json"),bytes)?;
        fs::write(snapshot.join("manifest.json"),serde_json::to_vec(&day.manifest)?)?;
        Ok(())
    }

    pub fn load(root:&Path,snapshot:&Path)->Result<Self,Error>{
        Self::read(root,snapshot.try_exists()?.then_some(snapshot))
    }

    fn read(root:&Path,snapshot:Option<&Path>)->Result<Self,Error>{
        let wire = json(&root.join("schema/wire-v1.json"))?;
        let world_digest=world_digest(root)?;
        let (registry,rules)=load_rules(root)?;
        let (manifest,initial)=if let Some(snapshot)=snapshot{
            let manifest:Manifest=serde_json::from_slice(&fs::read(snapshot.join("manifest.json"))?)?;
            if manifest.world_digest!=world_digest{return Err("world digest mismatch：世界数据已变更，请在仓库根目录执行 npm run day0，再运行 npm start".into());}
            let bytes=fs::read(snapshot.join("state.json"))?;
            if digest(&bytes)!=manifest.state_digest{return Err("Day-0 state digest mismatch：开局缓存已损坏，请在仓库根目录执行 npm run day0".into());}
            (manifest,serde_json::from_slice(&bytes)?)
        }else{
            let world=world::World::read(root,&rules)?;
            let initial=world.compile(root,&registry)?;
            let state_digest=digest(serde_json::to_vec(&initial)?);
            (Manifest{schema:"county-day0".into(),version:1,wire_version:1,world_digest,state_digest,seed:world.seed},initial)
        };
        if manifest.schema!="county-day0"||manifest.version!=1||manifest.wire_version!=1||wire["version"]!=manifest.wire_version{
            return Err("unsupported Day-0 or wire schema".into());
        }
        if initial.opening.is_empty() || rule(&rules, "gen", "worldSeed")? != &manifest.seed
            || initial.state["genesis"]["worldSeed"] != manifest.seed {
            return Err("invalid opening or world seed".into());
        }
        // 全部地点行包括根和非出生地。
        let places=json(&root.join("ontology/dimensions/place.json"))?;
        let place_rows=places["rows"].as_object().ok_or("missing place rows")?.keys().cloned().collect();
        Ok(Self { manifest, initial, rules, wire, place_rows })
    }
}

#[cfg(test)]
impl Day0 {
    pub(crate) fn opening_roster(&self,root:&Path)->(BTreeSet<String>,BTreeSet<String>){
        use world::*;
        let world=World::read(root,&self.rules).unwrap();
        let mut roster=BTreeSet::new();
        let mut children=BTreeSet::new();
        let seats:BTreeSet<_>=obj(world.table("org")).values().filter_map(|org|{
            let kind=org["orgKind"].as_str()?;
            (world.vocab("orgkind")[kind]["settlement"]==true).then(||text(&org["seat"]))
        }).collect();
        let places=world.table("place");
        for (id,row) in obj(world.table("person")){
            let Some(home)=row["homePlace"].as_str() else{continue};
            // 先追地点来源，再沿行政上级查最邻近的聚落。不能仅沿 parent 数人。
            let seat=world.chain(home).into_iter().find_map(|mut p|{
                let mut visited=BTreeSet::new();
                while !seats.contains(p){
                    assert!(visited.insert(p));
                    p=places[p]["originSite"].as_str()?;
                }
                Some(p)
            });
            if !seat.is_some_and(|s|places[s]["genOpen"]==true){continue;}
            roster.insert(id.clone());
            if !world.adult(&world.instantiate(id,row,text(&row["species"]))){children.insert(id.clone());}
        }
        (roster,children)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn real_genesis() -> Result<(), Error> {
        let d = Day0::load(Path::new("../world"), Path::new("target/day0"))?;
        let rebuilt=Day0::read(Path::new("../world"),None)?;
        assert_eq!(rebuilt.manifest.world_digest,d.manifest.world_digest);
        assert_eq!(rebuilt.manifest.state_digest,d.manifest.state_digest);
        assert_eq!(d.initial.state["genesis"]["openingMinute"], d.initial.state["genesis"]["genesisMinute"]);
        assert!(d.initial.state["genesis"]["openingMinute"].is_i64());
        Ok(())
    }
}

pub(crate) fn draw(seed:i64,digits:usize,stream:&str,subject:&str,at:i64,site:&str)->(u128,u128){
    let key = digest(format!("{}|{stream}|{subject}|{at}|{site}", seed));
    let raw = digest(format!("{key}|0"));
    let size = digits;
    (u128::from_str_radix(&raw[..size], 16).unwrap(), 1u128 << (4 * size))
}

fn load_rules(root:&Path)->Result<(Value,BTreeMap<String,Value>),Error>{
        let mut rules = BTreeMap::new();
        let registry = json(&root.join("rules/registry.json"))?;
        for row in registry["rows"].as_array().ok_or("missing registry")? {
            let code = row["code"].as_str().ok_or("missing code")?;
            let path = root.join("rules").join(row["file"].as_str().ok_or("missing file")?);
            if rules.insert(code.to_owned(), json(&path)?).is_some() {
                return Err("duplicate rule table".into());
            }
        }
        Ok((registry,rules))
}
