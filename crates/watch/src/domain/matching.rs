//! Same-product matching (docs/SOURCES.md, "Matching policy"; D16): is a search result the item the user watches?
//! Precision first: only an identifier says `Same`, vetoes say `Different`, everything else is at most `Probable`, and
//! the user confirms before anything is watched. Tested on the spike S6 candidates (`tests/fixtures`).

use super::identity::ProductIdentity;

/// What one store is asked, best first (spike S6: Amazon answers EAN exactly, Kabum only model codes and titles).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SearchQuery {
    /// EAN-13 (or the GTIN as the store indexes it).
    Gtin(String),
    /// Model code (MPN).
    Model(String),
    /// Cleaned title.
    Title(String),
}

impl SearchQuery {
    /// Stable string for storage.
    #[must_use]
    pub const fn kind(&self) -> &'static str {
        match self {
            Self::Gtin(_) => "gtin",
            Self::Model(_) => "model",
            Self::Title(_) => "title",
        }
    }

    /// The text searched for.
    #[must_use]
    pub fn text(&self) -> &str {
        match self {
            Self::Gtin(t) | Self::Model(t) | Self::Title(t) => t,
        }
    }
}

/// One search result, as a store's search page listed it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Candidate {
    /// Canonical product URL.
    pub url: String,
    /// Host.
    pub host: String,
    /// Store display name.
    pub store: String,
    /// The store's title.
    pub title: String,
    /// Price shown in the results, minor units.
    pub price_minor: Option<i64>,
    /// Marketplace seller, when the store says.
    pub seller: Option<String>,
}

/// What one store's search returned. Like [`crate::CheckOutcome`], expected situations are values.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SearchOutcome {
    /// The results page, read (possibly empty).
    Found(Vec<Candidate>),
    /// The store cannot search this kind of query (Kabum has no EAN search); nothing was requested.
    Unsupported,
    /// The store answered with a block or a page that is not its results.
    Blocked {
        /// Short code, never page text.
        signal: String,
    },
    /// Timeout or connection error.
    Network,
}

/// The policy's answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    /// An identifier matched and nothing vetoed it: pre-ticked for the user.
    Same,
    /// Looks right but nothing proves it: shown unticked, with the reason.
    Probable,
    /// Vetoed or unlike: hidden behind "ver descartados".
    Different,
}

impl Verdict {
    /// Stable string (`candidates.match`).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Same => "same",
            Self::Probable => "probable",
            Self::Different => "different",
        }
    }
}

/// A verdict and why, as stable codes the UI words in pt-BR (`mpn_equal`, `inch_conflict`, …).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Match {
    /// The answer.
    pub verdict: Verdict,
    /// Reason codes, most important first.
    pub reasons: Vec<&'static str>,
    /// The optional AI judge's opinion, only ever on a `Probable` one (D16).
    pub opinion: Option<Opinion>,
}

/// What the AI judge thinks of a `Probable` candidate. It can tick or untick it for the user, never override a veto
/// or an identifier match.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Opinion {
    /// The answer.
    pub verdict: OpinionVerdict,
    /// One line in pt-BR, written by the model.
    pub reason: String,
}

/// The judge's three answers (docs/SOURCES.md, "Where AI helps").
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OpinionVerdict {
    /// The same product.
    Same,
    /// Same model, another variant (colour, capacity, voltage).
    Variant,
    /// Another product.
    Different,
}

impl OpinionVerdict {
    /// Stable string (`candidates.opinion`).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Same => "same",
            Self::Variant => "variant",
            Self::Different => "different",
        }
    }

    /// Inverse of [`Self::as_str`].
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Same, Self::Variant, Self::Different]
            .into_iter()
            .find(|v| v.as_str() == text)
    }
}

/// What the item is: its name, identifiers and best price.
#[derive(Debug, Clone, Copy)]
pub struct Seed<'a> {
    /// Item name (the store's title when it was added).
    pub name: &'a str,
    /// Identifiers.
    pub identity: &'a ProductIdentity,
    /// Best price, minor units.
    pub price_minor: Option<i64>,
}

/// Queries to try, best first. A store answers only the kinds it supports.
#[must_use]
pub fn queries(seed: Seed<'_>) -> Vec<SearchQuery> {
    let mut queries = Vec::new();
    if let Some(gtin) = &seed.identity.gtin {
        // Stores index EAN-13; the identity keeps GTIN-14.
        let ean = gtin.strip_prefix('0').unwrap_or(gtin);
        queries.push(SearchQuery::Gtin(ean.to_owned()));
    }
    if let Some(mpn) = &seed.identity.mpn {
        queries.push(SearchQuery::Model(mpn.clone()));
    }
    let title: Vec<String> = words(&normalise(seed.name))
        .into_iter()
        .filter(|w| !NOISE.contains(&w.as_str()))
        .take(8)
        .collect();
    if !title.is_empty() {
        queries.push(SearchQuery::Title(title.join(" ")));
    }
    queries
}

