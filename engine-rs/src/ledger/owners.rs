//! 户主目录：户名、户号、持有人所在地点，以及这一户的货分在哪几片。
//! 全县只有一份。片借出期间原表收作共看的底本，外壳把动过的账户各自另记，归还时逐户补入。
use super::*;
use crate::shard::Loan;

// 户名只在账本内换成编号，用来取修订数。只按名查，不遍历，也不进入存档。
// 编号按开户先后发，读档时按户名重发。用它排序会使连续运行与读档续跑次序不同，所以不给 Ord。
#[derive(Copy,Clone,PartialEq,Eq,Hash,Debug)]
pub struct Owner(pub(super) u32);
// 挂单的交货腿只依赖挂单人的账户，每次变动递增 version。
// site 是持有人所在地点，随身货跟它归片。已放下的货按落点归片，spread 记着这一户的货分在哪几片。
#[derive(Clone)]
pub(super) struct Account{pub version:u64,pub site:Site,pub spread:Spread,
    // 这一分钟里在外壳中收过空行，或搬空了仍要留户。归还后随即清掉。
    pub swept:bool,pub kept:bool,
    // 归还途中已有外壳动过，与 touched 里的一项对应。
    touched:bool}
#[derive(Default)]
struct Directory{
    names:Vec<String>,
    by_name:crate::index::NameMap<String,u32>,
    rows:Vec<Account>,
}
#[derive(Default)]
pub(super) struct Owners{
    own:Directory,
    base:Loan<Directory>,
    // 外壳动过的账户，按户号存。新开的户排在底本之后，户名依次记在 fresh。
    edits:BTreeMap<u32,Account>,
    fresh:Vec<String>,
    // 归还途中，各只外壳动过的户，每户一项。
    touched:Vec<u32>,
}
// 一只外壳归还的账户变动。
pub(super) struct Changes{edits:BTreeMap<u32,Account>,fresh:Vec<String>}

impl Owners{
    pub(super) fn find(&self,name:&str)->Option<Owner>{
        let Some(base)=self.base.get() else{return self.own.by_name.get(name).copied().map(Owner)};
        base.by_name.get(name).copied().or_else(||Some((base.names.len()+self.fresh.iter().position(|n|n==name)?) as u32)).map(Owner)
    }
    pub(super) fn name(&self,owner:Owner)->&String{
        let i=owner.0 as usize;
        let Some(base)=self.base.get() else{return &self.own.names[i]};
        base.names.get(i).unwrap_or_else(||&self.fresh[i-base.names.len()])
    }
    #[inline]
    pub(super) fn at(&self,owner:Owner)->&Account{
        let Some(base)=self.base.get() else{return &self.own.rows[owner.0 as usize]};
        self.edits.get(&owner.0).unwrap_or_else(||&base.rows[owner.0 as usize])
    }
    #[inline]
    pub(super) fn at_mut(&mut self,owner:Owner)->&mut Account{
        let Some(base)=self.base.get() else{return &mut self.own.rows[owner.0 as usize]};
        self.edits.entry(owner.0).or_insert_with(||base.rows[owner.0 as usize].clone())
    }
    pub(super) fn open(&mut self,name:&str,site:Site)->Owner{
        let account=Account{version:0,site,spread:Spread::default(),swept:false,kept:false,touched:false};
        let slot=|n:usize|u32::try_from(n).expect("too many accounts");
        if let Some(base)=self.base.get(){
            let i=slot(base.names.len()+self.fresh.len());
            self.fresh.push(name.to_owned());
            self.edits.insert(i,account);
            return Owner(i);
        }
        let i=slot(self.own.names.len());
        self.own.names.push(name.to_owned());
        self.own.by_name.insert(name.to_owned(),i);
        self.own.rows.push(account);
        Owner(i)
    }
    // 全县各户。片都在手时才读得全。
    // 出借期间照样看得到全部户，连同本壳新开的。
    pub(super) fn iter(&self)->impl Iterator<Item=(&String,&Account)>{
        let known=self.base.get().map_or(self.own.names.len(),|b|b.names.len()+self.fresh.len());
        (0..known as u32).map(|i|(self.name(Owner(i)),self.at(Owner(i))))
    }
    pub(super) fn iter_mut(&mut self)->impl Iterator<Item=(&String,&mut Account)>{self.own.names.iter().zip(&mut self.own.rows)}
    pub(super) fn is_empty(&self)->bool{self.own.names.is_empty()&&self.own.rows.is_empty()}
    pub(super) fn verify(&self)->bool{
        let o=&self.own;
        o.rows.len()==o.names.len()&&o.by_name.len()==o.names.len()
            &&o.names.iter().enumerate().all(|(i,name)|o.by_name.get(name).is_some_and(|&n|n as usize==i))
    }

    pub(super) fn lend(&mut self)->Self{
        let own=&mut self.own;
        Self{base:self.base.lend(||std::mem::take(own)),..Self::default()}
    }
    // 外壳先松开底本，原主才能取回。
    pub(super) fn drop_base(&mut self){self.base.drop_copy();}
    pub(super) fn recall(&mut self){if let Some(own)=self.base.recall(){self.own=own;}}
    pub(super) fn changes(&mut self)->Changes{
        Changes{edits:std::mem::take(&mut self.edits),fresh:std::mem::take(&mut self.fresh)}
    }
    // 取走动过的户，按户号升序。
    pub(super) fn take_touched(&mut self)->Vec<Owner>{
        let mut all:Vec<_>=self.touched.drain(..).map(Owner).collect();
        all.sort_unstable_by_key(|owner|owner.0);
        for &owner in &all{self.at_mut(owner).touched=false;}
        all
    }
    // 补入一只外壳的变动。同一户可能在几只外壳里都动过，货的分布只认这只外壳借走的几片，
    // 持有人的去处只认他所在的那只。每户补入后按户名知会 changed，返回外壳里的户号与正式户号不同的那些。
    pub(super) fn absorb(&mut self,changes:Changes,map:&ShardMap,shards:&[ShardId],mut changed:impl FnMut(&str))->Vec<(Owner,Owner)>{
        let Changes{edits,fresh}=changes;
        // 新开的户必在 edits 里，且号数最大。
        let first=edits.len()-fresh.len();
        let mut renamed=vec![];
        for (k,(i,account)) in edits.into_iter().enumerate(){
            let mut owner=Owner(i);
            if k>=first{
                let name=&fresh[k-first];
                let formal=self.find(name).unwrap_or_else(||self.open(name,account.site));
                if formal!=owner{renamed.push((owner,formal));}
                owner=formal;
            }
            let row=self.at_mut(owner);
            let again=std::mem::replace(&mut row.touched,true);
            for &s in shards{
                match (row.spread.has(s),account.spread.has(s)){
                    (false,true)=>row.spread.raise(s),
                    (true,false)=>row.spread.lower(s),
                    _=>{}
                }
            }
            if shards.contains(&map.at(account.site)){row.site=account.site;}
            row.swept|=account.swept;
            row.kept|=account.kept;
            // 只有一只外壳动过，就沿用它的修订数，它据此记下的核验结果仍然有效。几只都动过的，须与哪一只都不同。
            row.version=row.version.max(account.version)+u64::from(again);
            if !again{self.touched.push(owner.0);}
            changed(self.name(owner));
        }
        renamed
    }
}
