import { useState } from 'react'
import { cn } from '@/client/lib/cn'
import { imageCandidates } from '@/shared/image'

/**
 * 음식 사진. 쇼핑몰 사진이 열리지 않으면 같은 사진의 다른 주소(네이버 pstatic)를 시도하고,
 * 그래도 깨지면 기본 그림으로 바꾼다
 */
export function FoodImg({ src, alt = '', className }: { src: string | null; alt?: string; className?: string }) {
  // src가 바뀌면 처음 주소부터 다시 시도
  const [failed, setFailed] = useState<{ src: string | null; count: number }>({ src, count: 0 })
  const count = failed.src === src ? failed.count : 0
  const urls = src?.startsWith('/') ? [src] : imageCandidates(src)
  const current = urls[count]
  if (!current) {
    return (
      <div className={cn('bg-dots flex items-center justify-center bg-surface-2 text-4xl', className)} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <span aria-hidden>🍽️</span>
      </div>
    )
  }
  return (
    <img
      src={current}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed({ src, count: count + 1 })}
      className={cn('object-cover', className)}
    />
  )
}

