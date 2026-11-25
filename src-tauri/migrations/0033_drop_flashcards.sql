-- Sprint 77: remove the Flash Deck (Sprint 20). The experiment wasn't used in
-- practice, so the entity is retired. Card data is intentionally discarded.
-- Additive migration (0016 is kept so sqlx's applied-migration checksums hold).
DROP INDEX IF EXISTS idx_flashcards_position;
DROP INDEX IF EXISTS idx_flashcards_category;
DROP TABLE IF EXISTS flashcards;
DROP TABLE IF EXISTS flashcard_categories;
-- Pinned-order rows for flashcards would otherwise linger in the sidebar order.
DELETE FROM pin_order WHERE kind = 'flashcard';
