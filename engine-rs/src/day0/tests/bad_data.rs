//! 坏世界数据一律在载入时退回，并指明出错的表、对象和字段。每例只改真实世界副本的一处。
use super::*;
use serde_json::json;
use world::{World,fine,fixed,int,list,obj,points,text};

struct Copy(PathBuf);
impl Copy{
    fn new(name:&str)->Self{
        let root=std::env::temp_dir().join(format!("county-bad-{name}-{}",std::process::id()));
        for dir in ["ontology","actions","rules","schema","geo","bake"]{copy(&Path::new("../world").join(dir),&root.join(dir)).unwrap();}
        Self(root)
    }
    // 改一处、载入、还原，返回载入的报错。
    fn refuse<T>(&self,file:&str,change:impl FnOnce(&mut Value),load:impl FnOnce(&Path)->Result<T,Error>)->String{
        let path=self.0.join(file);
        let bytes=fs::read(&path).unwrap();
        let mut doc=json(&path).unwrap();
        change(&mut doc);
        fs::write(&path,serde_json::to_vec(&doc).unwrap()).unwrap();
        let error=load(&self.0).err().unwrap_or_else(||panic!("{file}: bad data was accepted")).to_string();
        fs::write(path,bytes).unwrap();
        println!("REFUSED {error}");
        error
    }
}
impl Drop for Copy{fn drop(&mut self){let _=fs::remove_dir_all(&self.0);}}

fn genesis(root:&Path)->Result<Day0,Error>{Day0::read(root,None)}
fn rule_value<'a>(doc:&'a mut Value,key:&str)->&'a mut Value{
    &mut doc["rows"].as_array_mut().unwrap().iter_mut().find(|r|r["key"]==key).unwrap()["value"]
}
fn names(error:&str,parts:&[&str]){for part in parts{assert!(error.contains(part),"{error:?} does not name {part:?}");}}

const ITEM:&str="ontology/dimensions/item.json";
const PLACE:&str="ontology/dimensions/place.json";
const PERSON:&str="ontology/dimensions/person.json";
const VOCAB:&str="ontology/dimensions/_vocab.json";
const GRID:&str="rules/tables/grid.json";

#[test]
fn missing_and_mistyped_fields_name_their_table_row_and_field(){
    let world=Copy::new("fields");
    let item="item_oats";
    let e=world.refuse(ITEM,|d|{d["rows"][item].as_object_mut().unwrap().remove("massKg").unwrap();},genesis);
    names(&e,&["genesis",item,"massKg","expected number, found null"]);
    let e=world.refuse(ITEM,|d|d["rows"][item]["massKg"]=json!("0.5"),genesis);
    names(&e,&[item,"massKg","expected number, found \"0.5\""]);
    let e=world.refuse("rules/tables/worldgen.json",|d|*rule_value(d,"worldSeed")=json!("zero"),genesis);
    names(&e,&["gen.worldSeed","expected integer, found \"zero\""]);
    let e=world.refuse(PLACE,|d|d["rows"]["bld_well_bs"]["planCells"]=json!([3,3]),genesis);
    names(&e,&["place.bld_well_bs","planCells","widthCells","expected integer"]);
    let e=world.refuse(VOCAB,|d|d["families"]["body_need"]["entries"]["bneed_reserve"]["needDim"]=json!(7),genesis);
    names(&e,&["body_need.bneed_reserve","needDim","expected identifier, found 7"]);
    let e=world.refuse(PLACE,|d|d["rows"]=json!([]),genesis);
    names(&e,&["place.rows","expected object, found []"]);
}

#[test]
fn unknown_references_name_both_ends(){
    let world=Copy::new("references");
    let e=world.refuse(PLACE,|d|d["rows"]["bld_well_bs"]["parent"]=json!("loc_nowhere"),genesis);
    names(&e,&["unknown place loc_nowhere"]);
    let e=world.refuse(PERSON,|d|d["rows"]["npc_bs_001_2"]["homePlace"]=json!("bld_nowhere"),genesis);
    names(&e,&["person.npc_bs_001_2","homePlace","unknown place bld_nowhere"]);
    let e=world.refuse(ITEM,|d|d["rows"]["item_oats"]["material"][0]["materialRef"]=json!("mat_nowhere"),genesis);
    names(&e,&["item.item_oats","unknown material mat_nowhere"]);
}

