CREATE TABLE `food_purchase` (
	`id` text PRIMARY KEY NOT NULL,
	`food_id` text NOT NULL,
	`purchased_on` text NOT NULL,
	`place` text,
	`volume` text,
	`quantity` integer,
	`price` integer,
	`note` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `food`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `food_purchase_food_id_idx` ON `food_purchase` (`food_id`,`purchased_on`);--> statement-breakpoint
ALTER TABLE `food` ADD `distributor` text;--> statement-breakpoint
ALTER TABLE `food` ADD `manufacturer` text;