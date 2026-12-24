import json,re,sys
from collections import Counter,defaultdict
def load(side):
    t=open(f'proof/test-{side}.log',encoding='utf8',errors='replace').read()
    get=lambda k:[json.loads(l) for l in re.findall(k+r' (\{.*\})',t)]
    return t,get('P028DAY'),get('P028HOUSE')
R={s:load(s) for s in ('base','candidate')}
for s,(t,d,h) in R.items():
    print('==',s,'days',len(d),re.findall(r'test result: .*|panicked at.*\n.*',t))
    for l in re.findall(r'^(?:HEALTH|SALT_BUCKETS|NUTRITION|ECONOMY|FUEL|REPAIR|WAREHOUSE day=140).*',t,re.M): print(l[:420])
print('\nWEEKLY 成人/儿童/有钱户儿童 [不缺,缺]')
W={s:re.findall(r'WEEKLY_NUTRITION week=(\d+) .*?counts=(\[\[.*?\]\])',R[s][0]) for s in R}
for a,b in zip(W['base'],W['candidate']):
    f=lambda c:' '.join(f'{n}/{o+n}={100*n/max(1,o+n):.2f}%' for o,n in json.loads(c))
    print(a[0],'|',f(a[1]),'|',f(b[1]))
print('\n分段：盐/面包/麦 成交笔 件 日末求购件 均价；滞留(家仓无盐而大人带盐的人日) 未取暖户日 外仓钱(末日) 在世(末日)')
for lo,hi in ((1,45),(46,90),(91,119),(120,140),(1,140)):
    for s in R:
        d=[x for x in R[s][1] if lo<=x['day']<=hi]
        if not d: continue
        out=[]
        for g in ('res_salt','res_bread','res_wheat_grain'):
            p=defaultdict(lambda:[0,0])
            for x in d:
                for k,(n,m) in x['goods'][g]['price'].items(): p[k][0]+=n;p[k][1]+=m
            out.append(f"{g[4:]} {sum(x['goods'][g]['deals'] for x in d)} {sum(x['goods'][g]['qty'] for x in d)} {sum(x['goods'][g]['bidQty'] for x in d)} "+','.join(f'{k[9:]}:{m/n:.3f}' for k,(n,m) in sorted(p.items()) if n))
        print(f'D{lo}-{hi} {s[:4]}',' | '.join(out),'| 滞留',sum(x['withheld'] for x in d),'冷',sum(x['cold'] for x in d),'/',sum(x['homes'] for x in d),'钱',d[-1]['coin'],'在世',d[-1]['alive'])
print('\norg_house_hw_22 D34-46')
for s in R:
    for x in R[s][2]:
        if x['house']=='org_house_hw_22' and x['day']<=46:
            print(s[:4],x['day'],'仓',x['store'],' '.join(f"{p['id'][7:]}{'(孩)' if p['child'] else ''} 缺{p['lack']} 带{p['salt']} 余{p['spare']} 记人{p['kin']} 记仓{p['kept'][1] if p['kept'] else '-'}" for p in x['people']))
print('\n第0步探针 D119-140 缺盐儿童人日')
for s in R:
    c=Counter();fam=Counter();n=0
    for x in R[s][2]:
        if x['day']<119: continue
        k=x['short'];n+=k;ad=[p for p in x['people'] if not p['child']]
        c['家仓空' if x['store']==0 else '家仓有盐']+=k
        c['有钱' if x['cash'] else '无钱']+=k
        c['无大人在世']+=k*(not ad)
        c['大人带盐']+=k*any(p['salt'] for p in ad)
        c['大人带盐且有自认余量']+=k*any(p['salt'] and p['spare']>0 for p in ad)
        c['大人带盐,家仓空']+=k*(x['store']==0 and any(p['salt'] for p in ad))
        c['家仓空而有大人记得有盐']+=k*(x['store']==0 and any(p['kept'] and p['kept'][1]>0 for p in ad))
        c['全家无盐']+=k*(x['store']==0 and not any(p['salt'] for p in x['people']))
        c['全家无盐且无钱']+=k*(x['store']==0 and not any(p['salt'] for p in x['people']) and not x['cash'])
        for p in ad: fam['记全' if p['kin']>=len(x['people'])-1 else f"漏{len(x['people'])-1-p['kin']}人"]+=1
    print(s,'儿童人日',n,'户',len({x['house'] for x in R[s][2] if x['day']>=119}),dict(c),'| 大人记得家人',dict(fam))
