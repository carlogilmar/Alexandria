-- Sprint 83: Projects. A project groups work: tasks, notes, blueprints and
-- boards can each belong to AT MOST ONE project (a nullable project_id on the
-- entity row). Everything existing starts with no project. Deleting a project
-- un-files its items (ON DELETE SET NULL; the pool enables foreign keys).

CREATE TABLE projects (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    color      TEXT    NOT NULL DEFAULT '#0d9488',
    status     TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'done')),
    brief      TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE todos           ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE notes           ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE blueprints      ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE feedback_boards ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL;

CREATE INDEX idx_todos_project           ON todos(project_id)           WHERE project_id IS NOT NULL;
CREATE INDEX idx_notes_project           ON notes(project_id)           WHERE project_id IS NOT NULL;
CREATE INDEX idx_blueprints_project      ON blueprints(project_id)      WHERE project_id IS NOT NULL;
CREATE INDEX idx_feedback_boards_project ON feedback_boards(project_id) WHERE project_id IS NOT NULL;
