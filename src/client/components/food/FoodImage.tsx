import { useState } from 'react'
import { cn } from '@/client/lib/cn'
import { isCutoutImage } from '@/client/lib/image'
import { imageCandidates } from '@/shared/image'

/**
 * 음식 사진. 쇼핑몰 사진이 열리지 않으면 같은 사진의 다른 주소(네이버 pstatic)를 시도하고,
 * 그래도 깨지면 기본 그림으로 바꾼다.
 * fit='contain'이면 사진 전체가 잘리지 않게 축소하고, 남는 자리는 같은 사진을 흐리게 깔아 채운다.
 * 배경을 지운 사진(투명 PNG)은 어디서든 자르지 않고 은은한 바탕 위에 여백을 두고 보여 준다
 */
export function FoodImg({
  src,
  alt = '',
  className,
  fit = 'cover',
  backdrop = true,
}: {
  src: string | null
  alt?: string
  className?: string
  fit?: 'cover' | 'contain'
  /** contain일 때 남는 자리를 흐린 사진으로 채울지 (크게 보기 화면에서는 끈다) */
  backdrop?: boolean
}) {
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
  const onError = () => setFailed({ src, count: count + 1 })
  if (isCutoutImage(current)) {
    return (
      <div className={cn('overflow-hidden bg-surface-2', className)}>
        <img src={current} alt={alt} loading="lazy" onError={onError} className="size-full object-contain p-[6%]" />
      </div>
    )
  }
  if (fit === 'contain') {
    return (
      <div className={cn('relative overflow-hidden', backdrop && 'bg-surface-2', className)}>
        {backdrop && <img src={current} alt="" aria-hidden loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl" />}
        <img src={current} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={onError} className="relative size-full object-contain" />
      </div>
    )
  }
  return <img src={current} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={onError} className={cn('object-cover', className)} />
}

