use std::{collections::HashMap,hash::{BuildHasherDefault,Hasher}};

// Internal name lookups only. Ordering remains with each owner's sorted index.
pub type StringMap<V> = HashMap<String,V,BuildHasherDefault<NameHasher>>;

#[derive(Default)]
pub struct NameHasher(u64);
impl NameHasher{
    fn add(&mut self,value:u64){
        self.0=(self.0.rotate_left(5)^value).wrapping_mul(0x517cc1b727220a95);
    }
}
impl Hasher for NameHasher{
    fn finish(&self)->u64{self.0}
    fn write(&mut self,mut bytes:&[u8]){
        while bytes.len()>=8{
            self.add(u64::from_le_bytes(bytes[..8].try_into().unwrap()));
            bytes=&bytes[8..];
        }
        if bytes.len()>=4{
            self.add(u32::from_le_bytes(bytes[..4].try_into().unwrap()).into());
            bytes=&bytes[4..];
        }
        if bytes.len()>=2{
            self.add(u16::from_le_bytes(bytes[..2].try_into().unwrap()).into());
            bytes=&bytes[2..];
        }
        if let Some(&byte)=bytes.first(){self.add(byte.into());}
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use std::hash::BuildHasher;

    #[test]
    fn deterministic_name_map_matches_standard_operations(){
        let (c,_,_)=crate::structural_perf::opened(0);
        let names:Vec<_>=c.geo.names.iter().chain(&c.products.names).cloned().collect();
        let mut fast=StringMap::default();
        let mut original=HashMap::new();
        for (i,name) in names.iter().enumerate(){
            assert_eq!(fast.insert(name.clone(),i),original.insert(name.clone(),i));
            assert_eq!(fast.get(name.as_str()),original.get(name.as_str()));
            assert_eq!(fast.hasher().hash_one(name),StringMap::<usize>::default().hasher().hash_one(name));
        }
        for name in &names{
            *fast.entry(name.clone()).or_insert(0)+=1;
            *original.entry(name.clone()).or_insert(0)+=1;
        }
        for name in names.iter().rev(){assert_eq!(fast.remove(name),original.remove(name));}
        assert!(fast.is_empty()&&original.is_empty());
    }
}
