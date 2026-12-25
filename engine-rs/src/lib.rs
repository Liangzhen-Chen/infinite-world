#![recursion_limit="256"]
#![forbid(unsafe_code)]

pub mod day0;
pub mod body;
pub mod data;
pub mod ledger;
pub mod wire;
mod environment;
mod numeric;
mod travel;
pub mod session;
mod game;
mod growth;
mod motion;
mod metrics;
mod menu;
mod view;
mod capability;
mod spatial;
mod action;
mod wear;
mod trade;
mod reshape;
mod scheduler;
pub(crate) mod tier;
pub(crate) mod routine;
mod shard;
mod cluster;
mod exec;
mod mind;
mod index;
mod memory;
mod practice;
mod save;
#[cfg(test)]
mod regression;
#[cfg(test)]
mod accounting;
#[cfg(test)]
mod exchange_test;

mod phases;

#[cfg(test)]
mod cash_sale;

#[cfg(test)]
mod samples;
