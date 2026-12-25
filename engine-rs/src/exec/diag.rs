//! 确定性诊断。线程数不同、步长不同的两次推进，凭每日一行 DET_DAY 找出头一处分歧。只在 COUNTY_DIAG_DET 打开时记。
use crate::{cluster::MsgKey,data::County,game::Game,index::Person};
use serde_json::json;
use sha2::{Digest,Sha256};
use std::collections::BTreeSet;

fn hex(hash:Sha256)->String{hash.finalize().iter().map(|b|format!("{b:02x}")).collect()}

// 两条链都按日重起。
#[derive(Default)]
pub(crate) struct Trace{
    mail:Sha256,
    pending:Sha256,
    seen:Option<BTreeSet<Person>>,
    #[cfg(test)]
    pub(crate) days:Vec<(i64,[String;3])>,
    #[cfg(test)]
    pub(crate) changes:Vec<(i64,String)>,
}
impl Trace{
    // 一次推进起头。头一回先记下当时的待核者，此后只记变化。
    pub(crate) fn open(&mut self,pending:BTreeSet<Person>){if self.seen.is_none(){self.begin(pending);}}
    fn begin(&mut self,pending:BTreeSet<Person>){
        (self.mail,self.pending)=Default::default();
        for i in &pending{self.pending.update((i.0 as u64).to_le_bytes());}
        self.seen=Some(pending);
    }
    // 将要送达的信，按键升序。
    pub(crate) fn deliver<'a>(&mut self,keys:impl Iterator<Item=&'a MsgKey>){
        for key in keys{
            for n in [key.effective_minute as u64,key.origin_site.0 as u64,key.origin_seq]{self.mail.update(n.to_le_bytes());}
        }
    }
    // 分钟归并之后。推进只停在有事的分钟，步长不同则停的分钟不同，所以只在待核者有变时入链。
    fn settle(&mut self,at:i64,pending:BTreeSet<Person>){
        if self.seen.as_ref()==Some(&pending){return;}
        let mut set=Sha256::new();
        for i in &pending{set.update((i.0 as u64).to_le_bytes());}
        let set=set.finalize();
        self.pending.update(at.to_le_bytes());
        self.pending.update(set);
        #[cfg(test)]
        self.changes.push((at,set.iter().map(|b|format!("{b:02x}")).collect()));
        self.seen=Some(pending);
    }
    fn close(&mut self,day:i64,merkle:String,pending:BTreeSet<Person>){
        let [mail,chain]=[&mut self.mail,&mut self.pending].map(|h|hex(std::mem::take(h)));
        eprintln!("DET_DAY {}",json!({"day":day,"merkle":merkle,"msgChain":mail,"pendingDigest":chain}));
        #[cfg(test)]
        self.days.push((day,[merkle,mail,chain]));
        self.begin(pending);
    }
}

// 规范块的总摘要。输入记录与事件里的序号随调用次数变，不是世界的状态，不计入。
fn merkle(g:&mut Game,c:&County)->String{
    let kept=(std::mem::take(&mut g.inputs),std::mem::take(&mut g.offset),std::mem::take(&mut g.events));
    for row in kept.2.iter(){
        let mut row=row.clone();
        if let Some(row)=row.as_object_mut(){row.remove("seq");}
        g.events.push(row);
    }
    let blocks=g.blocks(c);
    (g.inputs,g.offset,g.events)=kept;
    let mut root=Sha256::new();
    for (name,bytes) in blocks.expect("canonical blocks"){
        root.update((name.len() as u64).to_le_bytes());
        root.update(name);
        root.update(Sha256::digest(bytes));
    }
    hex(root)
}

impl Game{
    // 每分钟归并之后调用。只读世界，开着与关着推进的结果相同。
    pub(crate) fn trace_minute(&mut self,c:&County){
        let Some(mut trace)=self.trace_mut().take() else{return};
        let pending=self.ledger().pending();
        trace.settle(self.minute,pending.clone());
        if self.minute%c.day==0{
            let root=merkle(self,c);
            trace.close(self.minute/c.day,root,pending);
        }
        *self.trace_mut()=Some(trace);
    }
}
