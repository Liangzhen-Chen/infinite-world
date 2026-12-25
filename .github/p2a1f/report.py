import json,sys,pathlib,subprocess,hashlib
seed,d=sys.argv[1],int(sys.argv[2])
rows=lambda s:open(f'proof/{s}.log',encoding='utf8').read().splitlines()
def side(s):
    ls=rows(s);end=json.loads(ls[-1])
    root=next(json.loads(l)['root'] for l in ls if l.startswith('{"manifest"'))
    slot=pathlib.Path(root,'county')
    man=json.loads((slot/'slot-0'/'manifest.json').read_text(encoding='utf8'))
    counts=[json.loads(l[7:]) for l in ls if l.startswith('COUNTY ')]
    for r in counts:r.pop('profile',None)
    out=subprocess.run(['target/release/county','--inspect-save','../world/','target/day0/',str(slot/'slot-0')],cwd=f'{s}/engine-rs',capture_output=True,check=True).stdout.split(b'\n')
    st=json.loads(out[1])
    stock={}
    for row in st['ledger']['goods'].values():
        for l in row.values():stock[l['resource']]=stock.get(l['resource'],0)+int(l['qty'])
    pop=sum(not a.get('lost') for a in st['actors'].values())
    return dict(end=end,man=man,counts=counts,state=hashlib.sha256(out[1]).hexdigest(),stock=stock,pop=pop,slot=slot)
a,b=side('a'),side('b')
probe=subprocess.run(['../../art/side-b/bin/probe','--exact','session::save_v2::p1g_probe','--nocapture'],cwd='b/engine-rs',env={'P1G_ROOT':str(b['slot'])},capture_output=True,text=True)
line=[l[l.index('P1G ')+4:] for l in probe.stdout.splitlines() if 'P1G {' in l]
assert line,probe.stdout+probe.stderr
old=json.loads(line[0])
ok=[]
def check(name,x,y,show=True):
    ok.append(x==y);print(f'F0 seed={seed} D{d} {name}','EQUAL' if x==y else 'DIFF',(x if show else '') if x==y else (x,y))
check('population',a['pop'],b['pop'])
check('stock_and_coin',a['stock'],b['stock'],False)
print('  coins',{k:v for k,v in b['stock'].items() if 'coin' in k or 'silver' in k or 'copper' in k})
for k in ('offerSeq','events','inputs'):check(k,a['end'][k],b['end'][k])
check('daily_counts',a['counts'],b['counts'],False);ok.append(len(a['counts'])==d)
print('  decisions',sum(r.get('decisions',0) for r in a['counts']),sum(r.get('decisions',0) for r in b['counts']),'event_count',a['counts'][-1].get('event_count'),b['counts'][-1].get('event_count'))
check('state_json_sha256',a['state'],b['state'])
check('p1g_saveDigest',a['man']['saveDigest'],old['saveDigest'])
check('p1g_merkleRoot',a['man']['merkleRoot'],old['merkleRoot'])
check('p1g_blocks',{k:v['rawSha256'] for k,v in a['man']['blocks'].items()},{k:v['rawSha256'] for k,v in old['blocks'].items()},False)
raw=lambda m:sum(v['rawLen'] for v in m['blocks'].values())
print(f"SIZE seed={seed} D{d} raw a={raw(a['man'])} b={raw(b['man'])} file a={a['end']['bytes']} b={b['end']['bytes']} ratio={b['end']['bytes']/a['end']['bytes']:.4f} blocks={len(b['man']['blocks'])}")
print('  tail',{s:{k:v for k,v in x['end'].items() if isinstance(v,(int,float)) and ('econd' in k or 's' ==k[-1] or 'ms' in k.lower())} for s,x in (('a',a),('b',b))})
good=all(ok) and len(b['man']['blocks'])>8 and a['end']['viewMatches'] and b['end']['viewMatches']
print('PASS' if good else 'FAIL');sys.exit(not good)
