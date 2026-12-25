CREATE TABLE "competitor_pages" (
	"url" text PRIMARY KEY NOT NULL,
	"competitor_id" uuid NOT NULL,
	"lastmod" text,
	"baseline" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "competitors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"domain" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"added_by" text DEFAULT 'người dùng' NOT NULL,
	"checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "competitors_domain_unique" UNIQUE("domain")
);
--> statement-breakpoint
CREATE TABLE "content_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day" date NOT NULL,
	"slot" text NOT NULL,
	"keyword" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"entry_id" uuid,
	"title" text,
	"score" integer,
	"notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"similarity" double precision,
	"publish_at" timestamp with time zone,
	"data_origin" text DEFAULT 'real' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competitor_pages" ADD CONSTRAINT "competitor_pages_competitor_id_competitors_id_fk" FOREIGN KEY ("competitor_id") REFERENCES "public"."competitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_plan_day" ON "content_plan" USING btree ("day","status");