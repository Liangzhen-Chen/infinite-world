# 只在取证副本里用：每周与整窗的缺盐检查、存活下限改为打印，让每颗种子都跑满 140 天。仓库里的测试不改。
import re
p='src/session/health.rs'
s=open(p,encoding='utf8').read()
a='check_nutrition_week(counts).unwrap_or_else(|why|panic!("nutrition week {} days {}-{}: {why}",week+1,week*7+1,(week+1)*7));'
assert s.count(a)==1
s=s.replace(a,'if let Err(why)=check_nutrition_week(counts){println!("BREACH week={} {why}",week+1);}')
b='check_nutrition_window(days).unwrap();\n    crate::phases'
assert s.count(b)==1
s=s.replace(b,'if let Err(why)=check_nutrition_window(days){println!("BREACH window {why}");}\n    crate::phases')
d='if day==140{assert!(alive>=465&&alive*752>=count*465);}'
assert s.count(d)==1
s=s.replace(d,'if day==140&&alive<465{println!("BREACH alive {alive}");}')
open(p,'w',encoding='utf8').write(s)
# 换住处开局，得到同一种子下互不相同的局。其余断言同样只记录。
s=open(p,encoding='utf8').read()
def r(a,b):
    global s
    i=s.index('fn real_county_140_days'); t=s[i:]
    assert t.count(a)==1,(t.count(a),a)
    s=s[:i]+t.replace(a,b)
r('let lodge=opening["cascade"]["lodge"]["allow"][0][0].clone();','let lodge=opening["cascade"]["lodge"]["allow"][0][std::env::var("EV_LODGE").map_or(0,|v|v.parse::<usize>().unwrap())].clone();')
r('assert_eq!(alive,count,"day {day}");','if alive!=count{println!("BREACH early day={day} alive={alive}");}')
r('assert!((0.6..=1.3).contains(&mean)&&worst*20<=homes);','if !((0.6..=1.3).contains(&mean)&&worst*20<=homes){println!("BREACH pots {mean} {worst}");}')
r('assert!(m>0&&n*5>=3*m&&n*5<=7*m);','if !(m>0&&n*5>=3*m&&n*5<=7*m){println!("BREACH salt {n}/{m}");}')
open(p,'w',encoding='utf8').write(s)
