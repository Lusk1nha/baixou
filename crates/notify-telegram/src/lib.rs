//! Telegram as an alert channel (docs/ARCHITECTURE.md): a tiny Bot API client and the `Notifier` built on it.
//!
//! The token is part of every request path, so transport errors are never formatted or logged here: they become
//! [`TelegramError::Offline`] and nothing else leaves this crate.

use std::time::Duration;

use kernel::BoxFuture;
use serde_json::{Value, json};
use watch::{AlertNotice, Notifier};

const API: &str = "https://api.telegram.org";
const TIMEOUT: Duration = Duration::from_secs(15);

/// Why a call failed. Codes are shared with the frontend.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TelegramError {
    /// Not a token, or Telegram does not know it.
    Unauthorized,
    /// The chat is gone, or the person blocked the bot.
    ChatNotFound,
    /// Nobody has written to the bot yet (setup).
    NoMessage,
    /// No answer, a 5xx or a rate limit: try again later.
    Offline,
    /// Anything else Telegram refused.
    Failed,
}

impl TelegramError {
    const ALL: [Self; 5] = [
        Self::Unauthorized,
        Self::ChatNotFound,
        Self::NoMessage,
        Self::Offline,
        Self::Failed,
    ];

    /// Stable code; the frontend maps it to pt-BR text.
    #[must_use]
    pub const fn code(self) -> &'static str {
        match self {
            Self::Unauthorized => "notify.telegram_unauthorized",
            Self::ChatNotFound => "notify.telegram_chat_not_found",
            Self::NoMessage => "notify.telegram_no_message",
            Self::Offline => "notify.telegram_offline",
            Self::Failed => "notify.telegram_failed",
        }
    }

    /// Inverse of [`Self::code`], for a reason that came back through the `Notifier` port as text.
    #[must_use]
    pub fn from_code(code: &str) -> Self {
        Self::ALL
            .into_iter()
            .find(|e| e.code() == code)
            .unwrap_or(Self::Failed)
    }
}

/// A chat the bot can write to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Chat {
    /// Numeric id, kept as text.
    pub id: String,
    /// Person's first name or group title, for "Conectado a …".
    pub name: String,
}

/// One bot, by its token.
pub struct Bot {
    client: wreq::Client,
    token: String,
}

impl Bot {
    /// # Errors
    /// `Unauthorized` when the text cannot be a bot token (it goes into the URL path, so it is checked here);
    /// `Offline` when the HTTP client cannot start.
    pub fn new(token: &str) -> Result<Self, TelegramError> {
        let token = token.trim();
        if !looks_like_token(token) {
            return Err(TelegramError::Unauthorized);
        }
        let client = wreq::Client::builder()
            .timeout(TIMEOUT)
            .build()
            .map_err(|_| TelegramError::Offline)?;
        Ok(Self {
            client,
            token: token.to_owned(),
        })
    }

    /// The bot's @username (`getMe`): proves the token works.
    ///
    /// # Errors
    /// See [`TelegramError`].
    pub async fn username(&self) -> Result<String, TelegramError> {
        let me = self.call("getMe", &json!({})).await?;
        Ok(me["username"].as_str().unwrap_or_default().to_owned())
    }

    /// The chat that wrote to the bot most recently (`getUpdates`), so nobody has to look up a chat id.
    ///
    /// # Errors
    /// `NoMessage` when nobody wrote yet; see [`TelegramError`].
    pub async fn last_chat(&self) -> Result<Chat, TelegramError> {
        let updates = self.call("getUpdates", &json!({ "limit": 100 })).await?;
        last_chat(&updates).ok_or(TelegramError::NoMessage)
    }

    /// Sends plain text (Telegram turns links into taps by itself).
    ///
    /// # Errors
    /// See [`TelegramError`].
    pub async fn send(&self, chat_id: &str, text: &str) -> Result<(), TelegramError> {
        self.call("sendMessage", &json!({ "chat_id": chat_id, "text": text }))
            .await
            .map(drop)
    }

    async fn call(&self, method: &str, body: &Value) -> Result<Value, TelegramError> {
        let response = self
            .client
            .post(format!("{API}/bot{}/{method}", self.token))
            .header("content-type", "application/json")
            .body(body.to_string())
            .send()
            .await
            .map_err(|_| TelegramError::Offline)?;
        let status = response.status().as_u16();
        let text = response.text().await.map_err(|_| TelegramError::Offline)?;
        parse(status, &text)
    }
}

fn looks_like_token(token: &str) -> bool {
    token.split_once(':').is_some_and(|(id, secret)| {
        !id.is_empty()
            && id.bytes().all(|b| b.is_ascii_digit())
            && secret.len() >= 20
            && secret
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    })
}

