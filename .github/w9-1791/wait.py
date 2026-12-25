# 候选臂：候场到第一档再去补给。
p='src/mind/agreements.rs';s=open(p,encoding='utf8').read()
def r(a,b):
    global s
    assert s.count(a)==1,a;s=s.replace(a,b)
r('n.severity<m)&&self.left(n)>cost&&self.affords(cost){','n.severity<m)&&self.affords(self.left(n)+cost){')
r('wait_until=wait_until.min(v.minute+self.left(n)-cost);','wait_until=wait_until.min(v.minute+self.left(n));')
open(p,'w',encoding='utf8',newline='\n').write(s)
