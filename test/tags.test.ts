import { beforeAll, describe, expect, it } from 'vitest'
import { contrastRatio, readableInk, TAG_INK_DARK, TAG_INK_LIGHT, type FoodDetail, type FoodSummary, type MyRatingItem, type Tag, type TagItem } from '../src/shared/food'
import { adminSession, call, memberSession } from './helpers'

let admin: string
let member: string
let other: string

beforeAll(async () => {
  admin = await adminSession()
  member = await memberSession('tag-member@test.local')
  other = await memberSession('tag-other@test.local')
})

const json = async <T>(res: Response) => (await res.json()) as T
const listTags = async (cookie: string) => json<TagItem[]>(await call('/api/tags', { cookie }))
const createTag = (cookie: string, body: Record<string, unknown>) => call('/api/tags', { method: 'POST', cookie, json: body })
async function createFood(cookie: string, body: Record<string, unknown>) {
  const res = await call('/api/foods', { method: 'POST', cookie, json: body })
  expect(res.status).toBe(201)
  return (await json<{ id: string }>(res)).id
}
const foods = async (cookie: string, qs = '') => json<FoodSummary[]>(await call(`/api/foods${qs}`, { cookie }))

describe('태그', () => {
  it('기본 태그 5개가 있고, 기본 태그는 관리자만 고칠 수 있다', async () => {
    const tags = await listTags(member)
    expect(tags.map((t) => t.name).sort()).toEqual(['국/탕', '반찬', '아이스크림', '음료', '주류'].sort())
    expect(tags.every((t) => !t.canEdit)).toBe(true)
    expect((await listTags(admin)).every((t) => t.canEdit)).toBe(true)
    expect((await call('/api/tags/soup', { method: 'PATCH', cookie: member, json: { name: '국' } })).status).toBe(403)
    expect((await call('/api/tags/soup', { method: 'DELETE', cookie: member })).status).toBe(403)
  })

  it('누구나 만들 수 있고, 같은 이름(대소문자·# 무시)은 기존 태그를 돌려준다', async () => {
    const res = await createTag(member, { name: ' #만두 ' })
    expect(res.status).toBe(201)
    const made = await json<TagItem>(res)
    expect(made).toMatchObject({ name: '만두', canEdit: true })
    const again = await createTag(other, { name: '만두' })
    expect(again.status).toBe(200)
    expect((await json<TagItem>(again)).id).toBe(made.id)
    expect((await createTag(member, { name: '' })).status).toBe(400)
    expect((await createTag(member, { name: 'ㄱ'.repeat(21) })).status).toBe(400)
    expect((await createTag(member, { name: '색', color: 'red' })).status).toBe(400)
  })

  it('색은 팔레트 이름 외에 직접 고른 HEX 색도 받고, 소문자 #rrggbb로 저장한다', async () => {
    const made = await json<TagItem>(await createTag(member, { name: '커스텀색', color: '#1A2B3C' }))
    expect(made.color).toBe('#1a2b3c')
    const short = await call(`/api/tags/${made.id}`, { method: 'PATCH', cookie: member, json: { color: 'f80' } })
    expect((await json<Tag>(short)).color).toBe('#ff8800')
    expect((await listTags(member)).find((t) => t.id === made.id)?.color).toBe('#ff8800')
    for (const bad of ['#12345', '#gggggg', 'rgb(0,0,0)', 12]) {
      expect((await call(`/api/tags/${made.id}`, { method: 'PATCH', cookie: member, json: { color: bad } })).status).toBe(400)
    }
  })

  it('배경색에 따라 읽기 쉬운 글자색을 고른다', () => {
    expect(readableInk('#000000')).toBe(TAG_INK_LIGHT)
    expect(readableInk('#1a2b3c')).toBe(TAG_INK_LIGHT)
    expect(readableInk('#ffffff')).toBe(TAG_INK_DARK)
    expect(readableInk('#ffefa8')).toBe(TAG_INK_DARK)
    // 두 글자색 중 대비가 더 큰 쪽을 고르고, 어떤 배경이든 3.5:1 아래로 떨어지지 않는다
    for (const bg of ['#ff0000', '#00ff00', '#0000ff', '#808080', '#ff8a65', '#6b4eff']) {
      const ink = readableInk(bg)
      const other = ink === TAG_INK_DARK ? TAG_INK_LIGHT : TAG_INK_DARK
      expect(contrastRatio(bg, ink)).toBeGreaterThanOrEqual(contrastRatio(bg, other))
      expect(contrastRatio(bg, ink)).toBeGreaterThanOrEqual(3.5)
    }
  })

  it('이름·색 변경과 삭제는 만든 사람·관리자만, 이름 중복은 409', async () => {
    const t = await json<TagItem>(await createTag(member, { name: '간식', color: 'mint' }))
    expect((await call(`/api/tags/${t.id}`, { method: 'PATCH', cookie: other, json: { name: '과자' } })).status).toBe(403)
    expect((await call(`/api/tags/${t.id}`, { method: 'PATCH', cookie: member, json: { name: '반찬' } })).status).toBe(409)
    const ok = await call(`/api/tags/${t.id}`, { method: 'PATCH', cookie: member, json: { name: '과자', color: 'butter' } })
    expect(await json<Tag>(ok)).toEqual({ id: t.id, name: '과자', color: 'butter' })
    expect((await call(`/api/tags/${t.id}`, { method: 'DELETE', cookie: other })).status).toBe(403)
    expect((await call(`/api/tags/${t.id}`, { method: 'DELETE', cookie: admin })).status).toBe(204)
    expect((await listTags(member)).some((t2) => t2.id === t.id)).toBe(false)
  })

  it('등록할 때 태그를 붙이고, 상세·목록에 보이며, 태그로 거를 수 있다', async () => {
    const id = await createFood(member, { kind: 'product', name: '태그 테스트 아이스크림', tagIds: ['icecream', 'drink', 'nope'] })
    const d = await json<{ food: FoodDetail }>(await call(`/api/foods/${id}`, { cookie: member }))
    expect(d.food.tags.map((t) => t.id).sort()).toEqual(['drink', 'icecream'])
    const filtered = await foods(member, '?tag=icecream')
    expect(filtered.map((f) => f.id)).toEqual([id])
    expect(filtered[0].tags.map((t) => t.name)).toContain('아이스크림')
    expect((await foods(member, '?tag=soup')).some((f) => f.id === id)).toBe(false)
    expect((await call('/api/foods', { method: 'POST', cookie: member, json: { kind: 'product', name: 'x', tagIds: 'soup' } })).status).toBe(400)
  })

  it('음식 태그는 그룹원 누구나 바꿀 수 있고, 태그를 지우면 음식에서도 빠진다', async () => {
    const id = await createFood(member, { kind: 'product', name: '태그 바꾸기 테스트' })
    const t = await json<TagItem>(await createTag(other, { name: '임시태그' }))
    const res = await call(`/api/foods/${id}/tags`, { method: 'PUT', cookie: other, json: { tagIds: ['side', t.id] } })
    expect(res.status).toBe(200)
    expect((await json<Tag[]>(res)).map((x) => x.id).sort()).toEqual(['side', t.id].sort())
    expect((await listTags(member)).find((x) => x.id === 'side')?.foodCount).toBeGreaterThanOrEqual(1)
    await call(`/api/tags/${t.id}`, { method: 'DELETE', cookie: other })
    const d = await json<{ food: FoodDetail }>(await call(`/api/foods/${id}`, { cookie: member }))
    expect(d.food.tags.map((x) => x.id)).toEqual(['side'])
    expect((await call(`/api/foods/${id}/tags`, { method: 'PUT', cookie: other, json: { tagIds: Array.from({ length: 11 }, (_, i) => `t${i}`) } })).status).toBe(400)
    expect((await call('/api/foods/none/tags', { method: 'PUT', cookie: other, json: { tagIds: [] } })).status).toBe(404)
  })
})

