//! Product links: only http(s), canonical form without tracking noise.

/// A link the user pasted, split and cleaned.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProductLink {
    /// Canonical URL: no fragment, no tracking parameters, Amazon reduced to `/dp/<ASIN>`.
    pub url: String,
    /// Host without `www.`, e.g. `kabum.com.br`.
    pub host: String,
}

const TRACKING: [&str; 22] = [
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
    "gclsrc",
    "gad_source",
    "gad_campaignid",
    "gbraid",
    "wbraid",
    "gads_t_sig",
    "uls_trackid",
    "mmp_pid",
];

impl ProductLink {
    /// `None` unless the text is an http(s) URL with a domain host and no credentials. Parsing follows the WHATWG
    /// URL standard (`url` crate): case, IDN (punycode), percent-encoding and default ports are normalised.
    #[must_use]
    pub fn parse(raw: &str) -> Option<Self> {
        let mut url = url::Url::parse(raw.trim()).ok()?;
        if !matches!(url.scheme(), "http" | "https")
            || !url.username().is_empty()
            || url.password().is_some()
        {
            return None;
        }
        let authority = match url.host()? {
            url::Host::Domain(domain) if domain.contains('.') => domain.to_owned(),
            url::Host::Ipv4(ip) => ip.to_string(),
            _ => return None,
        };
        let host = authority
            .strip_prefix("www.")
            .unwrap_or(&authority)
            .to_owned();
        url.set_fragment(None);

        if host.starts_with("amazon.")
            && let Some(asin) = amazon_asin(&url)
        {
            return Some(Self {
                url: format!("https://{authority}/dp/{asin}"),
                host,
            });
        }
        // Filter the raw pairs (not decoded and re-encoded) so the store gets back exactly what it sent.
        let kept: Vec<String> = url
            .query()
            .unwrap_or_default()
            .split('&')
            .filter(|pair| {
                let key = pair.split('=').next().unwrap_or_default();
                !pair.is_empty() && !key.starts_with("utm_") && !TRACKING.contains(&key)
            })
            .map(str::to_owned)
            .collect();
        url.set_query((!kept.is_empty()).then(|| kept.join("&")).as_deref());
        Some(Self {
            url: url.into(),
            host,
        })
    }
}

fn amazon_asin(url: &url::Url) -> Option<String> {
    let mut segments = url.path_segments()?;
    while let Some(segment) = segments.next() {
        if segment == "dp" || segment == "product" {
            let asin = segments.next()?;
            return (asin.len() == 10 && asin.bytes().all(|b| b.is_ascii_alphanumeric()))
                .then(|| asin.to_owned());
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
    fn the_url_standard_normalises_case_ports_and_international_domains() {
        assert_eq!(
            url("HTTPS://WWW.Kabum.com.br:443/produto/1"),
            "https://www.kabum.com.br/produto/1"
        );
        assert_eq!(
            url("https://loja.com.br/p?id=1#topo"),
            "https://loja.com.br/p?id=1"
        );
        assert_eq!(
            url("https://lojãtest.com.br/p"),
            "https://xn--lojtest-zwa.com.br/p"
        );
        assert_eq!(
            url("http://127.0.0.1:4545/p/console"),
            "http://127.0.0.1:4545/p/console"
        );
        assert_eq!(
            url(
                "https://www.mercadolivre.com.br/x/up/MLBU1?pdp_filters=item_id%3AMLB8&tracking_id=a&sid=search"
            ),
            "https://www.mercadolivre.com.br/x/up/MLBU1?pdp_filters=item_id%3AMLB8&sid=search"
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
