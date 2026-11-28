//! Settings, Telegram and AI judge setup, test notification, diagnostics. Settings changes that act on the world (interval, autostart)
//! are applied here, right after saving.

use std::sync::Arc;

use judge_llm::{Example, JudgeError, LlmJudge};
use kernel::BoxFuture;
use notify_telegram::{Bot, TelegramError, TelegramNotifier};
use serde::Serialize;
use storage_sqlite::{Database, Diagnostics, JudgeSetup, Settings, TelegramSetup};
use tauri::{AppHandle, State};
use tauri_plugin_autostart::ManagerExt;
use watch::{
    Candidate, CheckOutcome, ManualSearch, MatchJudge, Opinion, PriceSource, ProductLink,
    SearchOutcome, SearchQuery, Seed, WatchError,
};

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
    judge: JudgeSetup,
}

fn settings_dto(app: &AppHandle, state: &AppState) -> CmdResult<SettingsDto> {
    let mut settings = state.db.settings()?;
    settings.start_with_system = app.autolaunch().is_enabled().unwrap_or(false);
    Ok(SettingsDto {
        settings,
        telegram: state.db.telegram()?,
        judge: state.db.judge()?,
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

/// AI judge setup step 1: the endpoint answers and lists its chat models (an empty key means none).
#[tauri::command]
pub async fn list_judge_models(endpoint: String, key: Option<String>) -> CmdResult<Vec<String>> {
    Ok(LlmJudge::new(&endpoint, "", key.as_deref())?
        .models()
        .await?)
}

/// AI judge setup step 2: the chosen model must still be offered; then the judge is on.
#[tauri::command]
pub async fn enable_judge(
    state: State<'_, AppState>,
    endpoint: String,
    model: String,
    key: Option<String>,
) -> CmdResult<JudgeSetup> {
    let key = key.map(|k| k.trim().to_owned()).filter(|k| !k.is_empty());
    let models = LlmJudge::new(&endpoint, &model, key.as_deref())?
        .models()
        .await?;
    if !models.contains(&model) {
        return Err(JudgeError::NotFound.into());
    }
    let endpoint = endpoint.trim().trim_end_matches('/');
    state.db.save_judge(endpoint, &model, key.as_deref())?;
    Ok(state.db.judge()?)
}

#[tauri::command]
pub fn disable_judge(state: State<'_, AppState>) -> CmdResult<JudgeSetup> {
    state.db.disable_judge()?;
    Ok(state.db.judge()?)
}

/// The `MatchJudge` port over the saved setup, read on every question so turning it on or off in Settings applies
/// to the next search without a restart.
pub struct SavedJudge(pub Arc<Database>);

/// How many of the person's accepts and discards the judge sees as examples (D30): enough to learn their taste, few
/// enough for a small local model's context and speed.
const JUDGE_EXAMPLES_PER_SIDE: usize = 3;

impl MatchJudge for SavedJudge {
    fn opinion<'a>(
        &'a self,
        seed: Seed<'a>,
        candidate: &'a Candidate,
    ) -> BoxFuture<'a, Option<Opinion>> {
        Box::pin(async move {
            let target = self.0.judge_target().ok().flatten()?;
            let examples = self
                .0
                .judge_examples(JUDGE_EXAMPLES_PER_SIDE)
                .unwrap_or_default()
                .into_iter()
                .map(|(watched, result, same)| Example {
                    watched,
                    result,
                    same,
                })
                .collect();
            let judge = LlmJudge::new(&target.endpoint, &target.model, target.key.as_deref())
                .ok()?
                .with_examples(examples);
            judge.opinion(seed, candidate).await
        })
    }
}

/// The Pelando host: searched for candidates and offered as a button only while the setting is on (D29).
const PELANDO: &str = "pelando.com.br";

/// A `PriceSource` that hides Pelando while Settings has it off, read on every call like [`SavedJudge`] so the switch
/// applies to the next search and the next item page without a restart.
pub struct PelandoSwitch<S> {
    inner: S,
    db: Arc<Database>,
}

impl<S> PelandoSwitch<S> {
    /// Wraps `inner`.
    pub const fn new(inner: S, db: Arc<Database>) -> Self {
        Self { inner, db }
    }

    fn on(&self) -> bool {
        self.db.settings().is_ok_and(|s| s.pelando)
    }
}

impl<S: PriceSource> PriceSource for PelandoSwitch<S> {
    fn max_rung(&self) -> u8 {
        self.inner.max_rung()
    }

    fn store_name(&self, link: &ProductLink) -> String {
        self.inner.store_name(link)
    }

    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome> {
        self.inner.fetch(url, rung)
    }

    fn search_hosts(&self) -> Vec<String> {
        let mut hosts = self.inner.search_hosts();
        if !self.on() {
            hosts.retain(|h| h != PELANDO);
        }
        hosts
    }

    fn can_search(&self, host: &str) -> bool {
        (host != PELANDO || self.on()) && self.inner.can_search(host)
    }

    fn manual_searches(&self, text: &str) -> Vec<ManualSearch> {
        let mut found = self.inner.manual_searches(text);
        if !self.on() {
            found.retain(|m| m.host != PELANDO);
        }
        found
    }

    fn search<'a>(
        &'a self,
        host: &'a str,
        query: &'a SearchQuery,
        rung: u8,
    ) -> BoxFuture<'a, SearchOutcome> {
        self.inner.search(host, query, rung)
    }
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

