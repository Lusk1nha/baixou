//! `PriceSource` for store pages (docs/SOURCES.md): rung 1 is a plain HTTP client, rung 2 emulates Chrome's
//! TLS/HTTP2 fingerprint (S1/S2 showed Amazon needs it). Store payloads never leave this crate: everything becomes
//! a [`CheckOutcome`].

mod amazon;
mod html;
mod jsonld;
mod price;

use std::time::Duration;

use kernel::BoxFuture;
use watch::{CheckOutcome, Listing, PriceSource, ProductLink};
use wreq::{Client, header, redirect};
use wreq_util::Emulation;

/// Hard timeout of one request (docs/ARCHITECTURE.md, performance budgets).
const TIMEOUT: Duration = Duration::from_secs(20);
/// Pages bigger than this are cut (Amazon is ~1.7 MB).
const MAX_BODY: usize = 8 * 1024 * 1024;
const ACCEPT: &str = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const LANGUAGE: &str = "pt-BR,pt;q=0.9,en;q=0.5";
const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

/// Reads store pages at rung 1 or 2.
pub struct StoreSource {
    plain: Client,
    browser_like: Client,
}

/// What came back from the store, before extraction.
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

impl StoreSource {
    /// Builds both clients.
    ///
    /// # Errors
    /// When the TLS backend cannot start.
    pub fn new() -> Result<Self, wreq::Error> {
        let mut headers = header::HeaderMap::new();
        headers.insert(header::ACCEPT, header::HeaderValue::from_static(ACCEPT));
        headers.insert(
            header::ACCEPT_LANGUAGE,
            header::HeaderValue::from_static(LANGUAGE),
        );
        let plain = Client::builder()
            .user_agent(USER_AGENT)
            .default_headers(headers)
            .redirect(redirect::Policy::limited(5))
            .timeout(TIMEOUT)
            .build()?;
        let browser_like = Client::builder()
            .emulation(Emulation::Chrome149)
            .redirect(redirect::Policy::limited(5))
            .timeout(TIMEOUT)
            .build()?;
        Ok(Self {
            plain,
            browser_like,
        })
    }

    async fn get(&self, url: &str, rung: u8) -> CheckOutcome {
        let request = if rung >= 2 {
            self.browser_like
                .get(url)
                .header(header::ACCEPT_LANGUAGE, LANGUAGE)
        } else {
            self.plain.get(url)
        };
        let Ok(response) = request.send().await else {
            return CheckOutcome::Network;
        };
        let status = response.status().as_u16();
        let final_url = response.uri().to_string();
        let Ok(bytes) = response.bytes().await else {
            return CheckOutcome::Network;
        };
        let body = String::from_utf8_lossy(&bytes[..bytes.len().min(MAX_BODY)]);
        read_page(&Page {
            status,
            requested: url,
            final_url: &final_url,
            body: &body,
        })
    }
}

impl PriceSource for StoreSource {
    fn max_rung(&self) -> u8 {
        2
    }

    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome> {
        Box::pin(self.get(url, rung))
    }
}

fn blocked(signal: &str) -> CheckOutcome {
    CheckOutcome::Blocked {
        signal: signal.into(),
    }
}

/// Turns a fetched page into an outcome: HTTP status, redirects, block signatures, then the extractors.
#[must_use]
pub fn read_page(page: &Page<'_>) -> CheckOutcome {
    match page.status {
        404 | 410 => return CheckOutcome::Gone,
        403 | 429 => return blocked(&format!("http_{}", page.status)),
        500.. => return CheckOutcome::Network,
        _ => {}
    }
    let final_link = ProductLink::parse(page.final_url);
    let final_path = page
        .final_url
        .split_once("://")
        .map_or("", |(_, r)| r.find('/').map_or("/", |i| &r[i..]));
    if [
        "/gz/account-verification",
        "/login",
        "/signin",
        "/ap/signin",
    ]
    .iter()
    .any(|p| final_path.starts_with(p))
    {
        return blocked("login_wall");
    }
    let asked_home = ProductLink::parse(page.requested)
        .is_some_and(|l| l.url.ends_with(".com.br/") || l.url.ends_with(".com/"));
    if final_link.is_some() && (final_path == "/" || final_path.starts_with("/?")) && !asked_home {
        return CheckOutcome::Gone;
    }
    // Bot pages answer 200 (Amazon's "Continuar comprando"), so they are recognised by signature.
    let body = page.body;
    if body.contains("validateCaptcha") {
        return blocked("amazon_bot_page");
    }
    if body.contains("<title>Just a moment...</title>") || body.contains("cf-chl-") {
        return blocked("challenge");
    }
    if body.contains("captcha-delivery.com") || body.contains("px-captcha") {
        return blocked("captcha");
    }
    let host = final_link.map(|l| l.host).unwrap_or_default();
    let extracted = if host.starts_with("amazon.") {
        amazon::extract(body)
    } else {
        None
    };
    extracted
        .or_else(|| jsonld::extract(body))
        .unwrap_or_else(|| {
            CheckOutcome::PriceNotFound(Listing {
                title: html::og(body, "title").or_else(|| html::title(body)),
                image_url: html::og(body, "image"),
                ..Listing::default()
            })
        })
}
