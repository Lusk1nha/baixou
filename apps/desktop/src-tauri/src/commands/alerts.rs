//! Alerts feed.

use storage_sqlite::AlertView;
use tauri::State;

use crate::{error::CmdResult, state::AppState};

#[tauri::command]
pub fn list_alerts(state: State<'_, AppState>) -> CmdResult<Vec<AlertView>> {
    Ok(state.db.alerts_feed()?)
}

#[tauri::command]
pub fn mark_alerts_seen(state: State<'_, AppState>) -> CmdResult<()> {
    Ok(state.watch.mark_alerts_seen()?)
}
