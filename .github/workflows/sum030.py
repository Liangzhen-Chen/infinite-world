# 把一局日志汇成一行 JSON。
import sys,json,re,statistics as st
from collections import Counter,defaultdict
side,seed,nudge,path,err=sys.argv[1:]
D=1440; town='loc_bs'
r=dict(side=side,seed=int(seed),nudge=int(nudge)); deaths=[];sales=[];posts=[];soft=Counter()
for l in open(path,encoding='utf8',errors='replace'):
    k,_,v=l.partition(' ')
    if k=='DEATH': deaths.append(json.loads(v))
    elif k=='SALE': sales.append(json.loads(v))
    elif k=='POST': posts.append(json.loads(v))
    elif k in('SOFT','EARLY'): soft[re.sub(r'(day|alive|counts|rates)=\S*.*','',v.strip()) or 'early']+=1
    elif k=='CENSUS':
        d=re.search(r'day=(\d+) (.*)',v); r['census'+d[1]]=json.loads(d[2])
    elif k=='SAVE':
        d=re.search(r'day=(\d+) bytes=(\d+)',v); r['bytes'+d[1]]=int(d[2])
    elif k=='HEALTH':
        d=re.search(r'day=(\d+) alive=(\d+)/.*trades=(\d+) market=(\d+).*mean_s=([\d.]+)',v)
        if d: r['alive'+d[1]]=int(d[2]);r['trades'+d[1]]=int(d[3]);r['mean'+d[1]]=float(d[5])
    elif l.startswith('test result'): r['result']=l.strip()[:60]
r['soft']=dict(soft); r['state']=[json.loads(l[6:]) for l in open(path,encoding='utf8',errors='replace') if l.startswith('STATE ')]
people=[d for d in deaths if d[2]]
for end in(45,90,140):
    x=[d for d in people if d[0]<=end*D]
    r[f'dead{end}']={w:dict(Counter('+'.join(d[5]).replace('status_','') or 'other' for d in x if (d[2]==town)==(w=='town'))) for w in('town','village')}
r['thirst']=[[d[0]//D+1,d[1],d[2],d[3],d[4]] for d in people if 'status_thirsty' in d[5]]
r['thirst_out_in_town']=sum(t[2]!=town and t[3]==town for t in r['thirst'])
r['thirst_out_any']=sum(t[3]!='' and t[2]!=t[3] for t in r['thirst'])
r['starve_with']=None
def food(good):
    o={}
    for a,b in((1,30),(31,90),(91,140),(1,140)):
        w=lambda t:(a-1)*D<=t<b*D
        S=[x for x in sales if x[3]==good and w(x[0])]; q=sum(x[4] for x in S)
        A=[x for x in posts if x[2]==good and x[7] and w(x[0])]; B=[x for x in posts if x[4]==good and w(x[0])]
        o[f'{a}-{b}']=dict(deals=len(S),qty=q,price=round(sum(x[5] for x in S)/q,4) if q else None,buyers=len({x[2] for x in S}),sellers=len({x[1] for x in S}),
            asks=len(A),askers=len({x[1] for x in A}),askq=sum(x[3] for x in A),askp=round(st.median(x[5]/x[3] for x in A),4) if A else None,
            bids=len(B),bidp=round(st.median(x[3]/x[5] for x in B),4) if B else None,rate=round(len(S)/(len(A)+len(B)),3) if A or B else None)
    return o
r['oats']=food('res_oats')
top=Counter(); 
for x in sales: top[x[3]]+=x[4]
r['sold']=dict(top.most_common(14))
if 'result' not in r: r['result']=open(err,encoding='utf8',errors='replace').read()[-400:]
print(json.dumps(r,ensure_ascii=False))
