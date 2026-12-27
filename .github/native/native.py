"""Run from engine-rs. The compiler and libtest, never timing data, define coverage."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from time import monotonic

TARGET = Path("target")
ROOT = Path(os.environ["RUNNER_TEMP"]) / "native"
BUILD = ROOT / "build"
PLAN = BUILD / "plan.json"
HOST = {"release", "day0"}
RESULT = re.compile(r"test (.+?)(?: - should panic)? \.\.\. (ok|ignored)(?:, .*)?")
SUMMARY = re.compile(r"test result: ok\. (\d+) passed; 0 failed; (\d+) ignored; "
                     r"0 measured; (\d+) filtered out; finished in [0-9.]+s")


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n")


def emit(key, value):
    with open(os.environ["GITHUB_OUTPUT"], "a") as out:
        print(f"{key}={value}", file=out)


def command(*args):
    return subprocess.check_output(args, text=True).strip()


def context():
    keys = ("GITHUB_REPOSITORY", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT", "GITHUB_SHA",
            "RUNNER_OS", "RUNNER_ARCH", "ImageOS", "RUST_BACKTRACE", "COUNTY_AUDIT_STATE",
            "COUNTY_PROTOCOL_TEMP")
    require(command("git", "rev-parse", "HEAD") == os.environ["GITHUB_SHA"], "checkout")
    return {**{key: os.environ[key] for key in keys}, "cwd": str(Path.cwd()),
            "rust": command("rustc", "-vV"), "node": command("node", "-v"),
            "lock": sha(Path("Cargo.lock")), "manifest": sha(Path("Cargo.toml"))}


def files(root):
    require(not root.is_symlink(), root)
    result = {}
    for path in root.rglob("*"):
        require(not path.is_symlink(), path)
        if not path.is_dir():
            require(path.is_file(), path)
            result[str(path.relative_to(root))] = sha(path)
    return result


def host_digest():
    binary = TARGET / "release/county"
    inventory = {"day0": files(TARGET / "day0"), "release/county": sha(binary)}
    require(inventory["day0"] and not binary.is_symlink(), "bad native-host")
    payload = [os.environ[k] for k in ("GITHUB_SHA", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT",
                                      "GITHUB_REPOSITORY", "RUNNER_OS", "RUNNER_ARCH", "ImageOS")]
    payload.extend([str(Path.cwd()), command("rustc", "-vV"), command("git", "rev-parse", "HEAD")])
    return hashlib.sha256(json.dumps([payload, inventory], sort_keys=True).encode()).hexdigest()


def listing(output):
    lines = [line for line in output.splitlines() if line]
    require(lines and re.fullmatch(rf"{len(lines)-1} tests?, 0 benchmarks?", lines[-1]), lines[-2:])
    names = []
    for line in lines[:-1]:
        require(line.endswith(": test") and len(line) > 6, line)
        names.append(line[:-6])
    require(len(set(names)) == len(names), "duplicate libtest name")
    return names


def discover(binary):
    names = listing(command(binary, "--list"))
    ignored = set(listing(command(binary, "--list", "--ignored")))
    require(ignored.issubset(names), ignored)
    return {name: "ignored" if name in ignored else "ok" for name in names}


def parse(stdout, filtered):
    # --show-output appends captured stdout. Only harness events before that section count.
    lines = stdout.splitlines()
    headers = [line for line in lines if line.startswith("running ")]
    summaries = [line for line in lines if line.startswith("test result:")]
    require(len(headers) == len(summaries) == 1, (headers, summaries))
    end = lines.index(summaries[0])
    rows = {}
    for line in lines[lines.index(headers[0])+1:end]:
        if line == "successes:":
            break
        if not line or re.fullmatch(r"test .+ has been running for over \d+ seconds", line):
            continue
        match = RESULT.fullmatch(line)
        require(match and match[1] not in rows, line[:250])
        rows[match[1]] = match[2]
    summary = SUMMARY.fullmatch(summaries[0])
    counts = [list(rows.values()).count(state) for state in ("ok", "ignored")]
    require(re.fullmatch(rf"running {len(rows)} tests?", headers[0]) and summary and
            list(map(int, summary.groups())) == [*counts, filtered], (headers, summaries, counts))
    return rows


def distribute(targets, timings):
    # Empty harnesses still have to run. Unmeasured tests share four runners evenly.
    groups = {}
    ordinary = []
    for key, info in sorted(targets.items()):
        if not info["tests"]:
            ordinary.append([key, None])
        for name, state in sorted(info["tests"].items()):
            seconds = timings.get((info["source"], name), 0)
            if seconds >= 60 and state == "ok":
                groups.setdefault(seconds, []).append([key, name])
            else:
                ordinary.append([key, name])
    singles = [case for weight in sorted(groups, reverse=True) for case in groups[weight]]
    shards = {f"long-{i}": [case] for i, case in enumerate(singles)}
    for i, case in enumerate(ordinary):
        shards.setdefault(f"batch-{i % 4}", []).append(case)
    return shards


def timings():
    result = {}
    for line in Path(__file__).with_name("timings.txt").read_text().splitlines():
        if line and not line.startswith("#"):
            seconds, source, name = line.split(maxsplit=2)
            result[source, name] = int(seconds)
    return result


def target_key(target):
    source = str(Path(target["src_path"]).relative_to(Path.cwd()))
    return "/".join([*target["kind"], target["name"], source]), source


def build():
    BUILD.mkdir(parents=True)
    metadata = json.loads(command("cargo", "metadata", "--locked", "--no-deps", "--format-version=1"))
    package, = metadata["packages"]
    expected = {target_key(t)[0] for t in package["targets"]
                if t["test"] and set(t["kind"]) & {"lib", "bin", "test"} and not t.get("required-features")}
    output = command("cargo", "test", "--release", "--locked", "--no-run",
                     "--message-format=json,json-render-diagnostics")
    targets = {}
    for line in output.splitlines():
        msg = json.loads(line)
        if msg["reason"] != "compiler-artifact" or not msg["profile"]["test"] or not msg["executable"]:
            continue
        key, source = target_key(msg["target"])
        path = Path(msg["executable"])
        require(key not in targets and path.resolve(strict=True).is_relative_to(
            (TARGET / "release").resolve()) and not path.is_symlink(), key)
        dest = BUILD / f"test-{len(targets)}"
        shutil.copyfile(path, dest)
        targets[key] = dict(source=source, binary=dest.name, digest=sha(dest), tests=discover(path))
        print(key, path, len(targets[key]["tests"]), "tests", msg["features"], msg["profile"])
    require(expected <= targets.keys() and any(t["tests"] for t in targets.values()), expected - targets.keys())
    # Cargo's --no-run does not execute rustdoc. Use the same release build and default features.
    docs = command("cargo", "test", "--release", "--locked", "--doc", "--", "--show-output")
    print(docs)
    shards = distribute(targets, timings())
    dump(PLAN, dict(context=context(), targets=targets, docs=parse(docs, 0), shards=shards))
    emit("plan", sha(PLAN))
    emit("matrix", json.dumps(list(shards)))


def read_plan():
    require(sha(PLAN) == os.environ["PLAN_SHA"], "wrong build manifest")
    plan = json.loads(PLAN.read_text())
    require(plan["context"] == context(), "build environment or attempt changed")
    require(plan["shards"] == distribute(plan["targets"], timings()), "invalid assignment")
    require(files(TARGET / "release").keys() == {"county"}
            and host_digest() == os.environ["HOST_SHA"], "wrong county or day0")
    (TARGET / "release/county").chmod(0o755)
    return plan


def expected_row(info, name):
    return {} if name is None else {name: info["tests"][name]}


def execute(info, name):
    binary = BUILD / info["binary"]
    args = [binary, "--show-output"]
    if name is not None:
        args += ["--exact", name]
    start = monotonic()
    run = subprocess.run(args, stdout=subprocess.PIPE, text=True)
    seconds = round(monotonic() - start, 3)
    print(run.stdout, flush=True)
    run.check_returncode()
    rows = parse(run.stdout, len(info["tests"]) - int(name is not None))
    require(rows == expected_row(info, name), (info["source"], name, rows))
    return dict(rows=rows, seconds=seconds)


def shard():
    plan = read_plan()
    label = os.environ["SHARD"]
    cases = plan["shards"][label]
    for key in {key for key, _ in cases}:
        info = plan["targets"][key]
        binary = BUILD / info["binary"]
        require(re.fullmatch(r"test-\d+", info["binary"]) and not binary.is_symlink()
                and binary.resolve().parent == BUILD and sha(binary) == info["digest"], key)
        binary.chmod(0o755)
        require(discover(binary) == info["tests"], key)
    require({p.name for p in TARGET.iterdir()} == HOST, "unclean runtime")
    with ThreadPoolExecutor(max_workers=len(os.sched_getaffinity(0))) as pool:
        results = list(pool.map(lambda case: execute(plan["targets"][case[0]], case[1]), cases))
    # Include all new target data, including nested save slots and dynamically named craft cases.
    folder = ROOT / "receipt"
    data = folder / "data"
    shutil.copytree(TARGET, data, symlinks=True,
                    ignore=lambda root, names: HOST if Path(root) == TARGET else set())
    receipt = folder / "result.json"
    dump(receipt, dict(shard=label, plan=sha(PLAN), host=host_digest(), data=files(data),
                       results=[dict(target=case[0], **r) for case, r in zip(cases, results, strict=True)]))
    emit("digest", sha(receipt))


def verify(plan, receipts):
    require(set(receipts) == set(plan["shards"]), ("matrix", sorted(receipts), sorted(plan["shards"])))
    actual = {}
    for shard_id, assigned in plan["shards"].items():
        results = receipts[shard_id]["results"]
        require(len(results) == len(assigned) > 0, shard_id)
        for (target, name), result in zip(assigned, results, strict=True):
            info = plan["targets"][target]
            require(result["target"] == target and result["rows"] == expected_row(info, name),
                    (shard_id, target, name, result))
            # Empty harnesses have a result too, but do not contribute a passed test.
            identity = target, name
            require(identity not in actual, identity)
            actual[identity] = result
        counts = [status for result in results for status in result["rows"].values()]
        print(shard_id, "expected calls", len(assigned), "executed", len(results),
              "passed", counts.count("ok"), "ignored", counts.count("ignored"),
              "slowest", max(results, key=lambda r: r["seconds"]))
    expected = {(key, name) for key, info in plan["targets"].items() for name in info["tests"] or [None]}
    require(actual.keys() == expected, expected ^ actual.keys())
    for (key, name), result in sorted(actual.items()):
        print("verified", key, name, result["rows"].get(name, "empty"), result["seconds"])
    print("doc-tests", plan["docs"])


def aggregate():
    plan = read_plan()
    receipts = {}
    sources = {}
    for folder in (ROOT / "receipts").iterdir():
        path = folder / "result.json"
        receipt = json.loads(path.read_text())
        label = receipt["shard"]
        require(folder.name == f"receipt-{os.environ['GITHUB_RUN_ATTEMPT']}-{label}-{sha(path)}"
                and label not in receipts and receipt["plan"] == sha(PLAN)
                and receipt["host"] == os.environ["HOST_SHA"], folder)
        receipts[label] = receipt
        data = folder / "data"
        require(files(data) == receipt["data"], label)
        for name in receipt["data"]:
            # Names are taken from the actual, verified file tree, never extracted as archive paths.
            dest = TARGET / name
            require(dest.parts[1] not in HOST and dest not in sources and not dest.exists(), dest)
            sources[dest] = data / name
    verify(plan, receipts)
    for dest, source in sources.items():
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, dest)


if __name__ == "__main__":
    {"host": lambda: emit("host", host_digest()), "build": build,
     "shard": shard, "aggregate": aggregate}[sys.argv[1]]()
