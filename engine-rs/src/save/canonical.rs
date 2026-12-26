//! 规范编码。把可序列化的状态按列写成确定的字节：同一状态只有一种写法，写出的字节与写入时机、散列表顺序无关。
//! 列由字段路径决定，字段增减不必改这里。整数用变长编码，每列在原值与逐项差分两种写法里取短的。
use super::{Blocks,lot_codec::{self,Dictionary,Interner}};
use serde::{de::{self,IntoDeserializer},ser,Deserialize,Serialize};
use serde_json::Value;
use std::fmt::{self,Display};
use std::{cell::RefCell,rc::Rc};

// 每个值先记一个种类，连续相同的合成一段。
const ABSENT:u8=0; // 该行没有这个字段
const NULL:u8=1;
const FALSE:u8=2;
const TRUE:u8=3;
const INT:u8=4;
const DIGITS:u8=5; // 内容是规范十进制整数的字符串
const TEXT:u8=6;
const NUMBER:u8=7; // JSON 里的非整数，按原文保存
const SEQ:u8=8;
const MAP:u8=9;
const STRUCT:u8=10;
const TUPLE:u8=11;
const VARIANT:u8=12;
// serde_json 任意精度数字对外的结构名与字段名。
const RAW_NUMBER:&str="$serde_json::private::Number";
// 整包共享额度，包括列的逻辑行、容器槽位和展开后的字典文字。
// 实测白石县 752 人/15 片开局约 30.2 万值、22.2 MiB 计费量；这里分别留约 26/11 倍。
// 容器计费包含倍增扩容余量；140 天存读及分片等价仍由完整 CI 验证。
const DEPTH:usize=64;
const VALUES:u64=8_000_000;
const ALLOCATION:usize=256*1024*1024;

pub(super) struct Budget{values:u64,allocation:usize}
impl Default for Budget{fn default()->Self{Self{values:VALUES,allocation:ALLOCATION}}}
impl Budget{
    pub(super) fn values(&mut self,n:u64)->Option<()>{self.values=self.values.checked_sub(n)?;Some(())}
    pub(super) fn bytes(&mut self,n:usize)->Option<()>{self.allocation=self.allocation.checked_sub(n)?;Some(())}
    fn slots<T>(&mut self,n:usize)->Option<()>{self.bytes(n.checked_mul(std::mem::size_of::<T>())?)}
    fn collection<T>(&mut self,n:usize)->Option<()>{self.slots::<T>(n.checked_mul(2)?)}
}

#[derive(Debug)]
pub(crate) struct Error(String);
impl Display for Error{fn fmt(&self,f:&mut fmt::Formatter<'_>)->fmt::Result{f.write_str(&self.0)}}
impl std::error::Error for Error{}
impl ser::Error for Error{fn custom<T:Display>(e:T)->Self{Self(e.to_string())}}
impl de::Error for Error{fn custom<T:Display>(e:T)->Self{Self(e.to_string())}}
fn broken(what:&str)->Error{Error(format!("malformed block: {what}"))}

pub(super) fn varint(out:&mut Vec<u8>,mut n:u128){
    while n>=0x80{out.push(n as u8|0x80);n>>=7;}
    out.push(n as u8);
}
#[derive(Clone)]
pub(super) struct Cursor<'a>(pub &'a [u8]);
impl<'a> Cursor<'a>{
    pub(super) fn take(&mut self,n:usize)->Option<&'a [u8]>{
        let (head,rest)=self.0.split_at_checked(n)?;
        self.0=rest;
        Some(head)
    }
    fn varint(&mut self)->Option<u128>{
        let mut n=0u128;
        for shift in (0..128).step_by(7){
            let &[b]=self.take(1)? else{return None};
            let part=u128::from(b&0x7f);
            if part<<shift>>shift!=part{return None;}
            n|=part<<shift;
            if b<0x80{return Some(n);}
        }
        None
    }
    pub(super) fn size(&mut self)->Option<usize>{usize::try_from(self.varint()?).ok()}
}
fn zigzag(n:i128)->u128{(n<<1^n>>127) as u128}
fn unzigzag(n:u128)->i128{(n>>1) as i128^-((n&1) as i128)}

// 一列整数。两种写法同时攒着，收尾取短的，相等取原值。
#[derive(Default)]
struct Lane{plain:Vec<u8>,delta:Vec<u8>,last:i128}
impl Lane{
    fn push(&mut self,n:i128){
        varint(&mut self.plain,zigzag(n));
        varint(&mut self.delta,zigzag(n.wrapping_sub(self.last)));
        self.last=n;
    }
    fn write(&self,out:&mut Vec<u8>){
        let delta=self.delta.len()<self.plain.len();
        let bytes=if delta{&self.delta}else{&self.plain};
        out.push(delta.into());
        varint(out,bytes.len() as u128);
        out.extend_from_slice(bytes);
    }
}

