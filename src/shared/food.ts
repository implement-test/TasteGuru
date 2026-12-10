// 음식·평가 관련 공용 타입과 검증 (화면·서버 공용)
export type FoodKind = 'product' | 'meal_kit' | 'delivery'
export type FoodSource = 'manual' | 'url' | 'api'

export const FOOD_KIND_LABEL: Record<FoodKind, string> = {
  product: '완제품',
  meal_kit: '밀키트',
  delivery: '배달/외식',
}

export const MAX_IMAGES = 5
export const NAME_MAX = 80
export const BRAND_MAX = 40
export const MEMO_MAX = 500
export const COMPANY_MAX = 60
export const PLACE_MAX = 2000
export const VOLUME_MAX = 40
export const PURCHASE_NOTE_MAX = 200
export const QUANTITY_MAX = 9999
export const PRICE_MAX = 10_000_000
export const UPLOAD_MAX_BYTES = 3 * 1024 * 1024
export const UPLOAD_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const

export const TAG_NAME_MAX = 20
export const MAX_TAGS_PER_FOOD = 10
export const TAG_COLORS = ['mint', 'peach', 'lavender', 'butter', 'pink', 'plain'] as const
export type TagPaletteColor = (typeof TAG_COLORS)[number]
/** 팔레트 이름 또는 직접 고른 색('#rrggbb', 소문자) */
export type TagColor = TagPaletteColor | `#${string}`
export const TAG_COLOR_LABEL: Record<TagPaletteColor, string> = {
  mint: '민트',
  peach: '복숭아',
  lavender: '라벤더',
  butter: '버터',
  pink: '분홍',
  plain: '기본',
}

export interface Tag {
  id: string
  name: string
  color: TagColor
}

/** 태그 관리·고르기용 */
export interface TagItem extends Tag {
  foodCount: number
  canEdit: boolean
}

export interface TasteAttribute {
  id: string
  name: string
  emoji: string
  guide: string | null
  /** 이 항목을 평가하는 음식 종류. null이면 모든 종류 */
  kinds: FoodKind[] | null
}

/** 이 음식 종류에서 평가하는 항목인지 */
export const attributeAppliesTo = (a: Pick<TasteAttribute, 'kinds'>, kind: FoodKind) => !a.kinds || a.kinds.includes(kind)

/** 관리자 맛 항목 관리용 (숨긴 항목 포함) */
export interface AttributeAdminItem extends TasteAttribute {
  active: boolean
  /** 이 항목에 매겨진 점수 수. 0이면 지울 수 있다 */
  scoreCount: number
}

export interface AttributeInput {
  name: string
  emoji: string
  guide: string | null
  kinds: FoodKind[] | null
}

/** 우리 집 기준 음식: 그룹 평균 강도가 기준 단계(1·3·5)에 가까운 음식. 항목 id → 단계별 후보(가까운 순) */
export type AttributeAnchors = Record<string, { level: number; foods: { id: string; name: string; avg: number }[] }[]>
export const ANCHOR_LEVELS = [1, 3, 5] as const

export const ATTR_NAME_MAX = 12
export const ATTR_EMOJI_MAX = 8
export const ATTR_GUIDE_MAX = 100

export interface FoodImage {
  id: string
  src: string
  storage: 'external' | 'r2'
}

export interface FoodSummary {
  id: string
  kind: FoodKind
  name: string
  brand: string | null
  storeName: string | null
  thumbnail: string | null
  avgOverall: number | null
  ratingCount: number
  myOverall: number | null
  tags: Tag[]
  createdAt: number
}

/** 내 평가 모아보기 항목 */
export interface MyRatingItem {
  food: FoodSummary
  overall: number
  scores: Record<string, number>
  memo: string | null
  updatedAt: number
}

export interface AttributeStat {
  attributeId: string
  avg: number | null
  count: number
}

export interface RatingView {
  userId: string
  nickname: string
  image: string | null
  overall: number
  scores: Record<string, number>
  memo: string | null
  updatedAt: number
}

