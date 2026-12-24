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
