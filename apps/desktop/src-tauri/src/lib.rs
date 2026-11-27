//! Composition root of the desktop app: builds every adapter once, injects them into the `Watch` facade, and
//! exposes use cases and queries as IPC commands (`commands/`). The scheduler and the tray arrive in Phase 4.

mod commands;
mod error;
mod logs;
mod state;

use std::{path::PathBuf, sync::Arc};

use kernel::SystemClock;
use source_store::StoreSource;
use storage_sqlite::Database;
use tauri::Manager;
use watch::{Polite, Watch};

use commands::{alerts, items, pages, settings, stores};
use state::AppState;

fn data_dir(app: &tauri::App) -> Result<PathBuf, Box<dyn std::error::Error>> {
    // BAIXOU_DATA_DIR overrides the OS location for dev runs and tests (docs/ENVIRONMENT.md).
    match std::env::var_os("BAIXOU_DATA_DIR") {
        Some(dir) => Ok(PathBuf::from(dir)),
        None => Ok(app.path().app_data_dir()?),
    }
}

/// Wires the adapters behind the ports.
fn compose(app: &tauri::App) -> Result<AppState, Box<dyn std::error::Error>> {
    let dir = data_dir(app)?;
    app.manage(logs::init(&dir));
    tracing::info!(version = env!("CARGO_PKG_VERSION"), data_dir = %dir.display(), "starting");
    let db = Arc::new(Database::open(&dir.join("baixou.sqlite"))?);
    let source = Arc::new(Polite::new(StoreSource::new()?));
    let clock = Arc::new(SystemClock);
    let watch = Watch::new(db.clone(), source, clock.clone());
    Ok(AppState::new(watch, db, clock))
}

pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let state = compose(app)?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            items::list_items,
            items::get_item,
            items::preview_link,
            items::add_item,
            items::check_now,
            items::set_paused,
            items::archive_item,
            items::mark_bought,
            items::update_rules,
            alerts::list_alerts,
            alerts::mark_alerts_seen,
            stores::list_stores,
            stores::retry_store,
            stores::pause_store,
            settings::get_settings,
            settings::update_settings,
            settings::save_telegram,
            settings::send_test_notification,
            settings::get_diagnostics,
            pages::open_page,
        ])
        .run(tauri::generate_context!())
}
