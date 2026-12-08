import { Link } from 'react-router'
import { TagChip } from '@/client/components/tag/TagChip'
import type { FoodSummary } from '@/shared/food'
import { FoodImg } from './FoodImage'
import { KindBadge } from './KindBadge'
import { Stars } from './Stars'

/** 카드의 태그는 첫 태그 하나와 나머지 개수만 (칩이 잘려 '#…'만 남지 않게) */
function CardTags({ food }: { food: FoodSummary }) {
  if (!food.tags.length) return null
  const rest = food.tags.length - 1
  return (
    <p className="flex min-w-0 flex-nowrap items-center gap-1">
      <TagChip tag={food.tags[0]} className="min-w-0 shrink" />
      {rest > 0 && (
        <span className="shrink-0 text-xs text-muted">
          <span aria-hidden>+{rest}</span>
          <span className="sr-only">외 태그 {rest}개</span>
        </span>
      )}
    </p>
  )
}

const avgText = (food: FoodSummary) => (food.avgOverall != null ? `${food.avgOverall}` : '평가 없음')

/** 별점 한 줄: ★★★★☆ 4.5 (3명) · 나 4. 카드(compact)에서는 인원 수를 빼 한 줄에 맞춘다 */
function ScoreLine({ food, compact }: { food: FoodSummary; compact?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
      <Stars value={food.avgOverall} size={compact ? 12 : 14} />
      <span className={food.avgOverall != null ? 'font-semibold' : 'text-muted'}>{avgText(food)}</span>
      {!compact && food.ratingCount > 0 && <span className="text-muted">({food.ratingCount}명)</span>}
      {food.myOverall != null && <span className="whitespace-nowrap text-muted">· 나 {food.myOverall}</span>}
    </p>
  )
}

export function FoodCard({ food }: { food: FoodSummary }) {
  const sub = food.brand ?? food.storeName
  return (
    <Link
      to={`/foods/${food.id}`}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border-2 border-line bg-surface text-ink no-underline shadow-retro transition-transform hover:-translate-y-0.5"
    >
      <div className="relative border-b-2 border-line">
        <FoodImg src={food.thumbnail} className="aspect-[4/3] w-full" />
        <span className="absolute top-1.5 left-1.5">
          <KindBadge kind={food.kind} />
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
        <p className="line-clamp-2 font-bold leading-snug">{food.name}</p>
        <ScoreLine food={food} compact />
        {sub && <p className="truncate text-sm text-muted">{sub}</p>}
        <div className="mt-auto pt-0.5">
          <CardTags food={food} />
        </div>
      </div>
    </Link>
  )
}

/** 목록형 보기: 작은 사진 + 글. 한 화면에 더 많이 보인다 */
export function FoodRow({ food }: { food: FoodSummary }) {
  const sub = food.brand ?? food.storeName
  return (
    <Link
      to={`/foods/${food.id}`}
      className="flex w-full items-center gap-3 rounded-2xl border-2 border-line bg-surface p-2 text-ink no-underline shadow-retro-sm"
    >
      <FoodImg src={food.thumbnail} className="size-18 shrink-0 rounded-xl border-2 border-line text-2xl" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate font-bold leading-snug">{food.name}</p>
        <ScoreLine food={food} />
        <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
          <KindBadge kind={food.kind} />
          {sub && <span className="truncate">{sub}</span>}
        </p>
      </div>
    </Link>
  )
}
