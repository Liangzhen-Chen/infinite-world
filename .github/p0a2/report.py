import json,sys
from statistics import mean
K=['digest','offerSeq','events','inputs','bytes']
def rows(p):return open(p,encoding='utf8').read().splitlines()
def counts(ls):
    out=[json.loads(l[7:]) for l in ls if l.startswith('COUNTY ')]
    for r in out:r.pop('profile',None)
    return out
def parts(ls):
    out={}
    for l in ls:
        if l.startswith('COUNTY '):
            for k,v in json.loads(l[7:])['profile']['parts'].items():out[k]=out.get(k,0)+v['us']
    return out
def perf(p):
    ls=rows(p);c=[r['counts'] for r in counts(ls)]
    assert len(c)==60,(p,len(c))
    t=sum(json.loads(l)['seconds'] for l in ls if l.startswith('{"phase":"day"'))
    n=sum(x['due']+x['alarm']+x['heard'] for x in c)
    return t*1e6/n,n,t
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
order=['aa1','aa2','a1','b1','a2','b2','a3','b3']
r={k:perf(f'proof/t-{k}.log') for k in order}
assert len({v[1] for v in r.values()})==1
for k in order:print(f'V1 {k} us_per_decision={r[k][0]:.4f} decisions={r[k][1]} seconds={r[k][2]:.4f}')
noise=abs(r['aa1'][0]-r['aa2'][0]);a=mean(r[f'a{i}'][0] for i in (1,2,3));b=mean(r[f'b{i}'][0] for i in (1,2,3))
print(f'V1 noise={noise:.4f} A={a:.4f} B={b:.4f} change={100*(b/a-1):.3f}% limit={a+noise:.4f}',"PASS" if b<=a+noise else "FAIL")
p={s:[parts(rows(f'proof/p-{s}{i}.log')) for i in (1,2,3)] for s in 'ab'}
for k in sorted(p['a'][0]):
    x,y=[[q[k]/1000 for q in p[s]] for s in 'ab']
    print(f'PHASE {k} A_ms={mean(x):.2f} [{min(x):.2f},{max(x):.2f}] B_ms={mean(y):.2f} [{min(y):.2f},{max(y):.2f}] change={100*(mean(y)/mean(x)-1):.2f}%')
