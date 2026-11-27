//! The watch context: items, offers, checks, goals and alerts (docs/ARCHITECTURE.md). Pure: no Tauri, SQL, HTTP or
//! parser. Layers: `domain` (entities, value objects, policies, ports) ← `application` (the `Watch` facade and one
//! module per use case). Adapters and the shell use only what is exported here.

mod application;
mod domain;
mod error;
#[cfg(feature = "testing")]
pub mod testing;

pub use application::{
    NewItem, Preview, Watch,
    polite::{HOST_GAP, HOST_JITTER, Polite},
};
pub use domain::{
    health::{Health, is_fresh, item_health, offer_health},
    host::{BREAKER_AFTER, BREAKER_COOLDOWN_MS, HostProfile, STORE_PAUSE_MS},
    identity::{ProductIdentity, valid_gtin},
    item::{Bought, ItemStatus, NewAlert, Recorded, WatchItem},
    link::ProductLink,
    offer::{BROKEN_AFTER, Observation, Offer, OfferStatus, PriceAt},
    outcome::{CheckOutcome, Listing, OutcomeKind},
    ports::{CheckRecord, PriceSource, Storage, UnitOfWork},
    rules::{AlertKind, AlertRule, Policy, PriceWindow},
};
pub use error::{Result, WatchError};
