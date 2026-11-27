//! Stores: health per host, and the user's hand on the circuit breaker.

use storage_sqlite::StoreView;
use tauri::State;

use crate::{error::CmdResult, state::AppState};

#[tauri::command]
pub fn list_stores(state: State<'_, AppState>) -> CmdResult<Vec<StoreView>> {
    Ok(state.db.stores(state.now())?)
}

#[tauri::command]
pub fn retry_store(state: State<'_, AppState>, host: String) -> CmdResult<()> {
    Ok(state.watch.retry_store(&host)?)
}

#[tauri::command]
pub fn pause_store(state: State<'_, AppState>, host: String) -> CmdResult<()> {
    Ok(state.watch.pause_store(&host)?)
}
