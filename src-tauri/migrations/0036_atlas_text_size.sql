-- Sprint 80: headers + short notes resize from a corner handle. NULL = the
-- default size for the kind (h1 68px · h2 26px · note 18px, in world units).
ALTER TABLE atlas_texts ADD COLUMN size REAL;
