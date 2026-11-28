//! A few real questions to a local model, never in a loop: `cargo test -p judge-llm --test live -- --ignored
//! --nocapture`. Needs Ollama running; `BAIXOU_JUDGE_MODEL` picks the model (default: the first one installed),
//! `BAIXOU_JUDGE_ENDPOINT` and `BAIXOU_JUDGE_KEY` point it at another endpoint.

use judge_llm::LlmJudge;
use watch::{Candidate, OpinionVerdict, ProductIdentity, Seed};

#[tokio::test]
#[ignore = "talks to a local model"]
async fn a_local_model_judges_the_s6_gray_zone() {
    let endpoint =
        std::env::var("BAIXOU_JUDGE_ENDPOINT").unwrap_or("http://localhost:11434/v1".into());
    let key = std::env::var("BAIXOU_JUDGE_KEY").ok();
    let probe = LlmJudge::new(&endpoint, "", key.as_deref()).unwrap_or_else(|e| panic!("{e:?}"));
    let models = probe.models().await.unwrap_or_else(|e| panic!("{e:?}"));
    let model = std::env::var("BAIXOU_JUDGE_MODEL")
        .ok()
        .or_else(|| models.first().cloned())
        .unwrap_or_else(|| panic!("no model installed"));
    println!("models: {models:?}; asking {model}");
    let judge =
        LlmJudge::new(&endpoint, &model, key.as_deref()).unwrap_or_else(|e| panic!("{e:?}"));
    let identity = ProductIdentity {
        gtin: None,
        brand: Some("Sony".into()),
        mpn: None,
    };
    let seed = Seed {
        name: "Console PlayStation 5 Slim Edição Digital 825GB Branco",
        identity: &identity,
        price_minor: Some(379_900),
    };
    let cases = [
        (
            "PlayStation®5 Slim Edição Digital",
            369_900,
            OpinionVerdict::Same,
        ),
        (
            "Console PlayStation 5 Slim Mídia Física 1TB",
            429_900,
            OpinionVerdict::Variant,
        ),
        (
            "Controle DualSense PS5 Branco",
            44_900,
            OpinionVerdict::Different,
        ),
    ];
    let mut right = 0;
    for (title, price, truth) in cases {
        let candidate = Candidate {
            url: String::new(),
            host: "amazon.com.br".into(),
            store: "Amazon".into(),
            title: title.into(),
            price_minor: Some(price),
            seller: None,
        };
        let started = std::time::Instant::now();
        let opinion = judge
            .ask(seed, &candidate)
            .await
            .unwrap_or_else(|e| panic!("{e:?}"));
        right += usize::from(opinion.verdict == truth);
        println!(
            "{title} → {:?} ({:?}) in {:?}: {}",
            opinion.verdict,
            truth,
            started.elapsed(),
            opinion.reason
        );
    }
    println!("{right}/3 right");
}
