# 判据在跑之前定下：每组 A B B A，线性漂移在组内抵消。噪声带取组内两次 A 之差的绝对值均值。
import json
from statistics import mean
def run(k):
    ls=open(f'proof/r-{k}.log',encoding='utf8').read().splitlines()
    c=[json.loads(l[7:])['counts'] for l in ls if l.startswith('COUNTY ')]
    assert len(c)==60
    n=sum(x['due']+x['alarm']+x['heard'] for x in c)
    return sum(json.loads(l)['seconds'] for l in ls if l.startswith('{"phase":"day"'))*1e6/n,n
A,B,noise,N=[],[],[],set()
for i in range(1,5):
    v=[run(f'{i}{p}') for p in ('a1','b1','b2','a2')];N|={x[1] for x in v}
    a1,b1,b2,a2=[x[0] for x in v];A+=[a1,a2];B+=[b1,b2];noise.append(abs(a1-a2))
    print(f'ABBA {i} a={a1:.4f} b={b1:.4f} b={b2:.4f} a={a2:.4f} change={100*((b1+b2)/(a1+a2)-1):.3f}%')
assert len(N)==1
a,b,z=mean(A),mean(B),mean(noise)
print(f'ABBA total A={a:.4f} B={b:.4f} change={100*(b/a-1):.3f}% noise={z:.4f} ({100*z/a:.3f}%)','PASS' if b<=a+z else 'FAIL')
