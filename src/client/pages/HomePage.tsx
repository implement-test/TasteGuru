import { ChevronDown, LayoutGrid, List, Plus, Search, X } from 'lucide-react'
import { FoodListSkeleton } from '@/client/components/Skeleton'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/client/components/EmptyState'
import { FoodCard, FoodRow } from '@/client/components/food/FoodCard'
import { Button } from '@/client/components/ui/button'
import { Input } from '@/client/components/ui/input'
import { tagColorProps, TagToggle } from '@/client/components/tag/TagChip'
import { useFoods, useTags } from '@/client/lib/api'
import { cn } from '@/client/lib/cn'
import { FOOD_KIND_LABEL, isFoodKind, type FoodKind } from '@/shared/food'

const KINDS: ('' | FoodKind)[] = ['', 'product', 'meal_kit', 'delivery']

type View = 'grid' | 'list'
const VIEW_KEY = 'tg-home-view'
const readView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'
  } catch {
    return 'grid'
  }
}

const chip = 'min-h-10 shrink-0 rounded-full border-2 border-line px-3 text-sm font-medium whitespace-nowrap'

export function HomePage() {
  // 검색 조건은 주소에 남겨 뒤로 가기·새로고침에도 유지
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const kindParam = params.get('kind')
  const kind = isFoodKind(kindParam) ? kindParam : ''
  const sort = params.get('sort') === 'top' ? 'top' : 'recent'
  const tag = params.get('tag') ?? ''
  const unrated = params.get('unrated') === '1'
  const { data: foods, isPending, isError } = useFoods({ q: q.trim(), kind, sort, tag, unrated })
  const { data: tags } = useTags()
  // 쓰인 태그만 필터에 보여 준다 (지금 고른 태그는 항상)
  const tagOptions = (tags ?? []).filter((t) => t.foodCount > 0 || t.id === tag)
  const selectedTag = tag ? tagOptions.find((t) => t.id === tag) : undefined
  const [tagsOpen, setTagsOpen] = useState(false)

  // 검색칸은 자체 상태로 두고 주소에는 잠시 뒤 반영한다.
  // 주소 값을 그대로 value로 쓰면 반영이 한 박자 늦어 한글 조합이 깨진다 (예: '신' → 'ㅅ시신ㅅ시신')
  const [text, setText] = useState(q)
  const written = useRef(q)
  useEffect(() => {
    // 뒤로 가기 등 바깥에서 주소가 바뀐 경우에만 검색칸을 맞춘다
    if (q !== written.current) {
      written.current = q
      setText(q)
    }
  }, [q])

  const update = (key: string, value: string) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }
  useEffect(() => {
    if (text === written.current) return
    const t = setTimeout(() => {
      written.current = text
      update('q', text)
    }, 300)
    return () => clearTimeout(t)
  }, [text])
  const filtered = !!(q || kind || tag || unrated)
  const filterCount = [q, kind, tag, unrated].filter(Boolean).length
  const clearAll = () => {
    written.current = ''
    setText('')
    setParams((prev) => {
      const next = new URLSearchParams()
      const s = prev.get('sort')
      if (s) next.set('sort', s)
      return next
    }, { replace: true })
  }
  const [view, setViewState] = useState<View>(readView)
  const setView = (v: View) => {
    setViewState(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      /* 저장 불가면 이번 방문에만 */
    }
  }

  return (
    <>
      {/* 화면 제목은 화면 읽기 프로그램용으로만 둔다 */}
      <h1 className="sr-only">음식 목록</h1>
      <div className="mb-4 hidden justify-end md:flex">
        <Button asChild>
          <Link to="/foods/new">
            <Plus size={18} aria-hidden /> 음식 추가
          </Link>
        </Button>
      </div>

      <div className="relative mb-1">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="이름·브랜드·가게로 찾기" aria-label="음식 검색" className="pl-10" />
      </div>

      {/* 태그·안 먹어본 것만·종류를 옆으로 미는 한 줄로. 태그 목록은 '#태그'를 눌러 펼친다 */}
      <div className="scroll-row -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-1">
        {tagOptions.length > 0 && (
          <button
            type="button"
            aria-expanded={tagsOpen}
            aria-controls="home-tag-filter"
            onClick={() => setTagsOpen((o) => !o)}
            style={selectedTag && !tagsOpen ? tagColorProps(selectedTag.color).style : undefined}
            className={cn(
              chip,
              'inline-flex max-w-48 items-center gap-1',
              selectedTag && !tagsOpen ? cn(tagColorProps(selectedTag.color).className, 'shadow-retro-sm') : 'border-dashed bg-surface',
            )}
          >
            <span className="min-w-0 truncate">{selectedTag && !tagsOpen ? `#${selectedTag.name}` : '#태그'}</span>
            <ChevronDown size={16} aria-hidden className={cn('shrink-0 transition-transform', tagsOpen && 'rotate-180')} />
          </button>
        )}
        <button
          type="button"
          aria-pressed={unrated}
          onClick={() => update('unrated', unrated ? '' : '1')}
          className={cn(chip, unrated ? 'bg-mint shadow-retro-sm' : 'bg-surface')}
        >
          {unrated && <span aria-hidden>✓ </span>}안 먹어본 것만
        </button>
        <span aria-hidden className="mx-0.5 h-6 w-0.5 shrink-0 rounded-full bg-line/20" />
        <div role="group" aria-label="종류" className="flex gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k || 'all'}
              type="button"
              aria-pressed={kind === k}
              onClick={() => update('kind', k)}
              className={cn(chip, kind === k ? 'bg-primary shadow-retro-sm' : 'bg-surface')}
            >
              {k ? FOOD_KIND_LABEL[k] : '전체'}
            </button>
          ))}
        </div>
      </div>

      {tagsOpen && tagOptions.length > 0 && (
        <div id="home-tag-filter" role="group" aria-label="태그" className="scroll-row -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-1">
          {tagOptions.map((t) => (
            <TagToggle key={t.id} tag={t} pressed={tag === t.id} onClick={() => update('tag', tag === t.id ? '' : t.id)} />
          ))}
          <Link to="/tags" className="flex min-h-10 shrink-0 items-center px-2 text-sm whitespace-nowrap">
            태그 관리
          </Link>
        </div>
      )}

      <div className="mt-1 mb-3 flex items-center gap-2">
        {foods && !isError && (
          <p className="shrink-0 text-sm text-muted" aria-live="polite">
            {foods.length}개
          </p>
        )}
        {filtered && (
          <button type="button" onClick={clearAll} className="inline-flex min-h-10 min-w-0 items-center gap-1 rounded-full px-1 text-sm text-accent">
            <X size={14} aria-hidden className="shrink-0" /> <span className="truncate">필터 {filterCount}개 지우기</span>
          </button>
        )}
        <label className="ml-auto flex shrink-0 items-center text-sm">
          <span className="sr-only">정렬</span>
          <select
            value={sort}
            onChange={(e) => update('sort', e.target.value === 'top' ? 'top' : '')}
            className="min-h-10 rounded-full border-2 border-line bg-surface px-3 text-base text-ink"
          >
            <option value="recent">최근 등록순</option>
            <option value="top">평점 높은순</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
          aria-label={view === 'grid' ? '목록으로 보기' : '카드로 보기'}
          className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-line bg-surface"
        >
          {view === 'grid' ? <List size={18} aria-hidden /> : <LayoutGrid size={18} aria-hidden />}
        </button>
      </div>

      {isError ? (
        <p className="text-danger">목록을 불러오지 못했어요.</p>
      ) : isPending ? (
        <FoodListSkeleton view={view} />
      ) : !foods.length ? (
        filtered ? (
          <EmptyState emoji="🔍" title="찾는 음식이 없어요">
            {unrated && !q && !kind && !tag ? '등록된 음식을 모두 평가했어요! 🎉' : '다른 검색어나 필터로 찾아보거나 새로 등록해 주세요.'}
          </EmptyState>
        ) : (
          <EmptyState emoji="🥟" title="아직 등록된 음식이 없어요">
            <p className="mb-4">처음 먹어 본 음식을 등록해 보세요.</p>
            <Button asChild>
              <Link to="/foods/new">음식 추가하기</Link>
            </Button>
          </EmptyState>
        )
      ) : (
        <ul className={view === 'list' ? 'space-y-2' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4'}>
          {foods.map((f) => (
            <li key={f.id} className="flex">
              {view === 'list' ? <FoodRow food={f} /> : <FoodCard food={f} />}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