/// Telegram's envelope: `{"ok": true, "result": …}` or `{"ok": false, "error_code": …, "description": …}`.
fn parse(status: u16, body: &str) -> Result<Value, TelegramError> {
    let mut value: Value = serde_json::from_str(body).map_err(|_| {
        if status >= 500 {
            TelegramError::Offline
        } else {
            TelegramError::Failed
        }
    })?;
    if value["ok"].as_bool() == Some(true) {
        return Ok(value["result"].take());
    }
    let description = value["description"].as_str().unwrap_or_default();
    Err(
        match value["error_code"].as_u64().unwrap_or(u64::from(status)) {
            401 | 404 => TelegramError::Unauthorized,
            403 => TelegramError::ChatNotFound,
            400 if description.contains("chat not found") => TelegramError::ChatNotFound,
            429 | 500.. => TelegramError::Offline,
            _ => TelegramError::Failed,
        },
    )
}

fn last_chat(updates: &Value) -> Option<Chat> {
    updates.as_array()?.iter().rev().find_map(|update| {
        let chat = &update["message"]["chat"];
        let id = chat["id"].as_i64()?;
        let name = ["first_name", "title", "username"]
            .iter()
            .find_map(|key| chat[key].as_str())
            .unwrap_or_default();
        Some(Chat {
            id: id.to_string(),
            name: name.to_owned(),
        })
    })
}

/// The Telegram channel: one bot, one chat, the message text written by the shell (pt-BR lives there).
pub struct TelegramNotifier {
    bot: Bot,
    chat_id: String,
    text: fn(&AlertNotice) -> String,
}

impl TelegramNotifier {
    #[must_use]
    pub fn new(bot: Bot, chat_id: String, text: fn(&AlertNotice) -> String) -> Self {
        Self { bot, chat_id, text }
    }
}

impl Notifier for TelegramNotifier {
    fn channel(&self) -> &'static str {
        "telegram"
    }

    /// The failure reason is the error code, safe to log.
    fn send<'a>(&'a self, notice: &'a AlertNotice) -> BoxFuture<'a, Result<(), String>> {
        Box::pin(async move {
            self.bot
                .send(&self.chat_id, &(self.text)(notice))
                .await
                .map_err(|e| e.code().to_owned())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_bot_tokens_are_accepted_before_any_request() {
        assert!(looks_like_token(
            "123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
        ));
        for bad in [
            "",
            "abc",
            "123:short",
            "123:AAHdqTcvCH1vGWJxfSeofSAs0K5/../x",
            "x:AAHdqTcvCH1vGWJxfSeofSAs0K5",
        ] {
            assert!(!looks_like_token(bad), "{bad}");
        }
    }

    #[test]
    fn telegram_answers_become_codes() {
        assert_eq!(
            parse(200, r#"{"ok":true,"result":{"username":"b"}}"#),
            Ok(json!({"username":"b"}))
        );
        let cases = [
            (
                401,
                r#"{"ok":false,"error_code":401,"description":"Unauthorized"}"#,
                TelegramError::Unauthorized,
            ),
            (
                400,
                r#"{"ok":false,"error_code":400,"description":"Bad Request: chat not found"}"#,
                TelegramError::ChatNotFound,
            ),
            (
                403,
                r#"{"ok":false,"error_code":403,"description":"Forbidden: bot was blocked by the user"}"#,
                TelegramError::ChatNotFound,
            ),
            (
                429,
                r#"{"ok":false,"error_code":429,"description":"Too Many Requests: retry after 5"}"#,
                TelegramError::Offline,
            ),
            (502, "<html>Bad Gateway</html>", TelegramError::Offline),
            (
                400,
                r#"{"ok":false,"error_code":400,"description":"Bad Request: message is too long"}"#,
                TelegramError::Failed,
            ),
        ];
        for (status, body, expected) in cases {
            assert_eq!(parse(status, body), Err(expected), "{body}");
        }
    }

    #[test]
    fn the_chat_is_the_latest_one_that_wrote() {
        let updates = json!([
            {"update_id": 1, "message": {"chat": {"id": 11, "type": "private", "first_name": "Ana"}}},
            {"update_id": 2, "my_chat_member": {"chat": {"id": 99}}},
            {"update_id": 3, "message": {"chat": {"id": -42, "type": "group", "title": "Casa"}}},
            {"update_id": 4, "edited_message": {"chat": {"id": 7}}}
        ]);
        assert_eq!(
            last_chat(&updates),
            Some(Chat {
                id: "-42".into(),
                name: "Casa".into()
            })
        );
        assert_eq!(last_chat(&json!([])), None);
    }

    #[test]
    fn a_reason_round_trips_through_the_port() {
        for e in TelegramError::ALL {
            assert_eq!(TelegramError::from_code(e.code()), e);
        }
        assert_eq!(TelegramError::from_code("whatever"), TelegramError::Failed);
    }
}
