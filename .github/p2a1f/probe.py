# 给 B 侧加一条探针：读回真实存档，按旧布局重写，报出旧口径的两项摘要。
p='src/session/save_v2.rs'
open(p,'a',encoding='utf8').write('''
#[test]
fn p1g_probe(){
    let day=Day0::load(Path::new("../world"),Path::new("target/day0")).unwrap();
    let s=Session::open(day,PathBuf::new()).unwrap();
    let root=std::env::var("P1G_ROOT").unwrap();
    let pack=Slot::new(Path::new(&root),&s.layout,0,s.limit).read(&s.layout.manifest).ok().unwrap();
    let game=s.examine(&pack).unwrap();
    let old=Package::seal(pack.manifest.clone(),&game.p1g_blocks(&s.data),&IdentityCodec).manifest;
    println!("P1G {}",serde_json::to_string(&old).unwrap());
}
''')