/// Words stores add to titles that say nothing about the product.
const NOISE: &[&str] = &[
    "frete",
    "gratis",
    "lancamento",
    "promocao",
    "original",
    "lacrado",
    "nf",
    "oferta",
];
/// Words that make a listing an accessory for the product rather than the product.
const ACCESSORY: &[&str] = &[
    "compativel",
    "compativeis",
    "capa",
    "case",
    "estojo",
    "ponta",
    "pontas",
    "suporte",
    "pelicula",
    "cabo",
    "carregador",
    "substituicao",
];
/// Words that make it a bundle.
const BUNDLE: &[&str] = &["+", "kit", "combo", "pacote"];
/// Words too common to tell products apart.
const COMMON: &[&str] = &[
    "de",
    "com",
    "sem",
    "e",
    "o",
    "a",
    "para",
    "fone",
    "ouvido",
    "fio",
    "preto",
    "monitor",
    "gamer",
    "galaxy",
    "samsung",
    "console",
    // What kind of listing it is, not which product (owner's S6: "Celular … Tela Grande de 6.7\"" against
    // "Smartphone … 6.7"): the inch mark is a unit one store writes and another leaves out.
    "celular",
    "smartphone",
    "tela",
    "grande",
    "pol",
];
/// A price outside this share of the item's (percent) is at most `Probable`: usually an accessory, a bundle or a
/// marketplace oddity (S6 found sellers at 2× the price).
const PRICE_BAND: (i64, i64) = (50, 160);
/// Title score (0..=100) from which an unproven candidate is `Probable`.
const PROBABLE_SCORE: i64 = 70;

/// Judges one candidate against the item. `by_gtin`: the store returned it for an EAN search, which is the store
/// matching the barcode on its side.
#[must_use]
pub fn judge(seed: Seed<'_>, candidate: &Candidate, by_gtin: bool) -> Match {
    let ours = normalise(seed.name);
    let theirs = normalise(&candidate.title);
    let (our_words, their_words) = (words(&ours), words(&theirs));
    let has = |ws: &[String], set: &[&str]| ws.iter().any(|w| set.contains(&w.as_str()));
    let different = |reason| Match {
        verdict: Verdict::Different,
        reasons: vec![reason],
        opinion: None,
    };

    if has(&their_words, ACCESSORY) && !has(&our_words, ACCESSORY) {
        return different("accessory");
    }
    // A bundle is not the bare product, either way round (docs/SOURCES.md, "Vetoes").
    if has(&their_words, BUNDLE) != has(&our_words, BUNDLE) {
        return different("bundle");
    }
    let (a, b) = (attributes(&our_words), attributes(&their_words));
    for ((name, ours), (_, theirs)) in a.iter().zip(&b) {
        if !ours.is_empty() && !theirs.is_empty() && !ours.iter().any(|x| theirs.contains(x)) {
            return different(name);
        }
    }
    if a[OLED].1.is_empty() && !b[OLED].1.is_empty() {
        return different("edition_conflict");
    }
    // "Buds3" and "Buds3 FE" are different model lines too: only one of them stating an edition is a conflict.
    if a[LINE].1.is_empty() != b[LINE].1.is_empty() {
        return different("edition_conflict");
    }

    let outlier = match (seed.price_minor, candidate.price_minor) {
        (Some(ours), Some(theirs)) if ours > 0 => {
            theirs * 100 < ours * PRICE_BAND.0 || theirs * 100 > ours * PRICE_BAND.1
        }
        _ => false,
    };
    let proven = |reason: &'static str| {
        if outlier {
            Match {
                verdict: Verdict::Probable,
                reasons: vec![reason, "price_outlier"],
                opinion: None,
            }
        } else {
            Match {
                verdict: Verdict::Same,
                reasons: vec![reason],
                opinion: None,
            }
        }
    };

    if let Some(mpn) = seed.identity.mpn.as_deref().map(compact) {
        let codes: Vec<String> = their_words
            .iter()
            .map(|w| compact(w))
            .filter(|w| is_model_code(w))
            .collect();
        if codes.iter().any(|c| same_code(&mpn, c)) {
            return proven("mpn_equal");
        }
        // Same model, another colour or region code: worth a look, never ticked on its own.
        if codes.iter().any(|c| code_family(c) == code_family(&mpn)) {
            let mut reasons = vec!["code_family"];
            if outlier {
                reasons.push("price_outlier");
            }
            return Match {
                verdict: Verdict::Probable,
                reasons,
                opinion: None,
            };
        }
        if codes.iter().any(|c| c.get(..2) == mpn.get(..2)) {
            return different("mpn_conflict");
        }
    }
    if by_gtin {
        return proven("gtin_search");
    }
    if title_score(&ours, &theirs) >= PROBABLE_SCORE {
        let mut reasons = vec!["title_similar"];
        if outlier {
            reasons.push("price_outlier");
        }
        Match {
            verdict: Verdict::Probable,
            reasons,
            opinion: None,
        }
    } else if shares_code(&ours, &theirs) {
        // A long marketing title can bury the one thing that names the product: its model code.
        Match {
            verdict: Verdict::Probable,
            reasons: vec!["code_shared"],
            opinion: None,
        }
    } else {
        different("title_different")
    }
}

