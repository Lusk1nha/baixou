-- The departure date a person wants (the rest of the window is the "plus"). NULL for watches made before exact dates:
-- they keep choosing the earliest date near the cheapest.
ALTER TABLE flight_watches ADD COLUMN target_date TEXT;
