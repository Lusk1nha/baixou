//! FindOffers, AcceptCandidate, RejectCandidate, SearchDue: the same product in other stores (Phase 6; D15, D16).
//! Searches run outside any transaction, through the same `Polite` gap and circuit breaker as checks; the user
//! confirms before anything is watched.

use kernel::DAY_MS;

use crate::{
    Candidate, ItemStatus, ManualSearch, Match, OfferStatus, Result, SearchOutcome, SearchQuery,
    Seed, Verdict, WatchError, WatchEvent, WatchItem, application::ladder::host_profile, judge,
    queries,
};

use super::{super::Watch, offers::Added};

/// Results kept per search: the first page's top, as in spike S6.
const PER_SEARCH: usize = 6;
/// An item is searched again once a week (docs/SOURCES.md, "When discovery runs").
pub const SEARCH_EVERY_MS: i64 = 7 * DAY_MS;

/// What one search run did.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct SearchReport {
    /// Stores searched.
    pub stores: usize,
    /// Candidates saved.
    pub found: usize,
    /// Of them, proven the same product.
    pub same: usize,
}

impl Watch {
    /// Searches every store the item is not in yet and saves what the matching policy made of the results.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition` for an archived or bought item, `Storage`.
    pub async fn find_offers(&self, item_id: &str) -> Result<SearchReport> {
        let now = self.clock.now_ms();
        // The source is never asked while a unit of work is open: an adapter may read storage itself (the Pelando
        // switch reads Settings) and the connection lock is not reentrant, so that froze the app (v0.2.0 draft).
        let mut candidates = self.source.search_hosts();
        let (item, offer_hosts) = {
            let mut uow = self.storage.begin()?;
            let item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
            if !matches!(item.status, ItemStatus::Active | ItemStatus::Paused) {
                return Err(WatchError::InvalidTransition);
            }
            (item, uow.offer_hosts()?)
        };
        // The stores Baixou searches itself, plus every store the person watches that it can search generically.
        for host in offer_hosts {
            if !candidates.contains(&host) && self.source.can_search(&host) {
                candidates.push(host);
            }
        }
        let hosts = {
            let mut uow = self.storage.begin()?;
            let mut hosts = Vec::new();
            for host in candidates {
                let already = item
                    .offers
                    .iter()
                    .any(|o| o.status != OfferStatus::Dropped && o.host == host);
                let profile = host_profile(uow.as_mut(), &host)?;
                if !already && !profile.is_cooling_down(now) {
                    hosts.push((host, profile.rung));
                }
            }
            hosts
        };
        let seed = Seed {
            name: &item.name,
            identity: &item.identity,
            price_minor: item.best_price(now).map(|(_, p)| p.minor),
        };
        let mut found = Vec::new();
        for (host, rung) in &hosts {
            found.extend(self.search_store(&item, seed, host, *rung).await);
        }
        self.ask_judge(item_id, seed, &mut found).await?;
        let report = SearchReport {
            stores: hosts.len(),
            found: found.len(),
            same: found
                .iter()
                .filter(|(_, m)| m.verdict == Verdict::Same)
                .count(),
        };
        let mut uow = self.storage.begin()?;
        uow.save_candidates(item_id, &found, self.clock.now_ms())?;
        uow.mark_searched(item_id, self.clock.now_ms())?;
        uow.commit()?;
        tracing::info!(
            item_id,
            stores = report.stores,
            found = report.found,
            same = report.same,
            "searched other stores"
        );
        self.events.publish(WatchEvent::ItemChecked {
            item_id: item_id.to_owned(),
        });
        Ok(report)
    }

    /// Search pages of the stores Baixou cannot search itself, for the stores the item is not in yet. The person
    /// opens one, finds the product and pastes the link (or types its price). Nothing is requested.
    ///
    /// # Errors
    /// `NotFound`, `Storage`.
    pub fn manual_searches(&self, item_id: &str) -> Result<Vec<ManualSearch>> {
        // Closed before the source is asked (see `find_offers`).
        let item = {
            let mut uow = self.storage.begin()?;
            uow.item(item_id)?.ok_or(WatchError::NotFound)?
        };
        let seed = Seed {
            name: &item.name,
            identity: &item.identity,
            price_minor: None,
        };
        let text = queries(seed)
            .into_iter()
            .find_map(|q| match q {
                SearchQuery::Title(t) => Some(t),
                _ => None,
            })
            .unwrap_or_else(|| item.name.clone());
        Ok(self
            .source
            .manual_searches(&text)
            .into_iter()
            .filter(|m| {
                !item.offers.iter().any(|o| {
                    o.status != OfferStatus::Dropped
                        && (o.host == m.host || o.host.ends_with(&format!(".{}", m.host)))
                })
            })
            .collect())
    }