describe('내 평가 모아보기·안 먹어본 것', () => {
  it('내가 평가한 음식만 정렬해서 보여 주고, 안 먹어본 것은 목록에서 거를 수 있다', async () => {
    const me = await memberSession('my-ratings@test.local')
    const a = await createFood(other, { kind: 'product', name: '내평가 A' })
    const b = await createFood(other, { kind: 'product', name: '내평가 B' })
    const c = await createFood(other, { kind: 'product', name: '내평가 C' })
    expect(await json<MyRatingItem[]>(await call('/api/my-ratings', { cookie: me }))).toEqual([])

    await call(`/api/foods/${a}/rating`, { method: 'PUT', cookie: me, json: { overall: 2, scores: { spicy: 4 }, memo: '맵다' } })
    await new Promise((r) => setTimeout(r, 5)) // 평가 시각이 겹치지 않게
    await call(`/api/foods/${b}/rating`, { method: 'PUT', cookie: me, json: { overall: 5 } })
    await call(`/api/foods/${c}/rating`, { method: 'PUT', cookie: other, json: { overall: 3 } })

    const recent = await json<MyRatingItem[]>(await call('/api/my-ratings', { cookie: me }))
    expect(recent.map((r) => r.food.id)).toEqual([b, a])
    expect(recent[1]).toMatchObject({ overall: 2, memo: '맵다', scores: { spicy: 4 } })
    expect(recent[1].food.myOverall).toBe(2)
    const high = await json<MyRatingItem[]>(await call('/api/my-ratings?sort=high', { cookie: me }))
    expect(high.map((r) => r.overall)).toEqual([5, 2])
    const low = await json<MyRatingItem[]>(await call('/api/my-ratings?sort=low', { cookie: me }))
    expect(low.map((r) => r.overall)).toEqual([2, 5])

    const unrated = (await foods(me, '?unrated=1&q=내평가')).map((f) => f.id)
    expect(unrated).toEqual([c])
  })
})
