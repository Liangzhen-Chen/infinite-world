use county::{data::County, day0::{rule, Day0}, game::Game};
use serde_json::json;
use std::{collections::BTreeMap, path::Path};

#[test]
fn actual_county() -> Result<(), Box<dyn std::error::Error>> {
    let mut day = Day0::load(Path::new("../world"), Path::new("target/day0"))?;
    let reserve = rule(&day.rules, "economyLedger", "unmaterialized")?;
    let open_lot = reserve["openLot"].as_str().ok_or("missing open lot key")?.to_owned();
    let purpose = reserve["purpose"].as_str().ok_or("missing reserve purpose")?.to_owned();
    let opening_stock = day.initial.county["opening_stock"].as_array().ok_or("missing opening stock")?;
    assert!(!opening_stock.is_empty());
    assert!(opening_stock.iter().all(|lot| lot["key"] == open_lot.as_str() && lot["purpose"] == purpose.as_str()));
    let dawn = 7 * day.initial.county["minutes_per_hour"].as_i64().ok_or("missing hour length")?;
    let c = County::take(&mut day)?;
    assert_eq!(c.residents.len() + 1, 753);
    // c.templates is baked from the first settlement's first offered lodge.
    let (place, homes) = c.homes.iter().next().ok_or("missing opening settlement")?;
    let lodge = homes.first().ok_or("missing opening lodging")?;
    let opening = &day.initial.opening;
    let action = opening[0]["act"].as_str().ok_or("missing opening action")?;
    let mut verified = 0;
    for (species, origins) in &c.templates {
        for (origin, t) in origins {
            let mut game = Game::new(&c);
            let reply = game.act_as(&c, opening, &json!({
                "payload": "act", "act": action, "stateSeq": 0,
                "targets": {"species": species, "origin": origin, "place": place, "lodge": lodge}
            }), None);
            assert_eq!(reply["result"], "ok", "{species}/{origin}: {reply}");
            assert_eq!(game.minute, dawn);
            assert_eq!(game.subject(None)?, Some(c.avatar.as_str()));
            assert!(game.ledger().held(&c.avatar).any(|(_, lot)| lot.resource == c.reshape["core"]["resource"] && lot.qty > 0));
            assert_eq!(t.body.room(c.at, &c.parameters.emptying), t.body.stomach);
            assert_eq!(t.body.sleep(c.day), None);

            let closed = serde_json::to_value(game.ledger())?;
            let opening_rows = closed.get("opening").cloned().unwrap_or_else(|| json!({}));
            let expected: BTreeMap<_, _> = t.lots.iter().filter(|lot| lot.purpose == purpose)
                .map(|lot| (&lot.resource, lot)).collect();
            assert_eq!(opening_rows, serde_json::to_value(expected)?, "{species}/{origin}");
            assert!(opening_rows.as_object().ok_or("invalid sealed stock")?.values().all(|lot| lot["key"] != open_lot.as_str()));
            let goods = closed["goods"].as_object().ok_or("missing posted goods")?;
            for account in goods.values() {
                assert!(account.as_object().ok_or("invalid posted account")?.values().all(|lot| lot["key"] != open_lot.as_str()));
            }
            game.verify_invariants(&c)?;
            verified += 1;
        }
    }
    println!("G7_GENESIS combinations={verified} at={dawn}");
    Ok(())
}
