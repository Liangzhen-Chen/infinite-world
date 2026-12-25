# 只在取证副本里用。c：不推进离境的人，离境时照旧冻住身体。d：离境照常推进与扣账，入境换回离境时的身体。
import sys
p='src/game/caravan.rs';s=open(p,encoding='utf8').read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a);s=s.replace(a,b)
live='if self.actors.find(id).is_some_and(|a|!a.lost&&a.outside()){self.sojourn(c,id,&c.routes[t.route.ok_or(UNKNOWN)?])?;}'
leave='a.project_body(c,now,false,true);\n            a.visit.as_mut().unwrap().departed=Some(now);'
arm=sys.argv[1]
# p：冻住的身体加抖动。q：真实身体加抖动。只在第二次入境抖一次，正负对称，让同一种子岔成真正独立的局。
if arm in 'pq':
    r('            v.trips+=1;\n','''            v.trips+=1;
            let second=v.trips==2;
''')
    r('            if !self.border(c,id,r,true,Some(ActorSpec','''            let k=std::env::var("EV_K").map_or(0,|x|x.parse::<u64>().unwrap());
            if second&&k>0{
                for (i,n) in a.body.needs.iter_mut().enumerate().filter(|(_,n)|n.severity>0){
                    let mut h=std::collections::hash_map::DefaultHasher::new();
                    std::hash::Hash::hash(&(k,id.as_str(),i),&mut h);
                    n.severity=(n.severity+(std::hash::Hasher::finish(&h)%10_000_001) as i64-5_000_000).max(0);
                }
            }
            if !self.border(c,id,r,true,Some(ActorSpec''')
    arm='d' if arm=='p' else 'b'
if arm=='c':
    r(live,'let _=(id,t,Self::sojourn);')
    r(leave,'a.visit.as_mut().unwrap().departed=Some(now);\n            a.anchor=None;')
if arm=='d':
    r('    gathered:Table<i64>,\n}','    gathered:Table<i64>,\n    #[serde(skip)]\n    frozen:Option<(i64,Body)>,\n}')
    r('gathered:Table::new()});','gathered:Table::new(),frozen:None});')
    r(leave,'a.visit.as_mut().unwrap().departed=Some(now);\n            a.anchor=None;\n            let kept=(a.settled,a.body.clone());\n            a.visit.as_mut().unwrap().frozen=Some(kept);')
    r('a.catch_up(c,self.minute);','if let Some(kept)=a.visit.as_mut().unwrap().frozen.take(){(a.settled,a.body)=kept;}\n            a.catch_up(c,self.minute);')
open(p,'w',encoding='utf8',newline='\n').write(s)
