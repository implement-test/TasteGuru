import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { Hono } from 'hono'
import {
  MAX_IMAGES,
  MAX_TAGS_PER_FOOD,
  UPLOAD_MAX_BYTES,
  UPLOAD_TYPES,
  attributeAppliesTo,
  isFoodKind,
  pickAnchors,
  validateFoodInput,
  validatePurchaseInput,
  validateRatingInput,
  validateRatingPatch,
  validateTagIds,
  type AttributeStat,
  type FoodDetail,
  type FoodImage,
  type FoodKind,
  type FoodSummary,
  type MyRatingItem,
  type PurchaseView,
  type RatingView,
  type Tag,
  type TasteAttribute,
} from '../../shared/food'
import { displayName, fail, isAdmin, type AppEnv, type SessionUser } from '../app'
import { cutoutBackground, fetchImageBytes } from '../cutout'
import { getDb, schema, type Db } from '../db'

const { food, foodImage, foodPurchase, foodTag, rating, ratingScore, tag, tasteAttribute, user } = schema

/** 올린 사진을 R2에 저장하고 키를 돌려준다. 배경을 지울 수 있으면 투명 PNG로, 아니면 원본 그대로 */
const cutoutImages = (env: Env) => (env.DISABLE_IMAGE_CUTOUT === '1' ? undefined : env.IMAGES)

async function storeImage(env: Env, foodId: string, imageId: string, bytes: ArrayBuffer, type: string): Promise<string> {
  const cut = await cutoutBackground(cutoutImages(env), bytes)
  const [body, contentType] = cut ? [cut, 'image/png'] : [bytes, type]
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/jpeg' ? 'jpg' : 'webp'
  const key = `foods/${foodId}/${imageId}.${ext}`
  await env.MEDIA.put(key, body, { httpMetadata: { contentType } })
  return key
}

/** 외부 사진 주소를 받아 배경을 지운 PNG로 R2에 저장. 받지 못하거나 배경을 못 지우면 null (주소 그대로 쓴다) */
async function storeExternalCutout(env: Env, foodId: string, imageId: string, url: string): Promise<string | null> {
  const images = cutoutImages(env)
  if (!images) return null
  const bytes = await fetchImageBytes(url)
  if (!bytes) return null
  const cut = await cutoutBackground(images, bytes)
  if (!cut) return null
  const key = `foods/${foodId}/${imageId}.png`
  await env.MEDIA.put(key, cut, { httpMetadata: { contentType: 'image/png' } })
  return key
}

/** 외부 사진 하나를 저장할 행. 배경을 지웠으면 R2, 아니면 외부 주소 */
async function externalImageRow(env: Env, foodId: string, url: string) {
  const id = crypto.randomUUID()
  const key = await storeExternalCutout(env, foodId, id, url)
  return key ? { id, storage: 'r2' as const, location: key } : { id, storage: 'external' as const, location: url }
}

export const imageSrc = (img: { storage: 'external' | 'r2'; location: string }) =>
  img.storage === 'r2' ? `/api/images/${img.location}` : img.location

export const round1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10)

/** 쓰는(숨기지 않은) 맛 항목. kind를 주면 그 음식 종류에서 평가하는 항목만 */
export async function activeAttributes(db: Db, kind?: FoodKind): Promise<TasteAttribute[]> {
  const rows = await db
    .select({ id: tasteAttribute.id, name: tasteAttribute.name, emoji: tasteAttribute.emoji, guide: tasteAttribute.guide, kinds: tasteAttribute.kinds })
    .from(tasteAttribute)
    .where(eq(tasteAttribute.active, true))
    .orderBy(asc(tasteAttribute.position))
  const attrs = rows.map((a) => ({ ...a, kinds: a.kinds?.length ? a.kinds : null }))
  return kind ? attrs.filter((a) => attributeAppliesTo(a, kind)) : attrs
}

