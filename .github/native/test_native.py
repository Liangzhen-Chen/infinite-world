"""Exercise the runner's installed libtest, including actual ignore and filter behavior."""
from contextlib import redirect_stdout
from copy import deepcopy
import io
from pathlib import Path
import subprocess
import tempfile
import unittest

from native import command, discover, distribute, listing, parse, verify


class NativeTests(unittest.TestCase):
    def test_real_harness(self):
        with tempfile.TemporaryDirectory() as folder:
            binary = Path(folder) / "test"
            subprocess.run(["rustc", "--test", "-", "-o", binary], text=True, check=True, input='''
                #[test] fn sample() { println!("test shadow ... ok"); }
                #[test] #[ignore = "diagnostic"] fn later() { panic!() }
                #[test] #[should_panic] fn rejected() { panic!() }
            ''')
            tests = discover(binary)
            self.assertEqual(tests, {"sample": "ok", "later": "ignored", "rejected": "ok"})
            output = command(binary, "--show-output")
            self.assertEqual(parse(output, 0), tests)
            for name, state in tests.items():
                out = command(binary, "--show-output", "--exact", name)
                self.assertEqual(parse(out, 2), {name: state})
            empty = command(binary, "--exact", "absent")
            self.assertRaises(ValueError, parse, empty, 2)
            self.assertRaises(ValueError, parse, output.replace("... ok", "... broken"), 0)
            self.assertRaises(ValueError, parse, output.replace("2 passed", "1 passed"), 0)
            self.assertRaises(ValueError, parse, output.replace("test later", "test sample"), 0)
            self.assertRaises(ValueError, parse, output + "\n" + output, 0)
            self.assertRaises(ValueError, listing, "x: test\nx: test\n2 tests, 0 benchmarks")
            self.assertRaises(ValueError, listing, "unknown\n1 test, 0 benchmarks")
            subprocess.run(["rustc", "--test", "-", "-o", binary], input=b"", check=True)
            self.assertEqual(discover(binary), {})
            self.assertEqual(parse(command(binary, "--show-output"), 0), {})

    def test_matrix(self):
        targets = {
            "lib": dict(source="lib.rs", tests={"same": "ok", "future": "ignored"}),
            "bin": dict(source="main.rs", tests={}),
            "integration": dict(source="integration.rs", tests={"same": "ok"}),
        }
        shards = distribute(targets, {("lib.rs", "same"): 110, ("lib.rs", "gone"): 120})
        self.assertEqual(shards["long-0"], [["lib", "same"]])
        self.assertEqual(len(shards), 4)
        plan = dict(targets=targets, shards=shards, docs={})
        receipts = {label: {"results": [dict(target=key, seconds=1,
                    rows={name: targets[key]["tests"][name]} if name else {})]}
                    for label, ((key, name),) in shards.items()}
        with redirect_stdout(io.StringIO()):
            verify(plan, receipts)
            missing = deepcopy(receipts)
            missing.pop("long-0")
            self.assertRaises(ValueError, verify, plan, missing)
            for bad in ([], receipts["long-0"]["results"] * 2,
                        [dict(target="integration", rows={"same": "ok"})],
                        [dict(target="lib", rows={"same": "ignored"})],
                        [dict(target="lib", rows={})]):
                altered = deepcopy(receipts)
                altered["long-0"]["results"] = bad
                self.assertRaises(ValueError, verify, plan, altered)


if __name__ == "__main__":
    unittest.main(verbosity=2)
