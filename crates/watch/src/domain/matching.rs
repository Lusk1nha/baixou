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
    "para",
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
const BUNDLE: &[&str] = &["+", "kit", "combo"];
/// Words too common to tell products apart.
const COMMON: &[&str] = &[
    "de", "com", "sem", "e", "o", "a", "para", "fone", "ouvido", "fio", "preto", "monitor",
    "gamer", "galaxy", "samsung", "console",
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
    if has(&their_words, BUNDLE) && !has(&our_words, BUNDLE) {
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
    } else {
        different("title_different")
    }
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
    out.replace("''", "\u{1}")
        .replace("’’", "\u{1}")
        .replace('\u{1}', " pol ")
        .replace("full hd", "fhd")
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
        let unit = matches!(w, "hz" | "gb" | "tb" | "w");
        match out.last_mut() {
            Some(prev) if unit && prev.chars().all(|c| c.is_ascii_digit()) => prev.push_str(w),
            _ => out.push(w.to_owned()),
        }
    }
    out
}

const OLED: usize = 4;

/// Attributes that make two listings different products when both state them and they differ.
fn attributes(words: &[String]) -> [(&'static str, Vec<String>); 5] {
    let mut inch = Vec::new();
    let mut hz = Vec::new();
    let mut res = Vec::new();
    let mut channels = Vec::new();
    let mut oled = Vec::new();
    for (i, w) in words.iter().enumerate() {
        let next = words.get(i + 1).map(String::as_str);
        let digits = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit());
        if digits(w) && w.len() == 2 && matches!(next, Some("pol" | "polegadas" | "p")) {
            inch.push(w.clone());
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
    }
    [
        ("inch_conflict", inch),
        ("hz_conflict", hz),
        ("resolution_conflict", res),
        ("channels_conflict", channels),
        ("edition_conflict", oled),
    ]
}

/// `SM-R630/ZD` → `smr630zd`.
fn compact(code: &str) -> String {
    code.to_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect()
}

/// 1–5 letters, then 3–4 digits, then up to 6 letters: `smr630`, `hwq600h`, `cfi2114b`.
fn is_model_code(word: &str) -> bool {
    let letters = word.chars().take_while(char::is_ascii_lowercase).count();
    let rest = &word[letters..];
    let digits = rest.chars().take_while(char::is_ascii_digit).count();
    let tail = &rest[digits..];
    (1..=5).contains(&letters)
        && (3..=4).contains(&digits)
        && tail.len() <= 6
        && tail.chars().all(|c| c.is_ascii_lowercase())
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
    let theirs = split(theirs);
    let weight = |w: &str| {
        if w.chars().any(|c| c.is_ascii_digit()) {
            3
        } else {
            1
        }
    };
    // A capacity the candidate does not state is not held against it (a conflicting one is vetoed before this):
    // "PlayStation®5 Slim Edição Digital" leaves out the 825GB of "PS5 Slim Digital 825GB".
    let unit = |w: &str| matches!(w, "gb" | "tb");
    let states_capacity = theirs.iter().any(|w| unit(w));
    let mut ours: Vec<String> = split(ours)
        .into_iter()
        .filter(|w| !COMMON.contains(&w.as_str()))
        .collect();
    if !states_capacity {
        let mut kept = Vec::with_capacity(ours.len());
        for w in ours {
            if unit(&w) {
                kept.pop_if(|n: &mut String| n.chars().all(|c| c.is_ascii_digit()));
            } else {
                kept.push(w);
            }
        }
        ours = kept;
    }
    let total: i64 = ours.iter().map(|w| weight(w)).sum();
    let hit: i64 = ours
        .iter()
        .filter(|w| theirs.contains(w))
        .map(|w| weight(w))
        .sum();
    if total == 0 { 0 } else { hit * 100 / total }
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    /// Spike S6: 6 real products, 59 search results labelled by hand (docs/spikes.md).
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
        assert_eq!(table, [[0, 1, 38], [10, 10, 0]]);
    }

    /// Fixture prices are reais with two decimals.
    fn to_minor(reais: f64) -> i64 {
        format!("{reais:.2}")
            .replace('.', "")
            .parse()
            .unwrap_or_default()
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
}
