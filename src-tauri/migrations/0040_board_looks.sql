-- Sprint 86: livelier feedback boards. ADDITIVE ONLY (plain ALTERs).
-- Columns: a colour (header + tint), an emoji, and a collapsed flag (the
-- column folds into a slim strip). Cards: an emoji next to the title.
ALTER TABLE feedback_columns ADD COLUMN color TEXT;
ALTER TABLE feedback_columns ADD COLUMN icon TEXT;
ALTER TABLE feedback_columns ADD COLUMN collapsed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE feedback_cards ADD COLUMN icon TEXT;
