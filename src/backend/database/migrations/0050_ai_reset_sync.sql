CREATE TABLE "ai_reset_posts" (
	"tool" varchar(12) NOT NULL,
	"post_id" varchar(24) NOT NULL,
	"announced_at" timestamp with time zone NOT NULL,
	"events" jsonb NOT NULL,
	CONSTRAINT "ai_reset_posts_tool_post_id_pk" PRIMARY KEY("tool","post_id")
);
--> statement-breakpoint
CREATE TABLE "ai_reset_sources" (
	"tool" varchar(12) PRIMARY KEY NOT NULL,
	"checked_at" timestamp with time zone,
	"failed" boolean DEFAULT false NOT NULL,
	"next_check_at" timestamp with time zone NOT NULL,
	"lease_id" uuid,
	"timeline_cursor" varchar(24)
);