#[derive(Default)]
struct Column{
    kinds:Vec<(u8,u64)>,
    count:u64,
    structs:u64,
    tuples:u64,
    ints:Lane,
    lens:Lane,
    texts:Vec<u32>,
    items:Option<Box<Column>>,
    keys:Option<Box<Column>>,
    values:Option<Box<Column>>,
    fields:Vec<(&'static str,Column)>,
    slots:Vec<Column>,
    variants:Vec<(&'static str,Column)>,
}
impl Column{
    fn push(&mut self,kind:u8,n:u64){
        if n==0{return;}
        self.count+=n;
        match self.kinds.last_mut(){
            Some((last,m)) if *last==kind=>*m+=n,
            _=>self.kinds.push((kind,n)),
        }
    }
    fn has(&self,kinds:&[u8])->bool{self.kinds.iter().any(|(k,_)|kinds.contains(k))}
    // 该行没写的列补一个空位，各列始终等长。
    fn pad(&mut self,rows:u64){let n=rows-self.count;self.push(ABSENT,n);}

    fn write(&self,out:&mut Vec<u8>,dict:&Dictionary){
        varint(out,self.kinds.len() as u128);
        for &(kind,n) in &self.kinds{out.push(kind);varint(out,n.into());}
        if self.has(&[INT,DIGITS]){self.ints.write(out);}
        if self.has(&[TEXT,NUMBER,VARIANT]){
            let mut lane=Lane::default();
            for &id in &self.texts{lane.push(dict.rank(id).into());}
            lane.write(out);
        }
        if self.has(&[SEQ,MAP]){self.lens.write(out);}
        for column in [&self.items,&self.keys,&self.values].into_iter().flatten(){column.write(out,dict);}
        if self.has(&[STRUCT]){Self::named(&self.fields,out,dict);}
        if self.has(&[TUPLE]){
            varint(out,self.slots.len() as u128);
            for column in &self.slots{column.write(out,dict);}
        }
        if self.has(&[VARIANT]){Self::named(&self.variants,out,dict);}
    }
    fn named(rows:&[(&'static str,Column)],out:&mut Vec<u8>,dict:&Dictionary){
        let mut rows:Vec<_>=rows.iter().collect();
        rows.sort_unstable_by_key(|r|r.0);
        varint(out,rows.len() as u128);
        for (name,column) in rows{varint(out,dict.find(name).into());column.write(out,dict);}
    }
    // 某个名字的列。同一结构的字段每行次序相同，从上次的下一格猜起。
    fn named_mut<'a>(rows:&'a mut Vec<(&'static str,Column)>,at:&mut usize,name:&'static str,dict:&mut Interner)->&'a mut Column{
        if rows.get(*at).is_none_or(|r|r.0!=name){
            *at=rows.iter().position(|r|r.0==name).unwrap_or_else(||{
                dict.id(name);
                rows.push((name,Column::default()));
                rows.len()-1
            });
        }
        *at+=1;
        &mut rows[*at-1].1
    }
}

const DICT:&str="dict";

#[derive(Default)]
pub(crate) struct Encoder{dict:Interner,columns:Vec<(String,Column)>}
impl Encoder{
    pub(crate) fn block(&mut self,name:impl Into<String>,value:&impl Serialize)->Result<(),Error>{
        let mut column=Column::default();
        value.serialize(Writer{column:&mut column,dict:&mut self.dict})?;
        self.columns.push((name.into(),column));
        Ok(())
    }
    pub(crate) fn seal(self)->Blocks{
        let dict=self.dict.seal();
        let mut blocks:Blocks=self.columns.into_iter().map(|(name,column)|{
            let mut out=Vec::new();
            column.write(&mut out,&dict);
            (name,out)
        }).collect();
        blocks.insert(DICT.into(),dict.bytes());
        blocks
    }
}

struct Writer<'a>{column:&'a mut Column,dict:&'a mut Interner}
impl<'a> Writer<'a>{
    fn put(self,kind:u8)->Result<(),Error>{self.column.push(kind,1);Ok(())}
    fn int(self,n:i128)->Result<(),Error>{self.column.ints.push(n);self.put(INT)}
    fn text(self,kind:u8,s:&str)->Result<(),Error>{self.column.texts.push(self.dict.id(s));self.put(kind)}
    fn variant(self,name:&'static str)->Writer<'a>{
        self.column.texts.push(self.dict.id(name));
        self.column.push(VARIANT,1);
        let column=Column::named_mut(&mut self.column.variants,&mut 0,name,self.dict);
        Writer{column,dict:self.dict}
    }
    fn list(self)->List<'a>{self.column.push(SEQ,1);List{column:self.column,dict:self.dict,n:0}}
    fn tuple(self)->Slots<'a>{
        self.column.push(TUPLE,1);
        self.column.tuples+=1;
        Slots{column:self.column,dict:self.dict,at:0}
    }
    fn record(self)->Record<'a>{
        self.column.push(STRUCT,1);
        self.column.structs+=1;
        Record::Fields{column:self.column,dict:self.dict,at:0}
    }
}
fn digits(s:&str)->Option<i128>{
    let b=s.as_bytes();
    if b.len()>39||!b.first().is_some_and(|c|c.is_ascii_digit()||*c==b'-'){return None;}
    s.parse::<i128>().ok().filter(|n|n.to_string()==s)
}

macro_rules! integers{($($name:ident:$t:ty),*)=>{$(fn $name(self,n:$t)->Result<(),Error>{self.int(n.into())})*}}
impl<'a> ser::Serializer for Writer<'a>{
    type Ok=();
    type Error=Error;
    type SerializeSeq=List<'a>;
    type SerializeTuple=Slots<'a>;
    type SerializeTupleStruct=Slots<'a>;
    type SerializeTupleVariant=Slots<'a>;
    type SerializeMap=List<'a>;
    type SerializeStruct=Record<'a>;
    type SerializeStructVariant=Record<'a>;
    integers!{serialize_i8:i8,serialize_i16:i16,serialize_i32:i32,serialize_i64:i64,serialize_i128:i128,
        serialize_u8:u8,serialize_u16:u16,serialize_u32:u32,serialize_u64:u64}
    fn serialize_u128(self,n:u128)->Result<(),Error>{self.int(i128::try_from(n).map_err(ser::Error::custom)?)}
    fn serialize_bool(self,v:bool)->Result<(),Error>{self.put(if v{TRUE}else{FALSE})}
    // 权威状态不含浮点。出现即是写错了类型。
    fn serialize_f32(self,_:f32)->Result<(),Error>{Err(broken("float"))}
    fn serialize_f64(self,_:f64)->Result<(),Error>{Err(broken("float"))}
    fn serialize_char(self,c:char)->Result<(),Error>{self.serialize_str(c.encode_utf8(&mut [0;4]))}
    fn serialize_str(self,s:&str)->Result<(),Error>{
        if let Some(n)=digits(s){self.column.ints.push(n);return self.put(DIGITS);}
        self.text(TEXT,s)
    }
    fn serialize_bytes(self,_:&[u8])->Result<(),Error>{Err(broken("raw bytes"))}
    fn serialize_none(self)->Result<(),Error>{self.put(NULL)}
    fn serialize_some<T:?Sized+Serialize>(self,v:&T)->Result<(),Error>{v.serialize(self)}
    fn serialize_unit(self)->Result<(),Error>{self.put(NULL)}
    fn serialize_unit_struct(self,_:&'static str)->Result<(),Error>{self.put(NULL)}
    fn serialize_unit_variant(self,_:&'static str,_:u32,name:&'static str)->Result<(),Error>{self.text(TEXT,name)}
    fn serialize_newtype_struct<T:?Sized+Serialize>(self,_:&'static str,v:&T)->Result<(),Error>{v.serialize(self)}
    fn serialize_newtype_variant<T:?Sized+Serialize>(self,_:&'static str,_:u32,name:&'static str,v:&T)->Result<(),Error>{v.serialize(self.variant(name))}
    fn serialize_seq(self,_:Option<usize>)->Result<List<'a>,Error>{Ok(self.list())}
    fn serialize_tuple(self,_:usize)->Result<Slots<'a>,Error>{Ok(self.tuple())}
    fn serialize_tuple_struct(self,_:&'static str,_:usize)->Result<Slots<'a>,Error>{Ok(self.tuple())}
    fn serialize_tuple_variant(self,_:&'static str,_:u32,name:&'static str,_:usize)->Result<Slots<'a>,Error>{Ok(self.variant(name).tuple())}
    fn serialize_map(self,_:Option<usize>)->Result<List<'a>,Error>{
        self.column.push(MAP,1);
        Ok(List{column:self.column,dict:self.dict,n:0})
    }
    fn serialize_struct(self,name:&'static str,_:usize)->Result<Record<'a>,Error>{
        Ok(if name==RAW_NUMBER{Record::Number(self.column,self.dict)}else{self.record()})
    }
    fn serialize_struct_variant(self,_:&'static str,_:u32,name:&'static str,_:usize)->Result<Record<'a>,Error>{Ok(self.variant(name).record())}
}

// 数组与映射的长度在写完时才登记。
struct List<'a>{column:&'a mut Column,dict:&'a mut Interner,n:i128}
impl ser::SerializeSeq for List<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_element<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{
        self.n+=1;
        v.serialize(Writer{column:self.column.items.get_or_insert_default(),dict:self.dict})
    }
    fn end(self)->Result<(),Error>{self.column.items.get_or_insert_default();self.column.lens.push(self.n);Ok(())}
}
impl ser::SerializeMap for List<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_key<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{
        self.n+=1;
        v.serialize(Writer{column:self.column.keys.get_or_insert_default(),dict:self.dict})
    }
    fn serialize_value<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{
        v.serialize(Writer{column:self.column.values.get_or_insert_default(),dict:self.dict})
    }
    fn end(self)->Result<(),Error>{
        self.column.keys.get_or_insert_default();
        self.column.values.get_or_insert_default();
        self.column.lens.push(self.n);
        Ok(())
    }
}

struct Slots<'a>{column:&'a mut Column,dict:&'a mut Interner,at:usize}
impl Slots<'_>{
    fn put<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{
        let rows=self.column.tuples;
        if self.at==self.column.slots.len(){self.column.slots.push(Column::default());}
        let column=&mut self.column.slots[self.at];
        self.at+=1;
        column.pad(rows-1);
        v.serialize(Writer{column,dict:self.dict})
    }
    fn close(self)->Result<(),Error>{
        let rows=self.column.tuples;
        for column in &mut self.column.slots[self.at..]{column.pad(rows);}
        Ok(())
    }
}
impl ser::SerializeTuple for Slots<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_element<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{self.put(v)}
    fn end(self)->Result<(),Error>{self.close()}
}
impl ser::SerializeTupleStruct for Slots<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_field<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{self.put(v)}
    fn end(self)->Result<(),Error>{self.close()}
}
impl ser::SerializeTupleVariant for Slots<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_field<T:?Sized+Serialize>(&mut self,v:&T)->Result<(),Error>{self.put(v)}
    fn end(self)->Result<(),Error>{self.close()}
}

