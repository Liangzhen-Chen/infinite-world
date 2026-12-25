# 只在取证副本里用：打印死因、挂单与成交，把中途断言改成记录，好让每局都跑满 140 天。不改任何规则。
import re
def edit(p,rows):
    s=open(p,encoding='utf8').read()
    for a,b in rows:
        assert s.count(a)==1,(p,a,s.count(a)); s=s.replace(a,b)
    open(p,'w',encoding='utf8',newline='\n').write(s)
edit('src/game.rs',[('''        if self.actors[id].lost{return Err(DENIED);}
        let facts=self.interrupt(c,id)?;
''','''        if self.actors[id].lost{return Err(DENIED);}
        {
            let a=&self.actors[id];
            let b=a.body_at(c,self.minute);
            let causes:Vec<_>=b.needs.iter().filter(|n|n.lethal.is_some_and(|l|n.severity>=l)).map(|n|n.status.as_str()).collect();
            let home=c.residents.get(id).and_then(|r|c.places[&r.place].town.clone()).unwrap_or_default();
            let here=c.places.get(a.site().as_str()).and_then(|p|p.town.clone()).unwrap_or_default();
            println!("DEATH {}",json!([self.minute-c.at,id,home,here,a.site(),causes]));
        }
        let facts=self.interrupt(c,id)?;
''')])
edit('src/trade.rs',[('''                                self.metrics.sales.push((''','''                                if c.items[pay].medium{println!("SALE {}",json!([now-c.at,seller,buyer,goods,n,price,site]));}
                                self.metrics.sales.push(('''),
('''        self.remember_exchange(c,&offer,None);
        self.apply_listing''','''        if party.is_none(){println!("POST {}",json!([now-c.at,id.name(),offer.give,qty,offer.want,want_qty,site,c.items[&offer.want].medium]));}
        self.remember_exchange(c,&offer,None);
        self.apply_listing''')])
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
                g.post(c,&[crate::ledger::Leg{from:crate::ledger::Source::Lot(id,key),resource:salt.into(),qty:1,to:None}]).unwrap();
            }
        }
        let start=Instant::now();
        let result=g.step(c,c.day);
''')
sub('''check_nutrition_week(counts).unwrap_or_else(|why|panic!("nutrition week {} days {}-{}: {why}",week+1,week*7+1,(week+1)*7));''',
    '''if let Err(why)=check_nutrition_week(counts){println!("SOFT nutrition week={} {why}",week+1);}''')
sub('''    check_nutrition_window(days).unwrap();''','''    if let Err(why)=check_nutrition_window(days){println!("SOFT nutrition window {why}");}''')
sub('''            assert_eq!(alive,count,"day {day}");
''','''            if alive!=count{println!("EARLY day={day} alive={alive}/{count}");}
''')
sub('''assert!(row.2<=6,"alternating''','''soft!(row.2<=6,"alternating''')
k=t.index('if day==15{assert!'); t=t[:k]+t[k:].replace('assert!(','soft!(')
s=s[:i]+t
s=s.replace('type PersonDays=','macro_rules! soft{($e:expr $(,$($t:tt)*)?)=>{if !$e{println!("SOFT line={} {}",line!(),stringify!($e));}}}\ntype PersonDays=',1)
open(p,'w',encoding='utf8',newline='\n').write(s)
# 各聚落的钱粮存量
s=open(p,encoding='utf8').read()
a='''        if matches!(day,10|30|45|90|140){
            let mut census'''
assert s.count(a)==1
s=s.replace(a,'''        if day%15==0||day==140{
            let mut rows=BTreeMap::<bool,[i128;7]>::new();
            let mut kin=BTreeMap::<&String,Vec<&String>>::new();
            for (id,h) in &houses{kin.entry(h).or_default().push(id);}
            for (h,ids) in kin{
                let town=c.places[&c.residents[ids[0]].place].town.as_deref()==Some("loc_bs");
                let sum=|good:&str|std::iter::once(h).chain(ids.iter().copied().filter(|id|*id!=h)).flat_map(|k|g.ledger().held(k))
                    .filter(|(_,l)|l.resource==good).map(|(_,l)|l.qty).sum::<i128>();
                let alive=ids.iter().filter(|id|!g.actors()[id.as_str()].lost).count() as i128;
                let (coin,oats)=(sum("res_coin_civic"),sum("res_oats"));
                let r=rows.entry(town).or_default();
                r[0]+=1;r[1]+=i128::from(alive>0);r[2]+=alive;r[3]+=coin;r[4]+=oats/1000;
                if alive>0{r[5]+=i128::from(coin==0);r[6]+=i128::from(coin==0&&oats<alive*700);}
            }
            println!("STATE {}",json!([day,rows[&true],rows[&false]]));
        }
'''+a)
open(p,'w',encoding='utf8',newline='\n').write(s)
