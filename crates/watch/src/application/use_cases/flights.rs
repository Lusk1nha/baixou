//! AddFlight, CheckFlight, CheckDueFlight, ArchiveFlight (Phase 7). A check is one search per departure date, outside
//! any transaction, through the same `Polite` gap as stores; then one transaction writes a row per date.

use kernel::new_id;

use crate::{
    AlertKind, FlightDayResult, FlightOutcome, FlightStatus, FlightVerdict, FlightWatch,
    LISTED_PER_DATE, NewFlight, Result, WatchError, WatchEvent, choose_day,
    domain::flight::{FLIGHT_EVERY_MS, FLIGHT_RETRY_MS},
    is_new_low, verdict_turned_low,
};

use super::super::Watch;

impl Watch {
    /// Saves a new flight watch and returns its id. The caller runs its first check (it takes a request per date, so
    /// it does not hold up the answer).
    ///
    /// # Errors
    /// `InvalidInput`, `Storage`.
    pub fn add_flight(&self, route: NewFlight) -> Result<String> {
        let flight = FlightWatch::new(new_id(), route, self.clock.now_ms())?;
        let mut uow = self.storage.begin()?;
        uow.save_flight(&flight)?;
        uow.commit()?;
        Ok(flight.id)
    }

    /// Searches every date of the window and records the results. A block stops the window there: the remaining
    /// dates wait for the next check. When nothing answered at all (offline), nothing is recorded and it retries soon.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition` for an archived flight, `Storage`.
    pub async fn check_flight(&self, id: &str) -> Result<()> {
        let mut flight = {
            let mut uow = self.storage.begin()?;
            uow.flight(id)?.ok_or(WatchError::NotFound)?
        };
        if flight.status != FlightStatus::Active {
            return Err(WatchError::InvalidTransition);
        }
        let mut days = Vec::new();
        for query in flight.searches() {
            let outcome = self.flights.search_flight(&query).await;
            let blocked = matches!(outcome, FlightOutcome::Blocked { .. });
            let (fare, verdict, listed) = match &outcome {
                FlightOutcome::Fares { fares, verdict } => {
                    let mut listed = fares.clone();
                    listed.sort_by_key(|f| f.price_minor);
                    listed.truncate(LISTED_PER_DATE);
                    (flight.best_fare(fares).cloned(), *verdict, listed)
                }
                _ => (None, None, Vec::new()),
            };
            days.push(FlightDayResult {
                outcome: outcome.kind(),
                query,
                fare,
                listed,
                verdict,
            });
            if blocked {
                // ponytail: stop the window on a block; a breaker like the stores' if Google starts blocking for real.
                tracing::info!(
                    flight_id = id,
                    "flight search blocked; rest of the window skipped"
                );
                break;
            }
        }
        // The wanted date is searched first; the records and the pick read in date order.
        days.sort_by(|a, b| a.query.depart_date.cmp(&b.query.depart_date));
        let now = self.clock.now_ms();
        let offline = days.iter().all(|d| d.outcome == "network");
        flight.next_check_at = now
            + if offline {
                FLIGHT_RETRY_MS
            } else {
                FLIGHT_EVERY_MS
            };
        let prices: Vec<Option<i64>> = days
            .iter()
            .map(|d| d.fare.as_ref().map(|f| f.price_minor))
            .collect();
        let dates: Vec<&str> = days.iter().map(|d| d.query.depart_date.as_str()).collect();
        let pick = choose_day(&dates, &prices, flight.route.target_date.as_deref());
        let chosen = pick.and_then(|i| prices[i]);
        let mut alerted = false;
        let mut uow = self.storage.begin()?;
        if !offline {
            // The alert is written in the check's transaction (outbox): never lost, never doubled.
            let earlier = uow.flight_picks(id)?;
            let before = uow.flight_last_verdict(id)?;
            if let Some(price) = chosen
                && is_new_low(&earlier, price)
            {
                let previous = earlier.iter().copied().min().unwrap_or(price);
                uow.insert_flight_alert(id, AlertKind::NewLow, price, previous, now)?;
                alerted = true;
            } else if let Some(i) = pick
                && let Some(price) = prices[i]
                && verdict_turned_low(before.as_deref(), days[i].verdict)
            {
                // One alert per check: a new low already says the price is good. Here the "previous" slot holds how
                // much below normal Google says it is (0 when it does not say).
                let below = match days[i].verdict {
                    Some(FlightVerdict::Low(Some(amount))) => amount,
                    _ => 0,
                };
                uow.insert_flight_alert(id, AlertKind::VerdictLow, price, below, now)?;
                alerted = true;
            }
            uow.insert_flight_results(id, now, &days)?;
        }
        uow.save_flight(&flight)?;
        uow.commit()?;
        tracing::info!(
            flight_id = id,
            dates = days.len(),
            read = days.iter().filter(|d| d.fare.is_some()).count(),
            offline,
            "flight checked"
        );
        self.events.publish(WatchEvent::ItemChecked {
            item_id: id.to_owned(),
        });
        if alerted {
            self.events.publish(WatchEvent::AlertsRaised {
                item_id: id.to_owned(),
                count: 1,
            });
        }
        Ok(())
    }

    /// The scheduler's flight step: checks at most one due flight. Returns whether one was checked.
    ///
    /// # Errors
    /// `Storage`.
    pub async fn check_due_flight(&self) -> Result<bool> {
        let due = {
            let mut uow = self.storage.begin()?;
            uow.due_flight(self.clock.now_ms())?
        };
        match due {
            Some(id) => self.check_flight(&id).await.map(|()| true),
            None => Ok(false),
        }
    }

    /// Stops watching a flight; its history stays.
    ///
    /// # Errors
    /// `NotFound`, `Storage`.
    pub fn archive_flight(&self, id: &str) -> Result<()> {
        let mut uow = self.storage.begin()?;
        let mut flight = uow.flight(id)?.ok_or(WatchError::NotFound)?;
        flight.status = FlightStatus::Archived;
        uow.save_flight(&flight)?;
        uow.commit()
    }
}
