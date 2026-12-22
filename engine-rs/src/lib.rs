#![recursion_limit="256"]
#![forbid(unsafe_code)]

pub mod day0;
pub mod body;
pub mod data;
pub mod ledger;
pub mod wire;
mod environment;
mod travel;
pub mod session;
mod game;
mod growth;
mod motion;
mod metrics;
mod menu;
mod view;
mod spatial;
mod action;
mod wear;
mod trade;
mod reshape;
mod scheduler;
mod mind;
mod index;
mod fast_hash;
mod memory;
mod practice;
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

#[cfg(test)]
mod structural_perf;