/// Words that mix letters and digits but are specs, not model codes.
const SPEC_PREFIXES: &[&str] = &[
    "hdr",
    "usb",
    "pcie",
    "ddr",
    "gen",
    "wifi",
    "bluetooth",
    "ips",
];

/// Both titles carry the same model-code-like word (`snv3s`, `ls32cg552elmzd`).
fn shares_code(ours: &str, theirs: &str) -> bool {
    let codes = |text: &str| -> Vec<String> {
        text.split(|c: char| !c.is_ascii_alphanumeric())
            .filter(|w| {
                w.len() >= 5
                    && w.chars().filter(char::is_ascii_alphabetic).count() >= 2
                    && w.chars().any(|c| c.is_ascii_digit())
                    && !["hz", "gb", "tb", "mb", "mah", "pol", "fps"]
                        .iter()
                        .any(|u| w.ends_with(u))
                    && !SPEC_PREFIXES.iter().any(|p| w.starts_with(p))
                    && w.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
            })
            .map(str::to_owned)
            .collect()
    };
    let theirs = codes(theirs);
    codes(ours).iter().any(|c| theirs.contains(c))
}

/// Lowercase, accents out, inch marks as a word, synonyms folded, units joined to their number.
fn normalise(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.to_lowercase().chars() {
        out.push(match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            '"' | '”' | '“' | '″' => '\u{1}',
            c => c,
        });
    }
    let out = out
        .replace("''", "\u{1}")
        .replace("’’", "\u{1}")
        .replace('\u{1}', " pol ")
        .replace("full hd", "fhd");
    plus_edition(&out)
}

/// A `+` closing a model name is its Plus edition: `galaxy s26+ 5g` → `galaxy s26 plus 5g` (owner's S6, 2026-11-28).
/// A `+` between numbers (`50+12+10` MP) or standing alone (a bundle) is left as it is.
fn plus_edition(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len() + 8);
    let mut word_has_letter = false;
    for (i, &c) in chars.iter().enumerate() {
        let closes_word = i > 0
            && chars[i - 1].is_alphanumeric()
            && !chars.get(i + 1).is_some_and(|n| n.is_alphanumeric());
        if c == '+' && closes_word && word_has_letter {
            out.push_str(" plus");
        } else {
            out.push(c);
        }
        if c.is_alphabetic() {
            word_has_letter = true;
        } else if !c.is_alphanumeric() {
            word_has_letter = false;
        }
    }
    out
}

/// Words: split on anything but letters, digits, `-`, `.` and `+`; a number followed by its unit becomes one word
/// (`120 hz` → `120hz`).
fn words(text: &str) -> Vec<String> {
    let raw: Vec<&str> = text
        .split(|c: char| !(c.is_alphanumeric() || matches!(c, '-' | '.' | '+')))
        .map(|w| w.trim_matches(|c| c == '.' || c == '-'))
        .filter(|w| !w.is_empty())
        .collect();
    let mut out: Vec<String> = Vec::with_capacity(raw.len());
    for w in raw {
        let unit = matches!(w, "hz" | "gb" | "tb" | "w" | "v");
        match out.last_mut() {
            Some(prev) if unit && prev.chars().all(|c| c.is_ascii_digit()) => prev.push_str(w),
            _ => out.push(w.to_owned()),
        }
    }
    out
}

