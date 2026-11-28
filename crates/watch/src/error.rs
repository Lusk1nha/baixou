//! Errors of the watch context: bugs, bad input and broken infrastructure only. Expected check results are
//! [`crate::CheckOutcome`] values.

use crate::OutcomeKind;

/// Every error a use case can return. The shell maps [`WatchError::code`] to `AppError` once.
#[derive(Debug, thiserror::Error)]
pub enum WatchError {
    /// No item or offer with that id.
    #[error("not found")]
    NotFound,
    /// The state machine does not allow this.
    #[error("invalid transition")]
    InvalidTransition,
    /// Not an http(s) link with a host.
    #[error("invalid link")]
    InvalidLink,
    /// The first check of a new item did not read a price, so nothing was saved.
    #[error("price not readable: {}", .0.as_str())]
    NotReadable(OutcomeKind),
    /// The item already watches that link.
    #[error("offer already watched")]
    DuplicateOffer,
    /// Dropping the only offer left (archive the item instead).
    #[error("last offer")]
    LastOffer,
    /// An input failed validation.
    #[error("invalid input: {0}")]
    InvalidInput(&'static str),
    /// The connectivity probe failed: the machine is offline, nothing was recorded.
    #[error("offline")]
    Offline,
    /// A notification channel failed.
    #[error("notify: {0}")]
    Notify(String),
    /// The database failed.
    #[error("storage: {0}")]
    Storage(String),
}

impl WatchError {
    /// Stable code; the frontend maps it to pt-BR text.
    #[must_use]
    pub const fn code(&self) -> &'static str {
        match self {
            Self::NotFound => "item.not_found",
            Self::InvalidTransition => "item.invalid_transition",
            Self::InvalidLink => "link.invalid",
            Self::NotReadable(_) => "link.not_readable",
            Self::DuplicateOffer => "offer.duplicate",
            Self::LastOffer => "offer.last",
            Self::InvalidInput(_) => "input.invalid",
            Self::Offline => "network.offline",
            Self::Notify(_) => "notify.failed",
            Self::Storage(_) => "storage.failed",
        }
    }
}

/// Shorthand.
pub type Result<T> = std::result::Result<T, WatchError>;