async function loadFood(db: Db, id: string) {
  return db.query.food.findFirst({ where: eq(food.id, id) })
}

const canEdit = (u: SessionUser, f: { createdBy: string | null }) => isAdmin(u) || f.createdBy === u.id
const canEditPurchase = (u: SessionUser, f: { createdBy: string | null }, p: { createdBy: string | null }) => canEdit(u, f) || p.createdBy === u.id

async function imageCount(db: Db, foodId: string) {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(foodImage).where(eq(foodImage.foodId, foodId))
  return row?.n ?? 0
}

async function nextPosition(db: Db, foodId: string) {
  const [row] = await db.select({ p: sql<number | null>`max(${foodImage.position})` }).from(foodImage).where(eq(foodImage.foodId, foodId))
  return (row?.p ?? -1) + 1
}

/** 이미지 순서를 0,1,2…로 다시 매긴다 */
async function renumber(db: Db, foodId: string, orderedIds: string[]) {
  if (!orderedIds.length) return
  const updates = orderedIds.map((id, i) => db.update(foodImage).set({ position: i }).where(and(eq(foodImage.id, id), eq(foodImage.foodId, foodId))))
  await db.batch(updates as unknown as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
}

export const foods = new Hono<AppEnv>()

foods.get('/attributes', async (c) => c.json(await activeAttributes(getDb(c.env.DB))))

// 우리 집 기준 음식: 항목별로 그룹 평균 강도가 1·3·5에 가까운 음식 (평가할 때 기준 설명 옆에 보여 줌)
foods.get('/attributes/anchors', async (c) => {
  const db = getDb(c.env.DB)
  const rows = await db
    .select({ foodId: ratingScore.foodId, name: food.name, attributeId: ratingScore.attributeId, avg: sql<number>`avg(${ratingScore.value})`, count: sql<number>`count(*)` })
    .from(ratingScore)
    .innerJoin(food, eq(ratingScore.foodId, food.id))
    .groupBy(ratingScore.foodId, ratingScore.attributeId)
  return c.json(pickAnchors(rows))
})

/** 음식별 태그 (D1 바인딩 변수 한도 때문에 나눠서 조회) */
export async function tagsByFood(db: Db, foodIds: string[]): Promise<Map<string, Tag[]>> {
  const out = new Map<string, Tag[]>()
  for (let i = 0; i < foodIds.length; i += 90) {
    const chunk = foodIds.slice(i, i + 90)
    const rows = await db
      .select({ foodId: foodTag.foodId, id: tag.id, name: tag.name, color: tag.color })
      .from(foodTag)
      .innerJoin(tag, eq(foodTag.tagId, tag.id))
      .where(inArray(foodTag.foodId, chunk))
      .orderBy(asc(tag.name))
    for (const { foodId, ...t } of rows) {
      const list = out.get(foodId) ?? []
      list.push(t)
      out.set(foodId, list)
    }
  }
  return out
}

/** 음식 목록 공통 조회. 상관 서브쿼리는 별칭으로 테이블을 명시한다 (food_image.id 등과 헷갈리지 않게) */
export async function listFoods(db: Db, meId: string, opts: { where?: SQL; sort?: 'recent' | 'top'; limit?: number }): Promise<FoodSummary[]> {
  const avgOverall = sql<number | null>`(select avg(r.overall) from rating r where r.food_id = "food"."id")`
  const ratingCount = sql<number>`(select count(*) from rating r where r.food_id = "food"."id")`
  const myOverall = sql<number | null>`(select r.overall from rating r where r.food_id = "food"."id" and r.user_id = ${meId})`
  const thumbStorage = sql<'external' | 'r2' | null>`(select fi.storage from food_image fi where fi.food_id = "food"."id" order by fi.position limit 1)`
  const thumbLocation = sql<string | null>`(select fi.location from food_image fi where fi.food_id = "food"."id" order by fi.position limit 1)`

  const rows = await db
    .select({
      id: food.id,
      kind: food.kind,
      name: food.name,
      brand: food.brand,
      storeName: food.storeName,
      createdAt: food.createdAt,
      avgOverall,
      ratingCount,
      myOverall,
      thumbStorage,
      thumbLocation,
    })
    .from(food)
    .where(opts.where)
    .orderBy(...(opts.sort === 'top' ? [sql`${avgOverall} is null`, desc(avgOverall), desc(ratingCount)] : []), desc(food.createdAt))
    .limit(opts.limit ?? 200)

  const tags = await tagsByFood(
    db,
    rows.map((r) => r.id),
  )
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    brand: r.brand,
    storeName: r.storeName,
    thumbnail: r.thumbStorage && r.thumbLocation ? imageSrc({ storage: r.thumbStorage, location: r.thumbLocation }) : null,
    avgOverall: round1(r.avgOverall),
    ratingCount: r.ratingCount,
    myOverall: r.myOverall,
    tags: tags.get(r.id) ?? [],
    createdAt: r.createdAt.getTime(),
  }))
}

