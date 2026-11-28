//! Domain: the rules of watching prices. No I/O.

pub mod flight;
pub mod health;
pub mod host;
pub mod identity;
pub mod item;
pub mod link;
pub mod matching;
pub mod notice;
pub mod offer;
pub mod outcome;
pub mod ports;
pub mod rules;

#[cfg(test)]
mod item_tests;
