import { useState } from 'react'
import { StackSkeleton } from '@/client/components/Skeleton'
import { Link } from 'react-router'
import { EmptyState } from '@/client/components/EmptyState'
import { FoodImg } from '@/client/components/food/FoodImage'
import { KindBadge } from '@/client/components/food/KindBadge'
import { Stars } from '@/client/components/food/Stars'
import { TagChip } from '@/client/components/tag/TagChip'
import { Button } from '@/client/components/ui/button'
import { Input } from '@/client/components/ui/input'
import { useAttributes, useMyRatings, type MyRatingSort } from '@/client/lib/api'
import { shortDate } from '@/client/lib/format'
import type { MyRatingItem, TasteAttribute } from '@/shared/food'

const SORTS: { value: MyRatingSort; label: string }[] = [
  { value: 'recent', label: '최근 평가순' },
  { value: 'high', label: '내 점수 높은순' },
  { value: 'low', label: '내 점수 낮은순' },
]

function RatingRow({ item, attributes }: { item: MyRatingItem; attributes: TasteAttribute[] }) {
  const { food } = item
  const given = attributes.filter((a) => item.scores[a.id] != null)
  return (
    <li>
      <Link to={`/foods/${food.id}`} className="flex gap-3 rounded-2xl border-2 border-line bg-surface p-3 text-ink no-underline shadow-retro-sm hover:bg-surface-2">
        <FoodImg src={food.thumbnail} className="size-20 shrink-0 rounded-xl border-2 border-line sm:size-24" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-1.5">
            <KindBadge kind={food.kind} />
            <span className="text-xs text-muted">{shortDate(item.updatedAt)} 평가</span>
          </p>
          <p className="font-semibold leading-snug">
            {food.name}
            {(food.brand || food.storeName) && <span className="font-normal text-muted"> · {food.brand ?? food.storeName}</span>}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1">
              <span className="font-semibold">나</span> <Stars value={item.overall} size={14} />
            </span>
            <span className="text-muted">
              그룹 평균 {food.avgOverall ?? '–'} ({food.ratingCount}명)
            </span>
          </p>
          {given.length > 0 && (
            <p className="flex flex-wrap gap-1 text-xs">
              {given.map((a) => (
                <span key={a.id} className="rounded-full bg-surface-2 px-2 py-0.5">
                  <span aria-hidden>{a.emoji}</span> {a.name} {item.scores[a.id]}
                </span>
              ))}
            </p>
          )}
          {item.memo && <p className="line-clamp-2 text-sm break-words text-muted">“{item.memo}”</p>}
          {food.tags.length > 0 && (
            <p className="flex flex-wrap gap-1" aria-label="태그">
              {food.tags.map((t) => (
                <TagChip key={t.id} tag={t} />
              ))}
            </p>
          )}
        </div>
      </Link>
    </li>
  )
}

export function MyRatingsPage() {
  const [sort, setSort] = useState<MyRatingSort>('recent')
  const [text, setText] = useState('')
  const { data, isPending, isError } = useMyRatings(sort)
  const { data: attributes = [] } = useAttributes()

  const all = data ?? []
  const q = text.trim().toLowerCase()
  const items = q
    ? all.filter((i) => [i.food.name, i.food.brand, i.food.storeName, i.memo, ...i.food.tags.map((t) => t.name)].some((v) => v?.toLowerCase().includes(q)))
    : all
  const myAvg = all.length ? Math.round((all.reduce((s, i) => s + i.overall, 0) / all.length) * 10) / 10 : null

  return (
    <>
      <h1 className="mb-1 text-2xl max-md:sr-only">내 평가</h1>
      <p className="mb-5 text-muted">내가 평가한 음식을 모아 봐요.</p>

      {isError ? (
        <p className="text-danger">불러오지 못했어요.</p>
      ) : isPending ? (
        <StackSkeleton count={4} />
      ) : !all.length ? (
        <EmptyState emoji="⭐" title="아직 평가한 음식이 없어요">
          <p className="mb-4">먹어 본 음식에 별점을 남겨 보세요.</p>
          <Button asChild>
            <Link to="/?unrated=1">안 먹어본 음식 보기</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <dl className="mb-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border-2 border-line bg-butter p-3">
              <dt className="text-sm">평가한 음식</dt>
              <dd className="font-pixel text-2xl font-bold">{all.length}개</dd>
            </div>
            <div className="rounded-2xl border-2 border-line bg-mint p-3">
              <dt className="text-sm">내 평균 점수</dt>
              <dd className="flex items-center gap-2">
                <span className="font-pixel text-2xl font-bold">{myAvg}</span>
                <Stars value={myAvg} size={14} />
              </dd>
            </div>
          </dl>

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="이름·메모·태그로 찾기" aria-label="내 평가에서 찾기" className="min-w-0 flex-1" />
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">정렬</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as MyRatingSort)} className="min-h-11 rounded-xl border-2 border-line bg-surface px-2 text-base text-ink">
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {q ? `${items.length}개 찾음` : `${items.length}개`}
          </p>
          {items.length ? (
            <ul className="space-y-3">
              {items.map((i) => (
                <RatingRow key={i.food.id} item={i} attributes={attributes} />
              ))}
            </ul>
          ) : (
            <EmptyState emoji="🔍" title="찾는 평가가 없어요" />
          )}
        </>
      )}
    </>
  )
}
