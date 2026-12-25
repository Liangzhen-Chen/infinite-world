#!/bin/bash
# 把构建产物放回两侧工作树。用法：place.sh <种子>
set -euo pipefail
for s in a b ${2:-}; do
  mkdir -p $s/engine-rs/target/release
  cp art/side-$s/bin/county $s/engine-rs/target/release/
  chmod +x $s/engine-rs/target/release/county
  cp -r art/side-$s/day0-$1 $s/engine-rs/target/day0
  if [ "$1" != 0 ]; then rm -rf $s/world; cp -r art/side-$s/world-$1 $s/world; fi
  python3 -c "import json,sys;assert json.load(open('$s/engine-rs/target/day0/manifest.json'))['seed']==int(sys.argv[1])" $1
done
