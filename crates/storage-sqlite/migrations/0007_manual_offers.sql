-- A store the app cannot read, kept by the price the user types: the scheduler and "check now" skip it.
ALTER TABLE offers ADD COLUMN manual INTEGER NOT NULL DEFAULT 0;
