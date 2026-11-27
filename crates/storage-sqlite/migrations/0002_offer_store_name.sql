-- The store's display name ("Kabum") on each offer, from the store registry, so screens never map hosts to names.
ALTER TABLE offers ADD COLUMN store TEXT NOT NULL DEFAULT '';
