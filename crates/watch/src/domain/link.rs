//! Product links: only http(s), canonical form without tracking noise.

/// A link the user pasted, split and cleaned.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProductLink {
    /// Canonical URL: no fragment, no tracking parameters, Amazon reduced to `/dp/<ASIN>`.
    pub url: String,
    /// Host without `www.`, e.g. `kabum.com.br`.
    pub host: String,
}

const TRACKING: [&str; 14] = [
    "dib",
    "dib_tag",
    "qid",
    "sr",
    "keywords",
    "ufe",
    "ref",
    "ref_",
    "gclid",
    "fbclid",
    "tag",
    "th",
    "psc",
    "tracking_id",
];

impl ProductLink {
    /// `None` unless the text is an http(s) URL with a host.
    #[must_use]
    pub fn parse(raw: &str) -> Option<Self> {
        let raw = raw.trim();
        let (scheme, rest) = raw.split_once("://")?;
        let scheme = scheme.to_ascii_lowercase();
        if scheme != "https" && scheme != "http" {
            return None;
        }
        let rest = rest.split('#').next().unwrap_or_default();
        let (authority, path_query) = rest
            .find(['/', '?'])
            .map_or((rest, ""), |i| rest.split_at(i));
        let authority = authority.to_ascii_lowercase();
        if authority.is_empty()
            || authority.contains('@')
            || authority.contains(char::is_whitespace)
        {
            return None;
        }
        let host = authority.split(':').next().unwrap_or_default();
        if !host.contains('.') {
            return None;
        }
        let host = host.strip_prefix("www.").unwrap_or(host).to_owned();
        let (path, query) = path_query.split_once('?').unwrap_or((path_query, ""));
        let path = if path.is_empty() { "/" } else { path };

        if host.starts_with("amazon.")
            && let Some(asin) = amazon_asin(path)
        {
            return Some(Self {
                url: format!("https://{authority}/dp/{asin}"),
                host,
            });
        }
        let kept: Vec<&str> = query
            .split('&')
            .filter(|p| {
                let key = p.split('=').next().unwrap_or_default();
                !p.is_empty() && !key.starts_with("utm_") && !TRACKING.contains(&key)
            })
            .collect();
        let query = if kept.is_empty() {
            String::new()
        } else {
            format!("?{}", kept.join("&"))
        };
        Some(Self {
            url: format!("{scheme}://{authority}{path}{query}"),
            host,
        })
    }
}

fn amazon_asin(path: &str) -> Option<&str> {
    let mut parts = path.split('/');
    while let Some(part) = parts.next() {
        if part == "dp" || part == "product" {
            let asin = parts.next()?;
            return (asin.len() == 10 && asin.bytes().all(|b| b.is_ascii_alphanumeric()))
                .then_some(asin);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::ProductLink;

    fn url(raw: &str) -> String {
        ProductLink::parse(raw).map(|l| l.url).unwrap_or_default()
    }

    #[test]
    fn amazon_links_shrink_to_the_asin() {
        let raw = "https://www.amazon.com.br/PlayStation%C2%AE5-Slim/dp/B0FPGF9J2J?dib=eyJ2&qid=1795819704&sr=8-5";
        assert_eq!(url(raw), "https://www.amazon.com.br/dp/B0FPGF9J2J");
        assert_eq!(
            ProductLink::parse(raw).map(|l| l.host).as_deref(),
            Some("amazon.com.br")
        );
    }

    #[test]
    fn meaningful_query_stays_and_tracking_goes() {
        assert_eq!(
            url("https://shop.samsung.com/br/soundbar/p?idsku=14872&utm_source=x#reviews"),
            "https://shop.samsung.com/br/soundbar/p?idsku=14872"
        );
        assert_eq!(
            url("https://www.kabum.com.br/produto/989702/ps5"),
            "https://www.kabum.com.br/produto/989702/ps5"
        );
    }

    #[test]
    fn only_web_links_with_a_host() {
        for bad in [
            "file:///etc/passwd",
            "javascript:alert(1)",
            "kabum.com.br/x",
            "https://",
            "https://localhost/x",
            "https://a@b.com/",
        ] {
            assert_eq!(ProductLink::parse(bad), None, "{bad}");
        }
    }
}
