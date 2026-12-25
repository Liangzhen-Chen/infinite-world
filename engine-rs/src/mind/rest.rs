//! 缺着东西睡下时，睡多久。
use super::*;

impl Belief<'_>{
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
