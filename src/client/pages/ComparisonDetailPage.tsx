import { useMutation, useQueryClient } from '@tanstack/react-query'
import { StackSkeleton } from '@/client/components/Skeleton'
import { askConfirm, toast } from '@/client/components/Overlays'
import { ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { BackLink } from '@/client/components/BackLink'
import { Link, useNavigate, useParams } from 'react-router'
import { EmptyState } from '@/client/components/EmptyState'
import { FoodImg } from '@/client/components/food/FoodImage'
import { Stars } from '@/client/components/food/Stars'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { api, HttpError, queryKeys, useComparison, useFoods } from '@/client/lib/api'
import { useHeaderActionsSlot, useTitleWhenScrolledPast } from '@/client/lib/nav'
import { cn } from '@/client/lib/cn'
import { createPortal } from 'react-dom'
import { Menu } from '@/client/components/ui/menu'
import { shortDate } from '@/client/lib/format'
import { COMPARISON_DESC_MAX, COMPARISON_TITLE_MAX, MAX_COMPARISON_ITEMS, type ComparisonDetail, type ComparisonFood } from '@/shared/comparison'
import { attributeAppliesTo, type TasteAttribute } from '@/shared/food'

type Mode = 'avg' | 'mine'
type Data = { comparison: ComparisonDetail; attributes: TasteAttribute[] }

/** 강도(0~5)를 한 가지 색의 진하기로. 숫자도 함께 보여 주므로 색만으로 구분하지 않는다 */
const heat = (v: number | null | undefined): CSSProperties | undefined =>
  v == null ? undefined : { backgroundColor: `color-mix(in oklab, var(--accent) ${Math.round((v / 5) * 40)}%, var(--surface))` }

function useRefreshAfterRating(comparisonId: string) {
  const qc = useQueryClient()
  return (foodId: string) => {
    qc.invalidateQueries({ queryKey: queryKeys.comparison(comparisonId) })
    qc.invalidateQueries({ queryKey: queryKeys.food(foodId) })
    qc.invalidateQueries({ queryKey: queryKeys.foods })
    qc.invalidateQueries({ queryKey: queryKeys.myRatings })
  }
}

/** 내 점수 칸 수정: 화면에 먼저 반영하고 서버에 저장 (같은 평가를 고치므로 음식 상세에도 반영됨) */
function useEditRating(comparisonId: string) {
  const qc = useQueryClient()
  const refresh = useRefreshAfterRating(comparisonId)
  return useMutation({
    mutationFn: (v: { foodId: string; overall?: number; attributeId?: string; value?: number | null }) =>
      api(`/api/foods/${v.foodId}/rating`, {
        method: 'PATCH',
        body: JSON.stringify(v.attributeId ? { scores: { [v.attributeId]: v.value ?? null } } : { overall: v.overall }),
      }),
    onMutate: (v) => {
      qc.setQueryData<Data>(queryKeys.comparison(comparisonId), (d) =>
        d && {
          ...d,
          comparison: {
            ...d.comparison,
            items: d.comparison.items.map((it) => {
              if (it.id !== v.foodId) return it
              const mine = it.myRating ?? { overall: v.overall ?? 0, scores: {}, memo: null }
              const scores = { ...mine.scores }
              if (v.attributeId) {
                if (v.value == null) delete scores[v.attributeId]
                else scores[v.attributeId] = v.value
              }
              return { ...it, myRating: { ...mine, overall: v.overall ?? mine.overall, scores } }
            }),
          },
        },
      )
    },
    onSettled: (_r, _e, v) => refresh(v.foodId),
  })
}

function HeaderEditor({ c, onDone }: { c: ComparisonDetail; onDone: () => void }) {
  const qc = useQueryClient()
  const [title, setTitle] = useState(c.title)
  const [description, setDescription] = useState(c.description ?? '')
  const save = useMutation({
    mutationFn: () => api(`/api/comparisons/${c.id}`, { method: 'PATCH', body: JSON.stringify({ title, description }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.comparison(c.id) })
      qc.invalidateQueries({ queryKey: queryKeys.comparisons })
      onDone()
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (title.trim()) save.mutate()
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="edit-title" className="block font-semibold">
          제목
        </label>
        <Input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={COMPARISON_TITLE_MAX} />
      </div>
      <div className="space-y-1">
        <label htmlFor="edit-desc" className="block font-semibold">
          설명
        </label>
        <Input id="edit-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={COMPARISON_DESC_MAX} />
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-danger">
          {save.error instanceof HttpError ? save.error.message : '저장하지 못했어요.'}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!title.trim() || save.isPending}>
          저장
        </Button>
        <Button size="sm" variant="secondary" onClick={onDone}>
          취소
        </Button>
      </div>
    </form>
  )
}

function FoodHeader({ food, index, count, onMove, onRemove }: { food: ComparisonFood; index: number; count: number; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  // 순서 바꾸기·빼기는 작은 버튼을 나란히 두지 않고 "⋯" 메뉴 안에 큰 버튼으로 (잘못 눌러 빼는 일 방지)
  const [open, setOpen] = useState(false)
  const item = 'flex min-h-10 w-full items-center gap-1 rounded-lg px-1.5 text-left text-sm whitespace-nowrap hover:bg-surface-2 disabled:opacity-30'
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-1">
        <Link to={`/foods/${food.id}`} className="flex min-w-0 flex-1 flex-col gap-1 text-ink no-underline">
          <FoodImg src={food.thumbnail} className="size-14 rounded-lg border-2 border-line text-xl md:aspect-square md:size-auto md:w-full md:text-2xl" />
        </Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2"
          aria-label={`${food.name} 순서 바꾸기·빼기`}
        >
          <MoreHorizontal size={20} aria-hidden />
        </button>
      </div>
      <Link to={`/foods/${food.id}`} className="flex flex-col text-ink no-underline">
        <span className="line-clamp-2 text-sm leading-snug font-semibold">{food.name}</span>
        {(food.brand || food.storeName) && <span className="truncate text-xs font-normal text-muted">{food.brand ?? food.storeName}</span>}
      </Link>
      {open && (
        <div className="rounded-lg border-2 border-line bg-surface p-1 shadow-retro-sm">
          <button type="button" className={item} aria-label={`${food.name} 왼쪽으로`} disabled={index === 0} onClick={() => (onMove(-1), setOpen(false))}>
            <ChevronLeft size={16} aria-hidden /> 왼쪽
          </button>
          <button type="button" className={item} aria-label={`${food.name} 오른쪽으로`} disabled={index === count - 1} onClick={() => (onMove(1), setOpen(false))}>
            <ChevronRight size={16} aria-hidden /> 오른쪽
          </button>
          <button type="button" className={`${item} text-danger`} aria-label={`${food.name} 묶음에서 빼기`} onClick={() => (setOpen(false), onRemove())}>
            <X size={16} aria-hidden /> 빼기
          </button>
        </div>
      )}
    </div>
  )
}

function CompareTable({ data, mode }: { data: Data; mode: Mode }) {
  const { comparison: c, attributes } = data
  const qc = useQueryClient()
  const edit = useEditRating(c.id)
  const items = c.items
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: queryKeys.comparison(c.id) })
    qc.invalidateQueries({ queryKey: queryKeys.comparisons })
  }
  const reorder = useMutation({
    mutationFn: (foodIds: string[]) => api(`/api/comparisons/${c.id}/items/order`, { method: 'PUT', body: JSON.stringify({ foodIds }) }),
    onMutate: (foodIds) =>
      qc.setQueryData<Data>(queryKeys.comparison(c.id), (d) => d && { ...d, comparison: { ...d.comparison, items: foodIds.map((id) => d.comparison.items.find((i) => i.id === id)!) } }),
    onSettled: invalidate,
  })
  const remove = useMutation({
    mutationFn: (foodId: string) => api<void>(`/api/comparisons/${c.id}/items/${foodId}`, { method: 'DELETE' }),
    onSuccess: () => toast('묶음에서 뺐어요'),
    onSettled: invalidate,
  })
  const move = (i: number, dir: -1 | 1) => {
    const ids = items.map((x) => x.id)
    ;[ids[i], ids[i + dir]] = [ids[i + dir], ids[i]]
    reorder.mutate(ids)
  }

  // 그룹 평균 종합 점수 1위 (동점이면 모두)
  const best = Math.max(...items.map((i) => i.avgOverall ?? -1))

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-2xl border-2 border-line bg-surface shadow-retro" tabIndex={0} role="region" aria-label="비교 표 (옆으로 밀어서 더 보기)">
        <table className="border-collapse text-sm">
          <caption className="sr-only">
            {c.title} — {mode === 'avg' ? '그룹 평균' : '내 점수'} 비교
          </caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[1] w-20 min-w-20 border-b-2 border-line bg-surface p-2 text-left align-bottom md:min-w-24">
                항목
              </th>
              {items.map((f, i) => (
                <th key={f.id} scope="col" className="w-28 min-w-28 max-w-28 border-b-2 border-l-2 border-line/15 p-2 text-left align-top font-normal md:w-36 md:min-w-36 md:max-w-36">
                  <FoodHeader
                    food={f}
                    index={i}
                    count={items.length}
                    onMove={(dir) => move(i, dir)}
                    onRemove={async () => (await askConfirm({ title: `‘${f.name}’을(를) 이 묶음에서 뺄까요?`, message: '음식과 평가는 그대로 남아요.', confirmLabel: '빼기' })) && remove.mutate(f.id)}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b-2 border-line/15">
              <th scope="row" className="sticky left-0 z-[1] bg-surface p-2 text-left font-semibold">
                ⭐ 종합
              </th>
              {items.map((f) => (
                <td key={f.id} className="border-l-2 border-line/15 p-2">
                  {mode === 'avg' ? (
                    f.avgOverall == null ? (
                      <span className="text-muted">평가 없음</span>
                    ) : (
                      <span className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-1.5">
                          <span className="font-pixel text-lg font-bold">{f.avgOverall}</span>
                          {f.avgOverall === best && items.length > 1 && <span className="rounded-full border-2 border-line bg-butter px-1.5 text-xs font-bold">1위</span>}
                        </span>
                        <Stars value={f.avgOverall} size={12} />
                        <span className="text-xs text-muted">{f.ratingCount}명</span>
                      </span>
                    )
                  ) : (
                    <select
                      value={f.myRating?.overall ?? ''}
                      onChange={(e) => edit.mutate({ foodId: f.id, overall: Number(e.target.value) })}
                      aria-label={`${f.name} 내 종합 점수`}
                      className="min-h-10 w-full rounded-lg border-2 border-line bg-surface px-1 text-base text-ink"
                    >
                      {!f.myRating && <option value="">고르기</option>}
                      {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((n) => (
                        <option key={n} value={n}>
                          {'★'.repeat(Math.floor(n))}
                          {n % 1 ? '½' : ''} {n}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
              ))}
            </tr>
            {attributes
              .filter((a) => items.some((f) => attributeAppliesTo(a, f.kind)))
              .map((a) => (
              <tr key={a.id} className="border-b-2 border-line/15 last:border-b-0">
                <th scope="row" className="sticky left-0 z-[1] bg-surface px-2 py-1.5 text-left font-medium">
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <span aria-hidden>{a.emoji}</span>
                    {a.name}
                  </span>
                </th>
                {items.map((f) => {
                  const stat = f.attributeStats.find((s) => s.attributeId === a.id)
                  const mine = f.myRating?.scores[a.id] ?? null
                  const value = mode === 'avg' ? (stat?.avg ?? null) : mine
                  // 이 음식 종류에서는 평가하지 않는 항목 (예: 밀키트의 '조리 편의'를 배달 음식 칸에서)
                  if (!attributeAppliesTo(a, f.kind)) {
                    return (
                      <td key={f.id} className="border-l-2 border-line/15 bg-surface-2/60 px-2 py-1.5 text-xs whitespace-nowrap text-muted">
                        해당 없음
                      </td>
                    )
                  }
                  return (
                    <td key={f.id} className="border-l-2 border-line/15 px-2 py-1.5" style={heat(value)}>
                      {mode === 'avg' ? (
                        value == null ? (
                          <span className="text-muted">–</span>
                        ) : (
                          <span>
                            <span className="font-semibold">{value}</span> <span className="text-xs">({stat?.count}명)</span>
                          </span>
                        )
                      ) : (
                        <select
                          value={mine ?? ''}
                          disabled={!f.myRating}
                          title={f.myRating ? undefined : '종합 점수를 먼저 골라 주세요'}
                          onChange={(e) => edit.mutate({ foodId: f.id, attributeId: a.id, value: e.target.value === '' ? null : Number(e.target.value) })}
                          aria-label={`${f.name} 내 ${a.name} 강도`}
                          className="min-h-10 w-full rounded-lg border-2 border-line bg-surface/80 px-1 text-base text-ink disabled:opacity-40"
                        >
                          <option value="">–</option>
                          {[0, 1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((v) => (
            <span key={v} className="inline-block size-4 rounded border border-line/40" style={heat(v)} />
          ))}
        </span>
        맛 칸은 강도(0~5)가 셀수록 진해요.
        {mode === 'mine' && ' 여기서 고친 점수는 음식의 내 평가에 바로 저장돼요.'}
      </p>
      {(edit.isError || reorder.isError || remove.isError) && (
        <p role="alert" className="text-sm text-danger">
          {(() => {
            const e = edit.error ?? reorder.error ?? remove.error
            return e instanceof HttpError ? e.message : '저장하지 못했어요.'
          })()}
        </p>
      )}
    </div>
  )
}

function AddFoods({ c }: { c: ComparisonDetail }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text])
  const { data: foods, isFetching } = useFoods({ q })
  const inSet = new Set(c.items.map((i) => i.id))
  const candidates = (foods ?? []).filter((f) => !inSet.has(f.id)).slice(0, 8)
  const full = c.items.length >= MAX_COMPARISON_ITEMS
  const add = useMutation({
    mutationFn: (foodId: string) => api(`/api/comparisons/${c.id}/items`, { method: 'POST', body: JSON.stringify({ foodId }) }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.comparison(c.id) })
      qc.invalidateQueries({ queryKey: queryKeys.comparisons })
    },
  })

  return (
    <Card>
      <CardTitle className="flex items-center gap-2">
        <Plus size={20} aria-hidden /> 음식 넣기{' '}
        <span className="text-sm font-normal text-muted">
          ({c.items.length}/{MAX_COMPARISON_ITEMS})
        </span>
      </CardTitle>
      {full ? (
        <p className="text-muted">묶음이 꽉 찼어요. 음식을 빼면 더 넣을 수 있어요.</p>
      ) : (
        <div className="space-y-3">
          <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="등록된 음식 이름으로 찾기" aria-label="넣을 음식 찾기" />
          <ul className="divide-y-2 divide-surface-2" aria-busy={isFetching}>
            {candidates.map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-2">
                <FoodImg src={f.thumbnail} className="size-12 shrink-0 rounded-lg border-2 border-line text-xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {f.brand ?? f.storeName ?? ''} {f.avgOverall != null ? `★ ${f.avgOverall}` : '평가 없음'}
                  </span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => add.mutate(f.id)} disabled={add.isPending} aria-label={`${f.name} 넣기`}>
                  넣기
                </Button>
              </li>
            ))}
            {!candidates.length && <li className="py-2 text-sm text-muted">{q ? '찾는 음식이 없어요.' : '넣을 수 있는 음식이 없어요.'}</li>}
          </ul>
          {add.isError && (
            <p role="alert" className="text-sm text-danger">
              {add.error instanceof HttpError ? add.error.message : '넣지 못했어요.'}
            </p>
          )}
          <p className="text-sm">
            없는 음식이면{' '}
            <Link to={`/foods/new?compare=${c.id}`} state={{ comparisonTitle: c.title }} className="inline-flex min-h-11 items-center">
              새로 등록해서 넣기
            </Link>
          </p>
        </div>
      )}
    </Card>
  )
}

export function ComparisonDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data, isPending, error } = useComparison(id)
  const [mode, setMode] = useState<Mode>('avg')
  const [editing, setEditing] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const headerSlot = useHeaderActionsSlot()
  useTitleWhenScrolledPast(titleRef, data?.comparison.title)
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/comparisons/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('묶음을 지웠어요')
      qc.invalidateQueries({ queryKey: queryKeys.comparisons })
      qc.removeQueries({ queryKey: queryKeys.comparison(id) })
      navigate('/compare', { replace: true })
    },
  })

  if (isPending) return <StackSkeleton count={3} />
  if (error || !data) {
    return (
      <EmptyState level={1} emoji="⚖️" title={error instanceof HttpError && error.status === 404 ? '묶음을 찾을 수 없어요' : '불러오지 못했어요'}>
        <Link to="/compare">묶음 목록으로</Link>
      </EmptyState>
    )
  }
  const c = data.comparison
  const askRemove = async () => (await askConfirm({ title: `‘${c.title}’ 묶음을 지울까요?`, message: '음식과 평가는 그대로 남아요.' })) && remove.mutate()

  return (
    <div className="space-y-4">
      <BackLink fallback="/compare" label="묶음 목록" />
      {/* 휴대폰: 제목 수정·삭제는 상단 바 '⋯' 메뉴에 */}
      {headerSlot &&
        c.canEdit &&
        createPortal(
          <Menu
            label="묶음 메뉴"
            items={[
              { label: '제목 수정', icon: Pencil, onSelect: () => setEditing(true) },
              { label: '묶음 삭제', icon: Trash2, danger: true, disabled: remove.isPending, onSelect: askRemove },
            ]}
          />,
          headerSlot,
        )}

      {editing ? (
        <Card>
          <HeaderEditor c={c} onDone={() => setEditing(false)} />
        </Card>
      ) : (
        <div className="space-y-1">
          <h1 ref={titleRef} className="font-sans text-2xl leading-tight font-bold tracking-normal">{c.title}</h1>
          {c.description && <p className="text-muted">{c.description}</p>}
          <p className="text-sm text-muted">
            {c.createdBy?.nickname ?? '알 수 없음'} · {shortDate(c.updatedAt)}
          </p>
          {c.canEdit && (
            <div className="hidden gap-2 pt-1 md:flex">
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                <Pencil size={16} aria-hidden /> 제목 수정
              </Button>
              <Button size="sm" variant="danger" disabled={remove.isPending} onClick={askRemove}>
                <Trash2 size={16} aria-hidden /> 삭제
              </Button>
            </div>
          )}
        </div>
      )}

      {c.items.length ? (
        <>
          <div role="group" aria-label="보기" className="flex items-center gap-1.5">
            {(
              [
                ['avg', '그룹 평균'],
                ['mine', '내 점수 (고치기)'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={mode === v}
                onClick={() => setMode(v)}
                className={cn('min-h-10 rounded-full border-2 border-line px-3 text-sm font-medium', mode === v ? 'bg-primary shadow-retro-sm' : 'bg-surface')}
              >
                {label}
              </button>
            ))}
          </div>
          <CompareTable data={data} mode={mode} />
        </>
      ) : (
        <EmptyState emoji="🍽️" title="아직 음식이 없어요">
          아래에서 비교할 음식을 넣어 주세요.
        </EmptyState>
      )}

      <AddFoods c={c} />
    </div>
  )
}