enum Record<'a>{Fields{column:&'a mut Column,dict:&'a mut Interner,at:usize},Number(&'a mut Column,&'a mut Interner)}
impl Record<'_>{
    fn put<T:?Sized+Serialize>(&mut self,name:&'static str,v:&T)->Result<(),Error>{
        match self{
            Self::Fields{column,dict,at}=>{
                let rows=column.structs;
                let column=Column::named_mut(&mut column.fields,at,name,dict);
                column.pad(rows-1);
                v.serialize(Writer{column,dict})
            }
            // 整数归入整数列，其余保留原文。
            Self::Number(column,dict)=>{
                let Ok(Value::String(text))=serde_json::to_value(v) else{return Err(broken("number"))};
                match digits(&text){
                    Some(n)=>{column.ints.push(n);column.push(INT,1);}
                    None=>{column.texts.push(dict.id(&text));column.push(NUMBER,1);}
                }
                Ok(())
            }
        }
    }
    fn close(self)->Result<(),Error>{
        if let Self::Fields{column,..}=self{
            let rows=column.structs;
            for (_,field) in &mut column.fields{field.pad(rows);}
        }
        Ok(())
    }
}
impl ser::SerializeStruct for Record<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_field<T:?Sized+Serialize>(&mut self,name:&'static str,v:&T)->Result<(),Error>{self.put(name,v)}
    fn end(self)->Result<(),Error>{self.close()}
}
impl ser::SerializeStructVariant for Record<'_>{
    type Ok=();
    type Error=Error;
    fn serialize_field<T:?Sized+Serialize>(&mut self,name:&'static str,v:&T)->Result<(),Error>{self.put(name,v)}
    fn end(self)->Result<(),Error>{self.close()}
}

