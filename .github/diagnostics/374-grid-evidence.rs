use super::{grid::Grid, load_rules, world::{fixed, World}, world_digest, Error};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap, VecDeque};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};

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

fn flood(
    start: XY,
    way: impl Fn(XY, XY) -> bool,
    stop: impl Fn(XY) -> bool,
) -> (HashMap<XY, XY>, Option<XY>) {
    let mut previous = HashMap::from([(start, start)]);
    let mut queue = VecDeque::from([start]);
    while let Some(point) = queue.pop_front() {
        if stop(point) {
            return (previous, Some(point));
        }
        for next in adjacent(point) {
            if let std::collections::hash_map::Entry::Vacant(entry) = previous.entry(next) {
                if way(point, next) {
                    entry.insert(point);
                    queue.push_back(next);
                }
            }
        }
    }
    (previous, None)
}

fn path(previous: &HashMap<XY, XY>, mut end: XY) -> Vec<XY> {
    let mut route = vec![end];
    while let Some(&prior) = previous.get(&end) {
        if prior == end {
            break;
        }
        route.push(prior);
        end = prior;
    }
    route.reverse();
    route
}

fn grid_cell(grid: &Grid<'_>, point: XY) -> XY {
    point.map(|n| n.div_euclid(grid.side))
}

fn trace(out: &mut impl Write, value: Value) -> Result<(), Error> {
    serde_json::to_writer(&mut *out, &value)?;
    writeln!(out)?;
    out.flush()?;
    Ok(())
}

fn sample(world: &World<'_>, grid: &Grid<'_>, point: XY) -> Value {
    let cell = grid_cell(grid, point);
    match (grid.height(point), grid.ground(point)) {
        (Ok(Some(height)), Ok(storey)) => json!({
            "xyM":point, "cell":cell, "owner":grid.owner(cell),
            "heightM":height as f64 / world.scale as f64, "storey":storey,
        }),
        (height, storey) => json!({
            "xyM":point, "cell":cell, "owner":grid.owner(cell),
            "unverified":{"height":format!("{height:?}"), "storey":format!("{storey:?}")},
        }),
    }
}

fn corridor(
    world: &World<'_>, grid: &mut Grid<'_>, start: XY, end: XY,
) -> Result<BTreeSet<XY>, Error> {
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
    Ok(dry)
}

fn approach(
    world: &World<'_>, grid: &mut Grid<'_>, source: XY, destination: XY,
    entrance: &[XY], occupied: &BTreeMap<XY, Vec<&str>>,
) -> Result<Value, Error> {
    let start = grid_cell(grid, source);
    let end = grid_cell(grid, destination);
    let dry = corridor(world, grid, start, end)?;
    if !dry.contains(&start) || !dry.contains(&end) || occupied.contains_key(&source) {
        return Ok(json!({"connected":false,"source":sample(world,grid,source),
            "destination":sample(world,grid,destination), "sourceDry":dry.contains(&start),
            "destinationDry":dry.contains(&end), "sourceOccupied":occupied.get(&source)}));
    }

    // Reach the cells beside the destination without first passing through it.
    let (coarse, _) = flood(start, |_, next| next != end && dry.contains(&next), |_| false);
    let mut attempts = Vec::new();
    for incoming in adjacent(end).filter(|cell| coarse.contains_key(cell)) {
        let mut coarse_path = path(&coarse, incoming);
        coarse_path.push(end);
        let allowed: BTreeSet<_> = coarse_path.iter().copied().collect();
        let exterior: BTreeSet<_> = entrance.iter().copied().flat_map(adjacent)
            .filter(|p| grid_cell(grid, *p) == end && !occupied.contains_key(p)).collect();

        // Link the original endpoint, the actual incoming edge and a free metre beside the facility.
        let (fine, goal) = flood(source, |from, to| {
            let a = grid_cell(grid, from);
            let b = grid_cell(grid, to);
            allowed.contains(&b) && !occupied.contains_key(&to) &&
                (b != end || a == incoming || a == end)
        }, |p| exterior.contains(&p));
        if let Some(goal) = goal {
            let route = path(&fine, goal);
            let mut traversed = Vec::new();
            for &point in &route {
                let cell = grid_cell(grid, point);
                if traversed.last() != Some(&cell) {
                    traversed.push(cell);
                }
            }
            let edge = route.windows(2).find(|pair|
                grid_cell(grid, pair[0]) == incoming && grid_cell(grid, pair[1]) == end);
            if let Some(edge) = edge {
                return Ok(json!({"connected":true, "coarseRoute":traversed, "metrePath":route,
                    "incomingCell":incoming, "settlementCell":end,
                    "connectedBoundary":[sample(world,grid,edge[0]),sample(world,grid,edge[1])],
                    "facilityExterior":sample(world,grid,goal),
                    "scope":"dry geometric path to exterior, not entry through a door or playable travel"}));
            }
        }
        attempts.push(json!({"incomingCell":incoming, "settlementCell":end, "coarseRoute":coarse_path,
            "reachableMetres":fine.len(), "freeExteriorPoints":exterior.len()}));
    }
    Ok(json!({"connected":false, "source":sample(world,grid,source),
        "destination":sample(world,grid,destination), "attemptedSameEdgePaths":attempts,
        "coarseSearchMarginCells":5}))
}

