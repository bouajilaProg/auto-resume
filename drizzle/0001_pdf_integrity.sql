-- Normalize legacy rows before enforcing the latest-PDF constraint.
DELETE FROM generated_pdf WHERE NOT EXISTS (
  SELECT 1 FROM resume WHERE resume.id = generated_pdf.resume_id AND resume.user_id = generated_pdf.user_id
);
--> statement-breakpoint
DELETE FROM generated_pdf WHERE id NOT IN (
  SELECT candidate.id FROM generated_pdf AS candidate
  WHERE candidate.id = (
    SELECT newest.id FROM generated_pdf AS newest
    WHERE newest.user_id = candidate.user_id AND newest.resume_id = candidate.resume_id
      AND coalesce(newest.config_id, 'default') = coalesce(candidate.config_id, 'default')
    ORDER BY newest.created_at DESC, newest.id DESC LIMIT 1
  )
);
--> statement-breakpoint
UPDATE generated_pdf SET config_id = 'default' WHERE config_id IS NULL;
--> statement-breakpoint
CREATE TABLE `resume_import` (
	`user_id` text NOT NULL,
	`batch_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `batch_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_generated_pdf` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`resume_id` text NOT NULL,
	`config_id` text DEFAULT 'default' NOT NULL,
	`file_path` text NOT NULL,
	`file_name` text DEFAULT 'resume.pdf' NOT NULL,
	`file_size` integer NOT NULL,
	`source_revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resume`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_generated_pdf`("id", "user_id", "resume_id", "config_id", "file_path", "file_name", "file_size", "source_revision", "created_at") SELECT "id", "user_id", "resume_id", "config_id", "file_path", "file_name", "file_size", "source_revision", "created_at" FROM `generated_pdf`;--> statement-breakpoint
DROP TABLE `generated_pdf`;--> statement-breakpoint
ALTER TABLE `__new_generated_pdf` RENAME TO `generated_pdf`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `generated_pdf_owner_resume_config` ON `generated_pdf` (`user_id`,`resume_id`,`config_id`);