-- Sprint 83 follow-up: a project can be pinned to the sidebar's Pinned list,
-- like notes, blueprints and boards (the sidebar no longer lists projects on
-- its own). Order lives in pin_order with kind 'project'.
ALTER TABLE projects ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