/** 존재하는 태그 id만 남긴다 */
async function existingTagIds(db: Db, ids: string[]) {
  if (!ids.length) return []
  const rows = await db.select({ id: tag.id }).from(tag).where(inArray(tag.id, ids))
  const found = new Set(rows.map((r) => r.id))
  return ids.filter((id) => found.has(id))
}

// 목록: 검색어·종류·태그·안 먹어본 것·정렬
foods.get('/foods', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const q = c.req.query('q')?.trim().slice(0, 50)
  const kind = c.req.query('kind')
  const tagId = c.req.query('tag')
  const unrated = c.req.query('unrated') === '1'
  const sort = c.req.query('sort') === 'top' ? 'top' : 'recent'

  const filters: SQL[] = []
  if (q) {
    const pattern = `%${q.replace(/[%_]/g, (m) => '\\' + m)}%`
    filters.push(
      or(
        sql`${food.name} like ${pattern} escape '\\'`,
        sql`${food.brand} like ${pattern} escape '\\'`,
        sql`${food.storeName} like ${pattern} escape '\\'`,
        sql`${food.distributor} like ${pattern} escape '\\'`,
        sql`${food.manufacturer} like ${pattern} escape '\\'`,
      )!,
    )
  }
  if (isFoodKind(kind)) filters.push(eq(food.kind, kind))
  if (tagId) filters.push(sql`exists (select 1 from food_tag ft where ft.food_id = "food"."id" and ft.tag_id = ${tagId})`)
  if (unrated) filters.push(sql`not exists (select 1 from rating r where r.food_id = "food"."id" and r.user_id = ${me.id})`)

  return c.json(await listFoods(db, me.id, { where: filters.length ? and(...filters) : undefined, sort }))
})

// 내 평가 모아보기: 최근 평가순 / 점수 높은순 / 낮은순
foods.get('/my-ratings', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const sortParam = c.req.query('sort')
  const sort = sortParam === 'high' || sortParam === 'low' ? sortParam : 'recent'

  const [mine, scoreRows] = await Promise.all([
    db.select().from(rating).where(eq(rating.userId, me.id)),
    db.select().from(ratingScore).where(eq(ratingScore.userId, me.id)),
  ])
  if (!mine.length) return c.json([] satisfies MyRatingItem[])
  const summaries = await listFoods(db, me.id, {
    where: sql`exists (select 1 from rating r where r.food_id = "food"."id" and r.user_id = ${me.id})`,
    limit: 1000,
  })
  const byId = new Map(summaries.map((f) => [f.id, f]))
  const scores = new Map<string, Record<string, number>>()
  for (const s of scoreRows) scores.set(s.foodId, { ...scores.get(s.foodId), [s.attributeId]: s.value })

  const items: MyRatingItem[] = mine.flatMap((r) => {
    const f = byId.get(r.foodId)
    return f ? [{ food: f, overall: r.overall, scores: scores.get(r.foodId) ?? {}, memo: r.memo, updatedAt: r.updatedAt.getTime() }] : []
  })
  items.sort((a, b) =>
    sort === 'high' ? b.overall - a.overall || b.updatedAt - a.updatedAt : sort === 'low' ? a.overall - b.overall || b.updatedAt - a.updatedAt : b.updatedAt - a.updatedAt,
  )
  return c.json(items)
})

