CREATE TABLE IF NOT EXISTS drama_episodes (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '第 1 集',
  episode_no INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'working',
  current_script_id TEXT,
  current_storyboard_id TEXT,
  completed_at INTEGER,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drama_episodes_project_idx ON drama_episodes(project_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS drama_entity_media (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  entity_kind TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  asset_id TEXT,
  variant TEXT NOT NULL DEFAULT 'default',
  source TEXT NOT NULL DEFAULT 'generate',
  is_current INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS canvas_card_index (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL,
  kind TEXT,
  title TEXT,
  prompt_text TEXT,
  asset_id TEXT,
  entity_kind TEXT,
  entity_id TEXT,
  deleted_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS canvas_card_index_project_idx ON canvas_card_index(project_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS timeline_clip_index (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  clip_id TEXT NOT NULL,
  track_id TEXT,
  track_kind TEXT,
  name TEXT,
  caption_text TEXT,
  asset_id TEXT,
  start_ms INTEGER,
  duration_ms INTEGER,
  deleted_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS timeline_clip_index_project_idx ON timeline_clip_index(project_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS project_backup_pointers (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  cloud_backup_id TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'placeholder',
  last_synced_at INTEGER,
  checksum TEXT,
  deleted_at INTEGER
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS project_package_records (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  asset_id TEXT,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS project_import_maps (
  id TEXT PRIMARY KEY NOT NULL,
  import_id TEXT NOT NULL,
  entity_kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS project_import_maps_unique ON project_import_maps(import_id, entity_kind, source_id);
