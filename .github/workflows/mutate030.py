# 逐项拆掉一处机制，对应单测必须红。
import subprocess,re,sys
M='src/mind.rs';X='src/mind/exchange.rs';V='src/mind/vessel.rs';W='src/mind/work.rs';C='src/game/custody.rs'
rows=[
('地标不可见','a_visitor',C,'c.geo.town[self.location.0].map_or(&[],|town|&c.geo.adjacent[town.0][1..])','{let _=c;&[]}'),
('只在路线上不认','a_visitor',M,'||landmarks.binary_search(&site).is_ok()',''),
('不卸货','someone_pinned',V,'if v.speed>0{return None;}','if v.speed>=0{return None;}'),
('有一枚钱就不挣','hunger_with',M,'let may_earn=!felt||lacking;','let may_earn=!felt||broke;'),
('不先买','hunger_with',M,'let buying=felt&&!broke;','let buying=false;'),
('微饿停购料','a_mildly',W,'&&self.on_sale(i)){return required;}','){return required;}'),
('按口袋定价','spare_goods',X,'if spare>0{return Some(self.clearing(name,coin,qty,spare));}',''),
('没卖过就不挂价','spare_goods',X,'self.hours.1.and_then(|_|self.first_ask(good,spare))','None::<(&str,i64,i64)>'),
('不提前补粮','a_household',X,'if self.hours.1.is_none(){return rows;}','if true{return rows;}'),
]
bad=0
for name,test,p,a,b in rows:
    s=open(p,encoding='utf8').read(); n=s.count(a); assert n>=1,(name,n)
    open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,b))
    o=subprocess.run(['cargo','test','--release','--locked','--lib','survival_030a::'],capture_output=True,text=True)
    open(p,'w',encoding='utf8',newline='\n').write(s)
    red=re.findall(r'^test \S*::(\w+) \.\.\. FAILED',o.stdout,re.M)
    ok=any(r.startswith(test) for r in red); bad+=not ok
    print(('红 ' if ok else '没红 ')+name,red, '' if red or 'test result' in o.stdout else o.stderr[-1500:],flush=True)
sys.exit(bad>0)
