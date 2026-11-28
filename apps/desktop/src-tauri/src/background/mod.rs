//! Background tasks (docs/ARCHITECTURE.md, "Background execution"): the scheduler runs due checks every minute; the
//! notifier delivers the outbox (desktop, and Telegram once set up) when woken by an `AlertsRaised` event or once a
//! minute. Both stop on quit, after
//! the current check.

mod events;
mod images;
mod notifier;
mod summary;

use std::{
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicI64, Ordering},
    },
    time::Duration,
};

use notify_telegram::TelegramNotifier;
use storage_sqlite::Database;
use tauri::AppHandle;
use tokio::sync::Notify;
use watch::{Notifier, Watch, is_quiet_hour};

#[cfg(target_os = "linux")]
pub use events::NAVIGATE;
pub use events::TauriEvents;
pub use notifier::DesktopNotifier;

const TICK: Duration = Duration::from_secs(60);

/// What the background tasks share with commands (diagnostics) and with quit.
#[derive(Default)]
pub struct Status {
    online: AtomicBool,
    last_run_at: AtomicI64,
    stopping: AtomicBool,
    /// Wakes the notifier early (alerts raised) and both tasks on quit.
    pub wake_notifier: Notify,
    wake_scheduler: Notify,
}

impl Status {
    pub fn new() -> Self {
        Self {
            online: AtomicBool::new(true),
            ..Self::default()
        }
    }

    pub fn online(&self) -> bool {
        self.online.load(Ordering::Relaxed)
    }

    /// Unix ms of the last scheduler run, `None` before the first.
    pub fn last_run_at(&self) -> Option<i64> {
        Some(self.last_run_at.load(Ordering::Relaxed)).filter(|at| *at > 0)
    }

    pub fn is_stopping(&self) -> bool {
        self.stopping.load(Ordering::Relaxed)
    }

    /// Asks both tasks to stop after what they are doing.
    pub fn stop(&self) {
        self.stopping.store(true, Ordering::Relaxed);
        self.wake_scheduler.notify_one();
        self.wake_notifier.notify_one();
    }
}

/// Starts both tasks; returns the scheduler's handle so quit can wait for the current check.
pub fn spawn(
    app: &AppHandle,
    watch: Arc<Watch>,
    db: Arc<Database>,
    status: Arc<Status>,
    now_ms: impl Fn() -> i64 + Send + 'static,
) -> tauri::async_runtime::JoinHandle<()> {
    let desktop = DesktopNotifier::new(app.clone());
    let (notifier_watch, notifier_status) = (watch.clone(), status.clone());
    let (scheduler_db, scheduler_app) = (db.clone(), app.clone());
    tauri::async_runtime::spawn(async move {
        let mut telegram = Telegram::default();
        while !notifier_status.is_stopping() {
            telegram.refresh(&db);
            deliver(&notifier_watch, &db, &desktop, telegram.channel()).await;
            summary::send_if_due(&db, &desktop).await;
            let _ = tokio::time::timeout(TICK, notifier_status.wake_notifier.notified()).await;
        }
    });
    tauri::async_runtime::spawn(async move {
        while !status.is_stopping() {
            let stopping = || status.is_stopping();
            match watch.run_due_checks(&stopping).await {
                Ok(report) => {
                    status.online.store(!report.offline, Ordering::Relaxed);
                    if report.checked > 0 || report.offline {
                        tracing::info!(
                            checked = report.checked,
                            offline = report.offline,
                            "scheduler run"
                        );
                    }
                }
                Err(e) => tracing::error!(code = e.code(), message = %e, "scheduler run failed"),
            }
            // Flights: at most one due watch per tick (a window is up to 7 searches), online only.
            if status.online()
                && !status.is_stopping()
                && let Err(e) = watch.check_due_flight().await
            {
                tracing::warn!(code = e.code(), "flight check failed");
            }
            // The weekly re-search in other stores: at most one item per tick, online only.
            if status.online()
                && !status.is_stopping()
                && let Err(e) = watch.search_due().await
            {
                tracing::warn!(code = e.code(), "weekly search failed");
            }
            // Product pictures: one download per tick, online only.
            if status.online() && !status.is_stopping() {
                images::fetch_next(&scheduler_app, &scheduler_db, now_ms()).await;
            }
            status.last_run_at.store(now_ms(), Ordering::Relaxed);
            if let Ok(items) = scheduler_db.watchlist(now_ms()) {
                let attention = items
                    .iter()
                    .filter(|i| {
                        i.status == "broken"
                            || matches!(i.health, "stale" | "blocked" | "price_not_found" | "gone")
                    })
                    .count();
                let clock = |ms: i64| {
                    jiff::Timestamp::from_millisecond(ms).ok().map(|t| {
                        t.to_zoned_datetime(jiff::tz::TimeZone::system())
                            .strftime("%H:%M")
                            .to_string()
                    })
                };
                crate::tray::set_status(
                    &scheduler_app,
                    &crate::tray::TrayInfo {
                        attention,
                        last_run: clock(now_ms()),
                        next_check: scheduler_db.next_check_at().ok().flatten().and_then(clock),
                        drops: crate::texts::tray_drop_lines(&items),
                    },
                );
            }
            // A tick after a suspend simply finds everything that became due meanwhile (catch-up).
            let _ = tokio::time::timeout(TICK, status.wake_scheduler.notified()).await;
        }
        tracing::info!("scheduler stopped");
    })
}

/// The Telegram channel, rebuilt only when setup changes (the HTTP client is not rebuilt every minute).
#[derive(Default)]
struct Telegram {
    target: Option<(String, String)>,
    notifier: Option<TelegramNotifier>,
}

impl Telegram {
    fn refresh(&mut self, db: &Database) {
        let target = db.telegram_target().unwrap_or_default();
        if target != self.target {
            self.notifier = crate::commands::settings::telegram_notifier(db)
                .ok()
                .flatten();
            self.target = target;
        }
    }

    fn channel(&self) -> Option<&dyn Notifier> {
        self.notifier.as_ref().map(|n| n as &dyn Notifier)
    }
}

async fn deliver(
    watch: &Watch,
    db: &Database,
    desktop: &DesktopNotifier,
    telegram: Option<&dyn Notifier>,
) {
    let settings = match db.settings() {
        Ok(s) => s,
        Err(e) => return tracing::error!(message = %e, "notifier: settings unreadable"),
    };
    let mut channels: Vec<&dyn Notifier> = Vec::new();
    if settings.desktop_notifications {
        channels.push(desktop);
    }
    channels.extend(telegram);
    let hour = jiff::ZonedDateTime::now().hour();
    let quiet = settings.quiet_hours && u8::try_from(hour).is_ok_and(is_quiet_hour);
    match watch.deliver_alerts(&channels, quiet).await {
        Ok(0) => {}
        Ok(sent) => tracing::info!(sent, "alerts delivered"),
        Err(e) => tracing::error!(code = e.code(), message = %e, "delivery failed"),
    }
}
