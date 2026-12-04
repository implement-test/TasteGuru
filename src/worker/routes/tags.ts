import { asc, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { TAG_COLORS, validateTagInput, type TagColor, type TagItem } from '../../shared/food'
import { fail, isAdmin, type AppEnv, type SessionUser } from '../app'
import { getDb, schema, type Db } from '../db'

const { tag } = schema

// 기본 태그(만든 사람 없음)는 관리자만 바꿀 수 있다
const canEditTag = (u: SessionUser, t: { createdBy: string | null }) => isAdmin(u) || (t.createdBy != null && t.createdBy === u.id)

/** 같은 이름(대소문자 무시)의 태그 */
const findByName = (db: Db, name: string) => db.query.tag.findFirst({ where: sql`lower(${tag.name}) = lower(${name})` })

export const tags = new Hono<AppEnv>()

tags.get('/tags', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const foodCount = sql<number>`(select count(*) from food_tag ft where ft.tag_id = "tag"."id")`
  const rows = await db
    .select({ id: tag.id, name: tag.name, color: tag.color, createdBy: tag.createdBy, foodCount })
    .from(tag)
    .orderBy(asc(tag.name))
  return c.json(rows.map<TagItem>(({ createdBy, ...t }) => ({ ...t, canEdit: canEditTag(me, { createdBy }) })))
})

// 만들기는 누구나. 같은 이름이 있으면 그 태그를 돌려준다 (고르기 화면에서 바로 쓰도록)
tags.post('/tags', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const parsed = validateTagInput(await c.req.json().catch(() => null))
  if (!parsed.ok) return fail(c, 400, 'invalid_tag', parsed.message)
  const name = parsed.value.name!
  const existing = await findByName(db, name)
  if (existing) return c.json({ id: existing.id, name: existing.name, color: existing.color, foodCount: 0, canEdit: canEditTag(me, existing), existed: true }, 200)
  // 색을 안 고르면 태그 수에 따라 돌아가며 정한다
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(tag)
  const color: TagColor = parsed.value.color ?? TAG_COLORS[n % (TAG_COLORS.length - 1)]
  const id = crypto.randomUUID()
  await db.insert(tag).values({ id, name, color, createdBy: me.id, createdAt: new Date() })
  return c.json({ id, name, color, foodCount: 0, canEdit: true } satisfies TagItem, 201)
})

tags.patch('/tags/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const t = await db.query.tag.findFirst({ where: eq(tag.id, c.req.param('id')) })
  if (!t) return fail(c, 404, 'tag_not_found', '태그를 찾을 수 없어요.')
  if (!canEditTag(me, t)) return fail(c, 403, 'forbidden', '태그를 만든 사람이나 관리자만 바꿀 수 있어요.')
  const parsed = validateTagInput(await c.req.json().catch(() => null), true)
  if (!parsed.ok) return fail(c, 400, 'invalid_tag', parsed.message)
  const { name, color } = parsed.value
  if (name) {
    const dup = await findByName(db, name)
    if (dup && dup.id !== t.id) return fail(c, 409, 'tag_exists', `‘${dup.name}’ 태그가 이미 있어요.`)
  }
  await db
    .update(tag)
    .set({ ...(name ? { name } : {}), ...(color ? { color } : {}) })
    .where(eq(tag.id, t.id))
  return c.json({ id: t.id, name: name ?? t.name, color: color ?? t.color })
})

tags.delete('/tags/:id', async (c) => {
  const db = getDb(c.env.DB)
  const me = c.get('user')
  const t = await db.query.tag.findFirst({ where: eq(tag.id, c.req.param('id')) })
  if (!t) return fail(c, 404, 'tag_not_found', '태그를 찾을 수 없어요.')
  if (!canEditTag(me, t)) return fail(c, 403, 'forbidden', '태그를 만든 사람이나 관리자만 지울 수 있어요.')
  await db.delete(tag).where(eq(tag.id, t.id))
  return c.body(null, 204)
})