// 读端与写端同形。每列各有游标，按行取用。
#[derive(Clone)]
struct Ints<'de>{bytes:Cursor<'de>,delta:bool,last:i128}
impl<'de> Ints<'de>{
    fn open(at:&mut Cursor<'de>)->Option<Self>{
        let delta=match at.take(1)?{[0]=>false,[1]=>true,_=>return None};
        let n=at.size()?;
        Some(Self{bytes:Cursor(at.take(n)?),delta,last:0})
    }
    fn next(&mut self)->Result<i128,Error>{
        let n=unzigzag(self.bytes.varint().ok_or_else(||broken("integer"))?);
        self.last=if self.delta{self.last.wrapping_add(n)}else{n};
        Ok(self.last)
    }
}
type Named<'de>=Vec<(&'de str,Rows<'de>)>;
struct Rows<'de>{
    budget:Rc<RefCell<Budget>>,
    remaining:u64,
    kinds:std::vec::IntoIter<(u8,u64)>,
    run:(u8,u64),
    dict:&'de [String],
    ints:Option<Ints<'de>>,
    texts:Option<Ints<'de>>,
    lens:Option<Ints<'de>>,
    items:Option<Box<Rows<'de>>>,
    keys:Option<Box<Rows<'de>>>,
    values:Option<Box<Rows<'de>>>,
    fields:Named<'de>,
    slots:Vec<Rows<'de>>,
    variants:Named<'de>,
}
impl<'de> Rows<'de>{
    fn open(at:&mut Cursor<'de>,dict:&'de [String],depth:usize,budget:&Rc<RefCell<Budget>>)->Option<Self>{
        if depth==0{return None;}
        budget.borrow_mut().slots::<Self>(1)?;
        let mut kinds=Vec::new();
        let runs=at.size()?;
        budget.borrow_mut().collection::<(u8,u64)>(runs)?;
        let mut remaining=0u64;
        for _ in 0..runs{
            let &[kind]=at.take(1)? else{return None};
            let n=u64::try_from(at.varint()?).ok()?;
            if kind>VARIANT||n==0{return None;}
            budget.borrow_mut().values(n)?;
            remaining=remaining.checked_add(n)?;
            kinds.push((kind,n));
        }
        let has=|wanted:&[u8]|kinds.iter().any(|(k,_)|wanted.contains(k));
        let ints=if has(&[INT,DIGITS]){Some(Ints::open(at)?)}else{None};
        let texts=if has(&[TEXT,NUMBER,VARIANT]){Some(Ints::open(at)?)}else{None};
        let lens=if has(&[SEQ,MAP]){Some(Ints::open(at)?)}else{None};
        let inner=|kind:u8,at:&mut Cursor<'de>|Some(if has(&[kind]){Some(Box::new(Self::open(at,dict,depth-1,budget)?))}else{None});
        let items=inner(SEQ,at)?;
        let keys=inner(MAP,at)?;
        let values=inner(MAP,at)?;
        let fields=if has(&[STRUCT]){Self::named(at,dict,depth,budget)?}else{vec![]};
        let mut slots=vec![];
        let count=if has(&[TUPLE]){at.size()?}else{0};
        budget.borrow_mut().collection::<Self>(count)?;
        for _ in 0..count{slots.push(Self::open(at,dict,depth-1,budget)?);}
        let variants=if has(&[VARIANT]){Self::named(at,dict,depth,budget)?}else{vec![]};
        Some(Self{budget:budget.clone(),remaining,kinds:kinds.into_iter(),run:(ABSENT,0),dict,ints,texts,lens,items,keys,values,fields,slots,variants})
    }
    fn named(at:&mut Cursor<'de>,dict:&'de [String],depth:usize,budget:&Rc<RefCell<Budget>>)->Option<Named<'de>>{
        let mut rows=Named::new();
        let count=at.size()?;
        budget.borrow_mut().collection::<(&str,Self)>(count)?;
        for _ in 0..count{
            let name=dict.get(at.size()?)?.as_str();
            rows.push((name,Self::open(at,dict,depth-1,budget)?));
        }
        Some(rows)
    }
    fn peek(&mut self)->Result<u8,Error>{
        if self.run.1==0{self.run=self.kinds.next().ok_or_else(||broken("missing value"))?;}
        Ok(self.run.0)
    }
    fn pop(&mut self)->Result<u8,Error>{
        let kind=self.peek()?;
        self.run.1-=1;
        self.remaining-=1;
        Ok(kind)
    }
    fn skip_absent(&mut self)->Result<bool,Error>{
        let absent=self.peek()?==ABSENT;
        if absent{self.run.1-=1;self.remaining-=1;}
        Ok(absent)
    }
}

