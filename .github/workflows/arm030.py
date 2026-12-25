# 归因与上界实验，只改取证副本。
import sys,re
arm=sys.argv[1]
M='src/mind.rs';X='src/mind/exchange.rs';W='src/mind/work.rs'
def sub(p,a,b,n=1):
    s=open(p,encoding='utf8').read(); assert s.count(a)==n,(a,s.count(a)); open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,b))
if arm in('nofirst','well'): sub(X,'self.hours.1.and_then(|_|self.first_ask(good,spare))','None::<(&str,i64,i64)>')
if arm in('norestock','well'): sub(X,'if self.hours.1.is_none(){return rows;}','if true{return rows;}')
if arm=='well':
    sub(X,'if spare>0{return Some(self.clearing(name,coin,qty,spare));}','')
    sub(M,'let broke=lacking&&!self.funded(&shopping);','let broke=lacking&&!self.has_money();')
    sub(M,'let may_earn=!felt||lacking;','let may_earn=!felt||lacking&&!self.has_money();',2)
    sub(M,'let buying=felt&&!broke;','let buying=false;')
    sub(W,'&&self.on_sale(i)){return required;}','){return required;}')
if arm=='cheap':
    sub(X,'''let Some(deal)=self.recall.deals.iter().rev().find(|d|d.site==self.location&&d.item==l.resource&&self.recent(d)){''','''let Some(deal)=self.recall.deals.iter().rev().find(|d|d.site==self.location&&d.item==l.resource&&self.recent(d)&&l.resource!="res_oats"){''')
    sub(X,'''        let coin=self.products.name(*self.recall.currencies.first()?);
''','''        let coin=self.products.name(*self.recall.currencies.first()?);
        if name=="res_oats"{return Some((coin,1,quantity(spare)?));}
''')
    sub(X,'''        1+(top-1)*wanted''','''        if name=="res_oats"{return 1;}
        1+(top-1)*wanted''')
if arm in('rich','baserich'): sub('../world/rules/tables/economy/ledger.json','"orgkind_town": 15','"orgkind_town": 300') if '"orgkind_town": 15' in open('../world/rules/tables/economy/ledger.json',encoding='utf8').read() else sys.exit('no money row')
