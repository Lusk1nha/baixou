//! The reading pipeline for one fetched page: HTTP status → redirects → generic bot challenges → the store's
//! adapter → JSON-LD → "price not found". Every step returns a [`CheckOutcome`]; nothing here errors.

use watch::{CheckOutcome, Listing, ProductLink};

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
    if body.contains("<title>Just a moment...</title>") || body.contains("cf-chl-") {
        return blocked("challenge");
    }
    if body.contains("captcha-delivery.com") || body.contains("px-captcha") {
        return blocked("captcha");
    }
    let host = ProductLink::parse(page.final_url)
        .map(|l| l.host)
        .unwrap_or_default();
    registry
        .for_host(&host)
        .extract(page)
        .or_else(|| json_ld::extract(body))
        .unwrap_or_else(|| {
            CheckOutcome::PriceNotFound(Listing {
                title: html::og(body, "title").or_else(|| html::title(body)),
                image_url: html::og(body, "image"),
                ..Listing::default()
            })
        })
}
