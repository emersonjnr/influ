ALTER TABLE "social_accounts" ADD COLUMN "provider_user_id" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "access_token" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "refresh_token" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "token_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "last_sync_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "sync_error" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "stats" jsonb;