// 음식 태그 바꾸기 (그룹원 누구나)
foods.put('/foods/:id/tags', async (c) => {
  const db = getDb(c.env.DB)
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const body = await c.req.json<{ tagIds?: unknown }>().catch(() => ({}) as { tagIds?: unknown })
  const ids = validateTagIds(body.tagIds)
  if (!ids) return fail(c, 400, 'invalid_tags', `태그는 ${MAX_TAGS_PER_FOOD}개까지 붙일 수 있어요.`)
  const valid = await existingTagIds(db, ids)
  await db.batch([db.delete(foodTag).where(eq(foodTag.foodId, f.id)), ...valid.map((tagId) => db.insert(foodTag).values({ foodId: f.id, tagId }))])
  const tags = await tagsByFood(db, [f.id])
  return c.json(tags.get(f.id) ?? [])
})

foods.post('/foods', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const parsed = validateFoodInput(await c.req.json().catch(() => null))
  if (!parsed.ok) return fail(c, 400, 'invalid_food', parsed.message)
  const v = parsed.value
  const id = crypto.randomUUID()
  const now = new Date()
  // 외부 사진은 배경을 지워 R2에 저장해 둔다 (여러 장을 한꺼번에)
  const images = await Promise.all((v.externalImages ?? []).slice(0, MAX_IMAGES).map((url) => externalImageRow(c.env, id, url)))
  const tagIds = await existingTagIds(db, v.tagIds ?? [])
  await db.batch([
    db.insert(food).values({
      id,
      kind: v.kind!,
      name: v.name!,
      brand: v.kind === 'delivery' ? null : (v.brand ?? null),
      distributor: v.kind === 'delivery' ? null : (v.distributor ?? null),
      manufacturer: v.kind === 'delivery' ? null : (v.manufacturer ?? null),
      storeName: v.storeName ?? null,
      price: v.price ?? null,
      sourceUrl: v.sourceUrl ?? null,
      source: v.source ?? 'manual',
      createdBy: me.id,
      createdAt: now,
      updatedAt: now,
    }),
    ...images.map((img, i) => db.insert(foodImage).values({ ...img, foodId: id, position: i, createdBy: me.id, createdAt: now })),
    ...tagIds.map((tagId) => db.insert(foodTag).values({ foodId: id, tagId })),
  ])
  return c.json({ id }, 201)
})

