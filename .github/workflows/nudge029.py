# 只在取证副本里用。第 11 天从某位居民身上少一克盐作扰动；周缺盐超线只记录不中断，好让每局都跑满 140 天。
import sys
p='src/session/health.rs'; s=open(p,encoding='utf8').read()
i=s.index('fn real_county_140_days'); t=s[i:]
def sub(a,b):
    global t
    assert t.count(a)==1,(a,t.count(a)); t=t.replace(a,b)
sub('''        let start=Instant::now();
        let result=g.step(c,c.day);
''','''        if day==11{
            let k=std::env::var("NUDGE").unwrap().parse::<usize>().unwrap();
            if k>0{
                let id=c.residents.keys().filter_map(|id|g.ledger().held(id).find(|(_,l)|l.resource==salt&&l.spendable&&l.loose&&l.qty>1)
                    .map(|(key,_)|(id.clone(),key.clone()))).collect::<Vec<_>>();
                let (id,key)=id[k*7%id.len()].clone();
                println!("PERTURB {k} {id}");
                g.post(c,&[crate::ledger::Leg{from:crate::ledger::Source::Lot(id,key),resource:salt.into(),qty:1,to:None}]).unwrap();
            }
        }
        let start=Instant::now();
        let result=g.step(c,c.day);
''')
sub('''check_nutrition_week(counts).unwrap_or_else(|why|panic!("nutrition week {} days {}-{}: {why}",week+1,week*7+1,(week+1)*7));''',
    '''if let Err(why)=check_nutrition_week(counts){println!("OVER week={} {why}",week+1);}''')
sub('''        if matches!(day,10|30|45|90|140){
''','''        if matches!(day,90|140){
            for id in c.residents.keys().filter(|id|g.actors()[id.as_str()].lost){
                let a=&g.actors()[id];
                let fatal=a.body.needs.iter().filter(|n|n.lethal.is_some_and(|l|n.severity>=l)).map(|n|n.status.clone()).collect::<Vec<_>>();
                if fatal!=["status_starving"]{println!("ODD day={day} {id} at={} site={} {fatal:?} {:?}",a.settled,a.site(),a.body.needs.iter().map(|n|(&n.id,n.severity)).collect::<Vec<_>>());}
            }
        }
        if matches!(day,10|30|45|90|140){
''')
sub('''            assert_eq!(alive,count,"day {day}");
''','''            if alive!=count{println!("EARLY day={day} alive={alive}/{count}");}
''')
open(p,'w',encoding='utf8',newline='\n').write(s[:i]+t)