const OLED: usize = 4;
const LINE: usize = 5;
/// Model-line suffixes: "Buds3 FE" and "Buds3 Pro" are different products (journey of 2026-11-28).
const EDITIONS: &[&str] = &["pro", "fe", "plus", "ultra", "lite", "mini"];

/// Attributes that make two listings different products when both state them and they differ.
fn attributes(words: &[String]) -> [(&'static str, Vec<String>); 12] {
    let mut inch = Vec::new();
    let mut hz = Vec::new();
    let mut res = Vec::new();
    let mut channels = Vec::new();
    let mut oled = Vec::new();
    let mut line = Vec::new();
    let mut capacity: Vec<u32> = Vec::new();
    let mut voltage = Vec::new();
    let mut model_number = Vec::new();
    let mut model_code = Vec::new();
    let mut media = Vec::new();
    let mut screen = Vec::new();
    for (i, w) in words.iter().enumerate() {
        let next = words.get(i + 1).map(String::as_str);
        let digits = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit());
        let prev = i
            .checked_sub(1)
            .and_then(|p| words.get(p))
            .map(String::as_str);
        if digits(w) && w.len() == 2 && matches!(next, Some("pol" | "polegadas" | "p")) {
            inch.push(w.clone());
        } else if is_phone_size(w)
            && (matches!(next, Some("pol" | "polegadas")) || prev == Some("tela"))
        {
            screen.push(w.clone());
        } else if let Some(n) = w.strip_suffix('p').filter(|n| digits(n) && n.len() == 2) {
            inch.push(n.to_owned());
        }
        if let Some(n) = w.strip_suffix("hz").filter(|n| digits(n)) {
            hz.push(n.to_owned());
        }
        if matches!(w.as_str(), "qhd" | "fhd" | "uwqhd" | "wqhd" | "4k") {
            res.push(w.clone());
        }
        if next == Some("canais") && w.split('.').count() >= 2 && w.split('.').all(digits) {
            channels.push(w.clone());
        }
        if w == "oled" {
            oled.push(w.clone());
        }
        match w.as_str() {
            "digital" => media.push("digital".to_owned()),
            "disc" | "disco" | "disk" | "fisica" => media.push("disc".to_owned()),
            _ => {}
        }
        if EDITIONS.contains(&w.as_str()) {
            line.push(w.clone());
        }
        if let Some(gb) = capacity_gb(w) {
            capacity.push(gb);
        }
        if matches!(w.as_str(), "110v" | "127v" | "220v") {
            voltage.push(w.clone());
        } else if w == "bivolt" {
            voltage.extend(["110v", "127v", "220v"].map(str::to_owned));
        }
        if is_model_number(w) {
            model_number.push(w.clone());
        }
        if let Some(code) = model_family(w) {
            model_code.push(code);
        }
    }
    // Storage is the biggest capacity a title states (RAM is smaller); 1 TB and 1024 GB are the same size.
    let capacity: Vec<String> = capacity
        .into_iter()
        .max()
        .map(|gb| gb.to_string())
        .into_iter()
        .collect();
    [
        ("inch_conflict", inch),
        ("hz_conflict", hz),
        ("resolution_conflict", res),
        ("channels_conflict", channels),
        ("edition_conflict", oled),
        ("edition_conflict", line),
        ("capacity_conflict", capacity),
        ("voltage_conflict", voltage),
        ("model_number_conflict", model_number),
        ("model_code_conflict", model_code),
        // A digital console is not the one with a disc drive (owner's S6: "Slim Disk" offered for a "Digital").
        ("media_conflict", media),
        // Last, so a model number speaks first: S25 against S26 is "another model" before "another screen".
        ("inch_conflict", screen),
    ]
}

/// A phone or tablet screen in inches with one decimal: `6.7`.
fn is_phone_size(word: &str) -> bool {
    let b = word.as_bytes();
    b.len() == 3
        && b[0].is_ascii_digit()
        && b[1] == b'.'
        && b[2].is_ascii_digit()
        && (b'4'..=b'9').contains(&b[0])
}

/// `256gb` → 256, `1tb` → 1000 (and `1024gb` → 1000, `2048gb` → 2000).
fn capacity_gb(word: &str) -> Option<u32> {
    let (digits, factor) = word
        .strip_suffix("tb")
        .map(|d| (d, 1000))
        .or_else(|| word.strip_suffix("gb").map(|d| (d, 1)))?;
    let n: u32 = digits.parse().ok().filter(|n| *n > 0)?;
    Some(match n * factor {
        1024 => 1000,
        2048 => 2000,
        gb => gb,
    })
}

