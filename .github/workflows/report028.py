import json,re,sys
from collections import Counter,defaultdict
def load(side):
    t=open(f'proof/test-{side}.log',encoding='utf8',errors='replace').read()
    get=lambda k:[json.loads(l) for l in re.findall(k+r' (\{.*\})',t)]
    return t,get('P028DAY'),get('P028HOUSE'),get('P028KIDS')
R={s:load(s) for s in ('base','candidate')}
for s,(t,d,h,_) in R.items():
    print('==',s,'days',len(d),re.findall(r'test result: .*|panicked at.*\n.*',t))
    for l in re.findall(r'^(?:HEALTH|SALT_BUCKETS|NUTRITION|ECONOMY|FUEL|REPAIR|WAREHOUSE day=140).*',t,re.M): print(l[:420])
print('\nWEEKLY 成人/儿童/有钱户儿童 [不缺,缺]')
W={s:re.findall(r'WEEKLY_NUTRITION week=(\d+) .*?counts=(\[\[.*?\]\])',R[s][0]) for s in R}
for a,b in zip(W['base'],W['candidate']):
    f=lambda c:' '.join(f'{n}/{o+n}={100*n/max(1,o+n):.2f}%' for o,n in json.loads(c))
    print(a[0],'|',f(a[1]),'|',f(b[1]))
print('\n分段：盐/燕麦/燕麦饼/口粮 成交笔 件 日末求购件 均价；滞留(家仓无盐而大人带盐的人日) 未取暖户日 外仓钱(末日) 在世(末日)')
for lo,hi in ((1,45),(46,90),(91,119),(120,140),(1,140)):
    for s in R:
        d=[x for x in R[s][1] if lo<=x['day']<=hi]
        if not d: continue
        out=[]
        for g in ('res_salt','res_oats','res_oat_flatbread','res_ration'):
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

    z=Counter()
    for x in R[s][2]:
        if x['day']<119 or x['store'] or any(p['salt'] for p in x['people']): continue
        k=x['short'];ad=[p for p in x['people'] if not p['child']]
        z['人日']+=k
        if not x['cash']: z['无钱']+=k
        elif any(p['kept'] and p['kept'][1]>0 for p in ad): z['有钱,以为家里还有']+=k
        elif x['bid']: z['有钱,已挂求购']+=k
        elif x['market']: z['有钱,没求购,有人在集市']+=k
        else: z['有钱,没求购,无人在集市']+=k
        if x['cash']: z['有钱者现钱合计']+=k*x['coin']
    print('  全家无盐的再分',dict(z))
print('\n同一批孩子（两侧当日都在世）的缺盐率，与只在一侧在世者')
for lo,hi in ((119,126),(127,133),(134,140)):
    n=Counter()
    for a,b in zip(R['base'][3],R['candidate'][3]):
        if not lo<=a['day']<=hi: continue
        A={**dict.fromkeys(a['bad'],1),**dict.fromkeys(a['good'],0)};B={**dict.fromkeys(b['bad'],1),**dict.fromkeys(b['good'],0)}
        for k in A.keys()&B.keys(): n['共']+=1;n['共旧']+=A[k];n['共新']+=B[k]
        for k in A.keys()-B.keys(): n['仅旧']+=1;n['仅旧缺']+=A[k]
        for k in B.keys()-A.keys(): n['仅新']+=1;n['仅新缺']+=B[k]
    print(f'D{lo}-{hi}',f"两侧都在世 {n['共']} 人日 旧{100*n['共旧']/max(1,n['共']):.1f}% 新{100*n['共新']/max(1,n['共']):.1f}%",f"仅旧侧 {n['仅旧缺']}/{n['仅旧']} 仅新侧 {n['仅新缺']}/{n['仅新']}")