foods.get('/foods/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')

  const [images, attrs, ratingRows, scoreRows, creator, tagMap, purchaseRows] = await Promise.all([
    db.select().from(foodImage).where(eq(foodImage.foodId, f.id)).orderBy(asc(foodImage.position)),
    activeAttributes(db, f.kind),
    db
      .select({ r: rating, nickname: user.nickname, name: user.name, image: user.image })
      .from(rating)
      .innerJoin(user, eq(rating.userId, user.id))
      .where(eq(rating.foodId, f.id))
      .orderBy(desc(rating.updatedAt)),
    db.select().from(ratingScore).where(eq(ratingScore.foodId, f.id)),
    f.createdBy ? db.query.user.findFirst({ where: eq(user.id, f.createdBy), columns: { id: true, nickname: true, name: true } }) : null,
    tagsByFood(db, [f.id]),
    db
      .select({ p: foodPurchase, nickname: user.nickname, name: user.name })
      .from(foodPurchase)
      .leftJoin(user, eq(foodPurchase.createdBy, user.id))
      .where(eq(foodPurchase.foodId, f.id))
      .orderBy(desc(foodPurchase.purchasedOn), desc(foodPurchase.createdAt)),
  ])
  const purchases: PurchaseView[] = purchaseRows.map(({ p, nickname, name }) => ({
    id: p.id,
    purchasedOn: p.purchasedOn,
    place: p.place,
    volume: p.volume,
    quantity: p.quantity,
    price: p.price,
    note: p.note,
    createdBy: p.createdBy && name != null ? { id: p.createdBy, nickname: nickname || name } : null,
    canEdit: canEditPurchase(me, f, p),
  }))

  const scoresByUser = new Map<string, Record<string, number>>()
  for (const s of scoreRows) {
    const m = scoresByUser.get(s.userId) ?? {}
    m[s.attributeId] = s.value
    scoresByUser.set(s.userId, m)
  }
  const ratings: RatingView[] = ratingRows.map(({ r, nickname, name, image }) => ({
    userId: r.userId,
    nickname: nickname || name,
    image,
    overall: r.overall,
    scores: scoresByUser.get(r.userId) ?? {},
    memo: r.memo,
    updatedAt: r.updatedAt.getTime(),
  }))

  // 평균은 그 항목을 매긴 사람만으로 계산한다 (안 매긴 항목은 0점이 아니라 제외)
  const attributeStats: AttributeStat[] = attrs.map((a) => {
    const values = scoreRows.filter((s) => s.attributeId === a.id).map((s) => s.value)
    return { attributeId: a.id, avg: values.length ? round1(values.reduce((x, y) => x + y, 0) / values.length) : null, count: values.length }
  })
  const avgOverall = ratings.length ? round1(ratings.reduce((x, r) => x + r.overall, 0) / ratings.length) : null

  const detail: FoodDetail = {
    id: f.id,
    kind: f.kind,
    name: f.name,
    brand: f.brand,
    distributor: f.distributor,
    manufacturer: f.manufacturer,
    storeName: f.storeName,
    price: f.price,
    sourceUrl: f.sourceUrl,
    source: f.source,
    purchases,
    createdBy: creator ? { id: creator.id, nickname: displayName(creator) } : null,
    createdAt: f.createdAt.getTime(),
    updatedAt: f.updatedAt.getTime(),
    images: images.map<FoodImage>((i) => ({ id: i.id, src: imageSrc(i), storage: i.storage })),
    tags: tagMap.get(f.id) ?? [],
    avgOverall,
    ratingCount: ratings.length,
    attributeStats,
    ratings,
    myRating: ratings.find((r) => r.userId === me.id) ?? null,
    canEdit: canEdit(me, f),
  }
  return c.json({ food: detail, attributes: attrs })
})

foods.patch('/foods/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  if (!canEdit(me, f)) return fail(c, 403, 'forbidden', '등록한 사람이나 관리자만 고칠 수 있어요.')
  const parsed = validateFoodInput(await c.req.json().catch(() => null), true)
  if (!parsed.ok) return fail(c, 400, 'invalid_food', parsed.message)
  const { externalImages: _ignored, tagIds: _tags, ...v } = parsed.value
  const kind = v.kind ?? f.kind
  const storeName = v.storeName !== undefined ? v.storeName : f.storeName
  if (kind === 'delivery' && !storeName) return fail(c, 400, 'invalid_food', '배달/외식은 가게 이름을 입력해 주세요.')
  await db
    .update(food)
    .set({ ...v, ...(kind === 'delivery' ? { brand: null, distributor: null, manufacturer: null } : {}), updatedAt: new Date() })
    .where(eq(food.id, f.id))
  return c.json({ id: f.id })
})

