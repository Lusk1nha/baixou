-- What the person pays for shipping at this store, typed by them (it depends on the address, so no store page says it).
-- NULL: not informed, 0: free. Used only to compare stores; goals and alerts stay on the store's price.
ALTER TABLE offers ADD COLUMN shipping_minor INTEGER;
