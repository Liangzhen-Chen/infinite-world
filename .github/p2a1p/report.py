import json,sys,glob
from statistics import mean
K=['digest','offerSeq','events','inputs','bytes']
rows=lambda p:open(p,encoding='utf8').read().splitlines()
def counts(ls):
    out=[json.loads(l[7:]) for l in ls if l.startswith('COUNTY ')]
    for r in out:r.pop('profile',None)
    return out
if sys.argv[1]=='windows':
    seed,d=sys.argv[2],int(sys.argv[3])
    a,b=rows('proof/a.log'),rows('proof/b.log')
    x,y=json.loads(a[-1]),json.loads(b[-1])
    same=all(x[k]==y[k] for k in K);daily=counts(a)==counts(b) and len(counts(a))==d
    for s,v in (('A',x),('B',y)):print(f'V0 seed={seed} D{d} {s}',{k:v[k] for k in K})
    ok=same and daily and x['viewMatches'] and y['viewMatches']
    print(f'V0 seed={seed} D{d} equal={same} daily_counts_equal={daily}','PASS' if ok else 'FAIL');sys.exit(not ok)
t={};dig=set();n=len(glob.glob('proof/a*.log'))
for s in 'ab':
    for i in range(1,n+1):
        ls=rows(f'proof/{s}{i}.log')
        v=[json.loads(l)['seconds'] for l in ls if l.startswith('{"phase":"day"')]
        dig.add(json.loads(ls[-1])['digest']);t[s,i]=(mean(v),mean(v[30:60]),mean(v[-30:]))
assert len(dig)==1,dig
for k,name in enumerate([f'all{len(v)}','days31-60','last30']):
    r={s:[t[s,i][k] for i in range(1,n+1)] for s in 'ab'}
    print(f'V1 {name}',' '.join(f'{s} mean={mean(r[s]):.4f} rounds={[round(x,4) for x in r[s]]}' for s in 'ab'),f'time={100*(mean(r["b"])/mean(r["a"])-1):+.2f}% speedup={mean(r["a"])/mean(r["b"]):.3f}x')
