"""Compare production release runs while preserving the cloud.mjs advance/load schedule."""

from collections import Counter, defaultdict
from contextlib import ExitStack
from gzip import open as gzip_open
from itertools import zip_longest
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time


BASE_SAVE = "afc7a80c87eedccc8980c51cf898018de6b4f090a8dcd2b4ad0d54e99c23b2a5"
SIDES = ("base", "candidate")
CHECKPOINTS = {0, 45, 90, 140}
READ_PATHS = {
    "day0": "engine-rs/src/day0.rs -> day0/world.rs -> day0/places.rs -> day0/population.rs",
    "trace": "engine-rs/src/session.rs::request(step) -> game.step -> mind / scheduler / trade / ledger",
    "save": "engine-rs/offline/save.mjs::inspect -> engine-rs/src/session.rs::inspect -> game/persist.rs::GameView",
}
OBSERVE = """
import {writeFileSync as observeWrite, existsSync as observeExists} from 'node:fs';
import {setTimeout as observeDelay} from 'node:timers/promises';
const observeRoot=process.env.COUNTY_OBSERVE;
async function observe(name, pack, slot) {
  observeWrite(join(observeRoot,'state.json'),pack.text);
  observeWrite(join(observeRoot,'manifest.json'),JSON.stringify(pack.manifest));
  observeWrite(join(observeRoot,'save.ind'),readSlot(slot));
  observeWrite(join(observeRoot,name+'.ready'),'');
  while (!observeExists(join(observeRoot,name+'.go'))) await observeDelay(50);
}
"""
ANCHORS = {
    "  const read=()=>inspect(path).state;": """
  const auditPath=join(root,'county','slot-2');
  async function auditDay(day) {
    await act({save:'save',saveSlot:2});
    await observe('day-'+day,inspect(auditPath),auditPath);
  }
  await auditDay(0);""",
    "    if(sampleDays.has(i)){": """
    if(!sampleDays.has(i)) await auditDay(i);
    if(sampleDays.has(i)){""",
    "      census(read(),i);": """
      const sample=inspect(path);
      await observe('day-'+i,sample,path);
      census(sample.state,i);""",
    "  const {state}=pack;": """
  await observe('final',pack,path);
  const {state}=pack;""",
}
MISSING = object()


