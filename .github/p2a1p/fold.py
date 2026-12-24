# perf script 的样本 → 带内联帧的折叠栈。关掉地址随机化后，PIE 固定装在 BASE。
import sys,subprocess,collections,re
script,binary,out=sys.argv[1:4]
BASE=0x555555554000
stacks=[];cur=None
for line in open(script,encoding='utf8',errors='replace'):
    if not line.strip():
        if cur:stacks.append(tuple(cur))
        cur=None;continue
    if line[0] not in ' \t':cur=[];continue
    m=re.match(r'\s+([0-9a-f]+)\s+(.*)\s+\((.*)\)\s*$',line)
    if m and cur is not None:cur.append((int(m[1],16)-(BASE if m[3].endswith('/county') else 0),m[2],m[3]))
if cur:stacks.append(tuple(cur))
want=set()
for s in stacks:
    for k,(ip,sym,dso) in enumerate(s):
        if dso.endswith('/county'):want.add(ip if k==0 else ip-1)
want=sorted(want)
p=subprocess.run(['llvm-symbolizer','--obj='+binary,'-f','-i','-C','--output-style=GNU','--no-untag-addresses'],
    input='\n'.join(hex(a) for a in want)+'\n',capture_output=True,text=True)
blocks=p.stdout.split('\n\n') if '\n\n' in p.stdout else None
names={}
if blocks and len([b for b in blocks if b.strip()])==len(want):
    for a,b in zip(want,[b for b in blocks if b.strip()]):
        ls=b.strip().split('\n');fr=[]
        for i in range(0,len(ls)-1,2):
            loc=ls[i+1];loc=re.sub(r' \(discriminator.*','',loc);loc='/'.join(loc.split('/')[-2:])
            fr.append(re.sub(r'::h[0-9a-f]{16}$','',ls[i])+'@'+loc)
        names[a]=fr
else:
    print('symbolizer mismatch',len(want),len(blocks or []),p.stderr[:400])
folded=collections.Counter()
for s in stacks:
    fr=[]
    for k,(ip,sym,dso) in enumerate(s):
        a=ip if k==0 else ip-1
        fr+=names.get(a) or [re.sub(r'\+0x[0-9a-f]+$','',sym)+'@'+dso.split('/')[-1]]
    folded[' ;; '.join(reversed(fr))]+=1
with open(out,'w',encoding='utf8') as f:
    for k,n in folded.most_common():f.write(f'{n}\t{k}\n')
print('samples',len(stacks),'distinct',len(folded))