foods.delete('/foods/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  if (!canEdit(me, f)) return fail(c, 403, 'forbidden', '등록한 사람이나 관리자만 지울 수 있어요.')
  const uploaded = await db
    .select({ location: foodImage.location })
    .from(foodImage)
    .where(and(eq(foodImage.foodId, f.id), eq(foodImage.storage, 'r2')))
  await db.delete(food).where(eq(food.id, f.id))
  if (uploaded.length) await c.env.MEDIA.delete(uploaded.map((u) => u.location))
  return c.body(null, 204)
})

// ── 평가 (내 평가만 쓰고 지울 수 있음) ──
foods.put('/foods/:id/rating', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const attrs = await activeAttributes(db, f.kind)
  const parsed = validateRatingInput(
    await c.req.json().catch(() => null),
    attrs.map((a) => a.id),
  )
  if (!parsed.ok) return fail(c, 400, 'invalid_rating', parsed.message)
  const { overall, scores, memo } = parsed.value
  const now = new Date()
  const given = Object.entries(scores).filter((e): e is [string, number] => e[1] !== null)
  await db.batch([
    db
      .insert(rating)
      .values({ foodId: f.id, userId: me.id, overall, memo: memo ?? null, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: [rating.foodId, rating.userId], set: { overall, memo: memo ?? null, updatedAt: now } }),
    // 덮어쓰기: 지금 평가하는 항목의 기존 점수를 지우고 이번에 매긴 것만 저장.
    // 숨긴 항목·다른 종류용 항목의 점수는 남겨 둔다 (다시 켜거나 종류를 되돌리면 그대로 보이게)
    ...(attrs.length
      ? [
          db.delete(ratingScore).where(
            and(
              eq(ratingScore.foodId, f.id),
              eq(ratingScore.userId, me.id),
              inArray(
                ratingScore.attributeId,
                attrs.map((a) => a.id),
              ),
            ),
          ),
        ]
      : []),
    ...given.map(([attributeId, value]) => db.insert(ratingScore).values({ foodId: f.id, userId: me.id, attributeId, value })),
  ])
  return c.json({ ok: true })
})

// 일부만 수정 (묶음 비교 표에서 칸 하나씩). 메모와 안 보낸 항목은 그대로 둔다
foods.patch('/foods/:id/rating', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const attrs = await activeAttributes(db, f.kind)
  const parsed = validateRatingPatch(
    await c.req.json().catch(() => null),
    attrs.map((a) => a.id),
  )
  if (!parsed.ok) return fail(c, 400, 'invalid_rating', parsed.message)
  const { overall, scores } = parsed.value
  const existing = await db.query.rating.findFirst({ where: and(eq(rating.foodId, f.id), eq(rating.userId, me.id)) })
  if (!existing && overall === undefined) return fail(c, 400, 'overall_required', '종합 점수(별)를 먼저 매겨 주세요.')
  const now = new Date()
  const ops: BatchItem<'sqlite'>[] = [
    existing
      ? db
          .update(rating)
          .set({ ...(overall !== undefined ? { overall } : {}), updatedAt: now })
          .where(and(eq(rating.foodId, f.id), eq(rating.userId, me.id)))
      : db.insert(rating).values({ foodId: f.id, userId: me.id, overall: overall!, memo: null, createdAt: now, updatedAt: now }),
  ]
  for (const [attributeId, value] of Object.entries(scores)) {
    const key = and(eq(ratingScore.foodId, f.id), eq(ratingScore.userId, me.id), eq(ratingScore.attributeId, attributeId))
    ops.push(
      value === null
        ? db.delete(ratingScore).where(key)
        : db
            .insert(ratingScore)
            .values({ foodId: f.id, userId: me.id, attributeId, value })
            .onConflictDoUpdate({ target: [ratingScore.foodId, ratingScore.userId, ratingScore.attributeId], set: { value } }),
    )
  }
  await db.batch(ops as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  return c.json({ ok: true })
})

foods.delete('/foods/:id/rating', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  await db.batch([
    db.delete(ratingScore).where(and(eq(ratingScore.foodId, c.req.param('id')), eq(ratingScore.userId, me.id))),
    db.delete(rating).where(and(eq(rating.foodId, c.req.param('id')), eq(rating.userId, me.id))),
  ])
  return c.body(null, 204)
})

