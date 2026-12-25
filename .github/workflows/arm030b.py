# 取证副本：nowell 去掉“外地人认得脚下聚落的公井”，其余同 fix。
import sys
side=sys.argv[1]
if side=='nowell':
    p='src/mind.rs'; s=open(p,encoding='utf8').read()
    a='let public_here=here_town.filter(|&t|Some(t)!=belief.town).and_then(|t|c.geo.adjacent[t.0].get(1..));'
    assert s.count(a)==1
    s=s.replace(a,'let public_here:Option<&[crate::index::Site]>=None;')
    open(p,'w',encoding='utf8',newline='\n').write(s)
