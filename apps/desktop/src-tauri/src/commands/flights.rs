//! Flights: list, add (first search in the background), archive.

use serde::Deserialize;
use storage_sqlite::{FlightDetail, FlightView};
use tauri::State;
use watch::{NewFlight, WatchError};

use crate::{error::CmdResult, state::AppState};

/// `AddFlightInput` in `domain/flight.ts`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddFlightInput {
    origin: String,
    destination: String,
    window_start: String,
    window_end: String,
    trip_days: Option<u16>,
    depart_after: Option<String>,
    passengers: u8,
}

#[tauri::command]
pub fn list_flights(state: State<'_, AppState>) -> CmdResult<Vec<FlightView>> {
    Ok(state.db.flights(state.now())?)
}

/// Saves the watch and answers at once; the first search (one request per date, seconds apart) runs in the
/// background and the screen refreshes when it ends.
#[tauri::command]
pub fn add_flight(state: State<'_, AppState>, input: AddFlightInput) -> CmdResult<FlightView> {
    let id = state.watch.add_flight(NewFlight {
        origin: input.origin,
        destination: input.destination,
        window_start: input.window_start,
        window_end: input.window_end,
        trip_days: input.trip_days,
        depart_after: input.depart_after,
        passengers: input.passengers,
    })?;
    let (watch, flight_id) = (state.watch.clone(), id.clone());
    tauri::async_runtime::spawn(async move {
        if let Err(e) = watch.check_flight(&flight_id).await {
            tracing::warn!(code = e.code(), "first flight search failed");
        }
    });
    state
        .db
        .flights(state.now())?
        .into_iter()
        .find(|f| f.id == id)
        .ok_or_else(|| WatchError::NotFound.into())
}

#[tauri::command]
pub fn get_flight(state: State<'_, AppState>, id: String) -> CmdResult<FlightDetail> {
    state
        .db
        .flight_detail(&id, state.now())?
        .ok_or_else(|| WatchError::NotFound.into())
}

#[tauri::command]
pub fn archive_flight(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    Ok(state.watch.archive_flight(&id)?)
}