/// A short family and generation: `s25`, `buds3`, `ps5`, `ddr5`, `g5`.
fn is_model_number(word: &str) -> bool {
    let letters = word.chars().take_while(char::is_ascii_lowercase).count();
    let digits = &word[letters..];
    (1..=6).contains(&letters)
        && (1..=2).contains(&digits.len())
        && digits.chars().all(|c| c.is_ascii_digit())
        && !matches!(word, "hz" | "gb" | "tb")
}

/// The stable start of a hyphenated model code: `afn-40-bi` → `afn-40`, `hw-q600h` → `hw-q600`.
fn model_family(word: &str) -> Option<String> {
    let (head, rest) = word.split_once('-')?;
    if !(2..=5).contains(&head.len()) || !head.chars().all(|c| c.is_ascii_lowercase()) {
        return None;
    }
    // `ath-m50xbt2` → `ath-m50`, `ath-cks50tw2bk` → `ath-cks50`: two different headphones (owner's S6).
    let skip = rest.chars().take_while(char::is_ascii_lowercase).count();
    if skip > 3 {
        return None;
    }
    let digits: String = rest
        .chars()
        .skip(skip)
        .take_while(char::is_ascii_digit)
        .collect();
    (digits.len() >= 2).then(|| format!("{head}-{}", &rest[..skip + digits.len()]))
}

/// `SM-R630/ZD` → `smr630zd`.
fn compact(code: &str) -> String {
    code.to_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect()
}

/// 1–5 letters, then 3–4 digits, then up to 8 letters: `smr630`, `hwq600h`, `cfi2114b`, `sms947bzkjzto`.
fn is_model_code(word: &str) -> bool {
    let letters = word.chars().take_while(char::is_ascii_lowercase).count();
    let rest = &word[letters..];
    let digits = rest.chars().take_while(char::is_ascii_digit).count();
    let tail = &rest[digits..];
    (1..=5).contains(&letters)
        && (3..=4).contains(&digits)
        && tail.len() <= 8
        && tail.chars().all(|c| c.is_ascii_lowercase())
}

/// The model without its colour and region letters: `sms947bzkjzto` → `sms947b` (Samsung: `zk` black, `zto` Brazil).
fn code_family(code: &str) -> &str {
    let end = code
        .find(|c: char| c.is_ascii_digit())
        .and_then(|d| {
            code[d..]
                .find(|c: char| !c.is_ascii_digit())
                .map(|t| d + t + 1)
        })
        .unwrap_or(code.len());
    &code[..end.min(code.len())]
}

/// Equal, or one is the other plus a short regional suffix (`smr420` ≈ `smr420n`).
fn same_code(a: &str, b: &str) -> bool {
    let (short, long) = if a.len() <= b.len() { (a, b) } else { (b, a) };
    long.starts_with(short) && long.len() - short.len() <= 2
}

