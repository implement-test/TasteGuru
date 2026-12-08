import type { ReactNode } from 'react'
import { cn } from '@/client/lib/cn'

/** 불러오는 동안 보여 주는 회색 자리 (내용이 오면 같은 자리에 들어가 화면이 덜컥이지 않는다) */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block animate-pulse rounded-lg bg-line/10', className)} />
}

function Loading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">불러오는 중</span>
      {children}
    </div>
  )
}

/** 홈 카드·목록 자리 */
export function FoodListSkeleton({ view = 'grid', count = 6 }: { view?: 'grid' | 'list'; count?: number }) {
  if (view === 'list') {
    return (
      <Loading className="space-y-2">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-2xl border-2 border-line/20 bg-surface p-2">
            <Bone className="size-18 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Bone className="h-4 w-3/4" />
              <Bone className="h-3 w-1/2" />
              <Bone className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </Loading>
    )
  }
  return (
    <Loading className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border-2 border-line/20 bg-surface">
          <Bone className="aspect-[4/3] w-full rounded-none" />
          <div className="space-y-2 p-2.5">
            <Bone className="h-4 w-4/5" />
            <Bone className="h-3 w-1/2" />
            <Bone className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </Loading>
  )
}

/** 음식·묶음 상세 자리 */
export function DetailSkeleton() {
  return (
    <Loading className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Bone className="aspect-[4/3] w-full rounded-2xl" />
        <div className="space-y-3">
          <Bone className="h-5 w-16 rounded-full" />
          <Bone className="h-7 w-4/5" />
          <Bone className="h-5 w-1/3" />
          <Bone className="h-5 w-1/2" />
        </div>
      </div>
      <Bone className="h-48 w-full rounded-2xl" />
      <Bone className="h-32 w-full rounded-2xl" />
    </Loading>
  )
}

/** 세로로 쌓이는 카드 목록 자리 (내 평가, 묶음 목록) */
export function StackSkeleton({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <Loading className={cn('space-y-3', className)}>
      {Array.from({ length: count }, (_, i) => (
        <Bone key={i} className="h-28 w-full rounded-2xl" />
      ))}
    </Loading>
  )
}
