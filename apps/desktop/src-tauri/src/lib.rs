//! Composition root of the desktop app: opens the database, wires the store source behind the politeness
//! decorator, and exposes the use cases and queries as commands. The scheduler and the tray arrive in Phase 4.

mod commands;
mod error;

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, Mutex},
};

use kernel::SystemClock;
use source_store::StoreSource;
use storage_sqlite::Database;
use tauri::Manager;
use watch::{Polite, Watch};

use commands::AppState;

fn data_dir(app: &tauri::App) -> Result<PathBuf, Box<dyn std::error::Error>> {
    // BAIXOU_DATA_DIR overrides the OS location for dev runs and tests (docs/ENVIRONMENT.md).
    match std::env::var_os("BAIXOU_DATA_DIR") {
        Some(dir) => Ok(PathBuf::from(dir)),
        None => Ok(app.path().app_data_dir()?),
    }
}

pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let db = Arc::new(Database::open(&data_dir(app)?.join("baixou.sqlite"))?);
            let source = Arc::new(Polite::new(StoreSource::new()?));
            let clock = Arc::new(SystemClock);
            let watch = Watch::new(db.clone(), source, clock.clone());
            app.manage(AppState {
                watch,
                db,
                clock,
                previews: Mutex::new(HashMap::new()),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_items,
            commands::get_item,
            commands::preview_link,
            commands::add_item,
            commands::check_now,
            commands::set_paused,
            commands::archive_item,
            commands::mark_bought,
            commands::update_rules,
            commands::list_alerts,
            commands::mark_alerts_seen,
            commands::list_stores,
            commands::retry_store,
            commands::pause_store,
            commands::get_settings,
            commands::update_settings,
            commands::save_telegram,
            commands::send_test_notification,
            commands::get_diagnostics,
            commands::open_page,
        ])
        .run(tauri::generate_context!())
}
