//! The judge against a real model, never in a loop: `cargo test -p judge-llm --test live -- --ignored --nocapture`.
//! It asks about every spike S6 candidate the matching policy leaves `Probable` (the only ones the judge ever sees) and
//! prints how its opinions compare with the hand labels. Needs Ollama running; `BAIXOU_JUDGE_MODEL` picks the model
//! (default: the first chat model installed), `BAIXOU_JUDGE_ENDPOINT` and `BAIXOU_JUDGE_KEY` point it elsewhere.

use judge_llm::LlmJudge;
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
    let llm = LlmJudge::new(&endpoint, &model, key.as_deref()).unwrap_or_else(|e| panic!("{e:?}"));
    let fixture: Value = serde_json::from_str(include_str!(
        "../../watch/tests/fixtures/s6-candidates.json"
    ))
    .unwrap_or_else(|e| panic!("{e}"));
    let minor = |v: &Value| v.as_f64().map(|r| (r * 100.0).round() as i64);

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
        "{model}: [truth same, truth different] × [same, variant, different] = {table:?}, {failed} unreadable, in {:?}",
        started.elapsed()
    );
}