export interface FoodDetail {
  id: string
  kind: FoodKind
  name: string
  brand: string | null
  distributor: string | null
  manufacturer: string | null
  storeName: string | null
  price: number | null
  sourceUrl: string | null
  source: FoodSource
  purchases: PurchaseView[]
  createdBy: { id: string; nickname: string } | null
  createdAt: number
  updatedAt: number
  images: FoodImage[]
  tags: Tag[]
  avgOverall: number | null
  ratingCount: number
  attributeStats: AttributeStat[]
  ratings: RatingView[]
  myRating: RatingView | null
  canEdit: boolean
}

export interface FoodInput {
  kind: FoodKind
  name: string
  brand?: string | null
  distributor?: string | null
  manufacturer?: string | null
  storeName?: string | null
  price?: number | null
  sourceUrl?: string | null
  source?: FoodSource
  /** 쇼핑몰 이미지 주소 (URL 가져오기 결과) */
  externalImages?: string[]
  /** 붙일 태그 id (등록할 때만) */
  tagIds?: string[]
}

/** 구입 내역 한 건 */
export interface PurchaseView {
  id: string
  /** YYYY-MM-DD */
  purchasedOn: string
  place: string | null
  volume: string | null
  quantity: number | null
  price: number | null
  note: string | null
  createdBy: { id: string; nickname: string } | null
  canEdit: boolean
}

export interface PurchaseInput {
  purchasedOn: string
  place: string
  volume: string
  quantity: number
  price: number
  note: string | null
}

export interface RatingInput {
  overall: number
  scores: Record<string, number | null>
  memo?: string | null
}

/** URL에서 가져온 상품 정보 */
export interface ImportedProduct {
  url: string
  name: string | null
  brand: string | null
  price: number | null
  image: string | null
  siteName: string | null
}

const str = (v: unknown, max: number): string | null | undefined => {
  if (v === undefined) return undefined
  if (v === null) return null
  if (typeof v !== 'string') return undefined
  const s = v.trim().replace(/\s+/g, ' ')
  if (!s) return null
  return s.length <= max ? s : undefined
}

export const isFoodKind = (v: unknown): v is FoodKind => v === 'product' || v === 'meal_kit' || v === 'delivery'

export function isHttpUrl(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 2000) return false
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export type Validated<T> = { ok: true; value: T } | { ok: false; message: string }

/** 음식 입력 검증. partial이면 수정용(넘어온 필드만 검사) */
export function validateFoodInput(raw: unknown, partial = false): Validated<Partial<FoodInput>> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  const out: Partial<FoodInput> = {}

  if (r.kind !== undefined || !partial) {
    if (!isFoodKind(r.kind)) return { ok: false, message: '음식 종류를 골라 주세요.' }
    out.kind = r.kind
  }
  if (r.name !== undefined || !partial) {
    const name = str(r.name, NAME_MAX)
    if (!name) return { ok: false, message: `이름은 1~${NAME_MAX}자로 입력해 주세요.` }
    out.name = name
  }
  for (const [key, max, label] of [
    ['brand', BRAND_MAX, '브랜드는'],
    ['storeName', BRAND_MAX, '가게 이름은'],
    ['distributor', COMPANY_MAX, '유통사는'],
    ['manufacturer', COMPANY_MAX, '제조사는'],
  ] as const) {
    if (r[key] === undefined) continue
    const v = str(r[key], max)
    if (v === undefined) return { ok: false, message: `${label} ${max}자까지 입력할 수 있어요.` }
    out[key] = v
  }
  if (r.price !== undefined) {
    if (r.price === null || r.price === '') out.price = null
    else if (typeof r.price === 'number' && Number.isInteger(r.price) && r.price >= 0 && r.price <= PRICE_MAX) out.price = r.price
    else return { ok: false, message: '가격은 0~1,000만 원 사이 숫자로 입력해 주세요.' }
  }
  if (r.sourceUrl !== undefined) {
    if (r.sourceUrl === null || r.sourceUrl === '') out.sourceUrl = null
    else if (isHttpUrl(r.sourceUrl)) out.sourceUrl = r.sourceUrl
    else return { ok: false, message: '구매 링크는 http(s) 주소로 입력해 주세요.' }
  }
  if (r.source !== undefined) {
    if (r.source !== 'manual' && r.source !== 'url' && r.source !== 'api') return { ok: false, message: '입력 출처가 올바르지 않아요.' }
    out.source = r.source
  }
  if (r.externalImages !== undefined) {
    if (!Array.isArray(r.externalImages) || r.externalImages.length > MAX_IMAGES || !r.externalImages.every(isHttpUrl)) {
      return { ok: false, message: `사진 주소가 올바르지 않거나 ${MAX_IMAGES}개를 넘었어요.` }
    }
    out.externalImages = r.externalImages
  }
  if (r.tagIds !== undefined) {
    const ids = validateTagIds(r.tagIds)
    if (!ids) return { ok: false, message: `태그는 ${MAX_TAGS_PER_FOOD}개까지 붙일 수 있어요.` }
    out.tagIds = ids
  }
  const kind = out.kind
  if (!partial && kind === 'delivery' && !out.storeName) return { ok: false, message: '배달/외식은 가게 이름을 입력해 주세요.' }
  return { ok: true, value: out }
}