// 내가 최근에 적은 구입처 (글로 적은 것만, 링크는 상품마다 달라서 뺀다). 구입 내역 입력 칸의 빠른 선택용
foods.get('/purchase-places', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const last = sql<number>`max(${foodPurchase.createdAt})`
  const rows = await db
    .select({ place: foodPurchase.place })
    .from(foodPurchase)
    .where(and(eq(foodPurchase.createdBy, me.id), sql`${foodPurchase.place} is not null`, sql`${foodPurchase.place} not like 'http%'`))
    .groupBy(foodPurchase.place)
    .orderBy(desc(last))
    .limit(8)
  return c.json(rows.map((r) => r.place as string))
})

// ── 구입 내역 (그룹원 누구나 추가, 고치기·지우기는 적은 사람·음식 등록자·관리자) ──
foods.post('/foods/:id/purchases', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const parsed = validatePurchaseInput(await c.req.json().catch(() => null))
  if (!parsed.ok) return fail(c, 400, 'invalid_purchase', parsed.message)
  const id = crypto.randomUUID()
  const now = new Date()
  await db.insert(foodPurchase).values({ id, foodId: f.id, ...parsed.value, createdBy: me.id, createdAt: now, updatedAt: now })
  return c.json({ id }, 201)
})

async function loadPurchase(db: Db, foodId: string, purchaseId: string) {
  return db.query.foodPurchase.findFirst({ where: and(eq(foodPurchase.id, purchaseId), eq(foodPurchase.foodId, foodId)) })
}

foods.put('/foods/:id/purchases/:purchaseId', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const p = await loadPurchase(db, f.id, c.req.param('purchaseId'))
  if (!p) return fail(c, 404, 'purchase_not_found', '구입 내역을 찾을 수 없어요.')
  if (!canEditPurchase(me, f, p)) return fail(c, 403, 'forbidden', '적은 사람이나 관리자만 고칠 수 있어요.')
  const parsed = validatePurchaseInput(await c.req.json().catch(() => null))
  if (!parsed.ok) return fail(c, 400, 'invalid_purchase', parsed.message)
  await db
    .update(foodPurchase)
    .set({ ...parsed.value, updatedAt: new Date() })
    .where(eq(foodPurchase.id, p.id))
  return c.json({ id: p.id })
})

foods.delete('/foods/:id/purchases/:purchaseId', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const p = await loadPurchase(db, f.id, c.req.param('purchaseId'))
  if (!p) return fail(c, 404, 'purchase_not_found', '구입 내역을 찾을 수 없어요.')
  if (!canEditPurchase(me, f, p)) return fail(c, 403, 'forbidden', '적은 사람이나 관리자만 지울 수 있어요.')
  await db.delete(foodPurchase).where(eq(foodPurchase.id, p.id))
  return c.body(null, 204)
})

