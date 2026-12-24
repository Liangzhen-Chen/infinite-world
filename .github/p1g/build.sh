#!/bin/bash
# 用法：build.sh <种子> <侧...>。同机构建，各侧只改 worldSeed。
set -euo pipefail
seed=$1; shift
mkdir -p proof
{ uname -a; lscpu; rustc -Vv; } > proof/machine.txt
one(){
  cd $1/engine-rs
  cargo build --release --locked 2>&1 | tail -1
  if [ "$seed" != 0 ]; then
    python3 - "$seed" <<'PY'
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
  python3 -c "import json,sys;m=json.load(open('target/day0/manifest.json'));print(sys.argv[2],m);assert m['seed']==int(sys.argv[1])" "$seed" "$1"
}
pids=(); for side in "$@"; do (one $side) & pids+=($!); done
for p in "${pids[@]}"; do wait $p; done
