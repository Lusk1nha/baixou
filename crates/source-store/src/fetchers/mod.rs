//! Fetchers: one Strategy per rung of the fetch ladder (docs/SOURCES.md). The ladder is the ordered list; adding
//! rung 3 (hidden webview) is adding a `Fetcher`.

mod chrome;
mod plain;

use std::time::Duration;

use kernel::BoxFuture;

pub use chrome::ChromeFetcher;
pub use plain::PlainFetcher;

/// Hard timeout of one request (docs/ARCHITECTURE.md, performance budgets).
pub const TIMEOUT: Duration = Duration::from_secs(20);
/// Pages bigger than this are cut (Amazon is ~1.7 MB).
pub const MAX_BODY: usize = 8 * 1024 * 1024;
/// Language every rung asks for.
pub const LANGUAGE: &str = "pt-BR,pt;q=0.9,en;q=0.5";

/// What came back over HTTP.
#[derive(Debug, Clone)]
pub struct Response {
    /// HTTP status.
    pub status: u16,
    /// Where redirects ended.
    pub final_url: String,
    /// Body text (lossy UTF-8, cut at [`MAX_BODY`]).
    pub body: String,
}

/// Gets a page. `None` is a transport failure (timeout, connection), which the caller reports as `Network`.
pub trait Fetcher: Send + Sync {
    /// Short name for logs.
    fn name(&self) -> &'static str;
    /// GETs `url`.
    fn get<'a>(&'a self, url: &'a str) -> BoxFuture<'a, Option<Response>>;
}

async fn read(request: wreq::RequestBuilder) -> Option<Response> {
    let response = request.send().await.ok()?;
    let status = response.status().as_u16();
    let final_url = response.uri().to_string();
    // A body that announces itself as too big is not downloaded at all (chunked ones are bounded by the timeout).
    if response
        .content_length()
        .is_some_and(|n| n > MAX_BODY as u64)
    {
        return Some(Response {
            status,
            final_url,
            body: String::new(),
        });
    }
    let bytes = response.bytes().await.ok()?;
    let body = String::from_utf8_lossy(&bytes[..bytes.len().min(MAX_BODY)]).into_owned();
    Some(Response {
        status,
        final_url,
        body,
    })
}
