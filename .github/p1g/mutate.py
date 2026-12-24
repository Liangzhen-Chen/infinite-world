# 用法：mutate.py <片> <片数>。逐条改坏一处，只跑点名的测试，期望变红。没有路径的一条不改，期望全绿。
import re,subprocess,sys
S='session::save_v2'; T='save::tests'; P='game::persist'; N='session::spawn'
M=[
 ('对照',None,'','',[S,T,P,N,'corrupt_overwrite','split_midnight','used_container','two_worn_tools']),
 ('merkleRoot 与 rawSha256 误对压缩后字节求','save/mod.rs','raw_sha256:digest(bytes)','raw_sha256:digest(&blocks[name])',[T]),
 ('saveDigest 误对压缩后字节求','save/mod.rs','manifest::save_digest(raw);\n        Self','manifest::save_digest(&blocks);\n        Self',[T]),
 ('不核块摘要','save/mod.rs','||digest(&bytes)!=row.raw_sha256','',[T]),
 ('不核 saveDigest','save/mod.rs','&&manifest::save_digest(&raw)==self.manifest.save_digest','',[T]),
 ('清孤儿时忘了上一份','save/slot.rs','previous.as_ref()].into_iter()','previous.as_ref().filter(|_|false)].into_iter()',[S]),
 ('不清孤儿块','save/slot.rs','&&!used.contains(&entry.path())','&&!used.contains(&entry.path())&&false',[S]),
 ('不留上一份','save/slot.rs','if let Some(old)=old{','if let Some(old)=old.filter(|_|false){',[S]),
 ('坏块不重写','save/slot.rs','fs::read(&path).is_ok_and(|have|have==*bytes)','path.exists()',[S]),
 ('未核验的旧档也轮转','session.rs','||old.manifest.slot==slot&&self.unpack(old).is_ok()','||true',['corrupt_overwrite']),
 ('主档坏了不回退','session.rs','Err(code @ (NO_SAVE|CORRUPT)) if op=="load"','Err(code @ (NO_SAVE|CORRUPT)) if op=="never"',[S]),
 ('不做重编码比对','session.rs','        if self.pack(&fresh,m.slot)?.bytes()!=package.bytes(){return Err(CORRUPT);}\n','',[S]),
 ('导出漏算 base64 膨胀','session.rs','.div_ceil(3) * 4 + overhead > self.limit',' + overhead > self.limit',[S]),
 ('导入不核上限','session.rs','if text.len() as u64 > self.limit { return Err(SIZE); }','',[S]),
 ('不核规则摘要','session.rs','||m.engine_rules_digest!=save::engine_rules_digest()','',[S]),
 ('查档绕过核验','session.rs','let game=self.examine(&package)?;','let game=Game::from_blocks(&self.data,&package.raw(&CODECS).ok_or(CORRUPT)?).ok_or(CORRUPT)?;',[S]),
 ('字典按出现先后编号','save/lot_codec.rs','rows.sort_unstable();','rows.sort_unstable_by_key(|r|r.1);',[T]),
 ('存盘不剔过期记忆','game/persist.rs','        a.forget_lapsed(p,now);\n','        let _=(p,now);\n',[P]),
 ('缺遭遇与消息箱预留块','game/persist.rs','for name in RESERVED{blocks.insert(name.into(),vec![]);}','',[S]),
 ('读档按姓名重排编号','index.rs','rows.sort_by_key(|row|row.0);','rows.sort_by(|a,b|a.1.cmp(&b.1));for (i,row) in rows.iter_mut().enumerate(){row.0=Person(i);}',[N]),
 ('不核编号相连','game/invariants.rs','self.actors.misplaced()||','',[N]),
 ('不核曾属的户','session/checkpoint.rs','if !distinct(origins)||origins.iter().any(|h|!houses.contains(h))\n                ||opening.is_some_and(|b|!origins.starts_with(&b.household)){return Err(CORRUPT);}','let _=origins;',[N]),
 ('亲属按先后插入','memory.rs','Err(k)=>reports.insert(k,next),','Err(_)=>reports.push(next),',[P]),
 ('转述来的亲属按先后插入','memory.rs','Err(i)=>target.insert(i,next)}','Err(_)=>target.push(next)}',[P]),
 ('拿起后身上仍留随身边','game.rs','.filter(|kind|c.parameters.stow["carryKind"]!=**kind)','',['used_container','two_worn_tools',P]),
 ('放过身上的随身边','game/invariants.rs','.any(|e|e["kind"]==carry)','.any(|_|false)',[P]),
 ('展示漏掉账本随身件','game.rs','.iter().cloned().chain(carried).collect()','.iter().cloned().chain(carried.filter(|_|false)).collect()',[P,'two_worn_tools']),
 ('开局数据仍写随身边','day0/stock.rs','if lot["holding"]!=w.get("social","stow")["carryKind"]{','if !lot["holding"].is_null(){',[P]),
]
shard,of=map(int,sys.argv[1:]);bad=0
def run(args):
    return subprocess.run(['cargo','test','--release','--locked','--lib',*args],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
def day0():
    subprocess.run(['cargo','build','--release','--locked'],check=True,stderr=subprocess.DEVNULL)
    subprocess.run(['target/release/county','--day0','../world','target/day0'],check=True)
for n,(name,path,old,new,tests) in enumerate(M):
    if n%of!=shard:continue
    src=None
    if path:
        path='src/'+path;src=open(path,encoding='utf8',newline='').read()
        assert src.count(old)==1,(name,src.count(old))
        open(path,'w',encoding='utf8',newline='').write(src.replace(old,new))
    built=run(['--no-run'])
    if built.returncode:
        print(built.stdout[-3000:]);sys.exit(f'{n} {name} 编译不过，反证无效')
    if path=='src/day0/stock.rs':day0()
    out=run(['--',*tests]).stdout
    if src is not None:open(path,'w',encoding='utf8',newline='').write(src)
    if path=='src/day0/stock.rs':day0()
    red=re.findall(r'^test (\S+) \.\.\. FAILED',out,re.M);green=re.findall(r'^test (\S+) \.\.\. ok',out,re.M)
    why=re.findall(r'panicked at (\S+?):\n(.*)',out)
    ok=bool(red) if path else bool(green) and not red
    bad+=not ok
    print(f'MUT {n} {name} expected={"red" if path else "green"} {"PASS" if ok else "FAIL"} red={red} green={len(green)} why={why[:2]}',flush=True)
sys.exit(bad)
