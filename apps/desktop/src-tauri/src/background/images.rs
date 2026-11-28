//! Product pictures: one download a minute for the next item that has a picture address and no cached picture.
//! Small and slow on purpose: a personal list needs a handful of pictures, and the shops see one more request.

use std::time::Duration;

use storage_sqlite::Database;
use tauri::AppHandle;

use super::events::notify_changed;

/// A bigger picture is not worth the space in the database; the list shows it at 44 px.
const MAX_BYTES: usize = 600 * 1024;

/// Fetches the next missing picture (or records that it cannot be had), if the setting is on.
pub async fn fetch_next(app: &AppHandle, db: &Database, now_ms: i64) {
    if !db.settings().is_ok_and(|s| s.product_images) {
        return;
    }
    let Ok(Some((id, url))) = db.next_missing_image() else {
        return;
    };
    let (mime, bytes) = download(&url).await.unwrap_or_default();
    match db.save_image(&id, &mime, &bytes, now_ms) {
        Ok(()) if !bytes.is_empty() => notify_changed(app, &id),
        Ok(()) => {}
        Err(e) => tracing::warn!(code = e.code(), "image not saved"),
    }
}

/// `(mime, bytes)` of an https picture, or `None` for anything else (not https, not an image, too big, an error).
async fn download(url: &str) -> Option<(String, Vec<u8>)> {
    if !url.starts_with("https://") {
        return None;
    }
    let client = wreq::Client::builder()
        .user_agent("Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0")
        .timeout(Duration::from_secs(15))
        .build()
        .ok()?;
    let response = client.get(url).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    let mime = response
        .headers()
        .get("content-type")?
        .to_str()
        .ok()?
        .split(';')
        .next()?
        .trim()
        .to_ascii_lowercase();
    let bytes = response.bytes().await.ok()?;
    is_picture(&mime, bytes.len()).then(|| (mime, bytes.to_vec()))
}

/// A raster picture of a sane size. SVG is left out: it can carry script.
fn is_picture(mime: &str, len: usize) -> bool {
    matches!(
        mime,
        "image/jpeg" | "image/png" | "image/webp" | "image/avif" | "image/gif"
    ) && (1..=MAX_BYTES).contains(&len)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_small_raster_pictures_are_kept() {
        assert!(is_picture("image/jpeg", 40_000));
        assert!(!is_picture("image/svg+xml", 1_000));
        assert!(!is_picture("text/html", 1_000));
        assert!(!is_picture("image/png", 0));
        assert!(!is_picture("image/png", MAX_BYTES + 1));
    }
}
