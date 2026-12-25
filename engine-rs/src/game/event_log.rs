//! 事件窗。每位见证者独立保留最近的窗口，诊断另占一个窗口，事实只存一份。
use serde::{Deserialize,Serialize};
use serde_json::Value;
use std::collections::{BTreeMap,VecDeque};

// 存档只写各行，字节与直接存数组相同。
#[derive(Default)]
pub struct EventLog{
    rows:Rows,
    // 派生索引。凡借出可变的行都清空，下次写入时从各行重建。
    window:Option<Window>,
}

// 队头出窗的行只留空位、挪动头标，空位过半才整体前移，淘汰最老一行摊还 O(1)。
// 对外只见头标之后的行；要整列改的几项先收拢空位。
#[derive(Default)]
pub struct Rows{
    buf:Vec<Value>,
    head:usize, // buf[..head] 是已出窗的空位
}

impl Rows{
    fn compact(&mut self){
        self.buf.drain(..self.head);
        self.head=0;
    }
    fn live(&mut self)->&mut Vec<Value>{
        self.compact();
        &mut self.buf
    }
    pub fn retain(&mut self,keep:impl FnMut(&Value)->bool){self.live().retain(keep)}
    pub fn pop(&mut self)->Option<Value>{self.live().pop()}
    pub fn clear(&mut self){self.live().clear()}
    pub fn remove(&mut self,k:usize)->Value{self.live().remove(k)}
    // 第 k 条在世的行出窗。最老一行只挪头标，其余照常从中间删。
    fn discard(&mut self,serials:&mut VecDeque<u64>,k:usize){
        if k==0{
            self.buf[self.head]=Value::Null;
            self.head+=1;
            serials.pop_front();
            if self.head*2>self.buf.len(){self.compact();}
        }else{
            self.buf.remove(self.head+k);
            serials.remove(k);
        }
    }
}
impl std::ops::Deref for Rows{
    type Target=[Value];
    fn deref(&self)->&[Value]{&self.buf[self.head..]}
}
impl std::ops::DerefMut for Rows{
    fn deref_mut(&mut self)->&mut [Value]{&mut self.buf[self.head..]}
}
impl IntoIterator for Rows{
    type Item=Value;
    type IntoIter=std::iter::Skip<std::vec::IntoIter<Value>>;
    fn into_iter(self)->Self::IntoIter{self.buf.into_iter().skip(self.head)}
}

#[derive(Default)]
struct Window{
    next:u64,
    serials:VecDeque<u64>, // 与头标之后的各行一一对应，升序
    seats:BTreeMap<String,VecDeque<u64>>,
    diagnostics:VecDeque<u64>, // 没有见证名单的行
}

impl Window{
    // 见证名单已空的行没有人再记得，每次写入都要清掉。只有外部改写会留下这种行。
    fn build(rows:&mut Rows)->Self{
        rows.retain(|row|row["audience"].as_object().is_none_or(|seen|!seen.is_empty()));
        let mut window=Self::default();
        for row in rows.iter(){window.enlist(row);}
        window
    }
    fn enlist(&mut self,row:&Value){
        let serial=self.next;
        self.next+=1;
        self.serials.push_back(serial);
        match row["audience"].as_object(){
            Some(seen)=>for id in seen.keys(){
                match self.seats.get_mut(id){
                    Some(queue)=>queue.push_back(serial),
                    None=>{self.seats.insert(id.clone(),VecDeque::from([serial]));}
                }
            },
            None=>self.diagnostics.push_back(serial),
        }
    }
    fn position(&self,serial:u64)->usize{self.serials.binary_search(&serial).expect("windowed event")}
}

impl EventLog{
    // 原样追加一行，不裁窗口。写在本类型上，参数里才能同时读世界。
    pub fn push(&mut self,row:Value){
        self.window=None;
        self.rows.buf.push(row);
    }
    // 新行有见证者时只裁这几位的窗口，没有时只裁诊断窗口，其余窗口原样留着。
    pub(crate) fn log(&mut self,row:Value,cap:usize){
        let window=self.window.get_or_insert_with(||Window::build(&mut self.rows));
        let audience=row["audience"].as_object().map(|seen|seen.keys().cloned().collect::<Vec<_>>());
        if audience.as_ref().is_some_and(Vec::is_empty){return;}
        window.enlist(&row);
        self.rows.buf.push(row);
        let Some(audience)=audience else{
            while window.diagnostics.len()>cap{
                let k=window.position(window.diagnostics[0]);
                window.diagnostics.pop_front();
                self.rows.discard(&mut window.serials,k);
            }
            return;
        };
        for id in &audience{
            while window.seats[id].len()>cap{
                let serial=window.seats.get_mut(id).and_then(VecDeque::pop_front).expect("full window");
                let k=window.position(serial);
                let seen=self.rows[k]["audience"].as_object_mut().expect("witnessed event");
                seen.remove(id);
                if seen.is_empty(){self.rows.discard(&mut window.serials,k);}
            }
        }
    }
}

