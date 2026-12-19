//! 只统计真实开工和成功过账。既不写进存档也不交给决策器。
#[derive(Default, serde::Serialize)]
pub struct Counts {
    pub work:u64,
    pub craft:u64,
    pub post:u64,
    pub counter:u64,
    pub accept:u64,
}