/// How much of the item's title the candidate's has (0..=100), numbers and codes weighing 3×.
fn title_score(ours: &str, theirs: &str) -> i64 {
    let split = |t: &str| -> Vec<String> {
        let mut spaced = String::with_capacity(t.len() + 8);
        let mut prev: Option<char> = None;
        for c in t.chars() {
            if prev.is_some_and(|p| p.is_ascii_alphabetic() != c.is_ascii_alphabetic())
                && c.is_ascii_alphanumeric()
                && prev.is_some_and(|p| p.is_ascii_alphanumeric())
            {
                spaced.push(' ');
            }
            spaced.push(c);
            prev = Some(c);
        }
        spaced
            .split(|c: char| !(c.is_ascii_alphanumeric() || c == '.'))
            .filter(|w| !w.is_empty())
            .map(str::to_owned)
            .collect()
    };
    let weight = |w: &str| {
        if w.chars().any(|c| c.is_ascii_digit()) {
            3
        } else {
            1
        }
    };
    let tokens = |t: &str| -> Vec<String> {
        split(t)
            .into_iter()
            .filter(|w| !COMMON.contains(&w.as_str()))
            .collect()
    };
    let (ours, theirs) = (tokens(ours), tokens(theirs));
    // How much of `base` the `other` title has. A capacity `other` does not state is not held against it (a
    // conflicting one is vetoed before this): "PlayStation®5 Slim Edição Digital" leaves out the 825GB.
    let coverage = |base: &[String], other: &[String]| -> i64 {
        let unit = |w: &str| matches!(w, "gb" | "tb");
        let mut kept: Vec<&String> = Vec::with_capacity(base.len());
        for w in base {
            if unit(w) && !other.iter().any(|o| unit(o)) {
                kept.pop_if(|n| n.chars().all(|c| c.is_ascii_digit()));
            } else {
                kept.push(w);
            }
        }
        let total: i64 = kept.iter().map(|w| weight(w)).sum();
        let hit: i64 = kept
            .iter()
            .filter(|w| other.contains(w))
            .map(|w| weight(w))
            .sum();
        if total == 0 { 0 } else { hit * 100 / total }
    };
    let ours_in_theirs = coverage(&ours, &theirs);
    // A short, exact title ("Galaxy Buds3 FE, Fone de Ouvido, Galaxy AI, Preto") against a long marketing one is
    // measured by the short one, but only when it keeps every number of ours (the "3" of Buds3, a size, a model
    // number): "Galaxy Buds FE" must not pass for "Galaxy Buds3 FE" (journey of 2026-11-28).
    let keeps_numbers = ours
        .iter()
        .filter(|w| w.chars().all(|c| c.is_ascii_digit()))
        .all(|n| theirs.contains(n));
    if keeps_numbers {
        ours_in_theirs.max(coverage(&theirs, &ours))
    } else {
        ours_in_theirs
    }
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    /// Spike S6: 11 real products, 90 search results labelled by hand (docs/spikes.md).
    #[test]
    fn the_s6_candidates_never_get_a_false_same_and_no_true_product_is_lost() {
        let fixture: Value =
            serde_json::from_str(include_str!("../../tests/fixtures/s6-candidates.json"))
                .unwrap_or_else(|e| panic!("{e}"));
        let mut table = [[0; 3]; 2];
        for c in fixture["candidates"].as_array().into_iter().flatten() {
            let item = &fixture["items"][c["item"].as_str().unwrap_or_default()];
            let identity = ProductIdentity {
                gtin: item["gtin"].as_str().map(str::to_owned),
                brand: item["brand"].as_str().map(str::to_owned),
                mpn: item["mpn"].as_str().map(str::to_owned),
            };
            let seed = Seed {
                name: item["name"].as_str().unwrap_or_default(),
                identity: &identity,
                price_minor: item["price"].as_f64().map(to_minor),
            };
            let candidate = Candidate {
                url: String::new(),
                host: String::new(),
                store: String::new(),
                title: c["title"].as_str().unwrap_or_default().to_owned(),
                price_minor: c["price"].as_f64().map(to_minor),
                seller: None,
            };
            let m = judge(seed, &candidate, c["query"] == "gtin");
            let truth = c["same"].as_bool().unwrap_or_default();
            assert!(
                !truth || m.verdict != Verdict::Different,
                "lost a true product: {} {m:?}",
                candidate.title
            );
            assert!(
                truth || m.verdict != Verdict::Same,
                "false same: {} {m:?}",
                candidate.title
            );
            table[usize::from(truth)][m.verdict as usize] += 1;
        }
        // [different truth, same truth] × [same, probable, different]
        // The owner's run (2026-11-28) added 31: the GTA VI bundle and two other colours of the S26+ stay probable, by
        // design (the review card and the AI judge's "variant" answer them).
        assert_eq!(table, [[0, 4, 59], [10, 17, 0]]);
    }

    /// The owner's own products (2026-11-28): each false probable now has its veto, and a store's long Samsung code
    /// of the same model is a lead, not a conflict.
    #[test]
    fn plus_edition_disc_drive_and_model_family_are_told_apart() {
        let none = ProductIdentity::default();
        let reason = |name: &str, identity: &ProductIdentity, title: &str| {
            let seed = Seed {
                name,
                identity,
                price_minor: Some(429_900),
            };
            let candidate = Candidate {
                url: String::new(),
                host: String::new(),
                store: String::new(),
                title: title.into(),
                price_minor: Some(429_900),
                seller: None,
            };
            let m = judge(seed, &candidate, false);
            (m.verdict, m.reasons[0])
        };
        let s26_plus = "Celular Samsung Galaxy S26+ 5G, 256GB, 12GB RAM, Câmera Tripla de 50+12+10";
        assert_eq!(
            reason(
                s26_plus,
                &none,
                "Celular Samsung Galaxy S26 5G, 256GB, 12GB RAM, Câmera Tripla de 50+12+10"
            ),
            (Verdict::Different, "edition_conflict")
        );
        assert_eq!(
            reason(
                "PlayStation 5 Digital 825gb + Gran Turismo 7 E Astro Bot",
                &none,
                "PlayStation®5 Slim Disk - Pacote ASTRO BOT e Gran Turismo 7"
            ),
            (Verdict::Different, "media_conflict")
        );
        assert_eq!(
            reason(
                "Fone de Ouvido Sem Fio Audio-Technica ATH-M50XBT2, Preto",
                &none,
                "Fone De Ouvido Audio-technica Ath-cks50tw2bk Bluetooth In-ear Preto"
            ),
            (Verdict::Different, "model_code_conflict")
        );
        let mpn = ProductIdentity {
            mpn: Some("SM-S947BZKJZTO".into()),
            ..ProductIdentity::default()
        };
        assert_eq!(
            reason(
                s26_plus,
                &mpn,
                "Smartphone Samsung Galaxy S26+ 5g 256gb Preto Sm-s947bzkrzto"
            ),
            (Verdict::Probable, "code_family")
        );
        assert_eq!(
            reason(
                s26_plus,
                &mpn,
                "Smartphone Samsung Galaxy S26+ 5g 256gb Preto Sm-s942bzkszto"
            )
            .1,
            "mpn_conflict" // another model: S26 is s942, S26+ is s947
        );
    }

    /// Fixture prices are reais with two decimals.
    fn to_minor(reais: f64) -> i64 {
        format!("{reais:.2}")
            .replace('.', "")
            .parse()
            .unwrap_or_default()
    }

    #[test]
    fn a_bundle_matches_the_same_bundle_and_not_the_bare_console() {
        let identity = ProductIdentity::default();
        // Amazon, 2026-11-28 user journey: the PS5 with two games, and what Kabum's search returned for it
        let seed = Seed {
            name: "PlayStation®5 Slim Digital 825GB – Pacote ASTRO BOT e Gran Turismo 7",
            identity: &identity,
            price_minor: Some(429_990),
        };
        let candidate = |title: &str| Candidate {
            url: String::new(),
            host: String::new(),
            store: String::new(),
            title: title.into(),
            price_minor: Some(437_007),
            seller: None,
        };
        let fe = Seed {
            name: "Samsung Galaxy Buds3 Fe, Fone De Ouvido Sem Fio, Cancelamento Ativo De Ruído, Galaxy Ai Preto",
            identity: &identity,
            price_minor: Some(55_955),
        };
        let pro = judge(
            fe,
            &candidate(
                "Samsung Galaxy Buds3 Pro, Fone de Ouvido sem fio, Cancelamento de Ruído Inteligente",
            ),
            false,
        );
        assert_eq!(
            (pro.verdict, pro.reasons[0]),
            (Verdict::Different, "edition_conflict")
        );
        // Amazon's short title of the very same product, cheaper than Kabum: probable, not "nome diferente"
        let amazon = judge(
            fe,
            &candidate("Samsung Galaxy Buds3 FE,Fone de Ouvido,Galaxy AI,Preto"),
            false,
        );
        assert_eq!(amazon.verdict, Verdict::Probable);
        // the base Buds3 states no edition: another model line
        let base = judge(
            fe,
            &candidate(
                "Samsung Galaxy Buds3, Fone de Ouvido sem fio, som mais imersivo, Cancelamento Ativo de Ruído",
            ),
            false,
        );
        assert_eq!(base.verdict, Verdict::Different);
        // the first-generation Buds FE lacks the 3: not the same
        assert_eq!(
            judge(fe, &candidate("Fone de Ouvido Galaxy Buds FE"), false).verdict,
            Verdict::Different
        );
        let same_bundle = judge(
            seed,
            &candidate("Playstation 5 Digital 825gb + Dualsense + Gran Turismo 7 E Astro Bot"),
            false,
        );
        assert_eq!(same_bundle.verdict, Verdict::Probable);
        let bare = judge(
            seed,
            &candidate(
                "Console Sony PlayStation 5 Edição Digital Slim, SSD 825GB, Controle DualSense, Astro's Playroom",
            ),
            false,
        );
        assert_eq!(
            (bare.verdict, bare.reasons[0]),
            (Verdict::Different, "bundle")
        );
    }

    #[test]
    fn a_title_without_the_capacity_is_still_probable() {
        let identity = ProductIdentity::default();
        let seed = Seed {
            name: "Console Sony PlayStation 5 Slim Digital 825GB",
            identity: &identity,
            price_minor: Some(379_900),
        };
        let candidate = |title: &str| Candidate {
            url: String::new(),
            host: String::new(),
            store: String::new(),
            title: title.into(),
            price_minor: Some(369_900),
            seller: None,
        };
        // the engine run of Phase 6 step 3 left this one in "discarded"
        assert_eq!(
            judge(seed, &candidate("PlayStation®5 Slim Edição Digital"), false).verdict,
            Verdict::Probable
        );
        assert_eq!(
            judge(seed, &candidate("PlayStation 5 Slim Disk 1TB"), false).verdict,
            Verdict::Different
        );
    }

    #[test]
    fn queries_go_from_barcode_to_model_to_a_clean_title() {
        let identity = ProductIdentity {
            gtin: Some("08806099027193".into()),
            brand: Some("Samsung".into()),
            mpn: Some("HW-Q600H".into()),
        };
        let seed = Seed {
            name: "Soundbar Samsung Série Q HW-Q600H, Frete Grátis, 3.1.2 Canais",
            identity: &identity,
            price_minor: None,
        };
        assert_eq!(
            queries(seed),
            vec![
                SearchQuery::Gtin("8806099027193".into()),
                SearchQuery::Model("HW-Q600H".into()),
                SearchQuery::Title("soundbar samsung serie q hw-q600h 3.1.2 canais".into()),
            ]
        );
    }

    #[test]
    fn model_codes_match_with_a_regional_suffix_and_conflict_on_the_family() {
        assert!(same_code("smr420n", "smr420"));
        assert!(!same_code("smr630", "smr640"));
        assert!(is_model_code("hwq600h") && is_model_code("cfi2114b"));
        assert!(!is_model_code("ls24f320galmzd") && !is_model_code("27"));
    }

    /// QA of 2026-11-28 on real results: what the first search left as `probable` or lost.
    #[test]
    fn same_model_other_capacity_voltage_or_generation_is_a_different_product() {
        let identity = ProductIdentity::default();
        let verdict = |ours: &str, theirs: &str| {
            let seed = Seed {
                name: ours,
                identity: &identity,
                price_minor: None,
            };
            let candidate = Candidate {
                url: String::new(),
                host: String::new(),
                store: String::new(),
                title: theirs.into(),
                price_minor: None,
                seller: None,
            };
            judge(seed, &candidate, false)
        };
        let nv3 =
            "SSD Kingston NV3, 1TB, M.2 2280, PCIe 4.0 x4, NVMe, Leitura: 6000 MB/s - SNV3S/1000G";
        assert_eq!(
            verdict(
                nv3,
                "Kingston NV3 2TB M.2 2280 NVMe SSD | PCIe 4.0 Gen 4x4 | SNV3S/2000G"
            )
            .reasons,
            ["capacity_conflict"]
        );
        // "para" in a marketing title is not an accessory (it vetoed the real product)
        let buried = verdict(
            nv3,
            "SSD Kingston NV3 1TB M.2 2280 NVMe Gen4, Desempenho e Eficiência para Upgrade de PC – SNV3S/1000G",
        );
        assert_eq!(buried.verdict, Verdict::Probable);
        let s25 = "Celular Samsung Galaxy S25 5G, 256GB, 12GB RAM, Tela Grande de 6.2\"";
        assert_eq!(
            verdict(
                s25,
                "Celular Samsung Galaxy S26 5G, 256GB, 12GB RAM, Tela Grande de 6.3\""
            )
            .reasons,
            ["model_number_conflict"]
        );
        assert_eq!(
            verdict(
                s25,
                "Celular Samsung Galaxy S25 5G, 512GB, 12GB RAM, Tela Grande de 6.2\""
            )
            .reasons,
            ["capacity_conflict"]
        );
        let fryer = "MONDIAL Fritadeira Sem Oleo Air Fryer 4L, Preto/Inox, 1500W, 110V - AFN-40-BI";
        assert_eq!(
            verdict(
                fryer,
                "Fritadeira Air Fryer 4l Mondial Preto/inox 1500w 220v AFN-40-BI"
            )
            .reasons,
            ["voltage_conflict"]
        );
        assert_eq!(
            verdict(fryer, "Fritadeira Sem Oleo Com Divisoria Air Fryer 4l Mondial Preto/inox 1500w Afd-40-bi 110v").reasons,
            ["model_code_conflict"]
        );
        // bivolt fits both voltages; a title that states no capacity is not held against
        assert_ne!(
            verdict(
                fryer,
                "Fritadeira Air Fryer 4L Mondial Preto/Inox 1500W Bivolt AFN-40-BI"
            )
            .verdict,
            Verdict::Different
        );
        assert_eq!(capacity_gb("1024gb"), Some(1000));
    }
}
