import { Hono } from 'hono'
import pkg from '../../../package.json'
import { requireAdmin, fail, type AppEnv } from '../app'
import { BACKUP_PREFIX, buildBackup, kstDate, listBackups, myRatingsCsv, runBackup } from '../backup'
import { getDb } from '../db'

export const APP_VERSION = pkg.version

/** 헤더는 ASCII만 가능: 영문 이름 + 한글 이름(filename*) */
const download = (ascii: string, name = ascii) => ({
  'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  'cache-control': 'no-store',
})

export const exportsRoute = new Hono<AppEnv>()

// 내 평가 CSV (엑셀용) — 누구나 자기 것만
exportsRoute.get('/export/my-ratings.csv', async (c) => {
  const csv = await myRatingsCsv(getDb(c.env.DB), c.get('user').id)
  return c.body(csv, 200, { 'content-type': 'text/csv; charset=utf-8', ...download(`TasteGuru-my-ratings-${kstDate()}.csv`, `TasteGuru-내평가-${kstDate()}.csv`) })
})

// 관리자: 전체 JSON (복원용)과 R2 자동 백업
const admin = new Hono<AppEnv>()
admin.use(requireAdmin)

admin.get('/export.json', async (c) => {
  const backup = await buildBackup(getDb(c.env.DB), APP_VERSION)
  return c.body(JSON.stringify(backup, null, 2), 200, { 'content-type': 'application/json; charset=utf-8', ...download(`TasteGuru-all-${kstDate()}.json`, `TasteGuru-전체-${kstDate()}.json`) })
})

admin.get('/backups', async (c) => c.json(await listBackups(c.env)))

admin.post('/backups', async (c) => c.json(await runBackup(c.env, APP_VERSION), 201))

admin.get('/backups/:name', async (c) => {
  const name = c.req.param('name')
  if (!/^tasteguru-\d{4}-\d{2}-\d{2}\.json$/.test(name)) return fail(c, 404, 'backup_not_found', '백업을 찾을 수 없어요.')
  const obj = await c.env.MEDIA.get(BACKUP_PREFIX + name)
  if (!obj) return fail(c, 404, 'backup_not_found', '백업을 찾을 수 없어요.')
  return c.body(obj.body, 200, { 'content-type': 'application/json; charset=utf-8', ...download(name) })
})

exportsRoute.route('/admin', admin)
