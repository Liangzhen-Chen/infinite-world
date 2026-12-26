//! 字符串字典。批次、见闻、成交、亲属自述等各处的文字键只在编码层换成编号，业务层照旧用字符串。
//! 编号就是全档字符串的字典序，与出现先后无关。
use std::collections::HashMap;
use super::canonical::{varint,Cursor,Budget};

#[derive(Default)]
pub(super) struct Interner{ids:HashMap<String,u32>}
impl Interner{
    // 先发临时号，全部块收齐后再按字典序换成正式编号。
    pub(super) fn id(&mut self,text:&str)->u32{
        if let Some(&id)=self.ids.get(text){return id;}
        let id=u32::try_from(self.ids.len()).expect("dictionary size");
        self.ids.insert(text.to_owned(),id);
        id
    }
    pub(super) fn seal(self)->Dictionary{
        let mut rows:Vec<_>=self.ids.into_iter().collect();
        rows.sort_unstable();
        let mut order=vec![0;rows.len()];
        for (rank,(_,id)) in rows.iter().enumerate(){order[*id as usize]=rank as u32;}
        Dictionary{rows:rows.into_iter().map(|(text,_)|text).collect(),order}
    }
}

pub(super) struct Dictionary{rows:Vec<String>,order:Vec<u32>}
impl Dictionary{
    pub(super) fn rank(&self,draft:u32)->u32{self.order[draft as usize]}
    pub(super) fn find(&self,text:&str)->u32{self.rows.binary_search_by(|r|r.as_str().cmp(text)).expect("known text") as u32}
    pub(super) fn bytes(&self)->Vec<u8>{
        let mut out=Vec::new();
        varint(&mut out,self.rows.len() as u128);
        let mut last="";
        for text in &self.rows{
            // 只存与前一条不同的尾部。
            let shared=last.bytes().zip(text.bytes()).take_while(|(a,b)|a==b).count();
            varint(&mut out,shared as u128);
            varint(&mut out,(text.len()-shared) as u128);
            out.extend_from_slice(&text.as_bytes()[shared..]);
            last=text;
        }
        out
    }
}

pub(super) fn open(bytes:&[u8])->Option<Vec<String>>{
    open_bounded(bytes,&mut Budget::default())
}
pub(super) fn open_bounded(bytes:&[u8],budget:&mut Budget)->Option<Vec<String>>{
    let mut at=Cursor(bytes);
    let n=at.size()?;
    budget.values(n.try_into().ok()?)?;
    budget.bytes(n.checked_mul(2*std::mem::size_of::<String>())?)?;
    let mut rows=Vec::<String>::new();
    for _ in 0..n{
        let shared=at.size()?;
        let tail=at.size()?;
        budget.bytes(shared.checked_add(tail)?.checked_mul(2)?)?;
        let mut text=rows.last().map_or(&[][..],|s|s.as_bytes()).get(..shared)?.to_vec();
        text.extend_from_slice(at.take(tail)?);
        let text=String::from_utf8(text).ok()?;
        if rows.last().is_some_and(|last|*last>=text){return None;}
        rows.push(text);
    }
    at.0.is_empty().then_some(rows)
}
