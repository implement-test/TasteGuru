// 전체 데이터 내보내기(JSON)와 주간 자동 백업(R2)
import { asc, eq, sql } from 'drizzle-orm'
import { FOOD_KIND_LABEL } from '../shared/food'
import { getDb, schema, type Db } from './db'

export const BACKUP_PREFIX = 'backups/'
export const BACKUP_KEEP = 12
export const BACKUP_VERSION = 1

/**
 * 복원용 전체 데이터. 로그인 세션·계정 토큰·초대 토큰은 빼고, 앱 데이터만 담는다.
 * 사진 파일은 R2에 그대로 있으므로 위치(키·주소)만 담는다.
 */
export async function buildBackup(db: Db, appVersion: string) {
  const [users, foods, foodImages, tags, foodTags, attributes, ratings, ratingScores, comparisons, comparisonItems, foodPurchases] = await Promise.all([
    db
      .select({ id: schema.user.id, email: schema.user.email, name: schema.user.name, nickname: schema.user.nickname, role: schema.user.role, createdAt: schema.user.createdAt })
      .from(schema.user),
    db.select().from(schema.food),
    db.select().from(schema.foodImage),
    db.select().from(schema.tag),
    db.select().from(schema.foodTag),
    db.select().from(schema.tasteAttribute),
    db.select().from(schema.rating),
    db.select().from(schema.ratingScore),
    db.select().from(schema.comparison),
    db.select().from(schema.comparisonItem),
    db.select().from(schema.foodPurchase),
  ])
  return {
    app: 'TasteGuru',
    backupVersion: BACKUP_VERSION,
    appVersion,
    exportedAt: new Date().toISOString(),
    counts: { users: users.length, foods: foods.length, ratings: ratings.length, tags: tags.length, comparisons: comparisons.length },
    data: { users, foods, foodImages, tags, foodTags, attributes, ratings, ratingScores, comparisons, comparisonItems, foodPurchases },
  }
}

/** 한국 시간 기준 날짜 (파일 이름용) */
export const kstDate = (d = new Date()) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10)

/** R2에 백업을 저장하고, 최근 BACKUP_KEEP개만 남긴다 */
export async function runBackup(env: Env, appVersion: string, now = new Date()) {
  const db = getDb(env.DB)
  const backup = await buildBackup(db, appVersion)
  const key = `${BACKUP_PREFIX}tasteguru-${kstDate(now)}.json`
  await env.MEDIA.put(key, JSON.stringify(backup), { httpMetadata: { contentType: 'application/json' }, customMetadata: { foods: String(backup.counts.foods), ratings: String(backup.counts.ratings) } })
  const list = await listBackups(env)
  const old = list.slice(BACKUP_KEEP)
  if (old.length) await env.MEDIA.delete(old.map((b) => b.key))
  return { key, counts: backup.counts }
}

export async function listBackups(env: Env) {
  const out: { key: string; size: number; uploaded: number }[] = []
  let cursor: string | undefined
  do {
    const page = await env.MEDIA.list({ prefix: BACKUP_PREFIX, cursor })
    out.push(...page.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded.getTime() })))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  // 파일 이름에 날짜가 있으므로 이름 역순 = 최신순
  return out.sort((a, b) => b.key.localeCompare(a.key))
}

// ── 내 평가 CSV (엑셀용) ──
const csvCell = (v: string | number | null | undefined) => {
  if (v == null) return ''
  let s = String(v)
  // 엑셀 수식 실행 방지
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function myRatingsCsv(db: Db, userId: string) {
  const [attrs, rows, scores, tagRows, avgRows] = await Promise.all([
    db.select().from(schema.tasteAttribute).where(eq(schema.tasteAttribute.active, true)).orderBy(asc(schema.tasteAttribute.position)),
    db
      .select({ r: schema.rating, f: schema.food })
      .from(schema.rating)
      .innerJoin(schema.food, eq(schema.rating.foodId, schema.food.id))
      .where(eq(schema.rating.userId, userId))
      .orderBy(asc(schema.food.name)),
    db.select().from(schema.ratingScore).where(eq(schema.ratingScore.userId, userId)),
    db.select({ foodId: schema.foodTag.foodId, name: schema.tag.name }).from(schema.foodTag).innerJoin(schema.tag, eq(schema.foodTag.tagId, schema.tag.id)),
    db
      .select({ foodId: schema.rating.foodId, avg: sql<number>`avg(${schema.rating.overall})`, n: sql<number>`count(*)` })
      .from(schema.rating)
      .groupBy(schema.rating.foodId),
  ])
  const avg = new Map(avgRows.map((a) => [a.foodId, a]))
  const header = ['음식', '종류', '브랜드/가게', '태그', '내 종합 점수', ...attrs.map((a) => a.name), '메모', '그룹 평균', '평가 인원', '평가일']
  const lines = [header.map(csvCell).join(',')]
  for (const { r, f } of rows) {
    const s = scores.filter((x) => x.foodId === f.id)
    const g = avg.get(f.id)
    lines.push(
      [
        f.name,
        FOOD_KIND_LABEL[f.kind],
        f.brand ?? f.storeName,
        tagRows
          .filter((t) => t.foodId === f.id)
          .map((t) => t.name)
          .join(' '),
        r.overall,
        ...attrs.map((a) => s.find((x) => x.attributeId === a.id)?.value ?? null),
        r.memo,
        g ? Math.round(g.avg * 10) / 10 : null,
        g?.n ?? 0,
        kstDate(r.updatedAt),
      ]
        .map(csvCell)
        .join(','),
    )
  }
  // 엑셀이 한글을 깨뜨리지 않도록 BOM
  return '﻿' + lines.join('\r\n') + '\r\n'
}