// ── 사진 (그룹원 누구나 추가, 지우기·순서 변경은 등록자·관리자·사진 올린 사람) ──
foods.post('/foods/:id/images', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  if ((await imageCount(db, f.id)) >= MAX_IMAGES) return fail(c, 409, 'too_many_images', `사진은 음식당 ${MAX_IMAGES}장까지예요.`)

  const type = (c.req.header('content-type') ?? '').split(';')[0].trim()
  const now = new Date()
  const id = crypto.randomUUID()

  if (type === 'application/json') {
    // 쇼핑몰 이미지 주소 추가
    const body = await c.req.json<{ url?: unknown }>().catch(() => ({}) as { url?: unknown })
    const url = typeof body.url === 'string' ? body.url : ''
    if (!/^https?:\/\//.test(url) || url.length > 2000) return fail(c, 400, 'invalid_image_url', '사진 주소가 올바르지 않아요.')
    const img = await externalImageRow(c.env, f.id, url)
    await db.insert(foodImage).values({ ...img, foodId: f.id, position: await nextPosition(db, f.id), createdBy: me.id, createdAt: now })
    return c.json({ id: img.id, src: imageSrc(img), storage: img.storage } satisfies FoodImage, 201)
  }

  if (!(UPLOAD_TYPES as readonly string[]).includes(type)) return fail(c, 415, 'unsupported_image', 'JPG·PNG·WebP 사진만 올릴 수 있어요.')
  const declared = Number(c.req.header('content-length') ?? 0)
  if (declared > UPLOAD_MAX_BYTES) return fail(c, 413, 'image_too_large', '사진이 너무 커요. 3MB 이하로 올려 주세요.')
  const body = await c.req.arrayBuffer()
  if (body.byteLength === 0) return fail(c, 400, 'empty_image', '사진 파일이 비어 있어요.')
  if (body.byteLength > UPLOAD_MAX_BYTES) return fail(c, 413, 'image_too_large', '사진이 너무 커요. 3MB 이하로 올려 주세요.')
  const key = await storeImage(c.env, f.id, id, body, type)
  await db.insert(foodImage).values({ id, foodId: f.id, storage: 'r2', location: key, position: await nextPosition(db, f.id), createdBy: me.id, createdAt: now })
  return c.json({ id, src: imageSrc({ storage: 'r2', location: key }), storage: 'r2' } satisfies FoodImage, 201)
})

foods.delete('/foods/:id/images/:imageId', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const img = await db.query.foodImage.findFirst({ where: and(eq(foodImage.id, c.req.param('imageId')), eq(foodImage.foodId, f.id)) })
  if (!img) return fail(c, 404, 'image_not_found', '사진을 찾을 수 없어요.')
  if (!canEdit(me, f) && img.createdBy !== me.id) return fail(c, 403, 'forbidden', '사진을 올린 사람이나 관리자만 지울 수 있어요.')
  await db.delete(foodImage).where(eq(foodImage.id, img.id))
  if (img.storage === 'r2') await c.env.MEDIA.delete(img.location)
  const rest = await db.select({ id: foodImage.id }).from(foodImage).where(eq(foodImage.foodId, f.id)).orderBy(asc(foodImage.position))
  await renumber(
    db,
    f.id,
    rest.map((r) => r.id),
  )
  return c.body(null, 204)
})

/** 대표 사진으로 지정 (맨 앞으로) */
foods.post('/foods/:id/images/:imageId/primary', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const f = await loadFood(db, c.req.param('id'))
  if (!f) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  if (!canEdit(me, f)) return fail(c, 403, 'forbidden', '등록한 사람이나 관리자만 바꿀 수 있어요.')
  const imageId = c.req.param('imageId')
  const all = await db.select({ id: foodImage.id }).from(foodImage).where(eq(foodImage.foodId, f.id)).orderBy(asc(foodImage.position))
  if (!all.some((i) => i.id === imageId)) return fail(c, 404, 'image_not_found', '사진을 찾을 수 없어요.')
  await renumber(db, f.id, [imageId, ...all.map((i) => i.id).filter((id) => id !== imageId)])
  return c.json({ ok: true })
})

/** 같은 이름의 음식이 있는지 (등록 전 중복 안내용) */
foods.get('/foods-similar', async (c) => {
  const q = c.req.query('q')?.trim()
  if (!q || q.length < 2) return c.json([])
  const db = getDb(c.env.DB)
  const words = q.split(/\s+/).filter((w) => w.length >= 2).slice(0, 4)
  if (!words.length) return c.json([])
  const rows = await db
    .select({ id: food.id, name: food.name, brand: food.brand, storeName: food.storeName, kind: food.kind })
    .from(food)
    .where(and(...words.map((w) => like(food.name, `%${w.replace(/[%_]/g, '')}%`))))
    .limit(5)
  return c.json(rows)
})
