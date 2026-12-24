# 用法：mutate.py <编号>。逐条改坏一处，只跑点名的测试，期望变红。编号 0 不改，期望全绿。
import re,subprocess,sys
NEW='session::spawn'
M=[
 ('对照',None,'','',NEW),
 ('事件角色只认开局居民 checkpoint','session/checkpoint.rs','is_some_and(|id|point.actors().find(id).is_some())&&','is_some_and(|id|c.residents.contains_key(id))&&',NEW),
 ('事件角色只认开局居民 chronicle','game/observation/chronicle.rs','|id:&str|self.actors.find(id).is_some();','|id:&str|c.residents.contains_key(id);',NEW),
 ('新来者没有件号词干即报错','wear.rs','let stem=c.usage.stems.get(id);','let stem=Some(c.usage.stems.get(id).ok_or(UNKNOWN)?);',NEW),
 ('无模板者一律拒绝','game/invariants.rs','None=>a.verify_form(c,now),','None=>Err("unknown body origin".into()),',NEW),
 ('建人时不开户','game/spawn.rs','        self.ledger.ensure_owner(&id);\n','',NEW),
 ('过账不给新户开户','ledger.rs','let slot=self.ensure_owner(owner).0 as usize;','let Some(owner)=self.owner(owner) else{return};let slot=owner.0 as usize;',NEW),
 ('读档按姓名重排新来者','index.rs','entries.insert(slot,row);','{let _=slot;entries.push(row);entries.sort_by(|a,b|(a.1.first_arrival(),&a.0).cmp(&(b.1.first_arrival(),&b.0)));}',NEW),
 ('读档丢掉初始户籍','game/spawn.rs','self.entry.as_ref().map_or(&[],|e|&e.houses)','&[]',NEW),
 ('自主时刻只认开局','session/checkpoint.rs','!(c.at..=now).contains(&t))\n                ||a.reshape','t!=c.at)\n                ||a.reshape',NEW),
 ('缓冲只认开局档案','session/checkpoint.rs','||a.recall.buffer.is_some_and(|n|n<0)','||a.autonomous.is_some()&&a.recall.buffer!=c.residents.get(id).or_else(||c.visitors.get(id)).map(|r|r.buffer)',NEW),
 ('人口必须等于开局名册','session/checkpoint.rs','point.actors().len()<c.residents.len()','point.actors().len()!=c.residents.len()',NEW),
 ('不核编号','game/invariants.rs','a.entry_slot()!=initial.is_none().then_some(i.0)','false',NEW),
 ('准许借用他人生长档案','game/invariants.rs','b.profile.is_some()||b.speed<=0','b.speed<=0',NEW),
 ('准许重名','game/spawn.rs','||self.actors.contains(&id)||','||',NEW),
 ('面板不看本人历法','game/spawn.rs','self.actors[id].calendar.as_deref().or_else(||match','self.actors[id].calendar.as_deref().filter(|_|false).or_else(||match',NEW),
 ('开局不按姓名升序','game.rs','for (id,actor) in actors{self.instantiate','for (id,actor) in actors.into_iter().rev(){self.instantiate',NEW),
 ('不登记亲属','game/spawn.rs','        self.join_family(i);\n','',NEW),
 ('种子不进存档','game.rs','#[serde(default,skip_serializing_if="unset")]','#[serde(skip)]',NEW),
 ('访客再入境丢掉来往账','game/caravan.rs','if existing{self.actors[id].clone()}','if false{self.actors[id].clone()}','live_caravan_escrow_resumes_through_next_market'),
]
shard,of=map(int,sys.argv[1:]);bad=0
def run(args):
    return subprocess.run(['cargo','test','--release','--locked','--lib',*args],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
for n,(name,path,old,new,test) in enumerate(M):
    if n%of!=shard:continue
    src=None
    if path:
        path='src/'+path;src=open(path,encoding='utf8',newline='').read()
        assert src.count(old)==1,(name,src.count(old))
        open(path,'w',encoding='utf8',newline='').write(src.replace(old,new))
    built=run(['--no-run'])
    if built.returncode:
        print(built.stdout[-3000:]);sys.exit(f'{n} {name} 编译不过，反证无效')
    out=run([test]).stdout
    if src is not None:open(path,'w',encoding='utf8',newline='').write(src)
    red=re.findall(r'^test (\S+) \.\.\. FAILED',out,re.M);green=re.findall(r'^test (\S+) \.\.\. ok',out,re.M)
    why=re.findall(r'panicked at (\S+?):\n(.*)',out)
    ok=bool(red) if path else bool(green) and not red
    bad+=not ok
    print(f'MUT {n} {name} expected={"red" if path else "green"} {"PASS" if ok else "FAIL"} red={red} why={why[:2]}',flush=True)
sys.exit(bad)
