use super::*;

#[test]
fn shared_trip_matches_separate_walks_and_order_ranking(){
    let mut day=crate::day0::Day0::load(std::path::Path::new("../world"),std::path::Path::new("target/day0")).unwrap();
    let c=County::take(&mut day).unwrap();
    let mut g=Game::new(&c);
    g.resident_start(&c,c.residents.keys().cloned().collect()).unwrap();
    for id in c.residents.keys(){
        if !g.actors()[id].able(&c){continue;}
        let b=g.projected(&c,id).unwrap();
        let pos=g.actors()[id].pos();
        for (point,rows) in &c.sources{
            if point==b.view.site||c.places[point].town!=c.places[b.view.site].town{continue;}
            let Some(row)=rows.iter().find(|s|!s.vessel&&!s.facility)else{continue};
            let name=&row.product;
            let good=c.products.id[name];
            let Some(out)=b.outward(&c,pos,point)else{continue};
            let Some(first)=b.assignment_time(&c,pos,point,name,1)else{continue};
            let rate=c.parameters.methods.values().find(|m|m.kinds.contains(&row.kind)).unwrap().rate;
            let larger=(rate/b.items[name].mass+1).max(2);
            assert!(b.draw_time(&c,point,name,larger)>b.draw_time(&c,point,name,1));
            let mut legs=vec![(point.as_str(),Some(out))];
            let mut ranking=Vec::new();
            for (seq,n) in [1,2,larger,1].into_iter().enumerate(){
                let leg=reuse(&mut legs,point.as_str(),||panic!("重复算去程")).as_ref().unwrap();
                let actual=b.assignment_from(&c,point,name,n,leg);
                let original=(||{
                    let speed=b.view.motion.speed(&c.parameters.speed,c.scale,b.carried_mass());
                    let (t,cell)=c.walk(b.view.site,pos,point,b.view.minute,speed).ok()?;
                    let dt=t.max(1).checked_add(b.draw_time(&c,point,name,n)?)?;
                    dt.checked_add(b.return_time(&c,point,&cell,b.view.site,dt,i128::from(n)*i128::from(b.items[name].mass))?)
                })();
                assert_eq!(actual,original);
                if n==1{
                    let o=Order{seq:seq as u64,site:b.location,expires:b.view.minute+first+1,
                        give:good,qty:1,want:good,count:n};
                    ranking.push((o,actual.unwrap()));
                }
            }
            assert_eq!(ranking.into_iter().min_by(|(a,x),(z,y)|b.worth(None,*a,*x,*z,*y)).unwrap().0.seq,0);
            for _ in 0..2{
                assert!(reuse(&mut legs,"",||b.outward(&c,pos,"")).is_none());
            }
            assert_eq!(legs.len(),2);
            return;
        }
    }
    panic!("缺少可往返的取用点");
}
