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

/// Telegram as Settings shows it (`telegram` in `types.ts`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct TelegramSetup {
    /// The bot's @username, once a token was accepted.
    pub bot: Option<String>,
    /// Who receives the alerts (name, or the id when there is no name), once someone wrote to the bot.
    pub chat: Option<String>,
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

    /// What Settings shows about Telegram: the bot once a token works, the chat once someone wrote to it. Never
    /// the token.
    ///
    /// # Errors
    /// `Storage`.
    pub fn telegram(&self) -> Result<TelegramSetup> {
        Ok(TelegramSetup {
            bot: self.get("telegram.bot")?,
            chat: self
                .get("telegram.chat_id")?
                .map(|id| self.get("telegram.chat").map(|n| n.unwrap_or(id)))
                .transpose()?,
        })
    }

    /// The saved token, for the shell to build a bot with. Never logged, never shown back.
    ///
    /// # Errors
    /// `Storage`.
    pub fn telegram_token(&self) -> Result<Option<String>> {
        self.get("telegram.token")
    }

    /// Token and chat id when setup is complete.
    ///
    /// # Errors
    /// `Storage`.
    pub fn telegram_target(&self) -> Result<Option<(String, String)>> {
        Ok(self
            .get("telegram.token")?
            .zip(self.get("telegram.chat_id")?))
    }

    /// A token that `getMe` accepted, and its bot's name. A new token starts the setup over (chat forgotten).
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_telegram_bot(&self, token: &str, bot: &str) -> Result<()> {
        self.clear_telegram()?;
        self.put("telegram.token", token)?;
        self.put("telegram.bot", bot)
    }

    /// The chat alerts go to.
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_telegram_chat(&self, id: &str, name: &str) -> Result<()> {
        self.put("telegram.chat_id", id)?;
        self.put("telegram.chat", name)
    }

    /// Disconnects Telegram (a setting, not history).
    ///
    /// # Errors
    /// `Storage`.
    pub fn clear_telegram(&self) -> Result<()> {
        self.read(|c| {
            c.execute("DELETE FROM settings WHERE key LIKE 'telegram.%'", [])
                .map(drop)
        })
    }

    fn get(&self, key: &str) -> Result<Option<String>> {
        self.read(|c| {
            c.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| {
                r.get(0)
            })
            .optional()
        })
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
