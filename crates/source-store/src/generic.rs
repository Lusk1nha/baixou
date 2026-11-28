//! Searching a store Baixou has no adapter for (docs/spikes.md, S7). Stores rarely publish a structured list of
//! results, so the search is three small steps: find the store's search address on its home page, take the product
//! links from the results page, and read the best few with the same pipeline as any pasted link.

use crate::html;

/// The product pages worth reading from one results page.
pub(crate) const MAX_PRODUCTS: usize = 4;

/// The store's search address from its home page, with `{q}` where the text goes: schema.org `SearchAction` first
/// (it may sit in a script payload, not only in `ld+json`), then a `<form>` that searches.
pub(crate) fn template(home: &str, origin: &str) -> Option<String> {
    search_action(home, origin).or_else(|| search_form(home, origin))
}

/// Only a template on the store's own site: the page does not get to choose where the search request goes.
fn search_action(body: &str, origin: &str) -> Option<String> {
    let rest = &body[body.find("SearchAction")?..];
    let window = &rest[..rest.len().min(600)];
    // The first address in the block that has a `{placeholder}` in it.
    window.match_indices("http").find_map(|(start, _)| {
        let token = window[start..].split(['"', '\\', ' ', '<']).next()?;
        let url = html::decode(token);
        same_site(&url, origin)?;
        let (before, after) = url.split_once('{')?;
        let (_, after) = after.split_once('}')?;
        Some(format!("{before}{{q}}{after}"))
    })
}

/// Input names that carry a search text, most common first.
const FIELDS: [&str; 10] = [
    "q", "query", "search", "s", "termo", "term", "busca", "k", "keyword", "text",
];

fn search_form(body: &str, origin: &str) -> Option<String> {
    let mut rest = body;
    while let Some(start) = rest.find("<form") {
        rest = &rest[start..];
        let end = rest.find("</form>").unwrap_or(rest.len());
        let block = &rest[..end];
        rest = &rest[end.min(rest.len())..];
        let open = &block[..block.find('>').unwrap_or(block.len())];
        let action = attr(open, "action")?;
        let searches = open.contains("role=\"search\"")
            || ["busca", "search", "pesquisa", "buscar"]
                .iter()
                .any(|w| action.to_lowercase().contains(w));
        if !searches {
            continue;
        }
        let Some(field) = FIELDS
            .iter()
            .find(|f| block.contains(&format!("name=\"{f}\"")))
        else {
            continue;
        };
        let base = absolute(action, origin)?;
        let glue = if base.contains('?') { '&' } else { '?' };
        return Some(format!("{base}{glue}{field}={{q}}"));
    }
    None
}

fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let at = tag.find(&format!("{name}=\""))? + name.len() + 2;
    tag[at..].split('"').next()
}

/// `href` as an absolute URL on `origin` (`scheme://host`), or `None` for another host or a non-page link.
fn absolute(href: &str, origin: &str) -> Option<String> {
    let href = href.trim();
    if href.starts_with('#') || href.starts_with("javascript:") || href.starts_with("mailto:") {
        return None;
    }
    if let Some(rest) = href.strip_prefix("//") {
        return same_site(&format!("https://{rest}"), origin);
    }
    if href.starts_with("http") {
        return same_site(href, origin);
    }
    Some(format!("{origin}/{}", href.trim_start_matches('/')))
}

fn same_site(url: &str, origin: &str) -> Option<String> {
    let host = |u: &str| {
        u.split_once("://")
            .map(|(_, r)| r.split('/').next().unwrap_or("").trim_start_matches("www."))
            .map(str::to_owned)
    };
    (host(url)? == host(origin)?).then(|| url.to_owned())
}

/// Lowercase letters and digits, words of two or more characters.
pub(crate) fn tokens(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() >= 2)
        .map(str::to_owned)
        .collect()
}

/// Whether a path looks like one product's page rather than a category, a search or an asset.
fn looks_like_product(path: &str) -> bool {
    let p = path.to_lowercase();
    if [
        ".jpg",
        ".png",
        ".webp",
        ".svg",
        ".css",
        ".js",
        "/busca",
        "/search",
        "/categoria",
        "/login",
    ]
    .iter()
    .any(|bad| p.contains(bad))
    {
        return false;
    }
    p.contains("/produto/") || p.contains("/dp/") || p.ends_with("/p") || has_long_number(&p)
}

fn has_long_number(text: &str) -> bool {
    text.split(|c: char| !c.is_ascii_digit())
        .any(|digits| digits.len() >= 6)
}

/// The product pages on a results page, best first: links on the store's own host that look like products, those
/// whose address shares the most words with `words` first (kept in page order when there are none), at most
/// [`MAX_PRODUCTS`]. A link that shares fewer than half the words is not a candidate.
pub(crate) fn product_links(results: &str, origin: &str, words: &[String]) -> Vec<String> {
    let mut seen: Vec<String> = Vec::new();
    let mut scored: Vec<(usize, String)> = Vec::new();
    for url in hrefs(results, origin)
        .into_iter()
        .chain(payload_slugs(results, origin, words))
    {
        let clean = url.split(['?', '#']).next().unwrap_or(&url).to_owned();
        if seen.contains(&clean) {
            continue;
        }
        let path = clean
            .split_once("://")
            .map_or("", |(_, r)| r.find('/').map_or("/", |i| &r[i..]));
        let compact: String = path
            .to_lowercase()
            .chars()
            .filter(|c| c.is_alphanumeric())
            .collect();
        let score = words
            .iter()
            .filter(|w| compact.contains(w.as_str()))
            .count();
        if !words.is_empty() && score * 2 < words.len() {
            continue;
        }
        seen.push(clean.clone());
        scored.push((score, clean));
    }
    scored.sort_by_key(|(score, _)| std::cmp::Reverse(*score));
    scored
        .into_iter()
        .take(MAX_PRODUCTS)
        .map(|(_, url)| url)
        .collect()
}

