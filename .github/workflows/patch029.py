import re,sys
side,seed=sys.argv[1:]
p=side+'/world/rules/tables/worldgen.json'
s=open(p,encoding='utf8').read()
s,n=re.subn(r'("key": "worldSeed",\s*"value": )0\b',r'\g<1>'+seed,s); assert n==1
open(p,'w',encoding='utf8').write(s)
# 只读探针：每段睡眠在哪里、是不是外来商队、多耗多少；委托失效时照常归本人的件数。
if side=='candidate':
    p=side+'/engine-rs/src/wear.rs'
    s=open(p,encoding='utf8').read()
    a='            self.chill(c,id,index,extra);\n'
    assert s.count(a)==1
    s=s.replace(a,'            #[cfg(test)] println!("P029AWAY {}",serde_json::json!([self.minute,id,a.visiting(),a.home.is_none(),dressed,elapsed,extra]));\n'+a)
    open(p,'w',encoding='utf8').write(s)
    p=side+'/engine-rs/src/action.rs'
    s=open(p,encoding='utf8').read()
    a='                if commissioned&&credit.is_none(){\n'
    assert s.count(a)==1
    s=s.replace(a,a+'                    #[cfg(test)] println!("P029LAPSED {}",json!([self.minute,id,made]));\n')
    open(p,'w',encoding='utf8').write(s)
