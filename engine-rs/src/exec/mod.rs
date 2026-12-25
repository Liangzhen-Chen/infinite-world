//! 分钟内的多线程执行。各执行分量同时推进，分钟末统一归并，结果与线程数、完工先后无关。
//! 默认只用一个线程，多线程须显式开启。
pub(crate) mod diag;
pub(crate) mod pool;

#[derive(Copy,Clone,Debug,PartialEq,Eq)]
pub(crate) struct ExecConfig{pub threads:usize,pub diag_determinism:bool}
impl Default for ExecConfig{
    // 不看机器有几个核。没有明说就是单线程，测试与基准才不会随机器飘移。
    fn default()->Self{Self{threads:1,diag_determinism:false}}
}
impl ExecConfig{
    pub(crate) fn from_env()->Self{
        let read=|key:&str|std::env::var(key).ok();
        Self::parse(read("COUNTY_THREADS").as_deref(),read("COUNTY_DIAG_DET").as_deref())
    }
    fn parse(threads:Option<&str>,diag:Option<&str>)->Self{
        Self{threads:threads.and_then(|n|n.trim().parse().ok()).filter(|&n|n>0).unwrap_or(1),
            diag_determinism:diag.is_some_and(|v|matches!(v.trim(),"1"|"true"))}
    }
}
// 一个世界的执行设置与诊断记录。不进存档，也不参与决策。
#[derive(Default)]
pub(crate) struct Exec{config:ExecConfig,pub(crate) trace:Option<Box<diag::Trace>>}
impl Exec{
    pub(crate) fn new(config:ExecConfig)->Self{Self{config,trace:config.diag_determinism.then(Default::default)}}
    pub(crate) fn config(&self)->ExecConfig{self.config}
}

#[cfg(test)]
mod tests;
