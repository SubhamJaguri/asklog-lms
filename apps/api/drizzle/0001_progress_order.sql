ALTER TABLE "course_enrollments" ADD COLUMN "resume_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "progress" ADD COLUMN "position_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "progress" ADD COLUMN "completed_seq" bigint DEFAULT 0 NOT NULL;