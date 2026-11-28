-- Every flight Google listed for a date at a check (the cheapest few), not only the one chosen. Fares are history:
-- nothing is deleted. `flight_alerts.kind` also holds `verdict_low` now (Google's verdict turned to "low").
CREATE TABLE flight_options (
  fare_id     TEXT NOT NULL REFERENCES flight_fares(id),
  price_minor INTEGER NOT NULL,
  airline     TEXT NOT NULL,
  stops       INTEGER NOT NULL,
  departs     TEXT NOT NULL,                  -- HH:MM
  arrives     TEXT NOT NULL
);
CREATE INDEX flight_options_fare ON flight_options(fare_id);
