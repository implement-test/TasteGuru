import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Columns3, Home, Plus, PlusCircle, RefreshCw, Settings, Star, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet, ScrollRestoration } from 'react-router'
import { cn } from '@/client/lib/cn'
import { HEADER_ACTIONS_ID, useGoBack, useRouteHandle, useScrolledTitle, useScrollingDown, useTyping } from '@/client/lib/nav'
import { usePullToRefresh } from '@/client/lib/pull-refresh'
import { Logo } from './Logo'
import { Overlays } from './Overlays'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

// 관리 화면은 설정 안의 메뉴로 들어간다 (하단 탭은 늘 5개)
const NAV: NavItem[] = [
  { to: '/', label: '홈', icon: Home, end: true },
  { to: '/foods/new', label: '음식 추가', icon: PlusCircle },
  { to: '/compare', label: '묶음 비교', icon: Columns3 },
  { to: '/my-ratings', label: '내 평가', icon: Star },
  { to: '/settings', label: '설정', icon: Settings },
]

// 휴대폰 하단 탭: 가장 자주 쓰는 '음식 추가'를 가운데에
const ADD_PATH = '/foods/new'
const MOBILE_NAV: NavItem[] = [NAV[0], NAV[2], NAV[1], NAV[3], NAV[4]]

function MobileHeader() {
  const handle = useRouteHandle()
  const goBack = useGoBack(handle?.back ?? '/')
  const hidden = useScrollingDown()
  const scrolledTitle = useScrolledTitle()
  const sub = !!handle?.back
  return (
    <header
      className={cn(
        'sticky top-0 z-10 grid min-h-12 grid-cols-[2.75rem_1fr_2.75rem] items-center gap-1 border-b-2 border-line bg-surface-2/95 px-2 py-1 backdrop-blur transition-transform duration-200 md:hidden',
        hidden && '-translate-y-full',
      )}
    >
      {sub ? (
        <button type="button" onClick={goBack} className="flex size-11 shrink-0 items-center justify-center rounded-xl text-ink" aria-label="뒤로 가기">
          <ArrowLeft size={24} aria-hidden />
        </button>
      ) : (
        <span aria-hidden />
      )}
      {handle ? (
        <p className={cn('min-w-0 truncate text-lg font-bold', scrolledTitle ? 'font-sans' : 'font-pixel', sub ? 'text-left' : 'text-center')}>{scrolledTitle ?? handle.title}</p>
      ) : (
        <NavLink to="/" className="flex justify-center px-2 py-2 font-pixel text-lg leading-none font-bold text-ink no-underline">
          TasteGuru
        </NavLink>
      )}
      <div id={HEADER_ACTIONS_ID} className="flex justify-end" />
    </header>
  )
}

function PullIndicator({ pull, refreshing, ready }: { pull: number; refreshing: boolean; ready: boolean }) {
  if (!pull && !refreshing) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-20 flex justify-center md:hidden" style={{ transform: `translateY(${refreshing ? 0 : pull - 40}px)` }} role="status">
      <span className="flex items-center gap-1.5 rounded-full border-2 border-line bg-surface px-3 py-1 text-sm shadow-retro-sm">
        <RefreshCw size={16} aria-hidden className={cn(refreshing && 'animate-spin', !refreshing && ready && 'rotate-180', 'transition-transform')} />
        {refreshing ? '새로 불러오는 중…' : ready ? '놓으면 새로고침' : '당겨서 새로고침'}
      </span>
    </div>
  )
}

export function AppShell() {
  const qc = useQueryClient()
  const typing = useTyping()
  const ptr = usePullToRefresh(() => qc.refetchQueries({ type: 'active' }))

  return (
    <div className="min-h-dvh md:flex">
      <ScrollRestoration />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-2">
        본문으로 건너뛰기
      </a>

      {/* PC·태블릿: 왼쪽 사이드바 */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r-2 border-line bg-surface-2 p-4 md:flex">
        <NavLink to="/" className="mb-6 no-underline" aria-label="TasteGuru 홈">
          <Logo />
        </NavLink>
        <nav aria-label="주 메뉴" className="flex flex-col gap-1.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-xl border-2 px-3 font-medium text-ink no-underline',
                  isActive ? 'border-line bg-primary shadow-retro-sm' : 'border-transparent hover:bg-surface',
                )
              }
            >
              <item.icon size={20} aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <NavLink to="/changelog" className="mt-auto text-sm text-muted">
          v{__APP_VERSION__} · 업데이트 내역
        </NavLink>
      </aside>

      {/* 모바일: 상단 바 (하위 화면에서는 뒤로 가기 + 화면 제목) */}
      <MobileHeader />
      <PullIndicator {...ptr} />

      <Overlays />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10">
        <Outlet />
      </main>

      {/* 모바일: 하단 탭바. '음식 추가'는 가운데 큰 버튼. 키보드가 올라와 있는 동안은 입력칸을 가리지 않게 숨긴다 */}
      <nav
        aria-label="주 메뉴"
        className={cn(
          'fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t-2 border-line bg-surface-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden',
          typing && 'hidden',
        )}
      >
        {MOBILE_NAV.map((item) =>
          item.to === ADD_PATH ? (
            <NavLink key={item.to} to={item.to} className="flex min-h-14 flex-col items-center justify-end gap-0.5 pb-1 text-center text-xs leading-tight font-bold text-ink no-underline">
              {({ isActive }) => (
                <>
                  <span className={cn('-mt-5 flex size-13 items-center justify-center rounded-full border-2 border-line shadow-retro-sm', isActive ? 'bg-accent text-surface' : 'bg-primary')}>
                    <Plus size={28} strokeWidth={2.5} aria-hidden />
                  </span>
                  {item.label}
                </>
              )}
            </NavLink>
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-xs leading-tight font-medium break-keep text-ink no-underline',
                  isActive && 'font-bold',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn('rounded-full border-2 px-3 py-0.5', isActive ? 'border-line bg-primary' : 'border-transparent')}>
                    <item.icon size={20} aria-hidden />
                  </span>
                  {item.label}
                </>
              )}
            </NavLink>
          ),
        )}
      </nav>
    </div>
  )
}
