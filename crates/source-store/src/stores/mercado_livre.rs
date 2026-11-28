//! Mercado Livre: product pages sit behind a login wall for anonymous visitors on every rung (S1/S2). Unsupported
//! until the official API (S4) or a logged-in webview, so its links are refused without a request.

use watch::CheckOutcome;

use super::{StoreAdapter, is_host, json_ld};
use crate::page::Page;

/// mercadolivre.com.br and its subdomains.
pub struct MercadoLivre;

impl StoreAdapter for MercadoLivre {
    fn name(&self) -> Option<&str> {
        Some("Mercado Livre")
    }

    fn handles(&self, host: &str) -> bool {
        is_host(host, "mercadolivre.com.br")
    }

    fn manual_search(&self) -> Option<(&str, &str)> {
        Some((
            "mercadolivre.com.br",
            "https://lista.mercadolivre.com.br/{slug}",
        ))
    }

    fn unsupported(&self) -> bool {
        true
    }

    fn extract(&self, page: &Page<'_>) -> Option<CheckOutcome> {
        if page.path().starts_with("/gz/account-verification") {
            return Some(CheckOutcome::Blocked {
                signal: "login_wall".into(),
            });
        }
        json_ld::extract(page.body)
    }
}
