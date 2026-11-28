//! Items: list, detail, preview, add, check, pause, archive, bought, goals.

use serde::{Deserialize, Serialize};
use storage_sqlite::{ItemDetail, ItemSummary};
use tauri::State;
use watch::{AlertRule, CheckOutcome, NewItem, Preview, ProductLink, WatchError};

use crate::{error::CmdResult, state::AppState};

/// `LinkPreview` in `types.ts`.
#[derive(Debug, Serialize)]
#[serde(untagged, rename_all_fields = "camelCase")]
pub enum LinkPreviewDto {
    Read {
        ok: bool,
        url: String,
        host: String,
        store: String,
        name: String,
        price: i64,
        suggested_target: i64,
    },
    Failed {
        ok: bool,
        url: String,
        reason: &'static str,
    },
}

impl LinkPreviewDto {
    fn invalid(url: String) -> Self {
        Self::Failed {
            ok: false,
            url,
            reason: "invalid_link",
        }
    }
}

impl From<&Preview> for LinkPreviewDto {
    fn from(p: &Preview) -> Self {
        let url = p.link.url.clone();
        match &p.outcome {
            CheckOutcome::Read { price, listing, .. } => Self::Read {
                ok: true,
                url,
                host: p.link.host.clone(),
                store: p.store.clone(),
                name: listing.title.clone().unwrap_or_else(|| p.store.clone()),
                price: price.minor,
                // 10% below today, in whole reais (docs/SCREENS.md, "Add item").
                suggested_target: price.minor * 9 / 10 / 100 * 100,
            },
            other => Self::Failed {
                ok: false,
                url,
                reason: match other {
                    CheckOutcome::Blocked { signal }
                        if signal == source_store::UNSUPPORTED_STORE =>
                    {
                        "unsupported"
                    }
                    CheckOutcome::Blocked { .. } => "blocked",
                    CheckOutcome::OutOfStock(_) => "out_of_stock",
                    CheckOutcome::Gone => "gone",
                    CheckOutcome::Network => "network",
                    CheckOutcome::Read { .. } | CheckOutcome::PriceNotFound(_) => "price_not_found",
                },
            },
        }
    }
}

