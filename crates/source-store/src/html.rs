//! Tiny HTML helpers. Pages are scanned for a few known spots, never rendered or fully parsed.

/// Contents of every `<script>` whose opening tag contains `marker` (e.g. `application/ld+json`).
pub fn scripts<'a>(html: &'a str, marker: &str) -> Vec<&'a str> {
    let mut found = Vec::new();
    let mut rest = html;
    while let Some(start) = rest.find("<script") {
        rest = &rest[start..];
        let Some(open_end) = rest.find('>') else {
            break;
        };
        let open = &rest[..open_end];
        let body = &rest[open_end + 1..];
        let Some(close) = body.find("</script") else {
            break;
        };
        if open.contains(marker) {
            found.push(body[..close].trim());
        }
        rest = &body[close..];
    }
    found
}

/// The text right after the tag that contains `anchor`, up to the next `<`.
pub fn text_after<'a>(html: &'a str, anchor: &str) -> Option<&'a str> {
    let at = html.find(anchor)?;
    let rest = &html[at..];
    let body = &rest[rest.find('>')? + 1..];
    Some(body[..body.find('<').unwrap_or(body.len())].trim())
}

/// The value of attribute `attr` in the first tag that contains `anchor`.
pub fn attr_of<'a>(html: &'a str, anchor: &str, attr: &str) -> Option<&'a str> {
    let at = html.find(anchor)?;
    let tag_start = html[..at].rfind('<')?;
    let tag = &html[tag_start..at + html[at..].find('>')?];
    let key = format!("{attr}=\"");
    let value = &tag[tag.find(&key)? + key.len()..];
    Some(&value[..value.find('"')?])
}

/// `<title>` text.
pub fn title(html: &str) -> Option<String> {
    text_after(html, "<title")
        .map(decode)
        .filter(|t| !t.is_empty())
}

/// `content` of `<meta property="og:…">`.
pub fn og(html: &str, property: &str) -> Option<String> {
    attr_of(html, &format!("property=\"og:{property}\""), "content")
        .map(decode)
        .filter(|t| !t.is_empty())
}

/// Decodes the entities that show up in titles; collapses whitespace.
pub fn decode(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        rest = &rest[amp..];
        let Some(semi) = rest.find(';').filter(|i| *i <= 10) else {
            out.push('&');
            rest = &rest[1..];
            continue;
        };
        let entity = &rest[1..semi];
        let decoded = match entity {
            "amp" => Some('&'),
            "quot" => Some('"'),
            "apos" | "#39" => Some('\''),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "nbsp" => Some(' '),
            _ => entity
                .strip_prefix("#x")
                .or_else(|| entity.strip_prefix("#X"))
                .and_then(|hex| u32::from_str_radix(hex, 16).ok())
                .or_else(|| entity.strip_prefix('#').and_then(|d| d.parse().ok()))
                .and_then(char::from_u32),
        };
        match decoded {
            Some(c) => {
                out.push(c);
                rest = &rest[semi + 1..];
            }
            None => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_scripts_attributes_and_text() {
        let html = r#"<title> A &amp; B&#x2013;C </title><meta property="og:image" content="https://x/i.jpg">
            <script type="application/ld+json">{"a":1}</script><script>var x</script>
            <script type="application/ld+json"> [2] </script><span id="t">  Hi  </span>"#;
        assert_eq!(
            scripts(html, "application/ld+json"),
            vec![r#"{"a":1}"#, "[2]"]
        );
        assert_eq!(title(html).as_deref(), Some("A & B\u{2013}C"));
        assert_eq!(og(html, "image").as_deref(), Some("https://x/i.jpg"));
        assert_eq!(text_after(html, r#"id="t""#), Some("Hi"));
        assert_eq!(decode("R$&nbsp;10 &bogus; & x"), "R$ 10 &bogus; & x");
    }
}
