//! `FlightSource` over Google Flights (docs/spikes.md, S3). One plain request per route and date to the results page,
//! which is server-rendered; each flight carries an accessibility label in pt-BR such as `A partir de 315 Reais
//! brasileiros. Voo direto da Gol. Sai do aeroporto … às 22:05 … chega … às 00:25 …`. Page text never leaves this
//! crate: everything becomes a [`FlightOutcome`].

use kernel::BoxFuture;
use source_store::{Fetcher, PlainFetcher};
use url::form_urlencoded::byte_serialize;
use watch::{Fare, FlightOutcome, FlightQuery, FlightSource, FlightVerdict};

/// Reads Google Flights at rung 1.
pub struct GoogleFlights(PlainFetcher);

impl GoogleFlights {
    /// # Errors
    /// When the TLS backend cannot start.
    pub fn new() -> Result<Self, wreq::Error> {
        PlainFetcher::new().map(Self)
    }
}

impl FlightSource for GoogleFlights {
    fn search_flight<'a>(&'a self, query: &'a FlightQuery) -> BoxFuture<'a, FlightOutcome> {
        Box::pin(async move {
            let Some(page) = self.0.get(&search_url(query)).await else {
                return FlightOutcome::Network;
            };
            let outcome = for_passengers(
                read_results(page.status, &page.final_url, &page.body),
                query.passengers,
            );
            tracing::debug!(
                outcome = outcome.kind(),
                status = page.status,
                "flight search"
            );
            outcome
        })
    }
}

/// The natural-language search S3 used; `hl=pt-BR` keeps the labels in the language the parser reads.
// Google's natural-language query does not take passengers (2026-11-28: "for 2 adults", "with 2 adults" and
// `px=2` all gave the 1-adult page or the home page), so the page is read for 1 adult and [`for_passengers`] scales it.
#[must_use]
pub fn search_url(q: &FlightQuery) -> String {
    let when = match &q.return_date {
        Some(back) => format!("on {} through {back}", q.depart_date),
        None => format!("on {} oneway", q.depart_date),
    };
    let text = format!(
        "Flights to {} from {} {when}",
        place_query(&q.destination),
        place_query(&q.origin)
    );
    let encoded: String = byte_serialize(text.as_bytes()).collect();
    format!("https://www.google.com/travel/flights?q={encoded}&hl=pt-BR&gl=BR&curr=BRL")
}

/// How a place is written in the query. A picked airport (`São Paulo (GRU)`) goes as `GRU airport`: spike S8 showed
/// a city name can mean another place (`Roma` found no fares, `Rome` did), a bare `CJC` is not understood but
/// `CJC airport` is. Free text from older watches goes as typed.
#[must_use]
pub fn place_query(place: &str) -> String {
    let code = place
        .trim()
        .strip_suffix(')')
        .and_then(|rest| rest.rsplit_once('('))
        .map(|(_, code)| code)
        .filter(|code| code.len() == 3 && code.bytes().all(|b| b.is_ascii_uppercase()));
    code.map_or_else(|| place.trim().to_owned(), |c| format!("{c} airport"))
}

/// Fares and the "cheaper than usual" amount for `adults` travelling together: the page prices one adult, and the
/// same fare costs the same for each (seat buckets can make a party of several dearer, which this does not see).
#[must_use]
pub fn for_passengers(outcome: FlightOutcome, adults: u8) -> FlightOutcome {
    let n = i64::from(adults.max(1));
    match outcome {
        FlightOutcome::Fares { mut fares, verdict } => {
            for fare in &mut fares {
                fare.price_minor *= n;
            }
            let verdict = match verdict {
                Some(FlightVerdict::Low(Some(amount))) => {
                    Some(FlightVerdict::Low(Some(amount * n)))
                }
                other => other,
            };
            FlightOutcome::Fares { fares, verdict }
        }
        other => other,
    }
}

