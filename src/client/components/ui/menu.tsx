import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { cn } from '@/client/lib/cn'

export interface MenuItem {
  label: string
  icon?: LucideIcon
  onSelect?: () => void
  to?: string
  danger?: boolean
  disabled?: boolean
}

/** '⋯' 버튼을 누르면 아래로 펼쳐지는 메뉴 (바깥을 누르거나 Esc로 닫힘) */
export function Menu({ items, label = '더 보기', className }: { items: MenuItem[]; label?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const visible = items.filter(Boolean)
  if (!visible.length) return null
  const itemClass = (danger?: boolean) =>
    cn('flex min-h-12 w-full items-center gap-3 px-4 text-left font-medium no-underline disabled:opacity-50', danger ? 'text-danger' : 'text-ink', 'hover:bg-surface-2')
  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex size-11 items-center justify-center rounded-xl text-ink"
      >
        <MoreHorizontal size={24} aria-hidden />
      </button>
      {open && (
        <div id={id} role="menu" className="absolute top-full right-0 z-30 mt-1 min-w-48 overflow-hidden rounded-xl border-2 border-line bg-surface py-1 shadow-retro">
          {visible.map((it) =>
            it.to ? (
              <Link key={it.label} role="menuitem" to={it.to} className={itemClass(it.danger)} onClick={() => setOpen(false)}>
                {it.icon && <it.icon size={18} aria-hidden />}
                {it.label}
              </Link>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                className={itemClass(it.danger)}
                onClick={() => {
                  setOpen(false)
                  it.onSelect?.()
                }}
              >
                {it.icon && <it.icon size={18} aria-hidden />}
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
