ALTER TYPE "public"."tx_type" ADD VALUE 'COMISSAO';--> statement-breakpoint
CREATE TABLE "affiliate_programs" (
	"id" text PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"benefit" text NOT NULL,
	"commission_percent" integer NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "affiliate_programs_brand_id_unique" UNIQUE("brand_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"challenge_id" text NOT NULL,
	"user_id" text NOT NULL,
	"url" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'ENVIADO' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"rules" text NOT NULL,
	"prize" text,
	"platforms" text[] DEFAULT '{}' NOT NULL,
	"image_url" text,
	"ends_at" timestamp with time zone NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "coupon_uses" ADD COLUMN "commission" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "coupon_uses" ADD COLUMN "commission_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "coupons" ADD COLUMN "affiliate_program_id" text;--> statement-breakpoint
ALTER TABLE "influencer_profiles" ADD COLUMN "seed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "proof_url" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "proof_status" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "proof_note" text;--> statement-breakpoint
ALTER TABLE "social_accounts" ADD COLUMN "proof_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "affiliate_programs" ADD CONSTRAINT "affiliate_programs_brand_id_users_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_brand_id_users_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_entry_user_idx" ON "challenge_entries" USING btree ("challenge_id","user_id");--> statement-breakpoint
CREATE INDEX "challenge_entries_user_idx" ON "challenge_entries" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "challenges_open_idx" ON "challenges" USING btree ("open","ends_at");--> statement-breakpoint
-- 🌱 quem ainda não tem 3.000 numa rede principal vira Semente
UPDATE "influencer_profiles" ip SET "seed" = NOT EXISTS (
  SELECT 1 FROM "social_accounts" s WHERE s."user_id" = ip."user_id"
    AND s."platform" IN ('INSTAGRAM','TIKTOK','YOUTUBE','TWITCH','KWAI','KICK') AND s."followers" >= 3000
);