fn lane(lane:&mut Option<Ints<'_>>)->Result<i128,Error>{lane.as_mut().ok_or_else(||broken("missing lane"))?.next()}
impl<'de> Rows<'de>{
    fn text(&mut self)->Result<&'de str,Error>{
        let n=lane(&mut self.texts)?;
        let text=usize::try_from(n).ok().and_then(|n|self.dict.get(n)).map(String::as_str).ok_or_else(||broken("text number"))?;
        self.budget.borrow_mut().bytes(text.len()).ok_or_else(||broken("text budget"))?;
        Ok(text)
    }
    fn length(&mut self)->Result<usize,Error>{usize::try_from(lane(&mut self.lens)?).map_err(|_|broken("length"))}
    fn finish(&mut self)->bool{self.run.1==0&&self.kinds.len()==0}
}

pub(crate) struct Decoder<'de>{blocks:&'de Blocks,dict:&'de [String],budget:Rc<RefCell<Budget>>}
impl<'de> Decoder<'de>{
    pub(crate) fn dictionary(blocks:&Blocks)->Option<Vec<String>>{lot_codec::open(blocks.get(DICT)?)}
    pub(crate) fn new(blocks:&'de Blocks,dict:&'de [String])->Self{
        let mut budget=Budget::default();
        // dictionary() 已在同样的整包上限内读出；把已花费的额度带入所有块。
        if dict.iter().try_for_each(|s|{budget.values(1)?;budget.collection::<String>(1)?;budget.bytes(s.len().checked_mul(2)?)}).is_none(){
            budget=Budget{values:0,allocation:0};
        }
        Self{blocks,dict,budget:Rc::new(RefCell::new(budget))}
    }
    pub(crate) fn block<T:Deserialize<'de>>(&self,name:&str)->Result<T,Error>{
        self.block_with_limits(name,&[])
    }
    // 在 serde 构造任何元素前，核实规范结构内有业务上限的序列列。
    pub(crate) fn block_with_limits<T:Deserialize<'de>>(&self,name:&str,limits:&[(&str,usize)])->Result<T,Error>{
        let bytes=self.blocks.get(name).ok_or_else(||broken(name))?;
        let mut at=Cursor(bytes);
        let mut rows=Rows::open(&mut at,self.dict,DEPTH,&self.budget).ok_or_else(||broken(name))?;
        for &(field,max) in limits{
            if rows.remaining!=1||rows.peek()?!=STRUCT{return Err(broken("bounded record"));}
            let column=&mut rows.fields.iter_mut().find(|r|r.0==field).ok_or_else(||broken(field))?.1;
            if column.remaining!=1||column.peek()?!=SEQ{return Err(broken("bounded sequence"));}
            let n=column.lens.as_ref().ok_or_else(||broken("length"))?.clone().next()?;
            if usize::try_from(n).ok().is_none_or(|n|n>max){return Err(broken("sequence domain limit"));}
        }
        let value=T::deserialize(&mut rows)?;
        if !at.0.is_empty()||!rows.finish(){return Err(broken(name));}
        Ok(value)
    }
}

