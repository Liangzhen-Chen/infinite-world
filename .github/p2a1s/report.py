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
    # 各侧最终存档的清单。逐块摘要、merkleRoot 与 saveDigest 都要相同。
    import pathlib
    def head(ls):
        root=next(json.loads(l)['root'] for l in ls if l.startswith('{"manifest"'))
        found=[json.loads(p.read_text(encoding='utf8')) for p in pathlib.Path(root,'county','slot-0').rglob('manifest.json')]
        assert len(found)==1,found
        return found[0]
    m,n=head(a),head(b)
    for s,v in (('A',m),('B',n)):print(f'SAVE seed={seed} D{d} {s} saveDigest={v["saveDigest"]} merkleRoot={v["merkleRoot"]}')
    raw=lambda v:{k:(x['rawSha256'],x['rawLen']) for k,x in v['blocks'].items()}
    print(f'BLOCKS seed={seed} D{d}',' '.join(f'{k}:{x[0][:12]}/{x[1]}' for k,x in raw(n).items()))
    same=same and len(raw(m))==8 and raw(m)==raw(n) and m['saveDigest']==n['saveDigest']==x['digest'] and m['merkleRoot']==n['merkleRoot']
    ok=same and daily and x['viewMatches'] and y['viewMatches']
    print(f'V0 seed={seed} D{d} equal={same} daily_counts_equal={daily}','PASS' if ok else 'FAIL');sys.exit(not ok)
t={};dig=set();n=len(glob.glob('proof/a*.log'))
sides=[s for s in 'abd' if glob.glob(f'proof/{s}1.log')]
for s in sides:
    for i in range(1,n+1):
        ls=rows(f'proof/{s}{i}.log')
        v=[json.loads(l)['seconds'] for l in ls if l.startswith('{"phase":"day"')]
        dig.add(json.loads(ls[-1])['digest']);t[s,i]=(mean(v),mean(v[30:60]),mean(v[-30:]))
assert len(dig)==1,dig
for k,name in enumerate([f'all{len(v)}','days31-60','last30']):
    r={s:[t[s,i][k] for i in range(1,n+1)] for s in sides}
    print(f'V1 {name}',' '.join(f'{s} mean={mean(r[s]):.4f} rounds={[round(x,4) for x in r[s]]}' for s in sides),*(f'{s}_vs_a={100*(mean(r[s])/mean(r["a"])-1):+.2f}%' for s in sides[1:]))
