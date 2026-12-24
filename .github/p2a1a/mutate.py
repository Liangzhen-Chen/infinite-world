# 用法：mutate.py <片> <总片数>。逐条改坏一处，只跑点名的测试，期望变红。编号 0 不改，期望全绿。
import re,subprocess,sys
ORDER='a_visiting_trader_is_listed_by_name_and_not_by_number'
GROUND='ground_goods_keep_their_order_after_a_new_household_is_reloaded'
CACHE='a_withdrawn_or_lapsed_listing_leaves_no_cached_check'
SCALE='game::scale_bench::'
M=[
 ('对照',None,'','',[ORDER,GROUND,CACHE,'baishi_town_013b','people_on_the_board','world_audit_detects']),
 ('在场名单改按人物编号','game.rs','{self.occupants.get(site).into_iter().flatten()}','{let mut v:Vec<_>=self.occupants.get(site).into_iter().flatten().collect();v.sort_by_key(|n|self.actors.id(n));v.into_iter()}',[ORDER]),
 ('地面货物改按户号','ledger.rs','self.ground.get(site).into_iter().flatten().map(','{let mut v:Vec<_>=self.ground.get(site).into_iter().flatten().collect();v.sort_by_key(|(o,k)|(self.owner(o).unwrap().0,k));v.into_iter()}.map(',[GROUND]),
 ('撤单不清缓存','game.rs','        if let Some(key)=change.removed(){self.scratch.forget(key);}\n','',[CACHE]),
 ('到期不清缓存','game.rs','        for key in self.offers.lapsed(self.minute){self.scratch.forget(key);}\n','',[CACHE]),
 ('读档不清缓存','game.rs','        self.scratch.clear();\n','',[CACHE]),
 ('缓存不认账户版本','trade.rs','is_some_and(|(slot,version,_,_)|version==self.ledger().version(slot))','is_some()',['baishi_town_013b']),
 ('离场不撤名单','game.rs','        here.remove(self.actors.name(i));\n','',['people_on_the_board']),
]
shard,of=map(int,sys.argv[1:]);bad=0
def run(args):
    return subprocess.run(['cargo','test','--release','--locked','--lib','--',*args],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
for n,(name,path,old,new,tests) in enumerate(M):
    if n%of!=shard:continue
    src=None
    if path:
        path='src/'+path;src=open(path,encoding='utf8',newline='').read()
        assert src.count(old)==1,(name,src.count(old))
        open(path,'w',encoding='utf8',newline='').write(src.replace(old,new))
    built=subprocess.run(['cargo','test','--release','--locked','--lib','--no-run'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
    if built.returncode:
        print(built.stdout[-3000:]);sys.exit(f'{n} {name} 编译不过，反证无效')
    out=run([*tests,'--show-output']).stdout
    if src is not None:open(path,'w',encoding='utf8',newline='').write(src)
    red=re.findall(r'^test (\S+)(?: - should panic)? \.\.\. FAILED',out,re.M);green=re.findall(r'^test (\S+)(?: - should panic)? \.\.\. ok',out,re.M)
    why=re.findall(r'panicked at (\S+?):\n(.*)',out)
    ok=bool(red) if path else len(green)>=len(tests) and not red
    bad+=not ok
    print(f'MUT {n} {name} expected={"red" if path else "green"} {"PASS" if ok else "FAIL"} green={len(green)} red={red} why={why[:2]}',flush=True)
    if not path:print('\n'.join(l for l in out.splitlines() if l.startswith(('VISITOR-ORDER','MAKER_CACHE024'))),flush=True)
    if not ok:print(out[-4000:],flush=True)
sys.exit(bad)
