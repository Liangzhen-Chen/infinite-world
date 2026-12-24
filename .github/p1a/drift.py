import json,sys
def load(s):
    ls=open(f'proof/{s}-140.log',encoding='utf8').read().splitlines()
    root=next(json.loads(l)['root'] for l in ls if l.startswith('{"manifest"'))
    p=json.load(open(root+'/county/0.json'))
    return json.loads(p['shards'][p['manifest']['shardDigests']['state']]),json.loads(ls[-1])
def walk(a,b,path,out):
    if a==b:return
    if type(a) is type(b) and isinstance(a,dict):
        for k in sorted(a.keys()|b.keys()):
            if k not in a or k not in b:out.append((path+'/'+k,a.get(k,'<absent>'),b.get(k,'<absent>')))
            else:walk(a[k],b[k],path+'/'+k,out)
    elif type(a) is type(b) and isinstance(a,list) and len(a)==len(b):
        for i,(x,y) in enumerate(zip(a,b)):walk(x,y,f'{path}[{i}]',out)
    elif isinstance(a,list) and isinstance(b,list):
        out.append((path+' (rows)',[x for x in a if x not in b],[y for y in b if y not in a]))
    else:out.append((path,a,b))
base,x=load('a')
K=['digest','offerSeq','events','inputs','bytes']
print('A',{k:x[k] for k in K})
for s in sys.argv[1:]:
    st,y=load(s);out=[];walk(base,st,'',out)
    print(s,{k:y[k] for k in K},'equal=',all(x[k]==y[k] for k in K),'diffs=',len(out))
    for p,a,b in out[:12]:print('  ',p,'\n     A:',json.dumps(a)[:500],'\n     B:',json.dumps(b)[:500])
