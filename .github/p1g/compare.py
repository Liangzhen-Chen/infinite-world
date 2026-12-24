# 用法：compare.py <种子>            a 基线 v1 对 b 本卡 v2，另加 b 逐日存读、b 从三个窗口的存档续跑
#       compare.py <种子> <类> <侧>   把一类例外也在存盘时剔除（none 为本卡原样），一天当中多个时刻存读，看是否与连续运行分岔
#                                    每天零点会统一清扫，只在零点存读等于没剔，所以时刻逐日错开，并数出真正剔掉的行数
import base64,gzip,hashlib,json,lzma,os,shutil,subprocess,sys,tempfile,threading
from norm import norm,diff,CARRY
seed=sys.argv[1]; variant=sys.argv[2:]
DAYS=int(os.environ.get('DAYS','140')); WIN=[d for d in tuple(map(int,os.environ.get('WIN','10,30,45,90,140').split(','))) if d<=DAYS]
exe=lambda side:os.path.abspath(side+'/engine-rs/target/release/county')
D0={s:json.load(open(s+'/engine-rs/target/day0/state.json',encoding='utf8')) for s in (['b'] if variant else ['a','b'])}
C,O=D0['b']['county'],D0['b']['opening'][0]
class Rpc:
    def __init__(s,side,root,env={}):
        s.side=side; s.root=root; s.n=0; s.counts=[]; s.dropped=[0]*9
        s.p=subprocess.Popen([exe(side),'../world','target/day0',root],cwd=side+'/engine-rs',stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={**os.environ,'COUNTY_METRICS':'1',**env})
        s.t=threading.Thread(target=s.drain); s.t.start(); s.call('createSession',{})
    def drain(s):
        for l in s.p.stderr:
            if l.startswith(b'DROPPED '): s.dropped=[x+int(y) for x,y in zip(s.dropped,l.split()[1:])]
            if l.startswith(b'COUNTY '): r=json.loads(l[7:]); r.pop('profile',None); s.counts.append(r)
    def call(s,m,p):
        s.n+=1; s.p.stdin.write((json.dumps({'jsonrpc':'2.0','id':s.n,'method':m,'params':p})+'\n').encode()); s.p.stdin.flush()
        r=json.loads(s.p.stdout.readline()); assert 'error' not in r,r
        return r['result']
    def slot(s,op,n):
        r=s.call('act',{'route':'menu','body':{'payload':'act','save':op,'saveSlot':n}}); assert r['result']=='ok',r
    def view(s):
        r=s.call('snapshot',{'route':'menu','body':{'payload':'ui','command':'view'}}); assert r['result']=='ok'
        r['self']['holdings'].sort(key=lambda e:e['subject']); return r
    def close(s): s.p.stdin.close(); s.p.wait(); s.t.join()
def birth(r):
    lodge=O['slots']['lodge'].index(C['homes'][O['slots']['place'][0]][0])
    x=r.call('act',{'route':'menu','body':{'payload':'act','act':O['act'],'slots':{'place':0,'lodge':lodge,'species':0,'origin':0}}}); assert x['result']=='ok'
def read(side,root,n):
    if side=='a':
        raw=open(f'{root}/county/{n}.json','rb').read(); p=json.loads(raw); return None,json.loads(p['shards'][p['manifest']['shardDigests']['state']]),len(raw)
    out=subprocess.run([exe(side),'--inspect-save','../world','target/day0',f'{root}/county/slot-{n}'],cwd=side+'/engine-rs',stdout=subprocess.PIPE,check=True).stdout.split(b'\n')
    m=json.loads(out[0]); return m,json.loads(out[1]),None
dropped={}; got={}; views={}; counts={}; raws={}; fail=[]
def cuts(d,day): return sorted({b+(d*97)%479+1 for b in (0,480,960)}|{day-1})+[day]
def run(name,side,daily=False,since=None,split=False):
    try:
        root=tempfile.mkdtemp(prefix=name+'-'); d=0
        if since is not None:
            os.makedirs(root+'/county'); shutil.copytree(since[1],root+'/county/slot-0'); d=since[0]
        dump=root+'/raw.bin'
        r=Rpc(side,root,{'COUNTY_DUMP_RAW_SAVE':dump} if side!='a' else {})
        if since is None: birth(r); views[name,0]=r.view()
        else: r.slot('load',0)
        while d<DAYS:
            at=0
            for t in cuts(d,C['day']) if split else [C['day']]:
                x=r.call('step',{'minutes':t-at}); assert x['result']=='ok' and x['advancedMinutes']==t-at,x; at=t
                if split and name=='v' and t<C['day']: r.slot('save',1); r.slot('load',1)
            d+=1
            if daily: r.slot('save',1); r.slot('load',1)
            if d in WIN:
                r.slot('save',0); m,s,size=read(side,root,0); views[name,d]=r.view()
                if name=='b':
                    shutil.copytree(root+'/county/slot-0',f'{keep}/{d}'); raws[d]=open(dump,'rb').read()
                    e=base64.b64decode(r.call('act',{'route':'save_export','body':{'slot':0}})['bytes'],validate=True); assert e==raws[d]
                got[name,d]=(m,s,size)
        r.close(); counts[name]=r.counts; dropped[name]=r.dropped
    except BaseException as e: fail.append((name,repr(e))); raise
