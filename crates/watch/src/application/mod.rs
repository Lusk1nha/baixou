//! Application layer: the [`Watch`] facade and its use cases, one file each under `use_cases/`.
//! Rules: a use case talks to the database only through a unit of work, and never keeps one open across network I/O.

mod ladder;
pub mod polite;
mod use_cases;

use std::sync::Arc;

use kernel::Clock;

use crate::{PriceSource, Storage};

pub use use_cases::{add_item::NewItem, preview_link::Preview};

/// Facade of the watch context: the only entry point the shell calls. Each method is one use case, implemented
/// in its own module under `use_cases/`.
pub struct Watch {
    storage: Arc<dyn Storage>,
    source: Arc<dyn PriceSource>,
    clock: Arc<dyn Clock>,
}

impl Watch {
    /// Wires the ports (dependency injection from the composition root).
    pub fn new(
        storage: Arc<dyn Storage>,
        source: Arc<dyn PriceSource>,
        clock: Arc<dyn Clock>,
    ) -> Self {
        Self {
            storage,
            source,
            clock,
        }
    }
}
