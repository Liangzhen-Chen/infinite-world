# 用法：drop.py <仓库> <类>。在取证副本里改两处：存盘时连这一类过期行也剔除（none 不加），并把每次存盘剔掉的行数打到标准错误。
import sys
root,kind=sys.argv[1:]
def sub(path,a,b):
    p=root+'/engine-rs/src/'+path; s=open(p,encoding='utf8',newline='').read()
    assert s.count(a)==1,(path,a,s.count(a)); open(p,'w',encoding='utf8',newline='').write(s.replace(a,b))
line={'none':'','observations':'self.observations.retain(|o|o.trace().fresh(p,now));','prices':'self.recall.prices.retain(|f|f.time.fresh(p,now));','markets':'self.recall.markets.retain(|e|e.time.fresh(p,now));'}[kind]
n='[a.recall.people.len(),a.trials.len(),a.recall.stock.len(),a.recall.kin.len(),a.recall.deals.len(),a.recall.orders.len(),a.recall.prices.len(),a.observations.len(),a.recall.markets.len()]'
at='self.recall.people.retain(|f|f.time.fresh(p,now));'
sub('memory.rs',at,at+line)
at='a.forget_lapsed(p,now);'
sub('game/persist.rs',at,f'let x={n};{at}let y={n};if x!=y{{eprintln!("DROPPED {{}}",x.iter().zip(y).map(|(x,y)|(x-y).to_string()).collect::<Vec<_>>().join(" "));}}')
