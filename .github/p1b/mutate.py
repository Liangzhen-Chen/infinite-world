import sys
M={
 'whitelist':('ledger.rs','if legs.iter().any(|leg|matches!(leg.from,Source::Craft)&&!c.craftable(&leg.resource)){return Err(INVALID);}','','crafting_only_issues_registered_products_and_residues'),
 'mass':('data.rs','        c.verify_recipe_mass()?;\n','','recipes_that_gain_mass_are_refused_at_mount'),
 'carrier':('day0/catalog.rs','if mortal||row["carrierConstraint"]==true{Ok(())}else{Err("conversion edge without carrier constraint")}','let _=mortal;Ok(())','energy_edges_must_declare_their_carrier_constraint'),
 'carrier-call':('day0/catalog.rs','            validate_conversion_edge(r).unwrap_or_else(|e|panic!("{key}: {e}"));\n','            let _=(key,validate_conversion_edge(r));\n','catalog_refuses_an_unconstrained_edge_in_the_recipe_table'),
 'float':('wear.rs','        i64::try_from(num.checked_add(den/2)?/den).ok()\n','        let _=(num,den);\n        let u=UNIT as f64;\n        Some((rate as f64*(self.cold_fraction as f64/u)*(1.-(warmth as f64/u)/(self.comfort as f64/u)).clamp(0.,1.)*(bare as f64/u)*elapsed as f64/day as f64).round() as i64)\n','heating_is_exact_at_half_units_and_refuses_bad_shares'),
 'glob':('day0.rs','    Ok(files)\n','    let _=files;\n    let mut files:Vec<_>=fs::read_dir(dir)?.map(|e|e.unwrap().path()).filter(|p|p.extension().is_some_and(|e|e=="json")).collect();\n    files.sort();\n    Ok(files)\n','unregistered_drafts_stay_out_of_the_world_and_its_digest'),
 'optional':('day0.rs','    files.extend(optional.iter().map(at).filter(|p|p.is_file()));\n','    let _=optional;files.reserve(0);\n','unregistered_drafts_stay_out_of_the_world_and_its_digest'),
}
f,a,b,t=M[sys.argv[1]]
p='engine-rs/src/'+f;s=open(p,encoding='utf8').read()
assert s.count(a)==1
open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,b))
print(t)
