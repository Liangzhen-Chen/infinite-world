use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{collections::{BTreeMap,BTreeSet}, fs, path::Path};

pub fn digest(input: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(input))
}

type Error = Box<dyn std::error::Error>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Manifest {
    schema: String,
    version: u32,
    wire_version: u32,
    pub seed: i64,
    pub world_digest: String,
    pub state_digest: String,
}

#[derive(Deserialize)]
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

// 与离线器共用路径顺序和原始字节口径，包含未列入规则表的显示与烘焙数据。
fn collect(root: &Path, dir: &Path, files: &mut BTreeMap<String, String>) -> Result<(), Error> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        let path = entry.path();
        if kind.is_dir() {
            collect(root, &path, files)?;
        } else if kind.is_file() {
            let name = path.strip_prefix(root)?.to_str().ok_or("invalid world path")?;
            files.insert(name.replace('\\', "/"), digest(fs::read(path)?));
        } else {
            return Err("non-regular world file".into());
        }
    }
    Ok(())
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
    pub fn load(root: &Path, snapshot: &Path) -> Result<Self, Error> {
        let manifest: Manifest = serde_json::from_slice(&fs::read(snapshot.join("manifest.json"))?)?;
        let wire = json(&root.join("schema/wire-v1.json"))?;
        if manifest.schema != "county-day0" || manifest.version != 1 || manifest.wire_version != 1
            || wire["version"] != manifest.wire_version {
            return Err("unsupported Day-0 or wire schema".into());
        }
        let mut files = BTreeMap::new();
        collect(root, root, &mut files)?;
        let listing: String = files.iter().map(|(path, hash)| format!("{hash}  {path}\n")).collect();
        if digest(listing) != manifest.world_digest {
            return Err("world digest mismatch".into());
        }
        let mut rules = BTreeMap::new();
        let registry = json(&root.join("rules/registry.json"))?;
        for row in registry["rows"].as_array().ok_or("missing registry")? {
            let code = row["code"].as_str().ok_or("missing code")?;
            let path = root.join("rules").join(row["file"].as_str().ok_or("missing file")?);
            if rules.insert(code.to_owned(), json(&path)?).is_some() {
                return Err("duplicate rule table".into());
            }
        }
        let bytes = fs::read(snapshot.join("state.json"))?;
        if digest(&bytes) != manifest.state_digest {
            return Err("Day-0 state digest mismatch".into());
        }
        let initial: Opening = serde_json::from_slice(&bytes)?;
        if initial.opening.is_empty() || rule(&rules, "gen", "worldSeed")? != &manifest.seed
            || initial.state["genesis"]["worldSeed"] != manifest.seed {
            return Err("invalid opening or world seed".into());
        }
        // bakePlaceTree 的 parentOf 包括根和全部地点行，范围大于本县可出生地点。
        let places=json(&root.join("ontology/dimensions/place.json"))?;
        let place_rows=places["rows"].as_object().ok_or("missing place rows")?.keys().cloned().collect();
        Ok(Self { manifest, initial, rules, wire, place_rows })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn real_genesis() -> Result<(), Error> {
        let d = Day0::load(Path::new("../world"), Path::new("target/day0"))?;
        assert_eq!(d.initial.state["genesis"]["openingMinute"], d.initial.state["genesis"]["genesisMinute"]);
        assert!(d.initial.state["genesis"]["openingMinute"].is_i64());
        Ok(())
    }
}
