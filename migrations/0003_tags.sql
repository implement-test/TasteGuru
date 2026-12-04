CREATE TABLE `food_tag` (
	`food_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`food_id`, `tag_id`),
	FOREIGN KEY (`food_id`) REFERENCES `food`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `food_tag_tag_id_idx` ON `food_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `tag` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT 'plain' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tag_name_unique` ON `tag` (lower("name"));--> statement-breakpoint
-- 기본 태그 (명세 예시). 만든 사람이 없어 관리자만 이름 변경·삭제 가능
INSERT INTO `tag` (`id`, `name`, `color`, `created_by`, `created_at`) VALUES
  ('soup', '국/탕', 'peach', NULL, 1796342400000),
  ('side', '반찬', 'mint', NULL, 1796342400000),
  ('drink', '음료', 'lavender', NULL, 1796342400000),
  ('alcohol', '주류', 'butter', NULL, 1796342400000),
  ('icecream', '아이스크림', 'pink', NULL, 1796342400000);
