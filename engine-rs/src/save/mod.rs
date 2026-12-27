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
const CANONICAL:u32=4;

// 内核与规则层的源码摘要（卷二十七 R27-4.3）。只改规则不改版本号时，旧档也随之拒读。
// 不用构建脚本：故障演练只复制源码目录与清单文件。会话层不在其中，演练副本改它不动摘要。
// 每个生产源码文件必须登记在这里或下方豁免表，save::tests 扫描 src 目录核对，漏登即红。
const RULE_SOURCES:&[(&str,&[u8])]=&[
    ("action.rs",include_bytes!("../action.rs")),
    ("body.rs",include_bytes!("../body.rs")),
    ("body/afflict.rs",include_bytes!("../body/afflict.rs")),
    ("body/status.rs",include_bytes!("../body/status.rs")),
    ("capability.rs",include_bytes!("../capability.rs")),
    ("cluster.rs",include_bytes!("../cluster.rs")),
    ("data.rs",include_bytes!("../data.rs")),
    ("day0.rs",include_bytes!("../day0.rs")),
    ("environment.rs",include_bytes!("../environment.rs")),
    ("exec/mod.rs",include_bytes!("../exec/mod.rs")),
    ("exec/pool.rs",include_bytes!("../exec/pool.rs")),
    ("game.rs",include_bytes!("../game.rs")),
    ("game/caravan.rs",include_bytes!("../game/caravan.rs")),
    ("game/crossing.rs",include_bytes!("../game/crossing.rs")),
    ("game/custody.rs",include_bytes!("../game/custody.rs")),
    ("game/event_log.rs",include_bytes!("../game/event_log.rs")),
    ("game/invariants.rs",include_bytes!("../game/invariants.rs")),
    ("game/obligation.rs",include_bytes!("../game/obligation.rs")),
    ("game/observation.rs",include_bytes!("../game/observation.rs")),
    ("game/observation/chronicle.rs",include_bytes!("../game/observation/chronicle.rs")),
    ("game/persist.rs",include_bytes!("../game/persist.rs")),
    ("game/regrowth.rs",include_bytes!("../game/regrowth.rs")),
    ("game/spawn.rs",include_bytes!("../game/spawn.rs")),
    ("game/spawn/dawn.rs",include_bytes!("../game/spawn/dawn.rs")),
    ("growth.rs",include_bytes!("../growth.rs")),
    ("index.rs",include_bytes!("../index.rs")),
    ("ledger.rs",include_bytes!("../ledger.rs")),
    ("ledger/owners.rs",include_bytes!("../ledger/owners.rs")),
    ("memory.rs",include_bytes!("../memory.rs")),
    ("menu.rs",include_bytes!("../menu.rs")),
    ("menu/bindings.rs",include_bytes!("../menu/bindings.rs")),
    ("mind.rs",include_bytes!("../mind.rs")),
    ("mind/agreements.rs",include_bytes!("../mind/agreements.rs")),
    ("mind/belief_023.rs",include_bytes!("../mind/belief_023.rs")),
    ("mind/exchange.rs",include_bytes!("../mind/exchange.rs")),
    ("mind/exchange/ordered_022.rs",include_bytes!("../mind/exchange/ordered_022.rs")),
    ("mind/rest.rs",include_bytes!("../mind/rest.rs")),
    ("mind/vessel.rs",include_bytes!("../mind/vessel.rs")),
    ("mind/work.rs",include_bytes!("../mind/work.rs")),
    ("motion.rs",include_bytes!("../motion.rs")),
    ("numeric.rs",include_bytes!("../numeric.rs")),
    ("practice.rs",include_bytes!("../practice.rs")),
    ("reshape.rs",include_bytes!("../reshape.rs")),
    ("routine.rs",include_bytes!("../routine.rs")),
    ("save/canonical.rs",include_bytes!("canonical.rs")),
    ("save/codec.rs",include_bytes!("codec.rs")),
    ("save/lot_codec.rs",include_bytes!("lot_codec.rs")),
    ("save/manifest.rs",include_bytes!("manifest.rs")),
    ("save/mod.rs",include_bytes!("mod.rs")),
    ("save/slot.rs",include_bytes!("slot.rs")),
    ("scheduler.rs",include_bytes!("../scheduler.rs")),
    ("shard/mod.rs",include_bytes!("../shard/mod.rs")),
    ("shard/shell.rs",include_bytes!("../shard/shell.rs")),
    ("spatial.rs",include_bytes!("../spatial.rs")),
    ("tier.rs",include_bytes!("../tier.rs")),
    ("trade.rs",include_bytes!("../trade.rs")),
    ("trade/backing.rs",include_bytes!("../trade/backing.rs")),
    ("travel.rs",include_bytes!("../travel.rs")),
    ("view.rs",include_bytes!("../view.rs")),
    ("wear.rs",include_bytes!("../wear.rs")),
];

