CREATE TABLE "distributed_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"distributed_id" text NOT NULL,
	"influencer_id" text NOT NULL,
	"message" text,
	"status" text DEFAULT 'PENDENTE' NOT NULL,
	"deal_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "distributed_campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"description" text NOT NULL,
	"deliverables" text NOT NULL,
	"platforms" text[] NOT NULL,
	"niches" text[] DEFAULT '{}' NOT NULL,
	"product_ids" text[] DEFAULT '{}' NOT NULL,
	"image_url" text,
	"amount_per_slot" integer NOT NULL,
	"slots" integer NOT NULL,
	"target_tiers" text[] NOT NULL,
	"state" text,
	"city" text,
	"approval" text DEFAULT 'AUTO' NOT NULL,
	"deadline_days" integer DEFAULT 10 NOT NULL,
	"funded" integer NOT NULL,
	"refunded" integer DEFAULT 0 NOT NULL,
	"contract_text" text NOT NULL,
	"contract_hash" text NOT NULL,
	"brand_signed_at" timestamp with time zone NOT NULL,
	"brand_sign_meta" text,
	"open" boolean DEFAULT true NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "distributed_id" text;--> statement-breakpoint
ALTER TABLE "distributed_applications" ADD CONSTRAINT "distributed_applications_distributed_id_distributed_campaigns_id_fk" FOREIGN KEY ("distributed_id") REFERENCES "public"."distributed_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributed_applications" ADD CONSTRAINT "distributed_applications_influencer_id_users_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributed_campaigns" ADD CONSTRAINT "distributed_campaigns_brand_id_users_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "distributed_app_pair_idx" ON "distributed_applications" USING btree ("distributed_id","influencer_id");