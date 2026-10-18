ALTER TYPE "public"."tx_type" ADD VALUE 'ASSINATURA';--> statement-breakpoint
CREATE TABLE "hypes" (
	"id" text PRIMARY KEY NOT NULL,
	"from_user_id" text NOT NULL,
	"target_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peer_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"thread_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"content" text NOT NULL,
	"flagged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peer_threads" (
	"id" text PRIMARY KEY NOT NULL,
	"from_user_id" text NOT NULL,
	"to_user_id" text NOT NULL,
	"topic" text NOT NULL,
	"status" text DEFAULT 'PENDENTE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "publish_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "plan" text DEFAULT 'GRATIS' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "plan_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "plan_auto_renew" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "hypes" ADD CONSTRAINT "hypes_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hypes" ADD CONSTRAINT "hypes_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_messages" ADD CONSTRAINT "peer_messages_thread_id_peer_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."peer_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_messages" ADD CONSTRAINT "peer_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_threads" ADD CONSTRAINT "peer_threads_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_threads" ADD CONSTRAINT "peer_threads_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hypes_target_idx" ON "hypes" USING btree ("target_user_id","created_at");--> statement-breakpoint
CREATE INDEX "hypes_from_idx" ON "hypes" USING btree ("from_user_id","created_at");--> statement-breakpoint
CREATE INDEX "peer_messages_idx" ON "peer_messages" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX "peer_threads_to_idx" ON "peer_threads" USING btree ("to_user_id","status");--> statement-breakpoint
CREATE INDEX "peer_threads_from_idx" ON "peer_threads" USING btree ("from_user_id","created_at");