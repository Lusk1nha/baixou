-- Flights (Phase 7): a route watched over a window of departure dates, and what each check found on each date.
-- Nothing is deleted: an archived watch keeps its history.
CREATE TABLE flight_watches (
  id            TEXT PRIMARY KEY,
  origin        TEXT NOT NULL,                -- as typed: a city or an airport code
  destination   TEXT NOT NULL,
  window_start  TEXT NOT NULL,                -- first departure date, YYYY-MM-DD
  window_end    TEXT NOT NULL,                -- last departure date (at most 7 dates)
  trip_days     INTEGER,                      -- NULL for one way
  depart_after  TEXT,                         -- HH:MM, only flights leaving at or after it
  passengers    INTEGER NOT NULL,
  status        TEXT NOT NULL,                -- active | archived
  created_at    INTEGER NOT NULL,
  next_check_at INTEGER NOT NULL
);

-- One row per date searched in a check. The check is the set of rows sharing checked_at.
CREATE TABLE flight_fares (
  id            TEXT PRIMARY KEY,
  flight_id     TEXT NOT NULL REFERENCES flight_watches(id),
  checked_at    INTEGER NOT NULL,
  depart_date   TEXT NOT NULL,
  return_date   TEXT,
  outcome       TEXT NOT NULL,                -- read | not_found | blocked | network
  price_minor   INTEGER,                      -- the cheapest fare passing the filters, BRL
  airline       TEXT,
  stops         INTEGER,
  departs       TEXT,                         -- HH:MM
  arrives       TEXT,
  verdict       TEXT,                         -- Google's: low | normal | high
  verdict_minor INTEGER                       -- how much below normal, with low
);
CREATE INDEX flight_fares_flight ON flight_fares(flight_id, checked_at);
