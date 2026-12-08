import { useMutation, useQueryClient } from '@tanstack/react-query'
import { askConfirm, toast } from '@/client/components/Overlays'
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Star, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject, type UIEvent } from 'react'
import { Button } from '@/client/components/ui/button'
import { api, queryKeys, uploadImage } from '@/client/lib/api'
import { cn } from '@/client/lib/cn'
import { compressImage } from '@/client/lib/image'
import { MAX_IMAGES, type FoodDetail } from '@/shared/food'
import { FoodImg } from './FoodImage'

/** 옆으로 넘기는 사진 줄에서 지금 보이는 사진 번호 */
const indexOf = (e: UIEvent<HTMLElement>) => {
  const el = e.currentTarget
  return el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : 0
}

/** PC용 이전·다음 버튼 (휴대폰은 옆으로 밀어 넘긴다) */
function StripArrows({ strip, index, count, dark }: { strip: RefObject<HTMLDivElement | null>; index: number; count: number; dark?: boolean }) {
  if (count < 2) return null
  const go = (d: number) => strip.current?.scrollTo({ left: (index + d) * strip.current.clientWidth, behavior: 'smooth' })
  const cls = cn('absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border-2 md:flex', dark ? 'border-white/40 bg-black/60 text-white' : 'border-line bg-surface')
  return (
    <>
      {index > 0 && (
        <button type="button" onClick={() => go(-1)} aria-label="이전 사진" className={cn(cls, 'left-2')}>
          <ChevronLeft size={20} aria-hidden />
        </button>
      )}
      {index < count - 1 && (
        <button type="button" onClick={() => go(1)} aria-label="다음 사진" className={cn(cls, 'right-2')}>
          <ChevronRight size={20} aria-hidden />
        </button>
      )}
    </>
  )
}

function Dots({ count, index }: { count: number; index: number }) {
  if (count < 2) return null
  return (
    <div className="flex items-center justify-center gap-1.5" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn('size-2 rounded-full border border-line', i === index ? 'bg-ink' : 'bg-surface')} />
      ))}
    </div>
  )
}

