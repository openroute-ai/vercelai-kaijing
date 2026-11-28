ALTER TABLE "credit_ledger" ADD COLUMN IF NOT EXISTS "provider_usage_id" text;
--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD COLUMN IF NOT EXISTS "storage_ledger_id" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "credit_ledger_job_reason_unique" ON "credit_ledger" ("generation_job_id", "reason") WHERE "generation_job_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "credit_ledger_provider_usage_unique" ON "credit_ledger" ("provider_usage_id") WHERE "provider_usage_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "credit_ledger_storage_ledger_unique" ON "credit_ledger" ("storage_ledger_id") WHERE "storage_ledger_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "client_project_id" text;
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "client_target_kind" varchar(32);
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "client_target_id" text;
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "key_mode" varchar(16);
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "key_fingerprint" varchar(128);
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "provider_usage_id" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "credit_prices" (
  "id" text PRIMARY KEY NOT NULL,
  "kind" varchar(16) NOT NULL,
  "quality" varchar(16) NOT NULL DEFAULT 'standard',
  "amount" numeric(15, 4) NOT NULL,
  "is_test" boolean NOT NULL DEFAULT true,
  "note" text,
  "effective_from" timestamp with time zone DEFAULT now() NOT NULL,
  "effective_to" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "storage_prices" (
  "id" text PRIMARY KEY NOT NULL,
  "metric" varchar(32) NOT NULL,
  "amount" numeric(15, 4) NOT NULL,
  "is_test" boolean NOT NULL DEFAULT true,
  "note" text,
  "effective_from" timestamp with time zone DEFAULT now() NOT NULL,
  "effective_to" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_gateway_preferences" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "use_own_key" boolean NOT NULL DEFAULT false,
  "key_fingerprint" varchar(128),
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "usage_sync_runs" (
  "id" text PRIMARY KEY NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "finished_at" timestamp with time zone,
  "status" varchar(32) NOT NULL,
  "window_from" timestamp with time zone,
  "window_to" timestamp with time zone,
  "fetched_count" integer NOT NULL DEFAULT 0,
  "error_message" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "usage_sync_cursors" (
  "provider" varchar(64) PRIMARY KEY NOT NULL,
  "cursor" text,
  "high_watermark" timestamp with time zone,
  "last_success_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_usage_records" (
  "id" text PRIMARY KEY NOT NULL,
  "provider" varchar(64) NOT NULL,
  "provider_usage_id" text NOT NULL,
  "occurred_at" timestamp with time zone,
  "kind" varchar(16),
  "model" text,
  "quantity" numeric(20, 6),
  "cost_raw" numeric(20, 6),
  "mapped_credit_delta" numeric(15, 4),
  "user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "generation_job_id" text,
  "payload_hash" text,
  "synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "provider_usage_records_provider_id_unique" ON "provider_usage_records" ("provider", "provider_usage_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "media_objects" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "client_project_id" text,
  "client_asset_id" text,
  "kind" varchar(16) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'pending',
  "sha256" text,
  "size_bytes" bigint,
  "mime_type" text,
  "filename" text,
  "width" integer,
  "height" integer,
  "duration_ms" integer,
  "storage_driver" varchar(16) NOT NULL,
  "bucket" text,
  "object_key" text,
  "region" text,
  "uri" text,
  "visibility" varchar(16) NOT NULL DEFAULT 'private',
  "uploaded_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "purged_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "media_objects_bucket_key_unique" ON "media_objects" ("bucket", "object_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_objects_user_id_idx" ON "media_objects" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_objects_sha256_idx" ON "media_objects" ("user_id", "sha256");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "media_occupancy_windows" (
  "id" text PRIMARY KEY NOT NULL,
  "media_object_id" text NOT NULL REFERENCES "media_objects"("id"),
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "client_project_id" text,
  "size_bytes" bigint NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "ended_at" timestamp with time zone,
  "end_reason" varchar(32)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_occupancy_windows_user_idx" ON "media_occupancy_windows" ("user_id", "started_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_occupancy_windows_object_idx" ON "media_occupancy_windows" ("media_object_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "storage_usage_snapshots" (
  "id" text PRIMARY KEY NOT NULL,
  "period_start" timestamp with time zone NOT NULL,
  "period_end" timestamp with time zone NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "client_project_id" text NOT NULL DEFAULT '',
  "byte_hours" numeric(24, 4) NOT NULL,
  "object_count" integer NOT NULL DEFAULT 0,
  "computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "storage_usage_snapshots_period_unique" ON "storage_usage_snapshots" ("user_id", "client_project_id", "period_start");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "storage_usage_totals" (
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "client_project_id" text NOT NULL DEFAULT '',
  "period_start" timestamp with time zone NOT NULL,
  "byte_hours" numeric(24, 4) NOT NULL,
  "object_count" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "client_project_id", "period_start")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "storage_ledger" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_id" text NOT NULL REFERENCES "credit_accounts"("id"),
  "period_start" timestamp with time zone NOT NULL,
  "period_end" timestamp with time zone NOT NULL,
  "byte_hours" numeric(24, 4) NOT NULL,
  "amount_credits" numeric(15, 4) NOT NULL,
  "price_id" text,
  "status" varchar(16) NOT NULL DEFAULT 'pending',
  "credit_ledger_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "storage_ledger_user_period_unique" ON "storage_ledger" ("user_id", "period_start");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_backups" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "client_project_id" text NOT NULL,
  "revision" integer NOT NULL,
  "status" varchar(32) NOT NULL DEFAULT 'placeholder',
  "size_bytes" bigint,
  "checksum" text,
  "storage_key" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_backups_revision_unique" ON "project_backups" ("user_id", "client_project_id", "revision");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text,
  "action" varchar(64) NOT NULL,
  "target_kind" varchar(64),
  "target_id" text,
  "ip_address" text,
  "metadata" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_user_id_idx" ON "audit_logs" ("user_id");
--> statement-breakpoint
INSERT INTO "credit_prices" ("id", "kind", "quality", "amount", "is_test", "note")
VALUES
  ('cprice_test_text', 'text', 'standard', '5.0000', true, '测试标价，非正式定价'),
  ('cprice_test_image', 'image', 'standard', '10.0000', true, '测试标价，非正式定价'),
  ('cprice_test_video', 'video', 'standard', '40.0000', true, '测试标价，非正式定价'),
  ('cprice_test_audio', 'audio', 'standard', '8.0000', true, '测试标价，非正式定价')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "storage_prices" ("id", "metric", "amount", "is_test", "note")
VALUES (
  'sprice_test_gb_month',
  'gb_month',
  '1.0000',
  true,
  '测试资费，非正式单价：1 积分 / GB·月，仅供联调。'
) ON CONFLICT ("id") DO NOTHING;