macro_rules! forward{($($name:ident)*)=>{$(fn $name<V:de::Visitor<'de>>(self,v:V)->Result<V::Value,Error>{self.deserialize_any(v)})*}}
impl<'de> de::Deserializer<'de> for &mut Rows<'de>{
    type Error=Error;
    forward!{deserialize_bool deserialize_i8 deserialize_i16 deserialize_i32 deserialize_i64 deserialize_i128
        deserialize_u8 deserialize_u16 deserialize_u32 deserialize_u64 deserialize_u128 deserialize_f32 deserialize_f64
        deserialize_char deserialize_str deserialize_string deserialize_bytes deserialize_byte_buf deserialize_unit
        deserialize_seq deserialize_map deserialize_identifier deserialize_ignored_any}
    fn deserialize_any<V:de::Visitor<'de>>(self,v:V)->Result<V::Value,Error>{
        match self.pop()?{
            NULL=>v.visit_unit(),
            FALSE=>v.visit_bool(false),
            TRUE=>v.visit_bool(true),
            INT=>{
                let n=lane(&mut self.ints)?;
                if let Ok(n)=i64::try_from(n){v.visit_i64(n)}
                else if let Ok(n)=u64::try_from(n){v.visit_u64(n)}
                else{v.visit_i128(n)}
            }
            DIGITS=>{
                self.budget.borrow_mut().bytes(40).ok_or_else(||broken("digits budget"))?;
                v.visit_string(lane(&mut self.ints)?.to_string())
            },
            TEXT=>v.visit_borrowed_str(self.text()?),
            NUMBER=>v.visit_map(de::value::MapDeserializer::new(std::iter::once((RAW_NUMBER,self.text()?)))),
            SEQ=>{
                let mut left=self.length()?;
                let items=self.items.as_mut().ok_or_else(||broken("items"))?;
                if left as u64>items.remaining{return Err(broken("sequence length"));}
                self.budget.borrow_mut().collection::<Value>(left).ok_or_else(||broken("sequence budget"))?;
                let out=v.visit_seq(Items{rows:items,left:&mut left})?;
                if left>0{return Err(broken("unread items"));}
                Ok(out)
            }
            MAP=>{
                let mut left=self.length()?;
                let (Some(keys),Some(values))=(&mut self.keys,&mut self.values) else{return Err(broken("entries"))};
                if left as u64>keys.remaining||left as u64>values.remaining{return Err(broken("map length"));}
                self.budget.borrow_mut().collection::<(Value,Value)>(left).ok_or_else(||broken("map budget"))?;
                let out=v.visit_map(Entries{keys,values,left:&mut left})?;
                if left>0{return Err(broken("unread entries"));}
                Ok(out)
            }
            STRUCT=>{
                self.budget.borrow_mut().slots::<(Value,Value)>(self.fields.len()).ok_or_else(||broken("record budget"))?;
                let mut at=0;
                let out=v.visit_map(Fields{rows:&mut self.fields,at:&mut at})?;
                if at<self.fields.len(){return Err(broken("unread fields"));}
                Ok(out)
            }
            TUPLE=>{
                self.budget.borrow_mut().slots::<Value>(self.slots.len()).ok_or_else(||broken("tuple budget"))?;
                let mut at=0;
                let out=v.visit_seq(Places{rows:&mut self.slots,at:&mut at})?;
                // 定长读者取满即停。同列里别的行可以更长，本行余下的位置必须是空位。
                for column in &mut self.slots[at..]{if column.pop()?!=ABSENT{return Err(broken("unread places"));}}
                Ok(out)
            }
            VARIANT=>{
                let name=self.text()?;
                v.visit_enum(Choice{name,rows:self.variant(name)?})
            }
            _=>Err(broken("absent value")),
        }
    }
    fn deserialize_option<V:de::Visitor<'de>>(self,v:V)->Result<V::Value,Error>{
        if self.peek()?==NULL{self.pop()?;return v.visit_none();}
        v.visit_some(self)
    }
    fn deserialize_enum<V:de::Visitor<'de>>(self,_:&'static str,_:&'static [&'static str],v:V)->Result<V::Value,Error>{
        if self.peek()?!=TEXT{return self.deserialize_any(v);}
        self.pop()?;
        v.visit_enum(self.text()?.into_deserializer())
    }
    fn deserialize_newtype_struct<V:de::Visitor<'de>>(self,_:&'static str,v:V)->Result<V::Value,Error>{v.visit_newtype_struct(self)}
    fn deserialize_unit_struct<V:de::Visitor<'de>>(self,_:&'static str,v:V)->Result<V::Value,Error>{self.deserialize_any(v)}
    fn deserialize_tuple<V:de::Visitor<'de>>(self,_:usize,v:V)->Result<V::Value,Error>{self.deserialize_any(v)}
    fn deserialize_tuple_struct<V:de::Visitor<'de>>(self,_:&'static str,_:usize,v:V)->Result<V::Value,Error>{self.deserialize_any(v)}
    fn deserialize_struct<V:de::Visitor<'de>>(self,_:&'static str,_:&'static [&'static str],v:V)->Result<V::Value,Error>{self.deserialize_any(v)}
}
impl<'de> Rows<'de>{
    fn variant(&mut self,name:&str)->Result<&mut Rows<'de>,Error>{
        self.variants.iter_mut().find(|r|r.0==name).map(|r|&mut r.1).ok_or_else(||broken("variant"))
    }
}

