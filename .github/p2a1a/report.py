import json,sys
from statistics import mean
K=['digest','offerSeq','events','inputs','bytes']
def rows(p):return open(p,encoding='utf8').read().splitlines()
def counts(ls):
    out=[json.loads(l[7:]) for l in ls if l.startswith('COUNTY ')]
    for r in out:r.pop('profile',None)
    return out
if sys.argv[1]=='windows':
    seed,ok=sys.argv[2],True
    for d in (10,30,90,140):
        a,b=[rows(f'proof/{s}-{d}.log') for s in 'ab']
        x,y=json.loads(a[-1]),json.loads(b[-1])
        same=[x[k]==y[k] for k in K];daily=counts(a)==counts(b) and len(counts(a))==d
        ok&=all(same) and daily and x['viewMatches'] and y['viewMatches']
        for s,v in (('A',x),('B',y)):print(f'V0 seed={seed} D{d} {s}',{k:v[k] for k in K})
        print(f'V0 seed={seed} D{d} equal={all(same)} daily_counts_equal={daily}')
    print('V0 PASS' if ok else 'V0 FAIL');sys.exit(not ok)
# 同机交替三轮，只报数，不设门槛。
t={}
for s in 'ab':
    for i in (1,2,3):
        v=[json.loads(l)['seconds'] for l in rows(f'proof/t-{s}{i}.log') if l.startswith('{"phase":"day"')]
        assert len(v)==90
        t[s,i]=[mean(v),mean(v[30:60])]
        print(f'V1 {s}{i} all90={t[s,i][0]:.4f}s days31-60={t[s,i][1]:.4f}s')
for k,name in enumerate(['all90','days31-60']):
    a,b=[mean(t[s,i][k] for i in (1,2,3)) for s in 'ab']
    spread=[max(t[s,i][k] for i in (1,2,3))-min(t[s,i][k] for i in (1,2,3)) for s in 'ab']
    print(f'V1 {name} A={a:.4f} B={b:.4f} change={100*(b/a-1):+.2f}% spread_A={spread[0]:.4f} spread_B={spread[1]:.4f}')
