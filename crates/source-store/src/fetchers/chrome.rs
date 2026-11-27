//! Rung 2: emulates Chrome's TLS/HTTP2 fingerprint and headers (S2: passes Amazon).

use kernel::BoxFuture;
use wreq::{Client, header, redirect};
use wreq_util::Emulation;

use super::{Fetcher, LANGUAGE, Response, TIMEOUT, read};

/// Rung 2.
pub struct ChromeFetcher(Client);

impl ChromeFetcher {
    /// Builds the client.
    ///
    /// # Errors
    /// When the TLS backend cannot start.
    pub fn new() -> Result<Self, wreq::Error> {
        Client::builder()
            .emulation(Emulation::Chrome149)
            .redirect(redirect::Policy::limited(5))
            .timeout(TIMEOUT)
            .build()
            .map(Self)
    }
}

impl Fetcher for ChromeFetcher {
    fn name(&self) -> &'static str {
        "chrome"
    }

    fn get<'a>(&'a self, url: &'a str) -> BoxFuture<'a, Option<Response>> {
        Box::pin(read(
            self.0.get(url).header(header::ACCEPT_LANGUAGE, LANGUAGE),
        ))
    }
}
