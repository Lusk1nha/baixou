//! SQLite adapter for the watch context: migrations, the unit of work and the read-side queries (docs/DATA.md).

mod backup;
mod database;
mod flights;
mod images;
mod queries;
mod settings;
mod uow;

pub use database::Database;
pub use flights::{
    FareView, FlightAlertView, FlightCheckView, FlightDayView, FlightDetail, FlightPricePoint,
    FlightView,
};
pub use queries::{
    AlertView, CandidateView, CheckEntry, Diagnostics, HistoryRow, HostRecord, ItemDetail,
    ItemSummary, OfferView, OpinionView, PricePoint, StoreView,
};
pub use settings::{JudgeSetup, JudgeTarget, Settings, TelegramSetup};
