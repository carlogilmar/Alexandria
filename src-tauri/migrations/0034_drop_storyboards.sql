-- Sprint 78: remove Storyboards (Sprint 43). Powered markdown (```blueprint,
-- ```flow, ```timeline, …) now covers small diagrams inside notes, so the
-- entity is retired. Data is intentionally discarded. Children first (FKs).
-- Additive migration: 0024 is kept so sqlx's applied-migration checksums hold.
DROP INDEX IF EXISTS idx_storyboard_edges_page;
DROP INDEX IF EXISTS idx_storyboard_nodes_page;
DROP INDEX IF EXISTS idx_storyboard_pages_sb;
DROP TABLE IF EXISTS storyboard_edges;
DROP TABLE IF EXISTS storyboard_nodes;
DROP TABLE IF EXISTS storyboard_pages;
DROP TABLE IF EXISTS storyboards;
DELETE FROM pin_order WHERE kind = 'storyboard';
