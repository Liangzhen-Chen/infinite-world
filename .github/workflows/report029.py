import json,re,glob
from collections import Counter
for side in ('base','candidate'):
    t=open(f'proof/test-{side}.log',encoding='utf8',errors='replace').read()
    print('=====',side,re.findall(r'test result: .*|panicked at.*\n.*',t))
    for l in re.findall(r'^(?:HEALTH|SALT_BUCKETS|NUTRITION|FUEL|REPAIR|WAREHOUSE day=(?:45|90|140)|ECONOMY|WEEKLY_NUTRITION week=(?:1[0-9]|20)).*',t,re.M): print(l[:420])
    get=lambda k:[json.loads(x) for x in re.findall(k+r' (\[.*\])',t)]
    away=get('P029AWAY')
    n=Counter(); e=Counter()
    for m,i,visit,homeless,dressed,el,x in away:
        k=('商队' if visit else '无家' if homeless else '本地外宿')+('有衣' if dressed else '无衣'); n[k]+=1; e[k]+=x
    print('外宿受寒 次数',dict(n),'平均多耗(需求份额%)',{k:round(e[k]/n[k]/1e6,3) for k in n},'人数',len({r[1] for r in away}))
    print('失效委托仍归本人',get('P029LAPSED')[:20],len(get('P029LAPSED')))
    refuse=re.findall(r'^SETTLE (\d+) (\S+) (\S+)',t,re.M)
    print('结算拒因',dict(Counter(r[2] for r in refuse)))
    for f in sorted(glob.glob(f'proof/cloud-{side}-*.log')):
        for l in open(f,encoding='utf8'):
            if l.startswith('{"days"'):
                r=json.loads(l); print(f,'窗口均值',[round(w['mean'],4) for w in r['windows']],{k:r[k] for k in r if k in('alive','lost','causes','peak')})
            elif l.startswith('{"census"'):
                r=json.loads(l); print('  普查',r['census'],{k:r[k] for k in ('live','lost','causes','byKind')},'首死',(r.get('firstDeath') or {}).get('at'))
            elif l.startswith('{"minute"'): print('  终局',l[:300].strip())