def write_json(path, row):
    path.write_text(json.dumps(row, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_json(path):
    return json.loads(path.read_bytes())


def same_type_diff(left, right, path=()):
    if type(left) is not type(right):
        return (path, left, right)
    if isinstance(left, dict):
        for key in sorted(left.keys() | right.keys()):
            result = same_type_diff(left.get(key, MISSING), right.get(key, MISSING), (*path, key))
            if result is not None:
                return result
    elif isinstance(left, list):
        for index, (a, b) in enumerate(zip_longest(left, right, fillvalue=MISSING)):
            result = same_type_diff(a, b, (*path, index))
            if result is not None:
                return result
    elif left != right:
        return (path, left, right)
    return None


def excerpt(value):
    if value is MISSING:
        return {"missing": True}
    encoded = json.dumps(value, ensure_ascii=False)
    return value if len(encoded) <= 4096 else {"preview": encoded[:4096]}


def delta_row(result):
    path, left, right = result
    return {"path": list(path), "base": excerpt(left), "candidate": excerpt(right)}


def stop(out, stage, read_path, evidence):
    report = {"firstObservedAt": stage, "readPath": read_path, **evidence}
    write_json(out / "first-difference.json", report)
    print(json.dumps(report, ensure_ascii=False), flush=True)
    raise SystemExit(1)


def inspect_day0(roots, out):
    states = [read_json(root / "engine-rs/target/day0/state.json") for root in roots]
    left, right = (state["county"] for state in states)
    source_fields = ("at", "day", "residents", "homes", "births", "inventory", "abandoned", "visitors")
    for field in source_fields:
        difference = same_type_diff(left[field], right[field], ("county", field))
        if difference is not None:
            stop(out, "day0", READ_PATHS["day0"], delta_row(difference))
    for field in ("opening", "state"):
        difference = same_type_diff(states[0][field], states[1][field], (field,))
        if difference is not None:
            stop(out, "day0", READ_PATHS["day0"], delta_row(difference))
    deltas = []
    for field in sorted(left.keys() | right.keys()):
        difference = same_type_diff(left.get(field, MISSING), right.get(field, MISSING), ("county", field))
        if difference is not None:
            deltas.append(delta_row(difference))
    write_json(out / "day0-geometry-and-static-differences.json", deltas)
    manifests = [read_json(out / side / "day0-manifest.json") for side in SIDES]
    assert [row["seed"] for row in manifests] == [0, 0], manifests
    return left["at"], left["day"], set(left["residents"])


def measured_script(root):
    offline = root / "engine-rs/offline"
    original = (offline / "cloud.mjs").read_text(encoding="utf-8")
    measured = original
    for old, new in ANCHORS.items():
        if measured.count(old) != 1:
            raise ValueError(f"cloud.mjs anchor changed: {old}")
        measured = measured.replace(old, new.rstrip("\n"))
    target = offline / ".374-observe.mjs"
    with target.open("x", encoding="utf-8") as file:
        file.write(OBSERVE + measured)
    return target


def capture(processes, markers, name):
    deadline = time.monotonic() + 120
    while not all((path / f"{name}.ready").is_file() for path in markers):
        for side, proc in zip(SIDES, processes, strict=True):
            if proc.poll() is not None:
                raise RuntimeError(f"{side} stopped with exit {proc.returncode} before {name}")
        if time.monotonic() >= deadline:
            raise TimeoutError(f"Both engines did not reach {name}")
        time.sleep(0.05)


def keep_engine_tails(markers, out):
    for side, marker in zip(SIDES, markers, strict=True):
        with (marker / 'engine.log').open('rb') as log:
            log.seek(max(0, os.fstat(log.fileno()).st_size - 65536))
            (out / side / 'engine-tail.log').write_bytes(log.read())


def behavior_rows(stream):
    traces = defaultdict(list)
    counters = []
    for row in stream.read().splitlines():
        label, _, data = row.partition(" ")
        if label == "COUNTY":
            counters.append(json.loads(data))
        elif label != "INVARIANTS":
            traces[label].append(data)
    return traces, counters


def payload(text):
    if text is MISSING:
        return MISSING
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return text


def time_and_actor(value):
    if isinstance(value, dict):
        minute = value.get("minute", value.get("at"))
        actor = value.get("id", value.get("actor"))
    elif isinstance(value, list) and value:
        minute = value[0]
        actor = value[1] if len(value) > 1 else None
    elif isinstance(value, str):
        minute, _, rest = value.partition(" ")
        minute = int(minute) if minute.isdecimal() else None
        actor = rest.partition(" ")[0] or None
    else:
        minute, actor = None, None
    return (minute if type(minute) is int else None, actor)


def compare_trace(streams, copy_to, out, name, expected_interval):
    left, right = (behavior_rows(stream) for stream in streams)
    earliest = []
    for label in sorted(left[0].keys() | right[0].keys()):
        for index, (a, b) in enumerate(zip_longest(left[0][label], right[0][label], fillvalue=MISSING)):
            if a == b:
                continue
            a, b = payload(a), payload(b)
            slots = [time_and_actor(value) for value in (a, b)]
            minutes = [minute for minute, _ in slots if minute is not None]
            difference = same_type_diff(a, b, (label, index))
            if difference is None:
                continue
            earliest.append((min(minutes, default=sys.maxsize), {
                **delta_row(difference), "event": label, "recordedMinuteAndSubject": slots,
                "baseRecord": excerpt(a), "candidateRecord": excerpt(b),
            }))
            break
    if earliest:
        stop(out, name, READ_PATHS["trace"], {"interval": expected_interval, **min(earliest, key=lambda row: row[0])[1]})
    for side, (_, counters) in zip(SIDES, (left, right), strict=True):
        actual = [(row["from"], row["to"]) for row in counters]
        assert actual == ([] if expected_interval is None else [expected_interval]), (side, name, actual)
    counters_delta = same_type_diff(left[1], right[1], ("engineCounters",))
    if counters_delta is not None:
        stop(out, name, READ_PATHS["trace"], {"interval": expected_interval, **delta_row(counters_delta)})
    copy_to.write(json.dumps({"point": name, "interval": expected_interval, "both": left[0]}, ensure_ascii=False) + "\n")
    return {label: len(rows) for label, rows in left[0].items()}


def keep_snapshot(markers, out, name):
    for side, source in zip(SIDES, markers, strict=True):
        for filename in ("state.json", "manifest.json", "save.ind"):
            if (source / filename).is_file():
                shutil.copyfile(source / filename, out / side / f"{name}-{filename}")


def run(roots, out):
    start, day_minutes, resident_ids = inspect_day0(roots, out)
    coordination = out.parent / "374-coordination"
    coordination.mkdir()
    markers = [coordination / side for side in SIDES]
    workers = []
    totals = Counter()
    first_rules = None
    with ExitStack() as close:
        streams = []
        for side, root, marker in zip(SIDES, roots, markers, strict=True):
            marker.mkdir()
            env = {k: v for k, v in os.environ.items() if not k.startswith("COUNTY_")}
            env.update(COUNTY_CENSUS="45,90,140", COUNTY_TRACE="1", COUNTY_FLOW="1", COUNTY_OBSERVE=str(marker))
            stdout = close.enter_context((out / side / "cloud.log").open("xb"))
            stderr_path = marker / "engine.log"
            stderr = close.enter_context(stderr_path.open("xb"))
            streams.append(close.enter_context(stderr_path.open(encoding="utf-8")))
            proc = subprocess.Popen(
                ["node", str(measured_script(root)), "--days", "140"],
                cwd=root / "engine-rs", env=env, stdout=stdout, stderr=stderr, start_new_session=True,
            )
            workers.append(proc)
            # The process group contains the release host child. Abort both lanes on the first evidence gap.
            close.callback(lambda process: os.killpg(process.pid, signal.SIGTERM) if process.poll() is None else None)
        trace = close.enter_context(gzip_open(out / "matched-native-trace.jsonl.gz", "wt", encoding="utf-8", compresslevel=4))
        summary = close.enter_context((out / "comparison-by-day.jsonl").open("x", encoding="utf-8", buffering=1))
        for name, elapsed_days in [(f"day-{n}", n) for n in range(141)] + [("final", 140)]:
            try:
                capture(workers, markers, name)
            except (RuntimeError, TimeoutError):
                keep_engine_tails(markers, out)
                raise
            current = start + elapsed_days * day_minutes
            interval = None if name in ("day-0", "final") else (current - day_minutes, current)
            retained = elapsed_days in CHECKPOINTS
            if retained:
                keep_snapshot(markers, out, name)
            try:
                counts = compare_trace(streams, trace, out, name, interval)
                totals.update(counts)
                manifests = [read_json(marker / "manifest.json") for marker in markers]
                states = [read_json(marker / "state.json") for marker in markers]
                for side, manifest, state in zip(SIDES, manifests, states, strict=True):
                    genesis = read_json(out / side / "day0-manifest.json")
                    assert manifest["seed"] == genesis["seed"] == 0
                    assert manifest["dataPacksDigest"] == genesis["worldDigest"]
                    assert manifest["day0"] == genesis["stateDigest"]
                    assert manifest["clockMinute"] == state["minute"] == current
                    assert resident_ids <= set(state["actors"])
                metadata = [{k: row[k] for k in ("seed", "engineVersion", "engineRulesDigest", "dataPacksDigest", "day0", "saveDigest", "merkleRoot")} for row in manifests]
                rules = [{k: row[k] for k in ("seed", "engineVersion", "engineRulesDigest")} for row in manifests]
                if rules[0] != rules[1] or (first_rules is not None and rules[0] != first_rules):
                    stop(out, name, READ_PATHS["save"], {"rules": rules, "minute": current})
                first_rules = rules[0]
                difference = None
                for field in ("actors", "ledger", "obligations", "offers", "events"):
                    difference = same_type_diff(states[0][field], states[1][field], (field,))
                    if difference is not None:
                        break
                if difference is None:
                    difference = same_type_diff(*states)
                if difference is not None:
                    stop(out, name, READ_PATHS["save"], {"minute": current, **delta_row(difference)})
                summary.write(json.dumps({"point": name, "minute": current, "residentIds": len(resident_ids),
                                          "allActors": len(states[0]["actors"]), "traceRowsCompared": counts,
                                          "manifests": dict(zip(SIDES, metadata, strict=True))}) + "\n")
            except (Exception, SystemExit):
                if not retained:
                    keep_snapshot(markers, out, name)
                raise
            for marker in markers:
                (marker / f"{name}.go").touch(exist_ok=False)
        if not totals or not (totals["STOW"] and totals["HOME"] and totals["EXCHANGE"]):
            raise RuntimeError(f"Expected resident action and economy traces are missing: {dict(totals)}")
        for side, proc in zip(SIDES, workers, strict=True):
            if proc.wait(timeout=30):
                raise RuntimeError(f"{side} original cloud.mjs validation failed: {proc.returncode}")
        final = []
        for side in SIDES:
            lines = (out / side / "cloud.log").read_text(encoding="utf-8").splitlines()
            original_summary = json.loads(lines[-1])
            assert original_summary["minute"] == start + 140 * day_minutes
            assert original_summary["viewMatches"] is True
            final.append(original_summary["digest"])
        if final[0] != BASE_SAVE:
            stop(out, "baseline calibration", READ_PATHS["save"], {"expected": BASE_SAVE, "actual": final[0]})
        write_json(out / "result.json", {
            "days": 140, "residentIds": len(resident_ids), "finalMinute": start + 140 * day_minutes,
            "traceRowsCompared": totals, "saveDigests": dict(zip(SIDES, final, strict=True)),
            "baselineMatchedRun52102580409": True, "originalSaveLoadAssertionsPassed": True,
            "allPersistedFieldsMatchedAtEveryDayBoundary": True,
        })


if __name__ == "__main__":
    base, candidate, evidence = map(Path, sys.argv[1:])
    run((base, candidate), evidence)
