//! What every command receives: the use-case facade, the read side, the background status and a short-lived cache
//! of link previews.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex, PoisonError},
};

use kernel::Clock;
use storage_sqlite::Database;
use watch::{Preview, Watch};

use crate::{background::Status, commands::update::AppUpdate};

/// A preview is reused by "add" for this long, so adding right after previewing costs no second request.
const PREVIEW_TTL_MS: i64 = 10 * 60 * 1000;

/// Managed by Tauri: one instance, built in the composition root and injected into commands.
pub struct AppState {
    /// Use cases (shared with the background tasks).
    pub watch: Arc<Watch>,
    /// Read-side queries and settings.
    pub db: Arc<Database>,
    /// Scheduler status (online, last run).
    pub status: Arc<Status>,
    clock: Arc<dyn Clock>,
    previews: Mutex<HashMap<String, Preview>>,
    /// The last answer of the daily update check: when it was asked and what it found.
    pub update: tokio::sync::Mutex<Option<(i64, Option<AppUpdate>)>>,
}

impl AppState {
    pub fn new(
        watch: Arc<Watch>,
        db: Arc<Database>,
        status: Arc<Status>,
        clock: Arc<dyn Clock>,
    ) -> Self {
        Self {
            watch,
            db,
            status,
            clock,
            previews: Mutex::new(HashMap::new()),
            update: tokio::sync::Mutex::new(None),
        }
    }

    pub fn now(&self) -> i64 {
        self.clock.now_ms()
    }

    pub fn remember_preview(&self, preview: Preview) {
        self.previews
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(preview.link.url.clone(), preview);
    }

    /// The fresh preview of a canonical URL, consumed.
    pub fn take_preview(&self, url: &str) -> Option<Preview> {
        let now = self.now();
        self.previews
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .remove(url)
            .filter(|p| now - p.at < PREVIEW_TTL_MS)
    }

    pub fn was_previewed(&self, url: &str) -> bool {
        self.previews
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .contains_key(url)
    }
}
