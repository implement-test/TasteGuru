import { useEffect, useRef, useState } from 'react'

const TRIGGER = 70

/**
 * 맨 위에서 아래로 당기면 새로고침. 홈 화면 앱(iOS)에는 브라우저의 당겨서 새로고침이 없어서 직접 처리한다.
 * pull: 당긴 거리(px, 표시용), refreshing: 새로고침 중
 */
export function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const ref = useRef(onRefresh)
  ref.current = onRefresh
  useEffect(() => {
    // 브라우저 탭에서는 브라우저 자체 새로고침이 있으므로 홈 화면 앱에서만 켠다
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    if (!standalone) return
    let startY: number | null = null
    let startX = 0
    let dist = 0
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || e.touches.length !== 1) return
      startY = e.touches[0].clientY
      startX = e.touches[0].clientX
      dist = 0
    }
    const onMove = (e: TouchEvent) => {
      if (startY == null) return
      const dy = e.touches[0].clientY - startY
      const dx = Math.abs(e.touches[0].clientX - startX)
      // 옆으로 미는 동작(검색 결과·필터 줄)이나 위로 올리는 동작은 무시
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        startY = null
        setPull(0)
        return
      }
      dist = Math.min(dy * 0.5, 100)
      setPull(dist)
    }
    const onEnd = () => {
      if (startY == null) return
      startY = null
      setPull(0)
      if (dist >= TRIGGER) {
        setRefreshing(true)
        ref.current().finally(() => setRefreshing(false))
      }
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [])
  return { pull, refreshing, ready: pull >= TRIGGER }
}
