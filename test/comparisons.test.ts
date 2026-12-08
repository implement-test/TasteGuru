import { beforeAll, describe, expect, it } from 'vitest'
import type { ComparisonDetail, ComparisonSummary } from '../src/shared/comparison'
import type { FoodDetail } from '../src/shared/food'
import { adminSession, call, memberSession } from './helpers'

let admin: string
let owner: string
let other: string

beforeAll(async () => {
  admin = await adminSession()
  owner = await memberSession('cmp-owner@test.local')
  other = await memberSession('cmp-other@test.local')
})

const json = async <T>(res: Response) => (await res.json()) as T
async function createFood(cookie: string, name: string) {
  const res = await call('/api/foods', { method: 'POST', cookie, json: { kind: 'product', name } })
  return (await json<{ id: string }>(res)).id
}
async function createComparison(cookie: string, body: Record<string, unknown>) {
  const res = await call('/api/comparisons', { method: 'POST', cookie, json: body })
  return { res, id: res.ok ? (await json<{ id: string }>(res)).id : '' }
}
const detail = async (cookie: string, id: string) => (await json<{ comparison: ComparisonDetail }>(await call(`/api/comparisons/${id}`, { cookie }))).comparison

describe('묶음 비교', () => {
  it('만들기: 제목 필수, 없는 음식은 빼고 순서대로 넣는다', async () => {
    const a = await createFood(owner, '고기만두 A')
    const b = await createFood(owner, '고기만두 B')
    expect((await createComparison(owner, { title: ' ' })).res.status).toBe(400)
    expect((await createComparison(owner, { title: 'x'.repeat(41) })).res.status).toBe(400)
    expect((await createComparison(owner, { title: '많음', foodIds: Array.from({ length: 11 }, (_, i) => `f${i}`) })).res.status).toBe(400)
    const { res, id } = await createComparison(owner, { title: '고기 만두 비교', description: '에어프라이어 기준', foodIds: [b, 'nope', a] })
    expect(res.status).toBe(201)
    const d = await detail(other, id)
    expect(d).toMatchObject({ title: '고기 만두 비교', description: '에어프라이어 기준', itemCount: 2, canEdit: false })
    expect(d.items.map((i) => i.id)).toEqual([b, a])
    const list = await json<ComparisonSummary[]>(await call('/api/comparisons', { cookie: other }))
    expect(list.find((x) => x.id === id)).toMatchObject({ itemCount: 2, createdBy: { nickname: 'cmp-owner' } })
  })

  it('목록의 대표 사진은 묶음에 넣은 음식의 첫 사진이다', async () => {
    const withImg = async (name: string, url?: string) => {
      const res = await call('/api/foods', { method: 'POST', cookie: owner, json: { kind: 'product', name, externalImages: url ? [url] : [] } })
      return (await json<{ id: string }>(res)).id
    }
    const a = await withImg('사진 비교 A', 'https://example.com/cmp-a.jpg')
    const n = await withImg('사진 비교 없음')
    const b = await withImg('사진 비교 B', 'https://example.com/cmp-b.jpg')
    const { id } = await createComparison(owner, { title: '사진 확인', foodIds: [b, n, a] })
    const list = await json<ComparisonSummary[]>(await call('/api/comparisons', { cookie: owner }))
    expect(list.find((x) => x.id === id)?.thumbnails).toEqual(['https://example.com/cmp-b.jpg', null, 'https://example.com/cmp-a.jpg'])
  })

  it('음식 넣기·빼기·순서는 누구나, 제목 변경·삭제는 만든 사람·관리자', async () => {
    const a = await createFood(owner, '비교 음식 A')
    const b = await createFood(owner, '비교 음식 B')
    const { id } = await createComparison(owner, { title: '권한 테스트', foodIds: [a] })
    expect((await call(`/api/comparisons/${id}/items`, { method: 'POST', cookie: other, json: { foodId: b } })).status).toBe(201)
    expect((await call(`/api/comparisons/${id}/items`, { method: 'POST', cookie: other, json: { foodId: b } })).status).toBe(200)
    expect((await call(`/api/comparisons/${id}/items`, { method: 'POST', cookie: other, json: { foodId: 'nope' } })).status).toBe(404)
    expect((await call(`/api/comparisons/${id}/items/order`, { method: 'PUT', cookie: other, json: { foodIds: [b] } })).status).toBe(400)
    expect((await call(`/api/comparisons/${id}/items/order`, { method: 'PUT', cookie: other, json: { foodIds: [b, a] } })).status).toBe(200)
    expect((await detail(owner, id)).items.map((i) => i.id)).toEqual([b, a])
    expect((await call(`/api/comparisons/${id}/items/${b}`, { method: 'DELETE', cookie: other })).status).toBe(204)
    expect((await detail(owner, id)).items.map((i) => i.id)).toEqual([a])

    expect((await call(`/api/comparisons/${id}`, { method: 'PATCH', cookie: other, json: { title: '바꿈' } })).status).toBe(403)
    expect((await call(`/api/comparisons/${id}`, { method: 'PATCH', cookie: owner, json: { title: '바꿈', description: null } })).status).toBe(200)
    expect(await detail(owner, id)).toMatchObject({ title: '바꿈', description: null })
    expect((await call(`/api/comparisons/${id}`, { method: 'DELETE', cookie: other })).status).toBe(403)
    expect((await call(`/api/comparisons/${id}`, { method: 'DELETE', cookie: admin })).status).toBe(204)
    expect((await call(`/api/comparisons/${id}`, { cookie: owner })).status).toBe(404)
    // 묶음을 지워도 음식은 남는다
    expect((await call(`/api/foods/${a}`, { cookie: owner })).status).toBe(200)
  })

  it('음식은 10개까지, 음식을 지우면 묶음에서도 빠진다', async () => {
    const ids = []
    for (let i = 0; i < 11; i++) ids.push(await createFood(owner, `한도 ${i}`))
    const { id } = await createComparison(owner, { title: '한도', foodIds: ids.slice(0, 10) })
    expect((await call(`/api/comparisons/${id}/items`, { method: 'POST', cookie: owner, json: { foodId: ids[10] } })).status).toBe(409)
    await call(`/api/foods/${ids[0]}`, { method: 'DELETE', cookie: owner })
    expect((await detail(owner, id)).itemCount).toBe(9)
  })

  it('표에서 고친 내 점수는 음식 평가에 그대로 반영되고, 평균·내 점수를 돌려준다', async () => {
    const a = await createFood(owner, '점수 반영 A')
    const { id } = await createComparison(owner, { title: '점수', foodIds: [a] })
    // 평가가 없으면 종합 점수부터
    expect((await call(`/api/foods/${a}/rating`, { method: 'PATCH', cookie: other, json: { scores: { spicy: 3 } } })).status).toBe(400)
    expect((await call(`/api/foods/${a}/rating`, { method: 'PATCH', cookie: other, json: { overall: 4 } })).status).toBe(200)
    expect((await call(`/api/foods/${a}/rating`, { method: 'PATCH', cookie: other, json: { scores: { spicy: 3, sweet: 1 } } })).status).toBe(200)
    await call(`/api/foods/${a}/rating`, { method: 'PUT', cookie: owner, json: { overall: 2, scores: { spicy: 5 }, memo: '메모 유지' } })
    expect((await call(`/api/foods/${a}/rating`, { method: 'PATCH', cookie: owner, json: { scores: { sweet: null, salty: 2 } } })).status).toBe(200)
    expect((await call(`/api/foods/${a}/rating`, { method: 'PATCH', cookie: owner, json: { scores: { pizza: 1 } } })).status).toBe(400)
    expect((await call(`/api/foods/${a}/rating`, { method: 'PATCH', cookie: owner, json: { overall: 9 } })).status).toBe(400)

    const d = await detail(owner, id)
    const item = d.items[0]
    expect(item.myRating).toEqual({ overall: 2, scores: { spicy: 5, salty: 2 }, memo: '메모 유지' })
    expect(item.avgOverall).toBe(3)
    expect(item.attributeStats.find((s) => s.attributeId === 'spicy')).toEqual({ attributeId: 'spicy', avg: 4, count: 2 })
    expect(item.attributeStats.find((s) => s.attributeId === 'sweet')).toEqual({ attributeId: 'sweet', avg: 1, count: 1 })

    const food = (await json<{ food: FoodDetail }>(await call(`/api/foods/${a}`, { cookie: other }))).food
    expect(food.myRating).toMatchObject({ overall: 4, scores: { spicy: 3, sweet: 1 } })
  })
})
