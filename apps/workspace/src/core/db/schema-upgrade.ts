import { randomUUID } from 'node:crypto';

import type { createClient } from '@libsql/client';

type Client = ReturnType<typeof createClient>;

const nowExpr = `(cast((julianday('now') - 2440587.5)*86400000 as integer))`;

async function columnNames(client: Client, table: string): Promise<Set<string>> {
  const result = await client.execute(`PRAGMA table_info(${table})`);
  return new Set(result.rows.map((row) => String(row.name)));
}

async function addColumnIfMissing(
  statements: string[],
  names: Set<string>,
  column: string,
  ddl: string
) {
  if (names.size && !names.has(column)) statements.push(ddl);
}

export const schemaUpgradeCreates = [
  `CREATE TABLE IF NOT EXISTS drama_episodes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '第 1 集',
    episode_no INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'working',
    current_script_id TEXT,
    current_storyboard_id TEXT,
    completed_at INTEGER,
    deleted_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT ${nowExpr},
    updated_at INTEGER NOT NULL DEFAULT ${nowExpr}
  )`,
  `CREATE INDEX IF NOT EXISTS drama_episodes_project_idx ON drama_episodes(project_id)`,
  `CREATE TABLE IF NOT EXISTS drama_entity_media (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    entity_kind TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    asset_id TEXT,
    variant TEXT NOT NULL DEFAULT 'default',
    source TEXT NOT NULL DEFAULT 'generate',
    is_current INTEGER NOT NULL DEFAULT 1,
    deleted_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT ${nowExpr}
  )`,
  `CREATE INDEX IF NOT EXISTS drama_entity_media_entity_idx ON drama_entity_media(entity_kind, entity_id)`,
  `CREATE TABLE IF NOT EXISTS drama_shot_references (
    id TEXT PRIMARY KEY NOT NULL,
    shot_id TEXT NOT NULL REFERENCES drama_shots(id) ON DELETE CASCADE,
    entity_kind TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    asset_id TEXT,
    mention_text TEXT,
    sort_no INTEGER NOT NULL DEFAULT 0,
    deleted_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS drama_shot_references_shot_idx ON drama_shot_references(shot_id)`,
  `CREATE TABLE IF NOT EXISTS drama_export_shots (
    id TEXT PRIMARY KEY NOT NULL,
    export_id TEXT NOT NULL REFERENCES drama_episode_exports(id) ON DELETE CASCADE,
    shot_id TEXT NOT NULL,
    sort_no INTEGER NOT NULL DEFAULT 0,
    deleted_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS project_backup_pointers (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    cloud_backup_id TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'placeholder',
    last_synced_at INTEGER,
    checksum TEXT,
    deleted_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS project_package_records (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    direction TEXT NOT NULL,
    schema_version INTEGER NOT NULL DEFAULT 1,
    asset_id TEXT,
    deleted_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT ${nowExpr}
  )`,
  `CREATE TABLE IF NOT EXISTS project_import_maps (
    id TEXT PRIMARY KEY NOT NULL,
    import_id TEXT NOT NULL,
    entity_kind TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS project_import_maps_unique ON project_import_maps(import_id, entity_kind, source_id)`,
  `CREATE TABLE IF NOT EXISTS canvas_card_index (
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
  )`,
  `CREATE INDEX IF NOT EXISTS canvas_card_index_project_idx ON canvas_card_index(project_id)`,
  `CREATE TABLE IF NOT EXISTS timeline_clip_index (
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
  )`,
  `CREATE INDEX IF NOT EXISTS timeline_clip_index_project_idx ON timeline_clip_index(project_id)`,
];

type ColumnUpgrade = readonly [column: string, ddl: string];
type TableUpgrade = readonly [table: string, columns: readonly ColumnUpgrade[]];

