import type { ButtonHTMLAttributes, CSSProperties } from 'react'
import { cn } from '@/client/lib/cn'
import { isTagPaletteColor, readableInk, type Tag, type TagColor, type TagPaletteColor } from '@/shared/food'

export const TAG_BG: Record<TagPaletteColor, string> = {
  mint: 'bg-mint',
  peach: 'bg-peach',
  lavender: 'bg-lavender',
  butter: 'bg-butter',
  pink: 'bg-pink',
  plain: 'bg-surface-2',
}

/** 태그 색 → 배경 클래스 또는 직접 고른 색(배경 + 대비 맞춘 글자색) */
export function tagColorProps(color: TagColor): {
  className: string
  style?: CSSProperties
} {
  if (isTagPaletteColor(color)) return { className: cn(TAG_BG[color], 'text-ink') }
  return {
    className: '',
    style: { backgroundColor: color, color: readableInk(color) },
  }
}

/** 보기용 태그 */
export function TagChip({ tag, className }: { tag: Pick<Tag, 'name' | 'color'>; className?: string }) {
  const c = tagColorProps(tag.color)
  return (
    <span style={c.style} className={cn('inline-flex max-w-full items-center rounded-full border-2 border-line px-2 py-0.5 text-xs font-semibold', c.className, className)}>
      <span className="min-w-0 truncate">#{tag.name}</span>
    </span>
  )
}

/** 켜고 끄는 태그 버튼 (선택하면 진하게 + 체크) */
export function TagToggle({
  tag,
  pressed,
  className,
  style,
  ...props
}: {
  tag: Pick<Tag, 'name' | 'color'>
  pressed: boolean
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const c = tagColorProps(tag.color)
  return (
    <button
      type="button"
      aria-pressed={pressed}
      style={pressed ? { ...c.style, ...style } : style}
      className={cn(
        'inline-flex min-h-10 max-w-full shrink-0 items-center gap-1 rounded-full border-2 border-line px-3 text-sm font-medium',
        pressed ? cn(c.className, 'font-bold shadow-retro-sm') : 'border-dashed bg-surface text-ink',
        className,
      )}
      {...props}
    >
      {pressed && <span aria-hidden>✓</span>}
      <span className="min-w-0 truncate">#{tag.name}</span>
    </button>
  )
}
