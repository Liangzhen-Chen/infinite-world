use serde_json::{json, Value};
pub(crate) const MAX_SAFE:i64=(1i64<<53)-1;

pub fn rejected(code: &str) -> Value {
    if code.starts_with("why_"){
        let kind=match code{
            "why_target_ambiguous"|"why_target_gone"=>"E-ACT-SLOT",
            _=>crate::ledger::DENIED
        };
        return json!({"result":"rejected","code":kind,"facts":{"reason":code}});
    }
    json!({"result":"rejected","code":code})
}

pub fn valid(wire: &Value, schema: &str, body: &Value) -> bool {
    let spec = &wire["schemas"][schema];
    let fields = match spec["discriminator"].as_str() {
        Some(key) => match body[key].as_str() {
            Some(tag) => &spec["variants"][tag],
            None => return false,
        },
        None => spec,
    };
    check(wire, fields, body)
}

fn check(wire: &Value, spec: &Value, value: &Value) -> bool {
    if value.is_null() { return spec["nullable"] == true; }
    match spec["type"].as_str() {
        Some("enum") => spec["vocab"].as_str().is_some_and(|family| {
            if family == "reply_result" {
                matches!(value.as_str(), Some("ok" | "received" | "rejected" | "error" | "save_unavailable"))
            } else {
                wire["enums"][family].as_array().is_some_and(|xs| xs.contains(value))
            }
        }),
        Some("struct") => value.as_object().is_some_and(|obj| {
            obj.iter().all(|(k,v)| check(wire, &spec["fields"][k], v)) &&
            spec["required"].as_array().is_none_or(|keys| keys.iter().all(|k| k.as_str().is_some_and(|k| obj.contains_key(k))))
        }),
        Some("map") => value.as_object().is_some_and(|obj| obj.iter().all(|(k,v)|
            check(wire, &spec["key"], &json!(k)) && check(wire, &spec["value"], v))),
        Some("list") => value.as_array().is_some_and(|xs| xs.iter().all(|v| check(wire, &spec["of"], v))),
        Some("union") => spec["oneOf"].as_array().is_some_and(|xs| xs.iter().any(|s| check(wire, s, value))),
        Some("string") => value.as_str().is_some_and(|s|
            spec["maxLength"].as_u64().is_none_or(|len| s.encode_utf16().count() as u64 <= len)),
        Some("boolean") => value.is_boolean(),
        Some("integer") => value.as_i64().is_some_and(|n| (-MAX_SAFE..=MAX_SAFE).contains(&n) &&
            spec["domain"][0].as_i64().is_none_or(|lo| n >= lo) &&
            spec["domain"][1].as_i64().is_none_or(|hi| n <= hi)),
        Some("number") => value.as_f64().is_some_and(f64::is_finite),
        _ => false,
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::ledger::{DENIED,INVALID,UNKNOWN};

    fn read(path:&str)->Value{
        serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap()
    }

    // 与 tests/kernel/wire-golden.test.mjs 共用一份原文，两端各用自己的解析器。
    #[test]
    fn golden_vectors_match_the_host_validator(){
        let wire=read("../world/schema/wire-v1.json");
        let rows=read("../tests/support/wire-v1-golden.json");
        let wrong:Vec<_>=rows.as_array().unwrap().iter().filter(|row|{
            let got=serde_json::from_str::<Value>(row["raw"].as_str().unwrap())
                .is_ok_and(|body|valid(&wire,row["schema"].as_str().unwrap(),&body));
            got!=row["valid"].as_bool().unwrap()
        }).map(|row|row["name"].as_str().unwrap()).collect();
        assert!(wrong.is_empty(),"{wrong:?}");
    }

    // 会经回复送到玩家眼前的错误码。E-DET-DOMAIN 由定点数学返回。
    const RUNTIME:[&str;26]=[DENIED,UNKNOWN,INVALID,
        "E-ACT-BUSY","E-ACT-CAPACITY","E-ACT-CRAFT-INPUT","E-ACT-CRAFT-TOOL","E-ACT-SLOT","E-ACT-STALE","E-ACT-UNKNOWN",
        "E-DET-DOMAIN","E-DIM-DOMAIN-RANGE","E-DIM-STRUCT-FIELD","E-DISPLAY-SUBJECT","E-ENGINE-FAULT","E-ENGINE-LOST",
        "E-GRID-LAND-UNKNOWN","E-LEDGER-UNBALANCED","E-SAVE-EMPTY","E-SAVE-IMPORT-SIZE","E-SAVE-RULES-MISMATCH",
        "E-SAVE-SHARD-DIGEST","E-SAVE-SLOT-INVALID","E-SAVE-WRITE-FAIL","E-WIRE-ENVELOPE","E-WIRE-REPLY"];

    #[test]
    fn runtime_error_codes_and_ui_keys_have_zh_labels(){
        let labels=read("../world/i18n/labels.zh.json");
        let han=|key:&str,form:&str|labels[key][form].as_str().is_some_and(|s|s.chars().any(|c|('\u{4e00}'..='\u{9fff}').contains(&c)));
        let mut missing:Vec<String>=RUNTIME.iter().flat_map(|code|["label","hint"].map(|form|(code,form)))
            .filter(|(code,form)|!han(code,form)).map(|(code,form)|format!("{code}.{form}")).collect();
        let atlas=&read("../client/layout.json")["atlas"];
        let mut keys:Vec<String>=atlas["meters"].as_object().unwrap().values()
            .map(|m|format!("atlas_{}",m["key"].as_str().unwrap())).collect();
        let palette=atlas["biome"].as_object().unwrap();
        keys.extend(palette.keys().cloned());
        for place in read("../world/geo/biomes.json")["locations"].as_object().unwrap().values(){
            for cover in place["biome"].as_array().unwrap(){
                let cover=cover.as_str().unwrap();
                if !palette.contains_key(cover){missing.push(format!("{cover}.color"));}
                keys.push(cover.to_owned());
            }
        }
        missing.extend(keys.into_iter().filter(|key|!key.is_ascii()||!han(key,"label")));
        assert!(missing.is_empty(),"{missing:?}");
    }
}
