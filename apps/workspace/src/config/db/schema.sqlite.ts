/**
 * Single-user BeatDesign schema for local SQLite.
 * The workspace deliberately has no auth, billing, credits, or RBAC tables.
 */

import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const sqliteNowMs = sql`(cast((julianday('now') - 2440587.5)*86400000 as integer))`;
const jsonText = (name: string) =>
  text(name, { mode: 'json' }).$type<unknown>();

export const config = sqliteTable('config', {
  name: text('name').primaryKey(),
  value: text('value'),
});

export const project = sqliteTable(
  'project',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    // Legacy rows with covers also remain manual when upgraded via db:push.
    coverMode: text('cover_mode').notNull().default('manual'),
    settingsRevision: integer('settings_revision').notNull().default(1),
    coverAssetId: text('cover_asset_id'),
    status: text('status').notNull().default('active'),
    currentStateVersion: integer('current_state_version').notNull().default(1),
    lastWorkspaceMode: text('last_workspace_mode').notNull().default('canvas'),
    lastOpenedAt: integer('last_opened_at', { mode: 'timestamp_ms' }),
    archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('project_status_idx').on(table.status),
    index('project_updated_at_idx').on(table.updatedAt),
    index('project_last_opened_at_idx').on(table.lastOpenedAt),
  ]
);