impl Serialize for EventLog{
    fn serialize<S:serde::Serializer>(&self,s:S)->Result<S::Ok,S::Error>{self.rows[..].serialize(s)}
}
impl<'de> Deserialize<'de> for EventLog{
    fn deserialize<D:serde::Deserializer<'de>>(d:D)->Result<Self,D::Error>{
        Ok(Self{rows:Rows{buf:Vec::deserialize(d)?,head:0},window:None})
    }
}
impl std::ops::Deref for EventLog{
    type Target=Rows;
    fn deref(&self)->&Rows{&self.rows}
}
impl std::ops::DerefMut for EventLog{
    fn deref_mut(&mut self)->&mut Rows{
        self.window=None;
        &mut self.rows
    }
}
impl<'a> IntoIterator for &'a EventLog{
    type Item=&'a Value;
    type IntoIter=std::slice::Iter<'a,Value>;
    fn into_iter(self)->Self::IntoIter{self.rows.iter()}
}
impl<'a> IntoIterator for &'a mut EventLog{
    type Item=&'a mut Value;
    type IntoIter=std::slice::IterMut<'a,Value>;
    fn into_iter(self)->Self::IntoIter{self.iter_mut()}
}
impl PartialEq<Vec<Value>> for EventLog{
    fn eq(&self,other:&Vec<Value>)->bool{self.rows[..]==other[..]}
}
impl std::fmt::Debug for EventLog{
    fn fmt(&self,f:&mut std::fmt::Formatter<'_>)->std::fmt::Result{self.rows[..].fmt(f)}
}

#[cfg(test)]
mod tests{
    use super::*;
    use serde_json::json;

    const CAP:usize=3;
    fn row(n:u64,seats:&[&str])->Value{
        json!({"n":n,"audience":seats.iter().map(|s|(s.to_string(),json!(true))).collect::<serde_json::Map<_,_>>()})
    }
    fn fault(n:u64)->Value{json!({"n":n,"ok":false})}
    fn kept(log:&EventLog,seat:&str)->Vec<u64>{
        log.iter().filter(|r|r["audience"].get(seat).is_some()).map(|r|r["n"].as_u64().unwrap()).collect()
    }
    fn faults(log:&EventLog)->Vec<u64>{
        log.iter().filter(|r|r.get("audience").is_none()).map(|r|r["n"].as_u64().unwrap()).collect()
    }
    fn order(log:&EventLog)->Vec<u64>{log.iter().map(|r|r["n"].as_u64().unwrap()).collect()}

    // 每位见证者各留最近 CAP 条，诊断各留最近 CAP 条，互不挤占，行序是写入次序。
    #[test]
    fn each_witness_keeps_its_own_latest_rows(){
        let mut log=EventLog::default();
        for (n,seats) in [(0,&["a","b"][..]),(1,&["a"]),(2,&["a"]),(3,&["a"])]{log.log(row(n,seats),CAP);}
        // 甲已满三条，第 0 条只剩乙还记得。
        assert_eq!((kept(&log,"a"),kept(&log,"b"),order(&log)),(vec![1,2,3],vec![0],vec![0,1,2,3]));
        for n in 4..8{log.log(fault(n),CAP);}
        assert_eq!((faults(&log),order(&log)),(vec![5,6,7],vec![0,1,2,3,5,6,7]));
        for n in 8..11{log.log(row(n,&["b"]),CAP);}
        // 乙也忘了第 0 条，这一行才消失。
        assert_eq!((kept(&log,"b"),order(&log)),(vec![8,9,10],vec![1,2,3,5,6,7,8,9,10]));
        log.log(row(11,&[]),CAP);
        assert_eq!(order(&log),[1,2,3,5,6,7,8,9,10]);
    }

    #[test]
    fn outside_edits_rebuild_the_window(){
        let mut log=EventLog::default();
        for n in 0..3{log.log(row(n,&["a"]),CAP);log.log(fault(10+n),CAP);}
        // 每日清理与抹去见证都直接改各行。之后仍按剩下的行各留最近三条。
        log.retain(|r|r["n"]!=1&&r["n"]!=11);
        for n in 3..5{log.log(row(n,&["a"]),CAP);log.log(fault(10+n),CAP);}
        assert_eq!((kept(&log,"a"),faults(&log)),(vec![2,3,4],vec![12,13,14]));
        assert_eq!(order(&log),[2,12,3,13,4,14]);
        for r in &mut log{
            if r["n"]==3{r["audience"].as_object_mut().unwrap().clear();}
        }
        // 抹空的行在下一次写入时消失，写入的是诊断行也一样。
        assert_eq!(log.len(),6);
        log.log(fault(15),CAP);
        assert_eq!(order(&log),[2,13,4,14,15]);
        log.push(row(5,&[]));
        log.log(row(6,&["a"]),CAP);
        assert_eq!(order(&log),[2,13,4,14,15,6]);
    }

