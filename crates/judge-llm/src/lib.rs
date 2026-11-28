//! The AI judge (D16, D22): asks a chat model whether a `Probable` candidate is the watched product. Any
//! OpenAI-compatible endpoint works: Ollama on the user's own machine first (free, offline, nothing leaves it), or a
//! hosted one with the user's key. Only the two listings are sent.
//!
//! The key travels in a header and transport errors are never formatted, so it never reaches a log or an error.

use std::time::Duration;

use kernel::BoxFuture;
use serde_json::{Value, json};
use watch::{Candidate, MatchJudge, Opinion, OpinionVerdict, Seed};

/// A local model on a CPU loads on its first call and can take a while.
const TIMEOUT: Duration = Duration::from_secs(90);
/// The model's reason is shown in the review card: one short line.
const REASON_MAX_CHARS: usize = 160;

const INSTRUCTIONS: &str = "You compare two listings from Brazilian online stores and decide whether a buyer of \
the search result gets exactly the watched product. Stores write titles differently: extra features, marketing words, \
a missing model code, and a colour or size stated by only one of them are NOT differences. A \
difference is an attribute both listings state with different values (27 vs 32 inches, 825GB vs 1TB, Pro vs FE, \
preto vs branco), or a result that is an accessory, a bundle, used or refurbished. Answer only with JSON: \
{\"verdict\": \"same\" | \"variant\" | \"different\", \"reason\": \"...\"}. same: no difference. variant: \
the same model line with a different colour, capacity, size, voltage or edition. different: another product, an \
accessory, a bundle, a used or refurbished item. The reason is one short sentence in Brazilian Portuguese (pt-BR) \
for the buyer, about the search result.";

/// Why a call failed. Codes are shared with the frontend.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JudgeError {
    /// Nothing answers at that address (Ollama not running), a 5xx or a rate limit.
    Unreachable,
    /// The endpoint wants a (valid) key.
    Unauthorized,
    /// Wrong address, or a model the endpoint does not have.
    NotFound,
    /// Anything else, including an answer that is not the JSON asked for.
    Failed,
}

impl JudgeError {
    /// Stable code; the frontend maps it to pt-BR text.
    #[must_use]
    pub const fn code(self) -> &'static str {
        match self {
            Self::Unreachable => "judge.unreachable",
            Self::Unauthorized => "judge.unauthorized",
            Self::NotFound => "judge.not_found",
            Self::Failed => "judge.failed",
        }
    }
}

/// A verdict the person already gave on a probable result: what they call the same product (D30).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Example {
    /// The watched item's name.
    pub watched: String,
    /// The result's title.
    pub result: String,
    /// Accepted (`true`) or discarded.
    pub same: bool,
}

/// One endpoint and model.
pub struct LlmJudge {
    client: wreq::Client,
    endpoint: String,
    model: String,
    key: Option<String>,
    examples: Vec<Example>,
}

impl LlmJudge {
    /// `endpoint` is the API base (`http://localhost:11434/v1`); `key` is optional (Ollama needs none).
    ///
    /// # Errors
    /// `NotFound` when the endpoint is not an http(s) address; `Failed` when the HTTP client cannot start.
    pub fn new(endpoint: &str, model: &str, key: Option<&str>) -> Result<Self, JudgeError> {
        let endpoint = endpoint.trim().trim_end_matches('/');
        if !(endpoint.starts_with("http://") || endpoint.starts_with("https://")) {
            return Err(JudgeError::NotFound);
        }
        let client = wreq::Client::builder()
            .timeout(TIMEOUT)
            .build()
            .map_err(|_| JudgeError::Failed)?;
        Ok(Self {
            client,
            endpoint: endpoint.to_owned(),
            model: model.trim().to_owned(),
            key: key
                .map(str::trim)
                .filter(|k| !k.is_empty())
                .map(str::to_owned),
            examples: Vec::new(),
        })
    }

    /// The person's own verdicts, shown to the model as earlier answers before each question.
    #[must_use]
    pub fn with_examples(mut self, examples: Vec<Example>) -> Self {
        self.examples = examples;
        self
    }

