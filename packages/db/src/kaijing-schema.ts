/**
 * 开镜薄云元数据：账户积分、生成任务、媒体对象与存储计费。
 * 短剧文档领域表按同一逻辑模式设计，本阶段不在此落地或同步。
 */
import { createId } from "@paralleldrive/cuid2"
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"
import { user } from "./auth-schema"

export const generationJobKinds = ["text", "image", "video", "audio"] as const
export type GenerationJobKind = (typeof generationJobKinds)[number]

export const generationJobStatuses = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const
export type GenerationJobStatus = (typeof generationJobStatuses)[number]

export const creditReasons = [
  "grant",
  "hold",
  "capture",
  "release",
  "adjust",
  "provider_sync",
  "storage_charge",
] as const
export type CreditReason = (typeof creditReasons)[number]

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

/** 每个登录用户一条积分账户。余额用 numeric，避免浮点误差。 */
export const creditAccounts = pgTable(
  "credit_accounts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    balance: numeric("balance", { precision: 15, scale: 4 }).notNull().default("0"),
    ...timestamps,
  },
  (table) => [uniqueIndex("credit_accounts_user_id_unique").on(table.userId)],
)

/** 积分流水。generation_job_id 只记关联，不强制外键，便于任务先失败再回退。 */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    accountId: text("account_id")
      .notNull()
      .references(() => creditAccounts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    delta: numeric("delta", { precision: 15, scale: 4 }).notNull(),
    reason: varchar("reason", { length: 32 }).notNull(),
    generationJobId: text("generation_job_id"),
    providerUsageId: text("provider_usage_id"),
    storageLedgerId: text("storage_ledger_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("credit_ledger_user_id_idx").on(table.userId),
    index("credit_ledger_account_id_idx").on(table.accountId),
  ],
)

/**
 * 生成网关任务元数据。
 * user_id 可空：桌面端在接入登录前，网关仍可记录匿名占位任务。
 */
export const generationJobs = pgTable(
  "generation_jobs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    provider: varchar("provider", { length: 64 }).notNull().default("stub"),
    kind: varchar("kind", { length: 16 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("queued"),
    prompt: text("prompt").notNull(),
    requestJson: jsonb("request_json").notNull().default({}),
    resultJson: jsonb("result_json"),
    errorMessage: text("error_message"),
    creditCost: numeric("credit_cost", { precision: 15, scale: 4 }),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    clientProjectId: text("client_project_id"),
    clientTargetKind: varchar("client_target_kind", { length: 32 }),
    clientTargetId: text("client_target_id"),
    keyMode: varchar("key_mode", { length: 16 }),
    keyFingerprint: varchar("key_fingerprint", { length: 128 }),
    providerUsageId: text("provider_usage_id"),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("generation_jobs_user_id_idx").on(table.userId),
    index("generation_jobs_status_idx").on(table.status),
    uniqueIndex("generation_jobs_user_idempotency_unique").on(table.userId, table.idempotencyKey),
  ],
)

/** 充值下单占位。支付通道开通前只记录意向，不真正收款。 */
export const checkoutIntentStatuses = ["pending", "placeholder"] as const
export type CheckoutIntentStatus = (typeof checkoutIntentStatuses)[number]

export const checkoutIntents = pgTable(
  "checkout_intents",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    planId: varchar("plan_id", { length: 64 }).notNull(),
    credits: numeric("credits", { precision: 15, scale: 4 }).notNull(),
    priceLabel: text("price_label").notNull(),
    status: varchar("status", { length: 32 }).notNull().default("placeholder"),
    note: text("note"),
    ...timestamps,
  },
  (table) => [index("checkout_intents_user_id_idx").on(table.userId)],
)

export const creditPrices = pgTable("credit_prices", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  kind: varchar("kind", { length: 16 }).notNull(),
  quality: varchar("quality", { length: 16 }).notNull().default("standard"),
  amount: numeric("amount", { precision: 15, scale: 4 }).notNull(),
  isTest: boolean("is_test").notNull().default(true),
  note: text("note"),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).defaultNow().notNull(),
  effectiveTo: timestamp("effective_to", { withTimezone: true }),
  ...timestamps,
})

export const storagePrices = pgTable("storage_prices", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  metric: varchar("metric", { length: 32 }).notNull(),
  amount: numeric("amount", { precision: 15, scale: 4 }).notNull(),
  isTest: boolean("is_test").notNull().default(true),
  note: text("note"),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).defaultNow().notNull(),
  effectiveTo: timestamp("effective_to", { withTimezone: true }),
  ...timestamps,
})

export const userGatewayPreferences = pgTable("user_gateway_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  useOwnKey: boolean("use_own_key").notNull().default(false),
  keyFingerprint: varchar("key_fingerprint", { length: 128 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
})

export const usageSyncRuns = pgTable("usage_sync_runs", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: varchar("status", { length: 32 }).notNull(),
  windowFrom: timestamp("window_from", { withTimezone: true }),
  windowTo: timestamp("window_to", { withTimezone: true }),
  fetchedCount: integer("fetched_count").notNull().default(0),
  errorMessage: text("error_message"),
})

