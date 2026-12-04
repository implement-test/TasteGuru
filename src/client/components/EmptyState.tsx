import type { ReactNode } from 'react'

/** level: 페이지의 주 제목이면 1 (예: 404) */
export function EmptyState({ emoji, title, children, level = 2 }: { emoji: string; title: string; children?: ReactNode; level?: 1 | 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2'
  return (
    <div className="bg-dots flex flex-col items-center rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center">
      <div className="mb-3 text-5xl" aria-hidden>
        {emoji}
      </div>
      <Heading className="mb-2 text-lg">{title}</Heading>
      {children && <div className="max-w-sm text-muted">{children}</div>}
    </div>
  )
}
