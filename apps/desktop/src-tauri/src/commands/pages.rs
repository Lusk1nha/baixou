//! Opening store pages in the default browser.

use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use watch::{ProductLink, WatchError};

use crate::{
    error::{AppError, CmdResult},
    state::AppState,
};

/// Opens the author's portfolio; the address is ours, never one the webview chose.
#[tauri::command]
pub fn open_author_page(app: AppHandle) -> CmdResult<()> {
    app.opener()
        .open_url("https://lucaspedro.dev", None::<&str>)
        .map_err(|e| AppError::new("internal", e.to_string()))
}

/// Opens a store page: only a link stored on an offer or a search result, or just previewed, never any URL the
/// webview asks for.
#[tauri::command]
pub fn open_page(app: AppHandle, state: State<'_, AppState>, url: String) -> CmdResult<()> {
    let link = ProductLink::parse(&url).ok_or(WatchError::InvalidLink)?;
    if !state.was_previewed(&link.url) && !state.db.is_offer_url(&link.url)? {
        return Err(WatchError::NotFound.into());
    }
    app.opener()
        .open_url(link.url, None::<&str>)
        .map_err(|e| AppError::new("internal", e.to_string()))
}
