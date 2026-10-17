CREATE TYPE "public"."agency_member_status" AS ENUM('PENDENTE', 'ATIVO', 'ENCERRADO');--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE 'AGENCY';--> statement-breakpoint
ALTER TYPE "public"."tx_type" ADD VALUE 'CREDITOS';--> statement-breakpoint
CREATE TABLE "agency_members" (
	"id" text PRIMARY KEY NOT NULL,
	"agency_id" text NOT NULL,
	"influencer_id" text NOT NULL,
	"status" "agency_member_status" DEFAULT 'PENDENTE' NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agency_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"agency_name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"website" text,
	"invite_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agency_profiles_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "agency_profiles_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "extra_credits" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "agency_members" ADD CONSTRAINT "agency_members_agency_id_users_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agency_members" ADD CONSTRAINT "agency_members_influencer_id_users_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agency_profiles" ADD CONSTRAINT "agency_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agency_members_agency_idx" ON "agency_members" USING btree ("agency_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agency_members_one_active_idx" ON "agency_members" USING btree ("influencer_id") WHERE status <> 'ENCERRADO';