CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
-- NOT VALID: enforce new writes without failing on rows that predate the rule.
ALTER TABLE "generator_sessions" ADD CONSTRAINT "chk_generator_sessions_stop_after_start" CHECK ("stopped_at" IS NULL OR "stopped_at" >= "started_at") NOT VALID;