/// A results page to an outcome: blocks by status and signature, fares from the labels, the home page (a place
/// Google did not understand, S3: `to CJC`) as `NotFound`.
#[must_use]
pub fn read_results(status: u16, final_url: &str, body: &str) -> FlightOutcome {
    if matches!(status, 403 | 429)
        || final_url.contains("/sorry/")
        || body.contains("unusual traffic")
    {
        return FlightOutcome::Blocked {
            signal: format!("http_{status}"),
        };
    }
    if !(200..300).contains(&status) {
        return FlightOutcome::Blocked {
            signal: format!("http_{status}"),
        };
    }
    let fares = fares(body);
    if !fares.is_empty() {
        return FlightOutcome::Fares {
            fares,
            verdict: verdict(body),
        };
    }
    if body.contains("Google Voos</title>") || body.contains("Google Flights</title>") {
        FlightOutcome::NotFound
    } else {
        FlightOutcome::Blocked {
            signal: "unexpected_page".into(),
        }
    }
}

/// Every distinct flight in the labels.
fn fares(body: &str) -> Vec<Fare> {
    let mut out: Vec<Fare> = Vec::new();
    for raw in body.split("aria-label=\"").skip(1) {
        let label = unescape(raw.split('"').next().unwrap_or_default());
        if let Some(fare) = fare(&label)
            && !out.contains(&fare)
        {
            out.push(fare);
        }
    }
    out
}

fn fare(label: &str) -> Option<Fare> {
    let rest = label
        .strip_prefix("A partir de ")
        .or_else(|| label.strip_prefix("Preço total a partir de "))?;
    let (amount, rest) = rest.split_once(" Reais brasileiros")?;
    let reais: i64 = amount.replace('.', "").parse().ok()?;
    let (airline, stops) =
        if let Some(direct) = after_any(rest, &["Voo direto da ", "Voo direto do "]) {
            (direct.split('.').next()?.to_owned(), 0)
        } else {
            let tail = after_any(rest, &["Voo da ", "Voo do "])?;
            let (airline, stops) = tail.split_once(" com ")?;
            (airline.to_owned(), stops.split(' ').next()?.parse().ok()?)
        };
    Some(Fare {
        price_minor: reais * 100,
        airline,
        stops,
        departs: time_after(rest, " Sai ")?,
        arrives: time_after(rest, " chega ")?,
    })
}

fn after_any<'a>(text: &'a str, markers: &[&str]) -> Option<&'a str> {
    markers
        .iter()
        .find_map(|m| text.split_once(m).map(|(_, rest)| rest))
}

/// The first `às HH:MM` after `marker`.
fn time_after(text: &str, marker: &str) -> Option<String> {
    let (_, rest) = text.split_once(marker)?;
    let (_, at) = rest.split_once(" às ")?;
    let time = at.get(..5)?;
    (time.as_bytes()[2] == b':' && time.replace(':', "").bytes().all(|b| b.is_ascii_digit()))
        .then(|| time.to_owned())
}

/// `Os preços estão <b>baixos</b> no momento (R$ 116 mais barato…)` → `Low(Some(11_600))`.
fn verdict(body: &str) -> Option<FlightVerdict> {
    let (_, rest) = body.split_once("Os preços estão")?;
    let text = strip_tags(rest.get(..rest.len().min(600))?);
    let text = text.trim_start();
    if text.starts_with("baixos") {
        let amount = text
            .split_once("R$")
            .and_then(|(_, a)| a.trim_start().split(' ').next())
            .and_then(|a| a.replace('.', "").parse::<i64>().ok())
            .map(|reais| reais * 100);
        Some(FlightVerdict::Low(amount))
    } else if text.starts_with("normais") {
        Some(FlightVerdict::Normal)
    } else if text.starts_with("altos") {
        Some(FlightVerdict::High)
    } else {
        None
    }
}

fn strip_tags(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for c in html.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            c if !in_tag => out.push(c),
            _ => {}
        }
    }
    unescape(&out)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn unescape(text: &str) -> String {
    text.replace("&nbsp;", " ")
        .replace("&#39;", "'")
        .replace("&quot;", "\"")
        .replace("&amp;", "&")
}
