//! Logs (docs/ARCHITECTURE.md, Observability): the console, plus a daily file in `<data dir>/logs` kept 7 days.
//! Level from `RUST_LOG` (default `info`; `RUST_LOG=debug` adds one line per HTTP fetch). No tokens, no query
//! strings, no page content are ever logged.

use std::path::Path;

use tracing_appender::{non_blocking::WorkerGuard, rolling};
use tracing_subscriber::{EnvFilter, fmt, layer::SubscriberExt, util::SubscriberInitExt};

/// Keeps the file writer flushing until the app exits.
pub struct LogGuard {
    _guard: Option<WorkerGuard>,
}

pub fn init(data_dir: &Path) -> LogGuard {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    // Created first: on a fresh install the appender's pruning would otherwise complain the folder is missing.
    let _ = std::fs::create_dir_all(data_dir.join("logs"));
    let file = rolling::Builder::new()
        .rotation(rolling::Rotation::DAILY)
        .filename_prefix("baixou")
        .filename_suffix("log")
        .max_log_files(7)
        .build(data_dir.join("logs"));
    let (file_layer, guard) = match file {
        Ok(appender) => {
            let (writer, guard) = tracing_appender::non_blocking(appender);
            (
                Some(fmt::layer().with_ansi(false).with_writer(writer)),
                Some(guard),
            )
        }
        Err(_) => (None, None),
    };
    // A second init (tests, a reload) keeps the first subscriber.
    let _ = tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer().with_writer(std::io::stderr))
        .with(file_layer)
        .try_init();
    LogGuard { _guard: guard }
}
