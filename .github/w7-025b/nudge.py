# 只在取证副本里用：给两条约定长跑测试的第十一天加一克盐扰动。断言原样保留。
import re
P='''// 取证扰动，与缺盐长跑同一口径。
        if %s==11{
            let k=std::env::var("EV_LODGE").map_or(0,|v|v.parse::<usize>().unwrap());
            if k>0{
                let (id,key)=c.residents.keys().filter_map(|id|g.ledger().held(id).find(|(_,l)|l.resource=="res_salt"&&l.spendable&&l.loose&&l.qty>1)
                    .map(|(key,_)|(id.clone(),key.clone()))).nth(k*7).unwrap();
                println!("PERTURB {k} {id}");
                g.post(&c,&[crate::ledger::Leg{from:crate::ledger::Source::Lot(id,key),resource:"res_salt".into(),qty:1,to:None}]).unwrap();
            }
        }
'''
for f,fn,v in(('quotes','residents_vary_payment_and_deadlines','day'),('evidence','actual_recalled_sources_and_completed_deliveries','d')):
    p=f'src/game/obligation/{f}.rs';s=open(p,encoding='utf8').read()
    i=s.index('fn '+fn);t=s[i:];h=f'for {v} in 1..=140{{\n'
    assert t.count(h)>=1
    s=s[:i]+t.replace(h,h+'        '+P%v,1)
    open(p,'w',encoding='utf8',newline='\n').write(s)