/// Empties the product picture cache (Settings → Sistema). They come back on their own unless the setting is off.
#[tauri::command]
pub fn clear_image_cache(state: State<'_, AppState>) -> CmdResult<()> {
    Ok(state.db.clear_images()?)
}

/// The cached picture of an item as raw bytes (no JSON: a base64 round trip would cost a third more). Empty when
/// there is none, and the list keeps its icon.
#[tauri::command]
pub fn product_image(state: State<'_, AppState>, id: String) -> CmdResult<tauri::ipc::Response> {
    let bytes = state
        .db
        .image(&id)?
        .map(|(_, bytes)| bytes)
        .unwrap_or_default();
    Ok(tauri::ipc::Response::new(bytes))
}

/// Writes a backup of everything (without the Telegram token and the AI key) to the Downloads folder and shows it
/// there. Returns the file's path.
#[tauri::command]
pub fn export_backup(app: AppHandle, state: State<'_, AppState>) -> CmdResult<String> {
    use tauri::Manager;
    use tauri_plugin_opener::OpenerExt;
    let dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| AppError::new("internal", e.to_string()))?;
    let now = jiff::ZonedDateTime::now();
    let file = dir.join(format!(
        "baixou-backup-{}.sqlite",
        now.strftime("%Y%m%d-%H%M%S")
    ));
    state.db.export_backup(&file)?;
    let _ = app.opener().reveal_item_in_dir(&file);
    Ok(file.to_string_lossy().into_owned())
}

/// Money in a spreadsheet: `3379,90` (pt-BR decimal comma, two digits; every currency the app reads has two).
fn money(minor: i64) -> String {
    format!("{},{:02}", minor / 100, minor.abs() % 100)
}

/// One CSV field: quoted when it holds the separator, a quote or a line break.
fn field(text: &str) -> String {
    if text.contains([';', '"', '\n', '\r']) {
        format!("\"{}\"", text.replace('"', "\"\""))
    } else {
        text.to_owned()
    }
}

/// The price history as a CSV Excel and LibreOffice open in pt-BR: BOM, `;` separator, decimal comma, local time.
fn history_csv(rows: &[storage_sqlite::HistoryRow]) -> String {
    let mut out = String::from("\u{feff}Produto;Loja;Data;Preço;Preço de tabela;Moeda\r\n");
    for r in rows {
        let when = jiff::Timestamp::from_millisecond(r.observed_at)
            .map(|t| {
                t.to_zoned_datetime(jiff::tz::TimeZone::system())
                    .strftime("%Y-%m-%d %H:%M")
                    .to_string()
            })
            .unwrap_or_default();
        let list = r.list_minor.map(money).unwrap_or_default();
        out.push_str(&format!(
            "{};{};{};{};{};{}\r\n",
            field(&r.name),
            field(&r.host),
            when,
            money(r.price_minor),
            list,
            field(&r.currency)
        ));
    }
    out
}

/// Writes every price reading to a CSV in the Downloads folder and shows it there. Returns the file's path.
#[tauri::command]
pub fn export_history_csv(app: AppHandle, state: State<'_, AppState>) -> CmdResult<String> {
    use tauri::Manager;
    use tauri_plugin_opener::OpenerExt;
    let dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| AppError::new("internal", e.to_string()))?;
    let file = dir.join(format!(
        "baixou-precos-{}.csv",
        jiff::ZonedDateTime::now().strftime("%Y%m%d-%H%M%S")
    ));
    std::fs::write(&file, history_csv(&state.db.history_rows()?))
        .map_err(|e| AppError::new("internal", e.to_string()))?;
    let _ = app.opener().reveal_item_in_dir(&file);
    Ok(file.to_string_lossy().into_owned())
}

#[cfg(test)]
mod csv_tests {
    use super::*;

    #[test]
    fn csv_has_bom_decimal_comma_and_quotes_what_needs_it() {
        let row = storage_sqlite::HistoryRow {
            name: "TV 55\" ; \"OLED\"".into(),
            host: "kabum.com.br".into(),
            observed_at: 0,
            price_minor: 337_990,
            list_minor: None,
            currency: "BRL".into(),
        };
        let csv = history_csv(&[row]);
        assert!(csv.starts_with("\u{feff}Produto;"));
        assert!(csv.contains("\"TV 55\"\" ; \"\"OLED\"\"\";kabum.com.br;"));
        assert!(csv.contains(";3379,90;;BRL\r\n"));
        assert_eq!(money(5), "0,05");
    }
}

/// "Apagar tudo": stops the background work, empties the database (the data as it was stays next to it, without the
/// secrets: `Database::reset_all`), turns the OS autostart off and forgets the window size. The screen then clears
/// what the webview keeps (theme, name, tour) and calls `restart_app`.
#[tauri::command]
pub async fn reset_app_data(app: AppHandle, state: State<'_, AppState>) -> CmdResult<()> {
    use tauri::Manager;
    crate::tray::stop_background(&app).await;
    state.db.reset_all()?;
    let _ = app.autolaunch().disable();
    if let Ok(dir) = app.path().app_config_dir() {
        let _ = std::fs::remove_file(dir.join(".window-state.json"));
    }
    Ok(())
}

/// Starts the app again (after a reset the next start is a clean install).
#[tauri::command]
pub fn restart_app(app: AppHandle) {
    app.restart()
}

/// Replaces everything with a backup file the person points at. The data as it was is kept next to the database.
#[tauri::command]
pub fn import_backup(state: State<'_, AppState>, path: String) -> CmdResult<()> {
    let path = std::path::PathBuf::from(path.trim());
    Ok(state.db.import_backup(&path)?)
}
