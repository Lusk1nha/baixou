//! Rung 1: a plain client with honest browser headers. Enough for stores without bot protection (Kabum, Samsung).

use kernel::BoxFuture;
use wreq::{Client, header, redirect};

use super::{Fetcher, LANGUAGE, Response, TIMEOUT, read};

const ACCEPT: &str = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

/// Rung 1.
pub struct PlainFetcher(Client);

impl PlainFetcher {
    /// Builds the client.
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
        Client::builder()
            .user_agent(USER_AGENT)
            .default_headers(headers)
            .redirect(redirect::Policy::limited(5))
            .timeout(TIMEOUT)
            .build()
            .map(Self)
    }
}

impl Fetcher for PlainFetcher {
    fn name(&self) -> &'static str {
        "plain"
    }

    fn get<'a>(&'a self, url: &'a str) -> BoxFuture<'a, Option<Response>> {
        Box::pin(read(self.0.get(url)))
    }
}
