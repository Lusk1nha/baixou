//! Fakes and builders for tests and for running without a network. Behind the `testing` feature.

use std::{collections::HashMap, sync::Mutex};

use kernel::{BoxFuture, Money};

use crate::{CheckOutcome, Listing, PriceSource, ProductLink};

/// Scripted outcomes and whether the last one was already served.
type Queue = (Vec<CheckOutcome>, bool);

/// A source that answers from a script: per URL and rung, a queue of outcomes; the last one repeats until more
/// are scripted.
#[derive(Default)]
pub struct FakeSource {
    /// Queue, and whether its last outcome was already served (then the next `script` replaces it).
    script: Mutex<HashMap<(String, u8), Queue>>,
    calls: Mutex<Vec<(String, u8)>>,
}

impl FakeSource {
    /// Queues outcomes for `url` at `rung`.
    pub fn script(&self, url: &str, rung: u8, outcomes: impl IntoIterator<Item = CheckOutcome>) {
        let mut script = self
            .script
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let (queue, served) = script.entry((url.to_owned(), rung)).or_default();
        if *served {
            queue.clear();
            *served = false;
        }
        queue.extend(outcomes);
    }

    /// Every `(url, rung)` fetched, in order.
    pub fn calls(&self) -> Vec<(String, u8)> {
        self.calls
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone()
    }
}

impl PriceSource for FakeSource {
    fn max_rung(&self) -> u8 {
        2
    }

    fn store_name(&self, link: &ProductLink) -> String {
        link.host.clone()
    }

    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome> {
        self.calls
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .push((url.to_owned(), rung));
        let mut script = self
            .script
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let outcome = match script.get_mut(&(url.to_owned(), rung)) {
            Some((queue, _)) if queue.len() > 1 => queue.remove(0),
            Some((queue, served)) => {
                *served = true;
                queue.first().cloned().unwrap_or(CheckOutcome::Network)
            }
            None => CheckOutcome::Network,
        };
        Box::pin(async move { outcome })
    }
}

/// A sane read in BRL.
#[must_use]
pub fn read(minor: i64) -> CheckOutcome {
    CheckOutcome::Read {
        price: Money::new(minor, "BRL"),
        list_price: None,
        listing: Listing {
            title: Some("Produto".into()),
            ..Listing::default()
        },
    }
}
