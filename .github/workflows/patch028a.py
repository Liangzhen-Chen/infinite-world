import re,sys
side=sys.argv[1]
def sub(p,a,b):
    s=open(p,encoding='utf8').read(); assert s.count(a)==1,(p,a,s.count(a)); open(p,'w',encoding='utf8').write(s.replace(a,b))

sub(side+'/engine-rs/src/memory.rs','add(g,q-gone.unwrap_or(0));','add(g,if on("decay"){q-gone.unwrap_or(0)}else{q});')
open(side+'/engine-rs/src/memory.rs','a',encoding='utf8').write("""
pub(crate) fn on(k:&str)->bool{
    static V:std::sync::OnceLock<String>=std::sync::OnceLock::new();
    V.get_or_init(||std::env::var("V28").unwrap_or_default()).contains(k)
}
""")
sub(side+'/engine-rs/src/mind/work.rs','-self.kin().iter().map(|k|worth(&k.carried)).sum::<i128>()\n                -self.picking.iter()','-if crate::memory::on("pocket"){self.kin().iter().map(|k|worth(&k.carried)).sum::<i128>()}else{0}\n                -self.picking.iter().filter(|_|crate::memory::on("pocket"))')
sub(side+'/engine-rs/src/mind/exchange.rs','&&q>others(g)){continue;}','&&(!crate::memory::on("pocket")||q>others(g))){continue;}')
M=side+'/engine-rs/src/mind.rs'
sub(M,'if v.site!=self.home&&self.homebound(false){','if v.site!=self.home&&if crate::memory::on("home"){self.homebound(false)}else{v.lots.iter().any(|(_,l)|l.place.is_none()&&l.good.is_some_and(|g|self.fuel_for_home(g)))}{')
sub(M,'!(at_market&&self.market_active)','!(crate::memory::on("home")&&at_market&&if crate::memory::on("narrow"){self.hours.1.is_some()}else{self.market_active})')
sub(M,'if homeward.is_none(){if let','if homeward.is_none()||crate::memory::on("narrow"){if let')
sub(M,'&&!serving&&homeward.is_none(){','&&!serving&&(homeward.is_none()||crate::memory::on("narrow")){')
sub(side+'/engine-rs/src/mind/work.rs','''.sum::<i128>()
            <i128::from(self.daily(i)-v.body.needs[i].awake);''','''.sum::<i128>()*day
            <i128::from(self.daily(i)-v.body.needs[i].awake)*if crate::memory::on("far"){let m=&self.parameters.market;i128::from(self.hours.1.unwrap_or(self.hours.0+m.close_minute-m.open_minute)-v.minute)}else{day};''')
