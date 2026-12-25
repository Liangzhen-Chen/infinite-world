# 把一局日志汇成一行 JSON。
import sys,json,re
from collections import Counter
side,seed,path,err=sys.argv[1:]
D=1440; r=dict(side=side,seed=int(seed)); deaths=[]; soft=Counter(); fields={}
for l in open(path,encoding='utf8',errors='replace'):
    k,_,v=l.partition(' ')
    if k=='DEATH': deaths.append(json.loads(v))
    elif k in('SOFT','EARLY'): soft[re.sub(r'(day|alive|counts|rates)=\S*.*','',v.strip()) or 'early']+=1
    elif k=='FIELDS':
        d=re.search(r'day=(\d+) left=(-?\d+)',v); fields[int(d[1])]=int(d[2])
    elif k=='SETTLE':
        d=re.search(r'day=(\d+) (.*)',v); r['settle'+d[1]]=json.loads(d[2])
    elif k=='SAVE':
        d=re.search(r'day=(\d+) bytes=(\d+)',v); r['bytes'+d[1]]=int(d[2])
    elif k=='HEALTH':
        d=re.search(r'day=(\d+) alive=(\d+)/.*mean_s=([\d.]+)',v)
        if d: r['alive'+d[1]]=int(d[2]); r['mean'+d[1]]=float(d[3])
    elif l.startswith('test result'): r['result']=l.strip()[:60]
r['soft']=dict(soft)
if fields:
    top=max(fields.values()); r['ripe']=top; r['harvested_by140']=top-fields.get(140,top)
    r['fields']={d:fields[d] for d in sorted(fields) if d in(115,116,117,118,120,125,130,135,140)}
for end in(90,140):
    x=[d for d in deaths if d[2] and d[0]<=end*D]
    r[f'dead{end}']={}
    for d in x:
        key=d[2]+':'+('+'.join(c.replace('bneed_','') for c in d[5]) or 'other')
        r[f'dead{end}'][key]=r[f'dead{end}'].get(key,0)+1
th=[d for d in deaths if d[2] and any('water' in c for c in d[5])]
r['thirst']=[[d[0]//D+1,d[1],d[2],d[3],d[4]] for d in th]
r['thirst_out_in_other_town']=sum(1 for d in th if d[3] and d[2]!=d[3])
r['thirst_at_home_town']=sum(1 for d in th if d[2]==d[3])
for day in(45,140):
    if f'bytes{day}' in r and f'alive{day}' in r: r[f'per_alive{day}']=round(r[f'bytes{day}']/r[f'alive{day}'],1)
if 'result' not in r: r['result']=open(err,encoding='utf8',errors='replace').read()[-400:]
print(json.dumps(r,ensure_ascii=False))
