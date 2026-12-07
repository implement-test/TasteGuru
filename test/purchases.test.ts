import { beforeAll, describe, expect, it } from 'vitest'
import type { FoodDetail, FoodSummary } from '../src/shared/food'
import { isIsoDate, placeLink } from '../src/shared/food'
import { adminSession, call, memberSession } from './helpers'

let admin: string
let member: string
let other: string
let foodId: string

const detail = async (cookie: string, id: string) => ((await (await call(`/api/foods/${id}`, { cookie })).json()) as { food: FoodDetail }).food

beforeAll(async () => {
  admin = await adminSession()
  member = await memberSession('buyer@test.local')
  other = await memberSession('buyer2@test.local')
  const res = await call('/api/foods', {
    method: 'POST',
    cookie: member,
    json: { kind: 'product', name: '고깃집 된장찌개', brand: '청정원', distributor: '대상(주)', manufacturer: '대상 순창공장' },
  })
  foodId = ((await res.json()) as { id: string }).id
})

describe('제품 정보', () => {
  it('유통사·제조사를 저장하고 고칠 수 있다', async () => {
    expect(await detail(member, foodId)).toMatchObject({ distributor: '대상(주)', manufacturer: '대상 순창공장', purchases: [] })
    expect((await call(`/api/foods/${foodId}`, { method: 'PATCH', cookie: member, json: { manufacturer: null } })).status).toBe(200)
    expect(await detail(member, foodId)).toMatchObject({ distributor: '대상(주)', manufacturer: null })
  })

  it('유통사로 검색된다', async () => {
    const list = (await (await call(`/api/foods?q=${encodeURIComponent('대상(주)')}`, { cookie: other })).json()) as FoodSummary[]
    expect(list.map((f) => f.id)).toContain(foodId)
  })

  it('배달 메뉴는 유통사·제조사를 비운다', async () => {
    const res = await call('/api/foods', { method: 'POST', cookie: member, json: { kind: 'delivery', name: '찌개', storeName: '식당', distributor: 'x' } })
    const { id } = (await res.json()) as { id: string }
    expect((await detail(member, id)).distributor).toBeNull()
  })
})

describe('구입 내역', () => {
  let purchaseId: string

  it('입력 검증', async () => {
    const post = (json: unknown) => call(`/api/foods/${foodId}/purchases`, { method: 'POST', cookie: other, json })
    const ok = { purchasedOn: '2026-12-01', place: '쿠팡', volume: '450g', quantity: 1, price: 3300 }
    expect((await post({ ...ok, purchasedOn: '2026-02-30' })).status).toBe(400)
    expect((await post({ ...ok, quantity: 0 })).status).toBe(400)
    expect((await post({ ...ok, price: -5 })).status).toBe(400)
    // 구입처·용량·갯수·가격은 필수
    for (const key of ['place', 'volume', 'quantity', 'price'] as const) {
      expect((await post({ ...ok, [key]: null })).status).toBe(400)
      expect((await post({ ...ok, [key]: undefined })).status).toBe(400)
    }
    expect((await post({ ...ok, place: '  ' })).status).toBe(400)
    expect((await call('/api/foods/nope/purchases', { method: 'POST', cookie: other, json: ok })).status).toBe(404)
  })

  it('그룹원 누구나 여러 건 추가, 최근 구입일 순으로 보인다', async () => {
    const a = await call(`/api/foods/${foodId}/purchases`, {
      method: 'POST',
      cookie: other,
      json: { purchasedOn: '2026-11-02', place: '쿠팡', volume: '450g', quantity: 3, price: 9900, note: '로켓프레시' },
    })
    expect(a.status).toBe(201)
    purchaseId = ((await a.json()) as { id: string }).id
    await call(`/api/foods/${foodId}/purchases`, {
      method: 'POST',
      cookie: member,
      json: { purchasedOn: '2026-12-05', place: 'https://www.coupang.com/vp/products/1', volume: '450g', quantity: 1, price: 0 },
    })
    const list = (await detail(other, foodId)).purchases
    expect(list.map((p) => p.purchasedOn)).toEqual(['2026-12-05', '2026-11-02'])
    expect(list[1]).toMatchObject({ place: '쿠팡', volume: '450g', quantity: 3, price: 9900, note: '로켓프레시', canEdit: true })
    expect(list[1].createdBy?.nickname).toBe('buyer2')
    expect(list[0]).toMatchObject({ canEdit: false, quantity: 1, price: 0, note: null })
  })

  it('내가 적은 구입처를 최근 순으로 준다 (링크는 뺀다)', async () => {
    const places = async (cookie: string) => (await (await call('/api/purchase-places', { cookie })).json()) as string[]
    expect(await places(other)).toEqual(['쿠팡'])
    // member는 링크만 적었으므로 비어 있다
    expect(await places(member)).toEqual([])
  })

  it('적은 사람·음식 등록자·관리자만 고치고 지운다', async () => {
    const extra = await memberSession('buyer3@test.local')
    const url = `/api/foods/${foodId}/purchases/${purchaseId}`
    const body = { purchasedOn: '2026-11-03', place: '이마트', volume: '900g', quantity: 2, price: 7000 }
    expect((await call(url, { method: 'PUT', cookie: extra, json: body })).status).toBe(403)
    expect((await call(url, { method: 'PUT', cookie: other, json: body })).status).toBe(200)
    expect((await detail(member, foodId)).purchases[1]).toMatchObject({ purchasedOn: '2026-11-03', place: '이마트', volume: '900g', note: null, canEdit: true })
    expect((await call(url, { method: 'DELETE', cookie: extra })).status).toBe(403)
    expect((await call(url, { method: 'DELETE', cookie: admin })).status).toBe(204)
    expect((await detail(member, foodId)).purchases).toHaveLength(1)
  })

  it('음식을 지우면 구입 내역도 지워진다', async () => {
    expect((await call(`/api/foods/${foodId}`, { method: 'DELETE', cookie: member })).status).toBe(204)
    const backup = (await (await call('/api/admin/export.json', { cookie: admin })).json()) as { data: { foodPurchases: { foodId: string }[] } }
    expect(backup.data.foodPurchases.filter((p) => p.foodId === foodId)).toHaveLength(0)
  })
})

describe('공용 도우미', () => {
  it('날짜와 구입처 링크 판별', () => {
    expect(isIsoDate('2026-12-07')).toBe(true)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(placeLink('쿠팡')).toBeNull()
    expect(placeLink('https://coupang.com/x')).toBe('https://coupang.com/x')
    expect(placeLink('javascript:alert(1)')).toBeNull()
  })
})
