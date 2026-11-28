//! Settings, Telegram setup, test notification, diagnostics. Settings changes that act on the world (interval, autostart)
//! are applied here, right after saving.

use notify_telegram::{Bot, TelegramError, TelegramNotifier};
use serde::Serialize;
use storage_sqlite::{Database, Diagnostics, Settings, TelegramSetup};
use tauri::{AppHandle, State};
use tauri_plugin_autostart::ManagerExt;
use watch::WatchError;

use crate::{
    background::DesktopNotifier,
    error::{AppError, CmdResult},
    state::AppState,
    texts,
};

/// `Settings` in `types.ts`: what is saved, the Telegram setup (never the token), and the real autostart state
/// from the OS.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    #[serde(flatten)]
    settings: Settings,
    telegram: TelegramSetup,
}

fn settings_dto(app: &AppHandle, state: &AppState) -> CmdResult<SettingsDto> {
    let mut settings = state.db.settings()?;
    settings.start_with_system = app.autolaunch().is_enabled().unwrap_or(false);
    Ok(SettingsDto {
        settings,
        telegram: state.db.telegram()?,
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

/// Setup step 1: the pasted token must answer `getMe`; it is saved with its bot's name.
#[tauri::command]
pub async fn connect_telegram(
    state: State<'_, AppState>,
    token: String,
) -> CmdResult<TelegramSetup> {
    let bot = Bot::new(&token)?;
    let name = bot.username().await?;
    state.db.save_telegram_bot(token.trim(), &name)?;
    Ok(state.db.telegram()?)
}

/// Setup step 2: after the person writes to the bot, find that chat, greet it and save it.
#[tauri::command]
pub async fn find_telegram_chat(state: State<'_, AppState>) -> CmdResult<TelegramSetup> {
    let token = state
        .db
        .telegram_token()?
        .ok_or(TelegramError::Unauthorized)?;
    let bot = Bot::new(&token)?;
    let chat = bot.last_chat().await?;
    bot.send(&chat.id, texts::TELEGRAM_WELCOME).await?;
    state.db.save_telegram_chat(&chat.id, &chat.name)?;
    Ok(state.db.telegram()?)
}

#[tauri::command]
pub fn disconnect_telegram(state: State<'_, AppState>) -> CmdResult<TelegramSetup> {
    state.db.clear_telegram()?;
    Ok(state.db.telegram()?)
}

/// The Telegram channel when setup is complete.
pub fn telegram_notifier(db: &Database) -> CmdResult<Option<TelegramNotifier>> {
    let Some((token, chat_id)) = db.telegram_target()? else {
        return Ok(None);
    };
    Ok(Some(TelegramNotifier::new(
        Bot::new(&token)?,
        chat_id,
        texts::telegram,
    )))
}

/// Sends a sample alert through one channel.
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
        "telegram" => {
            let notifier = telegram_notifier(&state.db)?.ok_or(TelegramError::ChatNotFound)?;
            state
                .watch
                .test_notification(&notifier)
                .await
                .map_err(|e| match e {
                    WatchError::Notify(reason) => TelegramError::from_code(&reason).into(),
                    e => e.into(),
                })
        }
        _ => Err(WatchError::InvalidInput("channel").into()),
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
