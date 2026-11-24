-- Sprint 77: voice-note orb. `played_at` is stamped the first time a note is
-- played, so the list's orb can keep "breathing" (= unheard) until then.
-- Additive, nullable: existing notes start as unheard.
ALTER TABLE voice_notes ADD COLUMN played_at TEXT;
