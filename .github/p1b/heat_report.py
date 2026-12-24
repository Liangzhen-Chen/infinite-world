import sys
seen=ties=0;diff=[]
for l in open(sys.argv[1],encoding='utf8'):
    if l.startswith('HEAT '):
        f=l.split();seen+=1;ties+=f[9]=='1'
        if f[7]!=f[8]:diff.append(l.strip())
print(f'HEAT calls={seen} exact_halves={ties} differs={len(diff)}')
for l in diff[:20]:print(l)
assert seen>1000
print('HEAT PASS' if not diff else 'HEAT DIFF')
