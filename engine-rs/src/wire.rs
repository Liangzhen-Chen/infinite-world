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