/** 실제로 있는 날짜인지 (YYYY-MM-DD) */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** 구입처가 주소(URL)면 그 주소, 아니면 null (화면에서 링크로 보여 줄지 판단) */
export const placeLink = (place: string | null): string | null => (place && /^https?:\/\//i.test(place) && isHttpUrl(place) ? place : null)

/** 구입 내역 입력 검증 */
export function validatePurchaseInput(raw: unknown): Validated<PurchaseInput> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  if (!isIsoDate(r.purchasedOn)) return { ok: false, message: '구입일을 골라 주세요.' }
  const place = typeof r.place === 'string' ? r.place.trim() : ''
  if (!place) return { ok: false, message: '구입처를 입력해 주세요. (예: 쿠팡 또는 주소)' }
  if (place.length > PLACE_MAX) return { ok: false, message: '구입처가 너무 길어요.' }
  const volume = str(r.volume ?? null, VOLUME_MAX)
  if (volume === undefined) return { ok: false, message: `용량은 ${VOLUME_MAX}자까지 입력할 수 있어요.` }
  if (!volume) return { ok: false, message: '용량을 입력해 주세요. (예: 1.05kg)' }
  const note = str(r.note ?? null, PURCHASE_NOTE_MAX)
  if (note === undefined) return { ok: false, message: `비고는 ${PURCHASE_NOTE_MAX}자까지 쓸 수 있어요.` }
  const quantity = r.quantity
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > QUANTITY_MAX) {
    return { ok: false, message: `갯수를 1~${QUANTITY_MAX} 사이 숫자로 입력해 주세요.` }
  }
  const price = r.price
  if (typeof price !== 'number' || !Number.isInteger(price) || price < 0 || price > PRICE_MAX) {
    return { ok: false, message: '가격을 0~1,000만 원 사이 숫자로 입력해 주세요.' }
  }
  return { ok: true, value: { purchasedOn: r.purchasedOn, place, volume, quantity, price, note } }
}

/** 종합 점수: 0.5 단위로 0.5~5 */
export const isOverall = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v * 2) && v >= 0.5 && v <= 5