    /// The optional AI judge looks at the `Probable` ones only; an opinion already given for a link is reused.
    async fn ask_judge(
        &self,
        item_id: &str,
        seed: Seed<'_>,
        found: &mut [(Candidate, Match)],
    ) -> Result<()> {
        let cached = {
            let mut uow = self.storage.begin()?;
            uow.candidate_opinions(item_id)?
        };
        for (candidate, m) in found
            .iter_mut()
            .filter(|(_, m)| m.verdict == Verdict::Probable)
        {
            m.opinion = match cached.iter().find(|(url, _)| *url == candidate.url) {
                Some((_, opinion)) => Some(opinion.clone()),
                None => self.judge.opinion(seed, candidate).await,
            };
        }
        Ok(())
    }

    /// One store: queries best first, stopping at the first that finds something worth showing; if none does, the
    /// last results are kept as discarded ones. A blocked or unreachable store is skipped for this run, never retried
    /// in a loop.
    async fn search_store(
        &self,
        item: &WatchItem,
        seed: Seed<'_>,
        host: &str,
        rung: u8,
    ) -> Vec<(Candidate, Match)> {
        let max = self.source.max_rung().max(1);
        let mut discarded = Vec::new();
        for query in queries(seed) {
            let mut rung = rung.clamp(1, max);
            let mut outcome = self.source.search(host, &query, rung).await;
            if matches!(outcome, SearchOutcome::Blocked { .. }) && rung < max {
                rung += 1;
                outcome = self.source.search(host, &query, rung).await;
            }
            match outcome {
                SearchOutcome::Unsupported => {}
                SearchOutcome::Found(candidates) => {
                    let judged: Vec<_> = candidates
                        .into_iter()
                        // One tick per store: a link into a store the item already has (an aggregator such as
                        // Pelando lists any store) is not another offer.
                        .filter(|c| {
                            !item.offers.iter().any(|o| {
                                o.url == c.url
                                    || (o.status != OfferStatus::Dropped && o.host == c.host)
                            })
                        })
                        .take(PER_SEARCH)
                        .map(|c| {
                            let m = judge(seed, &c, matches!(query, SearchQuery::Gtin(_)));
                            (c, m)
                        })
                        .collect();
                    if judged.iter().any(|(_, m)| m.verdict != Verdict::Different) {
                        return judged;
                    }
                    discarded = judged;
                }
                SearchOutcome::Blocked { signal } => {
                    tracing::info!(host, %signal, "search blocked; store skipped this run");
                    return discarded;
                }
                SearchOutcome::Network => return discarded,
            }
        }
        discarded
    }

    /// Watches a found candidate: its page is read and it becomes an offer, like a pasted link. Returns the offer.
    ///
    /// # Errors
    /// `NotFound` for an unknown or already judged candidate; anything [`Watch::add_offer`] returns.
    pub async fn accept_candidate(&self, item_id: &str, candidate_id: &str) -> Result<Added> {
        let url = {
            let mut uow = self.storage.begin()?;
            uow.candidate_url(item_id, candidate_id)?
                .ok_or(WatchError::NotFound)?
        };
        let added = match self.add_offer(item_id, &url, None).await {
            Err(WatchError::DuplicateOffer) => Added {
                offer_id: String::new(),
                learned: false,
            },
            other => other?,
        };
        let mut uow = self.storage.begin()?;
        uow.set_candidate_status(item_id, candidate_id, "accepted")?;
        if !added.offer_id.is_empty() {
            uow.mark_offer_found(&added.offer_id)?;
        }
        uow.commit()?;
        Ok(added)
    }

    /// Discards a candidate; that link is never suggested again for the item.
    ///
    /// # Errors
    /// `Storage`.
    pub fn reject_candidate(&self, item_id: &str, candidate_id: &str) -> Result<()> {
        let mut uow = self.storage.begin()?;
        uow.set_candidate_status(item_id, candidate_id, "rejected")?;
        uow.commit()?;
        self.events.publish(WatchEvent::ItemChecked {
            item_id: item_id.to_owned(),
        });
        Ok(())
    }

    /// The weekly re-search: one item per call, the one searched longest ago, if a week has passed.
    ///
    /// # Errors
    /// `Storage`.
    pub async fn search_due(&self) -> Result<Option<SearchReport>> {
        let before = self.clock.now_ms() - SEARCH_EVERY_MS;
        let due = {
            let mut uow = self.storage.begin()?;
            uow.due_search(before)?
        };
        match due {
            Some(item_id) => Ok(Some(self.find_offers(&item_id).await?)),
            None => Ok(None),
        }
    }
}
