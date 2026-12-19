ALTER TABLE "influencer_profiles" ADD COLUMN "audience_source" text;--> statement-breakpoint
ALTER TABLE "influencer_profiles" ADD COLUMN "audience_proof_urls" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "influencer_profiles" ADD COLUMN "audience_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "influencer_profiles" ADD COLUMN "engagement_source" text;