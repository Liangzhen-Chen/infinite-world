use county::{data::County, day0::{rule, Day0}, session::Session};
use serde_json::{json, Value};
use std::{collections::BTreeMap, path::Path, time::SystemTime};

#[test]
fn actual_county() -> Result<(), Box<dyn std::error::Error>> {
    let world = Path::new("../world");
    let baked = Path::new("target/day0");
    let mut day = Day0::load(world, baked)?;
    let reserve = rule(&day.rules, "economyLedger", "unmaterialized")?;
    let open_lot = reserve["openLot"].as_str().ok_or("missing open lot key")?.to_owned();
    let purpose = reserve["purpose"].as_str().ok_or("missing reserve purpose")?.to_owned();
    let opening_stock = day.initial.county["opening_stock"].as_array().ok_or("missing opening stock")?;
    assert!(!opening_stock.is_empty());
    assert!(opening_stock.iter().all(|lot| lot["key"] == open_lot.as_str() && lot["purpose"] == purpose.as_str()));
    let dawn = 7 * day.initial.county["minutes_per_hour"].as_i64().ok_or("missing hour length")?;
    let slot_prefix = rule(&day.rules, "saveLayout", "files")?["slotDirPrefix"].as_str().ok_or("missing slot prefix")?.to_owned();
    let c = County::take(&mut day)?;
    assert_eq!(c.residents.len() + 1, 753);
    let core = &c.reshape["core"];
    let resource = core["resource"].as_str().ok_or("missing core resource")?;
    let core_qty = core["count"].as_i64().ok_or("missing core count")?.to_string();
    // c.templates is baked from the first settlement's first offered lodge.
    let (place, homes) = c.homes.iter().next().ok_or("missing opening settlement")?;
    let lodge = homes.first().ok_or("missing opening lodging")?;
    let opening = &day.initial.opening;
    let action = opening[0]["act"].as_str().ok_or("missing opening action")?;
    let nonce = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH)?.as_nanos();
    let private = std::env::temp_dir().join(format!("g7-genesis-{}-{nonce}", std::process::id()));
    std::fs::create_dir(&private)?;
    let combinations = c.templates.values().map(|origins| origins.len()).sum::<usize>();
    assert!(combinations > 0);
    let mut verified = 0usize;
    for (species, origins) in &c.templates {
        for (origin, t) in origins {
            let save_root = private.join(verified.to_string());
            let mut session = Session::open(Day0::load(world, baked)?, save_root.clone())?;
            session.configure(&json!({})).map_err(|(_, reason)| reason)?;
            let reply = session.dispatch("act", json!({"route": "menu", "body": {
                "payload": "act", "act": action, "stateSeq": 0,
                "targets": {"species": species, "origin": origin, "place": place, "lodge": lodge}
            }})).map_err(|(_, reason)| reason)?;
            assert_eq!(reply["result"], "ok", "{species}/{origin}: {reply}");
            assert_eq!(t.body.room(c.at, &c.parameters.emptying), t.body.stomach);
            assert_eq!(t.body.sleep(c.day), None);

            let saved = session.dispatch("act", json!({"route": "menu", "body": {
                "payload": "act", "save": "save", "saveSlot": 0
            }})).map_err(|(_, reason)| reason)?;
            assert_eq!(saved["result"], "ok", "{species}/{origin}: {saved}");
            let mut inspected = Vec::new();
            session.inspect(&save_root.join(format!("{slot_prefix}0")), &mut inspected)?;
            let (_, state) = std::str::from_utf8(&inspected)?.split_once('\n').ok_or("missing inspected save state")?;
            let state: Value = serde_json::from_str(state)?;
            assert_eq!(state["minute"], dawn);
            assert_eq!(state["seats"], json!([c.avatar]));
            assert_eq!(state["actors"].as_object().ok_or("missing inspected population")?.len(), 753);

            let closed = &state["ledger"];
            let opening_rows = closed.get("opening").cloned().unwrap_or_else(|| json!({}));
            let expected: BTreeMap<_, _> = t.lots.iter().filter(|lot| lot.purpose == purpose)
                .map(|lot| (&lot.resource, lot)).collect();
            assert_eq!(opening_rows, serde_json::to_value(expected)?, "{species}/{origin}");
            assert!(opening_rows.as_object().ok_or("invalid sealed stock")?.values().all(|lot| lot["key"] != open_lot.as_str()));
            assert!(opening_rows.get(resource).is_none(), "{species}/{origin}: sealed core");
            let goods = closed["goods"].as_object().ok_or("missing posted goods")?;
            let carried = goods.get(&c.avatar).and_then(Value::as_object).ok_or("missing avatar's posted goods")?;
            assert!(carried.values().any(|lot| {
                lot["resource"] == c.reshape["core"]["resource"] &&
                    lot["qty"].as_str().and_then(|qty| qty.parse::<i128>().ok()).is_some_and(|qty| qty > 0)
            }));
            let mut core_lots = carried.values().filter(|lot| lot["resource"] == resource);
            let issued = core_lots.next().ok_or("missing issued core")?;
            assert!(core_lots.next().is_none(), "{species}/{origin}: duplicate core");
            assert_eq!(issued["qty"], core_qty.as_str());
            assert_eq!(issued["purpose"], core["purpose"]);
            assert!(issued["place"].is_null() && issued["instance"].is_null());
            for account in goods.values() {
                assert!(account.as_object().ok_or("invalid posted account")?.values().all(|lot| lot["key"] != open_lot.as_str()));
            }
            verified += 1;
        }
    }
    assert_eq!(verified, combinations);
    println!("G7_GENESIS combinations={verified} at={dawn}");
    Ok(())
}