    /// The chat models the endpoint offers (`GET /models`), for Settings to pick from. Proves the address and the key.
    ///
    /// # Errors
    /// See [`JudgeError`].
    pub async fn models(&self) -> Result<Vec<String>, JudgeError> {
        let body = self
            .call(self.client.get(format!("{}/models", self.endpoint)))
            .await?;
        let mut models: Vec<String> = body["data"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|m| m["id"].as_str().map(str::to_owned))
            // Embedding models cannot chat.
            .filter(|id| !id.contains("embed"))
            .collect();
        models.sort();
        Ok(models)
    }

    /// Asks about one candidate.
    ///
    /// # Errors
    /// See [`JudgeError`].
    pub async fn ask(&self, seed: Seed<'_>, candidate: &Candidate) -> Result<Opinion, JudgeError> {
        let body = json!({
            "model": self.model,
            "temperature": 0,
            "response_format": { "type": "json_object" },
            "messages": messages(&self.examples, seed, candidate),
        });
        let request = self
            .client
            .post(format!("{}/chat/completions", self.endpoint))
            .header("content-type", "application/json")
            .body(body.to_string());
        let answer = self.call(request).await?;
        opinion(
            answer["choices"][0]["message"]["content"]
                .as_str()
                .unwrap_or_default(),
        )
        .ok_or(JudgeError::Failed)
    }

    async fn call(&self, request: wreq::RequestBuilder) -> Result<Value, JudgeError> {
        let request = match &self.key {
            Some(key) => request.header("authorization", format!("Bearer {key}")),
            None => request,
        };
        let response = request.send().await.map_err(|_| JudgeError::Unreachable)?;
        let status = response.status().as_u16();
        let text = response.text().await.map_err(|_| JudgeError::Unreachable)?;
        match status {
            200..=299 => serde_json::from_str(&text).map_err(|_| JudgeError::Failed),
            401 | 403 => Err(JudgeError::Unauthorized),
            404 => Err(JudgeError::NotFound),
            429 | 500.. => Err(JudgeError::Unreachable),
            _ => Err(JudgeError::Failed),
        }
    }
}

impl MatchJudge for LlmJudge {
    fn opinion<'a>(
        &'a self,
        seed: Seed<'a>,
        candidate: &'a Candidate,
    ) -> BoxFuture<'a, Option<Opinion>> {
        Box::pin(async move {
            match self.ask(seed, candidate).await {
                Ok(opinion) => Some(opinion),
                Err(e) => {
                    tracing::info!(code = e.code(), host = %candidate.host, "judge gave no opinion");
                    None
                }
            }
        })
    }
}

/// The two listings, as the model reads them. No prices: the policy already judged them (`price_outlier`), and with
/// prices small models called most true matches different (S6 gray zone, qwen2.5:7b: 2/10 right with, 7/10 without).
fn question(seed: Seed<'_>, candidate: &Candidate) -> String {
    let mut text = format!("Watched product: {}", seed.name);
    for (label, value) in [
        ("Brand", &seed.identity.brand),
        ("Model code", &seed.identity.mpn),
    ] {
        if let Some(value) = value {
            text.push_str(&format!("\n{label}: {value}"));
        }
    }
    text.push_str(&format!(
        "\n\nSearch result ({}): {}",
        candidate.store, candidate.title
    ));
    if let Some(seller) = &candidate.seller {
        text.push_str(&format!("\nSeller: {seller}"));
    }
    text
}

/// The instructions with the person's verdicts as reference (not as earlier answers: a small model copies the last
/// one, measured in the S6 gray zone), then the question.
fn messages(examples: &[Example], seed: Seed<'_>, candidate: &Candidate) -> Vec<Value> {
    let mut system = INSTRUCTIONS.to_owned();
    if !examples.is_empty() {
        system.push_str(
            "\n\nFor reference only, pairs this buyer already decided on other products. They show how strict \
             the buyer is; never copy their answer, judge the new pair on its own attributes:",
        );
        for e in examples {
            let decided = if e.same {
                "accepted as the same"
            } else {
                "rejected"
            };
            system.push_str(&format!(
                "\n- watched \"{}\", result \"{}\": {decided}",
                e.watched, e.result
            ));
        }
    }
    vec![
        json!({ "role": "system", "content": system }),
        json!({ "role": "user", "content": question(seed, candidate) }),
    ]
}