/// `AddItemInput` in `types.ts`.
#[derive(Debug, Deserialize)]
pub struct AddItemInput {
    url: String,
    name: String,
    target: Option<i64>,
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
pub async fn preview_link(state: State<'_, AppState>, url: String) -> CmdResult<LinkPreviewDto> {
    let preview = match state.watch.preview_link(&url).await {
        Ok(p) => p,
        Err(WatchError::InvalidLink) => return Ok(LinkPreviewDto::invalid(url)),
        Err(e) => return Err(e.into()),
    };
    let dto = LinkPreviewDto::from(&preview);
    state.remember_preview(preview);
    Ok(dto)
}

#[tauri::command]
pub async fn add_item(state: State<'_, AppState>, input: AddItemInput) -> CmdResult<ItemSummary> {
    let interval_minutes = i64::from(state.db.settings()?.check_interval_hours) * 60;
    let preview = ProductLink::parse(&input.url).and_then(|l| state.take_preview(&l.url));
    let item = NewItem {
        url: input.url,
        name: input.name,
        target_minor: input.target,
        interval_minutes,
    };
    let id = state.watch.add_item(item, preview).await?;
    // Other stores are searched right after, in the background; the item page refreshes when results arrive.
    let (watch, item_id) = (state.watch.clone(), id.clone());
    tauri::async_runtime::spawn(async move {
        if let Err(e) = watch.find_offers(&item_id).await {
            tracing::warn!(code = e.code(), "search after add failed");
        }
    });
    summary(&state, &id)
}

/// A new store taught the item a barcode or model code: search the other stores again in the background, with it.
fn search_again_if(state: &State<'_, AppState>, id: &str, learned: bool) {
    if !learned {
        return;
    }
    let (watch, item_id) = (state.watch.clone(), id.to_owned());
    tauri::async_runtime::spawn(async move {
        if let Err(e) = watch.find_offers(&item_id).await {
            tracing::warn!(code = e.code(), "search after learning failed");
        }
    });
}

/// Searches the other stores now ("Procurar em outras lojas"). Returns the item page with the results.
#[tauri::command]
pub async fn find_offers(state: State<'_, AppState>, id: String) -> CmdResult<ItemDetail> {
    state.watch.find_offers(&id).await?;
    get_item(state, id)
}

/// Watches a found candidate (its page is read first). Returns the item page.
#[tauri::command]
pub async fn accept_candidate(
    state: State<'_, AppState>,
    id: String,
    candidate_id: String,
) -> CmdResult<ItemDetail> {
    let added = state.watch.accept_candidate(&id, &candidate_id).await?;
    search_again_if(&state, &id, added.learned);
    get_item(state, id)
}

/// Discards a candidate for good. Returns the item page.
#[tauri::command]
pub fn reject_candidate(
    state: State<'_, AppState>,
    id: String,
    candidate_id: String,
) -> CmdResult<ItemDetail> {
    state.watch.reject_candidate(&id, &candidate_id)?;
    get_item(state, id)
}

/// Adds another store's link to an item (read first, saved only with a price), or, with a typed price, a store
/// that is not read at all. Returns the item page.
#[tauri::command]
pub async fn add_offer(
    state: State<'_, AppState>,
    id: String,
    url: String,
    price_minor: Option<i64>,
) -> CmdResult<ItemDetail> {
    if let Some(price) = price_minor {
        state.watch.add_manual_offer(&id, &url, price)?;
        return get_item(state, id);
    }
    let preview = ProductLink::parse(&url).and_then(|l| state.take_preview(&l.url));
    let added = state.watch.add_offer(&id, &url, preview).await?;
    search_again_if(&state, &id, added.learned);
    get_item(state, id)
}

/// Stops checking one store of an item (history kept). Returns the item page.
#[tauri::command]
pub fn drop_offer(
    state: State<'_, AppState>,
    id: String,
    offer_id: String,
) -> CmdResult<ItemDetail> {
    state.watch.drop_offer(&id, &offer_id)?;
    get_item(state, id)
}

/// Records a price the user typed for one store. Returns the item page.
#[tauri::command]
pub fn set_offer_price(
    state: State<'_, AppState>,
    id: String,
    offer_id: String,
    price_minor: i64,
) -> CmdResult<ItemDetail> {
    state.watch.set_manual_price(&id, &offer_id, price_minor)?;
    get_item(state, id)
}

/// Keeps the shipping the person typed for one store (`None` clears it). Returns the item page.
#[tauri::command]
pub fn set_offer_shipping(
    state: State<'_, AppState>,
    id: String,
    offer_id: String,
    shipping_minor: Option<i64>,
) -> CmdResult<ItemDetail> {
    if shipping_minor.is_some_and(|s| s < 0) {
        return Err(WatchError::InvalidInput("shipping").into());
    }
    state.db.set_offer_shipping(&offer_id, shipping_minor)?;
    get_item(state, id)
}

/// A store to search by hand (`ManualSearch` in `types.ts`).
#[derive(Debug, Serialize)]
pub struct ManualSearchDto {
    host: String,
    store: String,
}

/// The stores Baixou cannot search itself and the item is not in: the person searches them in the browser.
#[tauri::command]
pub fn manual_searches(state: State<'_, AppState>, id: String) -> CmdResult<Vec<ManualSearchDto>> {
    Ok(state
        .watch
        .manual_searches(&id)?
        .into_iter()
        .map(|m| ManualSearchDto {
            host: m.host,
            store: m.store,
        })
        .collect())
}

/// Opens one of those stores' search page for the item. The URL is built here from the item's name, never taken
/// from the webview.
#[tauri::command]
pub fn open_manual_search(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    host: String,
) -> CmdResult<()> {
    use tauri_plugin_opener::OpenerExt;
    let found = state
        .watch
        .manual_searches(&id)?
        .into_iter()
        .find(|m| m.host == host)
        .ok_or(WatchError::NotFound)?;
    app.opener()
        .open_url(found.url, None::<&str>)
        .map_err(|e| crate::error::AppError::new("internal", e.to_string()))?;
    Ok(())
}

#[tauri::command]
pub async fn check_now(state: State<'_, AppState>, id: String) -> CmdResult<ItemSummary> {
    state.watch.check_item(&id).await?;
    summary(&state, &id)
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

fn summary(state: &AppState, id: &str) -> CmdResult<ItemSummary> {
    state
        .db
        .item_detail(id, state.now())?
        .map(|d| d.summary)
        .ok_or_else(|| WatchError::NotFound.into())
}

#[cfg(test)]
mod tests {
    use kernel::Money;
    use watch::Listing;

    use super::*;

    fn preview(outcome: CheckOutcome) -> Preview {
        Preview {
            link: ProductLink::parse("https://www.kabum.com.br/produto/1/ps5")
                .unwrap_or_else(|| panic!("link")),
            store: "Kabum".into(),
            outcome,
            rung: 1,
            duration_ms: 1,
            at: 0,
        }
    }

    #[test]
    fn previews_serialise_to_the_frontend_contract() {
        let read = CheckOutcome::Read {
            price: Money::new(428_950, "BRL"),
            list_price: None,
            listing: Listing {
                title: Some("PS5".into()),
                ..Listing::default()
            },
        };
        let json = serde_json::to_value(LinkPreviewDto::from(&preview(read))).unwrap_or_default();
        assert_eq!(json["ok"], true);
        assert_eq!(json["store"], "Kabum");
        assert_eq!(json["suggestedTarget"], 386_000);
        let gone = serde_json::to_value(LinkPreviewDto::from(&preview(CheckOutcome::Gone)))
            .unwrap_or_default();
        assert_eq!(
            gone,
            serde_json::json!({ "ok": false, "url": "https://www.kabum.com.br/produto/1/ps5", "reason": "gone" })
        );
    }
}
