import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import { useLocation, useMatches, useNavigate } from 'react-router'

/** 라우트에 붙이는 정보: 휴대폰 상단 바의 화면 제목과, 하위 화면이면 바로 열었을 때 돌아갈 곳 */
export interface RouteHandle {
  title: string
  back?: string
}

/** 지금 화면의 상단 바 정보 (홈처럼 정보가 없으면 null) */
export function useRouteHandle(): RouteHandle | null {
  const matches = useMatches()
  for (let i = matches.length - 1; i >= 0; i--) {
    const h = matches[i].handle as RouteHandle | undefined
    if (h?.title) return h
  }
  return null
}

/**
 * 뒤로 가기: 앱 안에서 왔으면 이전 화면(검색·필터·스크롤이 그대로)으로,
 * 링크로 바로 열었으면 fallback으로 간다
 */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  const location = useLocation()
  return useCallback(() => {
    if (location.key !== 'default') navigate(-1)
    else navigate(fallback, { replace: true })
  }, [navigate, location.key, fallback])
}

const isTextField = (el: Element | null) => {
  if (!el) return false
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) return !['radio', 'checkbox', 'button', 'submit', 'file', 'range', 'color', 'reset'].includes(el.type)
  return (el as HTMLElement).isContentEditable
}

/** 휴대폰에서 입력칸에 글을 쓰는 중인지 (키보드가 올라와 있을 때 하단 탭을 숨기려고) */
export function useTyping() {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    const update = () => setTyping(isTextField(document.activeElement))
    // focusout 직후에는 activeElement가 아직 body라 한 박자 뒤에 확인한다
    const later = () => setTimeout(update, 0)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', later)
    return () => {
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', later)
    }
  }, [])
  useEffect(() => {
    if (typing) document.documentElement.dataset.typing = ''
    else delete document.documentElement.dataset.typing
  }, [typing])
  return typing
}

/** 아래로 스크롤하면 true (상단 바 숨김용). 맨 위 근처에서는 항상 false */
export function useScrollingDown(threshold = 80) {
  const [down, setDown] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (y < threshold) setDown(false)
      else if (Math.abs(y - last) > 8) setDown(y > last)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return down
}

// 상단 바 제목 바꾸기: 상세 화면에서 본문 제목이 위로 사라지면 상단 바에 음식 이름을 보여 준다
let scrolledTitle: string | null = null
const titleSubs = new Set<() => void>()
const setScrolledTitle = (t: string | null) => {
  if (t === scrolledTitle) return
  scrolledTitle = t
  titleSubs.forEach((f) => f())
}
const subscribeTitle = (f: () => void) => {
  titleSubs.add(f)
  return () => titleSubs.delete(f)
}

/** 상단 바에 보일 제목 (본문 제목이 화면 위로 사라졌을 때만 값이 있다) */
export function useScrolledTitle() {
  return useSyncExternalStore(subscribeTitle, () => scrolledTitle)
}

/** ref의 제목이 화면 위로 밀려 올라가면 상단 바에 title을 보여 준다 */
export function useTitleWhenScrolledPast(ref: RefObject<HTMLElement | null>, title: string | undefined) {
  useEffect(() => {
    const el = ref.current
    if (!el || !title || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setScrolledTitle(!e.isIntersecting && e.boundingClientRect.top < 0 ? title : null), { rootMargin: '-48px 0px 0px 0px' })
    io.observe(el)
    return () => {
      io.disconnect()
      setScrolledTitle(null)
    }
  }, [ref, title])
}

/** 휴대폰 상단 바 오른쪽 자리 (화면마다 '⋯' 메뉴를 넣는다) */
export const HEADER_ACTIONS_ID = 'header-actions'
export function useHeaderActionsSlot() {
  const [el, setEl] = useState<HTMLElement | null>(null)
  useEffect(() => setEl(document.getElementById(HEADER_ACTIONS_ID)), [])
  return el
}
