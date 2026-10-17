ALTER TABLE "deals" ADD COLUMN "guardian_signed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "guardian_sign_meta" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "guardian_sign_token" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "birth_date" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_email" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_tax_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_relation" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_consent_meta" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_token" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guardian_token_expires_at" timestamp with time zone;