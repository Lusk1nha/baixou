//! The watch context: items, offers, checks, goals and alerts (docs/ARCHITECTURE.md). Pure: no Tauri, SQL, HTTP or
//! parser. Layers: `domain` (entities, value objects, policies, ports) ← `application` (the `Watch` facade and one
//! module per use case). Adapters and the shell use only what is exported here.

mod application;
mod domain;
mod error;
#[cfg(feature = "testing")]
pub mod testing;

pub use application::{
    Added, NewItem, Ports, Preview, RunReport, SearchReport, Watch,
    polite::{HOST_GAP, HOST_JITTER, Polite},
};
pub use domain::{
    flight::{
        FLIGHT_EVERY_MS, Fare, FlightDayResult, FlightOutcome, FlightQuery, FlightStatus,
        FlightVerdict, FlightWatch, LISTED_PER_DATE, MAX_FLEX_DAYS, MAX_WINDOW_DAYS, NewFlight,
        Trip, choose_day, is_new_low, pick_day, verdict_turned_low,
    },
    health::{Health, is_fresh, item_health, offer_health},
    host::{BREAKER_AFTER, BREAKER_COOLDOWN_MS, HostProfile, STORE_PAUSE_MS},
    identity::{ProductIdentity, valid_gtin},
    item::{Bought, ItemStatus, NewAlert, Recorded, WatchItem},
    link::ProductLink,
    matching::{
        Candidate, Match, Opinion, OpinionVerdict, SearchOutcome, SearchQuery, Seed, Verdict,
        judge, queries,
    },
    notice::{AlertNotice, DELIVERY_MAX_AGE_MS, QUIET_FROM_HOUR, QUIET_UNTIL_HOUR, is_quiet_hour},
    offer::{BROKEN_AFTER, Observation, Offer, OfferStatus, PriceAt},
    outcome::{CheckOutcome, Listing, OutcomeKind, UNSUPPORTED_STORE},
    ports::{
        CheckRecord, DueOffer, EventSink, FlightSource, ManualSearch, MatchJudge, NetworkProbe,
        Notifier, PriceSource, Storage, UnitOfWork, WatchEvent,
    },
    rules::{AlertKind, AlertRule, Policy, PriceWindow},
};
pub use error::{Result, WatchError};
