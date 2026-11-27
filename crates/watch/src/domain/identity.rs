//! Product identity: what lets two listings be recognised as the same product (docs/SOURCES.md).

use serde::{Deserialize, Serialize};

/// Identifiers a page gave away. Stored as the item's `spec` JSON.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct ProductIdentity {
    /// Validated GTIN, normalised to 14 digits.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gtin: Option<String>,
    /// Brand.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub brand: Option<String>,
    /// Model code.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mpn: Option<String>,
}

/// A GTIN-8/12/13/14 with a valid check digit, normalised to 14 digits; `None` otherwise.
/// Stores mix real EANs with internal codes in the same field (Samsung: `00014872` next to `8806099027193`).
#[must_use]
pub fn valid_gtin(code: &str) -> Option<String> {
    let code = code.trim();
    if !matches!(code.len(), 8 | 12 | 13 | 14) || !code.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let digits: Vec<u32> = code.bytes().map(|b| u32::from(b - b'0')).collect();
    let (body, check) = digits.split_at(digits.len() - 1);
    let sum: u32 = body
        .iter()
        .rev()
        .enumerate()
        .map(|(i, d)| if i % 2 == 0 { d * 3 } else { *d })
        .sum();
    let ok = (10 - sum % 10) % 10 == check[0] && digits.iter().any(|d| *d != 0);
    ok.then(|| format!("{code:0>14}"))
}

#[cfg(test)]
mod tests {
    use super::valid_gtin;

    #[test]
    fn real_eans_pass_and_internal_codes_do_not() {
        assert_eq!(
            valid_gtin("8806099027193").as_deref(),
            Some("08806099027193")
        );
        assert_eq!(valid_gtin("00014872"), None);
        assert_eq!(
            valid_gtin("711719577409").as_deref(),
            Some("00711719577409")
        );
        assert_eq!(valid_gtin("8806099027194"), None);
        assert_eq!(valid_gtin("00000000"), None);
        assert_eq!(valid_gtin("88060990271a3"), None);
    }
}
