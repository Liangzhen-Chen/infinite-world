import json
from statistics import mean
t={}
for s in 'ab':
    dig=set()
    for i in (1,2,3,4):
        ls=open(f'proof/{s}{i}.log',encoding='utf8').read().splitlines()
        v=[json.loads(l)['seconds'] for l in ls if l.startswith('{"phase":"day"')];assert len(v)==60
        dig.add(json.loads(ls[-1])['digest']);t[s,i]=(mean(v),mean(v[30:60]))
    assert len(dig)==1
for k,n in enumerate(['all60','days31-60']):
    for s in 'ab':
        r=[t[s,i][k] for i in (1,2,3,4)]
        print(f'V1 {n} {s} mean={mean(r):.4f} min={min(r):.4f} rounds={[round(x,4) for x in r]} vs_a={100*(mean(r)/mean(t["a",i][k] for i in (1,2,3,4))-1):+.2f}%')
