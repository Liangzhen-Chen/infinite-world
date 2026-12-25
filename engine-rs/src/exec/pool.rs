//! 一次推进里长驻的线程池。头一回有两件以上的活才开线程，此后每分钟复用，离开作用域时全部收回。
use crate::phases;
use std::{any::Any,panic::{catch_unwind,resume_unwind,AssertUnwindSafe},sync::{Arc,Condvar,Mutex,MutexGuard},thread::{Scope,ScopedJoinHandle}};

// 活从待办末尾领走，做完放进完工列表。手上的活归领走它的线程独有。
struct Board<T>{todo:Vec<T>,done:Vec<T>,out:usize,quit:bool,broken:Option<Box<dyn Any+Send>>}
struct Shared<T>{board:Mutex<Board<T>>,work:Condvar,finished:Condvar}
impl<T> Shared<T>{
    fn lock(&self)->MutexGuard<'_,Board<T>>{self.board.lock().expect("no work runs under the lock")}
    // 领一件做一件，直到没有待办。活里的 panic 先收着，活照样交回。
    fn drain<'a>(&'a self,mut board:MutexGuard<'a,Board<T>>,job:&impl Fn(&mut T))->MutexGuard<'a,Board<T>>{
        while let Some(mut item)=board.todo.pop(){
            drop(board);
            let out=catch_unwind(AssertUnwindSafe(||job(&mut item)));
            board=self.lock();
            if let Err(why)=out{board.broken.get_or_insert(why);}
            board.done.push(item);
            board.out-=1;
            if board.out==0{self.finished.notify_one();}
        }
        board
    }
    fn serve(&self,job:&impl Fn(&mut T)){
        let mut board=self.lock();
        while !board.quit{board=self.drain(self.work.wait_while(board,|b|b.todo.is_empty()&&!b.quit).expect("board"),job);}
    }
}

pub(crate) struct ClusterPool<'scope,'env,T,F>{
    scope:&'scope Scope<'scope,'env>,shared:Arc<Shared<T>>,threads:usize,job:F,
    hands:Vec<ScopedJoinHandle<'scope,Option<phases::Totals>>>,
}
impl<'scope,'env,T:Send+'scope,F:Fn(&mut T)+Clone+Send+'scope> ClusterPool<'scope,'env,T,F>{
    pub(crate) fn new(scope:&'scope Scope<'scope,'env>,threads:usize,job:F)->Self{
        let board=Board{todo:vec![],done:vec![],out:0,quit:false,broken:None};
        Self{scope,shared:Arc::new(Shared{board:Mutex::new(board),work:Condvar::new(),finished:Condvar::new()}),threads,job,hands:vec![]}
    }
    // 把选中的各件做完才返回，全部交还，先后不定。rank 小的先领。
    pub(crate) fn run<K:Ord>(&mut self,items:&mut Vec<T>,wanted:impl Fn(&T)->bool,rank:impl Fn(&T)->K){
        let busy=items.iter().filter(|x|wanted(x)).count();
        if self.threads<=1||busy<=1{
            for item in items.iter_mut().filter(|x|wanted(x)){(self.job)(item);}
            return;
        }
        while self.hands.len()+1<self.threads.min(busy){self.hire();}
        let mut todo:Vec<_>=items.extract_if(..,|x|wanted(x)).collect();
        todo.sort_unstable_by_key(|x|std::cmp::Reverse(rank(x)));
        let mut board=self.shared.lock();
        board.todo=todo;
        board.out=busy;
        // 主线程也领一份，多叫醒的没有活干。
        for _ in 1..busy.min(self.hands.len()+1){self.shared.work.notify_one();}
        board=self.shared.drain(board,&self.job);
        board=self.shared.finished.wait_while(board,|b|b.out>0).expect("board");
        items.append(&mut board.done);
        let broken=board.broken.take();
        drop(board);
        if let Some(why)=broken{resume_unwind(why);}
    }
    fn hire(&mut self){
        let (shared,job,timed)=(self.shared.clone(),self.job.clone(),phases::is_on());
        self.hands.push(self.scope.spawn(move||{
            phases::set_on(timed);
            shared.serve(&job);
            timed.then(phases::drain_local)
        }));
    }
}
impl<T,F> Drop for ClusterPool<'_,'_,T,F>{
    fn drop(&mut self){
        self.shared.lock().quit=true;
        self.shared.work.notify_all();
        for hand in self.hands.drain(..){
            if let Ok(Some(totals))=hand.join(){phases::merge_totals(&totals);}
        }
    }
}
