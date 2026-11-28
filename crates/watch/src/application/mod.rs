//! Application layer: the [`Watch`] facade and its use cases, one file each under `use_cases/`.
//! Rules: a use case talks to the database only through a unit of work, never keeps one open across network I/O, and
//! publishes events only after its transaction committed.

mod checking;
mod ladder;
pub mod polite;
mod use_cases;

use std::sync::Arc;

use kernel::Clock;

use crate::{EventSink, FlightSource, MatchJudge, NetworkProbe, PriceSource, Storage};

pub use use_cases::{
    add_item::NewItem, discovery::SearchReport, offers::Added, preview_link::Preview,
    run_due_checks::RunReport,
};

/// Everything the watch context needs from outside, injected by the composition root.
pub struct Ports {
    /// The database.
    pub storage: Arc<dyn Storage>,
    /// Store pages.
    pub source: Arc<dyn PriceSource>,
    /// Time.
    pub clock: Arc<dyn Clock>,
    /// Internet reachability.
    pub probe: Arc<dyn NetworkProbe>,
    /// Observers of what happened.
    pub events: Arc<dyn EventSink>,
    /// The optional AI judge of `Probable` candidates.
    pub judge: Arc<dyn MatchJudge>,
    /// Flight searches.
    pub flights: Arc<dyn FlightSource>,
}

/// Facade of the watch context: the only entry point the shell calls. Each method is one use case, implemented
/// in its own module under `use_cases/`.
pub struct Watch {
    storage: Arc<dyn Storage>,
    source: Arc<dyn PriceSource>,
    clock: Arc<dyn Clock>,
    probe: Arc<dyn NetworkProbe>,
    events: Arc<dyn EventSink>,
    judge: Arc<dyn MatchJudge>,
    flights: Arc<dyn FlightSource>,
}

impl Watch {
    /// Wires the ports (dependency injection from the composition root).
    #[must_use]
    pub fn new(ports: Ports) -> Self {
        Self {
            storage: ports.storage,
            source: ports.source,
            clock: ports.clock,
            probe: ports.probe,
            events: ports.events,
            judge: ports.judge,
            flights: ports.flights,
        }
    }
}