// 不进摘要的生产源码，各附理由。只读 #[cfg(test)] 挂载的测试文件由扫描自动识别，不在此列。
#[cfg(test)]
const EXEMPT_NON_RULE_SOURCES:&[(&str,&str)]=&[
    ("lib.rs","crate 入口，只声明模块"),
    ("main.rs","命令行入口，只做参数与进程"),
    ("session.rs","会话层：协议分发、故障隔离与存读入口；故障演练副本改它（rescue）"),
    ("session/checkpoint.rs","会话层：读档时只做结构核验，不产生世界状态"),
    ("wire.rs","传输层协议校验，契约另由 world/schema/wire-v1.json 进 data_packs_digest"),
    ("metrics.rs","纯计数，不进存档、不交决策"),
    ("phases.rs","可选分段计时，不进决策或存档"),
    ("exec/diag.rs","确定性诊断，仅 COUNTY_DIAG_DET 打开时记"),
    ("day0/bake.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/catalog.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/compile.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/grid.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/physiology.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/places.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/population.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/stock.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
    ("day0/world.rs","创世编译；产物由存档清单 day0（state_digest）钉住"),
];

pub(crate) fn engine_rules_digest()->String{
    static DIGEST:std::sync::OnceLock<String>=std::sync::OnceLock::new();
    DIGEST.get_or_init(||rules_digest_from(env!("CARGO_PKG_VERSION"),CANONICAL,RULE_SOURCES)).clone()
}

// 换行统一成 LF，Windows 与 Linux 检出算出同一摘要。每段带名字与长度，拼接边界不会混淆。
fn rules_digest_from(version:&str,canonical:u32,sources:&[(&str,&[u8])])->String{
    use sha2::{Digest,Sha256};
    let mut hasher=Sha256::new();
    hasher.update(format!("{version}/canonical-{canonical}"));
    for (label,bytes) in sources{
        let mut text=Vec::with_capacity(bytes.len());
        let mut rest=bytes.iter().peekable();
        while let Some(&b)=rest.next(){
            if b==b'\r'&&rest.peek()==Some(&&b'\n'){continue;}
            text.push(b);
        }
        hasher.update([0]);
        hasher.update(label.as_bytes());
        hasher.update([0]);
        hasher.update((text.len() as u64).to_le_bytes());
        hasher.update(&text);
    }
    format!("{:x}",hasher.finalize())
}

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

// 换布局、换划分与存读之间的公共对照。全部业务状态按全县规范次序逐项相同，不看片号与片内行序，
// 另核人口、在手货物、各物总账、事件数与决策数。计数不进存档，两边须同是连续推进的，或同是刚读入的。
#[cfg(test)]
pub(crate) fn assert_f0_state_and_behavior_equivalent(a:&crate::game::Game,b:&crate::game::Game,c:&crate::data::County){
    use serde_json::{json,Value};
    fn first(at:String,a:&Value,b:&Value)->Option<String>{
        if a==b{return None;}
        match (a,b){
            (Value::Object(x),Value::Object(y))=>x.keys().chain(y.keys()).find_map(|k|first(format!("{at}/{k}"),&a[k],&b[k])).or(Some(at)),
            (Value::Array(x),Value::Array(y)) if x.len()==y.len()=>x.iter().zip(y).enumerate().find_map(|(i,(x,y))|first(format!("{at}/{i}"),x,y)),
            _=>Some(at),
        }
    }
    let read=|g:&crate::game::Game|{
        let mut view=g.f0_view(c);
        let mut stock=std::collections::BTreeMap::<_,i128>::new();
        for l in g.ledger().lots(){*stock.entry(&l.resource).or_default()+=l.qty;}
        view["living"]=json!(g.actors().ids().filter(|&i|!g.actors()[i].lost).count());
        view["stock"]=json!(stock);
        view["totals"]=json!(g.ledger().opening_totals(c));
        view["event_count"]=json!(g.metrics.event_count);
        view["decisions"]=json!(g.metrics.decisions);
        view
    };
    if let Some(at)=first(String::new(),&read(a),&read(b)){panic!("F0 {}",&at[1..]);}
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
