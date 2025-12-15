CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"user_id" uuid NOT NULL,
	"first_name" varchar(100),
	"last_name" varchar(100),
	"email" varchar(255),
	"phone" varchar(50),
	"company_name" varchar(255),
	"job_title" varchar(255),
	"linkedin_url" text,
	"source" varchar(50) DEFAULT 'manual' NOT NULL,
	"source_id" varchar(255),
	"enrichment_status" varchar(20) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scouting_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"professional_background" jsonb DEFAULT '{}'::jsonb,
	"personality_profile" jsonb DEFAULT '{}'::jsonb,
	"conversation_starters" jsonb DEFAULT '{}'::jsonb,
	"social_profiles" jsonb DEFAULT '{}'::jsonb,
	"executive_summary" text,
	"recommended_approach" text,
	"predicted_disc_type" text,
	"communication_tips" text[],
	"topics_to_avoid" text[],
	"data_sources" text[],
	"confidence_score" numeric(3, 2),
	"total_cost_cents" integer DEFAULT 0,
	"research_duration_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "training_sessions" ADD COLUMN "lead_id" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scouting_reports" ADD CONSTRAINT "scouting_reports_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_user_id_idx" ON "leads" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "leads_org_id_idx" ON "leads" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "leads_source_idx" ON "leads" USING btree ("source");--> statement-breakpoint
CREATE INDEX "leads_source_source_id_idx" ON "leads" USING btree ("source","source_id");--> statement-breakpoint
CREATE INDEX "leads_enrichment_status_idx" ON "leads" USING btree ("enrichment_status");--> statement-breakpoint
CREATE UNIQUE INDEX "scouting_reports_lead_id_unique" ON "scouting_reports" USING btree ("lead_id");--> statement-breakpoint
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_training_sessions_lead_id" ON "training_sessions" USING btree ("lead_id");