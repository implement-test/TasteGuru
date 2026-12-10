import { Info } from 'lucide-react'
import { useId, useState } from 'react'
import { cn } from '@/client/lib/cn'
import type { TasteAttribute } from '@/shared/food'

const LEVELS = [null, 0, 1, 2, 3, 4, 5] as const

/** 맛 강도 입력: '–'(안 매김) 또는 0~5 */
export function IntensityInput({
  attribute,
  anchors = [],
  value,
  onChange,
}: {
  attribute: TasteAttribute
  /** 우리 집 기준 음식 (단계별 하나) */
  anchors?: { level: number; name: string }[]
  value: number | null
  onChange: (v: number | null) => void
}) {
  const name = useId()
  const guideId = `${name}-guide`
  const anchorId = `${name}-anchors`
  // '0 … · 5 …'처럼 뻔한 설명과 우리 집 기준 음식은 ⓘ를 눌러야 보이고, 매운맛처럼 기준이 특이한 설명은 늘 보인다
  const plainGuide = !!attribute.guide?.startsWith('0 ')
  const hasInfo = (!!attribute.guide && plainGuide) || anchors.length > 0
  const [showGuide, setShowGuide] = useState(false)
  const describedBy = [attribute.guide && (!plainGuide || showGuide) ? guideId : '', showGuide && anchors.length ? anchorId : ''].filter(Boolean).join(' ')
  return (
    <fieldset aria-describedby={describedBy || undefined}>
      <legend className="mb-1.5 flex w-full items-center gap-2 font-semibold">
        <span aria-hidden>{attribute.emoji}</span>
        {attribute.name}
        {hasInfo && (
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            aria-label={`${attribute.name} 기준 ${showGuide ? '숨기기' : '보기'}`}
            className="-my-2 ml-auto flex size-10 items-center justify-center rounded-full font-normal text-muted"
          >
            <Info size={18} aria-hidden />
          </button>
        )}
      </legend>
      {attribute.guide && (!plainGuide || showGuide) && (
        <p id={guideId} className="mb-1.5 text-[max(0.8125rem,13px)] leading-snug text-muted">
          {attribute.guide}
        </p>
      )}
      {showGuide && anchors.length > 0 && (
        <p id={anchorId} className="mb-1.5 text-[max(0.8125rem,13px)] leading-snug text-muted">
          <span className="font-semibold text-ink">우리 집 기준</span>{' '}
          {anchors.map((x, i) => (
            <span key={x.level}>
              {i > 0 && ' · '}
              {x.level} ≈ {x.name}
            </span>
          ))}
        </p>
      )}
      <div className="grid grid-cols-7 gap-1">
        {LEVELS.map((lv) => (
          <label
            key={String(lv)}
            className={cn(
              'flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg border-2 border-line text-sm font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-focus',
              value === lv ? (lv === null ? 'bg-surface-2' : 'bg-primary shadow-retro-sm') : 'bg-surface',
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={value === lv} onChange={() => onChange(lv)} />
            {lv === null ? <span aria-label="안 매김">–</span> : lv}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
