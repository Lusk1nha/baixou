//! The judge against a real model, never in a loop: `cargo test -p judge-llm --test live -- --ignored --nocapture`.
//! It asks about every spike S6 candidate the matching policy leaves `Probable` (the only ones the judge ever sees) and
//! prints how its opinions compare with the hand labels. Needs Ollama running; `BAIXOU_JUDGE_MODEL` picks the model
//! (default: the first chat model installed), `BAIXOU_JUDGE_ENDPOINT` and `BAIXOU_JUDGE_KEY` point it elsewhere.
//! `BAIXOU_JUDGE_EXAMPLES=3` shows the model 3 labelled pairs of each side from *other* items first, as the app does
//! with the person's own verdicts (D30).

use judge_llm::{Example, LlmJudge};
use serde_json::Value;
use watch::{Candidate, OpinionVerdict, ProductIdentity, Seed, Verdict, judge};

#[tokio::test]
#[ignore = "talks to a local model"]
async fn a_model_judges_the_s6_gray_zone() {
    let endpoint =
        std::env::var("BAIXOU_JUDGE_ENDPOINT").unwrap_or("http://localhost:11434/v1".into());
    let key = std::env::var("BAIXOU_JUDGE_KEY").ok();
    let probe = LlmJudge::new(&endpoint, "", key.as_deref()).unwrap_or_else(|e| panic!("{e:?}"));
    let models = probe.models().await.unwrap_or_else(|e| panic!("{e:?}"));
    let model = std::env::var("BAIXOU_JUDGE_MODEL")
        .ok()
        .or_else(|| models.first().cloned())
        .unwrap_or_else(|| panic!("no model installed"));
    let per_side: usize = std::env::var("BAIXOU_JUDGE_EXAMPLES")
        .ok()
        .and_then(|n| n.parse().ok())
        .unwrap_or(0);
    let fixture: Value = serde_json::from_str(include_str!(
        "../../watch/tests/fixtures/s6-candidates.json"
    ))
    .unwrap_or_else(|e| panic!("{e}"));
    let minor = |v: &Value| v.as_f64().map(|r| (r * 100.0).round() as i64);
    let probable = all_probable(&fixture);

    // [truth same, truth different] × [opinion same, variant, different]
    let mut table = [[0; 3]; 2];
    let mut failed = 0;
    let started = std::time::Instant::now();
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
            price_minor: minor(&item["price"]),
        };
        let candidate = Candidate {
            url: String::new(),
            host: String::new(),
            store: c["store"].as_str().unwrap_or("Loja").to_owned(),
            title: c["title"].as_str().unwrap_or_default().to_owned(),
            price_minor: minor(&c["price"]),
            seller: None,
        };
        if judge(seed, &candidate, c["query"] == "gtin").verdict != Verdict::Probable {
            continue;
        }
        let truth = c["same"].as_bool().unwrap_or_default();
        let item_key = c["item"].as_str().unwrap_or_default();
        let examples: Vec<Example> = [true, false]
            .into_iter()
            .flat_map(|side| {
                probable
                    .iter()
                    .filter(move |(item, e)| item.as_str() != item_key && e.same == side)
                    .take(per_side)
                    .map(|(_, e)| e.clone())
            })
            .collect();
        let llm = LlmJudge::new(&endpoint, &model, key.as_deref())
            .unwrap_or_else(|e| panic!("{e:?}"))
            .with_examples(examples);
        let opinion = match llm.ask(seed, &candidate).await {
            Ok(opinion) => opinion,
            Err(e) => {
                failed += 1;
                println!("--- {e:?} | {}", candidate.title);
                continue;
            }
        };
        table[usize::from(!truth)][opinion.verdict as usize] += 1;
        let mark = if (opinion.verdict == OpinionVerdict::Same) == truth {
            "ok "
        } else {
            "ERR"
        };
        println!(
            "{mark} truth={} ai={:?} | {} | {}",
            if truth { "same" } else { "diff" },
            opinion.verdict,
            candidate.title,
            opinion.reason
        );
    }
    println!(
        "{model} ({per_side} examples per side): [truth same, truth different] × [same, variant, different] = {table:?}, {failed} unreadable, in {:?}",
        started.elapsed()
    );
}

/// The fixture's pairs the policy leaves `Probable`, labelled: (item key, pair).
fn all_probable(fixture: &Value) -> Vec<(String, Example)> {
    fixture["candidates"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|c| {
            let item = &fixture["items"][c["item"].as_str()?];
            let identity = ProductIdentity {
                gtin: item["gtin"].as_str().map(str::to_owned),
                brand: item["brand"].as_str().map(str::to_owned),
                mpn: item["mpn"].as_str().map(str::to_owned),
            };
            let seed = Seed {
                name: item["name"].as_str()?,
                identity: &identity,
                price_minor: item["price"].as_f64().map(|r| (r * 100.0).round() as i64),
            };
            let candidate = Candidate {
                url: String::new(),
                host: String::new(),
                store: String::new(),
                title: c["title"].as_str()?.to_owned(),
                price_minor: c["price"].as_f64().map(|r| (r * 100.0).round() as i64),
                seller: None,
            };
            (judge(seed, &candidate, c["query"] == "gtin").verdict == Verdict::Probable).then(
                || {
                    (
                        c["item"].as_str().unwrap_or_default().to_owned(),
                        Example {
                            watched: seed.name.to_owned(),
                            result: candidate.title,
                            same: c["same"].as_bool().unwrap_or_default(),
                        },
                    )
                },
            )
        })
        .collect()
}