#[test]
fn rebaked_grid() -> Result<(), Error> {
    let root = Path::new("../world");
    let evidence = PathBuf::from(std::env::var_os("EVIDENCE").ok_or("EVIDENCE not set")?);
    let mut log = BufWriter::new(File::create(evidence.join("native-points.jsonl"))?);
    let source_manifest = super::json(&evidence.join("source/day0-manifest.json"))?;
    let digest = world_digest(root)?;
    assert_eq!(source_manifest["worldDigest"].as_str(), Some(digest.as_str()));
    let (_, rules) = load_rules(root)?;
    let world = World::read(root, &rules)?;
    let document = super::json(&root.join("bake/grid-w0.json"))?;
    let mut grid = Grid::read(&world, &document)?;
    let storey_height_m = world.size("grid", "storeyM")? as f64 / world.scale as f64;
    trace(&mut log, json!({"worldDigest":digest, "inputDigest":document["header"]["inputDigest"],
        "storeyHeightM":storey_height_m, "scope":"closed places, native grid evidence only"}))?;

    let places = world.table("place")?.as_object().ok_or("missing place rows")?;
    let authored = super::json(&root.join("geo/locations.json"))?;
    let mut occupied = BTreeMap::<XY, Vec<&str>>::new();
    let mut plans = BTreeMap::<&str, Vec<XY>>::new();
    let mut findings = Vec::new();
    for (id, row) in places {
        if world.has(id, "roleFacility")? && row["anchor"]["w"] == grid.w {
            match world.plan(id) {
                Ok(plan) => {
                    for point in &plan {
                        occupied.entry(*point).or_default().push(id);
                    }
                    plans.insert(id, plan);
                }
                Err(error) => findings.push(json!({"id":id, "anchor":row["anchor"],
                    "expected":"native footprint", "unverified":error.to_string()})),
            }
        }
    }

    let mut authored_count = 0;
    let mut facility_count = 0;
    let mut measured_count = 0;
    for (site, nearby, entrance) in SITES {
        let parent = &places[site];
        let connection = (|| {
            approach(&world, &mut grid, xy(&places[nearby]["coord"])?, xy(&parent["coord"])?,
                plans.get(entrance).ok_or("missing canonical entrance footprint")?, &occupied)
        })().unwrap_or_else(|error| json!({"connected":false,"unverified":error.to_string()}));
        let connection = json!({"site":site, "roadFrom":nearby, "entrance":entrance,
            "anchorBasis":parent["basis"], "generatedElevationControlM":parent["anchorElevationM"],
            "generation":parent["generated"], "genOpen":parent["genOpen"], "result":connection});
        if connection["result"]["connected"] != true || parent["genOpen"] == true {
            findings.push(connection.clone());
        }
        trace(&mut log, connection)?;

        for row in authored.as_array().ok_or("missing authored locations")?.iter()
            .filter(|row| row["id"] == site || row["scope"] == site)
        {
            authored_count += 1;
            let observation = (|| -> Result<Value, Error> {
                let coordinates = &row["coordinates"];
                let point = [fixed(&coordinates[0])?, fixed(&coordinates[1])?]
                    .map(|n| n * 1000 / world.scale);
                let cell = grid_cell(&grid, point);
                let owner = grid.owner(cell).ok_or("missing grid owner")?;
                Ok(json!({"point":sample(&world,&grid,point), "classWet":grid.class(cell)?,
                    "countyVerified":world.chain(owner)?.contains(&COUNTY)}))
            })().unwrap_or_else(|error| json!({"unverified":error.to_string()}));
            let record = json!({"id":row["id"], "site":site, "coordinatesKm":row["coordinates"],
                "expectedCounty":COUNTY,"actual":observation});
            if record["actual"]["countyVerified"] != true {
                findings.push(record.clone());
            }
            trace(&mut log, record)?;
        }

        for (id, row) in places.iter().filter(|(_, row)| row["parent"] == site) {
            facility_count += 1;
            let anchor = &row["anchor"];
            let actual = xy(anchor).map(|point| sample(&world, &grid, point))
                .unwrap_or_else(|error| json!({"unverified":error.to_string()}));
            let observed = actual["storey"].as_i64();
            measured_count += usize::from(observed.is_some());
            let stored = anchor["z"].as_i64();
            let mut cells = Vec::new();
            let mut conflicts = Vec::new();
            if let Some(plan) = plans.get(id.as_str()) {
                for &position in plan {
                    let observed = sample(&world, &grid, position);
                    let owners = &occupied[&position];
                    if observed["owner"] != site || owners.len() != 1 || observed["storey"].is_null() {
                        conflicts.push(json!({"point":observed, "expectedCoarseOwner":site,
                            "expectedFacility":id, "overlappingPlanOwners":owners}));
                    }
                    cells.push(observed);
                }
            }
            let record = json!({"id":id,"site":site,"generated":row["generated"],"basis":row["basis"],
                "anchor":anchor,"expectedStorey":stored,
                "expectedHeightMInterval":stored.map(|n|[n as f64 * storey_height_m,(n+1) as f64 * storey_height_m]),
                "actual":actual,"footprintCells":cells,"footprintConflicts":conflicts});
            if observed.is_none() || observed != stored || cells.is_empty() || !conflicts.is_empty() {
                findings.push(json!({"id":id,"site":site,"anchor":anchor,"expectedStorey":stored,
                    "actual":actual,"footprintVerified":!cells.is_empty(),"footprintConflicts":conflicts}));
            }
            trace(&mut log, record)?;
        }
    }

    if (authored_count, facility_count, measured_count) != (27, 25, 25) {
        findings.push(json!({"expectedCounts":[27,25,25],
            "actualCounts":[authored_count,facility_count,measured_count]}));
    }
    let summary = json!({"authoredPoints":authored_count,"facilities":facility_count,
        "measuredGroundAnchors":measured_count,"findings":findings});
    trace(&mut log, summary.clone())?;
    println!("{summary}");
    assert!(findings.is_empty(), "native point findings preserved in native-points.jsonl");
    Ok(())
}
