//! The watch context: items, offers, checks, goals and alerts (docs/ARCHITECTURE.md). Pure: no Tauri, SQL, HTTP or
//! parser. The shell and adapters use only what is exported here.

mod application;
mod domain;
mod error;
#[cfg(feature = "testing")]
pub mod testing;

pub use application::{
    BREAKER_AFTER, BREAKER_COOLDOWN_MS, NewItem, Preview, STORE_PAUSE_MS, Watch,
    polite::{HOST_GAP, HOST_JITTER, Polite},
};
pub use domain::{
    health::{Health, is_fresh, item_health, offer_health},
    identity::{ProductIdentity, valid_gtin},
    item::{
        BROKEN_AFTER, Bought, ItemStatus, NewAlert, Offer, OfferStatus, PriceAt, Recorded,
        WatchItem,
    },
    link::ProductLink,
    outcome::{CheckOutcome, Listing, OutcomeKind},
    ports::{CheckRecord, HostProfile, PriceSource, Store, UnitOfWork},
    rules::{AlertKind, AlertRule, Policy, PriceWindow},
};
pub use error::{Result, WatchError};
