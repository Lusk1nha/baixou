//! Settings, Telegram, test notification, diagnostics. Settings changes that act on the world (interval, autostart)
//! are applied here, right after saving.

use serde::Serialize;
use storage_sqlite::{Diagnostics, Settings};
use tauri::{AppHandle, State};
use tauri_plugin_autostart::ManagerExt;
use watch::WatchError;

use crate::{
    background::DesktopNotifier,
    error::{AppError, CmdResult},
    state::AppState,
};

/// `Settings` in `types.ts`: what is saved, whether Telegram is configured (never the token), and the real
/// autostart state from the OS.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    #[serde(flatten)]
    settings: Settings,
    telegram_configured: bool,
}

fn settings_dto(app: &AppHandle, state: &AppState) -> CmdResult<SettingsDto> {
    let mut settings = state.db.settings()?;
    settings.start_with_system = app.autolaunch().is_enabled().unwrap_or(false);
    Ok(SettingsDto {
        settings,
        telegram_configured: state.db.telegram_configured()?,
    })
}

#[tauri::command]
pub fn get_settings(app: AppHandle, state: State<'_, AppState>) -> CmdResult<SettingsDto> {
    settings_dto(&app, &state)
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: Settings,
) -> CmdResult<SettingsDto> {
    let before = state.db.settings()?;
    let settings = settings.normalised();
    state.db.save_settings(&settings)?;
    if settings.check_interval_hours != before.check_interval_hours {
        state
            .watch
            .change_check_interval(settings.check_interval_hours)?;
    }
    let autostart = app.autolaunch();
    if autostart.is_enabled().unwrap_or(false) != settings.start_with_system {
        let applied = if settings.start_with_system {
            autostart.enable()
        } else {
            autostart.disable()
        };
        applied.map_err(|e| AppError::new("settings.autostart_failed", e.to_string()))?;
    }
    settings_dto(&app, &state)
}

#[tauri::command]
pub fn save_telegram(state: State<'_, AppState>, token: String, chat_id: String) -> CmdResult<()> {
    if token.trim().is_empty() || chat_id.trim().is_empty() {
        return Err(WatchError::InvalidInput("telegram").into());
    }
    Ok(state.db.save_telegram(token.trim(), chat_id.trim())?)
}

/// Sends a sample alert through one channel: `desktop` now, `telegram` with Phase 5.
#[tauri::command]
pub async fn send_test_notification(
    app: AppHandle,
    state: State<'_, AppState>,
    channel: String,
) -> CmdResult<()> {
    match channel.as_str() {
        "desktop" => Ok(state
            .watch
            .test_notification(&DesktopNotifier::new(app))
            .await?),
        _ => Err(AppError::new(
            "notify.unavailable",
            "telegram arrives in phase 5",
        )),
    }
}

#[tauri::command]
pub fn get_diagnostics(state: State<'_, AppState>) -> CmdResult<Diagnostics> {
    let mut diagnostics = state.db.diagnostics()?;
    diagnostics.online = state.status.online();
    if let Some(at) = state.status.last_run_at() {
        diagnostics.last_run_at = Some(kernel::iso_utc(at));
    }
    Ok(diagnostics)
}
