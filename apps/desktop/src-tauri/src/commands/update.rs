//! "Is there a newer version?": one GET to GitHub's releases API, at most once a day (cached in memory). Installing is
//! a separate, explicit command: only an AppImage or a Windows install can replace itself (the signed `latest.json` of
//! the latest release, via the updater plugin); a package manager owns the other installs, and the person opens the
//! releases page (docs/ENVIRONMENT.md, D25).

use std::time::Duration;

use kernel::DAY_MS;
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;

use crate::{
    error::{AppError, CmdResult},
    state::AppState,
};

const LATEST_API: &str = "https://api.github.com/repos/Lusk1nha/baixou/releases/latest";
const RELEASES_PAGE: &str = "https://github.com/Lusk1nha/baixou/releases/latest";
const CURRENT: &str = env!("CARGO_PKG_VERSION");

/// A newer version than the one running.
#[derive(Debug, Clone, Serialize)]
pub struct AppUpdate {
    pub current: String,
    pub latest: String,
    /// This install can replace itself (AppImage, Windows); otherwise a package manager owns it.
    pub installable: bool,
}

/// How far the download is, sent as `app://update-progress` while `install_update` runs.
#[derive(Clone, Serialize)]
struct Progress {
    downloaded: u64,
    total: Option<u64>,
}

fn installable() -> bool {
    cfg!(windows) || std::env::var_os("APPIMAGE").is_some()
}

/// `Some` when GitHub's latest release is newer than this build. An unreachable GitHub is an error the screen
/// ignores; it is asked again on the next call, not remembered as "up to date".
#[tauri::command]
pub async fn check_update(state: State<'_, AppState>) -> CmdResult<Option<AppUpdate>> {
    let now = state.now();
    // Held across the request on purpose: two callers at once make one request.
    let mut cache = state.update.lock().await;
    if let Some((at, found)) = cache.as_ref()
        && now - at < DAY_MS
    {
        return Ok(found.clone());
    }
    let tag = latest_tag()
        .await
        .ok_or_else(|| AppError::new("update.unreachable", "github"))?;
    let found = newer(&tag, CURRENT).then(|| AppUpdate {
        current: CURRENT.to_owned(),
        latest: tag.trim_start_matches('v').to_owned(),
        installable: installable(),
    });
    *cache = Some((now, found.clone()));
    Ok(found)
}

/// Opens the releases page; the address is ours, never one the webview or GitHub's answer chose.
#[tauri::command]
pub fn open_update_page(app: AppHandle) -> CmdResult<()> {
    app.opener()
        .open_url(RELEASES_PAGE, None::<&str>)
        .map_err(|e| AppError::new("internal", e.to_string()))
}

/// Downloads the latest release's installer, checks its signature, stops the background work and installs it, then
/// restarts the app. Refuses on installs a package manager owns.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> CmdResult<()> {
    if !installable() {
        return Err(AppError::new("update.unsupported", "package install"));
    }
    let failed = |e: tauri_plugin_updater::Error| {
        tracing::warn!(error = %e, "update failed");
        AppError::new("update.failed", e.to_string())
    };
    let update = app
        .updater()
        .map_err(failed)?
        .check()
        .await
        .map_err(failed)?
        .ok_or_else(|| AppError::new("update.failed", "no signed update published yet"))?;
    let mut downloaded = 0u64;
    let bytes = update
        .download(
            |chunk, total| {
                downloaded += chunk as u64;
                let _ = app.emit("app://update-progress", Progress { downloaded, total });
            },
            || {},
        )
        .await
        .map_err(failed)?;
    crate::tray::stop_background(&app).await;
    update.install(bytes).map_err(failed)?;
    app.restart()
}

async fn latest_tag() -> Option<String> {
    let client = wreq::Client::builder()
        .user_agent("baixou")
        .timeout(Duration::from_secs(10))
        .build()
        .ok()?;
    let response = client
        .get(LATEST_API)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let body: serde_json::Value = serde_json::from_slice(&response.bytes().await.ok()?).ok()?;
    let tag = body.get("tag_name")?.as_str()?;
    // Only a plain `vX.Y.Z` is shown to the person: nothing else from the answer reaches the screen.
    version(tag).map(|[a, b, c]| format!("{a}.{b}.{c}"))
}

/// `1.2.3` or `v1.2.3`, nothing else (a pre-release or a stray text is not a version to announce).
fn version(text: &str) -> Option<[u64; 3]> {
    let mut parts = text.trim().trim_start_matches('v').split('.');
    let out = [
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
    ];
    parts.next().is_none().then_some(out)
}

/// Numeric, not alphabetical: 0.10.0 is newer than 0.9.9.
fn newer(latest: &str, current: &str) -> bool {
    matches!((version(latest), version(current)), (Some(l), Some(c)) if l > c)
}

#[cfg(test)]
mod tests {
    use super::newer;

    #[test]
    fn only_a_higher_plain_version_is_news() {
        assert!(newer("v0.1.1", "0.1.0"));
        assert!(newer("0.10.0", "0.9.9"), "numbers, not letters");
        assert!(newer("1.0.0", "0.99.99"));
        assert!(!newer("0.1.0", "0.1.0"), "same version");
        assert!(!newer("v0.0.9", "0.1.0"), "older release");
        assert!(
            !newer("0.2.0-rc1", "0.1.0"),
            "a pre-release is not announced"
        );
        assert!(!newer("0.2", "0.1.0") && !newer("latest", "0.1.0") && !newer("", "0.1.0"));
        assert!(!newer("1.0.0.0", "0.1.0"));
    }
}
