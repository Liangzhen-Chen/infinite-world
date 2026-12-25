# 只在取证副本里用：打印死因、田里余粮、分聚落存活，把中途断言改成记录，好让每局都跑满 140 天。不改任何规则。
import re
def edit(p,rows,need=True):
    s=open(p,encoding='utf8').read()
    for a,b in rows:
        if s.count(a)!=1:
            assert not need,(p,a,s.count(a)); continue
        s=s.replace(a,b)
    open(p,'w',encoding='utf8',newline='\n').write(s)
edit('src/game.rs',[('''        if self.actors[id].lost{return Err(DENIED);}
        let facts=self.interrupt(c,id)?;
''','''        if self.actors[id].lost{return Err(DENIED);}
        {
            let a=&self.actors[id];
            let b=a.body_at(c,self.minute);
            let causes:Vec<_>=b.needs.iter().filter(|n|n.lethal.is_some_and(|l|n.severity>=l)).map(|n|n.id.as_str()).collect();
            let home=c.residents.get(id).and_then(|r|c.places[&r.place].town.clone()).unwrap_or_default();
            let here=c.places.get(a.site().as_str()).and_then(|p|p.town.clone()).unwrap_or_default();
            println!("DEATH {}",json!([self.minute-c.at,id,home,here,a.site(),causes]));
        }
        let facts=self.interrupt(c,id)?;
''')])
edit('src/game/regrowth.rs',[('''impl Rules {
''','''impl Rules {
    pub(crate) fn crop_units(&self)->Vec<(String,String)>{self.plots.iter().filter(|(_,p)|p.crop.is_some()).map(|(u,p)|(u.clone(),p.stock.clone())).collect()}
''')])
p='src/session/health.rs'; s=open(p,encoding='utf8').read()
i=s.index('fn real_county_140_days'); t=s[i:]
def sub(a,b):
    global t
    assert t.count(a)==1,(a,t.count(a)); t=t.replace(a,b)
sub('''        let alive=c.residents.keys().filter(|id|!g.actors()[id.as_str()].lost).count();
''','''        let alive=c.residents.keys().filter(|id|!g.actors()[id.as_str()].lost).count();
        if day>=110{let left:i128=c.regrowth.crop_units().iter().map(|(u,k)|g.ledger().reserves()[u][k]).sum();println!("FIELDS day={day} left={left}");}
        if matches!(day,45|90|140){
            let mut by=BTreeMap::new();
            for (id,r) in &c.residents{let t=c.places[&r.place].town.clone().unwrap_or_default();let e=by.entry(t).or_insert([0usize;2]);e[0]+=usize::from(!g.actors()[id.as_str()].lost);e[1]+=1;}
            println!("SETTLE day={day} {}",json!(by));
        }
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
assert 'macro_rules! soft' in s
open(p,'w',encoding='utf8',newline='\n').write(s)