/// Links in the markup that look like one product's page, on the store's own host.
fn hrefs(results: &str, origin: &str) -> Vec<String> {
    results
        .split("href=\"")
        .skip(1)
        .filter_map(|part| absolute(&html::decode(part.split('"').next()?), origin))
        .filter(|url| {
            let path = url
                .split_once("://")
                .map_or("", |(_, r)| r.find('/').map_or("/", |i| &r[i..]));
            looks_like_product(path.split(['?', '#']).next().unwrap_or(path))
        })
        .collect()
}

/// Stores that render results in script (Pichau) keep the product pages as quoted root paths, a bare long slug like
/// `"/ssd-kingston-nv3-1tb-m-2-2280"`, with no `href`. Only taken when there are words to match them against: a slug
/// with nothing in common with the query is anything the page mentions. The product page itself is read afterwards,
/// so a wrong guess costs a request, not a wrong offer.
fn payload_slugs(results: &str, origin: &str, words: &[String]) -> Vec<String> {
    if words.is_empty() {
        return Vec::new();
    }
    results
        .split("\"/")
        .skip(1)
        .filter_map(|part| part.split('"').next())
        .filter(|slug| {
            slug.len() >= 20
                && slug.matches('-').count() >= 3
                && slug
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        })
        .map(|slug| format!("{origin}/{slug}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const ORIGIN: &str = "https://www.loja.com.br";

    #[test]
    fn the_search_action_in_a_script_payload_is_found() {
        let escaped = r#"{\"@type\":\"WebSite\",\"potentialAction\":{\"@type\":\"SearchAction\",\"target\":\"https://www.pichau.com.br/search?q={search_term_string}\\\",\"query-input\":\"x\"}}"#;
        assert_eq!(
            template(escaped, "https://www.pichau.com.br").as_deref(),
            Some("https://www.pichau.com.br/search?q={q}")
        );
        // A page does not get to point the search at another site.
        assert_eq!(template(escaped, ORIGIN), None);
        let ld = r#"<script type="application/ld+json">{"potentialAction":{"@type":"SearchAction","target":{"@type":"EntryPoint","urlTemplate":"https://www.casasbahia.com.br/{strBusca}/b"}}}</script>"#;
        assert_eq!(
            template(ld, "https://www.casasbahia.com.br").as_deref(),
            Some("https://www.casasbahia.com.br/{q}/b")
        );
    }

    #[test]
    fn a_search_form_is_the_fallback_and_other_forms_are_not() {
        let home = r#"<form action="/newsletter" method="post"><input name="email"></form>
            <form class="x" action="/busca" method="get" role="search"><input id="b" name="q" type="text"></form>"#;
        assert_eq!(
            template(home, ORIGIN).as_deref(),
            Some("https://www.loja.com.br/busca?q={q}")
        );
        assert_eq!(template("<form action=\"/login\"></form>", ORIGIN), None);
    }

    #[test]
    fn product_links_are_picked_by_how_much_of_the_query_they_share() {
        let page = r#"
          <a href="/produto/1/ssd-kingston-nv3-1tb-m2-nvme">a</a>
          <a href="/produto/2/gabinete-gamer-rgb">b</a>
          <a href="/produto/3/ssd-adata-legend-1tb-nvme?ref=x">c</a>
          <a href="/categoria/ssd">d</a>
          <a href="https://outra.com.br/produto/9/ssd-1tb">e</a>
          <a href="/produto/1/ssd-kingston-nv3-1tb-m2-nvme">dup</a>
          <img src="/media/foto.jpg">"#;
        let words = tokens("ssd nvme 1tb");
        assert_eq!(
            product_links(page, ORIGIN, &words),
            vec![
                format!("{ORIGIN}/produto/1/ssd-kingston-nv3-1tb-m2-nvme"),
                format!("{ORIGIN}/produto/3/ssd-adata-legend-1tb-nvme"),
            ]
        );
        // No words (a barcode search): page order, nothing dropped for not matching.
        assert_eq!(product_links(page, ORIGIN, &[]).len(), 3);
    }

    #[test]
    fn product_pages_quoted_in_a_script_payload_count_when_there_are_no_links() {
        let page = r#"{"items":[{"url_key":"/ssd-kingston-nv3-1tb-m-2-2280-pcie-nvme-snv3s-1000g"},
          {"url_key":"/ssd-kingston-nv3-2tb-m-2-2280-pcie-nvme-snv3s-2000g"},{"u":"/gabinete-gamer-rgb-atx-vidro-temperado"},
          {"u":"/institucional"}]}"#;
        assert_eq!(
            product_links(page, ORIGIN, &tokens("ssd kingston nv3 1tb")),
            vec![
                format!("{ORIGIN}/ssd-kingston-nv3-1tb-m-2-2280-pcie-nvme-snv3s-1000g"),
                format!("{ORIGIN}/ssd-kingston-nv3-2tb-m-2-2280-pcie-nvme-snv3s-2000g"),
            ]
        );
        assert!(product_links(page, ORIGIN, &[]).is_empty());
    }

    #[test]
    fn vtex_style_product_links_count() {
        let page =
            r#"<a href="/galaxy-buds3-pro-preto/p">x</a><a href="/institucional/frete">y</a>"#;
        assert_eq!(
            product_links(page, ORIGIN, &tokens("galaxy buds3 pro")),
            vec![format!("{ORIGIN}/galaxy-buds3-pro-preto/p")]
        );
    }
}