export const usageSyncCursors = pgTable("usage_sync_cursors", {
  provider: varchar("provider", { length: 64 }).primaryKey(),
  cursor: text("cursor"),
  highWatermark: timestamp("high_watermark", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
})

export const providerUsageRecords = pgTable(
  "provider_usage_records",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    provider: varchar("provider", { length: 64 }).notNull(),
    providerUsageId: text("provider_usage_id").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    kind: varchar("kind", { length: 16 }),
    model: text("model"),
    quantity: numeric("quantity", { precision: 20, scale: 6 }),
    costRaw: numeric("cost_raw", { precision: 20, scale: 6 }),
    mappedCreditDelta: numeric("mapped_credit_delta", { precision: 15, scale: 4 }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    generationJobId: text("generation_job_id"),
    payloadHash: text("payload_hash"),
    syncedAt: timestamp("synced_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("provider_usage_records_provider_id_unique").on(table.provider, table.providerUsageId),
  ],
)

export const mediaObjects = pgTable(
  "media_objects",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientProjectId: text("client_project_id"),
    clientAssetId: text("client_asset_id"),
    kind: varchar("kind", { length: 16 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    sha256: text("sha256"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    mimeType: text("mime_type"),
    filename: text("filename"),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    storageDriver: varchar("storage_driver", { length: 16 }).notNull(),
    bucket: text("bucket"),
    objectKey: text("object_key"),
    region: text("region"),
    uri: text("uri"),
    visibility: varchar("visibility", { length: 16 }).notNull().default("private"),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("media_objects_bucket_key_unique").on(table.bucket, table.objectKey),
    index("media_objects_user_id_idx").on(table.userId),
    index("media_objects_sha256_idx").on(table.userId, table.sha256),
  ],
)

export const mediaOccupancyWindows = pgTable(
  "media_occupancy_windows",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    mediaObjectId: text("media_object_id")
      .notNull()
      .references(() => mediaObjects.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientProjectId: text("client_project_id"),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endReason: varchar("end_reason", { length: 32 }),
  },
  (table) => [
    index("media_occupancy_windows_user_idx").on(table.userId, table.startedAt),
    index("media_occupancy_windows_object_idx").on(table.mediaObjectId),
  ],
)

export const storageUsageSnapshots = pgTable(
  "storage_usage_snapshots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientProjectId: text("client_project_id").notNull().default(""),
    byteHours: numeric("byte_hours", { precision: 24, scale: 4 }).notNull(),
    objectCount: integer("object_count").notNull().default(0),
    computedAt: timestamp("computed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("storage_usage_snapshots_period_unique").on(
      table.userId,
      table.clientProjectId,
      table.periodStart,
    ),
  ],
)

export const storageUsageTotals = pgTable(
  "storage_usage_totals",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientProjectId: text("client_project_id").notNull().default(""),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    byteHours: numeric("byte_hours", { precision: 24, scale: 4 }).notNull(),
    objectCount: integer("object_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.clientProjectId, table.periodStart] })],
)

export const storageLedger = pgTable(
  "storage_ledger",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => creditAccounts.id),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    byteHours: numeric("byte_hours", { precision: 24, scale: 4 }).notNull(),
    amountCredits: numeric("amount_credits", { precision: 15, scale: 4 }).notNull(),
    priceId: text("price_id"),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    creditLedgerId: text("credit_ledger_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("storage_ledger_user_period_unique").on(table.userId, table.periodStart)],
)

export const projectBackups = pgTable(
  "project_backups",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientProjectId: text("client_project_id").notNull(),
    revision: integer("revision").notNull(),
    status: varchar("status", { length: 32 }).notNull().default("placeholder"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    checksum: text("checksum"),
    storageKey: text("storage_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("project_backups_revision_unique").on(
      table.userId,
      table.clientProjectId,
      table.revision,
    ),
  ],
)

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id"),
    action: varchar("action", { length: 64 }).notNull(),
    targetKind: varchar("target_kind", { length: 64 }),
    targetId: text("target_id"),
    ipAddress: text("ip_address"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_created_at_idx").on(table.createdAt),
    index("audit_logs_user_id_idx").on(table.userId),
  ],
)

export type CreditAccount = typeof creditAccounts.$inferSelect
export type CreditLedgerEntry = typeof creditLedger.$inferSelect
export type GenerationJob = typeof generationJobs.$inferSelect
export type NewGenerationJob = typeof generationJobs.$inferInsert
export type CheckoutIntent = typeof checkoutIntents.$inferSelect
export type CreditPrice = typeof creditPrices.$inferSelect
export type StoragePrice = typeof storagePrices.$inferSelect
export type MediaObject = typeof mediaObjects.$inferSelect
export type StorageLedgerEntry = typeof storageLedger.$inferSelect
export type AuditLog = typeof auditLogs.$inferSelect
