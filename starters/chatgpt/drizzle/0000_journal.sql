CREATE TABLE `journal_entries` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`date` text NOT NULL,
	`title` text NOT NULL,
	`note` text NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journal_owner_revision` ON `journal_entries` (`owner`,`revision`);--> statement-breakpoint
CREATE INDEX `journal_owner_date` ON `journal_entries` (`owner`,`date`);