#[test]
fn illegal_ranges_are_refused_before_any_arithmetic(){
    let world=Copy::new("ranges");
    let e=world.refuse(GRID,|d|*rule_value(d,"cellM")=json!(0),genesis);
    names(&e,&["grid.cellM","expected positive number, found 0"]);
    let e=world.refuse(GRID,|d|*rule_value(d,"regionCellM")=json!(-100),genesis);
    names(&e,&["grid.regionCellM","expected positive number, found -100"]);
    let e=world.refuse("rules/tables/worldgen.json",|d|*rule_value(d,"genesisMinute")=json!(i64::MAX),genesis);
    names(&e,&["gen.genesisMinute","expected integer within range"]);
    let e=world.refuse(ITEM,|d|d["rows"]["item_oats"]["massKg"]=json!(1e60),genesis);
    names(&e,&["item_oats","massKg","out of fixed point range"]);
    let e=world.refuse(VOCAB,|d|d["families"]["body_need"]["entries"]["bneed_reserve"]["needRatio"]=json!(0),genesis);
    names(&e,&["body_need.bneed_reserve","needRatio","expected positive number"]);
    let e=world.refuse("rules/tables/economy/ledger.json",|d|rule_value(d,"householdUse")["clothing"]=json!(9e14),genesis);
    names(&e,&["economyLedger.householdUse","clothing","out of fixed point range"]);
    // 小到定点归零的体重比例，曾在推算储备天数时除零。
    let e=world.refuse("rules/tables/life.json",|d|rule_value(d,"growthCurve")[12][1]=json!(0.00000001),genesis);
    names(&e,&["life.growthCurve","12","expected positive reading"]);
    let e=world.refuse(PLACE,|d|d["gridSpaces"][0]["box"]["cellsX"]=json!(0),genesis);
    names(&e,&["place.gridSpaces","box","cellsX"]);
}

#[test]
fn baking_refuses_coordinates_outside_the_grid(){
    let world=Copy::new("bake");
    let bake=|root:&Path|Day0::grid(root,Path::new("--check"));
    let e=world.refuse(PLACE,|d|d["rows"]["bld_well_bs"]["anchor"]["x"]=json!(i64::MAX),bake);
    names(&e,&["place.bld_well_bs","anchor","x","integer within range"]);
    let e=world.refuse(PLACE,|d|d["rows"]["bld_well_bs"]["anchor"]["x"]=json!(900_000_000),bake);
    names(&e,&["place.bld_well_bs","anchor","building outside grid"]);
}

#[test]
fn damaged_bakes_and_broken_files_name_the_file(){
    let world=Copy::new("files");
    let e=world.refuse("bake/grid-w0.json",|d|d["runs"][0][3]=json!(1_000_000),genesis);
    names(&e,&["grid-w0","runs.0","unknown region index 1000000"]);
    let e=world.refuse("bake/grid-w0.json",|d|d["runs"][1][2]=json!(-1),genesis);
    names(&e,&["grid-w0","runs.1"]);
    let path=world.0.join(ITEM);
    fs::write(&path,"{\"rows\":").unwrap();
    names(&genesis(&world.0).err().unwrap().to_string(),&["item.json","EOF"]);
}

#[test]
fn quantile_table_is_checked_before_sampling(){
    let world=Copy::new("quantile");
    let file="ontology/dimensions/_distributions.json";
    let read=|root:&Path|{let (_,rules)=load_rules(root)?;World::read(root,&rules).map(|_|())};
    for (value,reason) in [(json!([]),"at least two"),(json!([0]),"at least two"),(json!([0,"1"]),"expected integer, found \"1\""),(Value::Null,"expected array")]{
        let e=world.refuse(file,|d|d["normalQuantile"]["values"]=value,read);
        names(&e,&["_distributions","normalQuantile","values",reason]);
    }
    let e=world.refuse(file,|d|d["normalQuantile"]["scale"]=json!(0),read);
    names(&e,&["_distributions","normalQuantile","scale","expected positive integer"]);
}

#[test]
fn public_readers_return_errors_for_every_wrong_type(){
    for v in [Value::Null,json!(true),json!("1.5"),json!([1]),json!({"a":1})]{
        assert!(fixed(&v).is_err()&&fine(&v).is_err()&&int(&v).is_err(),"{v}");
        assert_eq!(obj(&v).is_ok(),v.is_object());
        assert_eq!(list(&v).is_ok(),v.is_array());
        assert_eq!(text(&v).is_ok(),v.is_string());
        assert!(points(&v).is_err(),"{v}");
    }
    assert!(int(&json!(1.5)).is_err()&&int(&json!(i64::MIN)).is_err()&&points(&json!([])).is_err());
    // 期望值按一万分之一与一亿分之一两档精度手算。
    for (raw,coarse,exact) in [("1.5",15_000,150_000_000),("-0.25",-2_500,-25_000_000),("2e3",20_000_000,200_000_000_000),("12.5e-1",12_500,125_000_000)]{
        let v:Value=serde_json::from_str(raw).unwrap();
        assert_eq!((fixed(&v).unwrap(),fine(&v).unwrap()),(coarse,exact),"{raw}");
    }
    for raw in ["1e60","1e-60","1e99999999999","-9e18","170141183460469231731687303715884105728"]{
        let v:Value=serde_json::from_str(raw).unwrap();
        names(&fixed(&v).err().unwrap_or_else(||panic!("{raw}")).to_string(),&["out of fixed point range"]);
    }
}
