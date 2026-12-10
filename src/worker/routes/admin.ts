import { asc, desc, eq, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { Hono, type Context } from 'hono'
import { validateAttributeInput, type AttributeAdminItem } from '../../shared/food'
import { INVITE_TTL_MS, type InviteItem, type InviteStatus, type MemberItem } from '../../shared/types'
import { fail, requireAdmin, type AppEnv } from '../app'
import { findActiveInvite } from '../auth'
import { getDb, schema } from '../db'

export const admin = new Hono<AppEnv>()
admin.use(requireAdmin)

admin.get('/members', async (c) => {
  const rows = await getDb(c.env.DB).query.user.findMany({ orderBy: schema.user.createdAt })
  const members: MemberItem[] = rows.map((u) => ({
    id: u.id,
    nickname: u.nickname || u.name,
    email: u.email,
    image: u.image,
    role: u.role,
    createdAt: u.createdAt.getTime(),
  }))
  return c.json(members)
})

const inviteUrl = (c: Context<AppEnv>, token: string) => new URL(`/invite/${token}`, c.env.BETTER_AUTH_URL).toString()

admin.get('/invites', async (c) => {
  const db = getDb(c.env.DB)
  const rows = await db
    .select({ invite: schema.invite, usedByName: schema.user.nickname, usedByFallback: schema.user.name })
    .from(schema.invite)
    .leftJoin(schema.user, eq(schema.invite.usedBy, schema.user.id))
    .orderBy(desc(schema.invite.createdAt))
    .limit(50)
  const now = Date.now()
  const items: InviteItem[] = rows.map(({ invite, usedByName, usedByFallback }) => {
    const status: InviteStatus = invite.usedBy ? 'used' : invite.expiresAt.getTime() <= now ? 'expired' : 'active'
    return {
      token: invite.token,
      url: inviteUrl(c, invite.token),
      status,
      createdAt: invite.createdAt.getTime(),
      expiresAt: invite.expiresAt.getTime(),
      usedBy: invite.usedBy ? usedByName || usedByFallback || '알 수 없음' : null,
      usedAt: invite.usedAt?.getTime() ?? null,
    }
  })
  return c.json(items)
})

admin.post('/invites', async (c) => {
  const token = crypto.randomUUID().replaceAll('-', '')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS)
  await getDb(c.env.DB).insert(schema.invite).values({ token, createdBy: c.get('user').id, createdAt: now, expiresAt })
  const item: InviteItem = {
    token,
    url: inviteUrl(c, token),
    status: 'active',
    createdAt: now.getTime(),
    expiresAt: expiresAt.getTime(),
    usedBy: null,
    usedAt: null,
  }
  return c.json(item, 201)
})

admin.delete('/invites/:token', async (c) => {
  const db = getDb(c.env.DB)
  const token = c.req.param('token')
  if (!(await findActiveInvite(db, token))) return fail(c, 404, 'invite_not_found', '취소할 수 있는 초대 링크가 없어요.')
  await db.delete(schema.invite).where(eq(schema.invite.token, token))
  return c.body(null, 204)
})


// ── 맛 항목 관리 ──
// 점수가 있는 항목은 지우지 않고 숨긴다(active=false). 숨겨도 점수는 남아 다시 켜면 그대로 보인다
const { tasteAttribute, ratingScore } = schema

async function attributeItems(c: Context<AppEnv>): Promise<AttributeAdminItem[]> {
  const db = getDb(c.env.DB)
  const [rows, counts] = await Promise.all([
    db.select().from(tasteAttribute).orderBy(asc(tasteAttribute.position)),
    db.select({ id: ratingScore.attributeId, n: sql<number>`count(*)` }).from(ratingScore).groupBy(ratingScore.attributeId),
  ])
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    emoji: a.emoji,
    guide: a.guide,
    kinds: a.kinds?.length ? a.kinds : null,
    active: a.active,
    scoreCount: counts.find((x) => x.id === a.id)?.n ?? 0,
  }))
}

admin.get('/attributes', async (c) => c.json(await attributeItems(c)))

admin.post('/attributes', async (c) => {
  const db = getDb(c.env.DB)
  const parsed = validateAttributeInput(await c.req.json().catch(() => null))
  if (!parsed.ok) return fail(c, 400, 'invalid_attribute', parsed.message)
  const v = parsed.value
  const [row] = await db.select({ p: sql<number | null>`max(${tasteAttribute.position})` }).from(tasteAttribute)
  const id = crypto.randomUUID()
  await db.insert(tasteAttribute).values({ id, name: v.name!, emoji: v.emoji!, guide: v.guide ?? null, kinds: v.kinds ?? null, position: (row?.p ?? 0) + 1, active: true })
  return c.json({ id }, 201)
})

// 순서 바꾸기: 모든 항목 id를 새 순서대로 보낸다
admin.put('/attributes/order', async (c) => {
  const db = getDb(c.env.DB)
  const body = (await c.req.json().catch(() => null)) as { ids?: unknown } | null
  const ids = body?.ids
  const all = await db.select({ id: tasteAttribute.id }).from(tasteAttribute)
  if (!Array.isArray(ids) || ids.length !== all.length || new Set(ids).size !== ids.length || !all.every((a) => ids.includes(a.id))) {
    return fail(c, 400, 'invalid_order', '항목 순서가 올바르지 않아요. 새로 고친 뒤 다시 해 주세요.')
  }
  const ops = (ids as string[]).map((id, i) => db.update(tasteAttribute).set({ position: i + 1 }).where(eq(tasteAttribute.id, id)))
  await db.batch(ops as unknown as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  return c.json(await attributeItems(c))
})

admin.patch('/attributes/:id', async (c) => {
  const db = getDb(c.env.DB)
  const id = c.req.param('id')
  const found = await db.query.tasteAttribute.findFirst({ where: eq(tasteAttribute.id, id) })
  if (!found) return fail(c, 404, 'attribute_not_found', '맛 항목을 찾을 수 없어요.')
  const parsed = validateAttributeInput(await c.req.json().catch(() => null), true)
  if (!parsed.ok) return fail(c, 400, 'invalid_attribute', parsed.message)
  await db.update(tasteAttribute).set(parsed.value).where(eq(tasteAttribute.id, id))
  return c.json({ id })
})

admin.delete('/attributes/:id', async (c) => {
  const db = getDb(c.env.DB)
  const id = c.req.param('id')
  const found = await db.query.tasteAttribute.findFirst({ where: eq(tasteAttribute.id, id) })
  if (!found) return fail(c, 404, 'attribute_not_found', '맛 항목을 찾을 수 없어요.')
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(ratingScore).where(eq(ratingScore.attributeId, id))
  if (row?.n) return fail(c, 409, 'attribute_in_use', '이미 매긴 점수가 있어 지울 수 없어요. 대신 숨겨 주세요.')
  await db.delete(tasteAttribute).where(eq(tasteAttribute.id, id))
  return c.body(null, 204)
})