/** 평가 일부 수정 (묶음 비교 표의 칸 단위 수정). scores의 null은 그 항목 점수 지우기 */
export function validateRatingPatch(raw: unknown, attributeIds: string[]): Validated<{ overall?: number; scores: Record<string, number | null> }> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  const out: { overall?: number; scores: Record<string, number | null> } = { scores: {} }
  if (r.overall !== undefined) {
    if (!isOverall(r.overall)) {
      return { ok: false, message: '종합 점수는 별 0.5~5개로 골라 주세요.' }
    }
    out.overall = r.overall
  }
  if (r.scores !== undefined) {
    if (!r.scores || typeof r.scores !== 'object') return { ok: false, message: '맛 점수 형식이 올바르지 않아요.' }
    for (const [id, v] of Object.entries(r.scores as Record<string, unknown>)) {
      if (!attributeIds.includes(id)) return { ok: false, message: '알 수 없는 맛 항목이 있어요.' }
      if (v === null) out.scores[id] = null
      else if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 5) out.scores[id] = v
      else return { ok: false, message: '맛 점수는 0~5 사이로 골라 주세요.' }
    }
  }
  if (out.overall === undefined && !Object.keys(out.scores).length) return { ok: false, message: '바꿀 점수가 없어요.' }
  return { ok: true, value: out }
}

/** 태그 id 목록 검증 (중복 제거). 형식이 틀리거나 너무 많으면 null */
export function validateTagIds(v: unknown): string[] | null {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 64)) return null
  const ids = [...new Set(v as string[])]
  return ids.length <= MAX_TAGS_PER_FOOD ? ids : null
}

export const isTagPaletteColor = (v: unknown): v is TagPaletteColor => (TAG_COLORS as readonly unknown[]).includes(v)
export const isHexColor = (v: unknown): v is `#${string}` => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)
export const isTagColor = (v: unknown): v is TagColor => isTagPaletteColor(v) || isHexColor(v)

/** '#ABC', 'abc', '#AABBCC' 등을 '#aabbcc'로. 알 수 없으면 null */
export function normalizeHexColor(v: unknown): `#${string}` | null {
  if (typeof v !== 'string') return null
  let h = v.trim().toLowerCase().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/.test(h)) h = [...h].map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : null
}

/** 태그 색 입력 정규화 (팔레트 이름 또는 HEX). 알 수 없으면 null */
export const normalizeTagColor = (v: unknown): TagColor | null => (isTagPaletteColor(v) ? v : normalizeHexColor(v))

const channel = (c: number) => {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
/** WCAG 상대 휘도 */
export function relativeLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}
export const contrastRatio = (a: string, b: string) => {
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}
export const TAG_INK_DARK = '#2a2633'
export const TAG_INK_LIGHT = '#ffffff'
/** 배경색 위에서 더 잘 읽히는 글자색 (진한 글자 / 흰 글자) */
export const readableInk = (bg: string) => (contrastRatio(bg, TAG_INK_DARK) >= contrastRatio(bg, TAG_INK_LIGHT) ? TAG_INK_DARK : TAG_INK_LIGHT)

/** 태그 입력 검증. partial이면 수정용 */
export function validateTagInput(raw: unknown, partial = false): Validated<{ name?: string; color?: TagColor }> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  const out: { name?: string; color?: TagColor } = {}
  if (r.name !== undefined || !partial) {
    const name = str(r.name, TAG_NAME_MAX)
    if (!name) return { ok: false, message: `태그 이름은 1~${TAG_NAME_MAX}자로 입력해 주세요.` }
    out.name = name.replace(/^#+/, '').trim() || undefined
    if (!out.name) return { ok: false, message: `태그 이름은 1~${TAG_NAME_MAX}자로 입력해 주세요.` }
  }
  if (r.color !== undefined) {
    const color = normalizeTagColor(r.color)
    if (!color) return { ok: false, message: '태그 색이 올바르지 않아요.' }
    out.color = color
  }
  return { ok: true, value: out }
}

export function validateRatingInput(raw: unknown, attributeIds: string[]): Validated<RatingInput> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  const overall = r.overall
  if (!isOverall(overall)) {
    return { ok: false, message: '종합 점수(별 0.5~5개)를 골라 주세요.' }
  }
  const scores: Record<string, number | null> = {}
  if (r.scores !== undefined) {
    if (!r.scores || typeof r.scores !== 'object') return { ok: false, message: '맛 점수 형식이 올바르지 않아요.' }
    for (const [id, v] of Object.entries(r.scores as Record<string, unknown>)) {
      if (!attributeIds.includes(id)) return { ok: false, message: '알 수 없는 맛 항목이 있어요.' }
      if (v === null) scores[id] = null
      else if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 5) scores[id] = v
      else return { ok: false, message: '맛 점수는 0~5 사이로 골라 주세요.' }
    }
  }
  const memo = str(r.memo ?? null, MEMO_MAX)
  if (memo === undefined) return { ok: false, message: `메모는 ${MEMO_MAX}자까지 쓸 수 있어요.` }
  return { ok: true, value: { overall, scores, memo } }
}

