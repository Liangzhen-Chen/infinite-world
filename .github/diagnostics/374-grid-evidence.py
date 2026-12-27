"""Compare the relocated source with its parent and the two grid artifacts."""

import collections
import datetime
import json
import math
import pathlib
import subprocess
import sys
from decimal import Decimal


BASE = "d5747ace5b0465bb9da5932e71c1addc09553aff"
COUNTY = "loc_county_xichui_longqu"
SITES = {
    "loc_ms_huixi": ("loc_bs_weiting", "loc_wild_wt_mist", 14),
    "loc_ms_huipeng": ("loc_bs_sangban", "loc_sb_path", 13),
}


def current(path):
    return json.loads(pathlib.Path(path).read_text(encoding="utf-8"), parse_float=Decimal)


def previous(path):
    return json.loads(subprocess.check_output(["git", "show", f"{BASE}:{path}"]), parse_float=Decimal)


def path_to(graph, start, end):
    paths = {start: [start]}
    queue = collections.deque([start])
    while queue:
        node = queue.popleft()
        if node == end:
            return paths[node]
        for neighbor in sorted(graph[node]):
            if neighbor not in paths:
                paths[neighbor] = [*paths[node], neighbor]
                queue.append(neighbor)
    raise AssertionError(f"no walking route from {start} to {end}")


def county_chain(rows, owner):
    seen = set()
    while owner is not None:
        assert owner not in seen, owner
        if owner == COUNTY:
            return True
        seen.add(owner)
        owner = rows[owner].get("parent")
    return False


def owning_region(bake, cell):
    x, y = cell
    owners = [bake["rows"][index] for row, left, width, index in bake["runs"]
              if row == y and left <= x < left + width]
    assert len(owners) == 1, (cell, owners)
    return owners[0]


def distance_to_footprint(bake, x, y, id):
    index = bake["rows"].index(id)
    span = bake["header"]["regionCellM"]
    return round(min(math.hypot(
        max(left * span - x, 0, x - (left + width) * span),
        max(row * span - y, 0, y - (row + 1) * span),
    ) for row, left, width, owner in bake["runs"] if owner == index))


def main(evidence):
    raw_path = "world/geo/locations.json"
    place_path = "world/ontology/dimensions/place.json"
    routes_path = "world/geo/routes.json"
    migration_path = "world/geo/subsite-reparent.json"
    legacy = {row["id"]: row for row in current(raw_path)}
    old_legacy = {row["id"]: row for row in previous(raw_path)}
    place = current(place_path)
    old_place = previous(place_path)
    routes = current(routes_path)
    migration = current(migration_path)
    assert routes == previous(routes_path)
    assert migration == previous(migration_path)
    before = current(evidence / "grid-w0.before.json")
    baked = current(evidence / "grid-w0.json")
    assert before["header"]["inputDigest"] != baked["header"]["inputDigest"]
    assert baked["header"]["regionCellM"] == before["header"]["regionCellM"] == 100
    assert set(before["rows"]) == set(baked["rows"])

    graph = collections.defaultdict(set)
    for edge in routes:
        if "walk" in edge["modes"] and not edge["closedSeasons"]:
            graph[edge["from"]].add(edge["to"])
            graph[edge["to"]].add(edge["from"])
    affected = {id for id, row in legacy.items() if id in SITES or row.get("scope") in SITES}
    unrelated = {tuple(row["coordinates"]) for id, row in legacy.items()
                 if id not in affected and row.get("coordinates")}
    relocated = set()
    records = []
    seen_facilities = set()
    for site, (village, neighbor, count) in SITES.items():
        canonical = place["rows"][site]
        meter = [canonical["coord"][k] for k in ("x", "y")]
        expected_km = [Decimal(value) / 1000 for value in meter]
        assert canonical["parent"] == COUNTY and canonical.get("genOpen") is None
        assert legacy[site]["coordinates"] == expected_km
        assert place["generated"][site] == old_place["generated"][site]
        delta = [a - b for a, b in zip(expected_km, old_legacy[site]["coordinates"])]
        near_x, near_y = legacy[neighbor]["coordinates"]
        edge = next(e for e in routes if e["id"] == f"route_t162_{site}")
        assert (edge["from"], edge["to"]) == (neighbor, site)
        assert expected_km[1] == near_y and abs(expected_km[0] - near_x) == edge["lengthKm"]
        assert path_to(graph, neighbor, site) == [neighbor, site]
        active_count = 0
        for id in sorted(affected):
            row = legacy[id]
            if id != site and row.get("scope") != site:
                continue
            active_count += 1
            xy = tuple(row["coordinates"])
            source = old_legacy[id]
            assert xy == tuple(a + b for a, b in zip(source["coordinates"], delta)), id
            assert (row["parent"], row["scope"]) == (source["parent"], source["scope"]), id
            assert xy not in unrelated and xy not in relocated, id
            relocated.add(xy)
            owner = owning_region(baked, [math.floor(value * 10) for value in xy])
            assert county_chain(place["rows"], owner), (id, owner)
            record = {"id": id, "site": site, "oldKm": source["coordinates"], "newKm": xy,
                      "coarseOwner": owner, "authoredPath": path_to(graph, village, id)}
            if id != site:
                current_id = id if id.startswith("bld_") else f"loc_{id}"
                old_anchor = old_place["generated"][current_id]["anchor"]
                new_anchor = place["generated"][current_id]["anchor"]
                expected = {**old_anchor, **{k: old_anchor[k] + int(d * 1000)
                                            for k, d in zip(("x", "y"), delta)}}
                assert new_anchor == expected, current_id
                assert "anchor" not in place["rows"][current_id], current_id
                assert place["rows"][current_id]["parent"] == site, current_id
                assert owning_region(baked, [new_anchor[k] // 100 for k in ("x", "y")]) == site
                record.update({"canonicalId": current_id, "oldAnchor": old_anchor,
                               "newAnchor": new_anchor})
                seen_facilities.add(current_id)
            records.append(record)
        assert active_count == count, site
        assert baked["regions"][site]["cells"] == before["regions"][site]["cells"] == 1
        origin = canonical["originSite"]
        assert origin == migration["rows"][site]["originSite"]
        records.append({"id": site, "dateUtc": datetime.datetime.now(datetime.timezone.utc).date(),
                        "origin": origin, "historicalRecordedM": migration["rows"][site]["distanceM"],
                        "newDistanceM": distance_to_footprint(baked, *meter, origin),
                        "reason": "relocated seed to preserved origin footprint; historical record retained",
                        "oldInputDigest": before["header"]["inputDigest"],
                        "newInputDigest": baked["header"]["inputDigest"]})
    all_children = {id for id, row in place["rows"].items() if row.get("parent") in SITES}
    assert len(affected) == len(relocated) == 27
    assert all_children == seen_facilities and len(seen_facilities) == 25
    (evidence / "placement-and-distances.json").write_text(
        json.dumps(records, default=str, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Verified 27 authored positions, 25 generated anchors, both walking graphs and new footprint distances.")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
