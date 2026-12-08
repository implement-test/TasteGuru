import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { Hono } from 'hono'
import {
  MAX_COMPARISON_ITEMS,
  validateComparisonInput,
  type ComparisonDetail,
  type ComparisonFood,
  type ComparisonSummary,
} from '../../shared/comparison'
import type { AttributeStat } from '../../shared/food'
import { displayName, fail, isAdmin, type AppEnv, type SessionUser } from '../app'
import { getDb, schema, type Db } from '../db'
import { activeAttributes, imageSrc, listFoods, round1 } from './foods'

const { comparison, comparisonItem, food, rating, ratingScore, user } = schema

const canEdit = (u: SessionUser, c: { createdBy: string | null }) => isAdmin(u) || (c.createdBy != null && c.createdBy === u.id)

const loadComparison = (db: Db, id: string) => db.query.comparison.findFirst({ where: eq(comparison.id, id) })

/** 존재하는 음식 id만 순서 그대로 남긴다 */
async function existingFoodIds(db: Db, ids: string[]) {
  if (!ids.length) return []
  const rows = await db.select({ id: food.id }).from(food).where(inArray(food.id, ids))
  const found = new Set(rows.map((r) => r.id))
  return ids.filter((id) => found.has(id))
}

const touch = (db: Db, id: string) => db.update(comparison).set({ updatedAt: new Date() }).where(eq(comparison.id, id))

async function itemIds(db: Db, comparisonId: string) {
  const rows = await db
    .select({ foodId: comparisonItem.foodId })
    .from(comparisonItem)
    .where(eq(comparisonItem.comparisonId, comparisonId))
    .orderBy(asc(comparisonItem.position))
  return rows.map((r) => r.foodId)
}

export const comparisons = new Hono<AppEnv>()

comparisons.get('/comparisons', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const rows = await db
    .select({ c: comparison, nickname: user.nickname, name: user.name })
    .from(comparison)
    .leftJoin(user, eq(comparison.createdBy, user.id))
    .orderBy(desc(comparison.updatedAt))
    .limit(200)
  if (!rows.length) return c.json([] satisfies ComparisonSummary[])

  // 묶음별 음식 수와 앞쪽 4개 대표 사진
  const items = await db
    .select({
      comparisonId: comparisonItem.comparisonId,
      position: comparisonItem.position,
      storage: sql<'external' | 'r2' | null>`(select fi.storage from food_image fi where fi.food_id = "comparison_item"."food_id" order by fi.position limit 1)`,
      location: sql<string | null>`(select fi.location from food_image fi where fi.food_id = "comparison_item"."food_id" order by fi.position limit 1)`,
    })
    .from(comparisonItem)
    .orderBy(asc(comparisonItem.comparisonId), asc(comparisonItem.position))
  const byComparison = new Map<string, (string | null)[]>()
  for (const it of items) {
    const list = byComparison.get(it.comparisonId) ?? []
    list.push(it.storage && it.location ? imageSrc({ storage: it.storage, location: it.location }) : null)
    byComparison.set(it.comparisonId, list)
  }

  return c.json(
    rows.map<ComparisonSummary>(({ c: row, nickname, name }) => {
      const thumbs = byComparison.get(row.id) ?? []
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        itemCount: thumbs.length,
        thumbnails: thumbs.slice(0, 4),
        createdBy: row.createdBy && name ? { id: row.createdBy, nickname: displayName({ nickname, name }) } : null,
        updatedAt: row.updatedAt.getTime(),
        canEdit: canEdit(me, row),
      }
    }),
  )
})

comparisons.post('/comparisons', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const parsed = validateComparisonInput(await c.req.json().catch(() => null))
  if (!parsed.ok) return fail(c, 400, 'invalid_comparison', parsed.message)
  const v = parsed.value
  const id = crypto.randomUUID()
  const now = new Date()
  const ids = await existingFoodIds(db, v.foodIds ?? [])
  await db.batch([
    db.insert(comparison).values({ id, title: v.title!, description: v.description ?? null, createdBy: me.id, createdAt: now, updatedAt: now }),
    ...ids.map((foodId, i) => db.insert(comparisonItem).values({ comparisonId: id, foodId, position: i })),
  ])
  return c.json({ id }, 201)
})

comparisons.get('/comparisons/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const row = await loadComparison(db, c.req.param('id'))
  if (!row) return fail(c, 404, 'comparison_not_found', '묶음을 찾을 수 없어요.')

  const ids = await itemIds(db, row.id)
  const [summaries, attrs, scoreAvg, myRatings, myScores, creator] = await Promise.all([
    ids.length ? listFoods(db, me.id, { where: inArray(food.id, ids), limit: MAX_COMPARISON_ITEMS }) : [],
    activeAttributes(db),
    ids.length
      ? db
          .select({ foodId: ratingScore.foodId, attributeId: ratingScore.attributeId, avg: sql<number>`avg(${ratingScore.value})`, n: sql<number>`count(*)` })
          .from(ratingScore)
          .where(inArray(ratingScore.foodId, ids))
          .groupBy(ratingScore.foodId, ratingScore.attributeId)
      : [],
    ids.length ? db.select().from(rating).where(and(eq(rating.userId, me.id), inArray(rating.foodId, ids))) : [],
    ids.length ? db.select().from(ratingScore).where(and(eq(ratingScore.userId, me.id), inArray(ratingScore.foodId, ids))) : [],
    row.createdBy ? db.query.user.findFirst({ where: eq(user.id, row.createdBy), columns: { id: true, nickname: true, name: true } }) : null,
  ])

  const byId = new Map(summaries.map((s) => [s.id, s]))
  const items: ComparisonFood[] = ids.flatMap((id) => {
    const s = byId.get(id)
    if (!s) return []
    const attributeStats: AttributeStat[] = attrs.map((a) => {
      const st = scoreAvg.find((x) => x.foodId === id && x.attributeId === a.id)
      return { attributeId: a.id, avg: st ? round1(st.avg) : null, count: st?.n ?? 0 }
    })
    const mine = myRatings.find((r) => r.foodId === id)
    const scores = Object.fromEntries(myScores.filter((x) => x.foodId === id).map((x) => [x.attributeId, x.value]))
    return [{ ...s, attributeStats, myRating: mine ? { overall: mine.overall, scores, memo: mine.memo } : null }]
  })

  const detail: ComparisonDetail = {
    id: row.id,
    title: row.title,
    description: row.description,
    itemCount: items.length,
    createdBy: creator ? { id: creator.id, nickname: displayName(creator) } : null,
    updatedAt: row.updatedAt.getTime(),
    canEdit: canEdit(me, row),
    items,
  }
  return c.json({ comparison: detail, attributes: attrs })
})

