use county::{data::County, day0::Day0, ledger::Ledger};
use std::path::Path;

#[test]
fn actual_county() -> Result<(), Box<dyn std::error::Error>> {
    let mut day = Day0::load(Path::new("../world"), Path::new("target/day0"))?;
    let c = County::take(&mut day)?;
    assert_eq!(c.residents.len() + 1, 753);
    for origins in c.templates.values() {
        for t in origins.values() {
            let book = Ledger::open(&c, &t.lots)?;
            assert!(book.held(&c.avatar).any(|(_,lot)| lot.resource == c.reshape["core"]["resource"]));
            assert_eq!(t.body.room(c.at, &c.parameters.emptying), t.body.stomach);
            assert_eq!(t.body.sleep(c.day), None);
        }
    }
    Ok(())
}
