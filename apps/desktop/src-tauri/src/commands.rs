//! IPC commands: one per `Gateway` method (`src/shared/gateway/types.ts`). Thin: parse, call a use case or a query.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use kernel::Clock;
use serde_json::{Value, json};
use storage_sqlite::{
    AlertView, Database, Diagnostics, ItemDetail, ItemSummary, Settings, StoreView,
};
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use watch::{AlertRule, CheckOutcome, NewItem, Preview, Watch, WatchError};

use crate::error::{AppError, CmdResult};

/// A preview is reused by "add" for this long, so adding right after previewing costs no second request.
const PREVIEW_TTL_MS: i64 = 10 * 60 * 1000;

pub struct AppState {
    pub watch: Watch,
    pub db: Arc<Database>,
    pub clock: Arc<dyn Clock>,
    pub previews: Mutex<HashMap<String, Preview>>,
}

impl AppState {
    fn now(&self) -> i64 {
        self.clock.now_ms()
    }

    fn summary(&self, id: &str) -> CmdResult<ItemSummary> {
        self.db
            .item_detail(id, self.now())?
            .map(|d| d.summary)
            .ok_or_else(|| WatchError::NotFound.into())
    }
}

#[tauri::command]
pub fn list_items(state: State<'_, AppState>) -> CmdResult<Vec<ItemSummary>> {
    Ok(state.db.watchlist(state.now())?)
}

#[tauri::command]
pub fn get_item(state: State<'_, AppState>, id: String) -> CmdResult<ItemDetail> {
    state
        .db
        .item_detail(&id, state.now())?
        .ok_or_else(|| WatchError::NotFound.into())
}

#[tauri::command]
pub async fn preview_link(state: State<'_, AppState>, url: String) -> CmdResult<Value> {
    let preview = match state.watch.preview_link(&url).await {
        Ok(p) => p,
        Err(WatchError::InvalidLink) => {
            return Ok(json!({ "ok": false, "url": url, "reason": "invalid_link" }));
        }
        Err(e) => return Err(e.into()),
    };
    let link_url = preview.link.url.clone();
    let reply = match &preview.outcome {
        CheckOutcome::Read { price, listing, .. } => json!({
            "ok": true,
            "url": link_url,
            "host": preview.link.host,
            "name": listing.title.clone().unwrap_or_else(|| preview.link.host.clone()),
            "price": price.minor,
            // 10% below today, in whole reais (docs/SCREENS.md, "Add item").
            "suggestedTarget": price.minor * 9 / 10 / 100 * 100,
        }),
        other => json!({ "ok": false, "url": link_url, "reason": reason(other) }),
    };
    state
        .previews
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .insert(link_url, preview);
    Ok(reply)
}

fn reason(outcome: &CheckOutcome) -> &'static str {
    match outcome {
        CheckOutcome::Read { .. } | CheckOutcome::PriceNotFound(_) => "price_not_found",
        CheckOutcome::Blocked { .. } => "blocked",
        CheckOutcome::OutOfStock(_) => "out_of_stock",
        CheckOutcome::Gone => "gone",
        CheckOutcome::Network => "network",
    }
}

#[tauri::command]
pub async fn add_item(state: State<'_, AppState>, input: Value) -> CmdResult<ItemSummary> {
    let url = input["url"].as_str().unwrap_or_default().to_owned();
    let name = input["name"].as_str().unwrap_or_default().to_owned();
    let target_minor = input["target"].as_i64();
    let interval_minutes = i64::from(state.db.settings()?.check_interval_hours) * 60;
    let now = state.now();
    let canonical = watch::ProductLink::parse(&url)
        .map(|l| l.url)
        .unwrap_or_default();
    let preview = state
        .previews
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .remove(&canonical)
        .filter(|p| now - p.at < PREVIEW_TTL_MS);
    let id = state
        .watch
        .add_item(
            NewItem {
                url,
                name,
                target_minor,
                interval_minutes,
            },
            preview,
        )
        .await?;
    state.summary(&id)
}

#[tauri::command]
pub async fn check_now(state: State<'_, AppState>, id: String) -> CmdResult<ItemSummary> {
    state.watch.check_item(&id).await?;
    state.summary(&id)
}

#[tauri::command]
pub fn set_paused(state: State<'_, AppState>, id: String, paused: bool) -> CmdResult<()> {
    Ok(state.watch.set_paused(&id, paused)?)
}

#[tauri::command]
pub fn archive_item(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    Ok(state.watch.archive_item(&id)?)
}

#[tauri::command]
pub fn mark_bought(state: State<'_, AppState>, id: String, price_paid: i64) -> CmdResult<()> {
    Ok(state.watch.mark_bought(&id, price_paid)?)
}

#[tauri::command]
pub fn update_rules(
    state: State<'_, AppState>,
    id: String,
    rules: Vec<AlertRule>,
) -> CmdResult<()> {
    Ok(state.watch.update_rules(&id, rules)?)
}

#[tauri::command]
pub fn list_alerts(state: State<'_, AppState>) -> CmdResult<Vec<AlertView>> {
    Ok(state.db.alerts_feed()?)
}

#[tauri::command]
pub fn mark_alerts_seen(state: State<'_, AppState>) -> CmdResult<()> {
    Ok(state.watch.mark_alerts_seen()?)
}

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

fn settings_view(db: &Database) -> CmdResult<Value> {
    let mut view = serde_json::to_value(db.settings()?)
        .map_err(|e| AppError::new("internal", e.to_string()))?;
    view["telegramConfigured"] = json!(db.telegram_configured()?);
    Ok(view)
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> CmdResult<Value> {
    settings_view(&state.db)
}

#[tauri::command]
pub fn update_settings(state: State<'_, AppState>, settings: Settings) -> CmdResult<Value> {
    state.db.save_settings(&settings)?;
    settings_view(&state.db)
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

/// Opens a store page in the default browser: only a link stored on an item or just previewed, never any URL the
/// webview asks for.
#[tauri::command]
pub fn open_page(app: AppHandle, state: State<'_, AppState>, url: String) -> CmdResult<()> {
    let link = watch::ProductLink::parse(&url).ok_or(WatchError::InvalidLink)?;
    let previewed = state
        .previews
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .contains_key(&link.url);
    if !previewed && !state.db.is_offer_url(&link.url)? {
        return Err(WatchError::NotFound.into());
    }
    app.opener()
        .open_url(link.url, None::<&str>)
        .map_err(|e| AppError::new("internal", e.to_string()))
}
