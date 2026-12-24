# 两版局面归一后比较。只抹平本卡批准的形状变化：随身边、known/memory/entry/origin_houses/person_slot、亲属排列、过期项。
import json,sys
CARRY='hk_carrying'
UNIT=100000000
def fresh(t,p,now):
    age=now-t['minute']; span=p['stability']
    for _ in range(t['repeats']):
        if span>=age: return True
        span=span*p['reinforce']//UNIT
    return age<=span
def lapse(a,p,now,extra=()):
    r=a['recall']
    for k in ('prices','markets'):
        if k in extra: r[k]=[x for x in r.get(k,[]) if fresh(x['time'],p,now)]
    if 'observations' in extra: a['observations']=[x for x in a['observations'] if fresh({'minute':x['minute'],'repeats':x['encounters']},p,now)]
    for k,f in (('people','time'),('stock','time'),('kin','seen')): r[k]=[x for x in r.get(k,[]) if fresh(x[f],p,now)]
    r['orders']=[x for x in r.get('orders',[]) if fresh(x[2],p,now)]
    r['deals']=[x for x in r.get('deals',[]) if now-x['minute']<p['history'] and now-x['minute']<=p['stability']]
    a['trials']=[x for x in a.get('trials',[]) if fresh(x['seen'],p,now)]
def norm(st,c,extra=()):
    now=st['minute']; people=st['actors']
    ids=list(people)
    if all('person_slot' in a for a in people.values()): ids.sort(key=lambda k:people[k]['person_slot'])
    else: ids.sort(key=lambda k:((people[k].get('visit') or {}).get('first') if people[k].get('visit') else -1,k))
    out={k:v for k,v in st.items() if k!='actors'}
    rows={}
    for i in ids:
        a=dict(people[i])
        for k in ('memory','entry','origin_houses','person_slot'): a.pop(k,None)
        own=[e for e in people[i]['body']['holdings'] if e['kind']==CARRY]
        lots=[l for l in st['ledger']['goods'].get(i,{}).values() if l['holding']==CARRY and l['place'] is None]
        derived=[{'kind':CARRY,'subject':l['instance'],'template':(st['created'].get(l['instance']) or {}).get('template') or c['items'][l['resource']]['item']} for l in lots]
        if 'person_slot' in people[i]: assert not own,i; own=derived
        a['carried']=sorted(own,key=lambda e:e['subject'])
        a['body']=dict(a['body']); a['body']['holdings']=sorted((e for e in a['body']['holdings'] if e['kind']!=CARRY),key=lambda e:json.dumps(e,sort_keys=True))
        r=dict(a['recall'])
        r['kin']=sorted(r.get('kin',[]),key=lambda k:k['id']); a['recall']=r
        lapse(a,c['parameters'],now,extra)
        rows[i]=a
    out['actors']=rows; out['order']=ids
    return out
def diff(p,x,y,out):
    if len(out)>40: return
    if type(x)!=type(y): out.append((p,x,y)); return
    if isinstance(x,dict):
        for k in sorted(set(x)|set(y)):
            if k not in x or k not in y: out.append((p+'/'+k,k in x,k in y))
            else: diff(p+'/'+k,x[k],y[k],out)
    elif isinstance(x,list):
        if len(x)!=len(y): out.append((p,len(x),len(y))); return
        for i,(u,v) in enumerate(zip(x,y)): diff(f'{p}/{i}',u,v,out)
    elif x!=y: out.append((p,x,y))
