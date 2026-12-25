# 只在取证副本里用：按对照组改规则或加计数，不合入。
import sys
side=sys.argv[1]
def edit(p,a,b):
    s=open(p,encoding='utf8').read(); assert s.count(a)==1,(p,a,s.count(a)); open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,b))
if side=='nocold':
    edit('src/wear.rs','''            self.chill(c,id,index,extra);
            self.notice(c,id,"notice_cold","",0);
            return Ok(());''','''            println!("OUTCOLD {} {id} {extra}",self.minute);
            return Ok(());''')
else:
    edit('src/wear.rs','''            self.chill(c,id,index,extra);
            self.notice(c,id,"notice_cold","",0);
            return Ok(());''','''            println!("OUTCOLD {} {id} {extra}",self.minute);
            self.chill(c,id,index,extra);
            self.notice(c,id,"notice_cold","",0);
            return Ok(());''')
if side=='thirst': edit('src/mind.rs','if let Some(blaze)=self.hearthside(){','if let Some(blaze)=self.hearthside().filter(|_|false){')
if side=='round': edit('src/mind/rest.rs','let there=spent(n.awake,walk)','let there=spent(n.awake,2*walk)')
if side in('full','round'): edit('src/mind/rest.rs','(there<here).then(||Self::go(home))','(there<here).then(||{println!("HOMEWARD {} {} {walk} {here} {there}",v.minute,v.id);Self::go(home)})')
