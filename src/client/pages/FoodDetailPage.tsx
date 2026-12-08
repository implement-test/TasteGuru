import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, ImagePlus, Pencil, Star, Tags, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BackLink } from '@/client/components/BackLink'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { EmptyState } from '@/client/components/EmptyState'
import { FoodImg } from '@/client/components/food/FoodImage'
import { IntensityInput } from '@/client/components/food/IntensityInput'
import { KindBadge } from '@/client/components/food/KindBadge'
import { PurchaseSection } from '@/client/components/food/PurchaseSection'
import { StarInput, Stars } from '@/client/components/food/Stars'
import { TagChip } from '@/client/components/tag/TagChip'
import { TagPicker } from '@/client/components/tag/TagPicker'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { api, HttpError, queryKeys, uploadImage, useFood } from '@/client/lib/api'
import { cn } from '@/client/lib/cn'
import { shortDate } from '@/client/lib/format'
import { compressImage } from '@/client/lib/image'
import { useTitleWhenScrolledPast } from '@/client/lib/nav'
import { MAX_IMAGES, MEMO_MAX, type AttributeStat, type FoodDetail, type RatingView, type Tag, type TasteAttribute } from '@/shared/food'

function Gallery({ food }: { food: FoodDetail }) {
  const qc = useQueryClient()
  const [index, setIndex] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const images = food.images
  const current = images[Math.min(index, Math.max(images.length - 1, 0))]
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.food(food.id) })

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) await uploadImage(food.id, await compressImage(f))
    },
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (imageId: string) => api<void>(`/api/foods/${food.id}/images/${imageId}`, { method: 'DELETE' }),
    onSuccess: () => setIndex(0),
    onSettled: refresh,
  })
  const makePrimary = useMutation({
    mutationFn: (imageId: string) => api(`/api/foods/${food.id}/images/${imageId}/primary`, { method: 'POST' }),
    onSuccess: () => setIndex(0),
    onSettled: refresh,
  })

  return (
    <div className="space-y-2">
      <FoodImg src={current?.src ?? null} alt={current ? `${food.name} 사진 ${index + 1}` : ''} fit="contain" className="aspect-[4/3] w-full rounded-2xl border-2 border-line shadow-retro" />
      <div className="flex flex-wrap items-center gap-2">
        {images.length > 1 &&
          images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`사진 ${i + 1} 보기`}
              aria-current={i === index}
              className={cn('size-14 overflow-hidden rounded-lg border-2', i === index ? 'border-line ring-2 ring-focus' : 'border-line/40')}
            >
              <FoodImg src={img.src} className="size-full" />
            </button>
          ))}
        {images.length < MAX_IMAGES && (
          <>
            <Button size="sm" variant="secondary" onClick={() => cameraInput.current?.click()} disabled={upload.isPending}>
              <Camera size={16} aria-hidden /> {upload.isPending ? '올리는 중…' : '카메라 촬영'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()} disabled={upload.isPending}>
              <ImagePlus size={16} aria-hidden /> 사진 추가
            </Button>
          </>
        )}
        {food.canEdit && current && index > 0 && (
          <Button size="sm" variant="ghost" onClick={() => makePrimary.mutate(current.id)}>
            대표 사진으로
          </Button>
        )}
        {food.canEdit && current && (
          <Button size="sm" variant="ghost" className="text-danger" onClick={() => confirm('이 사진을 지울까요?') && remove.mutate(current.id)}>
            <Trash2 size={16} aria-hidden /> 사진 지우기
          </Button>
        )}
      </div>
      {(upload.isError || remove.isError) && (
        <p role="alert" className="text-sm text-danger">
          {(upload.error ?? remove.error) instanceof Error ? (upload.error ?? remove.error)!.message : '사진을 처리하지 못했어요.'}
        </p>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        aria-label="사진 파일 고르기"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).slice(0, MAX_IMAGES - images.length)
          if (files.length) upload.mutate(files)
          e.target.value = ''
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="카메라로 사진 찍기"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).slice(0, MAX_IMAGES - images.length)
          if (files.length) upload.mutate(files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

function TagSection({ food }: { food: FoodDetail }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [ids, setIds] = useState<string[]>([])
  const save = useMutation({
    mutationFn: (tagIds: string[]) => api<Tag[]>(`/api/foods/${food.id}/tags`, { method: 'PUT', body: JSON.stringify({ tagIds }) }),
    onSuccess: (tags) => {
      // 저장 직후 예전 태그가 잠깐 보이지 않게 바로 반영
      qc.setQueryData<{ food: FoodDetail; attributes: TasteAttribute[] }>(queryKeys.food(food.id), (d) => (d ? { ...d, food: { ...d.food, tags } } : d))
      qc.invalidateQueries({ queryKey: queryKeys.foods })
      qc.invalidateQueries({ queryKey: queryKeys.myRatings })
      qc.invalidateQueries({ queryKey: queryKeys.tags })
      setEditing(false)
    },
  })
  if (editing) {
    return (
      <div className="space-y-3 rounded-xl border-2 border-line bg-surface p-3">
        <TagPicker value={ids} onChange={setIds} />
        {save.isError && (
          <p role="alert" className="text-sm text-danger">
            {save.error instanceof HttpError ? save.error.message : '태그를 저장하지 못했어요.'}
          </p>
        )}
        <div className="flex gap-2">
          <Button size="sm" onClick={() => save.mutate(ids)} disabled={save.isPending}>
            {save.isPending ? '저장하는 중…' : '태그 저장'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
            취소
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {food.tags.map((t) => (
        <Link key={t.id} to={`/?tag=${t.id}`} className="inline-flex min-h-11 max-w-full items-center no-underline" aria-label={`${t.name} 태그 음식 보기`}>
          <TagChip tag={t} className="text-sm" />
        </Link>
      ))}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setIds(food.tags.map((t) => t.id))
          setEditing(true)
        }}
      >
        <Tags size={16} aria-hidden /> {food.tags.length ? '태그 편집' : '태그 붙이기'}
      </Button>
    </div>
  )
}

function TasteProfile({ attributes, stats }: { attributes: TasteAttribute[]; stats: AttributeStat[] }) {
  return (
    <ul className="space-y-2.5">
      {attributes.map((a) => {
        const s = stats.find((x) => x.attributeId === a.id)
        const avg = s?.avg ?? null
        return (
          <li key={a.id} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-2">
            <span className="flex items-center gap-1.5 font-medium">
              <span aria-hidden>{a.emoji}</span>
              {a.name}
            </span>
            <span className="h-4 overflow-hidden rounded-full border-2 border-line bg-surface-2" aria-hidden>
              <span className="block h-full bg-primary" style={{ width: `${((avg ?? 0) / 5) * 100}%` }} />
            </span>
            <span className="text-right text-sm">
              {avg == null ? (
                <span className="text-muted">–</span>
              ) : (
                <>
                  <span className="font-semibold">{avg}</span> <span className="text-muted">({s?.count}명)</span>
                </>
              )}
              <span className="sr-only">{avg == null ? `${a.name} 평가 없음` : `${a.name} 강도 5 중 ${avg}, ${s?.count}명 평가`}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function RatingForm({ food, attributes, onDone }: { food: FoodDetail; attributes: TasteAttribute[]; onDone: () => void }) {
  const qc = useQueryClient()
  const mine = food.myRating
  const [overall, setOverall] = useState<number | null>(mine?.overall ?? null)
  const [scores, setScores] = useState<Record<string, number | null>>(() => Object.fromEntries(attributes.map((a) => [a.id, mine?.scores[a.id] ?? null])))
  const [memo, setMemo] = useState(mine?.memo ?? '')
  const save = useMutation({
    mutationFn: () => api(`/api/foods/${food.id}/rating`, { method: 'PUT', body: JSON.stringify({ overall, scores, memo }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.food(food.id) })
      qc.invalidateQueries({ queryKey: queryKeys.foods })
      qc.invalidateQueries({ queryKey: queryKeys.myRatings })
      qc.invalidateQueries({ queryKey: ['comparison'] })
      onDone()
    },
  })
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/foods/${food.id}/rating`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.food(food.id) })
      qc.invalidateQueries({ queryKey: queryKeys.foods })
      qc.invalidateQueries({ queryKey: queryKeys.myRatings })
      qc.invalidateQueries({ queryKey: ['comparison'] })
      onDone()
    },
  })
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (overall) save.mutate()
  }
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <StarInput value={overall} onChange={setOverall} />
      <div className="space-y-4">
        <p className="font-semibold">
          맛 강도 <span className="font-normal text-muted">(아는 항목만 골라도 돼요)</span>
        </p>
        {attributes.map((a) => (
          <IntensityInput key={a.id} attribute={a} value={scores[a.id] ?? null} onChange={(v) => setScores((s) => ({ ...s, [a.id]: v }))} />
        ))}
      </div>
      <div className="space-y-1">
        <label htmlFor="memo" className="block font-semibold">
          메모 <span className="font-normal text-muted">(그룹원 모두에게 보여요)</span>
        </label>
        <textarea
          id="memo"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          maxLength={MEMO_MAX}
          rows={3}
          placeholder="예: 에어프라이어 180도 12분이 딱 좋음"
          className="w-full rounded-xl border-2 border-line bg-surface p-3 text-ink placeholder:text-muted"
        />
        <p className="text-right text-xs text-muted">
          {memo.length}/{MEMO_MAX}
        </p>
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-danger">
          {save.error instanceof HttpError ? save.error.message : '저장하지 못했어요.'}
        </p>
      )}
      {/* 저장 버튼은 화면 아래에 붙어 있어 맛 강도까지 내려가지 않아도 저장할 수 있다 */}
      <div className="sticky-above-nav sticky z-[5] -mx-2 flex flex-wrap items-center gap-2 rounded-xl border-2 border-line bg-surface/95 p-2 shadow-retro-sm backdrop-blur">
        <Button type="submit" disabled={!overall || save.isPending}>
          {save.isPending ? '저장하는 중…' : mine ? '평가 수정' : '평가 저장'}
        </Button>
        {mine && (
          <>
            <Button variant="secondary" onClick={onDone}>
              취소
            </Button>
            <Button variant="ghost" className="ml-auto text-danger" onClick={() => confirm('내 평가를 지울까요?') && remove.mutate()}>
              평가 지우기
            </Button>
          </>
        )}
        {!overall && <p className="text-sm text-muted">별점을 고르면 저장할 수 있어요.</p>}
      </div>
    </form>
  )
}

function RatingItem({ r, attributes, isMine }: { r: RatingView; attributes: TasteAttribute[]; isMine?: boolean }) {
  const given = attributes.filter((a) => r.scores[a.id] != null)
  return (
    <li className="flex gap-3 py-4">
      {r.image ? (
        <img src={r.image} alt="" width={40} height={40} className="size-10 rounded-full border-2 border-line" referrerPolicy="no-referrer" />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-line bg-mint" aria-hidden>
          🙂
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2">
          <span className="font-semibold">
            {r.nickname}
            {isMine && ' (나)'}
          </span>
          <Stars value={r.overall} size={14} />
          <span className="text-xs text-muted">{shortDate(r.updatedAt)}</span>
        </p>
        {given.length > 0 && (
          <p className="flex flex-wrap gap-1.5 text-sm">
            {given.map((a) => (
              <span key={a.id} className="rounded-full bg-surface-2 px-2 py-0.5">
                <span aria-hidden>{a.emoji}</span> {a.name} {r.scores[a.id]}
              </span>
            ))}
          </p>
        )}
        {r.memo && <p className="whitespace-pre-wrap break-words">{r.memo}</p>}
      </div>
    </li>
  )
}

export function FoodDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { data, isPending, error } = useFood(id)
  const [editing, setEditing] = useState(params.get('rate') === '1')
  const ratingRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useTitleWhenScrolledPast(titleRef, data?.food.name)
  const navState = location.state as { uploadFailed?: number; comparison?: { id: string; title: string } } | null
  const uploadFailed = navState?.uploadFailed ?? 0
  const fromComparison = navState?.comparison

  useEffect(() => {
    if (params.get('rate') === '1' && data) {
      ratingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      params.delete('rate')
      setParams(params, { replace: true, state: location.state })
    }
  }, [data, params, setParams, location.state])

  const remove = useMutation({
    mutationFn: () => api<void>(`/api/foods/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.foods })
      qc.invalidateQueries({ queryKey: queryKeys.myRatings })
      qc.invalidateQueries({ queryKey: queryKeys.tags })
      qc.invalidateQueries({ queryKey: queryKeys.comparisons })
      qc.invalidateQueries({ queryKey: ['comparison'] })
      qc.removeQueries({ queryKey: queryKeys.food(id) })
      navigate('/', { replace: true })
    },
  })

  if (isPending) return <p role="status">불러오는 중…</p>
  if (error || !data) {
    return (
      <EmptyState level={1} emoji="🍽️" title={error instanceof HttpError && error.status === 404 ? '음식을 찾을 수 없어요' : '불러오지 못했어요'}>
        <Link to="/">목록으로</Link>
      </EmptyState>
    )
  }

  const { food, attributes } = data
  const others = food.ratings.filter((r) => r.userId !== food.myRating?.userId)
  const showForm = editing || !food.myRating

  return (
    <article className="space-y-6">
      <BackLink fallback="/" label="목록" />

      {fromComparison && (
        <p role="status" className="rounded-xl border-2 border-line bg-lavender p-3 text-sm">
          ‘{fromComparison.title}’ 묶음에 넣었어요. 평가한 뒤 <Link to={`/compare/${fromComparison.id}`}>묶음으로 돌아가기</Link>
        </p>
      )}
      {uploadFailed > 0 && (
        <p role="alert" className="rounded-xl border-2 border-line bg-peach p-3 text-sm">
          사진 {uploadFailed}장을 올리지 못했어요. 아래 ‘사진 추가’로 다시 올려 주세요.
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Gallery food={food} />
        <div className="space-y-3">
          <KindBadge kind={food.kind} />
          <h1 ref={titleRef} className="text-2xl leading-tight">{food.name}</h1>
          {(food.brand || food.storeName) && <p className="text-lg text-muted">{food.brand ?? food.storeName}</p>}
          {!food.myRating && (
            <Button className="w-full sm:w-auto" onClick={() => ratingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <Star size={18} aria-hidden /> 평가하기
            </Button>
          )}
          <TagSection food={food} />
          <dl className="space-y-1 text-sm">
            {food.distributor && (
              <div className="flex gap-2">
                <dt className="text-muted">유통사</dt>
                <dd>{food.distributor}</dd>
              </div>
            )}
            {food.manufacturer && (
              <div className="flex gap-2">
                <dt className="text-muted">제조사</dt>
                <dd>{food.manufacturer}</dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="text-muted">등록</dt>
              <dd>
                {food.createdBy?.nickname ?? '알 수 없음'} · {shortDate(food.createdAt)}
              </dd>
            </div>
          </dl>
          {food.canEdit && (
            <div className="flex gap-2 pt-2">
              <Button size="sm" variant="secondary" asChild>
                <Link to={`/foods/${food.id}/edit`}>
                  <Pencil size={16} aria-hidden /> 정보 수정
                </Link>
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={remove.isPending}
                onClick={() => confirm(`‘${food.name}’을(를) 지울까요? 모든 평가와 사진도 함께 지워져요.`) && remove.mutate()}
              >
                <Trash2 size={16} aria-hidden /> 삭제
              </Button>
            </div>
          )}
        </div>
      </div>

      <Card>
        <CardTitle>그룹 평가</CardTitle>
        <div className={cn('flex items-center gap-3', food.ratingCount > 0 && 'mb-5')}>
          <span className="font-pixel text-4xl font-bold">{food.avgOverall ?? '–'}</span>
          <div>
            <Stars value={food.avgOverall} size={20} />
            <p className="text-sm text-muted">{food.ratingCount ? `${food.ratingCount}명 평가` : '아직 평가가 없어요'}</p>
          </div>
        </div>
        {food.ratingCount > 0 && (
          <>
            <h3 className="mb-3 text-base">맛 프로필 (평균 강도)</h3>
            <TasteProfile attributes={attributes} stats={food.attributeStats} />
          </>
        )}
      </Card>

      <div ref={ratingRef} className="scroll-mt-20">
        <Card>
          <CardTitle className="flex items-center gap-2">
            <Star size={20} aria-hidden /> 내 평가
          </CardTitle>
          {showForm ? (
            <RatingForm key={food.myRating?.updatedAt ?? 'new'} food={food} attributes={attributes} onDone={() => setEditing(false)} />
          ) : (
            <>
              <ul>
                <RatingItem r={food.myRating!} attributes={attributes} isMine />
              </ul>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                평가 수정
              </Button>
            </>
          )}
        </Card>
      </div>

      <Card>
        <CardTitle>그룹원 평가 {others.length ? `(${others.length})` : ''}</CardTitle>
        {others.length ? (
          <ul className="divide-y-2 divide-surface-2">
            {others.map((r) => (
              <RatingItem key={r.userId} r={r} attributes={attributes} />
            ))}
          </ul>
        ) : (
          <p className="text-muted">아직 다른 사람의 평가가 없어요.</p>
        )}
      </Card>

      <PurchaseSection food={food} />
    </article>
  )
}
