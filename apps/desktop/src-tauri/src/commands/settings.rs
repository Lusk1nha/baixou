//! Settings, Telegram, test notification, diagnostics.

use serde::Serialize;
use storage_sqlite::{Database, Diagnostics, Settings};
use tauri::State;
use watch::WatchError;

use crate::{
    error::{AppError, CmdResult},
    state::AppState,
};

/// `Settings` in `types.ts`: what is saved plus whether Telegram is configured (never the token).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    #[serde(flatten)]
    settings: Settings,
    telegram_configured: bool,
}

fn settings_dto(db: &Database) -> CmdResult<SettingsDto> {
    Ok(SettingsDto {
        settings: db.settings()?,
        telegram_configured: db.telegram_configured()?,
    })
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> CmdResult<SettingsDto> {
    settings_dto(&state.db)
}

#[tauri::command]
pub fn update_settings(state: State<'_, AppState>, settings: Settings) -> CmdResult<SettingsDto> {
    state.db.save_settings(&settings)?;
    settings_dto(&state.db)
}

#[tauri::command]
pub fn save_telegram(state: State<'_, AppState>, token: String, chat_id: String) -> CmdResult<()> {
    if token.trim().is_empty() || chat_id.trim().is_empty() {
        return Err(WatchError::InvalidInput("telegram").into());
    }
    Ok(state.db.save_telegram(token.trim(), chat_id.trim())?)
}

#[tauri::command]
pub fn send_test_notification() -> CmdResult<()> {
    // Notifications arrive with the notifier task (Phase 4).
    Err(AppError::new(
        "notify.unavailable",
        "notifications arrive in phase 4",
    ))
}

#[tauri::command]
pub fn get_diagnostics(state: State<'_, AppState>) -> CmdResult<Diagnostics> {
    Ok(state.db.diagnostics()?)
}
