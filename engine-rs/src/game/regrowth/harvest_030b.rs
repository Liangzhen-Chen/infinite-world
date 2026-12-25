//! FIX-030B：作物由空转熟时本地居民的见闻，以及熟后能否一趟趟收回家仓。
use super::*;
use crate::{day0::Day0,index::{Site,Tap}};
use std::{collections::BTreeSet,path::Path};

// 挑一块有本地居民的作物田，只把它的开局进度改到再长一天就熟。其余全照开局数据。
fn ripening()->(County,String,Site){
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let mut c=County::take(&mut day).unwrap();
    let start=c.at/c.day;
    let town_of=|c:&County,place:&str|c.geo.by_name.get(place).and_then(|s|c.geo.town[s.0]);
    let (unit,town)=c.regrowth.plots.iter().filter(|(_,p)|p.crop.is_some()&&p.cap>0).find_map(|(u,_)|{
        let town=town_of(&c,u)?;
        c.residents.values().any(|r|r.home.as_deref().and_then(|h|town_of(&c,h))==Some(town)).then(||(u.clone(),town))
    }).unwrap();
    let today=c.regrowth.plots[&unit].daily[c.season(&unit,start).unwrap().0];
    let p=c.regrowth.plots.get_mut(&unit).unwrap();
    let k=p.crop.as_ref().unwrap();
    assert!(today>=k.floor&&today<k.ripe);
    p.initial=Progress::Crop{stage:Stage::Growing,milli:k.ripe-today};
    (c,unit,town)
}
fn taps(c:&County,unit:&str)->Vec<Tap>{
    c.geo.sources.iter().enumerate().filter(|(_,(_,row))|row.unit==unit).map(|(k,_)|Tap(k)).collect()
}
fn home_town(c:&County,g:&Game,i:crate::index::Person)->Option<Site>{
    g.actors[i].home.as_ref().and_then(|h|c.geo.by_name.get(h)).and_then(|s|c.geo.town[s.0])
}

#[test]
fn ripening_replaces_stale_empty_field_memories_of_its_own_villagers(){
    let (c,unit,town)=ripening();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let stock=c.regrowth.plots[&unit].stock.clone();
    assert_eq!(g.ledger.reserves()[&unit][&stock],0,"crop field starts empty");
    let ids:Vec<_>=g.actors.ids().collect();
    let present=*ids.iter().find(|&&i|home_town(&c,&g,i)==Some(town)&&c.geo.town[g.actors[i].location().0]==Some(town)).unwrap();
    let away=*ids.iter().find(|&&i|i!=present&&home_town(&c,&g,i)==Some(town)).unwrap();
    let outsider=*ids.iter().find(|&&i|home_town(&c,&g,i).is_some_and(|t|t!=town)).unwrap();
    // 不在村里的那位挪到外村去。
    let elsewhere=c.geo.names.iter().find(|n|c.geo.town[c.geo.by_name[*n].0].is_some_and(|t|t!=town)).unwrap().clone();
    let landing=g.actors[away].pos().clone();
    let name=g.actors.name(away).to_owned();
    g.land(&c,name.as_str(),elsewhere,landing,None);
    assert_ne!(c.geo.town[g.actors[away].location().0],Some(town));
    let taps=taps(&c,&unit);
    for &i in &[present,away,outsider]{
        for &tap in &taps{crate::memory::witness(&mut g.actors[i].recall.stock,tap,0,g.minute,&c.parameters,false);}
    }
    g.minute=(g.minute/c.day+1)*c.day;
    g.grow_fields(&c).unwrap();
    let ripe=g.ledger.reserves()[&unit][&stock];
    assert!(ripe>0,"field did not ripen");
    let fact=|g:&Game,i:crate::index::Person,tap:Tap|g.actors[i].recall.stock.iter().find(|f|f.key==tap).map(|f|(f.value,f.time.minute));
    for &tap in &taps{
        assert_eq!(fact(&g,present,tap),Some((ripe,g.minute)),"villager in the village sees the crop ripen");
        assert_eq!(fact(&g,away,tap),None,"villager away forgets the field was empty but learns nothing new");
        assert_eq!(fact(&g,outsider,tap).map(|f|f.0),Some(0),"strangers keep what they saw");
    }
}

// 成熟当天本村人自主过半天，从这块田收进各家仓的量远超任何一人一趟不减速能背的量。
#[test]
fn villagers_keep_carrying_a_ripe_crop_home_well_past_one_load(){
    let (c,unit,town)=ripening();
    let mut g=Game::new(&c);
    // 席位给一位外村人，本村人全部自主。
    let seat=c.residents.iter().find(|(_,r)|r.home.as_deref().and_then(|h|c.geo.by_name.get(h)).and_then(|s|c.geo.town[s.0])!=Some(town))
        .map(|(id,_)|id.clone()).unwrap();
    g.resident_start(&c,BTreeSet::from([seat])).unwrap();
    let stock=c.regrowth.plots[&unit].stock.clone();
    let product=c.geo.stock_source(&unit,&stock).unwrap().product.clone();
    let houses:BTreeSet<String>=g.actors.ids().filter(|&i|home_town(&c,&g,i)==Some(town))
        .flat_map(|i|g.actors[i].body.household.clone()).collect();
    let stored=|g:&Game|houses.iter().flat_map(|h|g.ledger.held(h)).filter(|(_,l)|l.resource==product).map(|(_,l)|l.qty).sum::<i128>();
    let boundary=(g.minute/c.day+1)*c.day;
    g.advance(&c,boundary,None).unwrap();
    let ripe=g.ledger.reserves()[&unit][&stock];
    assert!(ripe>0,"field did not ripen");
    let before=stored(&g);
    g.advance(&c,boundary+c.day/2,None).unwrap();
    let taken=ripe-g.ledger.reserves()[&unit][&stock];
    let gained=stored(&g)-before;
    let mass=c.items[&product].mass;
    let load=g.actors.ids().filter(|&i|home_town(&c,&g,i)==Some(town)).map(|i|{
        let a=&g.actors[i];
        a.motion(&c,&a.body).unslowed(&c.parameters.speed,c.scale,0,mass,1<<40)
    }).max().unwrap();
    println!("HARVEST030B ripe={ripe} taken={taken} stored_gain={gained} one_load={load}");
    assert!(gained>=8*load,"only {gained} stored from {taken} taken; one load is {load}");
    g.verify_invariants(&c).unwrap();
}
