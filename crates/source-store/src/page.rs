//! The reading pipeline for one fetched page: HTTP status → redirects → generic bot challenges → the store's
//! adapter → JSON-LD → "price not found". Every step returns a [`CheckOutcome`]; nothing here errors.

use watch::{CheckOutcome, Listing, ProductLink, SearchOutcome};

use crate::{
    html,
    stores::{StoreRegistry, json_ld},
};

/// A fetched page.
pub struct Page<'a> {
    /// HTTP status.
    pub status: u16,
    /// The URL that was asked for.
    pub requested: &'a str,
    /// Where redirects ended.
    pub final_url: &'a str,
    /// Body text.
    pub body: &'a str,
}

impl Page<'_> {
    /// Path (and query) of the final URL.
    #[must_use]
    pub fn path(&self) -> &str {
        self.final_url
            .split_once("://")
            .map_or("", |(_, rest)| rest.find('/').map_or("/", |i| &rest[i..]))
    }
}

/// A bot wall in front of the page: Cloudflare, DataDome and PerimeterX captchas, and Akamai's interstitial
/// (`bm-verify`, which Amazon's search answered with from 2026-11-28) or behavioural challenge (Magazine Luiza).
/// Answering one is out (D7): the page is reported as blocked, never as "no results".
pub(crate) fn challenge(body: &str) -> Option<&'static str> {
    if body.contains("<title>Just a moment...</title>")
        || body.contains("cf-chl-")
        || body.contains("bm-verify=")
        || body.contains("/_sec/verify")
        || body.contains("sec-if-cpt-container")
    {
        Some("challenge")
    } else if body.contains("captcha-delivery.com") || body.contains("px-captcha") {
        Some("captcha")
    } else {
        None
    }
}

fn blocked(signal: &str) -> CheckOutcome {
    CheckOutcome::Blocked {
        signal: signal.into(),
    }
}

/// Reads a page with the registry's adapter for its host.
#[must_use]
pub fn read_page(registry: &StoreRegistry, page: &Page<'_>) -> CheckOutcome {
    match page.status {
        404 | 410 => return CheckOutcome::Gone,
        403 | 429 => return blocked(&format!("http_{}", page.status)),
        500.. => return CheckOutcome::Network,
        _ => {}
    }
    let path = page.path();
    if ["/login", "/signin", "/ap/signin"]
        .iter()
        .any(|p| path.starts_with(p))
    {
        return blocked("login_wall");
    }
    let asked_for_home = ProductLink::parse(page.requested).is_some_and(|l| {
        l.url
            .split_once("://")
            .is_some_and(|(_, r)| r.find('/').is_none_or(|i| &r[i..] == "/"))
    });
    if (path == "/" || path.starts_with("/?")) && !asked_for_home {
        return CheckOutcome::Gone;
    }
    let body = page.body;
    if let Some(signal) = challenge(body) {
        return blocked(signal);
    }
    let host = ProductLink::parse(page.final_url)
        .map(|l| l.host)
        .unwrap_or_default();
    let read = registry
        .for_host(&host)
        .extract(page)
        .or_else(|| json_ld::extract(body))
        .unwrap_or_else(|| {
            CheckOutcome::PriceNotFound(Listing {
                title: html::og(body, "title").or_else(|| html::title(body)),
                image_url: html::og(body, "image"),
                ..Listing::default()
            })
        });
    // No price on a page the store sent us elsewhere (a retired product goes to the offers page): the link is dead.
    if matches!(read, CheckOutcome::PriceNotFound(_))
        && moved_elsewhere(page.requested, page.final_url)
    {
        return CheckOutcome::Gone;
    }
    read
}

/// The final URL shares no meaningful path word with the requested one (`/dp/ASIN` → `/Name/dp/ASIN` does).
fn moved_elsewhere(requested: &str, final_url: &str) -> bool {
    let words = |url: &str| -> Vec<String> {
        url.split_once("://")
            .map_or("", |(_, rest)| rest)
            .split('?')
            .next()
            .unwrap_or_default()
            .split('/')
            .skip(1)
            .filter(|s| s.len() > 2)
            .map(str::to_lowercase)
            .collect()
    };
    let (asked, got) = (words(requested), words(final_url));
    !asked.is_empty() && !got.is_empty() && !asked.iter().any(|w| got.contains(w))
}

/// Reads a search results page with the store's adapter; candidates get the store's display name.
#[must_use]
pub fn read_search(registry: &StoreRegistry, page: &Page<'_>) -> SearchOutcome {
    let blocked = |signal: &str| SearchOutcome::Blocked {
        signal: signal.into(),
    };
    match page.status {
        403 | 429 => return blocked(&format!("http_{}", page.status)),
        500.. => return SearchOutcome::Network,
        _ => {}
    }
    let body = page.body;
    if let Some(signal) = challenge(body) {
        return blocked(signal);
    }
    let host = ProductLink::parse(page.final_url)
        .map(|l| l.host)
        .unwrap_or_default();
    match registry.for_host(&host).search_results(page) {
        Some(SearchOutcome::Found(mut candidates)) => {
            // A link to a store Baixou refuses to read (Mercado Livre) cannot become an offer: not offered.
            candidates.retain(|c| !registry.for_host(&c.host).unsupported());
            for c in &mut candidates {
                c.store = registry.name(&c.host);
            }
            SearchOutcome::Found(candidates)
        }
        Some(other) => other,
        None => blocked("not_results"),
    }
}