// 제목·설명 변경과 삭제는 만든 사람·관리자
comparisons.patch('/comparisons/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const row = await loadComparison(db, c.req.param('id'))
  if (!row) return fail(c, 404, 'comparison_not_found', '묶음을 찾을 수 없어요.')
  if (!canEdit(me, row)) return fail(c, 403, 'forbidden', '묶음을 만든 사람이나 관리자만 바꿀 수 있어요.')
  const parsed = validateComparisonInput(await c.req.json().catch(() => null), true)
  if (!parsed.ok) return fail(c, 400, 'invalid_comparison', parsed.message)
  const { title, description } = parsed.value
  await db
    .update(comparison)
    .set({ ...(title ? { title } : {}), ...(description !== undefined ? { description } : {}), updatedAt: new Date() })
    .where(eq(comparison.id, row.id))
  return c.json({ id: row.id })
})

comparisons.delete('/comparisons/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const row = await loadComparison(db, c.req.param('id'))
  if (!row) return fail(c, 404, 'comparison_not_found', '묶음을 찾을 수 없어요.')
  if (!canEdit(me, row)) return fail(c, 403, 'forbidden', '묶음을 만든 사람이나 관리자만 지울 수 있어요.')
  await db.delete(comparison).where(eq(comparison.id, row.id))
  return c.body(null, 204)
})

// 음식 넣기·빼기는 그룹원 누구나
comparisons.post('/comparisons/:id/items', async (c) => {
  const db = getDb(c.env.DB)
  const row = await loadComparison(db, c.req.param('id'))
  if (!row) return fail(c, 404, 'comparison_not_found', '묶음을 찾을 수 없어요.')
  const body = await c.req.json<{ foodId?: unknown }>().catch(() => ({}) as { foodId?: unknown })
  const foodId = typeof body.foodId === 'string' ? body.foodId : ''
  if (!(await existingFoodIds(db, [foodId])).length) return fail(c, 404, 'food_not_found', '음식을 찾을 수 없어요.')
  const ids = await itemIds(db, row.id)
  if (ids.includes(foodId)) return c.json({ ok: true })
  if (ids.length >= MAX_COMPARISON_ITEMS) return fail(c, 409, 'too_many_items', `음식은 묶음당 ${MAX_COMPARISON_ITEMS}개까지 넣을 수 있어요.`)
  const [{ p }] = await db
    .select({ p: sql<number | null>`max(${comparisonItem.position})` })
    .from(comparisonItem)
    .where(eq(comparisonItem.comparisonId, row.id))
  await db.batch([db.insert(comparisonItem).values({ comparisonId: row.id, foodId, position: (p ?? -1) + 1 }), touch(db, row.id)])
  return c.json({ ok: true }, 201)
})

comparisons.delete('/comparisons/:id/items/:foodId', async (c) => {
  const db = getDb(c.env.DB)
  const row = await loadComparison(db, c.req.param('id'))
  if (!row) return fail(c, 404, 'comparison_not_found', '묶음을 찾을 수 없어요.')
  await db.batch([
    db.delete(comparisonItem).where(and(eq(comparisonItem.comparisonId, row.id), eq(comparisonItem.foodId, c.req.param('foodId')))),
    touch(db, row.id),
  ])
  return c.body(null, 204)
})

// 순서 바꾸기 (그룹원 누구나): 지금 들어 있는 음식 id를 원하는 순서로
comparisons.put('/comparisons/:id/items/order', async (c) => {
  const db = getDb(c.env.DB)
  const row = await loadComparison(db, c.req.param('id'))
  if (!row) return fail(c, 404, 'comparison_not_found', '묶음을 찾을 수 없어요.')
  const body = await c.req.json<{ foodIds?: unknown }>().catch(() => ({}) as { foodIds?: unknown })
  const current = await itemIds(db, row.id)
  const next = Array.isArray(body.foodIds) ? (body.foodIds as unknown[]) : []
  if (next.length !== current.length || !current.every((id) => next.includes(id))) {
    return fail(c, 400, 'invalid_order', '묶음의 음식 목록이 바뀌었어요. 새로고침해 주세요.')
  }
  const ops = (next as string[]).map((foodId, i) =>
    db
      .update(comparisonItem)
      .set({ position: i })
      .where(and(eq(comparisonItem.comparisonId, row.id), eq(comparisonItem.foodId, foodId))),
  )
  await db.batch([...ops, touch(db, row.id)] as unknown as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  return c.json({ ok: true })
})
