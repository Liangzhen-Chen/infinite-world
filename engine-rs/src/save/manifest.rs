use serde::{Deserialize,Serialize};
use std::collections::BTreeMap;
use crate::day0::digest;

#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct BlockRef{pub raw_sha256:String,pub raw_len:u64,pub enc_len:u64,pub codec:String}

// 存档的身份。换引擎、换规则数据、换开局或换种子都不能互读。
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(crate) struct ManifestV2{
    pub format:String,
    pub slot:i64,
    pub clock_minute:i64,
    pub engine_version:String,
    pub engine_rules_digest:String,
    pub data_packs_digest:String,
    pub day0:String,
    pub seed:i64,
    pub blocks:BTreeMap<String,BlockRef>,
    // 各块 rawSha256 按块名顺序相接后的 SHA-256。
    pub merkle_root:String,
    // 各块未压缩规范字节连同块名、长度按块名顺序相接后的 SHA-256。不含槽号，同一局面在哪个槽都相同。
    pub save_digest:String,
}

pub(super) fn merkle_root(blocks:&BTreeMap<String,BlockRef>)->String{
    digest(blocks.values().map(|b|b.raw_sha256.as_str()).collect::<String>())
}
pub(super) fn save_digest(raw:&BTreeMap<String,Vec<u8>>)->String{
    let mut all=Vec::with_capacity(raw.values().map(|b|b.len()+32).sum());
    for (name,bytes) in raw{
        all.extend_from_slice(name.as_bytes());
        all.push(0);
        all.extend_from_slice(&(bytes.len() as u64).to_le_bytes());
        all.extend_from_slice(bytes);
    }
    digest(all)
}
