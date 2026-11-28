//! App settings: one JSON value plus the Telegram and AI judge secrets, in the `settings` table.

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
    /// Download the product pictures to show them in the list.
    pub product_images: bool,
    /// Search Pelando for the same product and show its button on the item page (D29).
    pub pelando: bool,
}

/// Telegram as Settings shows it (`telegram` in `types.ts`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct TelegramSetup {
    /// The bot's @username, once a token was accepted.
    pub bot: Option<String>,
    /// Who receives the alerts (name, or the id when there is no name), once someone wrote to the bot.
    pub chat: Option<String>,
}

/// The AI judge as Settings shows it (`judge` in `types.ts`). Never the key.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JudgeSetup {
    /// Asked about probable candidates.
    pub enabled: bool,
    /// API base, kept when the judge is turned off so turning it on again is one click.
    pub endpoint: Option<String>,
    /// Model name.
    pub model: Option<String>,
    /// A key is saved.
    pub has_key: bool,
}

/// What the shell needs to build the judge.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JudgeTarget {
    /// API base.
    pub endpoint: String,
    /// Model name.
    pub model: String,
    /// Optional key. Never logged, never shown back.
    pub key: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            check_interval_hours: 6,
            desktop_notifications: true,
            start_with_system: true,
            close_to_tray: true,
            quiet_hours: false,
            product_images: true,
            pelando: true,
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

    /// Unix ms of the last weekly summary, `None` before the first.
    ///
    /// # Errors
    /// `Storage`.
    pub fn summary_sent_at(&self) -> Result<Option<i64>> {
        Ok(self.get("summary.sent_at")?.and_then(|v| v.parse().ok()))
    }

    /// Remembers when the weekly summary last went out.
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_summary_sent_at(&self, at: i64) -> Result<()> {
        self.put("summary.sent_at", &at.to_string())
    }

    /// What Settings shows about the AI judge.
    ///
    /// # Errors
    /// `Storage`.
    pub fn judge(&self) -> Result<JudgeSetup> {
        Ok(JudgeSetup {
            enabled: self.get("judge.enabled")?.is_some(),
            endpoint: self.get("judge.endpoint")?,
            model: self.get("judge.model")?,
            has_key: self.get("judge.key")?.is_some(),
        })
    }

    /// The person's latest verdicts on probable results, `per_side` accepted and `per_side` discarded, newest first:
    /// (item name, result title, accepted). The AI judge reads them as examples of what this person calls the same
    /// product (D30).
    ///
    /// # Errors
    /// `Storage`.
    pub fn judge_examples(&self, per_side: usize) -> Result<Vec<(String, String, bool)>> {
        self.read(|c| {
            let mut stmt = c.prepare_cached(
                "SELECT w.name, c.title, c.status = 'accepted' FROM candidates c
                 JOIN watch_items w ON w.id = c.item_id
                 WHERE c.match = 'probable' AND c.status = ?1
                 ORDER BY c.found_at DESC, c.rowid DESC LIMIT ?2",
            )?;
            let mut examples = Vec::new();
            for status in ["accepted", "rejected"] {
                let rows = stmt.query_map(rusqlite::params![status, per_side as i64], |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?))
                })?;
                examples.extend(rows.collect::<rusqlite::Result<Vec<_>>>()?);
            }
            Ok(examples)
        })
    }

    /// Endpoint, model and key when the judge is on.
    ///
    /// # Errors
    /// `Storage`.
    pub fn judge_target(&self) -> Result<Option<JudgeTarget>> {
        if self.get("judge.enabled")?.is_none() {
            return Ok(None);
        }
        let (Some(endpoint), Some(model)) = (self.get("judge.endpoint")?, self.get("judge.model")?)
        else {
            return Ok(None);
        };
        Ok(Some(JudgeTarget {
            endpoint,
            model,
            key: self.get("judge.key")?,
        }))
    }

    /// Turns the judge on with an endpoint and model that answered. `key: None` keeps no key.
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_judge(&self, endpoint: &str, model: &str, key: Option<&str>) -> Result<()> {
        self.put("judge.endpoint", endpoint)?;
        self.put("judge.model", model)?;
        match key {
            Some(key) => self.put("judge.key", key)?,
            None => self.delete("judge.key")?,
        }
        self.put("judge.enabled", "1")
    }

    /// Turns the judge off and forgets the key; the endpoint and model stay for next time.
    ///
    /// # Errors
    /// `Storage`.
    pub fn disable_judge(&self) -> Result<()> {
        self.delete("judge.enabled")?;
        self.delete("judge.key")
    }

    fn delete(&self, key: &str) -> Result<()> {
        self.read(|c| {
            c.execute("DELETE FROM settings WHERE key = ?1", [key])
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
