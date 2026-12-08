import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Link2, PencilLine, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { emptyFields, FoodFields, toFoodBody, type FoodFieldValues } from '@/client/components/food/FoodFields'
import { FoodImg } from '@/client/components/food/FoodImage'
import { TagPicker } from '@/client/components/tag/TagPicker'
import { Button } from '@/client/components/ui/button'
import { Card } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { Segmented } from '@/client/components/ui/segmented'
import { api, HttpError, queryKeys, uploadImage, useConfig } from '@/client/lib/api'
import { cn } from '@/client/lib/cn'
import { compressImage, firstLoadableImage } from '@/client/lib/image'
import { FOOD_KIND_LABEL, MAX_IMAGES, validateFoodInput, type FoodKind, type ImportedProduct, type ProductCandidate, type ProductSearchResponse } from '@/shared/food'
import { imageCandidates } from '@/shared/image'

type Mode = 'url' | 'manual' | 'search'

interface Photo {
  key: string
  /** 쇼핑몰 이미지 주소 또는 미리보기용 object URL */
  src: string
  file?: File
  /** 상품 검색에서 고른 사진 (다른 후보를 고르면 바뀐다) */
  fromSearch?: boolean
}

const KIND_OPTIONS = (Object.keys(FOOD_KIND_LABEL) as FoodKind[]).map((value) => ({ value, label: FOOD_KIND_LABEL[value] }))

