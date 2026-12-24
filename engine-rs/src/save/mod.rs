//! 存档 v2。世界状态编成若干规范块，块按未压缩内容的摘要寻址，清单登记块表与整档摘要。
mod canonical;
mod codec;
mod lot_codec;
mod manifest;
mod slot;
#[cfg(test)]
mod tests;

pub(crate) use canonical::{Decoder,Encoder,Error};
pub(crate) use codec::{IdentityCodec,SaveCodec};
pub(crate) use manifest::{BlockRef,ManifestV2};
pub(crate) use slot::{Layout,Slot,Unreadable};
use crate::day0::digest;
use std::collections::BTreeMap;

pub(crate) type Blocks=BTreeMap<String,Vec<u8>>;

const MAGIC:&[u8;4]=b"IND2";
// 规范编码一变就换号，旧档随 engineRulesDigest 一起拒读。
const CANONICAL:u32=1;

pub(crate) fn engine_rules_digest()->String{digest(format!("{}/canonical-{CANONICAL}",env!("CARGO_PKG_VERSION")))}

// 清单与各块编码后的字节。线上单文件包和槽目录是它的两种摆法。
pub(crate) struct Package{pub manifest:ManifestV2,pub blocks:Blocks}

impl Package{
    // header 的块表和两项摘要由这里填。
    pub(crate) fn seal(mut header:ManifestV2,raw:&Blocks,codec:&dyn SaveCodec)->Self{
        let blocks:Blocks=raw.iter().map(|(name,bytes)|(name.clone(),codec.encode(bytes))).collect();
        header.blocks=raw.iter().map(|(name,bytes)|(name.clone(),BlockRef{raw_sha256:digest(bytes),
            raw_len:bytes.len() as u64,enc_len:blocks[name].len() as u64,codec:codec.id().into()})).collect();
        header.merkle_root=manifest::merkle_root(&header.blocks);
        header.save_digest=manifest::save_digest(raw);
        Self{manifest:header,blocks}
    }

    pub(crate) fn bytes(&self)->Vec<u8>{
        let head=serde_json::to_vec(&self.manifest).expect("manifest");
        let mut out=Vec::with_capacity(8+head.len()+self.blocks.values().map(|b|b.len()+4).sum::<usize>());
        out.extend_from_slice(MAGIC);
        let mut part=|bytes:&[u8]|{
            out.extend_from_slice(&u32::try_from(bytes.len()).expect("block size").to_le_bytes());
            out.extend_from_slice(bytes);
        };
        part(&head);
        for bytes in self.blocks.values(){part(bytes);}
        out
    }

    pub(crate) fn parse(bytes:&[u8])->Option<Self>{
        let mut rest=bytes.strip_prefix(MAGIC)?;
        let mut part=||{
            let (size,tail)=rest.split_first_chunk::<4>()?;
            let (body,tail)=tail.split_at_checked(u32::from_le_bytes(*size) as usize)?;
            rest=tail;
            Some(body)
        };
        let manifest:ManifestV2=serde_json::from_slice(part()?).ok()?;
        let mut blocks=Blocks::new();
        for (name,row) in &manifest.blocks{
            let body=part()?;
            if body.len() as u64!=row.enc_len{return None;}
            blocks.insert(name.clone(),body.to_vec());
        }
        rest.is_empty().then_some(Self{manifest,blocks})
    }

    // 解出未压缩的各块。块摘要、块长、根摘要和整档摘要有一项不符即拒。
    pub(crate) fn raw(&self,codecs:&[&dyn SaveCodec])->Option<Blocks>{
        let mut raw=Blocks::new();
        for (name,row) in &self.manifest.blocks{
            let codec=codecs.iter().find(|c|c.id()==row.codec)?;
            let bytes=codec.decode(self.blocks.get(name)?,usize::try_from(row.raw_len).ok()?)?;
            if bytes.len() as u64!=row.raw_len||digest(&bytes)!=row.raw_sha256{return None;}
            raw.insert(name.clone(),bytes);
        }
        (self.blocks.len()==raw.len()&&manifest::merkle_root(&self.manifest.blocks)==self.manifest.merkle_root
            &&manifest::save_digest(&raw)==self.manifest.save_digest).then_some(raw)
    }
}

const DIGITS:&[u8;64]=b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
pub(crate) fn to_base64(bytes:&[u8])->String{
    let mut out=String::with_capacity(bytes.len().div_ceil(3)*4);
    for group in bytes.chunks(3){
        let n=group.iter().fold(0u32,|n,&b|n<<8|u32::from(b))<<(8*(3-group.len()));
        for k in 0..4{
            out.push(if k<=group.len(){DIGITS[(n>>(18-6*k)&63) as usize] as char}else{'='});
        }
    }
    out
}
// 只认标准字母表、补齐和零尾位，同一份字节只有一种写法。
pub(crate) fn from_base64(text:&str)->Option<Vec<u8>>{
    let mut value=[u8::MAX;256];
    for (n,&digit) in DIGITS.iter().enumerate(){value[digit as usize]=n as u8;}
    let text=text.as_bytes();
    if text.len()%4!=0{return None;}
    let mut out=Vec::with_capacity(text.len()/4*3);
    let last=text.len()/4;
    for (at,group) in text.chunks(4).enumerate(){
        let used=if at+1==last{4-group.iter().rev().take_while(|&&b|b==b'=').count()}else{4};
        if used<2{return None;}
        let mut n=0u32;
        for &b in &group[..used]{
            let v=value[b as usize];
            if v==u8::MAX{return None;}
            n=n<<6|u32::from(v);
        }
        n<<=6*(4-used);
        let bytes=n.to_be_bytes();
        if bytes[used..].iter().any(|&b|b!=0){return None;}
        out.extend_from_slice(&bytes[1..used]);
    }
    Some(out)
}