export const userAsset = sqliteTable(
  'asset',
  {
    id: text('id').primaryKey(),
    type: text('type').notNull(),
    source: text('source').notNull(),
    assetClass: text('asset_class').notNull().default('original'),
    storageProvider: text('storage_provider'),
    bucket: text('bucket').notNull().default('beatapi'),
    objectKey: text('object_key').notNull(),
    publicUrl: text('public_url').notNull(),
    filename: text('filename'),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    sha256: text('sha256'),
    width: integer('width'),
    height: integer('height'),
    durationMs: integer('duration_ms'),
    originProjectId: text('origin_project_id').references(() => project.id, {
      onDelete: 'set null',
    }),
    thumbnailAssetId: text('thumbnail_asset_id').references(
      (): AnySQLiteColumn => userAsset.id,
      { onDelete: 'set null' }
    ),
    metadata: jsonText('metadata'),
    cloudMediaId: text('cloud_media_id'),
    storageState: text('storage_state').notNull().default('local_only'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('asset_type_idx').on(table.type),
    index('asset_class_idx').on(table.assetClass),
    index('asset_origin_project_idx').on(table.originProjectId),
    index('asset_created_at_idx').on(table.createdAt),
    uniqueIndex('asset_bucket_object_key_unique').on(
      table.bucket,
      table.objectKey
    ),
  ]
);

export const generationHistory = sqliteTable(
  'generation_history',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => project.id, {
      onDelete: 'set null',
    }),
    effectId: integer('effect_id').notNull(),
    status: text('status').notNull(),
    providerTaskId: text('provider_task_id'),
    lifecyclePhase: text('lifecycle_phase'),
    lastProviderSyncAt: integer('last_provider_sync_at', {
      mode: 'timestamp_ms',
    }),
    executionMode: text('execution_mode').notNull().default('create_new'),
    submittedPrompt: text('submitted_prompt'),
    submittedParams: jsonText('submitted_params'),
    resultAssetId: text('result_asset_id').references(
      (): AnySQLiteColumn => userAsset.id,
      { onDelete: 'set null' }
    ),
    input: jsonText('input'),
    output: jsonText('output'),
    error: text('error'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    failedAt: integer('failed_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    index('generation_history_project_idx').on(table.projectId),
    index('generation_history_effect_idx').on(table.effectId),
    index('generation_history_status_idx').on(table.status),
    index('generation_history_provider_task_idx').on(table.providerTaskId),
    index('generation_history_lifecycle_idx').on(table.lifecyclePhase),
    index('generation_history_result_asset_idx').on(table.resultAssetId),
  ]
);

export const generationUploadIntent = sqliteTable(
  'generation_upload_intent',
  {
    sourceCardId: text('source_card_id'),
    sourceContextDigest: text('source_context_digest'),
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    effectId: integer('effect_id').notNull(),
    status: text('status').notNull().default('pending'),
    expectedUploadCount: integer('expected_upload_count').notNull().default(0),
    reservedUploadCount: integer('reserved_upload_count').notNull().default(0),
    completedUploadCount: integer('completed_upload_count')
      .notNull()
      .default(0),
    generationId: text('generation_id').references(() => generationHistory.id, {
      onDelete: 'set null',
    }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    consumedAt: integer('consumed_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('generation_upload_intent_project_idx').on(table.projectId),
    index('generation_upload_intent_status_expiry_idx').on(
      table.status,
      table.expiresAt
    ),
  ]
);

export const generationIntentUpload = sqliteTable(
  'generation_intent_upload',
  {
    id: text('id').primaryKey(),
    intentId: text('intent_id')
      .notNull()
      .references(() => generationUploadIntent.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('reserved'),
    storageProvider: text('storage_provider'),
    bucket: text('bucket'),
    objectKey: text('object_key'),
    publicUrl: text('public_url'),
    filename: text('filename'),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('generation_intent_upload_intent_idx').on(table.intentId),
    index('generation_intent_upload_status_idx').on(table.status),
  ]
);

export const generationAssetLink = sqliteTable(
  'generation_asset_link',
  {
    id: text('id').primaryKey(),
    generationId: text('generation_id')
      .notNull()
      .references(() => generationHistory.id, { onDelete: 'cascade' }),
    assetId: text('asset_id')
      .notNull()
      .references(() => userAsset.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    index('generation_asset_link_generation_idx').on(table.generationId),
    index('generation_asset_link_asset_idx').on(table.assetId),
    uniqueIndex('generation_asset_link_unique').on(
      table.generationId,
      table.assetId,
      table.role
    ),
  ]
);

export const projectCanvasState = sqliteTable(
  'project_canvas_state',
  {
    projectId: text('project_id')
      .primaryKey()
      .references(() => project.id, { onDelete: 'cascade' }),
    documentJson: jsonText('document_json').notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [index('project_canvas_state_updated_at_idx').on(table.updatedAt)]
);

export const projectTimelineState = sqliteTable(
  'project_timeline_state',
  {
    projectId: text('project_id')
      .primaryKey()
      .references(() => project.id, { onDelete: 'cascade' }),
    documentJson: jsonText('document_json').notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    index('project_timeline_state_updated_at_idx').on(table.updatedAt),
  ]
);

export const projectCommandReceipt = sqliteTable(
  'project_command_receipt',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull(),
    commandId: text('command_id').notNull(),
    origin: text('origin').notNull(),
    commandType: text('command_type').notNull(),
    requestHash: text('request_hash'),
    resultJson: jsonText('result_json').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    index('project_command_receipt_project_idx').on(table.projectId),
    index('project_command_receipt_command_idx').on(table.commandId),
    uniqueIndex('project_command_receipt_idempotency_unique').on(
      table.projectId,
      table.idempotencyKey
    ),
  ]
);

export const projectWorkflowState = sqliteTable(
  'project_workflow_state',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    workflowType: text('workflow_type').notNull(),
    workflowInstanceId: text('workflow_instance_id').notNull(),
    templateSlug: text('template_slug'),
    status: text('status').notNull().default('draft'),
    formJson: jsonText('form_json'),
    layoutJson: jsonText('layout_json'),
    selectionJson: jsonText('selection_json'),
    version: integer('version').notNull().default(1),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    index('project_workflow_state_project_idx').on(table.projectId),
    uniqueIndex('project_workflow_state_unique').on(
      table.projectId,
      table.workflowType,
      table.workflowInstanceId
    ),
  ]
);

export const projectOrganizationState = sqliteTable(
  'project_organization_state',
  {
    projectId: text('project_id')
      .primaryKey()
      .references(() => project.id, { onDelete: 'cascade' }),
    schemaVersion: integer('schema_version').notNull().default(1),
    documentJson: jsonText('document_json').notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  }
);

export const workflowTemplate = sqliteTable('workflow_template', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  schemaVersion: integer('schema_version').notNull().default(1),
  definitionJson: jsonText('definition_json').notNull(),
  revision: integer('revision').notNull().default(1),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const projectAssetMembership = sqliteTable(
  'project_asset_membership',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    assetId: text('asset_id')
      .notNull()
      .references(() => userAsset.id, { onDelete: 'cascade' }),
    sourceRunId: text('source_run_id').references(() => generationHistory.id, {
      onDelete: 'set null',
    }),
    category: text('category').notNull(),
    workflowType: text('workflow_type'),
    workflowInstanceId: text('workflow_instance_id'),
    slotId: text('slot_id'),
    role: text('role'),
    metadata: jsonText('metadata'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    index('project_asset_membership_project_idx').on(table.projectId),
    index('project_asset_membership_asset_idx').on(table.assetId),
    uniqueIndex('project_asset_membership_unique').on(
      table.projectId,
      table.assetId,
      table.category
    ),
  ]
);

const dramaTimestamp = integer('updated_at', { mode: 'timestamp_ms' })
  .default(sqliteNowMs)
  .notNull();

export const dramaProjects = sqliteTable('drama_projects', {
  projectId: text('project_id')
    .primaryKey()
    .references(() => project.id, { onDelete: 'cascade' }),
  currentScriptId: text('current_script_id'),
  currentStoryboardId: text('current_storyboard_id'),
  quality: text('quality').notNull().default('standard'),
  aspectRatio: text('aspect_ratio').notNull().default('9:16'),
  cloudBackupStatus: text('cloud_backup_status').notNull().default('local'),
  episodeStatus: text('episode_status').notNull().default('working'),
  completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  currentEpisodeId: text('current_episode_id'),
  mediaCloudEnabled: integer('media_cloud_enabled').notNull().default(0),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  updatedAt: dramaTimestamp,
});

export const dramaScripts = sqliteTable(
  'drama_scripts',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    sourceKind: text('source_kind').notNull().default('one_liner'),
    sourceText: text('source_text').notNull().default(''),
    body: text('body').notNull().default(''),
    revision: integer('revision').notNull().default(1),
    episodeId: text('episode_id'),
    parentScriptId: text('parent_script_id'),
    kind: text('kind').notNull().default('source'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [index('drama_scripts_project_idx').on(table.projectId)]
);

export const dramaCharacters = sqliteTable('drama_characters', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  visualNotes: text('visual_notes').notNull().default(''),
  assetId: text('asset_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  currentMediaId: text('current_media_id'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const dramaScenes = sqliteTable('drama_scenes', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  visualNotes: text('visual_notes').notNull().default(''),
  assetId: text('asset_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  currentMediaId: text('current_media_id'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const dramaProps = sqliteTable('drama_props', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  visualNotes: text('visual_notes').notNull().default(''),
  assetId: text('asset_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  currentMediaId: text('current_media_id'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const dramaStoryboards = sqliteTable('drama_storyboards', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  scriptId: text('script_id').references(() => dramaScripts.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull().default(''),
  episodeId: text('episode_id'),
  versionNo: integer('version_no').notNull().default(1),
  note: text('note'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const dramaShots = sqliteTable(
  'drama_shots',
  {
    id: text('id').primaryKey(),
    storyboardId: text('storyboard_id')
      .notNull()
      .references(() => dramaStoryboards.id, { onDelete: 'cascade' }),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    index: integer('index').notNull(),
    description: text('description').notNull().default(''),
    dialogue: text('dialogue').notNull().default(''),
    durationMs: integer('duration_ms').notNull().default(4000),
    imagePrompt: text('image_prompt'),
    videoPrompt: text('video_prompt'),
    referenceAssetIds: jsonText('reference_asset_ids'),
    status: text('status').notNull().default('draft'),
    imageAssetId: text('image_asset_id'),
    videoAssetId: text('video_asset_id'),
    audioAssetId: text('audio_asset_id'),
    errorMessage: text('error_message'),
    cloudJobId: text('cloud_job_id'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [
    uniqueIndex('drama_shots_storyboard_index').on(table.storyboardId, table.index),
  ]
);

export const dramaRuns = sqliteTable('drama_runs', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('paused'),
  cursor: text('cursor'),
  errorMessage: text('error_message'),
  stepsJson: text('steps_json'),
  episodeId: text('episode_id'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export type Config = typeof config.$inferSelect;
export type Project = typeof project.$inferSelect;
export type NewProject = typeof project.$inferInsert;
export type ProjectTimelineState = typeof projectTimelineState.$inferSelect;
export type ProjectCommandReceipt = typeof projectCommandReceipt.$inferSelect;
export type Asset = typeof userAsset.$inferSelect;
export type NewAsset = typeof userAsset.$inferInsert;
export type Generation = typeof generationHistory.$inferSelect;
export type NewGeneration = typeof generationHistory.$inferInsert;
export type GenerationUploadIntent = typeof generationUploadIntent.$inferSelect;
export type GenerationIntentUpload = typeof generationIntentUpload.$inferSelect;


export const dramaEpisodeExports = sqliteTable(
  'drama_episode_exports',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('成片'),
    assetId: text('asset_id').notNull(),
    publicUrl: text('public_url'),
    shotIdsJson: text('shot_ids_json'),
    episodeId: text('episode_id'),
    durationMs: integer('duration_ms'),
    sizeBytes: integer('size_bytes'),
    sha256: text('sha256'),
    timelineVersion: integer('timeline_version'),
    format: text('format'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [index('drama_episode_exports_project_idx').on(table.projectId)]
);

export const dramaTasks = sqliteTable(
  'drama_tasks',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    label: text('label').notNull(),
    status: text('status').notNull().default('queued'),
    errorMessage: text('error_message'),
    targetKind: text('target_kind'),
    targetId: text('target_id'),
    episodeId: text('episode_id'),
    cloudJobId: text('cloud_job_id'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sqliteNowMs)
      .notNull(),
  },
  (table) => [index('drama_tasks_project_idx').on(table.projectId)]
);


export const dramaEpisodes = sqliteTable('drama_episodes', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default('第 1 集'),
  episodeNo: integer('episode_no').notNull().default(1),
  status: text('status').notNull().default('working'),
  currentScriptId: text('current_script_id'),
  currentStoryboardId: text('current_storyboard_id'),
  completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const dramaEntityMedia = sqliteTable('drama_entity_media', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  entityKind: text('entity_kind').notNull(),
  entityId: text('entity_id').notNull(),
  assetId: text('asset_id'),
  variant: text('variant').notNull().default('default'),
  source: text('source').notNull().default('generate'),
  isCurrent: integer('is_current').notNull().default(1),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const dramaShotReferences = sqliteTable('drama_shot_references', {
  id: text('id').primaryKey(),
  shotId: text('shot_id')
    .notNull()
    .references(() => dramaShots.id, { onDelete: 'cascade' }),
  entityKind: text('entity_kind').notNull(),
  entityId: text('entity_id').notNull(),
  assetId: text('asset_id'),
  mentionText: text('mention_text'),
  sortNo: integer('sort_no').notNull().default(0),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
});

export const dramaExportShots = sqliteTable('drama_export_shots', {
  id: text('id').primaryKey(),
  exportId: text('export_id')
    .notNull()
    .references(() => dramaEpisodeExports.id, { onDelete: 'cascade' }),
  shotId: text('shot_id').notNull(),
  sortNo: integer('sort_no').notNull().default(0),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
});

export const projectBackupPointers = sqliteTable('project_backup_pointers', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  cloudBackupId: text('cloud_backup_id'),
  revision: integer('revision').notNull().default(1),
  status: text('status').notNull().default('placeholder'),
  lastSyncedAt: integer('last_synced_at', { mode: 'timestamp_ms' }),
  checksum: text('checksum'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
});

export const projectPackageRecords = sqliteTable('project_package_records', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  direction: text('direction').notNull(),
  schemaVersion: integer('schema_version').notNull().default(1),
  assetId: text('asset_id'),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sqliteNowMs)
    .notNull(),
});

export const projectImportMaps = sqliteTable('project_import_maps', {
  id: text('id').primaryKey(),
  importId: text('import_id').notNull(),
  entityKind: text('entity_kind').notNull(),
  sourceId: text('source_id').notNull(),
  targetId: text('target_id').notNull(),
});

export const canvasCardIndex = sqliteTable(
  'canvas_card_index',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    cardId: text('card_id').notNull(),
    kind: text('kind'),
    title: text('title'),
    promptText: text('prompt_text'),
    assetId: text('asset_id'),
    entityKind: text('entity_kind'),
    entityId: text('entity_id'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('canvas_card_index_project_idx').on(table.projectId)]
);

export const timelineClipIndex = sqliteTable(
  'timeline_clip_index',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    clipId: text('clip_id').notNull(),
    trackId: text('track_id'),
    trackKind: text('track_kind'),
    name: text('name'),
    captionText: text('caption_text'),
    assetId: text('asset_id'),
    startMs: integer('start_ms'),
    durationMs: integer('duration_ms'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('timeline_clip_index_project_idx').on(table.projectId)]
);
