import { useCallback, useSyncExternalStore } from 'react'

// 기기별 화면 설정. 브라우저 저장소에 두고, 저장이 막혀도 기본값으로 동작한다.
export type Theme = 'system' | 'light' | 'dark'
// 글자 크기 5단계. 3이 기본(16px), 단계마다 1px씩 차이
export type FontSize = '1' | '2' | '3' | '4' | '5'
export const FONT_SIZE_DEFAULT: FontSize = '3'
// 예전 4단계 값을 새 단계로 옮긴다 (작게→1, 크게→4, 아주 크게→5)
const LEGACY_FONT: Record<string, FontSize> = { sm: '1', lg: '4', xl: '5' }

const THEME_KEY = 'tg-theme'
const FONT_KEY = 'tg-font-size'
const listeners = new Set<() => void>()

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* 저장 불가(시크릿 모드 등) — 이번 방문에만 적용 */
  }
}

export function getTheme(): Theme {
  const v = read(THEME_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

export function getFontSize(): FontSize {
  const v = read(FONT_KEY)
  if (v === '1' || v === '2' || v === '4' || v === '5') return v
  const legacy = v ? LEGACY_FONT[v] : undefined
  if (legacy) write(FONT_KEY, legacy)
  return legacy ?? FONT_SIZE_DEFAULT
}

let current = { theme: getTheme(), fontSize: getFontSize() }

function apply() {
  const root = document.documentElement
  if (current.theme === 'system') delete root.dataset.theme
  else root.dataset.theme = current.theme
  if (current.fontSize === FONT_SIZE_DEFAULT) delete root.dataset.fontSize
  else root.dataset.fontSize = current.fontSize
}

export function setTheme(theme: Theme) {
  current = { ...current, theme }
  write(THEME_KEY, theme === 'system' ? null : theme)
  apply()
  listeners.forEach((l) => l())
}

export function setFontSize(fontSize: FontSize) {
  current = { ...current, fontSize }
  write(FONT_KEY, fontSize === FONT_SIZE_DEFAULT ? null : fontSize)
  apply()
  listeners.forEach((l) => l())
}

export function usePrefs() {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, [])
  const prefs = useSyncExternalStore(subscribe, () => current)
  return { ...prefs, setTheme, setFontSize }
}