def together(jobs):
    ts=[threading.Thread(target=run,args=j[:2],kwargs=j[2]) for j in jobs]
    [t.start() for t in ts]; [t.join() for t in ts]; assert not fail,fail
# craft_rechecks 数的是取料缓存重算了几回，读档重建索引必然多算，不是行为。只在与读过档的一侧比较时去掉。
work=lambda rows:[{**r,'counts':{k:v for k,v in r['counts'].items() if k!='craft_rechecks'}} for r in rows]
keep=tempfile.mkdtemp(prefix='keep-'); ok=True
sha=lambda x:hashlib.sha256(json.dumps(x,sort_keys=True).encode()).hexdigest()
def same(label,d,x,y,extra=()):
    x,y=norm(x,C,extra),norm(y,C,extra); o=[]
    if x!=y: diff('',x,y,o)
    print(f'{label} seed={seed} D{d} equal={x==y} fingerprint={sha(x)[:16]}/{sha(y)[:16]}',*(str(v)[:220] for v in o[:8]),sep='\n   ' if o else ' ',flush=True)
    return x==y
if variant:
    kind,side=variant
    together([('b','b',{'split':True}),('v',side,{'split':True})])
    r=[same(f'EXCEPTION {kind}',d,got['b',d][1],got['v',d][1],(kind,)) for d in WIN]
    n=dict(zip(['people','trials','stock','kin','deals','orders','prices','observations','markets'],dropped['v']))
    print(f'EXCEPTION {kind} seed={seed} rows_dropped_at_save={n}')
    real=n[kind]>0 if kind!='none' else any(list(n.values())[:6])
    c=work(counts['b'])==work(counts['v'])
    print(f'EXCEPTION {kind} seed={seed}','NO-EVIDENCE' if not real else 'ZERO-DIVERGENCE' if all(r) and c else 'DIVERGED','daily_counts_equal=',c)
    sys.exit(0)
# 开局快照只少了随身边。
def strip(x):
    if isinstance(x,dict): return {k:([strip(e) for e in v if e.get('kind')!=CARRY] if k=='holdings' else strip(v)) for k,v in x.items()}
    return [strip(e) for e in x] if isinstance(x,list) else x
day0=strip(D0['a'])==D0['b']; ok&=day0; print(f'DAY0 seed={seed} equal_without_carry_edges={day0}')
together([('a','a',{}),('b','b',{}),('daily','b',{'daily':True})])
together([(f'from{d}','b',{'since':(d,f'{keep}/{d}')}) for d in WIN if d in (10,30,90) and d<DAYS])
for d in WIN:
    (_,a,v1),(m,b,_)=got['a',d],got['b',d]
    ok&=same('V0',d,a,b)
    f=lambda s:(s['minute'],s['offer_seq'],len(s['events']),len(s['inputs']))
    row=f(a)==f(b); ok&=row; print(f'V0 seed={seed} D{d} minute,offerSeq,events,inputs={f(b)} equal={row} saveDigest={m["saveDigest"]}')
    for name in ('daily','from10','from30','from90'):
        if (name,d) in got:
            e=got[name,d][0]==m; ok&=e; print(f'CONTINUE {name} seed={seed} D{d} manifest_equal={e}')
    blocks={k:x['rawLen'] for k,x in m['blocks'].items()}; raw=raws[d]
    print(f'SIZE seed={seed} D{d} v1_json={v1} v2_package={len(raw)} v2_raw={sum(blocks.values())} ratio={len(raw)/v1:.4f} base64={-(-len(raw)//3)*4} gzip9={len(gzip.compress(raw,9))} xz={len(lzma.compress(raw))} blocks={blocks}')
for d in [0]+WIN:
    v=[views[n,d] for n in ('a','b')]; o=[]; diff('',*v,o); ok&=not o; print(f'VIEW seed={seed} D{d} equal={not o}',*(str(x)[:200] for x in o[:6]))
for x,y in (('a','b'),('b','daily')):
    o=[]; diff('',counts[x],counts[y],o)
    if o: print('COUNTS',x,y,*(str(v)[:160] for v in o[:8]),sep='\n   ')
same_counts=counts['a']==counts['b'] and work(counts['b'])==work(counts['daily']) and len(counts['a'])==DAYS; ok&=same_counts
print(f'V0 seed={seed} daily_counts_equal={same_counts} days={len(counts["a"])}')
os.makedirs('proof',exist_ok=True)
for d in raws:
    if d in (45,140): open(f'proof/raw-seed{seed}-D{d}.bin','wb').write(raws[d])
print('V0','PASS' if ok else 'FAIL'); sys.exit(not ok)
