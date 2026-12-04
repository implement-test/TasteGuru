// 묶음 비교 공용 타입과 검증 (화면·서버 공용)
import type { AttributeStat, FoodSummary, Validated } from './food'

export const COMPARISON_TITLE_MAX = 40
export const COMPARISON_DESC_MAX = 200
export const MAX_COMPARISON_ITEMS = 10

export interface ComparisonSummary {
  id: string
  title: string
  description: string | null
  itemCount: number
  /** 앞쪽 음식 대표 사진 (최대 4) */
  thumbnails: (string | null)[]
  createdBy: { id: string; nickname: string } | null
  updatedAt: number
  canEdit: boolean
}

export interface ComparisonFood extends FoodSummary {
  attributeStats: AttributeStat[]
  myRating: { overall: number; scores: Record<string, number>; memo: string | null } | null
}

export interface ComparisonDetail extends Omit<ComparisonSummary, 'thumbnails'> {
  items: ComparisonFood[]
}

export interface ComparisonInput {
  title: string
  description?: string | null
  foodIds?: string[]
}

const clean = (v: unknown, max: number): string | null | undefined => {
  if (v === undefined) return undefined
  if (v === null) return null
  if (typeof v !== 'string') return undefined
  const s = v.trim().replace(/[ \t]+/g, ' ')
  if (!s) return null
  return s.length <= max ? s : undefined
}

export function validateFoodIds(v: unknown): string[] | null {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 64)) return null
  const ids = [...new Set(v as string[])]
  return ids.length <= MAX_COMPARISON_ITEMS ? ids : null
}

/** 묶음 입력 검증. partial이면 수정용 */
export function validateComparisonInput(raw: unknown, partial = false): Validated<Partial<ComparisonInput>> {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '입력 형식이 올바르지 않아요.' }
  const r = raw as Record<string, unknown>
  const out: Partial<ComparisonInput> = {}
  if (r.title !== undefined || !partial) {
    const title = clean(r.title, COMPARISON_TITLE_MAX)
    if (!title) return { ok: false, message: `제목은 1~${COMPARISON_TITLE_MAX}자로 입력해 주세요.` }
    out.title = title
  }
  if (r.description !== undefined) {
    const d = clean(r.description, COMPARISON_DESC_MAX)
    if (d === undefined) return { ok: false, message: `설명은 ${COMPARISON_DESC_MAX}자까지 쓸 수 있어요.` }
    out.description = d
  }
  if (r.foodIds !== undefined) {
    const ids = validateFoodIds(r.foodIds)
    if (!ids) return { ok: false, message: `음식은 묶음당 ${MAX_COMPARISON_ITEMS}개까지 넣을 수 있어요.` }
    out.foodIds = ids
  }
  return { ok: true, value: out }
}
