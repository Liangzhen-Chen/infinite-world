import sys
def rd(p):
    d={}
    for l in open(p,encoding='utf8'):
        n,_,k=l.strip().partition(' ')
        if k:d[k]=d.get(k,0)+int(n)
    return d
a,b=map(rd,sys.argv[1:]);print('SAMPLES',sum(a.values()),sum(b.values()))
for k in sorted(a.keys()|b.keys(),key=lambda k:-abs(b.get(k,0)-a.get(k,0)))[:45]:print('HOT',b.get(k,0)-a.get(k,0),a.get(k,0),b.get(k,0),k[:120])
