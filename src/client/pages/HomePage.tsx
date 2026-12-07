import { LayoutGrid, List, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/client/components/EmptyState'
import { FoodCard, FoodRow } from '@/client/components/food/FoodCard'
import { Button } from '@/client/components/ui/button'
import { Input } from '@/client/components/ui/input'
import { TagToggle } from '@/client/components/tag/TagChip'
import { useFoods, useMe, useTags } from '@/client/lib/api'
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
  const { data: me } = useMe()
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
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl">안녕하세요, {me?.nickname}님!</h1>
          <p className="text-muted">우리 그룹이 먹어 본 음식이 여기에 모여요.</p>
        </div>
        <Button asChild className="hidden md:inline-flex">
          <Link to="/foods/new">
            <Plus size={18} aria-hidden /> 음식 추가
          </Link>
        </Button>
      </div>

      <div className="mb-2 relative">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="이름·브랜드·가게로 찾기" aria-label="음식 검색" className="pl-10" />
      </div>

      {/* 필터는 옆으로 미는 한 줄. 태그가 많아져도 목록이 밀려나지 않는다 */}
      <div className="scroll-row -mx-4 mb-2 flex items-center gap-1.5 overflow-x-auto px-4 py-1">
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
        <button
          type="button"
          aria-pressed={unrated}
          onClick={() => update('unrated', unrated ? '' : '1')}
          className={cn(chip, unrated ? 'bg-mint shadow-retro-sm' : 'bg-surface')}
        >
          {unrated && <span aria-hidden>✓ </span>}안 먹어본 것만
        </button>
      </div>

      {tagOptions.length > 0 && (
        <div role="group" aria-label="태그" className="scroll-row -mx-4 mb-2 flex items-center gap-1.5 overflow-x-auto px-4 py-1">
          {tagOptions.map((t) => (
            <TagToggle key={t.id} tag={t} pressed={tag === t.id} onClick={() => update('tag', tag === t.id ? '' : t.id)} />
          ))}
          <Link to="/tags" className="flex min-h-10 shrink-0 items-center px-2 text-sm whitespace-nowrap">
            태그 관리
          </Link>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {foods && !isError && (
          <p className="text-sm text-muted" aria-live="polite">
            {foods.length}개
          </p>
        )}
        {filtered && (
          <button type="button" onClick={clearAll} className="inline-flex min-h-10 items-center gap-1 rounded-full px-2 text-sm text-accent">
            <X size={14} aria-hidden /> 필터 {filterCount}개 모두 지우기
          </button>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm">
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
        <div role="group" aria-label="보기 방식" className="flex rounded-full border-2 border-line bg-surface">
          <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="카드로 보기" className={cn('flex size-10 items-center justify-center rounded-full', view === 'grid' && 'bg-primary')}>
            <LayoutGrid size={18} aria-hidden />
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label="목록으로 보기" className={cn('flex size-10 items-center justify-center rounded-full', view === 'list' && 'bg-primary')}>
            <List size={18} aria-hidden />
          </button>
        </div>
      </div>

      {isError ? (
        <p className="text-danger">목록을 불러오지 못했어요.</p>
      ) : isPending ? (
        <p className="text-muted" role="status">
          불러오는 중…
        </p>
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