sub(side+'/engine-rs/src/mind.rs','if v.site!=self.home&&self.homebound(true){','if v.site!=self.home&&if crate::memory::on("wait"){self.homebound(true)}else{self.deliver().is_some()}{')
open(side+'/engine-rs/src/mind.rs','a',encoding='utf8').write('''
#[cfg(test)]
impl Game{
    // 只读探针：本人眼中某货的余粮、记得的家人数。
    pub(crate) fn probe_028(&self,c:&County,id:&str,name:&str)->(i64,usize){
        let b=self.projected(c,id).unwrap();
        (b.surplus(name) as i64,self.household(c,id).len())
    }
}
''')
sub(side+'/engine-rs/src/session/health.rs','        let size=g.footprint(c);','''        {
            let g:&Game=g;
            let hand=|id:&str,r:&str|g.ledger().held(id).filter(|(_,l)|l.place.is_none()&&l.resource==r).map(|(_,l)|l.qty as i64).sum::<i64>();
            let store=|h:&str,r:&str|g.ledger().held(h).filter(|(_,l)|l.place.is_some()&&l.resource==r).map(|(_,l)|l.qty as i64).sum::<i64>();
            let mut members:BTreeMap<&String,Vec<&String>>=BTreeMap::new();
            for (id,h) in &houses{if !g.actors()[id].lost{members.entry(h).or_default().push(id);}}
            let mut goods=serde_json::Map::new();
            for r in [salt,"res_oats","res_oat_flatbread","res_ration"]{
                let sold=g.metrics.sales.iter().filter(|x|x.2==r).fold((0,0),|a,x|(a.0+1,a.1+x.3));
                let bids=g.offers().values().filter(|o|o.want==r).fold((0,0),|a,o|(a.0+1,a.1+o.want_qty));
                let mut price:BTreeMap<String,(i64,i64)>=BTreeMap::new();
                for i in g.actors().ids(){for d in g.actors()[i].recall.deals.iter().filter(|d|d.sold&&d.item==r&&d.minute>g.minute-c.day){
                    let e=price.entry(d.currency.clone()).or_default();e.0+=d.pieces;e.1+=d.amount;
                }}
                goods.insert(r.into(),json!({"deals":sold.0,"qty":sold.1,"bids":bids.0,"bidQty":bids.1,"price":price}));
            }
            let withheld=members.iter().filter(|(h,v)|v.len()>1&&store(h,salt)==0)
                .map(|(_,v)|v.iter().filter(|id|!children.contains(**id)&&hand(id,salt)>0).count()).sum::<usize>();
            let coin=nodes.iter().flat_map(|n|g.ledger().held(n)).filter(|(_,l)|l.resource=="res_coin_civic").map(|(_,l)|l.qty as i64).sum::<i64>();
            let cold=members.keys().filter(|h|g.hearth(h).is_none_or(|(_,until)|until<=g.minute-c.day)).count();
            println!("P028DAY {}",json!({"day":day,"alive":alive,"goods":goods,"withheld":withheld,"coin":coin,"cold":cold,"homes":members.len()}));
            if day>=119{
                let (bad,good):(Vec<&String>,Vec<&String>)=children.iter().filter(|id|!g.actors()[*id].lost).partition(|id|
                    g.actors()[*id].body_at(c,g.minute).needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity>=UNIT/2);
                println!("P028KIDS {}",json!({"day":day,"bad":bad,"good":good}));
            }
            for (h,v) in &members{
                let lack=|id:&str|g.actors()[id].body_at(c,g.minute).needs.iter().find(|n|n.status=="status_salt_deficit").unwrap().severity;
                let short:Vec<_>=v.iter().filter(|id|children.contains(**id)&&lack(id)>=UNIT/2).collect();
                let watched=h.as_str()=="org_house_hw_22"&&(34..=46).contains(&day);
                if !watched&&(short.is_empty()||(22..119).contains(&day)){continue;}
                let people:Vec<_>=v.iter().map(|id|{
                    let a=&g.actors()[*id];
                    let seen=a.home.as_ref().and_then(|k|c.geo.by_name.get(k)).and_then(|k|a.observations.iter().find(|o|o.site==*k));
                    let own=hand(id,salt);
                    let told=g.household(c,id).iter().flat_map(|k|&k.carried).filter(|(x,_)|c.products.name(*x)==salt).map(|(_,q)|*q as i64).sum::<i64>();
                    let kept=seen.map(|o|(g.minute-o.minute,g.known_count(c,id,salt) as i64-own-told));
                    let (spare,kin)=if own>0{g.probe_028(c,id,salt)}else{(0,g.household(c,id).len())};
                    json!({"id":id,"child":children.contains(*id),"lack":lack(id)*1000/UNIT,"home":a.home.as_ref()==Some(a.site()),"road":a.on_road().is_some(),
                        "salt":own,"spare":spare,"kin":kin,"kept":kept})
                }).collect();
                println!("P028HOUSE {}",json!({"day":day,"house":h,"short":short.len(),"store":store(h,salt),"cash":funded_028(g,c,h,v),"coin":std::iter::once(*h).chain(v.iter().copied()).flat_map(|k|g.ledger().held(k)).filter(|(_,l)|c.items.get(&l.resource).is_some_and(|x|x.medium)).map(|(_,l)|l.qty as i64).sum::<i64>(),"bid":g.offers().values().filter(|o|o.want==salt&&v.contains(&&o.maker)).map(|o|o.want_qty).sum::<i64>(),"market":v.iter().any(|id|g.actors()[*id].recall.market==Some(g.actors()[*id].location())),"people":people}));
            }
        }
        let size=g.footprint(c);''')
open(side+'/engine-rs/src/session/health.rs','a',encoding='utf8').write('''
fn funded_028(g:&Game,c:&County,h:&str,v:&[&String])->bool{
    std::iter::once(h).chain(v.iter().map(|x|x.as_str())).any(|k|g.ledger().held(k).any(|(_,l)|l.qty>0&&c.items.get(&l.resource).is_some_and(|v|v.medium)))
}
''')
