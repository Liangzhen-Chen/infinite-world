# 在 engine-rs 目录里把世界种子换成参数并重新创世。种子可连续换。
import re,subprocess,sys,json
p='../world/rules/tables/worldgen.json'
s=open(p,encoding='utf8').read()
s,n=re.subn(r'("key": "worldSeed",\s*"value": )\d+,',lambda m:m[1]+sys.argv[1]+',',s)
assert n==1
open(p,'w',encoding='utf8').write(s)
if sys.argv[1]!='0':subprocess.run(['target/release/county','--grid','../world','--write'],check=True,stdout=subprocess.DEVNULL)
subprocess.run(['target/release/county','--day0','../world','target/day0'],check=True,stdout=subprocess.DEVNULL)
assert json.load(open('target/day0/manifest.json'))['seed']==int(sys.argv[1])
