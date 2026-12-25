//! 困了在哪睡、睡多久。只看本人眼下的冷暖、穿着和记得的自家柴火，受寒与烧柴都用结算的同一套算法。
use super::*;

impl Belief<'_>{
    // 人在冷处而记得家里有柴，就值得想想要不要回去睡。返回那些柴还能烧多久。
    pub(super) fn hearthside(&self)->Option<i64>{
        let v=&self.view;
        let home=self.residence.filter(|&h|h!=v.site)?;
        if self.chill(v.site,self.day)<=0{return None;}
        let (_,seen)=v.recalled.iter().find(|(place,_)|*place==home)?;
        let wood=seen.household.iter().filter_map(|&(g,q)|
            Some(q*i128::from(self.usage.home.minutes(self.county,self.products.name(g))?))).sum::<i128>();
        // 离家后家人照常烧，按一直烧着扣，宁可少指望。
        i64::try_from(wood-i128::from(v.minute-seen.minute)).ok().filter(|&left|left>0)
    }

    // 就地睡要多耗受寒的能量，回家睡要多醒着走一程。两边都算到歇足为止，回家更省才走。
    // 路上有任何一项身体警戒线会到，就不为省这点能量去走。
    pub(super) fn turn_in(&self,blaze:i64)->Option<Plan>{
        let v=&self.view;
        let home=self.trips.iter().find(|t|Some(t.place)==self.residence)?;
        let walk=home.minutes;
        if self.next_need().into_iter().chain(v.body.alarm(self.day,false,false)).any(|t|t<=walk){return None;}
        let n=v.body.needs.iter().find(|n|n.id==self.usage.home.energy_need)?;
        let spent=|rate:i64,minutes:i64|i128::from(rate)*i128::from(minutes)/i128::from(self.day);
        let (now,later)=(v.body.rest_after(0,self.day),v.body.rest_after(walk,self.day));
        let here=spent(n.asleep,now)+self.chill(v.site,now);
        let there=spent(n.awake,walk)+spent(n.asleep,later)+self.chill(home.place,(later-blaze).max(0));
        (there<here).then(||Self::go(home))
    }

    fn chill(&self,site:&str,minutes:i64)->i128{
        let v=&self.view;
        let Some(warmth)=self.county.warmth(site,v.minute/self.day) else{return 0};
        let Some(n)=v.body.needs.iter().find(|n|n.id==self.usage.home.energy_need) else{return 0};
        let dressed=v.lots.iter().any(|(_,l)|l.place.is_none()&&l.owner==v.id&&self.county.dresses(l));
        self.usage.home.extra(n.asleep,warmth,dressed,minutes,self.day).unwrap_or(0).into()
    }

    // 缺着东西睡下，剩下的警戒线只有致死线时，照原定时长会一觉睡死。
    // 这时只睡到肚子又收得下、或下一次该留意身体的时候。
    pub(super) fn doze(&self,plan:Plan)->Plan{
        match plan{
            Plan::Start(Action::Sleep,time) if self.view.body.lifetime(self.day,true).is_some_and(|t|t<=time)=>
                Plan::Start(Action::Sleep,self.idle_delay().map_or(time,|dt|dt.clamp(1,time))),
            plan=>plan,
        }
    }
}
