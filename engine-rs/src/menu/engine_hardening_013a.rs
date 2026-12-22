use super::*;

#[test]
fn available_material_without_a_station_still_needs_a_tool(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    let (id,name,station)=c.residents.iter().find_map(|(id,r)|{
        if !g.actors()[id].able(&c){return None;}
        c.recipes.iter().find_map(|(name,recipe)|{
            if recipe.mend.is_some()||!recipe.inputs.first()?.iter().all(|o|o.consumed)
                ||recipe.inputs.iter().flatten().filter(|o|o.consumed).count()!=1
                ||g.craft_plan(&c,id,name,1,g.minute,None).err()!=Some("why_missing_tool"){return None;}
            let shop=r.known.iter().find(|p|c.places.get(*p).is_some_and(|place|
                recipe.inputs.iter().flatten().filter(|o|!o.consumed)
                    .all(|o|o.items.iter().any(|i|place.tools.contains(i)))))?;
            Some((id,name,shop))
        })
    }).unwrap();
    // 家中有料但缺工具。空手到齐备的作坊后才改为缺原料。
    assert_eq!(g.craft_plan(&c,id,name,1,g.minute,None).err(),Some("why_missing_tool"));
    let mut reasons=CraftReasons::default();
    reasons.record(&c.recipes[name],&[],"why_missing_tool");
    g.land(&c,id,station.clone(),c.arrive(id,station,g.minute).unwrap(),None);
    assert_eq!(g.craft_plan(&c,id,name,1,g.minute,None).err(),Some("why_missing_input"));
    reasons.record(&c.recipes[name],&c.places[station].tools,"why_missing_input");
    assert_eq!(reasons.reason(),Some("why_missing_input"));
}
