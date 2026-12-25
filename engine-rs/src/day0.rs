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
use std::{collections::{BTreeMap,BTreeSet}, fmt::Display, fs, path::{Path,PathBuf}};

pub fn digest(input: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(input))
}

type Error = Box<dyn std::error::Error>;

// 坏数据沿调用链逐层补上所在的表、对象和字段，读作「阶段: 表.对象: 字段: 原因」。
trait Context<T>{
    fn at(self,place:impl Display)->Result<T,Error>;
}
impl<T,E:Into<Error>> Context<T> for Result<T,E>{
    fn at(self,place:impl Display)->Result<T,Error>{self.map_err(|e|format!("{place}: {}",e.into()).into())}
}
fn ensure(ok:bool,reason:impl Display)->Result<(),Error>{
    if ok{Ok(())}else{Err(reason.to_string().into())}
}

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

// 创世实际读取的世界表，依次为目录、必备表、可缺表。新表接上读取方时在此登记，加载与摘要同时生效。
// 可缺表的读取方已经接好，正式世界尚未建表，放入即生效。
const TABLES:[(&str,&[&str],&[&str]);2]=[
    ("ontology/dimensions",&["_distributions","_effects","_units","_vocab","body_plan","facility_type","item","material",
        "org","person","place","recipe","skill","species","status"],&["culture","skill_group"]),
    ("actions",&["core"],&[]),
];

fn json_files(dir:&Path)->Result<Vec<PathBuf>,Error>{
    let (_,required,optional)=TABLES.iter().find(|(at,_,_)|dir.ends_with(at)).ok_or("unregistered world directory")?;
    let at=|name:&&str|dir.join(format!("{name}.json"));
    let mut files:Vec<_>=required.iter().map(at).collect();
    if let Some(path)=files.iter().find(|p|!p.is_file()){return Err(format!("missing world table {}",path.display()).into());}
    files.extend(optional.iter().map(at).filter(|p|p.is_file()));
    Ok(files)
}

// 与加载入口共用文件清单。未登记的草稿、离线源件和展示词表既不进世界，也不参与模拟身份。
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
    fs::read(path).map_err(Error::from).and_then(|bytes|Ok(serde_json::from_slice(&bytes)?)).at(path.display())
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
            let initial=world.compile(root,&registry).at("genesis")?;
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
        let seats:BTreeSet<_>=obj(world.table("org").unwrap()).unwrap().values().filter_map(|org|{
            let kind=org["orgKind"].as_str()?;
            (world.vocab("orgkind").unwrap()[kind]["settlement"]==true).then(||text(&org["seat"]).unwrap())
        }).collect();
        let places=world.table("place").unwrap();
        for (id,row) in obj(world.table("person").unwrap()).unwrap(){
            let Some(home)=row["homePlace"].as_str() else{continue};
            // 先追地点来源，再沿行政上级查最邻近的聚落。不能仅沿 parent 数人。
            let seat=world.chain(home).unwrap().into_iter().find_map(|mut p|{
                let mut visited=BTreeSet::new();
                while !seats.contains(p){
                    assert!(visited.insert(p));
                    p=places[p]["originSite"].as_str()?;
                }
                Some(p)
            });
            if !seat.is_some_and(|s|places[s]["genOpen"]==true){continue;}
            roster.insert(id.clone());
            if !world.adult(&world.instantiate(id,row,text(&row["species"]).unwrap()).unwrap()).unwrap(){children.insert(id.clone());}
        }
        (roster,children)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    mod seeds;
    mod bad_data;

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

    fn copy(from:&Path,to:&Path)->Result<(),Error>{
        fs::create_dir_all(to)?;
        for entry in fs::read_dir(from)?{
            let entry=entry?;
            let dest=to.join(entry.file_name());
            if entry.file_type()?.is_dir(){copy(&entry.path(),&dest)?;}else{fs::copy(entry.path(),dest)?;}
        }
        Ok(())
    }

    #[test]
    fn unregistered_drafts_stay_out_of_the_world_and_its_digest()->Result<(),Error>{
        let real=Path::new("../world");
        let d=Day0::load(real,Path::new("target/day0"))?;
        let root=std::env::temp_dir().join(format!("county-drafts-{}",std::process::id()));
        copy(real,&root)?;
        // 草稿照抄一条真实动作和一整张真实表。若被读入，动作表与创世摘要都会变。
        let core=json(&root.join("actions/core.json"))?;
        fs::write(root.join("actions/draft_test.json"),serde_json::json!({"act_draft_test":core["act_wait"]}).to_string())?;
        fs::copy(root.join("ontology/dimensions/status.json"),root.join("ontology/dimensions/draft_test.json"))?;
        let drafted=Day0::read(&root,None)?;
        assert!(drafted.initial.county["actions"].get("act_wait").is_some());
        assert!(drafted.initial.county["actions"].get("act_draft_test").is_none());
        assert_eq!(drafted.manifest.state_digest,d.manifest.state_digest);
        assert_eq!(drafted.manifest.world_digest,d.manifest.world_digest);
        // 登记在册的表改动一个字节就换身份，缺表则拒载。
        for name in ["actions/core.json","ontology/dimensions/status.json"]{
            let path=root.join(name);
            let bytes=fs::read(&path)?;
            fs::write(&path,[bytes.as_slice(),b"\n"].concat())?;
            assert_ne!(world_digest(&root)?,d.manifest.world_digest,"{name}");
            fs::remove_file(&path)?;
            assert!(world_digest(&root).unwrap_err().to_string().starts_with("missing world table"),"{name}");
            fs::write(&path,bytes)?;
        }
        assert_eq!(world_digest(&root)?,d.manifest.world_digest);
        // 读取方已接好的可缺表一旦放入，就进世界并换身份。
        for name in ["culture","skill_group"]{
            let path=root.join(format!("ontology/dimensions/{name}.json"));
            fs::write(&path,r#"{"rows":{}}"#)?;
            assert!(world::World::read(&root,&d.rules)?.dims.contains_key(name));
            assert_ne!(world_digest(&root)?,d.manifest.world_digest,"{name}");
            fs::remove_file(path)?;
        }
        fs::remove_dir_all(root)?;
        Ok(())
    }
}

// 摘要只含十六进制字符，位数在世界载入时已限定为 1 至 16。逐位累加，不经可失败的解析。
fn radix(hash:&str,digits:usize)->u128{
    hash.bytes().take(digits).fold(0,|n,b|n<<4|u128::from(if b<b'a'{b-b'0'}else{b-b'a'+10}))
}

pub(crate) fn draw(seed:i64,digits:usize,stream:&str,subject:&str,at:i64,site:&str)->(u128,u128){
    let key = digest(format!("{}|{stream}|{subject}|{at}|{site}", seed));
    let raw = digest(format!("{key}|0"));
    let size = digits;
    (radix(&raw,size), 1u128 << (4 * size))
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
