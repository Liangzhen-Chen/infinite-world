//! 身体能力求值与动态状态写入的微基准。用法：先烘好 target/day0，再 cargo bench --bench body_profile。
use county::{body::Probe,data::County,day0::Day0};
use std::{hint::black_box,path::Path,time::Instant};

fn county()->County{
    let mut day=Day0::load(Path::new("../world"),Path::new("target/day0")).expect("baked day0");
    County::take(&mut day).expect("county")
}
// 每批的单次纳秒数，取多批的中位，不受偶发抢占影响。
fn median(batch:u32,mut run:impl FnMut())->f64{
    let mut times:Vec<f64>=(0..31).map(|_|{
        let start=Instant::now();
        for _ in 0..batch{run();}
        start.elapsed().as_nanos() as f64/f64::from(batch)
    }).collect();
    times.sort_by(f64::total_cmp);
    times[times.len()/2]
}
fn main(){
    for count in [0,5,20]{
        let mut p=Probe::new(county(),count);
        assert_eq!(p.rows(),count);
        let ability=median(20_000,||{black_box(p.ability());});
        let write=median(2_000,||p.afflict());
        println!("{{\"rows\":{count},\"ability_eval_ns\":{ability:.1},\"afflict_per_call_us\":{:.3}}}",write/1000.0);
    }
}
