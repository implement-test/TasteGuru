ALTER TABLE `taste_attribute` ADD `kinds` text;--> statement-breakpoint
-- 종류별 추가 항목 (맛 외 평가 축). 관리자 화면에서 숨기거나 고칠 수 있다
INSERT INTO `taste_attribute` (`id`, `name`, `emoji`, `guide`, `position`, `active`, `kinds`) VALUES
  ('cook_ease', '조리 편의', '🍳', '0 손이 아주 많이 간다 · 5 데우기만 하면 된다', 9, 1, '["meal_kit"]'),
  ('portion', '양', '🍱', '0 아주 적다 · 5 아주 넉넉하다', 10, 1, '["delivery"]'),
  ('packaging', '포장 상태', '📦', '0 새고 식어서 왔다 · 5 따뜻하고 깔끔하게 왔다', 11, 1, '["delivery"]'),
  ('rebuy', '재구매 의향', '🔁', '0 다시 안 산다 · 5 꼭 다시 산다', 12, 1, '["product"]');