struct Items<'a,'de>{rows:&'a mut Rows<'de>,left:&'a mut usize}
impl<'de> de::SeqAccess<'de> for Items<'_,'de>{
    type Error=Error;
    fn next_element_seed<T:de::DeserializeSeed<'de>>(&mut self,seed:T)->Result<Option<T::Value>,Error>{
        if *self.left==0{return Ok(None);}
        *self.left-=1;
        seed.deserialize(&mut *self.rows).map(Some)
    }
}
struct Entries<'a,'de>{keys:&'a mut Rows<'de>,values:&'a mut Rows<'de>,left:&'a mut usize}
impl<'de> de::MapAccess<'de> for Entries<'_,'de>{
    type Error=Error;
    fn next_key_seed<T:de::DeserializeSeed<'de>>(&mut self,seed:T)->Result<Option<T::Value>,Error>{
        if *self.left==0{return Ok(None);}
        *self.left-=1;
        seed.deserialize(&mut *self.keys).map(Some)
    }
    fn next_value_seed<T:de::DeserializeSeed<'de>>(&mut self,seed:T)->Result<T::Value,Error>{seed.deserialize(&mut *self.values)}
}
struct Fields<'a,'de>{rows:&'a mut Named<'de>,at:&'a mut usize}
impl<'de> de::MapAccess<'de> for Fields<'_,'de>{
    type Error=Error;
    fn next_key_seed<T:de::DeserializeSeed<'de>>(&mut self,seed:T)->Result<Option<T::Value>,Error>{
        while let Some((name,column))=self.rows.get_mut(*self.at){
            if !column.skip_absent()?{
                column.budget.borrow_mut().bytes(name.len()).ok_or_else(||broken("field name budget"))?;
                return seed.deserialize(de::value::BorrowedStrDeserializer::new(name)).map(Some);
            }
            *self.at+=1;
        }
        Ok(None)
    }
    fn next_value_seed<T:de::DeserializeSeed<'de>>(&mut self,seed:T)->Result<T::Value,Error>{
        let column=&mut self.rows[*self.at].1;
        *self.at+=1;
        seed.deserialize(column)
    }
}
struct Places<'a,'de>{rows:&'a mut Vec<Rows<'de>>,at:&'a mut usize}
impl<'de> de::SeqAccess<'de> for Places<'_,'de>{
    type Error=Error;
    fn next_element_seed<T:de::DeserializeSeed<'de>>(&mut self,seed:T)->Result<Option<T::Value>,Error>{
        let Some(column)=self.rows.get_mut(*self.at) else{return Ok(None)};
        // 本行到此为止，空位由调用者收走。
        if column.peek()?==ABSENT{return Ok(None);}
        *self.at+=1;
        seed.deserialize(column).map(Some)
    }
}
struct Choice<'a,'de>{name:&'de str,rows:&'a mut Rows<'de>}
impl<'a,'de> de::EnumAccess<'de> for Choice<'a,'de>{
    type Error=Error;
    type Variant=&'a mut Rows<'de>;
    fn variant_seed<T:de::DeserializeSeed<'de>>(self,seed:T)->Result<(T::Value,Self::Variant),Error>{
        Ok((seed.deserialize(de::value::BorrowedStrDeserializer::<Error>::new(self.name))?,self.rows))
    }
}
impl<'de> de::VariantAccess<'de> for &mut Rows<'de>{
    type Error=Error;
    fn unit_variant(self)->Result<(),Error>{Err(broken("unit variant"))}
    fn newtype_variant_seed<T:de::DeserializeSeed<'de>>(self,seed:T)->Result<T::Value,Error>{seed.deserialize(self)}
    fn tuple_variant<V:de::Visitor<'de>>(self,_:usize,v:V)->Result<V::Value,Error>{de::Deserializer::deserialize_any(self,v)}
    fn struct_variant<V:de::Visitor<'de>>(self,_:&'static [&'static str],v:V)->Result<V::Value,Error>{de::Deserializer::deserialize_any(self,v)}
}

