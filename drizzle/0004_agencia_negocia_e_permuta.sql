ALTER TYPE "public"."tx_type" ADD VALUE 'TAXA_PERMUTA';--> statement-breakpoint
ALTER TABLE "agency_members" ADD COLUMN "can_negotiate" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agency_members" ADD COLUMN "can_sign" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agency_members" ADD COLUMN "split_pct" integer;--> statement-breakpoint
ALTER TABLE "agency_members" ADD COLUMN "proposed_pct" integer;--> statement-breakpoint
ALTER TABLE "agency_members" ADD COLUMN "proposed_by" text;--> statement-breakpoint
ALTER TABLE "agency_members" ADD COLUMN "split_agreed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "agency_id" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "agency_pct" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "payment_type" text DEFAULT 'DINHEIRO' NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_description" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_value" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_fee" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_status" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_voucher" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_proof" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_received_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "barter_confirmed_by" text;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_agency_id_users_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;