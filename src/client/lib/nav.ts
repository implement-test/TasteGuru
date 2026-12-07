import { useCallback, useEffect, useState } from 'react'
import { useLocation, useMatches, useNavigate } from 'react-router'

/** 라우트에 붙이는 정보: 휴대폰 상단 바의 화면 제목과, 바로 열었을 때 돌아갈 곳 */
export interface RouteHandle {
  title: string
  back: string
}

/** 지금 화면의 상단 바 정보 (하위 화면이 아니면 null) */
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