#[cfg(test)]
mod tests{
    use super::*;
    use std::sync::atomic::{AtomicUsize,Ordering};
    static CONSTRUCTED:AtomicUsize=AtomicUsize::new(0);
    struct Counted;
    impl<'de> Deserialize<'de> for Counted{
        fn deserialize<D:de::Deserializer<'de>>(d:D)->Result<Self,D::Error>{
            CONSTRUCTED.fetch_add(1,Ordering::SeqCst);
            <()>::deserialize(d)?;
            Ok(Self)
        }
    }
    #[derive(Deserialize)]
    struct Core{#[allow(dead_code)] inputs:Vec<Counted>}
    // 直接写列声明；不为生成测试文件而构造大集合。
    fn run(n:u64)->Blocks{
        let mut input=Column::default();
        input.push(SEQ,1);
        input.lens.push(n.into());
        let mut items=Column::default();items.push(NULL,n);
        input.items=Some(Box::new(items));
        let mut core=Column::default();core.push(STRUCT,1);core.fields.push(("inputs",input));
        let mut encoder=Encoder::default();encoder.dict.id("inputs");encoder.columns.push(("core".into(),core));
        encoder.seal()
    }
    #[test]
    fn bounded_decode_rejects_runs_before_constructing_elements(){
        CONSTRUCTED.store(0,Ordering::SeqCst);
        let blocks=run(32);
        assert!(blocks["core"].len()<32);
        let dict=Decoder::dictionary(&blocks).unwrap();
        let from=Decoder::new(&blocks,&dict);
        *from.budget.borrow_mut()=Budget{values:16,allocation:4096};
        assert!(from.block::<Core>("core").is_err());
        assert_eq!(CONSTRUCTED.load(Ordering::SeqCst),0);
        let from=Decoder::new(&blocks,&dict);
        assert!(from.block_with_limits::<Core>("core",&[("inputs",8)]).is_err());
        assert_eq!(CONSTRUCTED.load(Ordering::SeqCst),0);
        let from=Decoder::new(&blocks,&dict);
        // 列元数据能放下，但展开的 Value 槽位不够。
        let mut at=Cursor(&blocks["core"]);
        let mut rows=Rows::open(&mut at,&dict,DEPTH,&from.budget).unwrap();
        from.budget.borrow_mut().allocation=std::mem::size_of::<(Value,Value)>()+"inputs".len()+1;
        assert!(Core::deserialize(&mut rows).is_err());
        assert_eq!(CONSTRUCTED.load(Ordering::SeqCst),0);
        let from=Decoder::new(&blocks,&dict);
        assert_eq!(from.block::<Core>("core").unwrap().inputs.len(),32);
        assert_eq!(CONSTRUCTED.load(Ordering::SeqCst),32);
    }
    #[test]
    fn bounded_decode_budget_is_shared_across_chunks(){
        let mut blocks=run(12);
        blocks.insert("second".into(),blocks["core"].clone());
        let dict=Decoder::dictionary(&blocks).unwrap();
        let from=Decoder::new(&blocks,&dict);
        *from.budget.borrow_mut()=Budget{values:20,allocation:16384};
        from.block::<serde::de::IgnoredAny>("core").unwrap();
        assert!(from.block::<serde::de::IgnoredAny>("second").is_err());
        // 第二块单独读本来合法，拒读来自共享额度。
        let fresh=Decoder::new(&blocks,&dict);
        fresh.block::<serde::de::IgnoredAny>("second").unwrap();
        let used=ALLOCATION-fresh.budget.borrow().allocation;
        let from=Decoder::new(&blocks,&dict);
        *from.budget.borrow_mut()=Budget{values:1000,allocation:used+1};
        from.block::<serde::de::IgnoredAny>("core").unwrap();
        assert!(from.block::<serde::de::IgnoredAny>("second").is_err());
    }
    #[test]
    fn bounded_decode_lengths_cannot_exceed_child_rows(){
        let mut at=Cursor(&[1,SEQ,1,0,1,20,1,NULL,1]);
        let budget=Rc::new(RefCell::new(Budget::default()));
        let mut row=Rows::open(&mut at,&[],DEPTH,&budget).unwrap();
        assert!(Vec::<Value>::deserialize(&mut row).is_err());
    }
    #[test]
    fn bounded_decode_dictionary_checks_expanded_prefixes(){
        let mut bytes=vec![3,0,60];bytes.extend([b'a';60]);
        bytes.extend([60,1,b'b',61,1,b'c']);
        assert_eq!(lot_codec::open(&bytes).unwrap().len(),3);
        assert!(lot_codec::open_bounded(&bytes,&mut Budget{values:10,allocation:500}).is_none());
    }
    #[test]
    fn bounded_decode_struct_field_names_spend_text_budget(){
        #[derive(Serialize)] struct Record{repeated_dictionary_field_name:()}
        let mut out=Encoder::default();
        out.block("record",&Record{repeated_dictionary_field_name:()}).unwrap();
        let blocks=out.seal();
        let dict=Decoder::dictionary(&blocks).unwrap();
        let from=Decoder::new(&blocks,&dict);
        let mut at=Cursor(&blocks["record"]);
        let mut rows=Rows::open(&mut at,&dict,DEPTH,&from.budget).unwrap();
        from.budget.borrow_mut().allocation=std::mem::size_of::<(Value,Value)>();
        let error=Value::deserialize(&mut rows).unwrap_err();
        assert!(error.to_string().contains("field name budget"));
    }
    #[test]
    fn bounded_decode_real_county_roundtrip_and_budget_calibration(){
        let mut day=crate::day0::Day0::load("../world".as_ref(),"target/day0".as_ref()).unwrap();
        let c=crate::data::County::take(&mut day).unwrap();
        let mut game=crate::game::Game::new(&c);
        game.resident_start(&c,[c.residents.keys().next().unwrap().clone()].into()).unwrap();
        let blocks=game.blocks(&c).unwrap();
        let dict=Decoder::dictionary(&blocks).unwrap();
        let from=Decoder::new(&blocks,&dict);
        for (name,block) in &blocks{
            if name!=DICT&&!block.is_empty(){from.block::<serde::de::IgnoredAny>(name).unwrap();}
        }
        let used=from.budget.borrow();
        println!("SAVE-BUDGET actors={} shards={} encoded={} values={} allocation={}",game.actors().len(),c.shard_map.len(),
            blocks.values().map(Vec::len).sum::<usize>(),VALUES-used.values,ALLOCATION-used.allocation);
        let mut loaded=crate::game::Game::from_blocks(&c,&blocks).unwrap();
        loaded.restore_indexes(&c).unwrap();
        loaded.verify_invariants(&c).unwrap();
        assert!(loaded.blocks(&c).unwrap()==blocks);
    }
}
