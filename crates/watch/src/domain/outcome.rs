//! What one check returns: an expected outcome is a value, never an error (docs/SOURCES.md).

use kernel::Money;

/// What a page said about the product when its price could be read.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Listing {
    /// The store's own title.
    pub title: Option<String>,
    /// Product image on the store, shown in the preview.
    pub image_url: Option<String>,
    /// Validated GTIN-14, when the page has one.
    pub gtin: Option<String>,
    /// Brand.
    pub brand: Option<String>,
    /// Manufacturer part number (model code).
    pub mpn: Option<String>,
    /// Marketplace seller.
    pub seller: Option<String>,
}

/// The block signal of a store Baixou knows it cannot read at all (Mercado Livre): no rung will do better.
pub const UNSUPPORTED_STORE: &str = "unsupported_store";

/// The discriminated result of fetching one offer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CheckOutcome {
    /// A valid price, in stock.
    Read {
        /// The lowest price anyone can pay for one new unit today (Pix/cash included).
        price: Money,
        /// The card/list price when the page shows a different one.
        list_price: Option<Money>,
        /// The rest of what the page said.
        listing: Listing,
    },
    /// The page says unavailable.
    OutOfStock(Listing),
    /// 403/429, a challenge or a bot page. `signal` is a short code, never page text.
    Blocked {
        /// e.g. `http_403`, `amazon_bot_page`, `login_wall`, `store_paused`.
        signal: String,
    },
    /// The page loaded but no price could be extracted.
    PriceNotFound(Listing),
    /// 404/410 or redirected away from the product.
    Gone,
    /// Timeout or connection error.
    Network,
}

impl CheckOutcome {
    /// The stored kind.
    #[must_use]
    pub fn kind(&self) -> OutcomeKind {
        match self {
            Self::Read { .. } => OutcomeKind::Read,
            Self::OutOfStock(_) => OutcomeKind::OutOfStock,
            Self::Blocked { .. } => OutcomeKind::Blocked,
            Self::PriceNotFound(_) => OutcomeKind::PriceNotFound,
            Self::Gone => OutcomeKind::Gone,
            Self::Network => OutcomeKind::Network,
        }
    }

    /// The listing, when the page was read at all.
    #[must_use]
    pub fn listing(&self) -> Option<&Listing> {
        match self {
            Self::Read { listing: l, .. } | Self::OutOfStock(l) | Self::PriceNotFound(l) => Some(l),
            _ => None,
        }
    }
}

/// What the `checks.outcome` column holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OutcomeKind {
    /// Valid price.
    Read,
    /// Unavailable.
    OutOfStock,
    /// Blocked by the store.
    Blocked,
    /// No price on the page.
    PriceNotFound,
    /// Link no longer valid.
    Gone,
    /// Store unreachable.
    Network,
    /// Rejected by the sanity policy, re-checked soon.
    Suspicious,
}

impl OutcomeKind {
    const ALL: [Self; 7] = [
        Self::Read,
        Self::OutOfStock,
        Self::Blocked,
        Self::PriceNotFound,
        Self::Gone,
        Self::Network,
        Self::Suspicious,
    ];

    /// Stable string, shared with the frontend.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Read => "read",
            Self::OutOfStock => "out_of_stock",
            Self::Blocked => "blocked",
            Self::PriceNotFound => "price_not_found",
            Self::Gone => "gone",
            Self::Network => "network",
            Self::Suspicious => "suspicious",
        }
    }

    /// Inverse of [`Self::as_str`].
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|k| k.as_str() == text)
    }

    /// Counts toward `Broken`. A `Network` outcome is only ever recorded after the connectivity probe passed (the
    /// store is down, not the user's internet), so it counts too.
    #[must_use]
    pub const fn is_failure(self) -> bool {
        matches!(
            self,
            Self::Blocked | Self::PriceNotFound | Self::Gone | Self::Network
        )
    }
}
