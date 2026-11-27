-- Sprint 80: The Atlas — a hexagon map of notes, blueprints and boards.
-- Additive only. Unplaced entities are NOT stored (To place = all − placed).

CREATE TABLE atlas_groups (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  name     TEXT    NOT NULL,
  color    TEXT    NOT NULL,
  position INTEGER NOT NULL
);

-- One row per placed entity. (kind, entity_id) can't FK three tables, so
-- get_atlas prunes orphans and the entity delete paths remove their cell.
CREATE TABLE atlas_cells (
  kind        TEXT    NOT NULL CHECK (kind IN ('note', 'blueprint', 'board')),
  entity_id   INTEGER NOT NULL,
  col         INTEGER NOT NULL,
  row         INTEGER NOT NULL,
  group_id    INTEGER REFERENCES atlas_groups(id) ON DELETE SET NULL,
  highlighted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, entity_id)
);
CREATE UNIQUE INDEX idx_atlas_cells_pos ON atlas_cells (col, row);

-- Headers (h1 / h2) and short notes, at free world coordinates.
CREATE TABLE atlas_texts (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT    NOT NULL CHECK (kind IN ('h1', 'h2', 'note')),
  x    REAL    NOT NULL,
  y    REAL    NOT NULL,
  text TEXT    NOT NULL
);

-- Single row: highlight colour ('accent' = follow the theme) + the active group.
CREATE TABLE atlas_meta (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  hl_color        TEXT    NOT NULL DEFAULT 'accent',
  active_group_id INTEGER
);

INSERT INTO atlas_groups (name, color, position) VALUES ('Ideas', '#c8b3d1', 0);
INSERT INTO atlas_meta (id, hl_color, active_group_id) VALUES (1, 'accent', 1);
