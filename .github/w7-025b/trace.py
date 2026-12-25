# 只在取证副本里用：集日开流水，并记下行商开始的每个动作。
def edit(p,a,x):
    s=open(p,encoding='utf8').read();assert s.count(a)==1,(p,s.count(a));open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,x))
a='        if self.metrics.flow && matches!(action,Action::Walk{..}|Action::Work{..}) &&\n'
edit('src/game.rs',a,'        if actor.visiting(){eprintln!("VACT {}",json!([self.minute,&*id,actor.site(),&action,end]));}\n'+a)
edit('src/session/health.rs','        // 集日拆成三段看开市时与开市一小时后的商队在做什么。\n','        g.metrics.flow=day%5==1;\n')
