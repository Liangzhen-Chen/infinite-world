//! Merge only visible Quote rows; the authoritative book supplies ordering alone.
use super::*;
use crate::index::Good;
use std::cmp::Ordering;

struct Source<'a>{ids:&'a [String],next:usize,head:usize}
pub(super) struct Ordered<'v,'a,'f>{
    rows:&'v [Quote<'a>],
    heap:Vec<Source<'a>>,
    accept:&'f dyn Fn(&Quote<'a>)->bool,
    compare:&'f dyn Fn(&Quote<'a>,&Quote<'a>)->Ordering,
}
impl<'v,'a,'f> Ordered<'v,'a,'f>{
    pub(super) fn new(b:&'v Belief<'a>,related:&dyn Fn(Good,Good)->bool,
        accept:&'f dyn Fn(&Quote<'a>)->bool,compare:&'f dyn Fn(&Quote<'a>,&Quote<'a>)->Ordering)->Self{
        let rows=b.view.offers.as_slice();
        debug_assert!(rows.windows(2).all(|w|w[0].id<w[1].id));
        let mut result=Self{rows,heap:Vec::new(),accept,compare};
        for (&(give,want),ids) in b.offer_book.place_pairs(b.view.site){
            if !related(give,want){continue;}
            let mut source=Source{ids,next:0,head:0};
            if result.advance(&mut source){result.push(source);}
        }
        // Private replies are absent from the public book and each forms its own stream.
        for (head,o) in rows.iter().enumerate().filter(|(_,o)|o.reply&&accept(o)){
            if related(o.goods.give,o.goods.want){result.push(Source{ids:&[],next:0,head});}
        }
        result
    }
    fn advance(&self,s:&mut Source<'a>)->bool{
        while let Some(id)=s.ids.get(s.next){
            s.next+=1;
            let Ok(i)=self.rows.binary_search_by_key(&id.as_str(),|o|o.id) else{continue};
            let o=&self.rows[i];
            if !o.reply&&(self.accept)(o){s.head=i;return true;}
        }
        false
    }
    fn less(&self,a:usize,b:usize)->bool{
        #[cfg(test)]
        streaming_022::new_comparison();
        (self.compare)(&self.rows[self.heap[a].head],&self.rows[self.heap[b].head]).is_lt()
    }
    fn push(&mut self,s:Source<'a>){
        let mut at=self.heap.len();self.heap.push(s);
        while at>0{
            let up=(at-1)/2;
            if !self.less(at,up){break;}
            self.heap.swap(at,up);at=up;
        }
    }
    fn sift(&mut self){
        let mut at=0;
        loop{
            let left=at*2+1;
            if left>=self.heap.len(){break;}
            let right=left+1;
            let child=if right<self.heap.len()&&self.less(right,left){right}else{left};
            if !self.less(child,at){break;}
            self.heap.swap(at,child);at=child;
        }
    }
}
impl<'v,'a> Iterator for Ordered<'v,'a,'_>{
    type Item=&'v Quote<'a>;
    fn next(&mut self)->Option<Self::Item>{
        if self.heap.is_empty(){return None;}
        let mut source=self.heap.swap_remove(0);
        let head=source.head;
        if self.advance(&mut source){
            // Its successor is no earlier within the same public price stream.
            self.heap.push(source);let last=self.heap.len()-1;self.heap.swap(0,last);
        }
        self.sift();
        Some(&self.rows[head])
    }
}