/** 사진 크게 보기: 옆으로 넘기기, 두 손가락으로 확대, 대표 사진 지정·지우기 */
function Viewer({ food, start, onClose }: { food: FoodDetail; start: number; onClose: () => void }) {
  const qc = useQueryClient()
  const images = food.images
  const [index, setIndex] = useState(Math.min(start, images.length - 1))
  const strip = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.food(food.id) })
  const remove = useMutation({
    mutationFn: (imageId: string) => api<void>(`/api/foods/${food.id}/images/${imageId}`, { method: 'DELETE' }),
    onSuccess: () => toast('사진을 지웠어요'),
    onSettled: refresh,
  })
  const makePrimary = useMutation({
    mutationFn: (imageId: string) => api(`/api/foods/${food.id}/images/${imageId}/primary`, { method: 'POST' }),
    onSuccess: () => {
      setIndex(0)
      strip.current?.scrollTo({ left: 0 })
      toast('대표 사진으로 정했어요')
    },
    onSettled: refresh,
  })

  useLayoutEffect(() => {
    const el = strip.current
    if (el) el.scrollLeft = index * el.clientWidth
    // 처음 열 때만 위치를 맞춘다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  // 사진을 모두 지우면 닫는다
  useEffect(() => {
    if (!images.length) onClose()
  }, [images.length, onClose])

  const current = images[Math.min(index, images.length - 1)]
  if (!current) return null
  return (
    <div role="dialog" aria-modal="true" aria-label={`${food.name} 사진 크게 보기`} className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center gap-1 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <button ref={closeRef} type="button" onClick={onClose} aria-label="닫기" className="flex size-11 items-center justify-center rounded-xl">
          <X size={26} aria-hidden />
        </button>
        <p className="flex-1 text-sm" aria-live="polite">
          {index + 1} / {images.length}
        </p>
        {food.canEdit && index > 0 && (
          <button type="button" onClick={() => makePrimary.mutate(current.id)} disabled={makePrimary.isPending} className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold">
            <Star size={18} aria-hidden /> 대표 사진으로
          </button>
        )}
        {food.canEdit && (
          <button
            type="button"
            onClick={async () => (await askConfirm({ title: '이 사진을 지울까요?' })) && remove.mutate(current.id)}
            disabled={remove.isPending}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-[#ff9c94]"
          >
            <Trash2 size={18} aria-hidden /> 지우기
          </button>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1">
      <div ref={strip} onScroll={(e) => setIndex(indexOf(e))} className="scroll-row flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto">
        {images.map((img, i) => (
          <div key={img.id} className="flex h-full w-full shrink-0 snap-center items-center justify-center p-2">
            <FoodImg src={img.src} alt={`${food.name} 사진 ${i + 1}`} fit="contain" backdrop={false} className="h-full w-full" />
          </div>
        ))}
      </div>
      <StripArrows strip={strip} index={index} count={images.length} dark />
      </div>
      <p className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs text-white/70">옆으로 넘기면 다음 사진, 두 손가락으로 벌리면 확대돼요</p>
      {(remove.isError || makePrimary.isError) && (
        <p role="alert" className="pb-4 text-center text-sm text-[#ff9c94]">
          사진을 처리하지 못했어요.
        </p>
      )}
    </div>
  )
}

export function Gallery({ food, viewer, setViewer }: { food: FoodDetail; viewer: number | null; setViewer: (i: number | null) => void }) {
  const qc = useQueryClient()
  const [index, setIndex] = useState(0)
  const strip = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const images = food.images
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.food(food.id) })
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) await uploadImage(food.id, await compressImage(f))
    },
    onSuccess: (_, files) => toast(files.length > 1 ? `사진 ${files.length}장을 올렸어요` : '사진을 올렸어요'),
    onSettled: refresh,
  })
  const canAdd = images.length < MAX_IMAGES
  const closeViewer = useCallback(() => setViewer(null), [setViewer])
  const onFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []).slice(0, MAX_IMAGES - images.length)
    if (files.length) upload.mutate(files)
  }

  return (
    <div className="space-y-2">
      {images.length ? (
        <>
          <div className="relative">
            <div ref={strip} onScroll={(e) => setIndex(indexOf(e))} className="scroll-row flex snap-x snap-mandatory overflow-x-auto rounded-2xl border-2 border-line shadow-retro">
              {images.map((img, i) => (
                <button key={img.id} type="button" onClick={() => setViewer(i)} aria-label={`사진 ${i + 1} 크게 보기`} className="w-full shrink-0 snap-center">
                  <FoodImg src={img.src} alt={`${food.name} 사진 ${i + 1}`} fit="contain" className="aspect-[4/3] w-full" />
                </button>
              ))}
            </div>
            {images.length > 1 && (
              <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white" aria-hidden>
                {index + 1}/{images.length}
              </span>
            )}
            <StripArrows strip={strip} index={index} count={images.length} />
          </div>
          <Dots count={images.length} index={index} />
          {canAdd && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => cameraInput.current?.click()} disabled={upload.isPending}>
                <Camera size={16} aria-hidden /> {upload.isPending ? '올리는 중…' : '카메라 촬영'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()} disabled={upload.isPending}>
                <ImagePlus size={16} aria-hidden /> 사진 추가
              </Button>
            </div>
          )}
        </>
      ) : (
        // 사진이 없으면 빈 자리 안에서 바로 찍거나 고른다
        <div className="bg-dots flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface-2 p-4">
          <p className="text-sm text-muted">{upload.isPending ? '사진을 올리는 중…' : '아직 사진이 없어요'}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => cameraInput.current?.click()} disabled={upload.isPending}>
              <Camera size={18} aria-hidden /> 사진 찍기
            </Button>
            <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={upload.isPending}>
              <ImagePlus size={18} aria-hidden /> 앨범에서 고르기
            </Button>
          </div>
        </div>
      )}
      {upload.isError && (
        <p role="alert" className="text-sm text-danger">
          {upload.error instanceof Error ? upload.error.message : '사진을 올리지 못했어요.'}
        </p>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        aria-label="사진 파일 고르기"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="카메라로 사진 찍기"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onFiles(e.target.files)
          e.target.value = ''
        }}
      />
      {viewer != null && images.length > 0 && <Viewer food={food} start={viewer} onClose={closeViewer} />}
    </div>
  )
}
