import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/client/lib/cn'
import type { Tag, TagColor } from '@/shared/food'

export const TAG_BG: Record<TagColor, string> = {
  mint: 'bg-mint',
  peach: 'bg-peach',
  lavender: 'bg-lavender',
  butter: 'bg-butter',
  pink: 'bg-pink',
  plain: 'bg-surface-2',
}

/** 보기용 태그 */
export function TagChip({ tag, className }: { tag: Pick<Tag, 'name' | 'color'>; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center rounded-full border-2 border-line px-2 py-0.5 text-xs font-semibold text-ink', TAG_BG[tag.color], className)}>
      <span className="min-w-0 truncate">#{tag.name}</span>
    </span>
  )
}

/** 켜고 끄는 태그 버튼 (선택하면 진하게 + 체크) */
export function TagToggle({ tag, pressed, className, ...props }: { tag: Pick<Tag, 'name' | 'color'>; pressed: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'inline-flex min-h-10 max-w-full shrink-0 items-center gap-1 rounded-full border-2 border-line px-3 text-sm font-medium text-ink',
        pressed ? cn(TAG_BG[tag.color], 'font-bold shadow-retro-sm') : 'border-dashed bg-surface',
        className,
      )}
      {...props}
    >
      {pressed && <span aria-hidden>✓</span>}
      <span className="min-w-0 truncate">#{tag.name}</span>
    </button>
  )
}
