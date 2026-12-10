import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { BACKUP_KEEP, buildBackup, listBackups, runBackup } from '../src/worker/backup'
import { getDb } from '../src/worker/db'
import { adminSession, call, memberSession } from './helpers'

let admin: string
let member: string

beforeAll(async () => {
  admin = await adminSession()
  member = await memberSession('export-member@test.local')
})

async function food(cookie: string, body: Record<string, unknown>) {
  const res = await call('/api/foods', { method: 'POST', cookie, json: body })
  return ((await res.json()) as { id: string }).id
}

describe('내보내기', () => {
  it('내 평가 CSV: 내 평가만, 엑셀용 BOM, 쉼표·따옴표·수식 처리', async () => {
    const a = await food(member, { kind: 'product', name: '만두, "왕"', brand: 'CJ', tagIds: ['side'] })
    const b = await food(admin, { kind: 'delivery', name: '=HYPERLINK("x")', storeName: '엄마손' })
    const c = await food(admin, { kind: 'product', name: '남의 평가만' })
    await call(`/api/foods/${a}/rating`, { method: 'PUT', cookie: member, json: { overall: 4, scores: { spicy: 2 }, memo: '맵지만, 맛있음' } })
    await call(`/api/foods/${b}/rating`, { method: 'PUT', cookie: member, json: { overall: 2 } })
    await call(`/api/foods/${a}/rating`, { method: 'PUT', cookie: admin, json: { overall: 2 } })
    await call(`/api/foods/${c}/rating`, { method: 'PUT', cookie: admin, json: { overall: 5 } })

    const res = await call('/api/export/my-ratings.csv', { cookie: member })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const text = new TextDecoder().decode(bytes)
    const lines = text.trim().split('\r\n')
    expect(lines[0]).toBe('음식,종류,브랜드/가게,태그,내 종합 점수,단맛,짠맛,매운맛,신맛,쓴맛,감칠맛,느끼함,식감,조리 편의,양,포장 상태,재구매 의향,메모,그룹 평균,평가 인원,평가일')
    expect(text).not.toContain('남의 평가만')
    expect(text).toContain('"만두, ""왕""",완제품,CJ,반찬,4,,,2,,,,,,,,,,"맵지만, 맛있음",3,2,')
    expect(text).toContain(`"'=HYPERLINK(""x"")",배달/외식,엄마손,,2`)
  })

  it('전체 JSON은 관리자만, 세션·토큰 없이 앱 데이터를 담는다', async () => {
    expect((await call('/api/admin/export.json', { cookie: member })).status).toBe(403)
    const res = await call('/api/admin/export.json', { cookie: admin })
    expect(res.status).toBe(200)
    const body = (await res.json()) as Awaited<ReturnType<typeof buildBackup>>
    expect(body).toMatchObject({ app: 'TasteGuru', backupVersion: 1 })
    expect(body.data.foods.length).toBeGreaterThan(0)
    expect(body.data.attributes).toHaveLength(12)
    expect(Object.keys(body.data.users[0]).sort()).toEqual(['createdAt', 'email', 'id', 'name', 'nickname', 'role'])
    expect(JSON.stringify(body)).not.toMatch(/password|token/i)
  })
})

describe('자동 백업', () => {
  it('R2 backups/에 날짜별로 저장하고 최근 12개만 남긴다', async () => {
    for (let i = 0; i < BACKUP_KEEP + 2; i++) {
      await runBackup(env, 'test', new Date(Date.UTC(2026, 0, 1 + i * 7)))
    }
    const list = await listBackups(env)
    expect(list).toHaveLength(BACKUP_KEEP)
    expect(list[0].key).toBe('backups/tasteguru-2026-04-02.json')
    expect(list.at(-1)!.key).toBe('backups/tasteguru-2026-01-15.json')
    const saved = JSON.parse(await (await env.MEDIA.get(list[0].key))!.text())
    expect(saved.appVersion).toBe('test')
    expect(saved.data.foods.length).toBe((await getDb(env.DB).query.food.findMany()).length)
  })

  it('관리자 화면용: 목록·지금 백업·내려받기, 회원은 403', async () => {
    expect((await call('/api/admin/backups', { cookie: member })).status).toBe(403)
    const made = await call('/api/admin/backups', { method: 'POST', cookie: admin })
    expect(made.status).toBe(201)
    const { key } = (await made.json()) as { key: string }
    const list = (await (await call('/api/admin/backups', { cookie: admin })).json()) as { key: string }[]
    expect(list.map((b) => b.key)).toContain(key)
    const name = key.replace('backups/', '')
    const dl = await call(`/api/admin/backups/${name}`, { cookie: admin })
    expect(dl.status).toBe(200)
    expect(((await dl.json()) as { app: string }).app).toBe('TasteGuru')
    expect((await call('/api/admin/backups/..%2Fsecret.json', { cookie: admin })).status).toBe(404)
  })
})
