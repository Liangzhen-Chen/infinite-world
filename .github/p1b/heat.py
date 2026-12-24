# 取证副本：每次取暖同时按旧浮点式再算一遍，只打印，不改结果。
p='b/engine-rs/src/wear.rs';s=open(p,encoding='utf8').read()
a="let extra=h.extra(rate,warmth,dressed,elapsed,c.day).ok_or(UNKNOWN)?;"
assert s.count(a)==1
s=s.replace(a,a+'''
        {
            let w=c.season(town,start/c.day).unwrap().1["warmth"].as_f64().unwrap();
            let cold=(1.-w/0.8f64).clamp(0.,1.);
            let old=(rate as f64*0.25*cold*if dressed{1.-0.5}else{1.}*elapsed as f64/c.day as f64).round() as i64;
            let num=i128::from(rate)*i128::from(h.cold_fraction)*i128::from(h.comfort-warmth)*i128::from(if dressed{UNIT-h.clothing}else{UNIT})*i128::from(elapsed);
            let den=i128::from(h.comfort)*i128::from(UNIT)*i128::from(UNIT)*i128::from(c.day);
            eprintln!("HEAT {} {} {rate} {warmth} {dressed} {elapsed} {old} {extra} {}",self.minute,id,(num%den*2==den) as u8);
        }''')
open(p,'w',encoding='utf8').write(s)