/// The model's JSON, tolerant of what small models add around it (a code fence, a sentence, capitals).
fn opinion(content: &str) -> Option<Opinion> {
    let json = &content[content.find('{')?..=content.rfind('}')?];
    let value: Value = serde_json::from_str(json).ok()?;
    let verdict = OpinionVerdict::parse(&value["verdict"].as_str()?.trim().to_lowercase())?;
    let reason: String = value["reason"]
        .as_str()?
        .trim()
        .chars()
        .take(REASON_MAX_CHARS)
        .collect();
    (!reason.is_empty()).then_some(Opinion { verdict, reason })
}

#[cfg(test)]
mod tests {
    use watch::ProductIdentity;

    use super::*;

    #[test]
    fn the_answer_is_read_through_what_small_models_wrap_it_in() {
        let fenced = "```json\n{\"verdict\": \"Variant\", \"reason\": \" Outra cor. \"}\n```";
        assert_eq!(
            opinion(fenced),
            Some(Opinion {
                verdict: OpinionVerdict::Variant,
                reason: "Outra cor.".into()
            })
        );
        assert_eq!(opinion("{\"verdict\": \"maybe\", \"reason\": \"?\"}"), None);
        assert_eq!(opinion("{\"verdict\": \"same\", \"reason\": \"\"}"), None);
        assert_eq!(opinion("Sim, é o mesmo."), None);
    }

    #[test]
    fn the_question_holds_only_the_two_titles_and_identifiers() {
        let identity = ProductIdentity {
            gtin: Some("0711719577294".into()),
            brand: Some("Sony".into()),
            mpn: None,
        };
        let seed = Seed {
            name: "Console PS5 Slim Digital 825GB",
            identity: &identity,
            price_minor: Some(428_905),
        };
        let candidate = Candidate {
            url: "https://www.amazon.com.br/dp/B1".into(),
            host: "amazon.com.br".into(),
            store: "Amazon".into(),
            title: "PlayStation 5 Slim Edição Digital".into(),
            price_minor: Some(399_900),
            seller: None,
        };
        assert_eq!(
            question(seed, &candidate),
            "Watched product: Console PS5 Slim Digital 825GB\nBrand: Sony\n\n\
             Search result (Amazon): PlayStation 5 Slim Edição Digital"
        );
    }

    #[test]
    fn the_persons_verdicts_are_reference_in_the_instructions_not_earlier_answers() {
        let identity = ProductIdentity::default();
        let seed = Seed {
            name: "Galaxy S26+",
            identity: &identity,
            price_minor: None,
        };
        let candidate = Candidate {
            url: String::new(),
            host: String::new(),
            store: "Kabum".into(),
            title: "Galaxy S26+ Preto".into(),
            price_minor: None,
            seller: None,
        };
        let examples = [Example {
            watched: "PS5 Digital".into(),
            result: "PS5 Slim Disk".into(),
            same: false,
        }];
        let m = messages(&examples, seed, &candidate);
        assert_eq!(m.len(), 2);
        assert!(m[0]["content"].as_str().is_some_and(|c| {
            c.ends_with("watched \"PS5 Digital\", result \"PS5 Slim Disk\": rejected")
        }));
        assert_eq!(messages(&[], seed, &candidate)[0]["content"], INSTRUCTIONS);
    }

    #[test]
    fn only_http_endpoints_are_accepted() {
        assert!(LlmJudge::new("localhost:11434", "phi3", None).is_err());
        assert!(LlmJudge::new("http://localhost:11434/v1/", "phi3", Some(" ")).is_ok());
    }
}
