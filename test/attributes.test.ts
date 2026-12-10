import { beforeAll, describe, expect, it } from 'vitest'
import { pickAnchors, validateAttributeInput, type AttributeAdminItem, type AttributeAnchors, type FoodDetail, type TasteAttribute } from '../src/shared/food'
import { adminSession, call, memberSession } from './helpers'

let admin: string
let member: string

beforeAll(async () => {
  admin = await adminSession()
  member = await memberSession('attr-member@test.local')
})

async function createFood(cookie: string, body: Record<string, unknown>) {
  const res = await call('/api/foods', { method: 'POST', cookie, json: body })
  return ((await res.json()) as { id: string }).id
}
const detail = async (cookie: string, id: string) =>
  (await (await call(`/api/foods/${id}`, { cookie })).json()) as { food: FoodDetail; attributes: TasteAttribute[] }
const rate = (cookie: string, id: string, json: unknown) => call(`/api/foods/${id}/rating`, { method: 'PUT', cookie, json })
const adminList = async () => (await (await call('/api/admin/attributes', { cookie: admin })).json()) as AttributeAdminItem[]

describe('맛 항목 관리', () => {
  it('관리자만 쓸 수 있다', async () => {
    expect((await call('/api/admin/attributes', { cookie: member })).status).toBe(403)
    expect((await call('/api/admin/attributes', { method: 'POST', cookie: member, json: { name: '바삭함', emoji: '🥨' } })).status).toBe(403)
  })

  it('추가·고치기·순서 바꾸기', async () => {
    expect((await call('/api/admin/attributes', { method: 'POST', cookie: admin, json: { name: ' ', emoji: '🥨' } })).status).toBe(400)
    expect((await call('/api/admin/attributes', { method: 'POST', cookie: admin, json: { name: '바삭함', emoji: '' } })).status).toBe(400)
    expect((await call('/api/admin/attributes', { method: 'POST', cookie: admin, json: { name: '바삭함', emoji: '🥨', kinds: [] } })).status).toBe(400)
    const res = await call('/api/admin/attributes', { method: 'POST', cookie: admin, json: { name: '바삭함', emoji: '🥨', guide: '1 눅눅 · 5 과자처럼', kinds: ['product', 'meal_kit', 'delivery'] } })
    expect(res.status).toBe(201)
    const { id } = (await res.json()) as { id: string }
    let list = await adminList()
    // 새 항목은 맨 뒤, 세 종류를 다 고르면 '모든 종류'(null)로 저장
    expect(list.at(-1)).toMatchObject({ id, name: '바삭함', kinds: null, active: true, scoreCount: 0 })

    expect((await call(`/api/admin/attributes/${id}`, { method: 'PATCH', cookie: admin, json: { name: '바삭함', kinds: ['meal_kit'] } })).status).toBe(200)
    expect((await adminList()).find((a) => a.id === id)?.kinds).toEqual(['meal_kit'])

    const ids = list.map((a) => a.id)
    const reordered = [id, ...ids.filter((x) => x !== id)]
    expect((await call('/api/admin/attributes/order', { method: 'PUT', cookie: admin, json: { ids: reordered.slice(1) } })).status).toBe(400)
    expect((await call('/api/admin/attributes/order', { method: 'PUT', cookie: admin, json: { ids: reordered } })).status).toBe(200)
    list = await adminList()
    expect(list[0].id).toBe(id)
    // 원래 순서로 되돌리고, 점수 없는 항목은 지울 수 있다
    await call('/api/admin/attributes/order', { method: 'PUT', cookie: admin, json: { ids } })
    expect((await call(`/api/admin/attributes/${id}`, { method: 'DELETE', cookie: admin })).status).toBe(204)
    expect((await adminList()).some((a) => a.id === id)).toBe(false)
  })

  it('숨긴 항목은 평가에서 빠지지만 점수는 남고, 다시 켜면 돌아온다. 점수가 있으면 지울 수 없다', async () => {
    const foodId = await createFood(member, { kind: 'product', name: '숨김 시험 만두' })
    expect((await rate(member, foodId, { overall: 4, scores: { bitter: 2, salty: 3 } })).status).toBe(200)

    expect((await call('/api/admin/attributes/bitter', { method: 'DELETE', cookie: admin })).status).toBe(409)
    expect((await call('/api/admin/attributes/bitter', { method: 'PATCH', cookie: admin, json: { active: false } })).status).toBe(200)

    let d = await detail(member, foodId)
    expect(d.attributes.some((a) => a.id === 'bitter')).toBe(false)
    expect(d.food.attributeStats.some((s) => s.attributeId === 'bitter')).toBe(false)
    // 숨긴 항목은 새로 매길 수 없다
    expect((await rate(member, foodId, { overall: 4, scores: { bitter: 1 } })).status).toBe(400)
    // 다시 평가해도 숨긴 항목 점수는 지워지지 않는다
    expect((await rate(member, foodId, { overall: 5, scores: { salty: 4 } })).status).toBe(200)

    expect((await call('/api/admin/attributes/bitter', { method: 'PATCH', cookie: admin, json: { active: true } })).status).toBe(200)
    d = await detail(member, foodId)
    expect(d.food.myRating?.scores).toEqual({ bitter: 2, salty: 4 })
    expect(d.food.attributeStats.find((s) => s.attributeId === 'bitter')).toMatchObject({ avg: 2, count: 1 })
  })
})

