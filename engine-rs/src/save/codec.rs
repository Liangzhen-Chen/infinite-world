//! 压缩器插槽。选型前只有不压缩这一种。摘要都按未压缩字节算，换压缩器不改 saveDigest 与 merkleRoot。

pub(crate) trait SaveCodec{
    fn id(&self)->&'static str;
    fn encode(&self,raw:&[u8])->Vec<u8>;
    // 解出的长度必须等于清单登记的 raw_len，不符即 None。
    fn decode(&self,enc:&[u8],raw_len:usize)->Option<Vec<u8>>;
}

pub(crate) struct IdentityCodec;
impl SaveCodec for IdentityCodec{
    fn id(&self)->&'static str{"none"}
    fn encode(&self,raw:&[u8])->Vec<u8>{raw.to_vec()}
    fn decode(&self,enc:&[u8],raw_len:usize)->Option<Vec<u8>>{(enc.len()==raw_len).then(||enc.to_vec())}
}
