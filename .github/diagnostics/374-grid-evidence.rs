use super::{grid::Grid, load_rules, world::World, Day0, Error};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::path::Path;

type XY = [i64; 2];
const CARDINAL: [XY; 4] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const COUNTY: &str = "loc_county_xichui_longqu";
const SITES: [(&str, &str, &str); 2] = [
    ("loc_ms_huixi", "loc_wild_wt_mist", "loc_site_ms_hx_reed"),
    ("loc_ms_huipeng", "loc_sb_path", "loc_site_ms_gs_gate"),
];

fn xy(value: &Value) -> Result<XY, Error> {
    Ok([value["x"].as_i64().ok_or("missing x")?, value["y"].as_i64().ok_or("missing y")?])
}

fn adjacent([x, y]: XY) -> impl Iterator<Item = XY> {
    CARDINAL.into_iter().map(move |[dx, dy]| [x + dx, y + dy])
}

fn flood(start: impl IntoIterator<Item = XY>, open: &BTreeSet<XY>) -> BTreeSet<XY> {
    let mut visited = BTreeSet::new();
    let mut queue = VecDeque::new();
    for point in start {
        if open.contains(&point) && visited.insert(point) {
            queue.push_back(point);
        }
    }
    while let Some(point) = queue.pop_front() {
        for next in adjacent(point) {
            if open.contains(&next) && visited.insert(next) {
                queue.push_back(next);
            }
        }
    }
    visited
}

fn grid_cell(grid: &Grid<'_>, point: XY) -> XY {
    point.map(|n| n.div_euclid(grid.side))
}

fn corridor(
    world: &World<'_>, grid: &mut Grid<'_>, start: XY, end: XY,
) -> Result<(bool, Vec<Value>), Error> {
    let margin = 5;
    let bounds = [
        start[0].min(end[0]) - margin, start[1].min(end[1]) - margin,
        start[0].max(end[0]) + margin, start[1].max(end[1]) + margin,
    ];
    let cells: Vec<_> = (bounds[1]..=bounds[3])
        .flat_map(|y| (bounds[0]..=bounds[2]).map(move |x| [x, y])).collect();
    let needed: BTreeSet<String> = cells.iter()
        .filter_map(|p| grid.owner(*p).map(str::to_owned)).collect();
    let channels = grid.channels()?;
    grid.beds(&channels, &needed)?;
    let mut dry = BTreeSet::new();
    for point in cells {
        let Some(owner) = grid.owner(point) else { continue };
        if world.chain(owner)?.contains(&COUNTY)
            && grid.class(point)?.is_some_and(|(_, wet)| !wet)
        {
            dry.insert(point);
        }
    }
    let mut samples = Vec::new();
    for point in [start, end].into_iter().flat_map(|p| std::iter::once(p).chain(adjacent(p))) {
        samples.push(json!({
            "cell": point, "owner": grid.owner(point), "classWet": grid.class(point)?,
            "nativeGroundStorey": grid.ground(grid.center(point))?,
        }));
    }
    Ok((flood([start], &dry).contains(&end), samples))
}

#[test]
fn rebaked_grid() -> Result<(), Error> {
    let root = Path::new("../world");
    let (_, rules) = load_rules(root)?;
    let world = World::read(root, &rules)?;
    let document = super::json(&root.join("bake/grid-w0.json"))?;
    let mut grid = Grid::read(&world, &document)?;
    let day = Day0::load(root, Path::new("target/day0"))?;
    let playable = day.initial.county["places"].as_object().ok_or("missing county places")?;
    let places = world.table("place")?.as_object().ok_or("missing place rows")?;
    let mut occupied = BTreeMap::<XY, Vec<&str>>::new();
    let mut plans = BTreeMap::<&str, Vec<XY>>::new();
    for (id, row) in places {
        if world.has(id, "roleFacility")? && row["anchor"]["w"] == grid.w {
            let plan = grid.plan(id)?;
            for point in &plan {
                occupied.entry(*point).or_default().push(id);
            }
            plans.insert(id, plan);
        }
    }
    let mut findings = Vec::new();
    let mut verified_facilities = 0;
    for (site, nearby, entrance) in SITES {
        let start = grid_cell(&grid, xy(&places[nearby]["coord"])?);
        let end = grid_cell(&grid, xy(&places[site]["coord"])?);
        let (dry_connected, samples) = corridor(&world, &mut grid, start, end)?;
        if !dry_connected || grid.owner(end) != Some(site) {
            findings.push(format!("{site}: dry coarse support or seed ownership failed at {end:?}"));
        }
        let [left, bottom] = end.map(|c| c * grid.side);
        let from_left = start[0] < end[0];
        let approach_x = if from_left { left } else { left + grid.side - 1 };
        let open: BTreeSet<_> = (left..left + grid.side)
            .flat_map(|x| (bottom..bottom + grid.side).map(move |y| [x, y]))
            .filter(|point| !occupied.contains_key(point)).collect();
        let entrance_plan = plans.get(entrance).ok_or("missing entrance footprint")?;
        let approach = flood((bottom..bottom + grid.side).map(|y| [approach_x, y]), &open);
        let entrance_edge = entrance_plan.iter().copied().flat_map(adjacent)
            .find(|point| approach.contains(point));
        if entrance_edge.is_none() {
            findings.push(format!("{entrance}: no free approach from {nearby} at {end:?}"));
        }
        if playable.contains_key(site) {
            findings.push(format!("{site}: expected absent from current playable county"));
        }
        println!("{}", json!({"site": site, "neighbor": nearby, "dryCoarseCorridor": dry_connected,
            "samples": samples, "entrance": entrance, "unoccupiedEntranceEdge": entrance_edge,
            "playable": playable.contains_key(site)}));
        for (id, row) in places.iter().filter(|(_, row)| row["parent"] == site) {
            let anchor = &row["anchor"];
            let point = xy(anchor)?;
            let stored = anchor["z"].as_i64().ok_or("missing generated elevation")?;
            let observed = grid.ground(point)?;
            let plan = plans.get(id.as_str()).ok_or("missing canonical facility footprint")?;
            let mut low = observed;
            let mut high = observed;
            for &position in plan {
                let ground = grid.ground(position)?;
                low = low.min(ground);
                high = high.max(ground);
                let cell = grid_cell(&grid, position);
                if grid.owner(cell) != Some(site) {
                    findings.push(format!("{id}: footprint {position:?} not in {site}"));
                }
                if occupied[&position].len() != 1 {
                    findings.push(format!("{id}: footprint overlap {position:?} {:?}", occupied[&position]));
                }
            }
            if stored != observed {
                findings.push(format!("{id} {point:?}: stored ground storey {stored}, native {observed}"));
            }
            println!("{}", json!({"facility": id, "site": site, "anchor": anchor,
                "footprintCells": plan.len(), "nativeGroundStorey": observed,
                "footprintStoreyRange": [low, high]}));
            verified_facilities += 1;
        }
    }
    assert_eq!(verified_facilities, 25);
    assert!(findings.is_empty(), "grid evidence findings:\n{}", findings.join("\n"));
    Ok(())
}