describe('종류별 항목', () => {
  it('음식 종류에 맞는 항목만 보이고 매길 수 있다', async () => {
    const kit = await createFood(member, { kind: 'meal_kit', name: '부대찌개 밀키트' })
    const deli = await createFood(member, { kind: 'delivery', name: '짜장면', storeName: '동네 중국집' })
    const kitAttrs = (await detail(member, kit)).attributes.map((a) => a.id)
    expect(kitAttrs).toContain('cook_ease')
    expect(kitAttrs).not.toContain('portion')
    expect(kitAttrs).toContain('salty')
    const deliAttrs = (await detail(member, deli)).attributes.map((a) => a.id)
    expect(deliAttrs).toEqual(expect.arrayContaining(['portion', 'packaging']))
    expect(deliAttrs).not.toContain('cook_ease')

    expect((await rate(member, deli, { overall: 4, scores: { cook_ease: 3 } })).status).toBe(400)
    expect((await rate(member, deli, { overall: 4, scores: { portion: 5 } })).status).toBe(200)
    expect((await call(`/api/foods/${kit}/rating`, { method: 'PATCH', cookie: member, json: { overall: 3, scores: { packaging: 2 } } })).status).toBe(400)
    expect((await call(`/api/foods/${kit}/rating`, { method: 'PATCH', cookie: member, json: { overall: 3, scores: { cook_ease: 2 } } })).status).toBe(200)
    expect((await detail(member, kit)).food.attributeStats.find((s) => s.attributeId === 'cook_ease')).toMatchObject({ avg: 2, count: 1 })
  })
})

describe('우리 집 기준 음식', () => {
  it('평균 강도가 1·3·5에 가까운 음식을 항목별로 알려 준다', async () => {
    const mild = await createFood(member, { kind: 'product', name: '순한 라면' })
    const hot = await createFood(member, { kind: 'product', name: '아주 매운 라면' })
    await rate(member, mild, { overall: 3, scores: { spicy: 1 } })
    await rate(admin, mild, { overall: 3, scores: { spicy: 1 } })
    await rate(member, hot, { overall: 4, scores: { spicy: 5 } })
    const anchors = (await (await call('/api/attributes/anchors', { cookie: member })).json()) as AttributeAnchors
    const spicy = anchors.spicy
    expect(spicy.find((l) => l.level === 1)?.foods[0]).toMatchObject({ id: mild, name: '순한 라면', avg: 1 })
    expect(spicy.find((l) => l.level === 5)?.foods[0]).toMatchObject({ id: hot, name: '아주 매운 라면', avg: 5 })
    expect(spicy.some((l) => l.level === 3)).toBe(false)
  })
})

describe('검증·고르기 함수', () => {
  it('맛 항목 입력 검증', () => {
    expect(validateAttributeInput({ name: '바삭함', emoji: '🥨', guide: '', kinds: ['delivery', 'product'] })).toEqual({
      ok: true,
      value: { name: '바삭함', emoji: '🥨', guide: null, kinds: ['product', 'delivery'] },
    })
    expect(validateAttributeInput({ name: '아주아주아주아주긴항목이름', emoji: '🥨' }).ok).toBe(false)
    expect(validateAttributeInput({ name: '바삭함', emoji: '🥨', kinds: ['pizza'] }).ok).toBe(false)
    expect(validateAttributeInput({ active: 'yes' }, true).ok).toBe(false)
    expect(validateAttributeInput({}, true).ok).toBe(false)
  })

  it('기준 음식: 단계 ±0.5 안에서 가까운 순, 같으면 평가 인원 많은 순', () => {
    const rows = [
      { foodId: 'a', name: '가', attributeId: 'salty', avg: 3.4, count: 1 },
      { foodId: 'b', name: '나', attributeId: 'salty', avg: 3, count: 1 },
      { foodId: 'c', name: '다', attributeId: 'salty', avg: 3, count: 3 },
      { foodId: 'd', name: '라', attributeId: 'salty', avg: 2, count: 5 },
    ]
    expect(pickAnchors(rows)).toEqual({
      salty: [{ level: 3, foods: [{ id: 'c', name: '다', avg: 3 }, { id: 'b', name: '나', avg: 3 }] }],
    })
  })
})
