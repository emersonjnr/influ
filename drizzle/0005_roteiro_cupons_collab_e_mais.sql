CREATE TABLE "collab_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"collab_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collabs" (
	"id" text PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"deliverables" text NOT NULL,
	"platform" text NOT NULL,
	"amount_per_slot" integer NOT NULL,
	"slots" integer NOT NULL,
	"tier" "tier" NOT NULL,
	"event_date" timestamp with time zone,
	"city" text,
	"state" text,
	"open" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coupon_uses" (
	"id" text PRIMARY KEY NOT NULL,
	"coupon_id" text NOT NULL,
	"amount" integer NOT NULL,
	"source" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" text PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"influencer_id" text NOT NULL,
	"deal_id" text,
	"code" text NOT NULL,
	"benefit" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "brand_profiles" ADD COLUMN "api_key" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "script_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "script_status" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "script_text" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "script_feedback" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "script_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_reach" integer;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_views" integer;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_likes" integer;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_comments" integer;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_clicks" integer;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "metrics_proof_url" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "recurring" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "cycle" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "recurring_ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "collab_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "whatsapp_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "referral_code" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "referred_by_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "referral_rewarded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "collab_messages" ADD CONSTRAINT "collab_messages_collab_id_collabs_id_fk" FOREIGN KEY ("collab_id") REFERENCES "public"."collabs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collab_messages" ADD CONSTRAINT "collab_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collabs" ADD CONSTRAINT "collabs_brand_id_users_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_uses" ADD CONSTRAINT "coupon_uses_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_brand_id_users_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_influencer_id_users_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collab_messages_idx" ON "collab_messages" USING btree ("collab_id","created_at");--> statement-breakpoint
CREATE INDEX "coupon_uses_coupon_idx" ON "coupon_uses" USING btree ("coupon_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coupons_brand_code_idx" ON "coupons" USING btree ("brand_id","code");--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_collab_id_collabs_id_fk" FOREIGN KEY ("collab_id") REFERENCES "public"."collabs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_profiles" ADD CONSTRAINT "brand_profiles_api_key_unique" UNIQUE("api_key");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_referral_code_unique" UNIQUE("referral_code");