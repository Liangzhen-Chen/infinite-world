#!/bin/bash
# 用法：build.sh <种子>。同机构建 a（基线）与 b（本卡），两侧只改 worldSeed。
set -euo pipefail
{ uname -a; lscpu; rustc -Vv; node -v; } > proof/machine.txt
for side in a b; do
  test "$(git -C $side rev-parse HEAD)" = "$( [ $side = a ] && echo "$A_SHA" || echo "$B_SHA" )"
  (
    cd $side/engine-rs
    cargo build --release --locked 2>&1 | tail -2
    if [ "$1" != 0 ]; then
      python3 - "$1" <<'PY'
import re,sys
p='../world/rules/tables/worldgen.json'
s=open(p,encoding='utf8').read()
s,n=re.subn(r'("key": "worldSeed",\s*"value": )0,',lambda m:m[1]+sys.argv[1]+',',s)
assert n==1
open(p,'w',encoding='utf8').write(s)
PY
      target/release/county --grid ../world --write
    fi
    target/release/county --day0 ../world target/day0
    python3 -c "import json,sys;m=json.load(open('target/day0/manifest.json'));print(m);assert m['seed']==int(sys.argv[1])" "$1"
  )
done | tee proof/build.txt
cmp a/engine-rs/target/day0/state.json b/engine-rs/target/day0/state.json
cmp a/engine-rs/target/day0/manifest.json b/engine-rs/target/day0/manifest.json
echo "DAY0 identical seed=$1"
