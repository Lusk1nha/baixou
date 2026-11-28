//! The one place errors become the IPC shape the frontend maps to pt-BR text.

use serde::Serialize;
use watch::WatchError;

/// Error as seen across IPC. `message` is for logs; the UI shows text keyed by `code`.
#[derive(Debug, Serialize)]
pub struct AppError {
    /// Stable code, e.g. `link.not_readable`.
    pub code: &'static str,
    /// Developer-facing description; never page content or tokens.
    pub message: String,
}

impl From<WatchError> for AppError {
    fn from(e: WatchError) -> Self {
        let error = Self {
            code: e.code(),
            message: e.to_string(),
        };
        tracing::warn!(code = error.code, message = %error.message, "command failed");
        error
    }
}

impl From<notify_telegram::TelegramError> for AppError {
    fn from(e: notify_telegram::TelegramError) -> Self {
        tracing::warn!(code = e.code(), "telegram command failed");
        Self::new(e.code(), "telegram")
    }
}

impl From<judge_llm::JudgeError> for AppError {
    fn from(e: judge_llm::JudgeError) -> Self {
        tracing::info!(code = e.code(), "judge command failed");
        Self::new(e.code(), "judge")
    }
}

impl AppError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

pub type CmdResult<T> = Result<T, AppError>;
