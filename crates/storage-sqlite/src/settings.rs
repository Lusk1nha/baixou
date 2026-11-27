//! App settings: one JSON value plus the Telegram secret, in the `settings` table.

use rusqlite::{OptionalExtension, params};
use serde::{Deserialize, Serialize};
use watch::Result;

use crate::Database;

/// What Settings → Geral and Notificações edit. Field names follow the frontend contract.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// 3, 6, 12 or 24.
    pub check_interval_hours: u8,
    /// Desktop notifications on.
    pub desktop_notifications: bool,
    /// Autostart.
    pub start_with_system: bool,
    /// Closing the window keeps the tray.
    pub close_to_tray: bool,
    /// No notifications at night.
    pub quiet_hours: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            check_interval_hours: 6,
            desktop_notifications: true,
            start_with_system: true,
            close_to_tray: true,
            quiet_hours: false,
        }
    }
}

impl Settings {
    /// Interval snapped to an allowed value.
    #[must_use]
    pub fn normalised(mut self) -> Self {
        if ![3, 6, 12, 24].contains(&self.check_interval_hours) {
            self.check_interval_hours = 6;
        }
        self
    }
}

impl Database {
    /// Current settings (defaults for anything never saved).
    ///
    /// # Errors
    /// `Storage`.
    pub fn settings(&self) -> Result<Settings> {
        let json: Option<String> = self.read(|c| {
            c.query_row("SELECT value FROM settings WHERE key = 'app'", [], |r| {
                r.get(0)
            })
            .optional()
        })?;
        Ok(json
            .and_then(|j| serde_json::from_str::<Settings>(&j).ok())
            .unwrap_or_default()
            .normalised())
    }

    /// Saves settings.
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_settings(&self, settings: &Settings) -> Result<()> {
        let json = serde_json::to_string(&settings.clone().normalised())
            .map_err(crate::database::storage)?;
        self.put("app", &json)
    }

    /// Whether a Telegram bot token was saved.
    ///
    /// # Errors
    /// `Storage`.
    pub fn telegram_configured(&self) -> Result<bool> {
        self.read(|c| {
            c.query_row(
                "SELECT COUNT(*) > 0 FROM settings WHERE key = 'telegram.token'",
                [],
                |r| r.get(0),
            )
        })
    }

    /// Saves the Telegram token and chat id. Never logged, never shown back.
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_telegram(&self, token: &str, chat_id: &str) -> Result<()> {
        self.put("telegram.token", token)?;
        self.put("telegram.chat_id", chat_id)
    }

    fn put(&self, key: &str, value: &str) -> Result<()> {
        self.read(|c| {
            c.execute(
                "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2",
                params![key, value],
            )
            .map(drop)
        })
    }
}
