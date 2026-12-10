import { useQuery } from '@tanstack/react-query'
import type { AttributeAnchors, FoodDetail, FoodKind, FoodSummary, MyRatingItem, TagItem, TasteAttribute } from '@/shared/food'
import type { ComparisonDetail, ComparisonSummary } from '@/shared/comparison'
import type { ApiError, AppConfig, Me } from '@/shared/types'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
    credentials: 'same-origin',
  })
  if (res.status === 204) return undefined as T
  const body = (await res.json().catch(() => null)) as (T & ApiError) | null
  if (!res.ok) {
    throw new HttpError(res.status, body?.error ?? 'unknown', body?.message ?? '요청을 처리하지 못했어요.')
  }
  return body as T
}

export const queryKeys = {
  me: ['me'] as const,
  config: ['config'] as const,
  members: ['admin', 'members'] as const,
  invites: ['admin', 'invites'] as const,
  backups: ['admin', 'backups'] as const,
  attributes: ['attributes'] as const,
  attributeAnchors: ['attributes', 'anchors'] as const,
  adminAttributes: ['admin', 'attributes'] as const,
  foods: ['foods'] as const,
  tags: ['tags'] as const,
  myRatings: ['my-ratings'] as const,
  comparisons: ['comparisons'] as const,
  comparison: (id: string) => ['comparison', id] as const,
  food: (id: string) => ['food', id] as const,
  purchasePlaces: ['purchase-places'] as const,
}

/** 로그인 사용자. 로그인하지 않았으면 null */
export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        return await api<Me>('/api/me')
      } catch (e) {
        if (e instanceof HttpError && e.status === 401) return null
        throw e
      }
    },
    staleTime: 60_000,
  })
}

export function useConfig() {
  return useQuery({ queryKey: queryKeys.config, queryFn: () => api<AppConfig>('/api/config'), staleTime: Infinity })
}

export interface FoodListParams {
  q?: string
  kind?: FoodKind | ''
  sort?: 'recent' | 'top'
  tag?: string
  unrated?: boolean
}

export function useFoods(params: FoodListParams) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.kind) qs.set('kind', params.kind)
  if (params.sort) qs.set('sort', params.sort)
  if (params.tag) qs.set('tag', params.tag)
  if (params.unrated) qs.set('unrated', '1')
  return useQuery({
    queryKey: [...queryKeys.foods, params],
    queryFn: () => api<FoodSummary[]>(`/api/foods?${qs}`),
    placeholderData: (prev) => prev,
  })
}

export function useTags() {
  return useQuery({ queryKey: queryKeys.tags, queryFn: () => api<TagItem[]>('/api/tags'), staleTime: 60_000 })
}

export type MyRatingSort = 'recent' | 'high' | 'low'

export function useMyRatings(sort: MyRatingSort) {
  return useQuery({
    queryKey: [...queryKeys.myRatings, sort],
    queryFn: () => api<MyRatingItem[]>(`/api/my-ratings?sort=${sort}`),
    placeholderData: (prev) => prev,
  })
}

export function useComparisons() {
  return useQuery({ queryKey: queryKeys.comparisons, queryFn: () => api<ComparisonSummary[]>('/api/comparisons') })
}

export function useComparison(id: string) {
  return useQuery({
    queryKey: queryKeys.comparison(id),
    queryFn: () => api<{ comparison: ComparisonDetail; attributes: TasteAttribute[] }>(`/api/comparisons/${id}`),
  })
}

export function useAttributes() {
  return useQuery({ queryKey: queryKeys.attributes, queryFn: () => api<TasteAttribute[]>('/api/attributes'), staleTime: 10 * 60_000 })
}

/** 우리 집 기준 음식 (맛 강도 설명 옆에 보여 줌) */
export function useAttributeAnchors(enabled = true) {
  return useQuery({ queryKey: queryKeys.attributeAnchors, queryFn: () => api<AttributeAnchors>('/api/attributes/anchors'), staleTime: 5 * 60_000, enabled })
}

export function useFood(id: string) {
  return useQuery({
    queryKey: queryKeys.food(id),
    queryFn: () => api<{ food: FoodDetail; attributes: TasteAttribute[] }>(`/api/foods/${id}`),
  })
}

/** 사진 파일 업로드 (본문에 그대로) */
export async function uploadImage(foodId: string, blob: Blob) {
  const res = await fetch(`/api/foods/${foodId}/images`, { method: 'POST', body: blob, headers: { 'content-type': blob.type }, credentials: 'same-origin' })
  const body = (await res.json().catch(() => null)) as ApiError | null
  if (!res.ok) throw new HttpError(res.status, body?.error ?? 'unknown', body?.message ?? '사진을 올리지 못했어요.')
  return body as unknown as { id: string; src: string }
}

/** 내가 최근에 적은 구입처 (구입 내역 빠른 입력용) */
export function usePurchasePlaces() {
  return useQuery({ queryKey: queryKeys.purchasePlaces, queryFn: () => api<string[]>('/api/purchase-places'), staleTime: 5 * 60_000 })
}
