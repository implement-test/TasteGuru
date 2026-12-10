import { sql } from 'drizzle-orm'
import { foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

// 시간은 모두 밀리초 정수(Unix ms)로 저장한다.
const createdAt = () => integer('created_at', { mode: 'timestamp_ms' }).notNull()
const updatedAt = () => integer('updated_at', { mode: 'timestamp_ms' }).notNull()

// ── Better Auth 테이블 (필드 이름은 Better Auth 규칙을 따름) ──
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
  nickname: text('nickname'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
)

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

// ── 앱 테이블 ──
export const invite = sqliteTable('invite', {
  token: text('token').primaryKey(),
  createdBy: text('created_by')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  usedBy: text('used_by').references(() => user.id, { onDelete: 'set null' }),
  usedAt: integer('used_at', { mode: 'timestamp_ms' }),
})

// ── 음식·평가 ──
export const FOOD_KINDS = ['product', 'meal_kit', 'delivery'] as const
export const FOOD_SOURCES = ['manual', 'url', 'api'] as const

export const food = sqliteTable(
  'food',
  {
    id: text('id').primaryKey(),
    kind: text('kind', { enum: FOOD_KINDS }).notNull(),
    name: text('name').notNull(),
    brand: text('brand'),
    /** 유통사 (판매원) */
    distributor: text('distributor'),
    /** 제조사 (제조원) */
    manufacturer: text('manufacturer'),
    storeName: text('store_name'),
    price: integer('price'),
    sourceUrl: text('source_url'),
    source: text('source', { enum: FOOD_SOURCES }).notNull().default('manual'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('food_created_at_idx').on(t.createdAt), index('food_name_idx').on(t.name)],
)

/** 음식 사진. external = 쇼핑몰 이미지 주소, r2 = 직접 올린 사진(R2 키) */
export const foodImage = sqliteTable(
  'food_image',
  {
    id: text('id').primaryKey(),
    foodId: text('food_id')
      .notNull()
      .references(() => food.id, { onDelete: 'cascade' }),
    storage: text('storage', { enum: ['external', 'r2'] }).notNull(),
    location: text('location').notNull(),
    position: integer('position').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('food_image_food_id_idx').on(t.foodId, t.position)],
)

/** 구입 내역. 음식(제품) 하나에 여러 건. 그룹원 누구나 추가, 고치기·지우기는 적은 사람·음식 등록자·관리자 */
export const foodPurchase = sqliteTable(
  'food_purchase',
  {
    id: text('id').primaryKey(),
    foodId: text('food_id')
      .notNull()
      .references(() => food.id, { onDelete: 'cascade' }),
    /** 구입일 YYYY-MM-DD */
    purchasedOn: text('purchased_on').notNull(),
    /** 구입처: 주소(URL) 또는 '쿠팡' 같은 글 */
    place: text('place'),
    /** 용량 (예: 1.05kg, 500ml×2) */
    volume: text('volume'),
    quantity: integer('quantity'),
    price: integer('price'),
    note: text('note'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('food_purchase_food_id_idx').on(t.foodId, t.purchasedOn)],
)

export const tasteAttribute = sqliteTable('taste_attribute', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  emoji: text('emoji').notNull(),
  guide: text('guide'),
  position: integer('position').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  /** 이 항목을 평가하는 음식 종류(JSON 배열). null이면 모든 종류 */
  kinds: text('kinds', { mode: 'json' }).$type<(typeof FOOD_KINDS)[number][]>(),
})

/** 1인 1평가. 다시 평가하면 덮어쓴다 */
export const rating = sqliteTable(
  'rating',
  {
    foodId: text('food_id')
      .notNull()
      .references(() => food.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** 0.5 단위(0.5~5). 열 선언은 INTEGER지만 SQLite 형 친화성 덕분에 2.5 같은 값은 REAL로 그대로 저장된다 */
    overall: integer('overall').notNull(),
    memo: text('memo'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.foodId, t.userId] }), index('rating_user_id_idx').on(t.userId)],
)

/** 맛 항목별 강도(0~5). 매긴 항목만 행이 생긴다 */
export const ratingScore = sqliteTable(
  'rating_score',
  {
    foodId: text('food_id').notNull(),
    userId: text('user_id').notNull(),
    attributeId: text('attribute_id')
      .notNull()
      .references(() => tasteAttribute.id),
    value: integer('value').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.foodId, t.userId, t.attributeId] }),
    foreignKey({ columns: [t.foodId, t.userId], foreignColumns: [rating.foodId, rating.userId] }).onDelete('cascade'),
  ],
)

// ── 태그 ──
// 색: 팔레트 이름 또는 직접 고른 색 '#rrggbb' (SQL은 그대로 text라 마이그레이션 없음)
type TagColor = 'mint' | 'peach' | 'lavender' | 'butter' | 'pink' | 'plain' | `#${string}`

/** 태그. 만들기는 누구나, 이름·색 변경과 삭제는 만든 사람·관리자 (기본 태그는 관리자) */
export const tag = sqliteTable(
  'tag',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    color: text('color').$type<TagColor>().notNull().default('plain'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  // 대소문자·앞뒤 공백 무시하고 이름 중복 금지
  (t) => [uniqueIndex('tag_name_unique').on(sql`lower(${t.name})`)],
)

export const foodTag = sqliteTable(
  'food_tag',
  {
    foodId: text('food_id')
      .notNull()
      .references(() => food.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.foodId, t.tagId] }), index('food_tag_tag_id_idx').on(t.tagId)],
)

// ── 묶음 비교 ──
/** 묶음 비교. 음식은 참조만 하므로 묶음에서 고친 점수는 그 음식의 평가 자체를 고친다 */
export const comparison = sqliteTable(
  'comparison',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('comparison_updated_at_idx').on(t.updatedAt)],
)

export const comparisonItem = sqliteTable(
  'comparison_item',
  {
    comparisonId: text('comparison_id')
      .notNull()
      .references(() => comparison.id, { onDelete: 'cascade' }),
    foodId: text('food_id')
      .notNull()
      .references(() => food.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (t) => [primaryKey({ columns: [t.comparisonId, t.foodId] }), index('comparison_item_food_id_idx').on(t.foodId)],
)
