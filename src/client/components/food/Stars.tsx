import { Star } from 'lucide-react'
import { cn } from '@/client/lib/cn'

/** 별 하나. fill은 0(빈 별), 0.5(반 별), 1(꽉 찬 별) */
function StarIcon({ fill, size, strokeWidth }: { fill: number; size: number; strokeWidth: number }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} aria-hidden>
      <Star size={size} className={fill > 0 ? 'text-ink' : 'text-muted'} strokeWidth={strokeWidth} />
      {fill > 0 && (
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: fill >= 1 ? '100%' : '50%' }}>
          <Star size={size} className="fill-star text-ink" strokeWidth={strokeWidth} />
        </span>
      )}
    </span>
  )
}

/** 0.5 단위로 반올림한 값에서 i번째 별의 채움 정도 */
const fillOf = (half: number, i: number) => (half >= i ? 1 : half >= i - 0.5 ? 0.5 : 0)

/** 점수 표시 (0.5 단위로 반올림해 반 별까지) */
export function Stars({ value, size = 16, className }: { value: number | null; size?: number; className?: string }) {
  const half = value == null ? 0 : Math.round(value * 2) / 2
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={value == null ? '평가 없음' : `5점 중 ${value}점`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} fill={fillOf(half, i)} size={size} strokeWidth={2} />
      ))}
    </span>
  )
}

/** 같은 별을 다시 누르면 반 개(i → i-0.5), 한 번 더 누르면 다시 i */
export const nextOverall = (current: number | null, i: number) => (current === i ? i - 0.5 : i)

/** 종합 점수 입력 (별 0.5~5). 같은 별을 한 번 더 누르면 반 개 */
export function StarInput({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">
        종합 점수 <span className="text-danger">*</span>
      </legend>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChange(nextOverall(value, i))}
            aria-label={value === i ? `${i}점 (다시 누르면 ${i - 0.5}점)` : `${i}점`}
            aria-pressed={value != null && value >= i - 0.5}
            className="cursor-pointer rounded-lg p-1 focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-focus"
          >
            <StarIcon fill={fillOf(value ?? 0, i)} size={36} strokeWidth={1.75} />
          </button>
        ))}
        <span className="ml-1 min-w-8 font-pixel text-lg font-bold" aria-live="polite">
          {value != null ? value : ''}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">같은 별을 한 번 더 누르면 반 개가 돼요.</p>
    </fieldset>
  )
}
