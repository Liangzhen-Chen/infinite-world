use super::*;
use std::path::Path;

#[test]
fn saved_households_and_grants_must_name_real_holders(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut s=Session::open(day,std::env::temp_dir().join(format!("custody-{}",std::process::id()))).unwrap();
    let id=s.data.residents.iter().find(|(_,r)|!r.body.household.is_empty()).unwrap().0.clone();
    s.configure(&json!({"seats":[id]})).unwrap();
    let c=&s.data;
    let own=s.game.actors()[&id].body.household.to_vec();
    let (peer,other)=c.residents.iter().find_map(|(peer,r)|
        r.body.household.iter().find(|h|!own.contains(h)).map(|h|(peer.clone(),h.clone()))).unwrap();
    let state=serde_json::to_value(&s.game).unwrap();
    let load=|field:&str,keys:Value|{
        let mut v=state.clone();
        v["actors"][&id]["body"][field]=keys;
        s.checked_state(serde_json::from_value(v).unwrap())
    };
    // 户籍与授权不再限于本人开局那一份。
    let joined=load("household",json!([own[0],other])).unwrap();
    let who=joined.actors().id(&peer);
    assert!(joined.actors()[&id].family.contains(&who));
    for keys in [json!([]),json!([other]),json!([peer]),json!([other,peer])]{
        assert!(load("grants",keys.clone()).is_ok(),"{keys}");
    }
    for field in ["household","grants"]{
        for keys in [json!([""]),json!(["nobody"]),json!([other,other])]{
            assert!(matches!(load(field,keys.clone()),Err(CORRUPT)),"{field} {keys}");
        }
    }
    assert!(matches!(load("household",json!([peer])),Err(CORRUPT)));
}