/** API 검색 결과 후보 */
export interface ProductCandidate {
  name: string
  brand: string | null
  /** 원본 사진 주소 (저장용) */
  image: string | null
  /** 작은 미리보기 주소 (후보 목록용) */
  thumbnail: string | null
  price: number | null
  url: string | null
  provider: string
}

/** GET /api/import/search 응답 */
export interface ProductSearchResponse {
  provider: string
  items: ProductCandidate[]
  page: number
  hasMore: boolean
}

/** 맛 항목 입력 검증. partial이면 수정용(보낸 필드만) */
export function validateAttributeInput(raw: unknown, partial = false): Validated<Partial<AttributeInput> & { active?: boolean }> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  const out: Partial<AttributeInput> & { active?: boolean } = {}
  if (r.name !== undefined || !partial) {
    const name = str(r.name, ATTR_NAME_MAX)
    if (!name) return { ok: false, message: `항목 이름은 1~${ATTR_NAME_MAX}자로 입력해 주세요.` }
    out.name = name
  }
  if (r.emoji !== undefined || !partial) {
    const emoji = typeof r.emoji === 'string' ? r.emoji.trim() : ''
    if (!emoji || emoji.length > ATTR_EMOJI_MAX || /\s/.test(emoji)) return { ok: false, message: '아이콘(이모지) 하나를 넣어 주세요.' }
    out.emoji = emoji
  }
  if (r.guide !== undefined || !partial) {
    const guide = str(r.guide ?? null, ATTR_GUIDE_MAX)
    if (guide === undefined) return { ok: false, message: `기준 설명은 ${ATTR_GUIDE_MAX}자까지 쓸 수 있어요.` }
    out.guide = guide
  }
  if (r.kinds !== undefined || !partial) {
    const k = r.kinds ?? null
    if (k === null) out.kinds = null
    else if (Array.isArray(k) && k.length && k.every(isFoodKind)) {
      const kinds = (['product', 'meal_kit', 'delivery'] as const).filter((x) => k.includes(x))
      out.kinds = kinds.length === 3 ? null : kinds
    } else return { ok: false, message: '평가할 음식 종류를 하나 이상 골라 주세요.' }
  }
  if (r.active !== undefined) {
    if (!partial || typeof r.active !== 'boolean') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
    out.active = r.active
  }
  if (partial && !Object.keys(out).length) return { ok: false, message: '바꿀 내용이 없어요.' }
  return { ok: true, value: out }
}

/** 그룹 평균(항목별)에서 단계별 기준 음식 고르기: 평균이 단계 ±0.5 안이면 가까운 순, 같으면 평가 인원 많은 순 */
export function pickAnchors(rows: { foodId: string; name: string; attributeId: string; avg: number; count: number }[], perLevel = 2): AttributeAnchors {
  const out: AttributeAnchors = {}
  const byAttr = new Map<string, typeof rows>()
  for (const r of rows) byAttr.set(r.attributeId, [...(byAttr.get(r.attributeId) ?? []), r])
  for (const [attributeId, list] of byAttr) {
    const levels = ANCHOR_LEVELS.map((level) => ({
      level,
      foods: list
        .filter((r) => Math.abs(r.avg - level) <= 0.5)
        .sort((a, b) => Math.abs(a.avg - level) - Math.abs(b.avg - level) || b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, perLevel)
        .map((r) => ({ id: r.foodId, name: r.name, avg: Math.round(r.avg * 10) / 10 })),
    })).filter((l) => l.foods.length)
    if (levels.length) out[attributeId] = levels
  }
  return out
}
