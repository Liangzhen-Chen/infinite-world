# 只在取证副本里用。c：不推进离境的人，离境时照旧冻住身体。d：离境照常推进与扣账，入境换回离境时的身体。
import sys
p='src/game/caravan.rs';s=open(p,encoding='utf8').read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a);s=s.replace(a,b)
live='if self.actors.find(id).is_some_and(|a|!a.lost&&a.outside()){self.sojourn(c,id,&c.routes[t.route.ok_or(UNKNOWN)?])?;}'
leave='a.project_body(c,now,false,true);\n            a.visit.as_mut().unwrap().departed=Some(now);'
arm=sys.argv[1]
if arm=='c':
    r(live,'let _=(id,t,Self::sojourn);')
    r(leave,'a.visit.as_mut().unwrap().departed=Some(now);\n            a.anchor=None;')
if arm=='d':
    r('    gathered:Table<i64>,\n}','    gathered:Table<i64>,\n    #[serde(skip)]\n    frozen:Option<(i64,Body)>,\n}')
    r('gathered:Table::new()});','gathered:Table::new(),frozen:None});')
    r(leave,'a.visit.as_mut().unwrap().departed=Some(now);\n            a.anchor=None;\n            let kept=(a.settled,a.body.clone());\n            a.visit.as_mut().unwrap().frozen=Some(kept);')
    r('a.catch_up(c,self.minute);','if let Some(kept)=a.visit.as_mut().unwrap().frozen.take(){(a.settled,a.body)=kept;}\n            a.catch_up(c,self.minute);')
open(p,'w',encoding='utf8',newline='\n').write(s)