function useSimilarFoods(name: string) {
  const [debounced, setDebounced] = useState(name)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(name.trim()), 400)
    return () => clearTimeout(t)
  }, [name])
  return useQuery({
    queryKey: ['foods-similar', debounced],
    queryFn: () => api<{ id: string; name: string; brand: string | null; storeName: string | null }[]>(`/api/foods-similar?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
  })
}

function ModeTabs({ mode, onChange, kind, searchEnabled }: { mode: Mode; onChange: (m: Mode) => void; kind: FoodKind; searchEnabled: boolean }) {
  const tabs: { id: Mode; label: string; icon: typeof Link2; disabled?: boolean; note?: string }[] = [
    { id: 'search', label: '네이버 검색', icon: Search, disabled: !searchEnabled, note: searchEnabled ? undefined : '준비 중' },
    { id: 'url', label: '링크 붙여넣기', icon: Link2, disabled: kind === 'delivery', note: kind === 'delivery' ? '배달/외식은 직접 입력해 주세요' : undefined },
    { id: 'manual', label: '직접 입력', icon: PencilLine },
  ]
  return (
    <div role="tablist" aria-label="입력 방법" className="grid grid-cols-3 gap-2">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={mode === t.id}
          disabled={t.disabled}
          onClick={() => onChange(t.id)}
          className={cn(
            'flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-line px-2 text-sm font-semibold disabled:opacity-50',
            mode === t.id ? 'bg-primary shadow-retro-sm' : 'bg-surface',
          )}
        >
          <t.icon size={20} aria-hidden />
          {t.label}
          {t.note && <span className="text-xs font-normal text-muted">{t.note}</span>}
        </button>
      ))}
    </div>
  )
}

export function FoodNewPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  // 묶음 비교에서 "새로 등록해서 넣기"로 온 경우
  const [searchParams] = useSearchParams()
  const compareId = searchParams.get('compare')
  const compareTitle = (useLocation().state as { comparisonTitle?: string } | null)?.comparisonTitle
  const { data: config } = useConfig()
  const [kind, setKind] = useState<FoodKind>('product')
  // 기본은 네이버 검색. 검색을 쓸 수 없으면 링크 붙여넣기
  const [chosenMode, setMode] = useState<Mode | null>(null)
  const searchEnabled = !!config?.productSearch.enabled
  const mode: Mode = chosenMode ?? (config && !searchEnabled ? 'url' : 'search')
  const [link, setLink] = useState('')
  const [imported, setImported] = useState<ImportedProduct | null>(null)
  const [searchQ, setSearchQ] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [picked, setPicked] = useState<ProductCandidate | null>(null)
  const [fields, setFields] = useState<FoodFieldValues>(emptyFields)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [tagIds, setTagIds] = useState<string[]>([])
  const [formError, setFormError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const similar = useSimilarFoods(fields.name)

  // 화면을 떠날 때 미리보기용 object URL 해제
  const photosRef = useRef(photos)
  photosRef.current = photos
  useEffect(() => () => photosRef.current.forEach((p) => p.file && URL.revokeObjectURL(p.src)), [])

  const changeKind = (k: FoodKind) => {
    setKind(k)
    if (k === 'delivery' && mode === 'url') setMode('manual')
  }

  const importUrl = useMutation({
    mutationFn: (url: string) => api<ImportedProduct>('/api/import/url', { method: 'POST', body: JSON.stringify({ url }) }),
    onSuccess: (p) => {
      setImported(p)
      setFields({ ...emptyFields, name: p.name ?? '', brand: p.brand ?? '', storeName: '' })
      setPhotos((prev) => (p.image && !prev.some((x) => x.src === p.image) ? [{ key: p.image, src: p.image }, ...prev].slice(0, MAX_IMAGES) : prev))
    },
  })

  const searchProducts = useInfiniteQuery({
    queryKey: ['import-search', searchTerm],
    queryFn: ({ pageParam }) => api<ProductSearchResponse>(`/api/import/search?q=${encodeURIComponent(searchTerm)}&page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !!searchTerm,
    staleTime: Infinity,
    retry: false,
  })

  // 고른 후보 사진이 브라우저에서 열리는지 확인하고, 안 열리면 대체 주소·미리보기 사진으로 저장
  const [photoCheck, setPhotoCheck] = useState<'idle' | 'checking' | 'failed'>('idle')
  const pickSeq = useRef(0)
  const pickCandidate = async (c: ProductCandidate) => {
    setPicked(c)
    setFields((prev) => ({ ...prev, name: c.name, brand: c.brand ?? prev.brand }))
    const seq = ++pickSeq.current
    setPhotoCheck('checking')
    const src = await firstLoadableImage(imageCandidates(c.image, c.thumbnail))
    if (seq !== pickSeq.current) return
    setPhotoCheck(src ? 'idle' : 'failed')
    // 이전에 고른 후보 사진은 빼고 새로 고른 사진을 대표로
    setPhotos((prev) => {
      const rest = prev.filter((x) => !x.fromSearch && x.src !== src)
      return src ? [{ key: `search:${src}`, src, fromSearch: true }, ...rest].slice(0, MAX_IMAGES) : rest
    })
  }

  const addFiles = (files: FileList | null) => {
    if (!files) return
    const room = MAX_IMAGES - photos.length
    const picked = Array.from(files).slice(0, room)
    setPhotos((prev) => [...prev, ...picked.map((file) => ({ key: crypto.randomUUID(), src: URL.createObjectURL(file), file }))])
    if (files.length > room) setFormError(`사진은 ${MAX_IMAGES}장까지 넣을 수 있어요.`)
  }

  const removePhoto = (key: string) =>
    setPhotos((prev) => {
      const p = prev.find((x) => x.key === key)
      if (p?.file) URL.revokeObjectURL(p.src)
      return prev.filter((x) => x.key !== key)
    })

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        ...toFoodBody(kind, fields),
        source: mode === 'search' && picked ? 'api' : imported ? 'url' : 'manual',
        externalImages: photos.filter((p) => !p.file).map((p) => p.src),
        tagIds,
      }
      const check = validateFoodInput(body)
      if (!check.ok) throw new Error(check.message)
      const { id } = await api<{ id: string }>('/api/foods', { method: 'POST', body: JSON.stringify(body) })
      let failed = 0
      for (const p of photos.filter((x) => x.file)) {
        try {
          await uploadImage(id, await compressImage(p.file!))
        } catch {
          failed++
        }
      }
      let addedTo: string | null = null
      if (compareId) {
        try {
          await api(`/api/comparisons/${compareId}/items`, { method: 'POST', body: JSON.stringify({ foodId: id }) })
          addedTo = compareId
        } catch {
          // 묶음에 못 넣어도 음식 등록은 끝났으므로 계속 진행
        }
      }
      return { id, failed, addedTo }
    },
    onSuccess: ({ id, failed, addedTo }) => {
      qc.invalidateQueries({ queryKey: queryKeys.foods })
      if (addedTo) {
        qc.invalidateQueries({ queryKey: queryKeys.comparison(addedTo) })
        qc.invalidateQueries({ queryKey: queryKeys.comparisons })
      }
      if (tagIds.length) qc.invalidateQueries({ queryKey: queryKeys.tags })
      navigate(`/foods/${id}?rate=1`, { state: { uploadFailed: failed, comparison: addedTo ? { id: addedTo, title: compareTitle ?? '묶음' } : undefined } })
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : '저장하지 못했어요.'),
  })

  const onImport = (e: FormEvent) => {
    e.preventDefault()
    if (link.trim()) importUrl.mutate(link.trim())
  }
  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = searchQ.trim()
    if (!q) return
    if (q === searchTerm) void searchProducts.refetch()
    else setSearchTerm(q)
  }
  const onSave = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    save.mutate()
  }

  const searchError = searchProducts.isError && !searchProducts.data
  const showForm = mode === 'manual' || (mode === 'url' && (imported || importUrl.isError)) || (mode === 'search' && (picked || searchError))
  const searchPages = dedupePages(searchProducts.data?.pages)
  const candidates = searchProducts.data ? searchPages.flat() : undefined

  return (
    <>
      <h1 className="mb-6 text-2xl max-md:sr-only">음식 추가</h1>
      {compareId && (
        <p className="-mt-3 mb-5 rounded-xl border-2 border-line bg-lavender p-3 text-sm" role="note">
          저장하면 ‘{compareTitle ?? '묶음'}’에 바로 넣어요. <Link to={`/compare/${compareId}`}>묶음으로 돌아가기</Link>
        </p>
      )}
      <div className="space-y-5">
        <Card className="space-y-5">
          <Segmented legend="어떤 음식인가요?" value={kind} options={KIND_OPTIONS} onChange={changeKind} />
          <ModeTabs mode={mode} onChange={setMode} kind={kind} searchEnabled={searchEnabled} />

          {mode === 'url' && (
            <form onSubmit={onImport} className="space-y-2">
              <label htmlFor="import-url" className="block font-semibold">
                상품 링크
              </label>
              <div className="flex gap-2">
                <Input
                  id="import-url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="쇼핑몰 상품 페이지 주소를 붙여넣어 주세요"
                  inputMode="url"
                  aria-describedby="import-help"
                />
                <Button type="submit" disabled={!link.trim() || importUrl.isPending}>
                  {importUrl.isPending ? '가져오는 중…' : '가져오기'}
                </Button>
              </div>
              <p id="import-help" className="text-sm text-muted" aria-live="polite">
                {importUrl.isError ? (
                  <span className="text-danger">{importUrl.error instanceof HttpError ? importUrl.error.message : '가져오지 못했어요. 직접 입력해 주세요.'}</span>
                ) : imported ? (
                  `${imported.siteName ?? '쇼핑몰'}에서 가져왔어요. 내용을 확인하고 고쳐 주세요.`
                ) : (
                  '컬리·11번가 등에서 이름·사진·가격을 자동으로 채워요. 쿠팡·네이버 스마트스토어는 직접 입력해 주세요.'
                )}
              </p>
            </form>
          )}

          {mode === 'search' && (
            <div className="space-y-3">
              <form onSubmit={onSearch} className="space-y-2">
                <label htmlFor="product-search" className="block font-semibold">
                  상품 이름
                </label>
                <div className="flex gap-2">
                  <Input
                    id="product-search"
                    type="search"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="예: 신라면, 비비고 왕교자"
                    maxLength={50}
                    aria-describedby="search-help"
                  />
                  <Button type="submit" disabled={!searchQ.trim() || searchProducts.isLoading}>
                    {searchProducts.isLoading ? '찾는 중…' : '검색'}
                  </Button>
                </div>
                <p id="search-help" className="text-sm text-muted" aria-live="polite">
                  {searchError ? (
                    <span className="text-danger">{searchProducts.error instanceof HttpError ? searchProducts.error.message : '검색하지 못했어요. 직접 입력해 주세요.'}</span>
                  ) : candidates && !candidates.length ? (
                    '검색 결과가 없어요. 다른 이름으로 찾거나 직접 입력해 주세요.'
                  ) : picked && photoCheck === 'checking' ? (
                    '사진을 확인하는 중이에요…'
                  ) : picked && photoCheck === 'failed' ? (
                    <span className="text-danger">이 사진은 불러올 수 없어요. 다른 사진을 고르거나 직접 올려 주세요.</span>
                  ) : picked ? (
                    '사진과 이름을 채웠어요. 내용을 확인하고 가격·브랜드는 직접 입력해 주세요.'
                  ) : candidates ? (
                    '맞는 상품 사진을 골라 주세요. 옆으로 넘기면 더 많은 결과를 볼 수 있어요.'
                  ) : (
                    `${config?.productSearch.label ?? '검색'}으로 상품 사진과 이름을 찾아요.`
                  )}
                </p>
              </form>
              {!!candidates?.length && (
                <CandidateSlides
                  pages={searchPages}
                  pickedImage={picked?.image ?? null}
                  onPick={pickCandidate}
                  hasMore={!!searchProducts.hasNextPage}
                  loadingMore={searchProducts.isFetchingNextPage}
                  loadMoreFailed={searchProducts.isFetchNextPageError}
                  onLoadMore={() => void searchProducts.fetchNextPage()}
                />
              )}
            </div>
          )}
        </Card>

        {showForm && (
          <form onSubmit={onSave} noValidate>
            <Card className="space-y-5">
              <FoodFields kind={kind} values={fields} onChange={setFields} />

              {!!similar.data?.length && (
                <div className="rounded-xl border-2 border-line bg-butter p-3 text-sm" role="note">
                  <p className="mb-1 font-semibold">이미 등록된 음식일 수 있어요</p>
                  <ul className="list-disc pl-5">
                    {similar.data.map((s) => (
                      <li key={s.id}>
                        <Link to={`/foods/${s.id}`}>
                          {s.name}
                          {s.brand || s.storeName ? ` · ${s.brand ?? s.storeName}` : ''}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <fieldset>
                <legend className="mb-2 font-semibold">
                  사진 <span className="font-normal text-muted">({photos.length}/{MAX_IMAGES}, 첫 번째가 대표)</span>
                </legend>
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {photos.map((p, i) => (
                    <li key={p.key} className="relative">
                      <FoodImg src={p.src} alt={`사진 ${i + 1}`} className="aspect-square w-full rounded-xl border-2 border-line" />
                      <button
                        type="button"
                        onClick={() => removePhoto(p.key)}
                        className="absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full border-2 border-line bg-surface"
                        aria-label={`사진 ${i + 1} 빼기`}
                      >
                        <X size={16} aria-hidden />
                      </button>
                    </li>
                  ))}
                  {photos.length < MAX_IMAGES && (
                    <>
                      <li>
                        <button
                          type="button"
                          onClick={() => cameraInput.current?.click()}
                          className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-surface-2 text-sm"
                        >
                          <Camera size={24} aria-hidden />
                          카메라 촬영
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          onClick={() => fileInput.current?.click()}
                          className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-surface-2 text-sm"
                        >
                          <ImagePlus size={24} aria-hidden />
                          사진 추가
                        </button>
                      </li>
                    </>
                  )}
                </ul>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  multiple
                  aria-label="사진 파일 고르기"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    addFiles(e.target.files)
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
                    addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </fieldset>

              <TagPicker value={tagIds} onChange={setTagIds} legend="태그 (선택)" />

              {formError && (
                <p role="alert" className="rounded-xl border-2 border-line bg-peach p-3 text-sm">
                  {formError}
                </p>
              )}
              <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
                {save.isPending ? '저장하는 중…' : '저장하고 평가하기'}
              </Button>
            </Card>
          </form>
        )}
      </div>
    </>
  )
}

/** 여러 쪽의 검색 결과에서 앞쪽에 이미 나온 사진을 뺀다 */
function dedupePages(pages: ProductSearchResponse[] | undefined): ProductCandidate[][] {
  const seen = new Set<string>()
  return (pages ?? []).map((p) =>
    p.items.filter((c) => {
      const k = c.image ?? c.thumbnail ?? c.name
      if (seen.has(k)) return false
      seen.add(k)
      return true
    }),
  )
}

/** 검색 결과를 한 쪽(12개)씩 옆으로 넘기는 슬라이드. 마지막 쪽에서 넘기면 다음 결과를 불러온다 */
function CandidateSlides({
  pages,
  pickedImage,
  onPick,
  hasMore,
  loadingMore,
  loadMoreFailed,
  onLoadMore,
}: {
  pages: ProductCandidate[][]
  pickedImage: string | null
  onPick: (c: ProductCandidate) => void
  hasMore: boolean
  loadingMore: boolean
  loadMoreFailed: boolean
  onLoadMore: () => void
}) {
  const [slide, setSlide] = useState(0)
  // 다음 쪽을 불러오는 중에 "다음"을 누르면, 다 불러온 뒤 그 쪽으로 넘어간다
  const [wantSlide, setWantSlide] = useState<number | null>(null)
  const touchX = useRef<number | null>(null)

  // 새 검색이면 첫 쪽으로
  const firstKey = pages[0]?.[0]?.image ?? ''
  useEffect(() => {
    setSlide(0)
    setWantSlide(null)
  }, [firstKey])

  useEffect(() => {
    if (wantSlide != null && wantSlide < pages.length) {
      setSlide(wantSlide)
      setWantSlide(null)
    } else if (wantSlide != null && !hasMore) setWantSlide(null)
  }, [wantSlide, pages.length, hasMore])

  const canNext = slide < pages.length - 1 || hasMore
  const next = () => {
    if (slide < pages.length - 1) setSlide(slide + 1)
    else if (hasMore && !loadingMore) {
      setWantSlide(slide + 1)
      onLoadMore()
    }
  }
  const prev = () => setSlide((s) => Math.max(0, s - 1))

  const waiting = wantSlide != null && loadingMore

  return (
    <div className="space-y-2">
      <div
        className="overflow-hidden"
        role="region"
        aria-label="검색 결과"
        aria-roledescription="슬라이드"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current == null) return
          const dx = e.changedTouches[0].clientX - touchX.current
          touchX.current = null
          if (dx < -40) next()
          else if (dx > 40) prev()
        }}
      >
        <div className="flex transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${slide * 100}%)` }}>
          {pages.map((items, pi) => (
            <ul
              key={pi}
              className="grid w-full shrink-0 auto-rows-min grid-cols-3 gap-2 px-0.5 pb-1 sm:grid-cols-4"
              aria-label={`${pi + 1}쪽`}
              aria-hidden={pi !== slide}
              inert={pi !== slide}
            >
              {items.map((c, i) => {
                const selected = pickedImage === c.image
                return (
                  <li key={c.image ?? i}>
                    <button
                      type="button"
                      onClick={() => onPick(c)}
                      aria-pressed={selected}
                      className={cn(
                        'flex h-full w-full flex-col gap-1 rounded-xl border-2 border-line p-1 text-left text-xs',
                        selected ? 'bg-primary shadow-retro-sm' : 'bg-surface',
                      )}
                    >
                      <FoodImg src={c.thumbnail ?? c.image} alt="" className="aspect-square w-full rounded-lg" />
                      <span className="line-clamp-2">{c.name || '이름 없음'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ))}
        </div>
      </div>
      {loadMoreFailed && <p className="text-center text-sm text-danger">다음 결과를 불러오지 못했어요. ‘다음’을 다시 눌러 주세요.</p>}
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="secondary" onClick={prev} disabled={slide <= 0} aria-label="이전 결과">
          <ChevronLeft size={18} aria-hidden />
          이전
        </Button>
        <span className="text-sm text-muted" aria-live="polite">
          {waiting ? '불러오는 중…' : `${slide + 1} / ${pages.length}${hasMore ? '+' : ''}쪽`}
        </span>
        <Button size="sm" variant="secondary" onClick={next} disabled={!canNext || waiting} aria-label="다음 결과">
          다음
          <ChevronRight size={18} aria-hidden />
        </Button>
      </div>
    </div>
  )
}
