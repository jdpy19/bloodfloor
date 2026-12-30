CREATE TABLE `revisions` (
	`owner` text NOT NULL,
	`project` text NOT NULL,
	`rev` integer NOT NULL,
	`saved` text NOT NULL,
	`title` text NOT NULL,
	`reason` text NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`owner`, `project`, `rev`)
);
