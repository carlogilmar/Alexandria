-- Sprint 86: new Blueprint elements. ADDITIVE ONLY.
--
-- Never rebuild blueprint_nodes (copy → DROP → rename): with foreign keys on,
-- the DROP cascades to blueprint_edges and wipes every connection. That is
-- what 0019 did. New element types are cards with an extra column instead of
-- new `kind` values (widening the kind CHECK would need a rebuild).
-- `migrations_keep_blueprint_edges` (commands/blueprints.rs) guards this.

-- Cards drawn as a diagram shape: decision | database | queue.
ALTER TABLE blueprint_nodes ADD COLUMN shape TEXT;
-- Icon cards: an emoji, or `c:<concept key>`; '' = placed but not picked yet.
ALTER TABLE blueprint_nodes ADD COLUMN icon TEXT;
-- Linked cards: a note | board | blueprint | task, by id (no FK: four tables).
ALTER TABLE blueprint_nodes ADD COLUMN ref_kind TEXT;
ALTER TABLE blueprint_nodes ADD COLUMN ref_id INTEGER;

-- Connection step number (Presenter walks them in order) and line style:
-- NULL = animated dashes (the look until now), solid | dotted | both | plain.
ALTER TABLE blueprint_edges ADD COLUMN step INTEGER;
ALTER TABLE blueprint_edges ADD COLUMN style TEXT;
