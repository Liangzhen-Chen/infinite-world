import re,sys
p='../world/rules/tables/worldgen.json'
s=open(p,encoding='utf8').read()
s,n=re.subn(r'("key": "worldSeed",\s*"value": )0,',lambda m:m[1]+sys.argv[1]+',',s)
assert n==1
open(p,'w',encoding='utf8').write(s)
