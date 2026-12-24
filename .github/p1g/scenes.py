# 五条玩家常识场景。每条中途存档，另起进程读档，两边接着做同样的事，界面与存档字节必须一致。
import base64,json,os,shutil,subprocess,sys,tempfile
EXE=os.path.abspath(sys.argv[1]); DAY='target/day0'
state=json.load(open(DAY+'/state.json',encoding='utf8')); C,O=state['county'],state['opening'][0]
P=C['parameters']; CARRY=P['stow']['carryKind']
class Game:
    def __init__(s,root):
        s.root=root; s.n=0
        s.p=subprocess.Popen([EXE,'../world',DAY,root],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
        s.call('createSession',{})
    def call(s,m,p):
        s.n+=1; s.p.stdin.write((json.dumps({'jsonrpc':'2.0','id':s.n,'method':m,'params':p})+'\n').encode()); s.p.stdin.flush()
        r=json.loads(s.p.stdout.readline()); assert 'error' not in r,r
        return r['result']
    def view(s):
        r=s.call('snapshot',{'route':'menu','body':{'payload':'ui','command':'view'}}); assert r['result']=='ok',r; return r
    def do(s,op,pick=None,numbers=None,expect='ok',**extra):
        v=s.view(); rows=[m for m in v['menu'] if op in (m['op'],m['act'])]
        assert rows,(op,'菜单里没有')
        m=rows[0]; slots={}
        for k,vals in m['slots'].items():
            want=(pick or {}).get(k); slots[k]=vals.index(want) if want is not None else 0
        r=s.call('act',{'route':'menu','body':{'payload':'act','act':m['act'],'slots':slots,'numbers':numbers or {},'stateSeq':v['stateSeq'],**extra}})
        assert expect is None or r['result']==expect,(op,pick,r.get('code'),r.get('facts'))
        return r
    def slot(s,op,n=0,expect='ok'):
        r=s.call('act',{'route':'menu','body':{'payload':'act','save':op,'saveSlot':n}}); assert r['result']==expect,r; return r
    def bytes(s):
        s.slot('save',7); return base64.b64decode(s.call('act',{'route':'save_export','body':{'slot':7}})['bytes'])
    def close(s): s.p.stdin.close(); s.p.wait()
def start():
    g=Game(tempfile.mkdtemp(prefix='scene-'))
    lodge=O['slots']['lodge'].index(C['homes'][O['slots']['place'][0]][0])
    r=g.call('act',{'route':'menu','body':{'payload':'act','act':O['act'],'slots':{'place':0,'lodge':lodge,'species':0,'origin':0}}}); assert r['result']=='ok'
    return g
def split(g,rest):
    g.slot('save'); before=g.view()
    root=tempfile.mkdtemp(prefix='scene-'); shutil.copytree(g.root,root,dirs_exist_ok=True)
    h=Game(root); assert h.slot('load')['save']['clockMinute']==before['now']['minute']
    assert h.view()==before,'读档后界面变了'
    a,b=rest(g),rest(h)
    assert a==b,'续玩结果不同'
    assert g.view()==h.view(),'续玩后界面不同'
    assert g.bytes()==h.bytes(),'续玩后存档字节不同'
    h.close(); return a
def have(v,res,where='carried'): return sum(int(x['balance']) for x in v['self'][where] if x['resource']==res)
def at(v): return (v['here'] or {}).get('place')
def held(v): return [e['subject'] for e in v['self']['holdings'] if e['kind']==CARRY]
def edible(m): return next(r for r in m['menu'] if r['op']=='ingest')['slots']['goods']

def bottom():
    '干粮一份份吃到见底：读档后不复生，菜单不再列出'
    g=start(); food='res_ration'; n=have(g.view(),food); assert n>0
    def rest(x):
        out=[]
        while have(x.view(),food):
            r=x.do('ingest',{'goods':food},{'qty':1},expect=None)
            if r['result']!='ok': x.do('time',numbers={'minutes':120}); out.append(r['code'])
            assert len(out)<60
        v=x.view(); assert food not in edible(v)
        return len(out),v['now']['minute']
    g.do('ingest',{'goods':food},{'qty':1}); assert have(g.view(),food)==n-1
    print('  ',split(g,rest)); g.slot('save'); g.slot('load'); v=g.view(); assert have(v,food)==0 and food not in edible(v); g.close()
def travel():
    '走到别的村镇存档：人在当地，看不到家里实时的货，走回来东西还在'
    g=start(); v=g.view(); home=at(v); town=v['here']['chain'][1:3]
    place=next(p for m in v['menu'] if m['op']=='walk' for p in m['slots']['place'] if C['places'][p].get('town')!=C['places'][home].get('town') and C['places'][p].get('town'))
    stored=v['self']['stored']; assert stored
    def there(x):
        for _ in range(40):
            if at(x.view())==place: break
            x.do('walk',{'place':place})
        w=x.view(); assert at(w)==place; return w
    w=there(g); assert C['places'][place]['town'] in w['here']['chain']
    def rest(x):
        w=x.view(); assert w['scene'] and json.dumps(home) not in json.dumps(w['scene']),'外镇画面里出现了家'
        for m in w['menu']:
            if m['op']=='stow' and m['act']=='act_stow_pick': assert 'res_oats' not in m['slots']['goods'],'隔着村镇拿到了家里的货'
        assert 'res_oats' not in edible(w),'隔着村镇吃到了家里的货'
        for _ in range(40):
            if at(x.view())==home: break
            near=next(m for m in x.view()['menu'] if m['op']=='walk')['slots']['place']
            x.do('walk',{'place':home if home in near else next(p for p in near if C['places'][p].get('town')==C['places'][home]['town'])})
        u=x.view(); assert at(u)==home and have(u,'res_oats','stored')>0; return u['now']['minute'],place
    print('  ',split(g,rest)); g.close()
def midway():
    '半路存档：走到一半读档接着走，到达时刻、疲劳和落点与没存过一样'
    g=start(); v=g.view()
    row=next(m for m in v['menu'] if m['op']=='walk'); home=at(v)
    far=max((p for p in row['slots']['place'] if C['places'][p].get('landing')),key=lambda p:abs(C['places'][p]['landing']['x']-C['places'][home]['landing']['x'])+abs(C['places'][p]['landing']['y']-C['places'][home]['landing']['y']))
    r=g.do('walk',{'place':far},leg=5); assert r['advancedMinutes']<=5 and at(g.view())!=far
    def rest(x):
        n=0
        while at(x.view())!=far:
            x.do('walk',{'place':far},leg=17); n+=1; assert n<200
        return n,x.view()['now']['minute'],x.view()['self']['needs']
    print('  ',split(g,rest)[:2]); g.close()
def load():
    '放下、拾起随身的锅，再一次背走一大袋粮：负重和持有清单跟着变，读档不多不少'
    g=start(); v=g.view(); pot='res_cooking_pot'; assert held(v) and have(v,pot)==1; piece=held(v)[0]
    g.do('act_stow_put',{'goods':pot},{'qty':1}); w=g.view()
    assert piece not in held(w) and have(w,pot)==0 and have(w,pot,'stored')==1
    def rest(x):
        x.do('act_stow_pick',{'goods':pot},{'qty':1}); u=x.view(); assert held(u).count(piece)==1 and have(u,pot)==1 and have(u,pot,'stored')==0
        oats=have(u,'res_oats','stored'); x.do('act_stow_pick',{'goods':'res_oats'},{'qty':3000}); u=x.view()
        assert have(u,'res_oats')==3000 and have(u,'res_oats','stored')==oats-3000
        far=next(m for m in u['menu'] if m['op']=='walk')['slots']['place'][0]; r=x.do('walk',{'place':far}); return r['advancedMinutes'],held(x.view())
    out=split(g,rest); print('  ',out)
    light=start(); assert light.do('walk',{'place':next(m for m in light.view()['menu'] if m['op']=='walk')['slots']['place'][0]})['advancedMinutes']<=out[0],'背得重反而走得快'
    light.close(); g.close()
def streak():
    '连续操作挂单、反复覆盖存档，主档坏了退回上一份并说清早了多久；界面上的单子随之回到当时'
    g=start(); coin='res_coin_civic'
    g.do('offer.post',{'goods':coin,'want':'res_ration'},{'qty':2,'wantQty':1,'minutes':720}); g.slot('save'); first=g.view()
    mine=[o for o in first['offers'] if o['mine']]; assert len(mine)==1
    for m in (10,20,30): g.do('time',numbers={'minutes':m})
    g.do('offer.post',{'goods':coin,'want':'res_salt'},{'qty':1,'wantQty':1,'minutes':720}); g.slot('save')
    assert len([o for o in g.view()['offers'] if o['mine']])==2
    path=g.root+'/county/slot-0/manifest.json'; whole=open(path,'rb').read(); open(path,'wb').write(whole[:len(whole)//2])
    r=g.slot('load')['save']; assert r['previous'] and r['rollbackMinutes']>=60,r
    assert g.view()==first,'退回后的界面不是当时的界面'
    g.slot('save'); print('  回退',r['rollbackMinutes'],'分'); print('  ',split(g,lambda x:[x.do('time',numbers={'minutes':60})['result'] for _ in range(8)]))
    g.close()
for scene in (bottom,travel,midway,load,streak):
    print('SCENE',scene.__doc__,flush=True); scene(); print('SCENE PASS',scene.__name__,flush=True)