    #[test]
    fn a_new_row_trims_only_its_own_windows(){
        let five=(0..5).map(|n|row(n,&["a"])).chain((10..15).map(fault)).collect::<Vec<_>>();
        let mut log:EventLog=serde_json::from_value(json!(five)).unwrap();
        // 读入的行超出窗口时，诊断行只裁诊断，乙的行只裁乙，甲的行才一次裁掉甲多出的几条。
        log.log(row(5,&["b"]),CAP);
        assert_eq!((kept(&log,"a").len(),faults(&log).len()),(5,5));
        log.log(fault(15),CAP);
        assert_eq!((kept(&log,"a").len(),faults(&log)),(5,vec![13,14,15]));
        log.log(row(6,&["a"]),CAP);
        assert_eq!((kept(&log,"a"),order(&log)),(vec![3,4,6],vec![3,4,13,14,5,15,6]));
    }

    // 按规则直接逐行数的朴素模型：每次写入从头数各窗口，删最老的。新实现在长序列里须与它逐行一致。
    fn naive(rows:&mut Vec<Value>,row:Value,cap:usize){
        rows.retain(|r|r["audience"].as_object().is_none_or(|seen|!seen.is_empty()));
        let audience=row["audience"].as_object().map(|seen|seen.keys().cloned().collect::<Vec<_>>());
        if audience.as_ref().is_some_and(Vec::is_empty){return;}
        rows.push(row);
        let Some(audience)=audience else{
            while rows.iter().filter(|r|r.get("audience").is_none()).count()>cap{
                let k=rows.iter().position(|r|r.get("audience").is_none()).unwrap();
                rows.remove(k);
            }
            return;
        };
        for id in &audience{
            while rows.iter().filter(|r|r["audience"].get(id).is_some()).count()>cap{
                let k=rows.iter().position(|r|r["audience"].get(id).is_some()).unwrap();
                let seen=rows[k]["audience"].as_object_mut().unwrap();
                seen.remove(id);
                if seen.is_empty(){rows.remove(k);}
            }
        }
    }

    // 多位见证者交错写入两千行、窗口 64，中途还有外部改写：留存的行、次序与存档字节都与朴素模型一致，
    // 不留见证名单已空的行，队头空位也不会越攒越多。
    #[test]
    fn long_interleaved_run_matches_the_plain_rules(){
        const WIDE:usize=64;
        let seats=["a","b","c","d","e"];
        let mut log=EventLog::default();
        let mut model=Vec::new();
        let mut state=7u64;
        for n in 0..2000u64{
            state=state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            let pick=(state>>33) as usize;
            let row=match pick%7{
                0=>fault(n),
                1=>row(n,&[]),
                k=>row(n,&seats.iter().enumerate().filter(|(i,_)|(pick>>(i+3))&1==1||*i==k-2).map(|(_,s)|*s).collect::<Vec<_>>()),
            };
            naive(&mut model,row.clone(),WIDE);
            log.log(row,WIDE);
            if n%500==250{
                // 外部改写：抹掉一行的见证、删掉若干诊断行。
                let edit=|rows:&mut [Value]|if let Some(r)=rows.iter_mut().find(|r|r["audience"].get("c").is_some()){r["audience"].as_object_mut().unwrap().clear();};
                edit(&mut log);
                edit(&mut model);
                log.retain(|r|r.get("audience").is_some()||r["n"].as_u64().unwrap()%2==0);
                model.retain(|r|r.get("audience").is_some()||r["n"].as_u64().unwrap()%2==0);
            }
            assert!(log.rows.buf.len()<=2*log.len()+1,"dead head grows at {n}");
        }
        assert_eq!(order(&log),model.iter().map(|r|r["n"].as_u64().unwrap()).collect::<Vec<_>>());
        assert_eq!(serde_json::to_string(&log).unwrap(),serde_json::to_string(&model).unwrap());
        assert!(log.iter().all(|r|r["audience"].as_object().is_none_or(|seen|!seen.is_empty())));
        // 窗口真的满过、裁过，比对才有分量。
        for seat in seats{assert_eq!(kept(&log,seat).len(),WIDE);}
        assert!(faults(&log).len()<=WIDE&&log.len()<2000);
    }

    #[test]
    fn saves_as_plain_rows_and_resumes_the_same(){
        let mut log=EventLog::default();
        let rows=|n:u64|match n%3{0=>fault(n),1=>row(n,&["a"]),_=>row(n,&["a","b"])};
        for n in 0..20{log.log(rows(n),CAP);}
        let text=serde_json::to_string(&log).unwrap();
        assert_eq!(text,serde_json::to_string(&log.to_vec()).unwrap());
        let mut copy:EventLog=serde_json::from_str(&text).unwrap();
        for n in 20..40{
            log.log(rows(n),CAP);
            copy.log(rows(n),CAP);
            assert_eq!(copy,log.to_vec());
        }
    }
}
