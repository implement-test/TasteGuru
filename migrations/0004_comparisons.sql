CREATE TABLE `comparison` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `comparison_updated_at_idx` ON `comparison` (`updated_at`);--> statement-breakpoint
CREATE TABLE `comparison_item` (
	`comparison_id` text NOT NULL,
	`food_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`comparison_id`, `food_id`),
	FOREIGN KEY (`comparison_id`) REFERENCES `comparison`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_id`) REFERENCES `food`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `comparison_item_food_id_idx` ON `comparison_item` (`food_id`);