export async function collectSchemaUpgradeStatements(client: Client): Promise<string[]> {
  const statements: string[] = [];
  const tables: TableUpgrade[] = [
    ['drama_projects', [
      ['current_episode_id', 'ALTER TABLE drama_projects ADD COLUMN current_episode_id TEXT'],
      ['media_cloud_enabled', 'ALTER TABLE drama_projects ADD COLUMN media_cloud_enabled INTEGER NOT NULL DEFAULT 0'],
      ['deleted_at', 'ALTER TABLE drama_projects ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_scripts', [
      ['episode_id', 'ALTER TABLE drama_scripts ADD COLUMN episode_id TEXT'],
      ['parent_script_id', 'ALTER TABLE drama_scripts ADD COLUMN parent_script_id TEXT'],
      ['kind', "ALTER TABLE drama_scripts ADD COLUMN kind TEXT NOT NULL DEFAULT 'source'"],
      ['deleted_at', 'ALTER TABLE drama_scripts ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_characters', [
      ['sort_order', 'ALTER TABLE drama_characters ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0'],
      ['current_media_id', 'ALTER TABLE drama_characters ADD COLUMN current_media_id TEXT'],
      ['deleted_at', 'ALTER TABLE drama_characters ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_scenes', [
      ['sort_order', 'ALTER TABLE drama_scenes ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0'],
      ['current_media_id', 'ALTER TABLE drama_scenes ADD COLUMN current_media_id TEXT'],
      ['deleted_at', 'ALTER TABLE drama_scenes ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_props', [
      ['sort_order', 'ALTER TABLE drama_props ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0'],
      ['current_media_id', 'ALTER TABLE drama_props ADD COLUMN current_media_id TEXT'],
      ['deleted_at', 'ALTER TABLE drama_props ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_storyboards', [
      ['episode_id', 'ALTER TABLE drama_storyboards ADD COLUMN episode_id TEXT'],
      ['version_no', 'ALTER TABLE drama_storyboards ADD COLUMN version_no INTEGER NOT NULL DEFAULT 1'],
      ['note', 'ALTER TABLE drama_storyboards ADD COLUMN note TEXT'],
      ['deleted_at', 'ALTER TABLE drama_storyboards ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_shots', [
      ['deleted_at', 'ALTER TABLE drama_shots ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_runs', [
      ['episode_id', 'ALTER TABLE drama_runs ADD COLUMN episode_id TEXT'],
      ['deleted_at', 'ALTER TABLE drama_runs ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_episode_exports', [
      ['episode_id', 'ALTER TABLE drama_episode_exports ADD COLUMN episode_id TEXT'],
      ['duration_ms', 'ALTER TABLE drama_episode_exports ADD COLUMN duration_ms INTEGER'],
      ['size_bytes', 'ALTER TABLE drama_episode_exports ADD COLUMN size_bytes INTEGER'],
      ['sha256', 'ALTER TABLE drama_episode_exports ADD COLUMN sha256 TEXT'],
      ['timeline_version', 'ALTER TABLE drama_episode_exports ADD COLUMN timeline_version INTEGER'],
      ['format', 'ALTER TABLE drama_episode_exports ADD COLUMN format TEXT'],
      ['deleted_at', 'ALTER TABLE drama_episode_exports ADD COLUMN deleted_at INTEGER'],
    ]],
    ['drama_tasks', [
      ['episode_id', 'ALTER TABLE drama_tasks ADD COLUMN episode_id TEXT'],
      ['cloud_job_id', 'ALTER TABLE drama_tasks ADD COLUMN cloud_job_id TEXT'],
      ['started_at', 'ALTER TABLE drama_tasks ADD COLUMN started_at INTEGER'],
      ['finished_at', 'ALTER TABLE drama_tasks ADD COLUMN finished_at INTEGER'],
      ['deleted_at', 'ALTER TABLE drama_tasks ADD COLUMN deleted_at INTEGER'],
    ]],
    ['asset', [
      ['cloud_media_id', 'ALTER TABLE asset ADD COLUMN cloud_media_id TEXT'],
      ['storage_state', "ALTER TABLE asset ADD COLUMN storage_state TEXT NOT NULL DEFAULT 'local_only'"],
      ['deleted_at', 'ALTER TABLE asset ADD COLUMN deleted_at INTEGER'],
    ]],
  ];

  for (const [table, columns] of tables) {
    const names = await columnNames(client, table);
    for (const [column, ddl] of columns) await addColumnIfMissing(statements, names, column, ddl);
  }

  statements.push(...schemaUpgradeCreates);
  return statements;
}

export const schemaUpgradeIndexStatements = [
  'DROP INDEX IF EXISTS drama_shots_storyboard_index',
  'CREATE UNIQUE INDEX IF NOT EXISTS drama_shots_storyboard_index ON drama_shots(storyboard_id, "index") WHERE deleted_at IS NULL',
  'CREATE UNIQUE INDEX IF NOT EXISTS drama_episodes_project_no ON drama_episodes(project_id, episode_no) WHERE deleted_at IS NULL',
];

export async function backfillDramaRelations(client: Client): Promise<void> {
  const projects = await client.execute(
    `SELECT project_id, current_script_id, current_storyboard_id, episode_status, completed_at
     FROM drama_projects`
  );
  for (const row of projects.rows) {
    const projectId = String(row.project_id);
    const existing = await client.execute({
      sql: `SELECT id FROM drama_episodes WHERE project_id = ? AND deleted_at IS NULL LIMIT 1`,
      args: [projectId],
    });
    let episodeId = existing.rows[0] ? String(existing.rows[0].id) : '';
    if (!episodeId) {
      episodeId = randomUUID();
      await client.execute({
        sql: `INSERT INTO drama_episodes (
          id, project_id, title, episode_no, status, current_script_id, current_storyboard_id, completed_at, created_at, updated_at
        ) VALUES (?, ?, '第 1 集', 1, ?, ?, ?, ?, ${nowExpr}, ${nowExpr})`,
        args: [
          episodeId,
          projectId,
          String(row.episode_status ?? 'working'),
          row.current_script_id ?? null,
          row.current_storyboard_id ?? null,
          row.completed_at ?? null,
        ],
      });
    }
    await client.execute({
      sql: `UPDATE drama_projects SET current_episode_id = COALESCE(current_episode_id, ?) WHERE project_id = ?`,
      args: [episodeId, projectId],
    });
    await client.execute({
      sql: `UPDATE drama_scripts SET episode_id = COALESCE(episode_id, ?) WHERE project_id = ? AND episode_id IS NULL`,
      args: [episodeId, projectId],
    });
    await client.execute({
      sql: `UPDATE drama_storyboards SET episode_id = COALESCE(episode_id, ?) WHERE project_id = ? AND episode_id IS NULL`,
      args: [episodeId, projectId],
    });
    await client.execute({
      sql: `UPDATE drama_runs SET episode_id = COALESCE(episode_id, ?) WHERE project_id = ? AND episode_id IS NULL`,
      args: [episodeId, projectId],
    });
    await client.execute({
      sql: `UPDATE drama_tasks SET episode_id = COALESCE(episode_id, ?) WHERE project_id = ? AND episode_id IS NULL`,
      args: [episodeId, projectId],
    });
    await client.execute({
      sql: `UPDATE drama_episode_exports SET episode_id = COALESCE(episode_id, ?) WHERE project_id = ? AND episode_id IS NULL`,
      args: [episodeId, projectId],
    });
  }

  for (const [table, kind] of [
    ['drama_characters', 'character'],
    ['drama_scenes', 'scene'],
    ['drama_props', 'prop'],
  ] as const) {
    const rows = await client.execute(
      `SELECT id, project_id, asset_id FROM ${table} WHERE asset_id IS NOT NULL AND deleted_at IS NULL`
    );
    for (const row of rows.rows) {
      const entityId = String(row.id);
      const found = await client.execute({
        sql: `SELECT id FROM drama_entity_media WHERE entity_kind = ? AND entity_id = ? AND deleted_at IS NULL LIMIT 1`,
        args: [kind, entityId],
      });
      if (found.rows[0]) continue;
      const mediaId = randomUUID();
      await client.execute({
        sql: `INSERT INTO drama_entity_media (id, project_id, entity_kind, entity_id, asset_id, variant, source, is_current, created_at)
              VALUES (?, ?, ?, ?, ?, 'default', 'generate', 1, ${nowExpr})`,
        args: [mediaId, String(row.project_id), kind, entityId, String(row.asset_id)],
      });
      await client.execute({
        sql: `UPDATE ${table} SET current_media_id = ? WHERE id = ?`,
        args: [mediaId, entityId],
      });
    }
  }

  const shots = await client.execute(
    `SELECT id, reference_asset_ids FROM drama_shots WHERE reference_asset_ids IS NOT NULL AND deleted_at IS NULL`
  );
  for (const row of shots.rows) {
    const shotId = String(row.id);
    const raw = row.reference_asset_ids;
    let ids: string[] = [];
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) ids = parsed.filter((item): item is string => typeof item === 'string');
      } catch {
        ids = [];
      }
    }
    if (ids.length === 0) continue;
    const existing = await client.execute({
      sql: `SELECT id FROM drama_shot_references WHERE shot_id = ? AND deleted_at IS NULL LIMIT 1`,
      args: [shotId],
    });
    if (existing.rows[0]) continue;
    let sort = 0;
    for (const assetId of ids) {
      await client.execute({
        sql: `INSERT INTO drama_shot_references (id, shot_id, entity_kind, entity_id, asset_id, mention_text, sort_no)
              VALUES (?, ?, 'asset', ?, ?, NULL, ?)`,
        args: [randomUUID(), shotId, assetId, assetId, sort],
      });
      sort += 1;
    }
  }

  const exports = await client.execute(
    `SELECT id, shot_ids_json FROM drama_episode_exports WHERE shot_ids_json IS NOT NULL AND deleted_at IS NULL`
  );
  for (const row of exports.rows) {
    const exportId = String(row.id);
    const existing = await client.execute({
      sql: `SELECT id FROM drama_export_shots WHERE export_id = ? LIMIT 1`,
      args: [exportId],
    });
    if (existing.rows[0]) continue;
    let ids: string[] = [];
    if (typeof row.shot_ids_json === 'string' && row.shot_ids_json.trim()) {
      try {
        const parsed = JSON.parse(String(row.shot_ids_json)) as unknown;
        if (Array.isArray(parsed)) ids = parsed.filter((item): item is string => typeof item === 'string');
      } catch {
        ids = [];
      }
    }
    for (const [index, shotId] of ids.entries()) {
      await client.execute({
        sql: `INSERT INTO drama_export_shots (id, export_id, shot_id, sort_no) VALUES (?, ?, ?, ?)`,
        args: [randomUUID(), exportId, shotId, index],
      });
    }
  }
}

export async function ensureDramaSearch(client: Client): Promise<void> {
  const existing = await client.execute(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'drama_search'`
  );
  const ddl = existing.rows[0] ? String(existing.rows[0].sql ?? '') : '';
  if (ddl && !ddl.includes("tokenize='trigram'") && !ddl.includes('tokenize="trigram"')) {
    await client.execute('DROP TABLE IF EXISTS drama_search');
  }
  await client.execute(`CREATE VIRTUAL TABLE IF NOT EXISTS drama_search USING fts5(
    project_id UNINDEXED,
    episode_id UNINDEXED,
    source_kind UNINDEXED,
    source_id UNINDEXED,
    title,
    body,
    tokenize='trigram'
  )`);
}
